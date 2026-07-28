import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustGrindSetting,
  buildComparisonRows,
  buildPourPlan,
  buildRecipeCardModel,
  buildTimerSchedule,
  buildTrendSeries,
  calculateBloom,
  calculateCuppingTotal,
  calculateWater,
  canvasToPngBlob,
  findComparableBrews,
  formatGrindSettingValue,
  getGrinderSettingConfig,
  getTimerState,
  migrateData,
  parseDurationSeconds,
  rowsToCsv,
  settingNumberForGrinder,
  upsertProfile
} from '../logic.js';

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
    { id: 'a', beanProfileId: 'bean-1', bean: 'Guji', date: '2026-07-01', grinder: 'C40', setting: '25 clicks', dose: '16', water: '250', temperature: '93', time: '2:35', dripper: 'V60', filter: 'Abaca+', rating: '8' },
    { id: 'b', bean: 'Guji', country: 'Ethiopia', date: '2026-07-02', grinder: 'C40', setting: '26 clicks' },
    { id: 'c', beanProfileId: 'bean-2', bean: 'Nyeri', date: '2026-07-03' }
  ];
  const records = findComparableBrews(logs, profile);
  assert.deepEqual(records.map((record) => record.id), ['b', 'a']);
  const rows = buildComparisonRows(records);
  assert.deepEqual(rows.map((row) => row.label), ['日期', '磨豆機', '刻度', '粉量', '水量', '水溫', '總時間', '濾杯', '濾紙', '評分']);
  assert.equal(rows.find((row) => row.key === 'dose').values[1], '16g');
});

test('comparison output is limited to five records', () => {
  const rows = buildComparisonRows(Array.from({ length: 6 }, (_, index) => ({ date: `2026-07-0${index + 1}` })));
  assert.equal(rows.find((row) => row.key === 'date').values.length, 5);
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
  assert.equal(getGrinderSettingConfig('Fellow Ode Brew Grinder Gen 2').max, 11);
  assert.equal(getGrinderSettingConfig('Baratza Encore ESP').step, 1);
  assert.equal(getGrinderSettingConfig('自訂磨豆機'), null);
});

test('grind setting plus and minus preserve the grinder unit', () => {
  assert.equal(adjustGrindSetting('25 clicks', 1, 'Comandante C40 MK4'), '26 clicks');
  assert.equal(adjustGrindSetting('6.5', -1, '1Zpresso K-Ultra'), '6.4');
  assert.equal(formatGrindSettingValue(90, 'KINGrinder K6'), '90 clicks');
  assert.equal(settingNumberForGrinder('99 clicks', 'Baratza Encore ESP'), 40);
});

test('recipe card model uses supported PNG sizes and excludes personal fields', () => {
  const model = buildRecipeCardModel({
    beanName: 'Guji',
    country: 'Ethiopia',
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

test('migrates legacy records and adds v3 local preferences', () => {
  const migrated = migrateData({ brewLogs: [{ id: 'old' }], preferences: { rememberLastBrew: false } });
  assert.equal(migrated.schemaVersion, 3);
  assert.equal(migrated.brewLogs[0].id, 'old');
  assert.deepEqual(migrated.beanProfiles, []);
  assert.equal(migrated.preferences.rememberLastBrew, false);
  assert.equal(migrated.preferences.alertsEnabled, true);
});

test('CSV escapes commas and quotes', () => {
  const csv = rowsToCsv([{ bean: 'Ethiopia, Guji', notes: '"floral"' }]);
  assert.match(csv, /"Ethiopia, Guji"/);
  assert.match(csv, /""floral""/);
});
