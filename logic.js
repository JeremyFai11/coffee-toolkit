export function clampNumber(value, min, max, fallback = min) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function calculateWater(dose, ratio) {
  const safeDose = clampNumber(dose, 1, 200, 16);
  const safeRatio = clampNumber(ratio, 5, 30, 15.625);
  return Math.round(safeDose * safeRatio * 10) / 10;
}

export function calculateBloom(dose, multiplier = 3) {
  const safeDose = clampNumber(dose, 1, 200, 16);
  const safeMultiplier = clampNumber(multiplier, 1, 5, 3);
  return Math.round(safeDose * safeMultiplier * 10) / 10;
}

export function buildPourPlan({ dose, ratio, bloomMultiplier = 3, pours = 3 }) {
  const water = calculateWater(dose, ratio);
  const bloom = Math.min(water, calculateBloom(dose, bloomMultiplier));
  const remaining = Math.max(0, water - bloom);
  const pourCount = Math.round(clampNumber(pours, 1, 6, 3));
  const each = Math.round((remaining / pourCount) * 10) / 10;
  const steps = [{ label: '悶蒸', target: bloom }];
  let cumulative = bloom;

  for (let i = 1; i <= pourCount; i += 1) {
    cumulative = i === pourCount ? water : Math.round((cumulative + each) * 10) / 10;
    steps.push({ label: `第 ${i} 段注水`, target: cumulative });
  }

  return { water, bloom, steps };
}

export function formatDuration(totalSeconds = 0) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const minutesPart = Math.floor(seconds / 60);
  const secondsPart = String(seconds % 60).padStart(2, '0');
  return `${minutesPart}:${secondsPart}`;
}

export function buildTimerSchedule(recipe = {}, options = {}) {
  const bloomSeconds = Math.round(clampNumber(options.bloomSeconds, 15, 120, 45));
  const pourIntervalSeconds = Math.round(clampNumber(options.pourIntervalSeconds, 10, 120, 30));
  const finalDrawdownSeconds = Math.round(clampNumber(options.finalDrawdownSeconds, 15, 180, 45));
  const plan = Array.isArray(recipe.steps) && recipe.steps.length
    ? { water: Number(recipe.water) || recipe.steps.at(-1).target, steps: recipe.steps }
    : buildPourPlan(recipe);
  const stages = plan.steps.map((step, index) => {
    const startsAt = index === 0 ? 0 : bloomSeconds + ((index - 1) * pourIntervalSeconds);
    return {
      index,
      label: step.label,
      target: step.target,
      startsAt,
      targetTime: formatDuration(startsAt)
    };
  });
  const completionAt = (stages.at(-1)?.startsAt || 0) + finalDrawdownSeconds;

  return {
    stages,
    completionAt,
    completionTime: formatDuration(completionAt),
    water: plan.water
  };
}

export function getTimerState(schedule = {}, elapsedSeconds = 0) {
  const elapsed = Math.max(0, Number(elapsedSeconds) || 0);
  const stages = Array.isArray(schedule.stages) ? schedule.stages : [];
  const completionAt = Math.max(0, Number(schedule.completionAt) || 0);
  const completed = stages.length > 0 && elapsed >= completionAt;

  if (!stages.length) {
    return {
      completed: false,
      current: null,
      next: null,
      targetWater: 0,
      secondsToNext: 0
    };
  }

  if (completed) {
    return {
      completed: true,
      current: null,
      next: null,
      targetWater: schedule.water ?? stages.at(-1).target,
      secondsToNext: 0
    };
  }

  let currentIndex = 0;
  stages.forEach((stage, index) => {
    if (elapsed >= stage.startsAt) currentIndex = index;
  });
  const current = stages[currentIndex];
  const nextStage = stages[currentIndex + 1];
  const next = nextStage || {
    index: stages.length,
    label: '完成沖煮',
    startsAt: completionAt,
    targetTime: formatDuration(completionAt),
    target: schedule.water ?? stages.at(-1).target
  };

  return {
    completed: false,
    current,
    next,
    targetWater: current.target,
    secondsToNext: Math.max(0, Math.ceil(next.startsAt - elapsed))
  };
}

