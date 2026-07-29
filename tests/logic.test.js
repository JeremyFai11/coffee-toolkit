import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustGrindSetting,
  buildBrewLogFeedback,
  buildComparisonRows,
  buildPourPlan,
  buildQuickBrewLogPrefill,
  buildRecipeCardModel,
  buildTimerSchedule,
  buildTrendSeries,
  calculateBloom,
  calculateCuppingTotal,
  calculateWater,
  canvasToPngBlob,
  defaultGrindSettingForGrinder,
  findComparableBrews,
  findCuppingRecordsForBean,
  formatGrindSettingValue,
  getGrinderSettingConfig,
  getTimerState,
  grinderSettingIdentity,
  linkCuppingRecordsToProfiles,
  migrateData,
  parseDurationSeconds,
  rowsToCsv,
  settingNumberForGrinder,
  shouldShowTimerRecordPrompt,
  suggestGrindSetting,
  upsertProfile
} from '../logic.js';
import {
  coffeeReferenceItems,
  filterReferenceItems,
  marketCoffeeBeans,
  referenceCounts,
  referenceSources
} from '../reference-data.js';

test('calculates water from dose and ratio', () => {
  assert.equal(calculateWater(16, 15.6), 249.6);
});

test('calculates bloom water', () => {
  assert.equal(calculateBloom(16, 3), 48);
});

test('pour plan ends at total water', () => {
  const plan = buildPourPlan({ dose: 16, ratio: 15.6, bloomMultiplier: 3, pours: 3 });
  assert.equal(plan.steps.at(-1).target, 249.6);
  assert.equal(plan.steps.length, 4);
});

test('one-pour mode keeps bloom then completes water in one main pour', () => {
  const plan = buildPourPlan({ dose: 16, ratio: 15.6, bloomMultiplier: 3, pours: 1 });
  assert.deepEqual(plan.steps.map((step) => step.label), ['悶蒸', '第 1 段注水']);
  assert.equal(plan.steps[0].target, 48);
  assert.equal(plan.steps[1].target, 249.6);
  const schedule = buildTimerSchedule(plan);
  assert.deepEqual(schedule.stages.map((stage) => stage.targetTime), ['0:00', '0:45']);
  assert.equal(schedule.completionTime, '1:30');
});

test('timer schedule assigns bloom and pour target times', () => {
  const schedule = buildTimerSchedule({ dose: 16, ratio: 15.6, bloomMultiplier: 3, pours: 3 });
  assert.deepEqual(schedule.stages.map((stage) => stage.targetTime), ['0:00', '0:45', '1:15', '1:45']);
  assert.equal(schedule.stages.at(-1).target, 249.6);
  assert.equal(schedule.completionTime, '2:30');
});

test('timer state reports current stage, next stage and cumulative target', () => {
  const schedule = buildTimerSchedule({ dose: 16, ratio: 15.6, bloomMultiplier: 3, pours: 3 });
  const state = getTimerState(schedule, 50);
  assert.equal(state.current.label, '第 1 段注水');
  assert.equal(state.next.label, '第 2 段注水');
  assert.equal(state.targetWater, 115.2);
  assert.equal(state.secondsToNext, 25);
});

test('timer state completes after the final drawdown', () => {
  const schedule = buildTimerSchedule({ dose: 16, ratio: 15.6, bloomMultiplier: 3, pours: 3 });
  assert.equal(getTimerState(schedule, 149).completed, false);
  assert.equal(getTimerState(schedule, 150).completed, true);
  assert.equal(shouldShowTimerRecordPrompt('running', getTimerState(schedule, 150)), true);
  assert.equal(shouldShowTimerRecordPrompt('idle', getTimerState(schedule, 0)), false);
});

test('cupping total sums nine fields', () => {
  const values = Object.fromEntries(['fragrance','flavor','aftertaste','acidity','body','balance','sweetness','cleanCup','overall'].map((key) => [key, 7]));
  assert.equal(calculateCuppingTotal(values), 63);
});

test('upsertProfile updates an existing profile without duplicating it', () => {
  const existing = [{ id: 'bean-1', beanName: 'Guji', country: 'Ethiopia', process: 'Natural' }];
  const result = upsertProfile(existing, { id: 'new-id', beanName: ' guji ', country: 'ETHIOPIA', process: 'Washed' }, ['beanName', 'country']);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'bean-1');
  assert.equal(result[0].process, 'Washed');
});

