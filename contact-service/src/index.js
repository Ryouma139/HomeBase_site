/**
 * Contact API — 複数サイト共通のお問い合わせ受信サーバー (Cloudflare Workers)
 *
 *   GET  /widget.js               埋め込み用フォーム部品
 *   POST /v1/submit/:siteId       フォーム送信（JSON / form-data / urlencoded）
 *   GET  /v1/submissions?site=..  受信一覧（Authorization: Bearer ADMIN_TOKEN）
 */
import WIDGET from './widget.client.js';

const MAX_BODY = 32 * 1024;     // リクエスト全体の上限
const MAX_FIELDS = 20;          // 項目数の上限
const MAX_LEN = 5000;           // 1 項目の文字数上限
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 5;             // 同じ IP から 10 分に 5 件まで
const MIN_FILL_MS = 2500;       // 表示から送信までがこれより速ければ bot とみなす
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LABELS = {
  type: '種別', name: 'お名前', company: '会社名・団体名',
  email: 'メールアドレス', tel: '電話番号', subject: '件名', message: 'お問い合わせ内容',
};

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/widget.js' && req.method === 'GET') {
        return new Response(WIDGET, {
          headers: {
            'content-type': 'application/javascript; charset=utf-8',
            'cache-control': 'public, max-age=3600',
            'access-control-allow-origin': '*',
          },
        });
      }

      const m = url.pathname.match(/^\/v1\/submit\/([\w-]+)$/);
      if (m) {
        const siteId = m[1];
        const site = loadSites(env)[siteId];
        const origin = req.headers.get('origin') || '';
        const allowed = !!site && site.origins.includes(origin);
        const cors = allowed ? corsHeaders(origin) : {};

        if (req.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers: cors });
        if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, cors);
        if (!site) return json({ error: 'unknown_site' }, 404);
        if (!allowed) return json({ error: 'origin_not_allowed' }, 403);
        return await handleSubmit(req, env, ctx, siteId, site, cors);
      }

      if (url.pathname === '/v1/submissions' && req.method === 'GET') {
        return await listSubmissions(req, env, url);
      }

      return json({ error: 'not_found' }, 404);
    } catch (err) {
      console.error(err);
      return json({ error: 'server_error' }, 500);
    }
  },
};

/* ---------- 送信受付 ---------- */

async function handleSubmit(req, env, ctx, siteId, site, cors) {
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY) {
    return json({ error: 'too_large' }, 413, cors);
  }

  let raw;
  const ct = req.headers.get('content-type') || '';
  try {
    if (ct.includes('application/json')) raw = await req.json();
    else if (ct.includes('multipart/form-data') || ct.includes('application/x-www-form-urlencoded')) {
      raw = Object.fromEntries(await req.formData());
    } else return json({ error: 'unsupported_content_type' }, 415, cors);
  } catch {
    return json({ error: 'bad_request' }, 400, cors);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return json({ error: 'bad_request' }, 400, cors);

  // スパム対策: ハニーポット欄が埋まっている / 入力が速すぎる → 成功に見せて捨てる
  const startedAt = Number(raw._t);
  if (raw._gotcha || (startedAt && Date.now() - startedAt < MIN_FILL_MS)) {
    return json({ ok: true }, 200, cors);
  }

  // "_" で始まる項目は制御用なので保存しない。文字列以外（ファイル等）も無視
  const fields = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k.startsWith('_') || typeof v !== 'string' || !/^[\w-]{1,40}$/.test(k)) continue;
    if (Object.keys(fields).length >= MAX_FIELDS) break;
    fields[k] = v.trim().slice(0, MAX_LEN);
  }

  const invalid = [];
  for (const k of site.required) if (!fields[k]) invalid.push(k);
  if (fields.email && !EMAIL_RE.test(fields.email)) invalid.push('email');
  if (invalid.length) return json({ error: 'validation', fields: [...new Set(invalid)] }, 422, cors);

  const now = Date.now();
  const ipHash = await sha256((req.headers.get('cf-connecting-ip') || '') + (env.IP_SALT || ''));

  const { n } = await env.DB
    .prepare('SELECT COUNT(*) AS n FROM submissions WHERE ip_hash = ? AND created_at > ?')
    .bind(ipHash, now - RATE_WINDOW_MS).first();
  if (n >= RATE_MAX) return json({ error: 'rate_limited' }, 429, cors);

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO submissions (id, site, email, fields, page, user_agent, ip_hash, created_at, mail_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
  ).bind(
    id, siteId, fields.email || null, JSON.stringify(fields),
    String(raw._page || req.headers.get('referer') || '').slice(0, 500),
    (req.headers.get('user-agent') || '').slice(0, 300),
    ipHash, now,
  ).run();

  // メール送信は応答を待たせずに裏で行い、結果を DB に記録
  ctx.waitUntil(
    notify(env, siteId, site, fields)
      .then(status => env.DB.prepare('UPDATE submissions SET mail_status = ? WHERE id = ?').bind(status, id).run())
      .catch(err => console.error('notify failed', err)),
  );

  return json({ ok: true, id }, 200, cors);
}

