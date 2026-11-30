# Business team access — cashier pilot

The first phase lets an owner invite and revoke cashier access by email. Employees use their own verified BizHunt accounts, open Merchant Hub → Team members, and explicitly accept invitations. Owners share this page manually; there is no automated email delivery yet. Cashiers have a separate workspace for active loyalty campaigns. Business ownership, profile editing, promotions, analytics and team administration remain owner-only. Managers, promo voucher scanning, employee history UI and custom roles are deferred until the remaining authorization paths have been reviewed.

The migration does not change existing owner-only table policies. The owner can see existing loyalty ledger records, with the acting employee recorded in `merchant_id`. QR inspection and processing reuse deployed token verification and transaction rules. Membership is scoped by business and the inviting owner; a transfer invalidates the old owner's assignments. Revocation removes the employee's permission on subsequent server requests.

## Staging acceptance checklist

- Existing owner can still verify and process both QR actions.
- An owner can invite only to their own business; a non-owner cannot create or revoke assignments.
- Invitation acceptance requires a matching verified email; unverified and unrelated accounts receive no assignment.
- Cashier can scan only active campaigns for assigned businesses; cannot edit profiles, create campaigns, manage promos or view owner analytics.
- Verify existing typed QR expiry, replay, campaign mismatch, self-approval and balance protections remain intact.
- Owner's ledger shows the employee as actor; cashier cannot see other customers' history.
- Revocation and ownership transfer prevent further transactions, including on a previously loaded screen.
- Test manual input on iOS and camera on supported Android browsers.
- In staging, execute the rollback if needed and verify owner access is preserved.

Deploy the frontend and database only after this checklist passes against the isolated Supabase environment. The migration aborts if the deployed scan RPC owner predicate differs from the expected source. Never apply blindly to production.