test('upsertProfile inserts a new profile at the beginning', () => {
  const existing = [{ id: 'bean-1', beanName: 'Guji', country: 'Ethiopia' }];
  const result = upsertProfile(existing, { id: 'bean-2', beanName: 'Nyeri', country: 'Kenya' }, ['beanName', 'country']);
  assert.equal(result.length, 2);
  assert.equal(result[0].id, 'bean-2');
});

test('finds same-bean comparison records and builds the requested fields', () => {
  const profile = { id: 'bean-1', beanName: 'Guji', country: 'Ethiopia' };
  const logs = [
    { id: 'a', beanProfileId: 'bean-1', bean: 'Guji', date: '2026-07-01', roastLevel: '淺焙', grinder: 'C40', setting: '25 clicks', dose: '16', water: '250', temperature: '93', time: '2:35', dripper: 'V60', filter: 'Abaca+', rating: '8' },
    { id: 'b', bean: 'Guji', country: 'Ethiopia', date: '2026-07-02', grinder: 'C40', setting: '26 clicks' },
    { id: 'c', beanProfileId: 'bean-2', bean: 'Nyeri', date: '2026-07-03' }
  ];
  const records = findComparableBrews(logs, profile);
  assert.deepEqual(records.map((record) => record.id), ['b', 'a']);
  const rows = buildComparisonRows(records);
  assert.deepEqual(rows.map((row) => row.label), ['日期', '烘焙程度', '磨豆機', '刻度', '粉量', '水量', '水溫', '總時間', '濾杯', '濾紙', '評分']);
  assert.equal(rows.find((row) => row.key === 'roastLevel').values[1], '淺焙');
  assert.equal(rows.find((row) => row.key === 'dose').values[1], '16g');
});

test('comparison output is limited to five records', () => {
  const rows = buildComparisonRows(Array.from({ length: 6 }, (_, index) => ({ date: `2026-07-0${index + 1}` })));
  assert.equal(rows.find((row) => row.key === 'date').values.length, 5);
});

test('quick brew log prefill carries recipe, equipment and timer values', () => {
  const prefill = buildQuickBrewLogPrefill({
    country: 'Ethiopia',
    beanName: 'Guji',
    variety: '74110',
    process: 'Washed',
    roaster: 'Local Roaster',
    roastLevel: '淺焙',
    grinder: 'Comandante C40 MK4',
    grindSetting: '25 clicks',
    dripper: 'Hario V60 02',
    filter: 'CAFEC Abaca+',
    kettle: 'Fellow Stagg EKG',
    scale: 'Acaia Pearl',
    dose: 16,
    ratio: 15.625,
    temperature: 93
  }, 155.8);
  assert.equal(prefill.bean, 'Guji');
  assert.equal(prefill.setting, '25 clicks');
  assert.equal(prefill.roastLevel, '淺焙');
  assert.equal(prefill.water, 250);
  assert.equal(prefill.time, '2:35');
  assert.equal(prefill.filter, 'CAFEC Abaca+');
});

test('brew log feedback counts same-bean records and compares the previous rating', () => {
  const profile = { id: 'bean-1', beanName: 'Guji', country: 'Ethiopia' };
  const current = { id: 'new', beanProfileId: 'bean-1', bean: 'Guji', date: '2026-07-03', rating: '8.5' };
  const feedback = buildBrewLogFeedback([
    current,
    { id: 'previous', beanProfileId: 'bean-1', bean: 'Guji', date: '2026-07-02', rating: '8' },
    { id: 'other', beanProfileId: 'bean-2', bean: 'Nyeri', date: '2026-07-01', rating: '9' }
  ], current, profile);
  assert.equal(feedback.count, 2);
  assert.equal(feedback.previous.id, 'previous');
  assert.equal(feedback.ratingDelta, 0.5);
});

test('trend series parses grind setting and total time', () => {
  const logs = [
    { id: 'a', setting: '25 clicks', time: '2:35', acidity: '8', sweetness: '7.5', cleanCup: '8.5', rating: '8' },
    { id: 'b', setting: '26', time: '2:20', acidity: '8.5', sweetness: '8', cleanCup: '9', rating: '8.5' }
  ];
  assert.deepEqual(buildTrendSeries(logs, 'setting')[0].points.map((point) => point.x), [25, 26]);
  assert.deepEqual(buildTrendSeries(logs, 'time')[0].points.map((point) => point.x), [140, 155]);
  assert.equal(parseDurationSeconds('1:02:03'), 3723);
});

