#!/usr/bin/env node
/**
 * Builds the standalone, S3-hostable splash page.
 *
 * Bundles `src/index.jsx` (which reuses the webserver's real `Splash` component
 * and MUI theme) into a self-contained `dist/` folder containing only static
 * files:
 *
 *   dist/index.html            entry document
 *   dist/splash-<hash>.js      React + MUI bundle
 *   dist/splash-<hash>.css     base styles
 *   dist/gnw-logo-<hash>.png   logo asset emitted by esbuild
 *   dist/favicon-<hash>.png    favicon
 *
 * Every asset except `index.html` is content-addressed, so it can be cached
 * immutably while `index.html` stays short-lived.
 *
 * Usage (from the repo root, so node_modules resolve):
 *   node tools/splash_s3/build.js
 *   node tools/splash_s3/build.js --outdir tools/splash_s3/dist --minify
 */
const { build } = require('esbuild');
const { createHash } = require('node:crypto');
const { mkdir, readFile, readdir, rm, writeFile } = require('node:fs/promises');
const { basename, extname, isAbsolute, join, relative, resolve } = require('node:path');

const here = __dirname;

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index !== -1 && args[index + 1] ? args[index + 1] : fallback;
};
const hasFlag = (name) => args.includes(`--${name}`);

const outdir = resolve(here, getArg('outdir', 'dist'));
const minify = hasFlag('minify');
const sourcemap = hasFlag('sourcemap');

// The build wipes `outdir` before writing. Refuse any path that is this script's
// own directory or one of its ancestors (e.g. `--outdir .`, `--outdir ..` or
// `--outdir /`), which would delete the sources before anything is emitted.
// Comparing via `relative` avoids the `//` prefix bug that a naive
// `here.startsWith(outdir + sep)` check has when `outdir` is the filesystem root.
const relativeToOutdir = relative(outdir, here);
if (
  relativeToOutdir === '' ||
  (!relativeToOutdir.startsWith('..') && !isAbsolute(relativeToOutdir))
) {
  throw new Error(`Refusing to wipe source directory: ${outdir}`);
}

/** Returns `<name>-<hash><ext>` using a short content hash of `contents`. */
const hashedName = (name, contents) => {
  const hash = createHash('sha256').update(contents).digest('hex').slice(0, 8);
  return `${basename(name, extname(name))}-${hash}${extname(name)}`;
};

const main = async () => {
  // Start from a clean output directory so stale hashed assets never linger.
  await rm(outdir, { recursive: true, force: true });
  await mkdir(outdir, { recursive: true });

  // `entryNames`/`assetNames` content-address the bundle, its CSS, and the
  // logo, so the emitted filenames change whenever their contents do.
  await build({
    entryPoints: [join(here, 'src/index.jsx')],
    outdir,
    entryNames: 'splash-[hash]',
    assetNames: '[name]-[hash]',
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    jsx: 'automatic',
    loader: {
      '.png': 'file',
      '.svg': 'file',
      '.jpg': 'file',
      '.gif': 'file',
    },
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    minify,
    sourcemap,
    legalComments: 'none',
    logLevel: 'info',
  });

  // The favicon is a plain copy, so hash it here to match the bundle.
  const faviconSource = await readFile(
    join(here, '../../apps/webserver/src/client/assets/icons/gnw-logo.png')
  );
  const faviconName = hashedName('favicon.png', faviconSource);
  await writeFile(join(outdir, faviconName), faviconSource);

  // Point index.html at the hashed filenames.
  const emitted = await readdir(outdir);
  const jsName = emitted.find((file) => /^splash-.*\.js$/.test(file));
  const cssName = emitted.find((file) => /^splash-.*\.css$/.test(file));
  if (!jsName || !cssName) {
    throw new Error(`Expected hashed splash assets in ${outdir}, found: ${emitted.join(', ')}`);
  }

  const html = await readFile(join(here, 'index.html'), 'utf8');
  const rewritten = html
    .replace('href="splash.css"', `href="${cssName}"`)
    .replace('href="favicon.png"', `href="${faviconName}"`)
    .replace('src="splash.js"', `src="${jsName}"`);
  await writeFile(join(outdir, 'index.html'), rewritten);

  const files = (await readdir(outdir)).sort();
  console.log(`\nSplash page built in ${outdir}`);
  for (const file of files) {
    console.log(`  ${file}`);
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
