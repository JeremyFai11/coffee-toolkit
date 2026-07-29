import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const projectRoot = resolve(import.meta.dirname, '..');
const dist = resolve(projectRoot, 'dist');
const index = readFileSync(resolve(dist, 'index.html'), 'utf8');
const worker = readFileSync(resolve(dist, 'service-worker.js'), 'utf8');
const vercel = JSON.parse(readFileSync(resolve(projectRoot, 'vercel.json'), 'utf8'));

assert.match(index, /manifest[^"]*\.webmanifest/);
assert.doesNotMatch(worker, /__CACHE_VERSION__|__PRECACHE_ASSETS__/);
assert.match(worker, /request\.mode === 'navigate'/);
assert.ok(
  vercel.rewrites?.some((rewrite) => rewrite.source === '/(.*)' && rewrite.destination === '/index.html'),
  'Vercel SPA fallback rewrite is missing'
);

const assetsLiteral = worker.match(/const ASSETS = (\[[\s\S]*?\]);/)?.[1];
assert.ok(assetsLiteral, 'Production service worker has no precache list');
const assets = JSON.parse(assetsLiteral);
assert.ok(assets.includes('./index.html'), 'Production index is not precached');
assets
  .filter((asset) => asset !== './')
  .forEach((asset) => {
    const target = resolve(dist, asset.replace(/^\.\//, ''));
    assert.equal(existsSync(target), true, `${asset} is missing from dist`);
  });

console.log(`Production output verified: ${assets.length} offline assets and Vercel SPA fallback.`);
