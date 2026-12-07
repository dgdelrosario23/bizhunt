# Mobile Onboarding v1.0 (web prototype)

- The blue-and-gold illustrations are separate, optimized assets from the original onboarding and activation boards (no device frames or mock UI). A signed-out first visit to the regular app/account entry shows four Hunti cards: Welcome, Discover, Earn, and Connect. Skip goes to sign-up; Sign in is available on every card. The browser remembers leaving the introduction, and a signed-in session never sees it. Referral links open the appropriate auth form directly; OAuth, recovery and verification callbacks are not intercepted. Signing out still goes straight to Account.
- The existing email and Google flows remain authoritative. Immediate email sign-ups and recent first sign-ins after email verification or starting Google sign-in open two short activation screens. Existing users are not required to onboard.
- Choose **Use my location** to request browser permission. **Not now**, denial, and timeout all keep Discover usable. Granted coordinates are held in memory and can sort Discover by distance. No notifications are requested. Referral sign-ups still land on their prefilled Invite friends section after activation.
- The existing guide remains replayable in Profile. No account migration or auth-provider setting changes are required.

## Phone smoke test

In a fresh private tab, open `/app/`, try all four intro screens, and then repeat with Skip and Sign in. Create a test account (including verification if required), choose Not now, and check that Explore leads to Discover. Refresh, sign out, and sign in again: neither the intro nor activation should repeat. Repeat with an opt-in and denied location, Google (new and existing accounts), and an invite link. Use disposable test accounts, and check both light and dark appearance.
