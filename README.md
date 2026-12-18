# Akiba

This directory is a self-contained Next.js project. It runs without the parent Rails checkout. The public pages use HTML derived from the Gumroad templates at commit 8fe7553f3, local assets and Tailwind. The storefront and account screens are new React pages.

## Local development

Use Node.js 24 and run these commands from this directory.

```sh
npm ci
npm run dev
```

Open the site on port 3000. Create a seller account, create a product, enter private text or a delivery link and check Published. Use another account to find it in Discover and purchase it. Free checkout works by default. For simulated paid orders use `DEMO_CHECKOUT=1 npm run dev` with a disposable local database. Never enable simulation on a shared database.

SQLite uses akiba.sqlite by default. Set SQLITE_FILE to change that location. To test a production build, run `npm run build && npm test`. The test launches a temporary server and database. Use `npm start` to serve the build. Run `npm run assets` after changing Tailwind classes during development.

## Vercel

1. Import the akiba branch. Choose **akiba** as Root Directory and Next.js as the framework. Use Node.js 24 and the default build settings.
2. Set DATABASE_URL to a dedicated Neon Postgres connection string. The app creates tables on first use and needs permission to create them. Set APP_URL to the canonical HTTPS origin without a trailing slash.
3. For paid orders set STRIPE_SECRET_KEY. Configure a Stripe webhook at /api/stripe for checkout.session.completed and checkout.session.async_payment_succeeded and set STRIPE_WEBHOOK_SECRET to its signing secret. Use test mode first. Configure separate credentials and databases for preview and production.
4. Deploy and repeat the two-account flow. Verify the purchase in Library and the sale in Sales. Webhook retries and the return URL should create only one entitlement per buyer and product.

## Scope

The app starts with an empty catalog. Payments go to one Stripe account. It does not distribute seller payouts or implement tax remittance, refunds, subscriptions, uploaded file hosting, email delivery, password recovery, moderation, the original APIs or background jobs. Newsletter subscriptions are stored locally in the configured database. Blog, MCP and help links go to Gumroad. Live Gumroad metrics are omitted. The original marketing claims and legal text describe Gumroad, not this implementation.

Before public use review TRADEMARK_GUIDELINES.md, asset and font rights, replace branding and legal text as needed, and add production account controls and abuse prevention.