test('uses grinder-specific ranges and steps for grind setting controls', () => {
  assert.equal(getGrinderSettingConfig('1Zpresso K-Ultra').step, 0.1);
  assert.equal(getGrinderSettingConfig('1Zpresso K Ultra').id, '1zpresso-k-ultra');
  assert.equal(getGrinderSettingConfig('Fellow Ode Brew Grinder Gen 2').max, 11);
  assert.equal(getGrinderSettingConfig('Baratza Encore ESP').step, 1);
  assert.equal(getGrinderSettingConfig('Baratza Encore ESP').id, 'baratza-encore-esp');
  assert.equal(getGrinderSettingConfig('Baratza Encore').id, 'baratza-encore');
  assert.equal(getGrinderSettingConfig('Baratza Virtuoso+').id, 'baratza-virtuoso-plus');
  assert.equal(getGrinderSettingConfig('Comandante C40 Red Clix').id, 'comandante-c40-red-clix');
  assert.equal(getGrinderSettingConfig('TIMEMORE C3 ESP Pro').id, 'timemore-c-esp-series');
  assert.equal(getGrinderSettingConfig('Porlex Mini Grinder II').id, 'porlex-ii');
  assert.equal(getGrinderSettingConfig('Varia VS3 Gen 2').id, 'varia-vs3');
  assert.equal(getGrinderSettingConfig('Acaia Orbit').id, 'acaia-orbit');
  assert.equal(getGrinderSettingConfig('Niche Duo Filter Burr').id, 'niche-duo-filter');
  assert.equal(getGrinderSettingConfig('Breville Smart Grinder Pro').id, 'breville-smart-grinder-pro');
  assert.equal(getGrinderSettingConfig('自訂磨豆機'), null);
});

test('changing grinder identity resets stale settings before bean adjustments', () => {
  assert.notEqual(grinderSettingIdentity('C40'), grinderSettingIdentity('1Zpresso K-Ultra'));
  assert.equal(defaultGrindSettingForGrinder('1Zpresso K-Ultra'), '8.5');
  assert.equal(defaultGrindSettingForGrinder('未收錄磨豆機'), '');
  assert.equal(grinderSettingIdentity('C40'), grinderSettingIdentity('Comandante C40 MK4'));
});

test('grind setting plus and minus preserve the grinder unit', () => {
  assert.equal(adjustGrindSetting('25 clicks', 1, 'Comandante C40 MK4'), '26 clicks');
  assert.equal(adjustGrindSetting('6.5', -1, '1Zpresso K-Ultra'), '6.4');
  assert.equal(formatGrindSettingValue(90, 'KINGrinder K6'), '90 clicks');
  assert.equal(settingNumberForGrinder('99 clicks', 'Baratza Encore ESP'), 40);
});

test('suggests a manufacturer pour-over starting point with small bean adjustments', () => {
  const baseline = suggestGrindSetting('1Zpresso K-Ultra', {
    roastLevel: '中焙',
    process: 'Washed',
    dose: 16,
    pours: 3
  });
  assert.equal(baseline.available, true);
  assert.equal(baseline.setting, 8.5);
  assert.equal(baseline.basis, 'manufacturer-start');
  assert.match(baseline.source.url, /1zpresso/);

  const lightOnePour = suggestGrindSetting('Comandante C40 MK4', {
    roastLevel: '極淺焙',
    process: 'Washed',
    dose: 16,
    pours: 1
  });
  assert.equal(lightOnePour.setting < 25, true);
  assert.equal(lightOnePour.setting >= 18, true);
  assert.match(lightOnePour.reasons.join(' '), /極淺焙/);
  assert.match(lightOnePour.reasons.join(' '), /一刀流/);
});

