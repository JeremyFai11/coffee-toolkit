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

const grinderSources = {
  comandante: {
    label: 'Comandante 官方 FAQ',
    url: 'https://comandantegrinder.com/pages/faq'
  },
  oneZpresso: {
    label: '1Zpresso 官方手沖調校指南',
    url: 'https://1zpresso.coffee/how-to-dial-in-the-perfect-grind-size-for-pour-over-coffee/'
  },
  kingrinder: {
    label: 'KINGrinder 官方研磨刻度表',
    url: 'https://www.kingrinder.com/_blog'
  },
  fellow: {
    label: 'Fellow 官方手沖指南',
    url: 'https://fellowproducts.com/pages/how-to-pour-over'
  },
  fellowOpus: {
    label: 'Fellow 官方 Opus 手沖配方',
    url: 'https://fellowproducts.com/blogs/brew-talks/fellows-take-on-onyx-monarch-brew-guide'
  },
  baratza: {
    label: 'Baratza 官方 V60 指南',
    url: 'https://www.baratza.com/en-us/blog/brew-guides/hario-v60-brew-guide'
  },
  porlex: {
    label: 'Porlex 官方 Mini／Tall II 指南',
    url: 'https://www.porlexgrinders.com/products/porlex-mini-grinder-ii'
  },
  varia: {
    label: 'Varia 官方 VS3 資料',
    url: 'https://www.variabrewing.com/products/varia-vs3-grinder'
  },
  acaia: {
    label: 'Acaia Orbit 官方說明書',
    url: 'https://cdn.acaia.co/web/2025_doc/manual/orbit/Orbit_MAN_AECF12001_EN.pdf'
  },
  niche: {
    label: 'Niche 官方手沖指南',
    url: 'https://www.nichecoffee.co.uk/blogs/exploring-coffee/pour-over-coffee-refined-simplicity-for-delicious-coffee-at-home'
  },
  breville: {
    label: 'Breville Smart Grinder Pro 官方說明書',
    url: 'https://www.breville.com/content/dam/breville/us/assets/miscellaneous/instruction-manual/coffee-grinders/BCG820-instruction-manual.pdf'
  },
  hario: {
    label: 'HARIO 官方磨豆機調校資料',
    url: 'https://global.hario.com/faq/grinder_3_en.pdf'
  }
};

