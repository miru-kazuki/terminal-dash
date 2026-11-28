# TERMINAL DASH — GitHub Pages PWA update

## File placement
Upload the contents of this folder to the **same directory** as the existing game files in your GitHub Pages repository. Keep any existing `assets/` audio files in place; the two generated PNG icons are added inside that folder.

Included files:
- `index.html` (updated)
- `style.css` (updated; rename replaces the old linked stylesheet)
- `game.js` (updated; existing gameplay code retained)
- `pwa.js` (install prompt + service worker registration)
- `manifest.json` (PWA configuration)
- `sw.js` (offline app-shell and runtime asset cache)
- `assets/icon-192.png`, `assets/icon-512.png`

## GitHub Pages deployment
1. Upload/commit these files to the same folder where the current `index.html` lives.
2. Do not delete your existing `assets/ElectromanAdventures.mp3`, `assets/MarbleStorm.mp3`, and `assets/Willpower.mp3` files.
3. Make sure GitHub Pages serves the site over HTTPS (the normal `https://<user>.github.io/<repo>/` URL does).
4. Open the GitHub Pages URL in **Chrome Android**, not an in-app browser.
5. Refresh once, open the game, and use `[ INSTALL APP ]` or Chrome menu > `Install app` / `Add to Home screen`.
6. Use `[ FULLSCREEN ⛶ ]` when playing in the browser. When launched as an installed PWA, `display: fullscreen` requests app fullscreen automatically.

## Notes
- The browser decides when it can show the native install prompt. If Chrome has not offered the prompt yet, the install button displays manual installation steps.
- Fullscreen and landscape locking require browser/device support and a user gesture. Landscape lock may be declined by some Android versions.
- Service worker caches the app shell and same-origin files after they are requested online. Open the game online once before testing offline.
- After future deployments, bump `CACHE_NAME` in `sw.js` (for example `terminal-dash-v2`) to refresh the offline cache.
