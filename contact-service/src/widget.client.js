/*
 * 埋め込み用お問い合わせフォーム
 *
 *   <script src="https://<worker>/widget.js" data-site="home" async></script>
 *
 * data-site      (必須) wrangler.toml に登録したサイト ID
 * data-target    フォームを入れる要素の CSS セレクタ（省略時は script の直後）
 * data-lang      ja | en（既定 ja）
 * data-types     種別の選択肢をカンマ区切りで（例: "事業提携,取材,その他"）
 * data-fields    追加の任意項目: company, tel（例: "company,tel"）
 * data-privacy   同意チェックを出す場合のプライバシーポリシー URL（"true" なら URL なしで同意文だけ）
 * data-accent    アクセント色（例: "#c8385e"）
 *
 * 見た目は CSS 変数でも変えられます（フォームを入れる要素か、その親に指定）:
 *   --cf-accent --cf-text --cf-muted --cf-bg --cf-field-bg --cf-border --cf-radius --cf-font
 *
 * 送信に成功すると、フォームの外枠要素で "contact:sent" イベントが発生します。
 */
(() => {
  const script = document.currentScript;
  if (!script) return;
  const ds = script.dataset;
  const api = new URL(script.src).origin;
  if (!ds.site) return console.error('[contact-widget] data-site がありません');

  const T = {
    ja: {
      type: 'お問い合わせ種別', name: 'お名前', company: '会社名・団体名', email: 'メールアドレス',
      tel: '電話番号', message: 'お問い合わせ内容', req: '必須', opt: '任意',
      ph: { name: '山田 太郎', company: '株式会社〇〇', email: 'you@example.com', tel: '090-0000-0000', message: 'ご相談内容をご記入ください。' },
      err: { name: 'お名前を入力してください。', email: '正しいメールアドレスを入力してください。', message: 'お問い合わせ内容を入力してください。', agree: '同意にチェックしてください。' },
      agree: '入力内容を、お問い合わせへの対応のみに利用することに同意します。', policy: 'プライバシーポリシー',
      submit: '送信する', sending: '送信中…',
      done: 'お問い合わせありがとうございました。内容を確認のうえ、ご連絡いたします。',
      fail: '送信に失敗しました。時間をおいて再度お試しください。',
      limited: '短時間に送信が集中しています。しばらくしてからお試しください。',
    },
    en: {
      type: 'Topic', name: 'Name', company: 'Company', email: 'Email',
      tel: 'Phone', message: 'Message', req: 'Required', opt: 'Optional',
      ph: { name: 'Jane Doe', company: 'Acme Inc.', email: 'you@example.com', tel: '', message: 'How can we help?' },
      err: { name: 'Please enter your name.', email: 'Please enter a valid email address.', message: 'Please enter a message.', agree: 'Please check this box to continue.' },
      agree: 'I agree that my information will be used only to respond to this inquiry.', policy: 'Privacy policy',
      submit: 'Send', sending: 'Sending…',
      done: 'Thank you for reaching out. We will get back to you soon.',
      fail: 'Something went wrong. Please try again later.',
      limited: 'Too many submissions. Please try again later.',
    },
  };
  const t = T[ds.lang] || T.ja;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const list = s => (s || '').split(',').map(x => x.trim()).filter(Boolean);
  const uid = 'cf' + Math.random().toString(36).slice(2, 8);

  const types = list(ds.types);
  const extra = new Set(list(ds.fields));
  const privacy = ds.privacy;

  const host = (ds.target && document.querySelector(ds.target)) || script.parentNode.insertBefore(document.createElement('div'), script.nextSibling);
  if (ds.accent) host.style.setProperty('--cf-accent', ds.accent);
  const root = host.attachShadow({ mode: 'open' });

  const badge = req => `<span class="${req ? 'req' : 'opt'}">${req ? t.req : t.opt}</span>`;
  const input = (name, type, req, auto) => `
    <div class="field" data-f="${name}">
      <label for="${uid}-${name}">${t[name]} ${badge(req)}</label>
      <input id="${uid}-${name}" name="${name}" type="${type}" placeholder="${esc(t.ph[name])}" autocomplete="${auto}" ${req ? 'required' : ''}>
      ${req ? `<p class="err">${t.err[name]}</p>` : ''}
    </div>`;

  root.innerHTML = `
<style>
  :host{display:block;--a:var(--cf-accent,#c8385e);--tx:var(--cf-text,#1f1a1c);--mu:var(--cf-muted,#7a7074);
    --bd:var(--cf-border,rgba(0,0,0,.14));--fb:var(--cf-field-bg,#fff);--r:var(--cf-radius,10px);
    font-family:var(--cf-font,inherit);color:var(--tx)}
  *{box-sizing:border-box}
  form,.done{background:var(--cf-bg,transparent)}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}
  @media (max-width:560px){.row{grid-template-columns:1fr}}
  .field{margin:0 0 20px}
  label{display:block;font-size:13px;font-weight:600;margin:0 0 8px;letter-spacing:.02em}
  .req,.opt{display:inline-block;font-size:10px;font-weight:700;padding:2px 7px;border-radius:99px;margin-left:6px;vertical-align:1px}
  .req{background:var(--a);color:#fff}
  .opt{background:rgba(0,0,0,.06);color:var(--mu)}
  input[type=text],input[type=email],input[type=tel],textarea{width:100%;font:inherit;font-size:15px;color:var(--tx);
    background:var(--fb);border:1px solid var(--bd);border-radius:var(--r);padding:12px 14px;transition:border-color .2s,box-shadow .2s}
  textarea{min-height:160px;resize:vertical;line-height:1.7}
  input:focus,textarea:focus{outline:none;border-color:var(--a);box-shadow:0 0 0 3px color-mix(in srgb,var(--a) 18%,transparent)}
  ::placeholder{color:var(--mu);opacity:.7}
  .chips{display:flex;flex-wrap:wrap;gap:8px}
  .chips input{position:absolute;opacity:0;pointer-events:none}
  .chips label{margin:0;font-weight:500;font-size:13px;padding:8px 16px;border:1px solid var(--bd);border-radius:99px;cursor:pointer;background:var(--fb);transition:.2s}
  .chips input:checked+label{background:var(--a);border-color:var(--a);color:#fff}
  .chips input:focus-visible+label{box-shadow:0 0 0 3px color-mix(in srgb,var(--a) 25%,transparent)}
  .agree{display:flex;gap:10px;align-items:flex-start;font-weight:400;font-size:13px;line-height:1.6;cursor:pointer}
  .agree input{margin-top:3px;accent-color:var(--a)}
  .agree a{color:var(--a)}
  .err{display:none;margin:6px 0 0;font-size:12px;color:#d33}
  .invalid input,.invalid textarea{border-color:#d33}
  .invalid .err{display:block}
  .hp{position:absolute!important;left:-9999px;width:1px;height:1px;overflow:hidden}
  button{font:inherit;font-size:15px;font-weight:700;letter-spacing:.04em;color:#fff;background:var(--a);border:0;
    border-radius:99px;padding:14px 34px;cursor:pointer;transition:filter .2s,transform .2s}
  button:hover{filter:brightness(1.08);transform:translateY(-1px)}
  button:disabled{opacity:.6;cursor:wait;transform:none}
  .status{margin:14px 0 0;font-size:13px;color:#d33;min-height:1em}
  .done{display:none;text-align:center;padding:40px 16px}
  .done .mark{width:56px;height:56px;margin:0 auto 18px;border-radius:50%;display:grid;place-items:center;background:var(--a);color:#fff}
  .done p{margin:0;line-height:1.8}
  :host(.sent) form{display:none}
  :host(.sent) .done{display:block}
  @media (prefers-reduced-motion:reduce){*{transition:none!important}}
</style>
<form novalidate>
  ${types.length ? `
  <div class="field">
    <label id="${uid}-type">${t.type}</label>
    <div class="chips" role="radiogroup" aria-labelledby="${uid}-type">
      ${types.map((v, i) => `<input type="radio" name="type" id="${uid}-t${i}" value="${esc(v)}" ${i ? '' : 'checked'}><label for="${uid}-t${i}">${esc(v)}</label>`).join('')}
    </div>
  </div>` : ''}
  <div class="row">
    ${input('name', 'text', true, 'name')}
    ${extra.has('company') ? input('company', 'text', false, 'organization') : input('email', 'email', true, 'email')}
  </div>
  ${extra.has('company') || extra.has('tel') ? `<div class="row">
    ${extra.has('company') ? input('email', 'email', true, 'email') : ''}
    ${extra.has('tel') ? input('tel', 'tel', false, 'tel') : ''}
  </div>` : ''}
  <div class="field" data-f="message">
    <label for="${uid}-message">${t.message} ${badge(true)}</label>
    <textarea id="${uid}-message" name="message" placeholder="${esc(t.ph.message)}" required></textarea>
    <p class="err">${t.err.message}</p>
  </div>
  ${privacy ? `
  <div class="field" data-f="agree">
    <label class="agree"><input type="checkbox" name="_agree" required>
      <span>${t.agree}${privacy !== 'true' ? ` <a href="${esc(privacy)}" target="_blank" rel="noopener">${t.policy}</a>` : ''}</span></label>
    <p class="err">${t.err.agree}</p>
  </div>` : ''}
  <div class="hp" aria-hidden="true"><input type="text" name="_gotcha" tabindex="-1" autocomplete="off"></div>
  <button type="submit">${t.submit}</button>
  <p class="status" role="alert"></p>
</form>
<div class="done" role="status" aria-live="polite">
  <div class="mark"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
  <p>${t.done}</p>
</div>`;

  const form = root.querySelector('form');
  const btn = form.querySelector('button');
  const status = form.querySelector('.status');
  const startedAt = Date.now();

  const rules = {
    name: el => el.value.trim() !== '',
    email: el => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim()),
    message: el => el.value.trim() !== '',
    agree: el => el.checked,
  };
  const fieldEls = () => [...form.querySelectorAll('[data-f]')].filter(f => rules[f.dataset.f]);
  const check = f => {
    const el = f.querySelector('input,textarea');
    const ok = rules[f.dataset.f](el);
    f.classList.toggle('invalid', !ok);
    el.setAttribute('aria-invalid', String(!ok));
    return ok;
  };
  fieldEls().forEach(f => {
    const el = f.querySelector('input,textarea');
    el.addEventListener(el.type === 'checkbox' ? 'change' : 'blur', () => check(f));
    el.addEventListener('input', () => f.classList.contains('invalid') && check(f));
  });
  const markInvalid = names => names.forEach(n => form.querySelector(`[data-f="${n}"]`)?.classList.add('invalid'));

  form.addEventListener('submit', async e => {
    e.preventDefault();
    status.textContent = '';
    const bad = fieldEls().filter(f => !check(f));
    if (bad.length) return bad[0].querySelector('input,textarea').focus();

    const data = Object.fromEntries(new FormData(form));
    delete data._agree;
    data._t = startedAt;
    data._page = location.href;

    btn.disabled = true;
    btn.textContent = t.sending;
    try {
      const res = await fetch(`${api}/v1/submit/${encodeURIComponent(ds.site)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        host.classList.add('sent');
        host.dispatchEvent(new CustomEvent('contact:sent', { bubbles: true, detail: { id: body.id } }));
        return;
      }
      if (res.status === 422 && body.fields) markInvalid(body.fields);
      status.textContent = res.status === 429 ? t.limited : t.fail;
    } catch {
      status.textContent = t.fail;
    } finally {
      btn.disabled = false;
      btn.textContent = t.submit;
    }
  });
})();