export function shouldShowTimerRecordPrompt(timerMode = 'idle', timerState = {}) {
  return timerMode === 'completed' || Boolean(timerState.completed);
}

export function calculateCuppingTotal(scores = {}) {
  const keys = ['fragrance', 'flavor', 'aftertaste', 'acidity', 'body', 'balance', 'sweetness', 'cleanCup', 'overall'];
  return Math.round(keys.reduce((sum, key) => sum + clampNumber(scores[key], 0, 10, 0), 0) * 10) / 10;
}

export function normalizeProfileValue(value) {
  return String(value ?? '').trim().toLocaleLowerCase();
}

export function upsertProfile(profiles = [], profile = {}, identityFields = []) {
  const safeProfiles = Array.isArray(profiles) ? profiles : [];
  const fingerprint = (item) => identityFields.map((field) => normalizeProfileValue(item[field])).join('|');
  const target = fingerprint(profile);
  const existingIndex = safeProfiles.findIndex((item) => fingerprint(item) === target);

  if (existingIndex === -1) return [profile, ...safeProfiles];

  return safeProfiles.map((item, index) => index === existingIndex
    ? { ...item, ...profile, id: item.id || profile.id }
    : item);
}

export function matchesBeanProfile(log = {}, profile = {}) {
  if (!profile || !normalizeProfileValue(profile.beanName)) return false;
  if (log.beanProfileId && profile.id) return log.beanProfileId === profile.id;
  const logBean = normalizeProfileValue(log.bean || log.beanName);
  const profileBean = normalizeProfileValue(profile.beanName);
  if (!logBean || logBean !== profileBean) return false;
  const logCountry = normalizeProfileValue(log.country || log.origin);
  const profileCountry = normalizeProfileValue(profile.country);
  return !logCountry || !profileCountry || logCountry === profileCountry;
}

export function findComparableBrews(logs = [], profile = {}) {
  if (!Array.isArray(logs)) return [];
  return logs
    .filter((log) => matchesBeanProfile(log, profile))
    .sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')));
}

export function buildQuickBrewLogPrefill(recipe = {}, elapsedSeconds = null) {
  const plan = Number(recipe.water) > 0 ? recipe : { ...recipe, ...buildPourPlan(recipe) };
  const seconds = Number(elapsedSeconds);
  return {
    country: recipe.country || '',
    bean: recipe.beanName || '',
    variety: recipe.variety || '',
    process: recipe.process || '',
    roaster: recipe.roaster || '',
    roastLevel: recipe.roastLevel || '',
    grinder: recipe.grinder || '',
    setting: recipe.grindSetting || '',
    dripper: recipe.dripper || '',
    filter: recipe.filter || '',
    kettle: recipe.kettle || '',
    scale: recipe.scale || '',
    dose: recipe.dose || '',
    water: plan.water || '',
    temperature: recipe.temperature || '',
    time: Number.isFinite(seconds) && seconds > 0 ? formatDuration(seconds) : '',
    otherEquipment: recipe.otherEquipment || ''
  };
}

export function buildBrewLogFeedback(logs = [], currentRecord = {}, profile = {}) {
  const comparisonProfile = profile?.beanName
    ? profile
    : {
        id: currentRecord.beanProfileId || '',
        beanName: currentRecord.bean || currentRecord.beanName || '',
        country: currentRecord.country || currentRecord.origin || ''
      };
  const comparable = findComparableBrews(logs, comparisonProfile);
  const previous = comparable.find((record) => record.id !== currentRecord.id) || null;
  const currentRating = Number(currentRecord.rating);
  const previousRating = Number(previous?.rating);
  const ratingDelta = previous
    && Number.isFinite(currentRating)
    && Number.isFinite(previousRating)
    && currentRecord.rating !== ''
    && previous.rating !== ''
    ? Math.round((currentRating - previousRating) * 10) / 10
    : null;
  return { count: comparable.length, previous, ratingDelta };
}

