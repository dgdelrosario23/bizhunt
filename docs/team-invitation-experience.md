# Team invitation experience

Apply `supabase/migrations/20261130_team_invitation_experience.sql` after the cashier pilot, only after isolated database verification. It preserves active cashier assignments and gives existing pending invitations a new seven-day validity period. Existing verified recipients get an in-app notification during migration. Owners can resend after five minutes; pending and expired invitations can be renewed, declined invitations must be removed before reinviting.

In-app invitations work without email delivery. The optional Edge Function `team-invitation-email` requires a verified Resend sender, `RESEND_API_KEY` and `TEAM_INVITATION_FROM` stored as Supabase Edge Function secrets. Deploy the function with JWT verification enabled and verify the sender domain in Resend. Use the existing provider instead if a different service is already configured; never put a mail key in frontend code. The function checks the signed-in owner's authorization using a database RPC, retrieves the invitation's actual recipient from the database, and limits email attempts to 20 per owner in 24 hours and one per invitation every five minutes. Email submission failure does not cancel an invitation. The owner can use Share by email to open their own mail client.

## Verify in an isolated environment

- Existing pending invites appear for the matching verified user only, including when that user signs up later.
- Accept and Decline affect only the selected invitation; expired/declined invites cannot be accepted, including through the old RPC.
- Owners see active/pending/declined/expired status, can remove invites and renew eligible ones.
- New and previously pending recipients receive in-app notifications, and the Profile shortcut leads to the team page.
- Accepted cashier assignment and scanner permissions remain unchanged; no unauthorized role access is granted.
- With mail configured, validate a single test email to a controlled address; confirm sender, URL and rate limits. Without mail, verify the UI accurately offers manual sharing.
- Production SQL and Edge Function deployment require explicit approval.