test('grinder recommendation remains primary when a Chinese bean is not in the library', () => {
  const suggestion = suggestGrindSetting('1Zpresso K-Ultra', {
    beanName: '自家中文豆名',
    country: '未收錄產區',
    roastLevel: '',
    process: '',
    dose: 16,
    pours: 2
  }, [
    { bean: '自家中文豆名', grinder: 'C40', setting: '25 clicks', rating: '9' }
  ]);

  assert.equal(suggestion.available, true);
  assert.equal(suggestion.basis, 'manufacturer-start');
  assert.equal(suggestion.formatted, '8.5');
});

test('an unknown grinder never receives a numeric suggestion even with matching bean history', () => {
  const suggestion = suggestGrindSetting('未收錄磨豆機', {
    beanName: '自家中文豆名'
  }, [
    { bean: '自家中文豆名', grinder: '未收錄磨豆機', setting: '25 clicks', rating: '9.5' }
  ]);

  assert.equal(suggestion.available, false);
  assert.equal(suggestion.basis, 'unsupported-grinder');
  assert.equal(suggestion.formatted, '');
  assert.match(suggestion.reasons[0], /不會沿用上一部磨豆機/);
});

test('prefers the best-rated same-bean record for the selected grinder', () => {
  const suggestion = suggestGrindSetting('C40', {
    beanProfileId: 'bean-1',
    beanName: 'Guji',
    country: 'Ethiopia',
    roastLevel: '淺焙'
  }, [
    { beanProfileId: 'bean-1', grinder: 'Comandante C40 MK4', setting: '27 clicks', rating: '8.2', date: '2026-07-01' },
    { beanProfileId: 'bean-1', grinder: 'C40', setting: '29 clicks', rating: '8.8', date: '2026-07-02' },
    { beanProfileId: 'bean-2', grinder: 'C40', setting: '31 clicks', rating: '9.5', date: '2026-07-03' },
    { beanProfileId: 'bean-1', grinder: 'KINGrinder K6', setting: '90 clicks', rating: '9.2', date: '2026-07-04' }
  ]);
  assert.equal(suggestion.basis, 'personal-history');
  assert.equal(suggestion.formatted, '29 clicks');
  assert.match(suggestion.reasons[0], /8.8/);
});

test('does not invent a universal setting for calibration-sensitive grinders', () => {
  const unsupported = suggestGrindSetting('DF64 Gen 2', {
    beanName: 'Guji',
    roastLevel: '淺焙'
  });
  assert.equal(unsupported.available, false);
  assert.equal(unsupported.basis, 'calibration-sensitive');

  const learned = suggestGrindSetting('DF64 Gen 2', {
    beanName: 'Guji',
    country: 'Ethiopia'
  }, [
    { bean: 'Guji', country: 'Ethiopia', grinder: 'DF64', setting: '63.5', rating: '8.7' }
  ]);
  assert.equal(learned.available, true);
  assert.equal(learned.basis, 'personal-history');
  assert.equal(learned.formatted, '63.5');
});

test('recipe card model uses supported PNG sizes and excludes personal fields', () => {
  const model = buildRecipeCardModel({
    beanName: 'Guji',
    country: 'Ethiopia',
    roastLevel: '淺焙',
    dose: 16,
    ratio: 15.6,
    bloomMultiplier: 3,
    pours: 3,
    email: 'private@example.com',
    notes: '私人備註'
  }, 'portrait');
  assert.equal(model.width, 1080);
  assert.equal(model.height, 1920);
  assert.equal(model.recipe.water, 249.6);
  assert.equal(model.bean.roastLevel, '淺焙');
  assert.doesNotMatch(JSON.stringify(model), /private@example|私人備註/);
});

test('canvas PNG output requests an image/png blob', async () => {
  let requestedType = '';
  const canvas = {
    toBlob(callback, type) {
      requestedType = type;
      callback(new Blob(['png'], { type }));
    }
  };
  const blob = await canvasToPngBlob(canvas);
  assert.equal(requestedType, 'image/png');
  assert.equal(blob.type, 'image/png');
});

test('links cupping records to one unambiguous saved bean', () => {
  const profiles = [
    { id: 'bean-1', beanName: 'Guji', country: 'Ethiopia' },
    { id: 'bean-2', beanName: 'Nyeri', country: 'Kenya' }
  ];
  const logs = [
    { id: 'cup-1', bean: 'Guji', country: 'Ethiopia', date: '2026-07-01' },
    { id: 'cup-2', beanProfileId: 'manual-link', bean: 'Guji', country: 'Ethiopia' }
  ];
  const linked = linkCuppingRecordsToProfiles(logs, profiles);
  assert.equal(linked[0].beanProfileId, 'bean-1');
  assert.equal(linked[1].beanProfileId, 'manual-link');
  assert.deepEqual(findCuppingRecordsForBean(linked, profiles[0]).map((record) => record.id), ['cup-1']);
});

