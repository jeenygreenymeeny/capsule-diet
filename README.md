# Food Capsule

A personal nutrition board that runs entirely on the phone. No server, no accounts, no build step, no dependencies.

- The files in the top folder are the whole website, served by GitHub Pages from the `main` branch.
- `tests/run.cjs` is the functional test suite (needs Node and Playwright): `node tests/run.cjs path/to/backup.json`
- `tests/icons.cjs` redraws the app icons.

| File | Job |
|---|---|
| `core.js` | Units, nutrition maths, reading and migrating saved data |
| `seed.js` | Starter library, used only on a first launch with no saved data |
| `art.js` | Palette and food drawings |
| `store.js` | Saving to localStorage and IndexedDB |
| `app.js`, `app.css` | Interface |
| `sw.js` | Offline support and updates |

## Releasing an update
1. Change `VERSION` in `sw.js` and `APP_VERSION` in `app.js` to the same new number.
2. Upload. The app offers "Update now". Saved data is separate from app files and is not touched.

If the saved data's shape changes, raise `SCHEMA` in `core.js` and teach `read()` the older shape. The app stores a copy of the old data before converting it.

**Never change the web address of a site in use without exporting a backup first.** Browsers tie saved data to the address.

No personal data belongs in this folder. Fonts: Poppins, SIL Open Font License.
