# Hosting

```bash
npm ci
npm run build
```

The result is `dist/`, about 65 MB in some 100 files: `index.html`, one script, one stylesheet, fonts, `licence.txt`, and the folders `voice` (51 MB), `music`, `people` and `tex`. The script is about 1400 kB, 450 kB after gzip. Voice packs load only when a voice is first needed.

Any static file server is enough.

- **Paths are relative** (`base: './'`), so the game runs at a domain root or on a sub-path. `npm run e2e` serves it at `/igra/`.
- There is no client routing, so no rewrite rules are needed.
- `.js`, `.css` and `.woff2` need their usual MIME types.
- Opening `dist/index.html` straight from disk (`file://`) is not supported, because browsers block modules there. `npm run build:single` writes `dist-single/`: the page in one file, with voices, music, models and textures beside it; it needs a web server too. If a host leaves out the voice files, the game runs with subtitles only.

**From Git:** build command `npm ci && npm run build`, publish folder `dist`, Node.js 22 or newer, no environment variables. **By hand:** upload the contents of `dist/`, not the folder itself.

**HTTPS and cache:** copying an export to the clipboard needs a secure context. Files in `assets/` carry a hash and can be cached for good; `index.html` should be revalidated (`no-cache`).

**Inside an iframe with `sandbox`:** `allow-scripts` is required. Without `allow-pointer-lock` the camera works by dragging; without `allow-same-origin` saves last only while the page is open.

**Saves** belong to the domain and browser. Moving to another domain leaves them behind, so players should export first.

Version 1.4 has not been deployed to a public address as part of this work.
