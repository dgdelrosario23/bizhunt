# Business team manager rollout

Apply `supabase/migrations/20261201_business_team_manager.sql` after the November 30 team/cashier migrations and December 1 cashier display migration. Test in staging before production. Only then merge the application changes. Existing active employees default to cashier.

## Scope

- Owners invite either role, change an accepted member's role, or revoke access. Existing verified-email acceptance, expiry and current-owner restrictions are retained.
- Managers use the same five-tab employee workspace, with additional aggregate analytics, campaign creation/appearance/status, promotion creation/status, profile/contact/service-area details and weekly hours. Reward terms and issued promo terms are not edited in place. Existing owner-only controls (including ownership, verification, billing, team and media management, follower broadcasts and raw customer history) stay restricted.
- Managers and cashiers retain the existing scanner and own transaction history. Managers see aggregate business metrics only; some owner-only engagement, retention, media and review-management features are intentionally not duplicated in this phase.
- Owner team page shows today's Manila-time transaction totals per currently active employee and the latest management actions / role changes. Former staff actions remain logged; current employee totals do not include removed memberships.
- Manager invitations are in-app and share-by-email in this phase; automatic manager email is intentionally not attempted against an older deployed cashier-only mail template. The optional Edge Function text is made role-neutral for a future deployment.

## Staging QA

1. Existing cashier retains read-only screens, scanner and role. Invite a second verified account as manager; verify correct invitation label and explicit acceptance.
2. Open Manager Hub, check five tabs, create campaign, update appearance, pause/resume, create/pause/resume promo and edit details/hours. Check owner view reflects changes.
3. Verify owner sees per-employee transactions and management activity. Change manager to cashier and check refreshed workspace no longer offers edits. Revoke member and verify workspace access is removed.
4. Confirm only owner can invite, change roles, revoke and see staff activity. Confirm the manager cannot change verification, ownership, billing, campaign reward terms or existing voucher terms.
5. Validate SQL with a disposable staging database and mobile devices. No production SQL or merge is performed by the PR.

No broad RLS write policies are added. The manager mutation RPC uses explicit permitted columns and current membership checks for every request.
