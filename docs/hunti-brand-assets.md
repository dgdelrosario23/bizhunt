# Hunti brand assets

The compact logo uses Hunti’s compass face, blue ring and gold crown from the onboarding illustrations. It sits alongside the BizHunt wordmark rather than replacing the product name. Store logos, partner branding and the VIP photography are unchanged.

- Source: `assets/hunti-compass.svg`.
- Run `node scripts/build-hunti-brand.mjs` to regenerate the installed SVG icon, animated splash, refresh markup, and share-card SVG from that source.
- The 180px Apple touch icon is a raster export of `app/icon.svg`. Both legacy share image URLs serve the current 1200×630 JPEG exported from `assets/bizhunt-share-card.svg`.
- The web refresh splash honors the chosen appearance and skips the animation on reduced motion. The standalone SVG uses the device’s appearance setting. The OS-managed splash for an installed web app is separate.
- Installed icons and previously sent link previews may stay cached by the device or the chat app. Use a new share or reinstall if checking an old installed icon.
