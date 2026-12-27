# AKIBA administration

Sign in with a verified staff account and open **Account menu → Admin dashboard** or visit [/admin](/admin). Use **Catalogue** for products, events, categories and premium packages. Use **Finance** for purchases, payouts, sales reports and payment reviews. Staff see only their permitted tools. A group with a single permitted link displays that link directly. On a phone, use the menu at the top left. Each page checks the current session and permissions on the server.

## Change seller verification

Open [Settings](/admin/settings), switch **Require seller verification for publishing and payouts** on or off, then select **Save changes**. The current setting appears at the top of the form. Administrators and superadmins can change it. The activity log records who saved each change.

Verification starts on. Switching it off lets signed-in sellers publish products and events and receive payouts without AKIBA approval, including sellers with pending or rejected applications. It keeps seller suspensions, listing holds, wallet checks and payment provider requirements in place. Switching it back on leaves existing listings visible and prevents unapproved sellers from publishing, taking new paid orders or receiving queued payouts.

## Follow a report

1. Open **Reported listings** or **Support inbox**. Choose **Review listing** to see the listing description, customer reports and publication history. The publisher can be a team editor. Use **Vendor record** to review the responsible vendor.
2. Record an internal note or use **Block listing** with a reason. Blocking hides the listing and stops edits and republication. For account-wide problems, review the vendor separately. A reviewer cannot moderate their own listing.
3. Use **Release hold** after review. A hidden product stays unpublished. An event paused by a hold stays paused. A draft stays a draft. Only an eligible vendor can publish again. Existing purchases and tickets remain valid. Handle disputes and refunds in **Payment reviews**.
4. Reply to the customer from **Support inbox**. Staff notes and replies are separate. Keep identity documents, PINs and other sensitive material out of notes.

## Find a customer or payment

- In **Users**, search by name, email, handle or ID. **Purchases** shows orders linked to the buyer's account. **Sales** shows the vendor's transactions. The other tabs list products, events and payouts.
- Use **Purchases** to search across orders, including guest purchases. Open an order for its listing, seller, status, fees where available and related transfers. **Payouts** shows recorded Mobile Money transfers, including their due dates and order links.
- **Sales reports** shows gross paid transactions by currency over rolling 7, 30, 90 and 365 day periods. A USD receipt line counts once. Each UGX instalment counts separately. A paid event order counts once. Free orders, refunded transactions and promotion charges are excluded. The report uses order creation time and the configured Mobile Money environment. It is not a bank reconciliation.
- **Activity log** combines role changes and review records. Use **User roles** for detailed before and after permissions. A superadmin can end another user's existing AKIBA sessions with a reason. This leaves the external identity active and allows a fresh sign-in.

## Permissions and deployment

| Role | Access |
| --- | --- |
| Superadmin | All tools, role assignment and ending AKIBA sessions |
| Administrator | Settings, user directory, activity log and all specialist tools |
| Vendor reviewer | Applications, seller checks, product and event review, listing holds |
| Support agent | Reports and replies |
| Payments reviewer | Purchases, sales reports, Mobile Money transfers, wallet and dispute review |
| Catalogue manager | Categories and premium packages |

Staff permissions are separate from vendor approval. The [registration and role setup guide](README.md#manage-user-roles) covers initial provisioning. This change reuses the existing migrations. Moderation flags live in private `ak_runtime` rows and decisions in `ak_reviews`. The public marketplace and provider integrations continue to use the existing AKIBA checkout, refund and settlement flows.

Run `npm run build` followed by `npm test`. The integration tests use local accounts, temporary databases and payment fixtures.

## Source and scope

Adapted from [Gumroad's React admin](https://github.com/antiwork/gumroad/tree/8e8fd797813c7d941269c0819cf79c93c17dac93/app/javascript), Copyright (c) 2024 Gumroad, Inc. See [MIT license](LICENSE.md).

- The layout and navigation follow `layouts/Admin.tsx` and the staff dashboard. AKIBA supplies its own responsive styles and routes.
- The record components adapt `pages/Admin/Products/MultipleMatches.tsx`, `components/Admin/EmptyState.tsx`, `components/Admin/Users/UserList.tsx` and `components/Admin/Payouts/{index,Payout}.tsx`.
- Profile tabs, searches, purchase details and reporting use Next.js and AKIBA records in place of the original Rails and Inertia backend. Event moderation and local vendor verification are AKIBA workflows.

This port omits Gumroad-specific merchant operations, account impersonation, API token administration and manual payout initiation. It does not add an automatic content scanner or government identity verification.