export function findCuppingRecordsForBean(logs = [], profile = {}) {
  if (!Array.isArray(logs) || !profile?.id) return [];
  return logs
    .filter((log) => log?.beanProfileId === profile.id)
    .sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')));
}

export function linkCuppingRecordsToProfiles(logs = [], profiles = []) {
  const safeLogs = Array.isArray(logs) ? logs : [];
  const safeProfiles = Array.isArray(profiles) ? profiles : [];
  return safeLogs.map((log) => {
    if (log?.beanProfileId) return log;
    const matchingProfiles = safeProfiles.filter((profile) => matchesBeanProfile(log, profile));
    if (matchingProfiles.length !== 1) return log;
    return { ...log, beanProfileId: matchingProfiles[0].id };
  });
}

const comparisonFields = [
  ['date', '日期'],
  ['roastLevel', '烘焙程度'],
  ['grinder', '磨豆機'],
  ['setting', '刻度'],
  ['dose', '粉量', 'g'],
  ['water', '水量', 'g'],
  ['temperature', '水溫', '°C'],
  ['time', '總時間'],
  ['dripper', '濾杯'],
  ['filter', '濾紙'],
  ['rating', '評分', ' / 10']
];

export function buildComparisonRows(records = []) {
  const selected = Array.isArray(records) ? records.slice(0, 5) : [];
  return comparisonFields.map(([key, label, suffix = '']) => ({
    key,
    label,
    values: selected.map((record) => {
      const value = record?.[key];
      return value === undefined || value === null || value === '' ? '—' : `${value}${suffix}`;
    })
  }));
}

export function parseDurationSeconds(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text);
  const parts = text.split(':').map(Number);
  if (parts.some((part) => !Number.isFinite(part))) return null;
  if (parts.length === 2) return Math.max(0, (parts[0] * 60) + parts[1]);
  if (parts.length === 3) return Math.max(0, (parts[0] * 3600) + (parts[1] * 60) + parts[2]);
  return null;
}

