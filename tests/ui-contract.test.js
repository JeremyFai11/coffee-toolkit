import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
  assert.match(group, /按磨豆機建議起點/);
  assert.match(styles, /\.grind-pair\s*\{/);
  assert.match(styles, /@media \(max-width: 820px\)[\s\S]*?\.grind-pair\s*\{\s*grid-template-columns: 1fr;/);
});

test('grinder datalist covers mainstream hand and electric models without promising every model a setting', () => {
  const options = indexHtml
    .match(/<datalist id="grinderOptions">([\s\S]*?)<\/datalist>/)?.[1]
    ?.match(/<option value="[^"]+"><\/option>/g) || [];
  assert.equal(options.length >= 50, true);
  [
    '1Zpresso K-Ultra',
    'Porlex Mini Grinder II',
    'TIMEMORE Chestnut S3',
    'Varia VS3 Gen 2',
    'Acaia Orbit',
    'Niche Duo Filter Burr',
    'Kalita Nice Cut G',
    '飛馬牌／Feima 600N'
  ].forEach((model) => assert.match(indexHtml, new RegExp(`value="${model}"`)));
});

test('service-worker template is ready for the production build precache list', () => {
  assert.match(serviceWorker, /__CACHE_VERSION__/);
  assert.match(serviceWorker, /__PRECACHE_ASSETS__/);
  assert.match(serviceWorker, /request\.mode === 'navigate'/);
});

test('Beta privacy, feedback and developer controls have stable unique hooks', () => {
  [
    'betaConsentDialog',
    'betaConsentForm',
    'settingsAnalyticsConsent',
    'settingsCollectionLimits',
    'consentCollectionLimits',
    'openFeedback',
    'feedbackDialog',
    'satisfactionDialog',
    'betaDeveloperPanel'
  ].forEach((id) => assert.match(indexHtml, new RegExp(`id="${id}"`)));
});

test('main pour count uses the same fixed field height as the other brew controls', () => {
  assert.match(indexHtml, /<label>主注水段數<select id="pours">/);
  assert.match(
    styles,
    /#brewForm > label > input:not\(\[type="checkbox"\]\),[\s\S]*?#brewForm > label > select,[\s\S]*?\{\s*height:\s*52px;\s*\}/
  );
});
