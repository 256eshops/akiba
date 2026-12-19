# AKIBA

AKIBA is a standalone Next.js 16 marketplace for African creators. Home, Explore, Orders, Saved and the creator tools share the same responsive interface. The design uses OpenUI React components, Lucide icons and locally bundled DM Sans.

## Marketplace previews

With an empty catalog, the marketplace shows six illustrative listings for Scholar, Shamba, Books, Beats, Shots and Build. Open [the house plan](/preview/nansana) to compare packages or [the drum kit](/preview/afro-fusion) to play a 16-second demo. Sample prices are in UGX. The preview dialog never initiates payment and sample bookmarks stay in the current browser.

Once a creator publishes, the catalog shows live products. Live checkout continues to use USD and Stripe. Mobile money collection and cash-out are not integrated. Live bookmarks are linked to the signed-in account. The creator dashboard aggregates daily sales less platform fees in UTC. Check Stripe for actual payouts.

## Run locally

Use Node.js 24. Run the following commands in this directory.

```sh
npm ci
npm run dev
```

Open the site on port 3000. The default database is `akiba.sqlite`. To use a different file, set `SQLITE_FILE`. Existing Akiba orders are copied to the receipt ledger on startup. This does not import the Rails database.

After configuring WorkOS below, create a seller account, create a product and save it as a draft. Open the editor to attach a file up to 2 MiB, add any versions on separate lines and publish it. Visit the product from another browser, add it to the cart and check out. Guest purchases stay in the browser for 30 days. Sign up or log in with the same email on that device to claim them. Memberships require an account.

Free purchases work without payment credentials. Use `DEMO_CHECKOUT=1 SQLITE_FILE=demo.sqlite npm run dev` to simulate paid orders using disposable local data. Simulation is disabled on Vercel and with either PostgreSQL URL configured. After editing utility classes, run `npm run assets` to regenerate the stylesheet.

## WorkOS AuthKit

1. Copy [`.env.example`](.env.example) to `.env.local` and enter the client ID and API key from the same WorkOS environment. Generate `WORKOS_COOKIE_PASSWORD` with `openssl rand -hex 32`. Keep this value stable across instances. Rotating it invalidates sessions.
2. In WorkOS, enable AuthKit, require email verification and choose the login methods. Use these URLs for the local environment. For production, replace `http://localhost:3000` with the exact HTTPS origin in `APP_URL`.

   | WorkOS setting | Local URL |
   | --- | --- |
   | Redirect URI | `http://localhost:3000/api/auth/callback` |
   | Sign-in endpoint | `http://localhost:3000/login` |
   | Sign-out redirect | `http://localhost:3000/` |

3. Restart the server. Visit `/signup`, finish verification, then check that `/dashboard` loads. Sign out, then return through `/login`. Use the same hostname as `APP_URL` throughout the flow so the browser can return the state cookie. Configure a separate WorkOS environment and credentials for production.

AuthKit handles sign-in, registration and password recovery. Account routes require a verified email. Without credentials the sign-in endpoints return 503. There is no local password login. The browser holds an opaque HttpOnly cookie for up to 30 days. The server stores the sealed WorkOS session and checks it on authenticated requests. Settings → Advanced signs out other devices.

On an existing Akiba SQLite database, the first matching verified WorkOS email links an unlinked member and preserves the local ID. Later sign-ins use the WorkOS user ID. Old password hashes, passkeys and session records are ignored. Back up existing data before upgrading. Existing local credentials do not transfer to WorkOS.

## Connect Supabase when ready

1. Create a Supabase project for this environment. Run the [initial migration](supabase/migrations/20260601000000_akiba.sql) once in its SQL Editor. This creates a private `akiba` schema. Keep it out of the Data API's exposed schemas. The app uses PostgreSQL directly and WorkOS handles identity.
2. In **Connect**, copy the **Transaction pooler** PostgreSQL URI (port 6543). Substitute the URL-encoded database password. Set `SUPABASE_DB_URL` in the server environment. The app uses verified TLS. If needed, set `SUPABASE_CA_CERT` to the database root certificate in PEM format. The database role needs schema usage and table read/write privileges.
3. Restart locally or redeploy on Vercel. Sign in and create a draft, then verify the member and product rows in the `akiba` schema. Leave all database and WorkOS secrets out of browser code. Supabase client keys are unnecessary.

Local development uses SQLite when both database URLs are empty. `DATABASE_URL` is a fallback for the same PostgreSQL schema. Switching databases starts with the data in the selected database. This migration does not copy SQLite, earlier public-schema PostgreSQL, or Rails data. Vercel requires a configured database for sign-in and commerce.