async function notify(env, siteId, site, fields) {
  const to = site.to || env.NOTIFY_TO;
  if (!env.RESEND_API_KEY || !to || !env.MAIL_FROM) return 'skipped';

  const oneLine = s => String(s || '').replace(/[\r\n]+/g, ' ').slice(0, 80);
  const subject = `[${oneLine(site.name || siteId)}] お問い合わせ${fields.type ? `（${oneLine(fields.type)}）` : ''}${fields.name ? ` ${oneLine(fields.name)} 様` : ''}`;

  const { message, ...rest } = fields;
  const text = [
    ...Object.entries(rest).map(([k, v]) => `${LABELS[k] || k}: ${v || '-'}`),
    '',
    '―― お問い合わせ内容 ――',
    message || '-',
  ].join('\n');

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: String(to).split(',').map(s => s.trim()),
      subject,
      text,
      ...(fields.email && EMAIL_RE.test(fields.email) ? { reply_to: fields.email } : {}),
    }),
  });
  if (!res.ok) console.error('resend error', res.status, await res.text());
  return res.ok ? 'sent' : `failed:${res.status}`;
}

/* ---------- 管理用: 受信一覧 ---------- */

async function listSubmissions(req, env, url) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!env.ADMIN_TOKEN || !(await safeEqual(token, env.ADMIN_TOKEN))) {
    return json({ error: 'unauthorized' }, 401);
  }
  const site = url.searchParams.get('site');
  const limit = Math.min(Number(url.searchParams.get('limit')) || 50, 200);
  const stmt = site
    ? env.DB.prepare('SELECT * FROM submissions WHERE site = ? ORDER BY created_at DESC LIMIT ?').bind(site, limit)
    : env.DB.prepare('SELECT * FROM submissions ORDER BY created_at DESC LIMIT ?').bind(limit);
  const { results } = await stmt.all();
  return json({
    submissions: results.map(r => ({
      id: r.id, site: r.site, created_at: new Date(r.created_at).toISOString(),
      fields: JSON.parse(r.fields), page: r.page, mail_status: r.mail_status,
    })),
  });
}

/* ---------- helpers ---------- */

/** SITES は wrangler.toml の [vars.SITES.<id>]（オブジェクト）または JSON 文字列 */
function loadSites(env) {
  let sites = env.SITES || {};
  if (typeof sites === 'string') sites = JSON.parse(sites);
  const out = {};
  for (const [id, s] of Object.entries(sites)) {
    out[id] = {
      name: s.name || id,
      origins: (s.origins || []).map(o => o.replace(/\/+$/, '')),
      to: s.to,
      required: s.required || ['email', 'message'],
    };
  }
  return out;
}

function corsHeaders(origin) {
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type, accept',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function safeEqual(a, b) {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return diff === 0;
}