export function parseNumericSetting(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const match = String(value ?? '').replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

const grinderSettingConfigs = [
  { aliases: ['comandante c40', 'c40'], min: 0, max: 50, step: 1, defaultValue: 25, precision: 0, unit: 'clicks', help: 'Comandante clicks' },
  { aliases: ['1zpresso k-ultra', 'k-ultra'], min: 0, max: 12, step: 0.1, defaultValue: 6.5, precision: 1, unit: '', help: '每小格 0.1；每圈 100 clicks' },
  { aliases: ['1zpresso zp6 special', 'zp6 special', 'zp6'], min: 0, max: 9, step: 0.1, defaultValue: 5, precision: 1, unit: '', help: '外置刻度，每小格 0.1' },
  { aliases: ['1zpresso x-ultra', 'x-ultra'], min: 0, max: 10, step: 0.1, defaultValue: 6, precision: 1, unit: '', help: '外置刻度，每小格 0.1' },
  { aliases: ['1zpresso q2', '1zpresso q air', 'q2', 'q air'], min: 0, max: 90, step: 1, defaultValue: 45, precision: 0, unit: 'clicks', help: '由歸零點計算 clicks' },
  { aliases: ['kingrinder k6', 'k6'], min: 0, max: 180, step: 1, defaultValue: 90, precision: 0, unit: 'clicks', help: '每圈 60 clicks' },
  { aliases: ['fellow ode brew grinder gen 2', 'fellow ode gen 2', 'fellow ode', 'ode gen 2'], min: 1, max: 11, step: 1 / 3, defaultValue: 16 / 3, precision: 2, unit: '', help: '1–11，共 31 格；0.33 約等於一小格' },
  { aliases: ['fellow opus 2', 'fellow opus', 'opus 2', 'opus'], min: 1, max: 11, step: 0.25, defaultValue: 6, precision: 2, unit: '', help: '外環 1–11，每小格 0.25' },
  { aliases: ['baratza encore esp', 'baratza encore', 'baratza virtuoso+', 'encore esp', 'virtuoso+'], min: 1, max: 40, step: 1, defaultValue: 25, precision: 0, unit: '', help: '機身刻度 1–40' },
  { aliases: ['timemore sculptor 064s', 'timemore sculptor 078s', 'sculptor 064s', 'sculptor 078s'], min: 0, max: 18, step: 0.1, defaultValue: 8, precision: 1, unit: '', help: 'S 型號為無段微調' },
  { aliases: ['timemore sculptor 064', 'timemore sculptor 078', 'sculptor 064', 'sculptor 078'], min: 0, max: 18, step: 0.5, defaultValue: 8, precision: 1, unit: '', help: '手沖型號為 36 格' },
  { aliases: ['timemore c2', 'timemore c3', 'timemore c3s', 'chestnut c2', 'chestnut c3'], min: 0, max: 36, step: 1, defaultValue: 18, precision: 0, unit: 'clicks', help: '由歸零點計算 clicks' },
  { aliases: ['df64 gen 2', 'df64'], min: 0, max: 100, step: 0.1, defaultValue: 60, precision: 1, unit: '', help: '無段刻度；以機身指針為準' },
  { aliases: ['mahlkönig ek43', 'mahlkonig ek43', 'ek43'], min: 0, max: 16, step: 0.1, defaultValue: 9, precision: 1, unit: '', help: '無段刻度；以機身指針為準' },
  { aliases: ['mahlkönig x54', 'mahlkonig x54', 'x54'], min: 1, max: 35, step: 1, defaultValue: 25, precision: 0, unit: '', help: '機身刻度 1–35' }
];

export function getGrinderSettingConfig(grinder = '') {
  const name = normalizeProfileValue(grinder);
  if (!name) return null;
  const config = grinderSettingConfigs.find((item) => item.aliases.some((alias) => name.includes(alias)));
  if (!config) return null;
  const { aliases, ...publicConfig } = config;
  return publicConfig;
}

export function settingNumberForGrinder(value, grinder = '') {
  const parsed = parseNumericSetting(value);
  const config = getGrinderSettingConfig(grinder);
  if (parsed === null || !config) return parsed;
  const clamped = Math.min(config.max, Math.max(config.min, parsed));
  const steps = Math.round((clamped - config.min) / config.step);
  return Number((config.min + (steps * config.step)).toFixed(config.precision));
}

export function formatGrindSettingValue(value, grinder = '') {
  const config = getGrinderSettingConfig(grinder);
  const numeric = settingNumberForGrinder(value, grinder);
  if (numeric === null) return String(value ?? '');
  if (!config) return String(numeric);
  const formatted = Number(numeric.toFixed(config.precision)).toString();
  return config.unit ? `${formatted} ${config.unit}` : formatted;
}

export function adjustGrindSetting(value, direction, grinder = '') {
  const config = getGrinderSettingConfig(grinder);
  const parsed = parseNumericSetting(value);
  const delta = Number(direction) < 0 ? -1 : 1;
  if (!config) {
    if (parsed === null) return String(value ?? '');
    return String(value).replace(/-?\d+(?:[.,]\d+)?/, String(parsed + delta));
  }
  const current = parsed === null ? config.defaultValue : parsed;
  const next = Math.min(config.max, Math.max(config.min, current + (config.step * delta)));
  return formatGrindSettingValue(next, grinder);
}

const trendMetrics = [
  ['acidity', '酸質'],
  ['sweetness', '甜感'],
  ['cleanCup', '乾淨度'],
  ['rating', '整體評分']
];

export function buildTrendSeries(logs = [], xAxis = 'setting') {
  const safeLogs = Array.isArray(logs) ? logs : [];
  const xParser = xAxis === 'time' ? parseDurationSeconds : parseNumericSetting;
  return trendMetrics.map(([key, label]) => ({
    key,
    label,
    points: safeLogs.flatMap((log) => {
      const x = xParser(log[xAxis]);
      const rawY = log[key];
      const y = rawY === '' || rawY === undefined || rawY === null ? null : Number(rawY);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
      return [{
        id: log.id,
        date: log.date || '',
        x,
        y: clampNumber(y, 0, 10, 0)
      }];
    }).sort((a, b) => a.x - b.x)
  }));
}

export function migrateData(raw = {}) {
  const safeRaw = raw && typeof raw === 'object' ? raw : {};
  const preferences = safeRaw.preferences && typeof safeRaw.preferences === 'object'
    ? safeRaw.preferences
    : {};
  const beanProfiles = Array.isArray(safeRaw.beanProfiles) ? safeRaw.beanProfiles : [];
  const cuppingLogs = linkCuppingRecordsToProfiles(
    Array.isArray(safeRaw.cuppingLogs) ? safeRaw.cuppingLogs : [],
    beanProfiles
  );
  return {
    ...safeRaw,
    schemaVersion: 4,
    brewLogs: Array.isArray(safeRaw.brewLogs) ? safeRaw.brewLogs : [],
    grindLogs: Array.isArray(safeRaw.grindLogs) ? safeRaw.grindLogs : [],
    cuppingLogs,
    beanProfiles,
    equipmentProfiles: Array.isArray(safeRaw.equipmentProfiles) ? safeRaw.equipmentProfiles : [],
    preferences: {
      rememberLastBrew: preferences.rememberLastBrew !== false,
      lastBrew: preferences.lastBrew || null,
      alertsEnabled: preferences.alertsEnabled !== false
    }
  };
}

export function buildRecipeCardModel(recipe = {}, format = 'square') {
  const portrait = format === 'portrait';
  const plan = Array.isArray(recipe.steps) && recipe.steps.length ? recipe : { ...recipe, ...buildPourPlan(recipe) };
  const schedule = buildTimerSchedule(plan);
  return {
    format: portrait ? 'portrait' : 'square',
    width: 1080,
    height: portrait ? 1920 : 1080,
    bean: {
      title: String(recipe.beanName || '今日手沖配方'),
      meta: [recipe.country, recipe.variety, recipe.process].filter(Boolean).join(' · '),
      roaster: String(recipe.roaster || ''),
      roastDate: String(recipe.roastDate || ''),
      roastLevel: String(recipe.roastLevel || '')
    },
    recipe: {
      dose: Number(recipe.dose) || 0,
      water: Number(plan.water) || 0,
      ratio: String(recipe.ratio || ''),
      temperature: Number(recipe.temperature) || 0
    },
    equipment: [
      [recipe.grinder, recipe.grindSetting].filter(Boolean).join(' '),
      recipe.dripper,
      recipe.filter,
      recipe.kettle,
      recipe.scale
    ].filter(Boolean).map(String),
    steps: schedule.stages.map((stage) => ({
      label: stage.label,
      target: Number(stage.target) || 0,
      targetTime: stage.targetTime
    }))
  };
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (!canvas || typeof canvas.toBlob !== 'function') {
      reject(new TypeError('需要支援 Canvas 的瀏覽器。'));
      return;
    }
    canvas.toBlob((blob) => {
      if (blob?.type === 'image/png') resolve(blob);
      else reject(new Error('無法建立 PNG 圖片。'));
    }, 'image/png');
  });
}

export function csvEscape(value) {
  const text = String(value ?? '');
  if (/[,"\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export function rowsToCsv(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return '';
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  return [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(','))
  ].join('\n');
}
