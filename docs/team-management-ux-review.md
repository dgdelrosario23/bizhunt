# Business team UX review — 2026-12-01

The current database and invitation flow implement cashiers only. A manager role must not be represented as an active role until its server-side authorization is implemented and reviewed.

## Recommended role matrix (manager is a proposal)

| Capability | Owner | Manager (proposed) | Cashier |
|---|---|---|---|
| Operational overview | Yes | Yes | Read-only scoped stats |
| Loyalty and promo scanning | Yes | Yes | Yes |
| Campaign and promo editing | Yes | Yes | No |
| Business details and hours editing | Yes | Yes | No |
| Invite or revoke team members | Yes | No | No |
| Ownership, billing, verification | Yes | No | No |

Manager rollout should separately add a server-enforced role, role-aware invitation and acceptance, manager-specific views and auditable role changes. Do not simply route a manager to owner-only views or expand existing owner policies wholesale.

## UX changes in this PR

- Business-scoped back link and clearer email instructions.
- Explicit cashier capability preview and unavailable manager label.
- Loading, empty roster and load failure states, member count and clearer destructive action labels.
- Reject self-invitation in the form; existing backend remains authoritative.
- Preserve existing email sharing, invite acceptance, scanner and team authorization.

## Manual QA before merge

1. Open Team members from a business with no employees; verify correct back destination and empty state.
2. Switch businesses; verify correct roster and count, including slow or failed requests.
3. Try inviting own email, a new email, and an existing cashier; confirm feedback and expected existing behavior.
4. Confirm pending invitation, resend, decline, expiry, acceptance and revoke flows on two test accounts.
5. Check mobile layout, keyboard focus, long email wrapping and narrow-screen buttons.
6. Verify cashier workspace remains read-only outside scanning; manager is clearly not available.

No SQL migration is required for this UX-only change. The manager permissions above remain subject to founder approval and a separate implementation.
