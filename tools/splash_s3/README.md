# Splash page (S3 static site)

A self-contained, statically hostable build of the GFW Pro retirement splash page.
It reuses the **exact same** React component and MUI theme as the webserver, so the
S3 copy cannot drift from the server-rendered one:

| Source                                                      | Purpose                                |
| ----------------------------------------------------------- | -------------------------------------- |
| `apps/webserver/src/client/splash/js/components/Splash.jsx` | The page component                     |
| `apps/webserver/src/client/splash/js/i18n/*`                | EN/ES/PT translations + language state |
| `apps/webserver/src/client/styles/ThemeProvider.tsx`        | MUI theme (palette, typography)        |
| `apps/webserver/src/client/assets/icons/gnw-logo.png`       | Header logo                            |

Only the entry point and the CSS asset are local to this folder.

## Build

Run from the **repo root** so `node_modules` resolves:

```bash
node tools/splash_s3/build.js --minify
```

Output lands in `tools/splash_s3/dist/`:

```
dist/index.html            entry document (meta tags, fonts, noscript fallback)
dist/splash-<hash>.js      React + MUI bundle (IIFE, no module loader needed)
dist/splash-<hash>.css     base body/link styles
dist/gnw-logo-<hash>.png   logo asset emitted by esbuild
dist/favicon-<hash>.png    favicon (copy of the GNW logo)
```

Every asset except `index.html` is content-addressed: its filename changes
whenever its contents do. `index.html` is rewritten at build time to reference
the hashed filenames.

Options:

| Flag              | Effect                                                     |
| ----------------- | ---------------------------------------------------------- |
| `--outdir <path>` | Output directory (default `dist`, relative to this folder) |
| `--minify`        | Minify the JS bundle                                       |
| `--sourcemap`     | Emit a source map alongside the bundle                     |

The build always wipes `--outdir` first, so stale hashed assets never linger. It
refuses an `--outdir` that is this folder or one of its ancestors (e.g.
`--outdir .`), so a typo cannot delete the sources.

## Deploy to S3

The output is plain static files with **relative** asset URLs, so it works from a
bucket root, a prefix, or a CloudFront distribution without changes.

```bash
# Build
node tools/splash_s3/build.js --minify

# Upload (bucket root)
aws s3 sync tools/splash_s3/dist/ s3://<bucket-name>/ --delete

# Upload under a prefix
aws s3 sync tools/splash_s3/dist/ s3://<bucket-name>/splash/ --delete
```

Recommended bucket/CDN settings:

- **Index document**: `index.html`
- **Error document**: `index.html` (so unknown paths still show the notice)
- **Cache-Control**: every asset except `index.html` is content-addressed by hash
  in the filename, so they can all be cached aggressively. `index.html` must stay
  short-lived (`max-age=300`) so new asset hashes are picked up after a deploy.
- **Content types**: `aws s3 sync` infers these from the file extension; no
  metadata overrides are needed.

Example with cache headers:

```bash
aws s3 sync tools/splash_s3/dist/ s3://<bucket-name>/ --delete \
  --exclude 'index.html' --cache-control 'public, max-age=31536000, immutable'

aws s3 cp tools/splash_s3/dist/index.html s3://<bucket-name>/index.html \
  --cache-control 'public, max-age=300'
```

## Local preview

```bash
cd tools/splash_s3/dist && python3 -m http.server 8899
# then open http://localhost:8899/
```

## Notes

- The page is fully client-rendered; there is no server-side prerender. The
  `<noscript>` block in `index.html` covers the no-JS case with the essential
  links.
- Fonts load from Google Fonts (`Fira Sans`), matching the webserver layout.
- Language selection persists in `localStorage` under `splash-language` and falls
  back to the browser language, then English.
- `dist/` is git-ignored; only sources are committed.
