import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const projectRoot = new URL('../', import.meta.url);
const indexHtml = readFileSync(new URL('index.html', projectRoot), 'utf8');
const styles = readFileSync(new URL('styles.css', projectRoot), 'utf8');
const serviceWorker = readFileSync(new URL('service-worker.js', projectRoot), 'utf8');

test('HTML ids remain unique after adding the grinder suggestion controls', () => {
  const ids = [...indexHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual(duplicates, []);
});

test('grinder, editable setting and accessible suggestion status are grouped together', () => {
  const group = indexHtml.match(/<div class="grind-pair full">([\s\S]*?)<\/aside>\s*<\/div>/)?.[1] || '';
  assert.match(group, /id="grinder"/);
  assert.match(group, /id="grindSetting"/);
  assert.match(group, /id="applyGrindSuggestion"/);
  assert.match(group, /aria-live="polite"/);
  assert.match(styles, /\.grind-pair\s*\{/);
  assert.match(styles, /@media \(max-width: 820px\)[\s\S]*?\.grind-pair\s*\{\s*grid-template-columns: 1fr;/);
});

test('every local service-worker asset exists for offline use', () => {
  const assetsLiteral = serviceWorker.match(/const ASSETS = \[(.*?)\];/s)?.[1] || '';
  const assets = [...assetsLiteral.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.ok(assets.length > 0);
  assets
    .filter((asset) => asset !== './')
    .forEach((asset) => assert.equal(
      existsSync(fileURLToPath(new URL(asset.replace(/^\.\//, ''), projectRoot))),
      true,
      `${asset} should exist`
    ));
});