## Production checks

```sh
npm run build
npm test
npm start
```

The tests start a separate production server and temporary SQLite database. They exercise route behavior, seller and buyer accounts, cart pricing, delivery, guest purchases, team invitations, read APIs, membership events, signed Stripe test webhooks and refunds. A test-only HTTP fixture simulates WorkOS responses and signs temporary access tokens. The tests use the official SDK without contacting live WorkOS, payment or mail services.

## Deploy to Vercel

Use the main branch, Next.js preset, Node.js 24, repository root (`./`) and default build settings. Use a different database and separate test credentials for each environment. Store credentials only in environment settings.

Set variables under **Settings → Environment Variables** for the deployment you are testing. The main domain uses **Production**. After saving changes, create a new deployment. Existing deployments retain their previous settings. Visit `/login` to identify missing settings or a short cookie password. The error page and function logs omit values.

Set `APP_URL` to the exact site origin (for example, `https://shop.example.com`). Use the same domain in your browser and the WorkOS redirect URI. A bare domain is treated as HTTPS. With an empty `APP_URL`, production uses `VERCEL_PROJECT_PRODUCTION_URL` when available, falling back to `VERCEL_URL`. Previews use `VERCEL_URL`. Enable Vercel system environment variables for automatic detection.

| Variable | Purpose |
| --- | --- |
| SUPABASE_DB_URL | Supabase PostgreSQL transaction pooler URI. Apply the migration before first use. |
| SUPABASE_CA_CERT | Optional PEM root certificate for database TLS. |
| APP_URL | Canonical HTTPS origin without a trailing slash for AuthKit, invitation links and Stripe redirects. |
| WORKOS_CLIENT_ID, WORKOS_API_KEY | AuthKit environment credentials. |
| WORKOS_COOKIE_PASSWORD | Server-only random secret of at least 32 characters for sealing sessions. |
| STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET | Configure both for paid checkout. Enable Stripe Connect Express and the customer portal in Stripe test mode first. |
| STRIPE_TAX | Set to 1 only after configuring Stripe Tax. Automatic calculation does not register the operator or remit taxes. |
| RESEND_API_KEY, MAIL_FROM | Optional. Requires APP_URL and a verified sender for optional broadcasts to consenting followers. |
| SELL_3D_ENABLED | Set to false to hide the 3D page. |

Configure Stripe to send the following account events to `/api/stripe`.

- `checkout.session.completed` and `checkout.session.async_payment_succeeded`
- `charge.refunded`
- `invoice.paid` and `customer.subscription.deleted`

Sellers start onboarding under Settings → Payout method. A connected account must have charges and payouts enabled. Stripe handles transfers through destination charges. The platform fee model uses 10% + 50¢ on direct checkout and 30% for items attributed to Discover. The app does not perform tax remittance. Validate attribution, account capabilities, liability, fee allocation, rounding, tax settings, renewal events, refunds and actual deposit amounts with the processor before any live use. The ledger shows estimates rather than bank balances.

## Scope and operational limits

- One seller per cart, USD, one-time orders or a separate monthly membership. Each product has one protected file and one shared text body. Versions are labels. There is no media transcoding, version-specific inventory or multi-file delivery.
- Team and collaborator links grant catalog viewing or product editing to the invited account after acceptance. Share invitations privately. Affiliates have referral tracking only. Reports of piracy are saved locally.
- Broadcasts and post-purchase workflows deliver to the library. When configured, creators can queue opt-in emails and send them manually in batches of ten. There is no full campaign scheduler.
- The signed-in, read-only API subset covers `/api/v2/user`, `categories`, `products`, `sales`, `sales/summary` and `help/articles` including individual products, sales and articles. It uses the site's session. The public MCP endpoint at `/api/mcp` supports Help Center queries and published product discovery over HTTP. The original OAuth service and authenticated seller MCP tools remain unavailable.
- The AKIBA help center and MCP tools use the guides in `lib/guides.js`. Old help and blog paths open AKIBA resources. The versioned help API retains the original reference archive for compatibility.
- Review the public privacy, terms and data processing summaries before a public launch. They are general information and do not establish a signed data processing agreement.

## Attribution

The original taxonomy, legacy assets, reference templates and archive come from Gumroad commit `8fe7553f3`. See [LICENSE.md](LICENSE.md) and [TRADEMARK_GUIDELINES.md](TRADEMARK_GUIDELINES.md). The marketplace illustration and sample covers were generated for AKIBA. The demo audio is an original synthesized loop.
