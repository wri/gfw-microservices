#!/usr/bin/env node
/**
 * Builds the standalone, S3-hostable splash page.
 *
 * Bundles `src/index.jsx` (which reuses the webserver's real `Splash` component
 * and MUI theme) into a self-contained `dist/` folder containing only static
 * files:
 *
 *   dist/index.html      entry document
 *   dist/splash.js       React + MUI bundle
 *   dist/splash.css      base styles
 *   dist/gnw-logo-*.png  logo asset emitted by esbuild
 *
 * Usage (from the repo root, so node_modules resolve):
 *   node tools/splash_s3/build.js
 *   node tools/splash_s3/build.js --outdir tools/splash_s3/dist --minify
 */
const { build } = require('esbuild');
const { copyFile, mkdir, readdir, rm } = require('node:fs/promises');
const { join, resolve } = require('node:path');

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

const main = async () => {
  // Start from a clean output directory so stale hashed assets never linger.
  await rm(outdir, { recursive: true, force: true });
  await mkdir(outdir, { recursive: true });

  await build({
    entryPoints: [join(here, 'src/index.jsx')],
    outfile: join(outdir, 'splash.js'),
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
    assetNames: '[name]-[hash]',
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    minify,
    sourcemap,
    legalComments: 'none',
    logLevel: 'info',
  });

  await copyFile(join(here, 'index.html'), join(outdir, 'index.html'));
  await copyFile(
    join(here, '../../apps/webserver/src/client/assets/icons/gnw-logo.png'),
    join(outdir, 'favicon.png')
  );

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