const grinderSettingConfigs = [
  {
    id: 'comandante-c40-red-clix',
    aliases: ['comandante c40 red clix', 'c40 red clix', 'red clix'],
    min: 0,
    max: 100,
    step: 1,
    defaultValue: 50,
    precision: 0,
    unit: 'clicks',
    help: 'Red Clix 與標準軸刻度不同；請勿直接套用標準 C40 clicks',
    source: grinderSources.comandante
  },
  {
    id: 'comandante-c40',
    aliases: ['comandante c40', 'c40'],
    min: 0,
    max: 50,
    step: 1,
    defaultValue: 25,
    precision: 0,
    unit: 'clicks',
    help: '由 click zero 起計',
    pourOver: { min: 18, max: 35, base: 25 },
    source: grinderSources.comandante
  },
  {
    id: '1zpresso-k-ultra',
    aliases: ['1zpresso k-ultra', '1zpresso k ultra', 'k-ultra', 'k ultra'],
    min: 0,
    max: 12,
    step: 0.1,
    defaultValue: 8.5,
    precision: 1,
    unit: '',
    help: '外置刻度；8.0–9.0 即由歸零起計 80–90 clicks',
    pourOver: { min: 8, max: 9, base: 8.5 },
    source: grinderSources.oneZpresso
  },
  {
    id: '1zpresso-zp6',
    aliases: ['1zpresso zp6 special', '1zpresso zp-6 special', 'zp6 special', 'zp-6 special', 'zp6'],
    min: 0,
    max: 9,
    step: 0.1,
    defaultValue: 4.5,
    precision: 1,
    unit: '',
    help: '外置刻度；4.0–5.0 即由歸零起計 40–50 clicks',
    pourOver: { min: 4, max: 5, base: 4.5 },
    source: grinderSources.oneZpresso
  },
  {
    id: '1zpresso-x-ultra',
    aliases: ['1zpresso x-ultra', '1zpresso x ultra', 'x-ultra', 'x ultra'],
    min: 0,
    max: 10,
    step: 0.1,
    defaultValue: 6,
    precision: 1,
    unit: '',
    help: '不同版本的圈數記法或會不同，請以歸零後實際刻度為準'
  },
  {
    id: '1zpresso-q-series',
    aliases: ['1zpresso q2', '1zpresso q air', 'q2', 'q air'],
    min: 0,
    max: 90,
    step: 1,
    defaultValue: 45,
    precision: 0,
    unit: 'clicks',
    help: '不同版本每圈格數不同，請由歸零點起計'
  },
  {
    id: '1zpresso-k-series',
    aliases: ['1zpresso k-max', '1zpresso k max', '1zpresso k-plus', '1zpresso k plus', '1zpresso k-pro', '1zpresso k pro', 'k-max', 'k-plus', 'k-pro'],
    min: 0,
    max: 12,
    step: 0.1,
    defaultValue: 7,
    precision: 1,
    unit: '',
    help: 'K-Pro／K-Plus／K-Max 每圈 90 格；與 K-Ultra 每圈 100 格不同',
    source: grinderSources.oneZpresso
  },
  {
    id: 'kingrinder-k6',
    aliases: ['kingrinder k6', 'k6'],
    min: 0,
    max: 180,
    step: 1,
    defaultValue: 90,
    precision: 0,
    unit: 'clicks',
    help: '由歸零起計；每圈 60 clicks',
    pourOver: { min: 60, max: 120, base: 90 },
    source: grinderSources.kingrinder
  },
  {
    id: 'fellow-ode-gen2',
    aliases: ['fellow ode brew grinder gen 2', 'fellow ode gen 2', 'fellow ode', 'ode gen 2'],
    min: 1,
    max: 11,
    step: 1 / 3,
    defaultValue: 5,
    precision: 2,
    unit: '',
    help: '1–11，共 31 格；0.33 約等於一小格',
    pourOver: { min: 4, max: 6, base: 5 },
    source: grinderSources.fellow
  },
  {
    id: 'fellow-opus',
    aliases: ['fellow opus 2', 'fellow opus', 'opus 2', 'opus'],
    min: 1,
    max: 11,
    step: 0.25,
    defaultValue: 5.75,
    precision: 2,
    unit: '',
    help: '外環 1–11，每小格 0.25',
    pourOver: { min: 5.25, max: 6.25, base: 5.75 },
    source: grinderSources.fellowOpus
  },
  {
    id: 'baratza-encore-esp',
    aliases: ['baratza encore esp', 'encore esp'],
    min: 1,
    max: 40,
    step: 1,
    defaultValue: 25,
    precision: 0,
    unit: '',
    help: '21–40 為官方標示的 filter brewing 區域',
    pourOver: { min: 21, max: 30, base: 25 },
    source: grinderSources.baratza
  },
  {
    id: 'baratza-virtuoso-plus',
    aliases: ['baratza virtuoso+', 'baratza virtuoso plus', 'virtuoso+', 'virtuoso plus'],
    min: 1,
    max: 40,
    step: 1,
    defaultValue: 23,
    precision: 0,
    unit: '',
    help: '機身刻度 1–40',
    pourOver: { min: 20, max: 26, base: 23 },
    source: grinderSources.baratza
  },
  {
    id: 'baratza-encore',
    aliases: ['baratza encore', 'encore'],
    min: 1,
    max: 40,
    step: 1,
    defaultValue: 23,
    precision: 0,
    unit: '',
    help: '機身刻度 1–40',
    pourOver: { min: 20, max: 26, base: 23 },
    source: grinderSources.baratza
  },
  {
    id: 'porlex-ii',
    aliases: ['porlex mini grinder ii', 'porlex mini ii', 'porlex tall grinder ii', 'porlex tall ii'],
    min: 0,
    max: 24,
    step: 1,
    defaultValue: 10,
    precision: 0,
    unit: 'clicks',
    help: '由完全鎖緊位置向粗方向起計；Mini II 與 Tall II 使用同代刻度',
    pourOver: { min: 9, max: 11, base: 10 },
    source: grinderSources.porlex
  },
  {
    id: 'varia-vs3',
    aliases: ['varia vs3 gen 2', 'varia vs3', 'vs3 gen 2'],
    min: 0,
    max: 12,
    step: 0.1,
    defaultValue: 9,
    precision: 1,
    unit: '',
    help: '無段調整；官方以 Filter #9／#10 作示例，刀盤及零點會影響讀數',
    pourOver: { min: 9, max: 10, base: 9.5 },
    source: grinderSources.varia
  },
  {
    id: 'acaia-orbit',
    aliases: ['acaia orbit', 'orbit grinder'],
    min: 0,
    max: 12,
    step: 0.1,
    defaultValue: 7.5,
    precision: 1,
    unit: '',
    help: '以刀盤接觸點為零點；官方 Manual pour over 為 +5 至 +10',
    pourOver: { min: 5, max: 10, base: 7.5 },
    source: grinderSources.acaia
  },
  {
    id: 'niche-zero',
    aliases: ['niche zero'],
    min: 0,
    max: 60,
    step: 0.1,
    defaultValue: 42.5,
    precision: 1,
    unit: '',
    help: '無段刻度；官方手沖指南建議 35–50',
    pourOver: { min: 35, max: 50, base: 42.5 },
    source: grinderSources.niche
  },
  {
    id: 'niche-duo-filter',
    aliases: ['niche duo filter burr', 'niche duo filter', 'niche duo'],
    min: 0,
    max: 60,
    step: 0.1,
    defaultValue: 47.5,
    precision: 1,
    unit: '',
    help: '以 Filter burr set 為準；官方手沖指南建議 40–55',
    pourOver: { min: 40, max: 55, base: 47.5 },
    source: grinderSources.niche
  },
  {
    id: 'breville-smart-grinder-pro',
    aliases: ['breville smart grinder pro', 'sage smart grinder pro', 'smart grinder pro', 'bcg820'],
    min: 1,
    max: 60,
    step: 1,
    defaultValue: 40,
    precision: 0,
    unit: '',
    help: '官方紙濾／drip filter 區域為 31–48；上刀盤校正會影響結果',
    pourOver: { min: 31, max: 48, base: 40 },
    source: grinderSources.breville
  },
  {
    id: 'hario-ceramic-slim',
    aliases: ['hario ceramic coffee mill mini-slim plus', 'hario mini-slim plus', 'hario ceramic slim', 'hario mss-1', 'mss-1'],
    min: 0,
    max: 24,
    step: 1,
    defaultValue: 12,
    precision: 0,
    unit: 'clicks',
    help: '官方只提供粒徑對照，未提供手沖專用起點；由鎖緊位置向粗方向起計',
    source: grinderSources.hario
  },
  {
    id: 'hario-v60-electric',
    aliases: ['hario v60 electric grinder', 'hario evcg-8b', 'evcg-8b'],
    min: 1,
    max: 44,
    step: 1,
    defaultValue: 22,
    precision: 0,
    unit: '',
    help: '共 44 段；官方沒有公開單一 V60 數字起點',
    source: grinderSources.hario
  },
  { id: 'timemore-sculptor-s', aliases: ['timemore sculptor 064s', 'timemore sculptor 078s', 'sculptor 064s', 'sculptor 078s'], min: 0, max: 18, step: 0.1, defaultValue: 8, precision: 1, unit: '', help: 'S 型號為無段微調；零點、刀盤及校正會影響讀數' },
  { id: 'timemore-sculptor', aliases: ['timemore sculptor 064', 'timemore sculptor 078', 'sculptor 064', 'sculptor 078'], min: 0, max: 18, step: 0.5, defaultValue: 8, precision: 1, unit: '', help: '手沖型號為 36 格；請按實際流速調校' },
  { id: 'timemore-c-esp-series', aliases: ['timemore c3 esp pro', 'timemore c3 esp', 'chestnut c3 esp pro', 'chestnut c3 esp'], min: 0, max: 90, step: 1, defaultValue: 45, precision: 0, unit: 'clicks', help: 'ESP 刻度每圈 30 clicks；不可直接套用一般 C2／C3 clicks' },
  { id: 'timemore-c-series', aliases: ['timemore c2', 'timemore c3', 'timemore c3s', 'chestnut c2', 'chestnut c3'], min: 0, max: 90, step: 1, defaultValue: 18, precision: 0, unit: 'clicks', help: '一般 C 系列多為每圈 12 clicks；請確認實際版本及由歸零點起計' },
  { id: 'timemore-s3', aliases: ['timemore chestnut s3', 'timemore s3', 'chestnut s3'], min: 0, max: 10, step: 0.1, defaultValue: 5, precision: 1, unit: '', help: '外置刻度；官方未提供可跨版本通用的手沖起點' },
  { id: 'df64', aliases: ['df64 gen 2', 'df64'], min: 0, max: 100, step: 0.1, defaultValue: 60, precision: 1, unit: '', help: '無段刻度；零點、刀盤及校正會影響讀數' },
  { id: 'mahlkonig-ek43', aliases: ['mahlkönig ek43', 'mahlkonig ek43', 'ek43'], min: 0, max: 16, step: 0.1, defaultValue: 9, precision: 1, unit: '', help: '無段刻度；零點、刀盤及校正會影響讀數' },
  { id: 'mahlkonig-x54', aliases: ['mahlkönig x54', 'mahlkonig x54', 'x54'], min: 1, max: 35, step: 1, defaultValue: 25, precision: 0, unit: '', help: '校正位置會影響機身讀數，請以實際流速為準' }
];

