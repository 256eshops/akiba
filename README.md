# Akiba

This directory is a standalone Next.js 16 application. It runs without the parent Rails checkout. Public templates, assets, taxonomy, Help Center articles and development blog posts come from Gumroad commit `8fe7553f3`. The store, account screens and backend are separate implementations. See the repository's AKIBA_PARITY_AUDIT.md for differences.

## Run locally

Use Node.js 24. Run the following commands in this directory.

```sh
npm ci
npm run dev
```

Open the site on port 3000. The default database is `akiba.sqlite`. To use a different file, set `SQLITE_FILE`. Existing Akiba orders are copied to the receipt ledger on startup. This does not import the Rails database.

Create a seller account, create a product and save it as a draft. Open the editor to attach a file up to 2 MiB, add any versions on separate lines and publish it. Visit the product from another browser, add it to the cart and check out. Guest purchases stay in the browser for 30 days. Sign up or log in with the same email on that device to claim them. Memberships require an account.

Free purchases work without payment credentials. Use `DEMO_CHECKOUT=1 SQLITE_FILE=demo.sqlite npm run dev` to simulate paid orders using disposable local data. Simulation is disabled when VERCEL or DATABASE_URL is present. After editing utility classes, run `npm run assets` to regenerate the stylesheet.

## Production checks

```sh
npm run build
npm test
npm start
```

The tests start a separate production server and temporary SQLite database. They exercise route behavior, seller and buyer accounts, cart pricing, delivery, guest purchases, team invitations, read APIs, membership events, signed Stripe test webhooks and refunds. They do not call payment or mail providers.

## Deploy to Vercel

Use the akiba branch, Next.js preset, Node.js 24, **akiba** root directory and default build settings. Use a different database and separate test credentials for each environment. Store credentials only in environment settings.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Required on Vercel for account and commerce routes. Use a dedicated Neon Postgres database. The runtime creates tables and indexes on first use. |
| APP_URL | Canonical HTTPS origin without a trailing slash. Use the actual site origin for passkeys, invitation links, password reset and Stripe redirects. Defaults locally to http://localhost:3000. |
| STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET | Configure both for paid checkout. Enable Stripe Connect Express and the customer portal in Stripe test mode first. |
| STRIPE_TAX | Set to 1 only after configuring Stripe Tax. Automatic calculation does not register the operator or remit taxes. |
| RESEND_API_KEY, MAIL_FROM | Optional. Requires APP_URL and a verified sender for password recovery and optional broadcasts to consenting followers. |
| PREV_WEEK_PAYOUT_USD | Optional homepage number. Without it the original fallback is labelled as an example. |
| SELL_3D_ENABLED | Set to false to hide the 3D page. |

Configure Stripe to send the following account events to `/api/stripe`.

- `checkout.session.completed` and `checkout.session.async_payment_succeeded`
- `charge.refunded`
- `invoice.paid` and `customer.subscription.deleted`

Sellers start onboarding under Settings → Payout method. A connected account must have charges and payouts enabled. Stripe handles transfers through destination charges. The platform fee model uses 10% + 50¢ on direct checkout and 30% for items attributed to Discover. The app does not perform tax remittance. Validate attribution, account capabilities, liability, fee allocation, rounding, tax settings, renewal events, refunds and actual deposit amounts with the processor before any live use. The ledger shows estimates rather than bank balances.

## Scope and operational limits

- One seller per cart, USD, one-time orders or a separate monthly membership. Each product has one protected file and one shared text body. Versions are labels. There is no media transcoding, version-specific inventory or multi-file delivery.
- Team and collaborator links grant catalog viewing or product editing to the invited account after acceptance. Share invitations privately. Affiliates have referral tracking only. Reports of piracy are saved locally.
- Broadcasts and post-purchase workflows deliver to the library. When configured, creators can queue opt-in emails and send them manually in batches of ten. The marketing footer stores its own subscriber list. There is no full campaign scheduler.
- The signed-in, read-only API subset covers `/api/v2/user`, `categories`, `products`, `sales`, `sales/summary` and `help/articles` including individual products, sales and articles. It uses the site's session. The public MCP endpoint at `/api/mcp` supports Help Center queries and published product discovery over HTTP. The original OAuth service and authenticated seller MCP tools remain unavailable.
- Marketing, legal and help content describe the original Gumroad service. Some illustrations and outbound resources still use external hosts. Review trademark and asset rights, replace legal text and service claims, and add production abuse prevention and support processes before a public launch.