test('leaves ambiguous legacy cupping records unlinked', () => {
  const profiles = [
    { id: 'bean-1', beanName: 'Guji', country: 'Ethiopia' },
    { id: 'bean-2', beanName: 'Guji', country: 'Ethiopia' }
  ];
  const [record] = linkCuppingRecordsToProfiles([{ id: 'cup-1', bean: 'Guji', country: 'Ethiopia' }], profiles);
  assert.equal(record.beanProfileId, undefined);
  assert.equal(findCuppingRecordsForBean([record], profiles[0]).length, 0);
  assert.equal(findCuppingRecordsForBean([record], profiles[1]).length, 0);
});

test('migrates legacy records to v4 and links matching cupping data', () => {
  const migrated = migrateData({
    brewLogs: [{ id: 'old' }],
    beanProfiles: [{ id: 'bean-1', beanName: 'Guji', country: 'Ethiopia' }],
    cuppingLogs: [{ id: 'cup-1', bean: 'Guji', country: 'Ethiopia' }],
    preferences: { rememberLastBrew: false }
  });
  assert.equal(migrated.schemaVersion, 4);
  assert.equal(migrated.brewLogs[0].id, 'old');
  assert.equal(migrated.cuppingLogs[0].beanProfileId, 'bean-1');
  assert.equal(migrated.preferences.rememberLastBrew, false);
  assert.equal(migrated.preferences.alertsEnabled, true);
});

test('reference library v1 meets coverage and source requirements', () => {
  const counts = referenceCounts();
  assert.ok(counts.origin >= 12);
  assert.ok(counts.variety >= 20);
  assert.ok(counts.process >= 10);
  assert.ok(counts.market >= 15);
  assert.equal(new Set(coffeeReferenceItems.map((item) => item.id)).size, coffeeReferenceItems.length);
  assert.ok(coffeeReferenceItems.every((item) => item.title && item.description && item.tendencies.length));
  assert.ok(coffeeReferenceItems.every((item) => item.sourceIds.every((sourceId) => referenceSources[sourceId])));
  assert.ok(marketCoffeeBeans.every((item) => ['hk', 'tw', 'jp'].includes(item.marketRegion)));
  assert.ok(marketCoffeeBeans.every((item) => item.officialUrl.startsWith('https://')));
  assert.ok(marketCoffeeBeans.every((item) => item.subtitle && item.facts.some((fact) => fact.label === '查證日期')));
});

test('reference search supports Chinese, English, category and market filters', () => {
  assert.ok(filterReferenceItems('Ethiopia').some((item) => item.id === 'origin-ethiopia'));
  assert.ok(filterReferenceItems('水洗', 'process').some((item) => item.id === 'process-washed'));
  assert.ok(filterReferenceItems('SL28', 'variety').some((item) => item.id === 'variety-sl28'));
  assert.equal(filterReferenceItems('SL28', 'origin').some((item) => item.category === 'variety'), false);
  assert.ok(filterReferenceItems('Royal Lilac', 'market', 'hk').some((item) => item.id === 'market-hk-colour-brown-royal-lilac'));
  assert.ok(filterReferenceItems('卡布里布理', 'market', 'tw').some((item) => item.id === 'market-tw-fika-capulypuly'));
  assert.ok(filterReferenceItems('Seasonal Blend', 'market', 'jp').some((item) => item.id === 'market-jp-kurasu-natsu-ake-2026'));
  assert.equal(filterReferenceItems('', 'market', 'hk').length, 5);
  assert.equal(filterReferenceItems('', 'market', 'tw').length, 5);
  assert.equal(filterReferenceItems('', 'market', 'jp').length, 5);
});

test('CSV escapes commas and quotes', () => {
  const csv = rowsToCsv([{ bean: 'Ethiopia, Guji', notes: '"floral"' }]);
  assert.match(csv, /"Ethiopia, Guji"/);
  assert.match(csv, /""floral""/);
});