export function getGrinderSettingConfig(grinder = '') {
  const name = normalizeProfileValue(grinder);
  if (!name) return null;
  const match = grinderSettingConfigs
    .flatMap((config) => config.aliases.map((alias) => ({ config, alias: normalizeProfileValue(alias) })))
    .filter(({ alias }) => name === alias || name.includes(alias))
    .sort((a, b) => b.alias.length - a.alias.length)[0];
  if (!match) return null;
  const publicConfig = { ...match.config };
  delete publicConfig.aliases;
  return publicConfig;
}

export function grinderSettingIdentity(grinder = '') {
  const config = getGrinderSettingConfig(grinder);
  const name = normalizeProfileValue(grinder);
  return config?.id || (name ? `unsupported:${name}` : 'empty');
}

export function defaultGrindSettingForGrinder(grinder = '') {
  const config = getGrinderSettingConfig(grinder);
  return config ? formatGrindSettingValue(config.defaultValue, grinder) : '';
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

function snapSetting(value, config) {
  const clamped = Math.min(config.max, Math.max(config.min, value));
  const steps = Math.round((clamped - config.min) / config.step);
  return Number((config.min + (steps * config.step)).toFixed(config.precision));
}

function historyMatchesBean(record = {}, recipe = {}) {
  if (recipe.beanProfileId) return record.beanProfileId === recipe.beanProfileId;
  const recipeBean = normalizeProfileValue(recipe.beanName || recipe.bean);
  const recordBean = normalizeProfileValue(record.beanName || record.bean);
  if (!recipeBean || recipeBean !== recordBean) return false;
  const recipeCountry = normalizeProfileValue(recipe.country || recipe.origin);
  const recordCountry = normalizeProfileValue(record.country || record.origin);
  return !recipeCountry || !recordCountry || recipeCountry === recordCountry;
}

function findBestRatedGrindHistory(history = [], recipe = {}, grinder = '', config = null) {
  if (!Array.isArray(history)) return null;
  const grinderName = normalizeProfileValue(grinder);
  return history
    .flatMap((record) => {
      if (!historyMatchesBean(record, recipe)) return [];
      const recordConfig = getGrinderSettingConfig(record.grinder);
      const sameGrinder = config && recordConfig
        ? recordConfig.id === config.id
        : normalizeProfileValue(record.grinder) === grinderName;
      const setting = parseNumericSetting(record.setting ?? record.grindSetting);
      const rating = Number(record.rating);
      if (!sameGrinder || setting === null || !Number.isFinite(rating) || record.rating === '') return [];
      if (config && (setting < config.min || setting > config.max)) return [];
      return [{ record, setting, rating }];
    })
    .sort((a, b) => b.rating - a.rating
      || String(b.record.date || b.record.createdAt || '').localeCompare(String(a.record.date || a.record.createdAt || '')))[0] || null;
}

function grindHeuristic(recipe = {}) {
  const reasons = [];
  let adjustment = 0;
  const roastLevel = normalizeProfileValue(recipe.roastLevel);
  const roastAdjustments = new Map([
    ['極淺焙', -0.12],
    ['淺焙', -0.08],
    ['中淺焙', -0.04],
    ['中焙', 0],
    ['中深焙', 0.05],
    ['深焙', 0.1]
  ]);
  if (roastAdjustments.has(roastLevel)) {
    const roastAdjustment = roastAdjustments.get(roastLevel);
    adjustment += roastAdjustment;
    if (roastAdjustment < 0) reasons.push(`${recipe.roastLevel}：起點稍幼`);
    if (roastAdjustment > 0) reasons.push(`${recipe.roastLevel}：起點稍粗`);
  }

  const process = normalizeProfileValue(recipe.process);
  if (['natural', 'honey', 'anaerobic', 'carbonic', '日曬', '蜜處理', '厭氧', '碳浸'].some((term) => process.includes(term))) {
    adjustment += 0.04;
    reasons.push('較高發酵感處理：起點稍粗');
  }

  const dose = Number(recipe.dose);
  if (Number.isFinite(dose) && dose <= 14) {
    adjustment -= 0.04;
    reasons.push('較小粉量：起點稍幼');
  } else if (Number.isFinite(dose) && dose >= 20) {
    adjustment += 0.04;
    reasons.push('較大粉量：起點稍粗');
  }

  const pours = Number(recipe.pours);
  if (pours === 1) {
    adjustment -= 0.03;
    reasons.push('一刀流：起點稍幼');
  } else if (pours >= 4) {
    adjustment += 0.03;
    reasons.push('較多段注水：起點稍粗');
  }

  return {
    adjustment: Math.min(0.2, Math.max(-0.2, adjustment)),
    reasons
  };
}

export function suggestGrindSetting(grinder = '', recipe = {}, history = []) {
  const config = getGrinderSettingConfig(grinder);

  if (!config) {
    return {
      available: false,
      setting: null,
      formatted: '',
      range: null,
      basis: 'unsupported-grinder',
      reasons: [
        grinder
          ? '未有這款磨豆機的可靠刻度資料，因此不提供數字建議，亦不會沿用上一部磨豆機的刻度。'
          : '請先選擇磨豆機；未辨認型號前不會提供或沿用任何刻度建議。'
      ],
      source: null
    };
  }

  const personal = findBestRatedGrindHistory(history, recipe, grinder, config);

  if (personal) {
    const setting = config ? snapSetting(personal.setting, config) : personal.setting;
    const width = config ? Math.max(config.step * 2, ((config.pourOver?.max || config.max) - (config.pourOver?.min || config.min)) * 0.1) : null;
    const range = config && width
      ? {
          min: snapSetting(setting - width, config),
          max: snapSetting(setting + width, config)
        }
      : null;
    return {
      available: true,
      setting,
      formatted: config
        ? formatGrindSettingValue(setting, grinder)
        : String(personal.record.setting ?? personal.record.grindSetting),
      range,
      basis: 'personal-history',
      reasons: [`同豆同磨豆機最高評分紀錄：${personal.rating} / 10${personal.record.date ? `（${personal.record.date}）` : ''}`],
      source: null
    };
  }

  if (!config.pourOver) {
    return {
      available: false,
      setting: null,
      formatted: '',
      range: null,
      basis: 'calibration-sensitive',
      reasons: ['這款磨豆機的版本、零點或刀盤校正會明顯影響讀數；有同豆評分紀錄後會優先用你的最佳紀錄。'],
      source: config.source || null
    };
  }

  const heuristic = grindHeuristic(recipe);
  const span = config.pourOver.max - config.pourOver.min;
  const setting = snapSetting(config.pourOver.base + (span * heuristic.adjustment), config);
  const rangeWidth = Math.max(config.step * 2, span * 0.1);
  return {
    available: true,
    setting,
    formatted: formatGrindSettingValue(setting, grinder),
    range: {
      min: snapSetting(Math.max(config.pourOver.min, setting - rangeWidth), config),
      max: snapSetting(Math.min(config.pourOver.max, setting + rangeWidth), config)
    },
    basis: 'manufacturer-start',
    reasons: heuristic.reasons.length
      ? heuristic.reasons
      : ['按品牌手沖起點，配合目前沖煮資料。'],
    source: config.source || null
  };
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
