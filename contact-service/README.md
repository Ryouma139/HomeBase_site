# Contact API

複数のサイトで使い回せる、自前のお問い合わせ受信サーバーです（Cloudflare Workers + D1）。

- 送信された内容を **D1（DB）に保存**し、**Resend でメール通知**します。
- サイトごとに、送信を受け付けるオリジン・通知先・必須項目を設定できます。
- bot 対策として、ハニーポット欄・入力時間チェック・IP ごとの連投制限（10 分に 5 件）を行います。
- `/widget.js` でフォーム部品を配信するので、どのサイトにも 1 行で埋め込めます。

## 初回セットアップ

PowerShell かターミナルで、このフォルダ（`contact-service/`）に移動して実行します。

```sh
npm install
npx wrangler login                 # ブラウザで Cloudflare にログイン（アカウントは無料で作れます）

npx wrangler d1 create contact-db  # 表示された database_id を wrangler.toml に貼る
npm run db:init                    # テーブルを作成
```

### メール通知の設定（Resend）

1. https://resend.com に登録し、「API Keys」でキーを発行する
2. シークレットとして登録する（コードやリポジトリには残りません）

```sh
npx wrangler secret put RESEND_API_KEY   # 発行したキー
npx wrangler secret put NOTIFY_TO        # 通知を受け取るメールアドレス
npx wrangler secret put ADMIN_TOKEN      # 受信一覧を見るための合言葉（長いランダム文字列）
npx wrangler secret put IP_SALT          # 任意のランダム文字列（IP のハッシュ化用）
```

- 独自ドメインを持っていない間は、`MAIL_FROM` は `onboarding@resend.dev` のままにします。この場合、**Resend に登録したアドレス宛てにしか送れない**ので、`NOTIFY_TO` も同じアドレスにしてください。
- 独自ドメインを Resend で認証したら、`wrangler.toml` の `MAIL_FROM` を `お問い合わせ <contact@あなたのドメイン>` などに変えます。
- `RESEND_API_KEY` を設定しなくても、DB への保存だけは行われます。

### デプロイ

```sh
npm run deploy
```

`https://contact-api.<サブドメイン>.workers.dev` という URL が表示されます。

## サイトでの使い方

### A. フォーム部品を埋め込む（新しいサイト向け）

```html
<script src="https://contact-api.<サブドメイン>.workers.dev/widget.js"
        data-site="home"
        data-types="事業提携,サービスについて,取材・メディア,その他"
        data-fields="company,tel"
        data-privacy="https://example.com/privacy"
        data-accent="#c8385e"
        async></script>
```

| 属性 | 内容 |
|---|---|
| `data-site` | **必須**。`wrangler.toml` に登録したサイト ID |
| `data-target` | フォームを入れる要素の CSS セレクタ（省略すると script タグの直後） |
| `data-lang` | `ja`（既定）または `en` |
| `data-types` | 種別の選択肢（カンマ区切り）。省略すると種別欄なし |
| `data-fields` | 任意項目 `company`, `tel` を追加 |
| `data-privacy` | 同意チェックを表示。URL を入れるとポリシーへのリンク付き、`true` なら文言だけ |
| `data-accent` | アクセント色 |

見た目は CSS 変数でも変えられます。フォームを入れる要素か、その親要素に指定します。

```css
#contact { --cf-accent:#2b6cb0; --cf-radius:4px; --cf-font:"Noto Sans JP",sans-serif; --cf-field-bg:#fafafa; }
```

フォームは Shadow DOM の中に作られるため、サイト側の CSS と干渉しません。送信に成功すると、外枠要素で `contact:sent` イベントが発生します（アクセス解析などに使えます）。

### B. 自作のフォームから送る（デザインを作り込んだページ向け）

既存のフォームから `/v1/submit/<サイトID>` に POST するだけです。JSON、`multipart/form-data`、URL エンコードのどれでも受け付けます。

- `_` で始まる項目は保存されません（制御用）
- `_gotcha`: 人には見えない欄。中身が入っていたら bot とみなし、保存せず成功だけ返します
- `_t`: フォームを表示した時刻（`Date.now()`）。2.5 秒未満で送信されたら bot とみなします
- 応答: 成功 `200 {ok:true,id}`、入力不備 `422 {error:"validation",fields:[...]}`、連投 `429`

このリポジトリの `contact.html` はこの方式です。`FORM_ENDPOINT` に URL を入れれば使えます。

## サイトを追加する

`wrangler.toml` にブロックを足して `npm run deploy` します。

```toml
[vars.SITES.shop]
name = "My Shop"
origins = ["https://shop.example.com"]
to = "shop-owner@example.com"        # 省略すると NOTIFY_TO 宛て
required = ["email", "message"]      # 省略時の既定値
```

`origins` に書いたドメインからしか送信できません。ローカルで試すときは `http://localhost:5500` なども足してください。

## 届いた問い合わせを見る

```sh
# 一覧を JSON で取得（site で絞り込み、limit は最大 200）
curl -H "Authorization: Bearer <ADMIN_TOKEN>" "https://contact-api.<サブドメイン>.workers.dev/v1/submissions?site=home"

# SQL で直接見る
npx wrangler d1 execute contact-db --remote --command "SELECT created_at, site, email, fields, mail_status FROM submissions ORDER BY created_at DESC LIMIT 20"
```

Cloudflare のダッシュボード（Workers & Pages → D1 → contact-db）からも中身を見られます。

`mail_status` が `failed:...` になっている場合は、メール通知に失敗しています（内容は DB に残っています）。`npx wrangler tail` でエラーの詳細を確認できます。

## ローカルで試す

```sh
npm run db:init:local
npm run dev        # http://localhost:8787
```

シークレットは `.dev.vars` に `ADMIN_TOKEN=...` のように書きます（Git には入りません）。

## 無料枠の目安

Workers は 1 日 10 万リクエスト、D1 は 5GB まで、Resend は月 3,000 通（1 日 100 通）まで無料です。個人サイトや小規模サイトなら、まず超えません。
