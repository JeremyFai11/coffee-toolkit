import {
  adjustGrindSetting,
  buildBrewLogFeedback,
  buildComparisonRows,
  buildPourPlan,
  buildQuickBrewLogPrefill,
  buildRecipeCardModel,
  buildTimerSchedule,
  buildTrendSeries,
  calculateCuppingTotal,
  canvasToPngBlob,
  findComparableBrews,
  findCuppingRecordsForBean,
  formatDuration,
  formatGrindSettingValue,
  getGrinderSettingConfig,
  getTimerState,
  linkCuppingRecordsToProfiles,
  migrateData,
  parseNumericSetting,
  rowsToCsv,
  settingNumberForGrinder,
  shouldShowTimerRecordPrompt,
  suggestGrindSetting,
  upsertProfile
} from './logic.js';
import {
  coffeeOrigins,
  coffeeProcesses,
  coffeeVarieties,
  filterReferenceItems,
  referenceCounts,
  referenceLibraryMeta,
  referenceSources
} from './reference-data.js';
import {
  analytics,
  brewStepCategory,
  completionTimeRange,
  dripperCategory,
  grinderCategory
} from './src/analytics.js';
import {
  buildFeedbackShareText,
  clearBetaFeedback,
  recordBrewCompletion,
  satisfactionRange,
  saveFeedbackLocally,
  saveSatisfaction
} from './src/feedback.js';
import { installErrorBoundary } from './src/error-boundary.js';
import { loadConsent, saveConsent } from './src/privacy.js';

const STORAGE_KEY = 'coffeeLabDataV4';
const PREVIOUS_STORAGE_KEYS = ['coffeeLabDataV3', 'coffeeLabDataV2', 'coffeeLabDataV1'];
const defaultData = {
  schemaVersion: 4,
  brewLogs: [],
  grindLogs: [],
  cuppingLogs: [],
  beanProfiles: [],
  equipmentProfiles: [],
  preferences: { rememberLastBrew: true, lastBrew: null, alertsEnabled: true }
};
let data = loadData();

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const uuid = () => globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;

function loadData() {
  try {
    for (const key of [STORAGE_KEY, ...PREVIOUS_STORAGE_KEYS]) {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved) return migrateData(saved);
    }
  } catch {
    // Fall through to fresh local data.
  }
  return structuredClone(defaultData);
}
function saveData() { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}
function today() { return new Date().toISOString().slice(0, 10); }
function download(filename, content, type = 'application/octet-stream') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  link.click();
  URL.revokeObjectURL(url);
}
function formObject(form) { return Object.fromEntries(new FormData(form).entries()); }
function valueOrBlank(value) { return value ?? ''; }
function setElementValue(element, value) { if (element) element.value = valueOrBlank(value); }
function setFormValues(form, values = {}) {
  Object.entries(values).forEach(([name, value]) => {
    const field = form.elements.namedItem(name);
    if (field) field.value = valueOrBlank(value);
  });
}
function joinPresent(values, separator = ' · ') { return values.filter((value) => String(value ?? '').trim()).join(separator); }

const APP_VERSION = __APP_VERSION__;
const developerMode = import.meta.env.VITE_DEVELOPER_MODE === 'true'
  || new URLSearchParams(globalThis.location.search).get('developer') === '1';
let betaConsent = loadConsent();
let installPromptEvent = null;

function showErrorToast(message) {
  $('#appErrorMessage').textContent = message;
  $('#appErrorToast').hidden = false;
}

$('#dismissErrorToast').addEventListener('click', () => { $('#appErrorToast').hidden = true; });
installErrorBoundary(showErrorToast);

function renderPrivacyControls() {
  $('#settingsAnalyticsConsent').checked = betaConsent.analytics;
  $('#settingsReplayConsent').checked = betaConsent.sessionReplay;
  $('#settingsBrewDataConsent').checked = betaConsent.brewDataSharing;
}

function renderDeveloperPanel() {
  const panel = $('#betaDeveloperPanel');
  panel.hidden = !developerMode;
  if (!developerMode) return;
  const status = analytics.getStatus();
  $('#developerAppVersion').textContent = APP_VERSION;
  $('#developerAnalyticsStatus').textContent = status.analytics
    ? status.available ? '已同意及可用' : '已同意，但環境未啟用'
    : '未啟用';
  $('#developerReplayStatus').textContent = status.sessionReplay ? '已同意' : '未啟用';
  $('#developerRecordCounts').textContent = `${data.brewLogs.length} 配方 · ${data.grindLogs.length} 沖煮 · ${data.cuppingLogs.length} 杯測`;
  const events = analytics.getRecentEvents();
  const root = $('#developerRecentEvents');
  root.className = events.length ? 'developer-events' : 'developer-events empty-state';
  root.innerHTML = events.length
    ? events.map((event) => `<div class="developer-event"><div><strong>${escapeHtml(event.event)}</strong><small>${escapeHtml(Object.entries(event.properties).map(([key, value]) => `${key}:${value}`).join(' · '))}</small></div><small>${event.sent ? '已傳送' : '只記於本機'}<br>${escapeHtml(new Date(event.at).toLocaleString('zh-HK'))}</small></div>`).join('')
    : '未有事件。';
}

async function applyBetaConsent(choices, { onboarding = false } = {}) {
  betaConsent = saveConsent(choices);
  renderPrivacyControls();
  await analytics.configure(betaConsent);
  if (onboarding) {
    analytics.capture('onboarding_started', { onboarding_version: 'beta-v1' });
    analytics.capture('onboarding_completed', { onboarding_version: 'beta-v1' });
    analytics.capture('app_opened');
  }
  renderDeveloperPanel();
}

function consentChoicesFrom(prefix) {
  const suffix = prefix === 'settings' ? 'Consent' : '';
  return {
    analytics: $(`#${prefix}Analytics${suffix}`).checked,
    sessionReplay: $(`#${prefix}Replay${suffix}`).checked,
    brewDataSharing: $(`#${prefix}BrewData${suffix}`).checked
  };
}

$('#betaConsentForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  await applyBetaConsent(consentChoicesFrom('consent'), { onboarding: true });
  $('#betaConsentDialog').close();
});

$('#consentNecessaryOnly').addEventListener('click', async () => {
  ['#consentAnalytics', '#consentReplay', '#consentBrewData'].forEach((selector) => { $(selector).checked = false; });
  await applyBetaConsent({ analytics: false, sessionReplay: false, brewDataSharing: false }, { onboarding: true });
  $('#betaConsentDialog').close();
});

$('#betaPrivacySettings').addEventListener('submit', async (event) => {
  event.preventDefault();
  await applyBetaConsent(consentChoicesFrom('settings'));
  $('#privacySettingsStatus').textContent = '已更新。相關傳送選擇即時生效。';
});

function openFeedbackDialog(type = 'open_feedback') {
  analytics.capture('feedback_opened', { feedback_type: type });
  $('#feedbackStatus').textContent = '';
  $('#feedbackDialog').showModal();
  renderDeveloperPanel();
}

$('#openFeedback').addEventListener('click', () => openFeedbackDialog());
$('#feedbackDialog .dialog-close').addEventListener('click', () => $('#feedbackDialog').close());
$('#feedbackForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const responses = formObject(event.currentTarget);
  saveFeedbackLocally(responses);
  analytics.capture('feedback_submitted', { feedback_type: 'open_feedback' });
  const shareText = buildFeedbackShareText(responses);
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Coffee Lab 封閉 Beta 意見', text: shareText });
      $('#feedbackStatus').textContent = '已開啟系統分享。多謝你的意見。';
    } else {
      download(`coffee-lab-beta-feedback-${today()}.txt`, shareText, 'text/plain;charset=utf-8');
      $('#feedbackStatus').textContent = '瀏覽器不支援系統分享，已下載意見文字檔。';
    }
    event.currentTarget.reset();
  } catch (error) {
    if (error?.name !== 'AbortError') {
      $('#feedbackStatus').textContent = '意見仍已保存在本機；今次未能開啟系統分享。';
    }
  }
  renderDeveloperPanel();
});

function showThirdBrewSurveyIfNeeded() {
  const result = recordBrewCompletion();
  if (!result.shouldShow) return;
  analytics.capture('feedback_opened', { feedback_type: 'third_brew_satisfaction' });
  $('#satisfactionDialog').showModal();
}

$$('[data-satisfaction]').forEach((button) => button.addEventListener('click', () => {
  const rating = Number(button.dataset.satisfaction);
  saveSatisfaction(rating, 'answered');
  analytics.capture('feedback_submitted', {
    feedback_type: 'third_brew_satisfaction',
    satisfaction_range: satisfactionRange(rating)
  });
  $('#satisfactionDialog').close();
  renderDeveloperPanel();
}));

$('#dismissSatisfaction').addEventListener('click', () => {
  saveSatisfaction(null, 'dismissed');
  $('#satisfactionDialog').close();
});

$('#clearBetaTestData').addEventListener('click', () => {
  if (!confirm('確定清除這個瀏覽器內全部 Beta 測試資料？咖啡豆、器材、配方、沖煮、杯測、診斷事件及問卷狀態都會刪除；私隱選擇會保留。')) return;
  data = structuredClone(defaultData);
  saveData();
  analytics.clearDiagnostics();
  clearBetaFeedback();
  renderAll();
  renderDeveloperPanel();
});

$('#exportDebugInfo').addEventListener('click', () => {
  const debugInfo = {
    appVersion: APP_VERSION,
    environment: import.meta.env.VITE_APP_ENV || (import.meta.env.PROD ? 'production' : 'development'),
    consent: {
      analytics: betaConsent.analytics,
      sessionReplay: betaConsent.sessionReplay,
      brewDataSharing: betaConsent.brewDataSharing,
      consentVersion: betaConsent.consentVersion
    },
    analytics: analytics.getStatus(),
    recordCounts: {
      brewLogs: data.brewLogs.length,
      grindLogs: data.grindLogs.length,
      cuppingLogs: data.cuppingLogs.length,
      beanProfiles: data.beanProfiles.length,
      equipmentProfiles: data.equipmentProfiles.length
    },
    recentEvents: analytics.getRecentEvents(),
    pwa: {
      serviceWorkerSupported: 'serviceWorker' in navigator,
      standalone: globalThis.matchMedia?.('(display-mode: standalone)').matches || false
    }
  };
  download(`coffee-lab-debug-${today()}.json`, JSON.stringify(debugInfo, null, 2), 'application/json');
  analytics.capture('data_exported', { data_type: 'debug_info' });
  renderDeveloperPanel();
});

globalThis.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPromptEvent = event;
  $('#installApp').hidden = false;
  analytics.capture('pwa_install_prompt_shown');
  renderDeveloperPanel();
});

$('#installApp').addEventListener('click', async () => {
  if (!installPromptEvent) return;
  await installPromptEvent.prompt();
  installPromptEvent = null;
  $('#installApp').hidden = true;
});

globalThis.addEventListener('appinstalled', () => {
  analytics.capture('pwa_installed');
  $('#installApp').hidden = true;
  renderDeveloperPanel();
});

function setupGrindSettingControl({ grinder, input, range, minus, plus, help }) {
  let lastConfigSignature = '';
  function sync(normalizeForNewGrinder = false) {
    const config = getGrinderSettingConfig(grinder.value);
    const configSignature = config ? `${config.min}|${config.max}|${config.step}|${config.unit}` : '';
    if (normalizeForNewGrinder && config && configSignature !== lastConfigSignature) {
      const raw = parseNumericSetting(input.value);
      const startingValue = raw === null || raw < config.min || raw > config.max ? config.defaultValue : raw;
      input.value = formatGrindSettingValue(startingValue, grinder.value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    lastConfigSignature = configSignature;
    const numeric = settingNumberForGrinder(input.value, grinder.value);
    range.hidden = !config;
    minus.disabled = !config && numeric === null;
    plus.disabled = !config && numeric === null;
    if (!config) {
      help.textContent = numeric === null
        ? '自訂型號可直接輸入；輸入數字後可用 −／＋ 微調。'
        : '自訂型號：−／＋ 每次調整 1；請以磨豆機標示為準。';
      return;
    }
    range.min = String(config.min);
    range.max = String(config.max);
    range.step = String(config.step);
    range.value = String(numeric ?? config.defaultValue);
    range.setAttribute('aria-valuetext', formatGrindSettingValue(range.value, grinder.value));
    help.textContent = `${config.help}；數字愈大一般愈粗。`;
  }

  function applyDelta(direction) {
    input.value = adjustGrindSetting(input.value, direction, grinder.value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    sync();
  }

  minus.addEventListener('click', () => applyDelta(-1));
  plus.addEventListener('click', () => applyDelta(1));
  range.addEventListener('input', (event) => {
    event.stopPropagation();
    input.value = formatGrindSettingValue(range.value, grinder.value);
    range.setAttribute('aria-valuetext', input.value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  grinder.addEventListener('input', () => sync(true));
  grinder.addEventListener('change', () => sync(true));
  input.addEventListener('input', () => sync(false));
  sync();
  return { sync };
}

const brewGrindControl = setupGrindSettingControl({
  grinder: $('#grinder'),
  input: $('#grindSetting'),
  range: $('#brewGrindRange'),
  minus: $('#brewGrindMinus'),
  plus: $('#brewGrindPlus'),
  help: $('#brewGrindHelp')
});
const logGrindControl = setupGrindSettingControl({
  grinder: $('#grindForm [name="grinder"]'),
  input: $('#grindForm [name="setting"]'),
  range: $('#logGrindRange'),
  minus: $('#logGrindMinus'),
  plus: $('#logGrindPlus'),
  help: $('#logGrindHelp')
});
function syncGrindControls() {
  brewGrindControl.sync();
  logGrindControl.sync();
}

function activateTab(tabId, scrollToTop = false) {
  $$('.tab').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.tab === tabId));
  $$('.panel').forEach((panel) => panel.classList.toggle('is-active', panel.id === tabId));
  if (scrollToTop) window.scrollTo({ top: 0, behavior: 'smooth' });
}

$$('.tab').forEach((button) => button.addEventListener('click', () => activateTab(button.dataset.tab)));

function extendDatalist(id, values = []) {
  const datalist = document.getElementById(id);
  const uniqueValues = new Set([
    ...[...datalist.options].map((option) => option.value),
    ...values.filter(Boolean)
  ]);
  datalist.innerHTML = [...uniqueValues].sort((a, b) => a.localeCompare(b, 'zh-Hant'))
    .map((value) => `<option value="${escapeHtml(value)}"></option>`)
    .join('');
}

function renderReferenceDatalists() {
  extendDatalist('countryOptions', coffeeOrigins.map((item) => item.formValue));
  extendDatalist('varietyOptions', coffeeVarieties.map((item) => item.formValue));
  extendDatalist('processOptions', coffeeProcesses.map((item) => item.formValue));
}

function renderReferenceLibrary() {
  const category = $('#referenceCategory').value;
  const marketRegion = $('#referenceMarket').value;
  const query = $('#referenceSearch').value;
  const items = filterReferenceItems(query, category, marketRegion);
  const counts = referenceCounts();
  $('#referenceOriginCount').textContent = counts.origin;
  $('#referenceVarietyCount').textContent = counts.variety;
  $('#referenceProcessCount').textContent = counts.process;
  $('#referenceMarketCount').textContent = counts.market;
  $('#referenceLibraryNote').textContent = referenceLibraryMeta.note;
  $('#referenceResultSummary').textContent = query || category !== 'all' || marketRegion !== 'all'
    ? `找到 ${items.length} 項參考資料`
    : `共 ${items.length} 項離線參考資料 · 更新日期 ${referenceLibraryMeta.updatedAt}`;

  const root = $('#referenceResults');
  if (!items.length) {
    root.innerHTML = '<div class="card empty-state reference-empty">找不到相符資料。可嘗試國家英文名、品牌、品種、處理法或風味詞。</div>';
  } else {
    root.innerHTML = items.map((item) => {
      const sources = item.sourceIds
        .map((sourceId) => referenceSources[sourceId])
        .filter(Boolean);
      if (item.officialUrl) {
        sources.push({ url: item.officialUrl, shortName: '官方商品頁' });
      }
      const sourceLinks = sources
        .map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.shortName)}</a>`)
        .join('、');
      return `<article class="card reference-card">
        <div class="reference-card-badges">
          <span class="reference-type">${escapeHtml(item.categoryLabel)}</span>
          ${item.marketLabel ? `<span class="reference-market">${escapeHtml(item.marketLabel)}</span>` : ''}
        </div>
        <div><h3>${escapeHtml(item.title)}</h3><p class="reference-card-subtitle">${escapeHtml(item.subtitle)}</p></div>
        <p class="reference-card-description">${escapeHtml(item.description)}</p>
        <dl class="reference-facts">${item.facts.map((fact) => `<div><dt>${escapeHtml(fact.label)}</dt><dd>${escapeHtml(fact.value)}</dd></div>`).join('')}</dl>
        <div><span class="sr-only">${item.category === 'market' ? '品牌風味或資料標籤：' : '常見風味傾向：'}</span><div class="record-tags">${item.tendencies.map((tendency) => `<span>${escapeHtml(tendency)}</span>`).join('')}</div></div>
        <p class="reference-caution"><strong>閱讀提示：</strong>${escapeHtml(item.caution)}</p>
        <div class="reference-card-sources">參考：${sourceLinks}</div>
      </article>`;
    }).join('');
  }

  $('#referenceSourceLinks').innerHTML = Object.values(referenceSources)
    .map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.name)}</a>`)
    .join('');
}

$('#referenceSearch').addEventListener('input', renderReferenceLibrary);
$('#referenceCategory').addEventListener('change', renderReferenceLibrary);
$('#referenceMarket').addEventListener('change', renderReferenceLibrary);

const presetValues = {
  daily: { dose: 16, ratio: 15.6, temperature: 93, bloomMultiplier: 3, pours: 3, grinder: 'C40', grindSetting: '25 clicks', dripper: 'Hario V01', filter: '一般 V60 濾紙' },
  bright: { dose: 15, ratio: 16.7, temperature: 94, bloomMultiplier: 3, pours: 3, grinder: 'C40', grindSetting: '26 clicks', dripper: 'Hario V01', filter: 'CAFEC Abaca+' },
  balanced: { dose: 16, ratio: 15, temperature: 92, bloomMultiplier: 2.5, pours: 2, grinder: 'C40', grindSetting: '24 clicks', dripper: 'CAFEC Alpha', filter: '一般 V60 濾紙' }
};

$('#brewPreset').addEventListener('change', (event) => {
  const preset = presetValues[event.target.value];
  if (!preset) return;
  Object.entries(preset).forEach(([id, value]) => setElementValue(document.getElementById(id), value));
  brewGrindControl.sync();
  grindSuggestionManual = true;
  lastSuggestionGrinderId = getGrinderSettingConfig($('#grinder').value)?.id || '';
  renderGrindSuggestion();
  updateRecipe();
  scheduleRememberLastBrew();
});

function getBeanInput() {
  return {
    country: $('#country').value.trim(),
    beanName: $('#beanName').value.trim(),
    variety: $('#variety').value.trim(),
    process: $('#process').value.trim(),
    roaster: $('#roaster').value.trim(),
    roastDate: $('#roastDate').value,
    roastLevel: $('#roastLevel').value
  };
}
function getEquipmentInput() {
  return {
    profileName: $('#equipmentProfileName').value.trim(),
    grinder: $('#grinder').value.trim(),
    dripper: $('#dripper').value.trim(),
    filter: $('#filter').value.trim(),
    kettle: $('#kettle').value.trim(),
    scale: $('#scale').value.trim(),
    otherEquipment: $('#otherEquipment').value.trim()
  };
}
function getBrewInput() {
  return {
    ...getBeanInput(),
    beanProfileId: $('#beanProfileSelect').value,
    dose: $('#dose').value,
    ratio: $('#ratio').value,
    temperature: $('#temperature').value,
    bloomMultiplier: $('#bloomMultiplier').value,
    pours: $('#pours').value,
    grindSetting: $('#grindSetting').value.trim(),
    ...getEquipmentInput(),
    notes: $('#brewNotes').value.trim()
  };
}

let grindSuggestionManual = false;
let applyingGrindSuggestion = false;
let lastSuggestionGrinderId = '';
let currentGrindSuggestion = null;

function applySuggestedGrindSetting(suggestion = currentGrindSuggestion) {
  if (!suggestion?.available) return;
  applyingGrindSuggestion = true;
  $('#grindSetting').value = suggestion.formatted;
  $('#grindSetting').dispatchEvent(new Event('input', { bubbles: true }));
  applyingGrindSuggestion = false;
  grindSuggestionManual = false;
  brewGrindControl.sync();
}

function renderGrindSuggestion({ autoApply = false } = {}) {
  const grinder = $('#grinder').value.trim();
  const suggestion = suggestGrindSetting(grinder, getBrewInput(), data.grindLogs);
  currentGrindSuggestion = suggestion;
  const root = $('#grindSuggestion');
  const value = $('#grindSuggestionValue');
  const reason = $('#grindSuggestionReason');
  const range = $('#grindSuggestionRange');
  const button = $('#applyGrindSuggestion');
  const source = $('#grindSuggestionSource');

  if (autoApply && !grindSuggestionManual) {
    if (suggestion.available) {
      applySuggestedGrindSetting(suggestion);
    } else {
      applyingGrindSuggestion = true;
      $('#grindSetting').value = '';
      $('#grindSetting').dispatchEvent(new Event('input', { bubbles: true }));
      applyingGrindSuggestion = false;
      brewGrindControl.sync();
    }
  }

  root.classList.toggle('is-manual', grindSuggestionManual && suggestion.available);
  root.classList.toggle('is-unavailable', !suggestion.available);
  value.textContent = suggestion.available ? suggestion.formatted : '保留手動設定';
  reason.textContent = `${grindSuggestionManual && suggestion.available ? '已保留你自行調整的刻度。' : ''}${suggestion.reasons.join('；')}`;
  button.hidden = !suggestion.available;
  button.textContent = grindSuggestionManual ? '套用建議' : '重新套用';

  if (suggestion.range) {
    range.hidden = false;
    range.textContent = `可先試 ${formatGrindSettingValue(suggestion.range.min, grinder)}–${formatGrindSettingValue(suggestion.range.max, grinder)}`;
  } else {
    range.hidden = true;
    range.textContent = '';
  }

  if (suggestion.source?.url) {
    source.hidden = false;
    source.href = suggestion.source.url;
    source.textContent = `資料來源：${suggestion.source.label}`;
  } else {
    source.hidden = true;
    source.removeAttribute('href');
  }
}

function handleSuggestedGrinderChange() {
  const config = getGrinderSettingConfig($('#grinder').value);
  const nextId = config?.id || '';
  const changedModel = Boolean(nextId && nextId !== lastSuggestionGrinderId);
  if (changedModel) grindSuggestionManual = false;
  lastSuggestionGrinderId = nextId;
  renderGrindSuggestion({ autoApply: changedModel });
}

$('#grindSetting').addEventListener('input', () => {
  if (applyingGrindSuggestion) return;
  grindSuggestionManual = true;
  renderGrindSuggestion();
});
$('#grinder').addEventListener('input', handleSuggestedGrinderChange);
$('#grinder').addEventListener('change', handleSuggestedGrinderChange);
['roastLevel', 'process', 'dose', 'pours'].forEach((id) => {
  document.getElementById(id).addEventListener('input', () => {
    renderGrindSuggestion({ autoApply: !grindSuggestionManual });
  });
});
$('#applyGrindSuggestion').addEventListener('click', () => {
  applySuggestedGrindSetting();
  renderGrindSuggestion();
});

function applyBrewInput(values = {}) {
  Object.entries(values).forEach(([id, value]) => setElementValue(document.getElementById(id), value));
  brewGrindControl.sync();
}
function beanProfileLabel(profile) {
  return joinPresent([
    profile.beanName || '未命名咖啡豆',
    profile.country,
    profile.variety,
    profile.process,
    profile.roastLevel
  ]);
}
function equipmentProfileLabel(profile) {
  return profile.profileName || joinPresent([profile.grinder, profile.dripper, profile.filter]) || '未命名器材組合';
}
function findProfile(list, id) { return list.find((profile) => profile.id === id); }

function populateSelect(select, profiles, placeholder, labelBuilder) {
  const selected = select.value;
  select.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>${profiles.map((profile) => `<option value="${escapeHtml(profile.id)}">${escapeHtml(labelBuilder(profile))}</option>`).join('')}`;
  if (profiles.some((profile) => profile.id === selected)) select.value = selected;
}
function renderProfileSelectors() {
  [$('#beanProfileSelect'), $('#grindBeanProfile')].forEach((select) => populateSelect(select, data.beanProfiles, '不套用／新咖啡豆', beanProfileLabel));
  populateSelect($('#cuppingBeanProfile'), data.beanProfiles, '不連結／新咖啡豆', beanProfileLabel);
  populateSelect($('#cuppingHistoryBeanFilter'), data.beanProfiles, '全部咖啡豆', beanProfileLabel);
  populateSelect($('#analysisBeanProfile'), data.beanProfiles, '請選擇咖啡豆', beanProfileLabel);
  [$('#equipmentProfileSelect'), $('#grindEquipmentProfile')].forEach((select) => populateSelect(select, data.equipmentProfiles, '不套用／新器材組合', equipmentProfileLabel));
}

function applyBeanProfileToBrew(profile) {
  if (!profile) return;
  applyBrewInput(profile);
  renderGrindSuggestion({ autoApply: !grindSuggestionManual });
  updateRecipe();
  scheduleRememberLastBrew();
}
function applyEquipmentProfileToBrew(profile) {
  if (!profile) return;
  applyBrewInput(profile);
  grindSuggestionManual = false;
  lastSuggestionGrinderId = getGrinderSettingConfig($('#grinder').value)?.id || '';
  renderGrindSuggestion({ autoApply: true });
  updateRecipe();
  scheduleRememberLastBrew();
}
function applyBeanProfileToForm(profile, form) {
  if (!profile) return;
  setFormValues(form, {
    country: profile.country,
    bean: profile.beanName,
    variety: profile.variety,
    process: profile.process,
    roaster: profile.roaster,
    roastDate: profile.roastDate,
    roastLevel: profile.roastLevel
  });
}
function applyEquipmentProfileToForm(profile, form) {
  if (!profile) return;
  setFormValues(form, {
    grinder: profile.grinder,
    dripper: profile.dripper,
    filter: profile.filter,
    kettle: profile.kettle,
    scale: profile.scale,
    otherEquipment: profile.otherEquipment
  });
  logGrindControl.sync();
}

$('#beanProfileSelect').addEventListener('change', (event) => applyBeanProfileToBrew(findProfile(data.beanProfiles, event.target.value)));
$('#equipmentProfileSelect').addEventListener('change', (event) => applyEquipmentProfileToBrew(findProfile(data.equipmentProfiles, event.target.value)));
$('#grindBeanProfile').addEventListener('change', (event) => applyBeanProfileToForm(findProfile(data.beanProfiles, event.target.value), $('#grindForm')));
$('#grindEquipmentProfile').addEventListener('change', (event) => applyEquipmentProfileToForm(findProfile(data.equipmentProfiles, event.target.value), $('#grindForm')));
$('#cuppingBeanProfile').addEventListener('change', (event) => applyBeanProfileToForm(findProfile(data.beanProfiles, event.target.value), $('#cuppingForm')));

$('#saveBeanProfile').addEventListener('click', () => {
  const profile = { id: uuid(), updatedAt: new Date().toISOString(), ...getBeanInput() };
  if (!profile.beanName) {
    alert('請先填寫咖啡豆／批次名稱。');
    $('#beanName').focus();
    return;
  }
  data.beanProfiles = upsertProfile(data.beanProfiles, profile, ['beanName', 'country', 'roaster', 'roastDate']);
  data.cuppingLogs = linkCuppingRecordsToProfiles(data.cuppingLogs, data.beanProfiles);
  saveData();
  renderProfileSelectors();
  renderProfiles();
  renderCupping();
  const saved = data.beanProfiles.find((item) => item.beanName === profile.beanName && item.country === profile.country && item.roaster === profile.roaster && item.roastDate === profile.roastDate);
  if (saved) $('#beanProfileSelect').value = saved.id;
  analytics.capture('bean_added');
  renderDeveloperPanel();
  flashButton($('#saveBeanProfile'), '已保存咖啡豆');
});

$('#saveEquipmentProfile').addEventListener('click', () => {
  const profile = { id: uuid(), updatedAt: new Date().toISOString(), ...getEquipmentInput() };
  if (![profile.grinder, profile.dripper, profile.filter, profile.kettle, profile.scale].some(Boolean)) {
    alert('請至少填寫一項器材。');
    return;
  }
  if (!profile.profileName) profile.profileName = equipmentProfileLabel(profile);
  data.equipmentProfiles = upsertProfile(data.equipmentProfiles, profile, ['profileName']);
  saveData();
  renderProfileSelectors();
  renderProfiles();
  const saved = data.equipmentProfiles.find((item) => item.profileName === profile.profileName);
  if (saved) $('#equipmentProfileSelect').value = saved.id;
  analytics.capture('equipment_added');
  renderDeveloperPanel();
  flashButton($('#saveEquipmentProfile'), '已保存器材');
});

function flashButton(button, text) {
  const original = button.textContent;
  button.textContent = text;
  setTimeout(() => { button.textContent = original; }, 1200);
}

function updateRecipe() {
  const input = getBrewInput();
  const plan = buildPourPlan(input);
  $('#waterAmount').textContent = plan.water;
  $('#ratioOutput').textContent = `${input.dose}g · 1:${input.ratio}`;
  $('#temperatureOutput').textContent = `${input.temperature}°C`;
  $('#recipeBeanTitle').textContent = input.beanName || '今日手沖配方';
  $('#recipeBeanMeta').textContent = joinPresent([input.country, input.variety, input.process, input.roastLevel, input.roaster]) || '尚未填寫咖啡豆資料';
  $('#pourPlan').innerHTML = plan.steps.map((step) => `<li><span>${step.label}</span><strong>累計至 ${step.target}g</strong></li>`).join('');
  const equipment = joinPresent([
    joinPresent([input.grinder, input.grindSetting], ' '),
    input.dripper,
    input.filter,
    input.kettle,
    input.scale,
    input.otherEquipment
  ]);
  $('#equipmentSummary').textContent = equipment || '尚未填寫器材資料';
  const recipe = { ...input, ...plan };
  syncTimerSchedule(recipe);
  drawRecipeCard(recipe);
  renderLastBrewInsight();
  return recipe;
}

function captureBrewEvent(event, properties = {}) {
  const status = analytics.getStatus();
  const input = getBrewInput();
  const safeProperties = { ...properties };
  if (status.brewDataSharing) {
    safeProperties.dripper_category = dripperCategory(input.dripper);
    safeProperties.grinder_category = grinderCategory(input.grinder);
  }
  analytics.capture(event, safeProperties, status.analytics ? 'analytics' : 'brew_data');
  renderDeveloperPanel();
}

let timerMode = 'idle';
let timerSchedule = buildTimerSchedule(getBrewInput());
let timerElapsedMs = 0;
let timerStartedAt = 0;
let timerFrame = 0;
let timerLastAlertIndex = -1;
let audioContext;

function syncTimerSchedule(recipe) {
  if (timerMode !== 'idle') return;
  timerSchedule = buildTimerSchedule(recipe);
  renderTimer();
}

function currentElapsedSeconds() {
  const liveMs = timerMode === 'running' ? performance.now() - timerStartedAt : 0;
  return (timerElapsedMs + liveMs) / 1000;
}

function setTimerButtons() {
  $('#timerStart').hidden = !['idle', 'completed'].includes(timerMode);
  $('#timerPause').hidden = timerMode !== 'running';
  $('#timerResume').hidden = timerMode !== 'paused';
  $('#timerStart').textContent = timerMode === 'completed' ? '再次開始' : '開始';
}

function notifyTimer(index, completed = false) {
  if (index <= timerLastAlertIndex) return;
  timerLastAlertIndex = index;
  if (!$('#timerAlerts').checked) return;
  try {
    const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (AudioContext) {
      audioContext ||= new AudioContext();
      audioContext.resume();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.frequency.value = completed ? 1046 : 880;
      gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.16, audioContext.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.16);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.18);
    }
    navigator.vibrate?.(completed ? [120, 80, 120] : 120);
  } catch {
    // Some browsers block audio or vibration; the visual timer remains available.
  }
}

function renderTimer() {
  const elapsed = currentElapsedSeconds();
  const state = getTimerState(timerSchedule, elapsed);
  $('#timerTime').textContent = formatDuration(elapsed);
  $('#timerPlan').innerHTML = timerSchedule.stages.map((stage) => {
    const isCurrent = !state.completed && timerMode !== 'idle' && state.current?.index === stage.index;
    return `<li class="${isCurrent ? 'is-current' : ''}"><time>${escapeHtml(stage.targetTime)}</time><span>${escapeHtml(stage.label)}</span><strong>${escapeHtml(stage.target)}g</strong></li>`;
  }).join('');

  if (timerMode === 'idle') {
    const first = timerSchedule.stages[0];
    $('#timerCurrentStage').textContent = '準備開始';
    $('#timerTargetWater').textContent = '0g';
    $('#timerNextStage').textContent = first ? `${first.label} · ${first.targetTime}` : '—';
    $('#timerCountdown').textContent = '尚未開始';
  } else if (state.completed || timerMode === 'completed') {
    $('#timerCurrentStage').textContent = '沖煮完成';
    $('#timerTargetWater').textContent = `${timerSchedule.water}g`;
    $('#timerNextStage').textContent = '—';
    $('#timerCountdown').textContent = '可以享用';
  } else {
    $('#timerCurrentStage').textContent = state.current?.label || '—';
    $('#timerTargetWater').textContent = `${state.targetWater}g`;
    $('#timerNextStage').textContent = `${state.next?.label || '—'} · ${state.next?.targetTime || ''}`;
    $('#timerCountdown').textContent = `${formatDuration(state.secondsToNext)} 後${timerMode === 'paused' ? ' · 已暫停' : ''}`;
  }
  $('#timerRecordPrompt').hidden = !shouldShowTimerRecordPrompt(timerMode, state);
  setTimerButtons();

  if (timerMode === 'running') {
    if (state.completed) {
      timerElapsedMs = timerSchedule.completionAt * 1000;
      timerMode = 'completed';
      notifyTimer(timerSchedule.stages.length, true);
      captureBrewEvent('brew_completed', {
        completion_time_range: completionTimeRange(timerSchedule.completionAt)
      });
      showThirdBrewSurveyIfNeeded();
      cancelAnimationFrame(timerFrame);
      renderTimer();
      return;
    }
    notifyTimer(state.current?.index ?? -1);
  }
}

function timerTick() {
  renderTimer();
  if (timerMode === 'running') timerFrame = requestAnimationFrame(timerTick);
}

function startTimer() {
  cancelAnimationFrame(timerFrame);
  timerSchedule = buildTimerSchedule(updateRecipe());
  timerElapsedMs = 0;
  timerStartedAt = performance.now();
  timerLastAlertIndex = -1;
  timerMode = 'running';
  captureBrewEvent('brew_started');
  timerTick();
}

function pauseTimer() {
  if (timerMode !== 'running') return;
  timerElapsedMs += performance.now() - timerStartedAt;
  timerMode = 'paused';
  cancelAnimationFrame(timerFrame);
  renderTimer();
}

function resumeTimer() {
  if (timerMode !== 'paused') return;
  timerStartedAt = performance.now();
  timerMode = 'running';
  timerTick();
}

function resetTimer() {
  if (['running', 'paused'].includes(timerMode) && currentElapsedSeconds() > 0) {
    const state = getTimerState(timerSchedule, currentElapsedSeconds());
    captureBrewEvent('brew_abandoned', {
      brew_step: brewStepCategory(state.current?.label || '')
    });
  }
  cancelAnimationFrame(timerFrame);
  timerMode = 'idle';
  timerElapsedMs = 0;
  timerLastAlertIndex = -1;
  timerSchedule = buildTimerSchedule(getBrewInput());
  renderTimer();
}

$('#timerStart').addEventListener('click', startTimer);
$('#timerPause').addEventListener('click', pauseTimer);
$('#timerResume').addEventListener('click', resumeTimer);
$('#timerReset').addEventListener('click', resetTimer);
$('#timerAlerts').addEventListener('change', (event) => {
  data.preferences.alertsEnabled = event.target.checked;
  saveData();
});

function currentRecipeForRecord() {
  return { ...getBrewInput(), ...buildPourPlan(getBrewInput()) };
}

function openQuickBrewLog() {
  const recipe = currentRecipeForRecord();
  const elapsedSeconds = timerMode === 'idle' ? null : Math.round(currentElapsedSeconds());
  setFormValues($('#grindForm'), {
    date: today(),
    ...buildQuickBrewLogPrefill(recipe, elapsedSeconds)
  });
  $('#grindBeanProfile').value = recipe.beanProfileId || '';
  $('#grindEquipmentProfile').value = $('#equipmentProfileSelect').value || '';
  $('#quickLogNotice').hidden = false;
  $('#brewLogSuccess').hidden = true;
  logGrindControl.sync();
  activateTab('grind', true);
  requestAnimationFrame(() => $('#grindForm [name="time"]').focus());
}

function openFullCupping() {
  const recipe = currentRecipeForRecord();
  setFormValues($('#cuppingForm'), {
    date: today(),
    country: recipe.country,
    bean: recipe.beanName,
    variety: recipe.variety,
    process: recipe.process,
    roaster: recipe.roaster,
    roastDate: recipe.roastDate,
    roastLevel: recipe.roastLevel
  });
  $('#cuppingBeanProfile').value = recipe.beanProfileId || '';
  updateCuppingScore();
  activateTab('cupping', true);
  requestAnimationFrame(() => $('#cuppingForm [name="fragrance"]').focus());
}

['#quickLogBrew', '#timerQuickLog'].forEach((selector) => $(selector).addEventListener('click', openQuickBrewLog));
['#quickFullCupping', '#timerFullCupping'].forEach((selector) => $(selector).addEventListener('click', openFullCupping));

let rememberTimer;
function rememberLastBrewNow() {
  if (!$('#rememberLastBrew').checked) return;
  data.preferences.rememberLastBrew = true;
  data.preferences.lastBrew = getBrewInput();
  saveData();
}
function scheduleRememberLastBrew() {
  clearTimeout(rememberTimer);
  rememberTimer = setTimeout(rememberLastBrewNow, 250);
}
$('#brewForm').addEventListener('input', () => { updateRecipe(); scheduleRememberLastBrew(); });
$('#brewForm').addEventListener('change', () => { updateRecipe(); scheduleRememberLastBrew(); });
$('#rememberLastBrew').addEventListener('change', (event) => {
  data.preferences.rememberLastBrew = event.target.checked;
  if (event.target.checked) data.preferences.lastBrew = getBrewInput();
  else data.preferences.lastBrew = null;
  saveData();
});

function recipeText(recipe) {
  const beanLine = joinPresent([recipe.country, recipe.beanName, recipe.variety, recipe.process, recipe.roastLevel]);
  const roasterLine = joinPresent([recipe.roaster, recipe.roastDate ? `烘焙日期 ${recipe.roastDate}` : '']);
  const equipmentLine = joinPresent([
    joinPresent([recipe.grinder, recipe.grindSetting], ' '),
    recipe.dripper,
    recipe.filter,
    recipe.kettle,
    recipe.scale,
    recipe.otherEquipment
  ]);
  return [
    beanLine || '今日手沖配方',
    roasterLine,
    `${recipe.dose}g 咖啡豆｜${recipe.water}g 水｜1:${recipe.ratio}`,
    `${recipe.temperature}°C｜${equipmentLine}`,
    ...recipe.steps.map((step) => `${step.label}：累計至 ${step.target}g`),
    recipe.notes ? `備註：${recipe.notes}` : ''
  ].filter(Boolean).join('\n');
}

function fitCanvasText(ctx, text, maxWidth, startingSize, weight = 800) {
  let size = startingSize;
  do {
    ctx.font = `${weight} ${size}px ui-sans-serif, system-ui, -apple-system, "Noto Sans TC", sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) return text;
    size -= 2;
  } while (size > 28);
  let shortened = String(text);
  while (shortened.length > 1 && ctx.measureText(`${shortened}…`).width > maxWidth) shortened = shortened.slice(0, -1);
  return `${shortened}…`;
}

function drawRecipeCard(recipe) {
  const canvas = $('#recipeCardCanvas');
  if (!canvas) return;
  const model = buildRecipeCardModel(recipe, $('#recipeCardFormat').value);
  canvas.width = model.width;
  canvas.height = model.height;
  const ctx = canvas.getContext('2d');
  const { width, height } = model;
  const margin = 76;
  const portrait = model.format === 'portrait';
  const ink = '#201d19';
  const muted = '#6e685f';
  const accent = '#684c35';
  const surface = '#fffdf9';

  ctx.fillStyle = '#f3eee6';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, portrait ? 24 : 18, height);

  ctx.fillStyle = accent;
  ctx.font = '800 22px ui-sans-serif, system-ui, sans-serif';
  ctx.letterSpacing = '3px';
  ctx.fillText('COFFEE LAB · BREW RECIPE', margin, portrait ? 105 : 82);
  ctx.letterSpacing = '0px';

  ctx.fillStyle = ink;
  const cardTitle = fitCanvasText(ctx, model.bean.title, width - (margin * 2), portrait ? 82 : 68);
  ctx.fillText(cardTitle, margin, portrait ? 225 : 175);
  ctx.fillStyle = muted;
  ctx.font = `${portrait ? 30 : 25}px ui-sans-serif, system-ui, -apple-system, "Noto Sans TC", sans-serif`;
  const beanMeta = [model.bean.meta, model.bean.roastLevel, model.bean.roaster, model.bean.roastDate ? `烘焙 ${model.bean.roastDate}` : ''].filter(Boolean).join(' · ');
  ctx.fillText(beanMeta || '按咖啡豆特性微調', margin, portrait ? 282 : 220);

  const heroY = portrait ? 360 : 280;
  const heroHeight = portrait ? 330 : 218;
  ctx.fillStyle = surface;
  ctx.fillRect(margin, heroY, width - (margin * 2), heroHeight);
  ctx.fillStyle = accent;
  ctx.font = `850 ${portrait ? 176 : 128}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillText(String(model.recipe.water), margin + 38, heroY + (portrait ? 190 : 143));
  ctx.font = `700 ${portrait ? 42 : 32}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillText('g 水', width - margin - (portrait ? 140 : 118), heroY + (portrait ? 184 : 138));
  ctx.fillStyle = muted;
  ctx.font = `650 ${portrait ? 31 : 25}px ui-sans-serif, system-ui, -apple-system, "Noto Sans TC", sans-serif`;
  ctx.fillText(`${model.recipe.dose}g 咖啡豆  ·  1:${model.recipe.ratio}  ·  ${model.recipe.temperature}°C`, margin + 38, heroY + heroHeight - 38);

  const equipmentY = heroY + heroHeight + (portrait ? 90 : 55);
  ctx.fillStyle = accent;
  ctx.font = '800 21px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText('器材', margin, equipmentY);
  ctx.fillStyle = ink;
  const equipmentText = model.equipment.join(' · ') || '按手上器材調整';
  const fittedEquipment = fitCanvasText(ctx, equipmentText, width - (margin * 2), portrait ? 31 : 25, 400);
  ctx.fillText(fittedEquipment, margin, equipmentY + (portrait ? 52 : 40));

  const stepsY = equipmentY + (portrait ? 170 : 105);
  ctx.fillStyle = accent;
  ctx.font = '800 21px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText('注水步驟', margin, stepsY);
  const rowHeight = portrait ? 100 : 48;
  model.steps.forEach((step, index) => {
    const y = stepsY + 48 + (index * rowHeight);
    ctx.strokeStyle = '#ded8ce';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(margin, y + (rowHeight - 20));
    ctx.lineTo(width - margin, y + (rowHeight - 20));
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.font = `700 ${portrait ? 28 : 22}px ui-monospace, monospace`;
    ctx.fillText(step.targetTime, margin, y + 8);
    ctx.fillStyle = ink;
    ctx.font = `700 ${portrait ? 32 : 24}px ui-sans-serif, system-ui, -apple-system, "Noto Sans TC", sans-serif`;
    ctx.fillText(step.label, margin + (portrait ? 150 : 110), y + 8);
    ctx.textAlign = 'right';
    ctx.fillText(`累計 ${step.target}g`, width - margin, y + 8);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = muted;
  ctx.font = `${portrait ? 24 : 19}px ui-sans-serif, system-ui, -apple-system, "Noto Sans TC", sans-serif`;
  ctx.fillText('本機建立 · 不包含自由文字備註或個人資料', margin, height - (portrait ? 74 : 38));
}

async function getRecipeCardBlob() {
  drawRecipeCard(updateRecipe());
  return canvasToPngBlob($('#recipeCardCanvas'));
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('#recipeCardFormat').addEventListener('change', () => drawRecipeCard(updateRecipe()));
$('#downloadRecipeCard').addEventListener('click', async () => {
  try {
    const blob = await getRecipeCardBlob();
    downloadBlob(`coffee-lab-recipe-${$('#recipeCardFormat').value}-${today()}.png`, blob);
    flashButton($('#downloadRecipeCard'), '已下載 PNG');
  } catch {
    alert('這個瀏覽器未能建立 PNG，請嘗試更新瀏覽器。');
  }
});
$('#shareRecipeCard').addEventListener('click', async () => {
  try {
    const blob = await getRecipeCardBlob();
    const file = new File([blob], `coffee-lab-recipe-${today()}.png`, { type: 'image/png' });
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) {
      alert('這個瀏覽器未支援圖片系統分享，請使用「下載 PNG」。');
      return;
    }
    await navigator.share({ title: 'Coffee Lab 手沖配方', files: [file] });
  } catch (error) {
    if (error?.name !== 'AbortError') alert('未能分享圖片，請使用「下載 PNG」。');
  }
});

$('#copyRecipe').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(recipeText(updateRecipe()));
    flashButton($('#copyRecipe'), '已複製');
  } catch {
    alert('瀏覽器未允許剪貼簿功能，請改用儲存紀錄或手動複製。');
  }
});
$('#saveBrew').addEventListener('click', () => {
  data.brewLogs.unshift({ id: uuid(), createdAt: new Date().toISOString(), ...updateRecipe() });
  if ($('#rememberLastBrew').checked) data.preferences.lastBrew = getBrewInput();
  saveData(); renderAll();
  captureBrewEvent('recipe_saved');
  flashButton($('#saveBrew'), '已儲存');
});

$('#grindForm [name="date"]').value = today();
$('#grindForm').addEventListener('reset', () => setTimeout(() => {
  $('#grindForm [name="date"]').value = today();
  $('#grindBeanProfile').value = '';
  $('#grindEquipmentProfile').value = '';
  $('#quickLogNotice').hidden = true;
  logGrindControl.sync();
}, 0));
$('#grindForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const record = {
    id: uuid(),
    createdAt: new Date().toISOString(),
    beanProfileId: $('#grindBeanProfile').value,
    ...formObject(form)
  };
  data.grindLogs.unshift(record);
  const profile = findProfile(data.beanProfiles, record.beanProfileId);
  const feedback = buildBrewLogFeedback(data.grindLogs, record, profile);
  saveData();
  renderAll();
  renderGrindSuggestion();
  form.reset();
  showBrewLogSuccess(record, feedback);
  setTimeout(() => { form.elements.date.value = today(); }, 0);
});

function showBrewLogSuccess(record, feedback) {
  const beanLabel = record.bean || '今杯咖啡';
  $('#brewLogSuccessTitle').textContent = `已完成 ${beanLabel} 的第 ${feedback.count} 次記錄`;
  let comparisonText;
  if (feedback.previous && feedback.ratingDelta === 0) {
    comparisonText = `整體評分與上次同為 ${record.rating} / 10。`;
  } else if (feedback.previous && feedback.ratingDelta !== null) {
    const direction = feedback.ratingDelta > 0 ? '高' : '低';
    comparisonText = `整體評分比上次${direction} ${Math.abs(feedback.ratingDelta)} 分。`;
  } else if (feedback.previous) {
    comparisonText = '已有上次沖煮紀錄，可並排查看器材、配方及味道差異。';
  } else {
    comparisonText = '這是這款咖啡豆的第一筆沖煮味道紀錄。';
  }
  $('#brewLogSuccessMessage').textContent = comparisonText;
  const profileId = record.beanProfileId || '';
  const compareButton = $('#viewSavedComparison');
  const trendButton = $('#viewSavedTrend');
  compareButton.dataset.profileId = profileId;
  trendButton.dataset.profileId = profileId;
  compareButton.disabled = !profileId || feedback.count < 2;
  trendButton.disabled = !profileId;
  compareButton.title = !profileId
    ? '先把咖啡豆保存並連結紀錄，便可使用同豆比較'
    : feedback.count < 2 ? '累積至少兩次紀錄後便可比較' : '';
  trendButton.title = profileId ? '' : '先把咖啡豆保存並連結紀錄，便可查看趨勢';
  $('#brewLogSuccess').hidden = false;
}

function openSavedAnalysis(event, targetSelector) {
  const profileId = event.currentTarget.dataset.profileId;
  if (!profileId) return;
  activateTab('analysis', true);
  $('#analysisBeanProfile').value = profileId;
  comparisonProfileId = '';
  renderAnalysis();
  renderComparisonTable();
  requestAnimationFrame(() => document.querySelector(targetSelector)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

$('#viewSavedComparison').addEventListener('click', (event) => openSavedAnalysis(event, '.comparison-card'));
$('#viewSavedTrend').addEventListener('click', (event) => openSavedAnalysis(event, '.trend-card'));

const cuppingScoreFields = ['fragrance','flavor','aftertaste','acidity','body','balance','sweetness','cleanCup','overall'];
const cuppingFieldLabels = { fragrance: '香氣', flavor: '風味', aftertaste: '餘韻', acidity: '酸質', body: '醇厚度', balance: '平衡', sweetness: '甜感', cleanCup: '乾淨度', overall: '整體' };
$('#cuppingForm [name="date"]').value = today();
function updateCuppingScore() {
  const values = formObject($('#cuppingForm'));
  $('#cuppingScore').textContent = `${calculateCuppingTotal(values).toFixed(1)} / 90`;
}
$('#cuppingForm').addEventListener('input', updateCuppingScore);
$('#cuppingForm').addEventListener('reset', () => setTimeout(() => {
  $('#cuppingForm [name="date"]').value = today();
  $('#cuppingBeanProfile').value = '';
  updateCuppingScore();
}, 0));
$('#cuppingForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = formObject(form);
  data.cuppingLogs.unshift({
    id: uuid(),
    createdAt: new Date().toISOString(),
    beanProfileId: $('#cuppingBeanProfile').value,
    ...values,
    total: calculateCuppingTotal(values)
  });
  saveData(); renderAll(); form.reset();
  setTimeout(() => { form.elements.date.value = today(); updateCuppingScore(); }, 0);
});
$('#cuppingHistoryBeanFilter').addEventListener('change', renderCupping);

let comparisonProfileId = '';
let comparisonSelection = new Set();
const trendColors = { acidity: '#b3523f', sweetness: '#c08a24', cleanCup: '#3b7b78', rating: '#55466f' };

function selectedAnalysisProfile() {
  return findProfile(data.beanProfiles, $('#analysisBeanProfile').value);
}

function renderComparisonTable(showValidation = false) {
  const profile = selectedAnalysisProfile();
  const logs = profile ? findComparableBrews(data.grindLogs, profile) : [];
  const selected = logs.filter((log) => comparisonSelection.has(log.id)).slice(0, 5);
  const message = $('#comparisonMessage');
  const root = $('#comparisonTable');
  if (selected.length < 2) {
    root.innerHTML = '';
    message.textContent = showValidation ? '請選擇最少 2 次、最多 5 次沖煮紀錄。' : '';
    return;
  }
  message.textContent = '';
  const rows = buildComparisonRows(selected);
  root.innerHTML = `<table class="comparison-table"><thead><tr><th scope="col">項目</th>${selected.map((record, index) => `<th scope="col">${escapeHtml(record.date || `紀錄 ${index + 1}`)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr><th scope="row">${escapeHtml(row.label)}</th>${row.values.map((value) => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function renderComparisonPicker() {
  const profile = selectedAnalysisProfile();
  const root = $('#comparisonLogPicker');
  if (!profile) {
    comparisonProfileId = '';
    comparisonSelection = new Set();
    root.className = 'comparison-picker empty-state';
    root.textContent = '請先選擇已保存咖啡豆。';
    $('#comparisonTable').innerHTML = '';
    $('#comparisonMessage').textContent = '';
    return;
  }

  const logs = findComparableBrews(data.grindLogs, profile);
  if (comparisonProfileId !== profile.id) {
    comparisonProfileId = profile.id;
    comparisonSelection = new Set(logs.slice(0, 2).map((log) => log.id));
  } else {
    comparisonSelection = new Set([...comparisonSelection].filter((id) => logs.some((log) => log.id === id)));
  }

  if (!logs.length) {
    root.className = 'comparison-picker empty-state';
    root.textContent = '這款咖啡豆未有沖煮紀錄。請先在「沖煮紀錄」加入資料。';
  } else {
    root.className = 'comparison-picker';
    root.innerHTML = logs.map((log) => `<label class="comparison-choice"><input type="checkbox" value="${escapeHtml(log.id)}" ${comparisonSelection.has(log.id) ? 'checked' : ''} /><span><strong>${escapeHtml(log.date || '未填日期')} · ${escapeHtml(joinPresent([log.grinder, log.setting], ' '))}</strong><small>${escapeHtml(joinPresent([log.roastLevel, log.time, log.rating ? `${log.rating} / 10` : '']))}</small></span></label>`).join('');
  }
  renderComparisonTable(false);
}

function drawTrendChart() {
  const canvas = $('#trendCanvas');
  const ctx = canvas.getContext('2d');
  const profile = selectedAnalysisProfile();
  const xAxis = $('#trendXAxis').value;
  const logs = profile ? findComparableBrews(data.grindLogs, profile) : [];
  const series = buildTrendSeries(logs, xAxis);
  const allPoints = series.flatMap((item) => item.points);
  const empty = $('#trendEmpty');
  const legend = $('#trendLegend');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (!allPoints.length) {
    empty.hidden = false;
    legend.innerHTML = '';
    $('#trendSummary').textContent = '未有足夠資料建立風味趨勢圖。';
    return;
  }

  empty.hidden = true;
  const width = canvas.width;
  const height = canvas.height;
  const padding = { top: 38, right: 42, bottom: 68, left: 68 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  let minX = Math.min(...allPoints.map((point) => point.x));
  let maxX = Math.max(...allPoints.map((point) => point.x));
  if (minX === maxX) { minX -= 1; maxX += 1; }
  const xPosition = (value) => padding.left + (((value - minX) / (maxX - minX)) * plotWidth);
  const yPosition = (value) => padding.top + (((10 - value) / 10) * plotHeight);

  ctx.fillStyle = '#fffdf9';
  ctx.fillRect(0, 0, width, height);
  ctx.font = '18px ui-sans-serif, system-ui, -apple-system, "Noto Sans TC", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let score = 0; score <= 10; score += 2) {
    const y = yPosition(score);
    ctx.strokeStyle = '#e4ddd3';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
    ctx.fillStyle = '#6e685f';
    ctx.fillText(String(score), padding.left - 14, y);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let index = 0; index <= 4; index += 1) {
    const value = minX + (((maxX - minX) / 4) * index);
    const x = xPosition(value);
    ctx.strokeStyle = '#ded8ce';
    ctx.beginPath();
    ctx.moveTo(x, height - padding.bottom);
    ctx.lineTo(x, height - padding.bottom + 7);
    ctx.stroke();
    ctx.fillStyle = '#6e685f';
    const label = xAxis === 'time' ? formatDuration(value) : Number(value.toFixed(1));
    ctx.fillText(String(label), x, height - padding.bottom + 14);
  }

  series.forEach((item) => {
    if (!item.points.length) return;
    ctx.strokeStyle = trendColors[item.key];
    ctx.fillStyle = trendColors[item.key];
    ctx.lineWidth = 3;
    ctx.beginPath();
    item.points.forEach((point, index) => {
      const x = xPosition(point.x);
      const y = yPosition(point.y);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    item.points.forEach((point) => {
      ctx.beginPath();
      ctx.arc(xPosition(point.x), yPosition(point.y), 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fffdf9';
      ctx.lineWidth = 3;
      ctx.stroke();
    });
  });

  ctx.fillStyle = '#6e685f';
  ctx.font = '19px ui-sans-serif, system-ui, -apple-system, "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(xAxis === 'time' ? '總時間' : '研磨刻度（取首個數值）', padding.left + (plotWidth / 2), height - 24);
  legend.innerHTML = series.filter((item) => item.points.length).map((item) => `<span><i style="background:${trendColors[item.key]}"></i>${escapeHtml(item.label)}</span>`).join('');
  $('#trendSummary').textContent = `${profile.beanName}：以${xAxis === 'time' ? '總時間' : '研磨刻度'}為橫軸，共顯示 ${allPoints.length} 個感官評分資料點。`;
}

function renderAnalysis() {
  renderComparisonPicker();
  drawTrendChart();
}

$('#analysisBeanProfile').addEventListener('change', () => {
  comparisonProfileId = '';
  renderAnalysis();
});
$('#comparisonLogPicker').addEventListener('change', (event) => {
  const checkbox = event.target.closest('input[type="checkbox"]');
  if (!checkbox) return;
  if (checkbox.checked && comparisonSelection.size >= 5) {
    checkbox.checked = false;
    $('#comparisonMessage').textContent = '最多可選擇 5 次紀錄。';
    return;
  }
  if (checkbox.checked) comparisonSelection.add(checkbox.value);
  else comparisonSelection.delete(checkbox.value);
  $('#comparisonMessage').textContent = '';
});
$('#compareSelected').addEventListener('click', () => renderComparisonTable(true));
$('#trendXAxis').addEventListener('change', drawTrendChart);

function renderLastBrewInsight() {
  const root = $('#lastBrewInsight');
  const input = getBrewInput();
  const savedProfile = findProfile(data.beanProfiles, input.beanProfileId);
  const comparisonProfile = savedProfile || {
    id: input.beanProfileId,
    beanName: input.beanName,
    country: input.country
  };
  const [lastRecord] = findComparableBrews(data.grindLogs, comparisonProfile);
  if (!input.beanName) {
    root.innerHTML = '<strong>小提示</strong><span>先填寫或套用咖啡豆，完成沖煮後便可一按帶入資料。</span>';
    return;
  }
  if (!lastRecord) {
    root.innerHTML = `<strong>${escapeHtml(input.beanName)} 尚未有味道紀錄</strong><span>今杯可以成為日後比較的起點。</span>`;
    return;
  }
  const summary = joinPresent([
    lastRecord.date,
    lastRecord.roastLevel,
    joinPresent([lastRecord.grinder, lastRecord.setting], ' '),
    lastRecord.time,
    lastRecord.rating ? `整體 ${lastRecord.rating} / 10` : ''
  ]);
  root.innerHTML = `<strong>上次：${escapeHtml(summary || input.beanName)}</strong>${lastRecord.next ? `<span>下次想試：${escapeHtml(lastRecord.next)}</span>` : '<span>今杯完成後記低一項「下次調整」，會更容易累積可用經驗。</span>'}`;
}

function renderBrew() {
  const root = $('#brewHistory');
  if (!data.brewLogs.length) { root.className = 'record-list empty-state'; root.textContent = '暫時未有紀錄。'; return; }
  root.className = 'record-list';
  root.innerHTML = data.brewLogs.slice(0, 30).map((r) => `<article class="record"><div class="record-header"><div><strong>${escapeHtml(r.beanName || '未命名配方')}</strong><small>${new Date(r.createdAt).toLocaleString('zh-HK')} · ${escapeHtml(joinPresent([r.country, r.variety, r.process]))}</small></div><div class="record-actions"><button class="text-button duplicate-recipe" data-id="${escapeHtml(r.id)}">複製到手沖</button><button class="text-button delete-record" data-type="brewLogs" data-id="${escapeHtml(r.id)}">刪除</button></div></div><div class="record-tags"><span>${escapeHtml(r.roastLevel || '未填烘焙程度')}</span><span>${escapeHtml(r.dose)}g → ${escapeHtml(r.water)}g</span><span>1:${escapeHtml(r.ratio)}</span><span>${escapeHtml(joinPresent([r.grinder, r.grindSetting], ' '))}</span><span>${escapeHtml(r.dripper || '未填濾杯')}</span><span>${escapeHtml(r.filter || '未填濾紙')}</span></div>${r.notes ? `<p>${escapeHtml(r.notes)}</p>` : ''}</article>`).join('');
}
function renderGrind() {
  const root = $('#grindHistory');
  if (!data.grindLogs.length) { root.className = 'record-list empty-state'; root.textContent = '暫時未有紀錄。'; return; }
  root.className = 'record-list';
  root.innerHTML = data.grindLogs.slice(0, 50).map((r) => `<article class="record"><div class="record-header"><div><strong>${escapeHtml(r.bean)}</strong><small>${escapeHtml(r.date)} · ${escapeHtml(joinPresent([r.country || r.origin, r.variety, r.process]))}</small></div><button class="text-button delete-record" data-type="grindLogs" data-id="${escapeHtml(r.id)}">刪除</button></div><div class="record-tags"><span>${escapeHtml(r.roastLevel || '未填烘焙程度')}</span><span>${escapeHtml(joinPresent([r.grinder, r.setting], ' '))}</span><span>${escapeHtml(r.dripper || '未填濾杯')}</span><span>${escapeHtml(r.filter || '未填濾紙')}</span><span>${escapeHtml(r.time || '未填時間')}</span><span>整體 ${escapeHtml(r.rating || '-')} / 10</span>${r.acidity ? `<span>酸質 ${escapeHtml(r.acidity)}</span>` : ''}${r.sweetness ? `<span>甜感 ${escapeHtml(r.sweetness)}</span>` : ''}${r.cleanCup ? `<span>乾淨度 ${escapeHtml(r.cleanCup)}</span>` : ''}</div>${r.result ? `<p>${escapeHtml(r.result)}</p>` : ''}${r.next ? `<p><strong>下次：</strong>${escapeHtml(r.next)}</p>` : ''}</article>`).join('');
}
function renderCupping() {
  const root = $('#cuppingHistory');
  const filterId = $('#cuppingHistoryBeanFilter').value;
  const profile = findProfile(data.beanProfiles, filterId);
  const records = profile ? findCuppingRecordsForBean(data.cuppingLogs, profile) : data.cuppingLogs;
  const linkedCount = data.cuppingLogs.filter((record) => record.beanProfileId && findProfile(data.beanProfiles, record.beanProfileId)).length;
  $('#cuppingHistorySummary').textContent = profile
    ? `${beanProfileLabel(profile)} · ${records.length} 次杯測`
    : `${data.cuppingLogs.length} 次杯測 · ${linkedCount} 次已連結咖啡豆`;
  if (!records.length) {
    root.className = 'record-list empty-state';
    root.textContent = profile ? '這款咖啡豆暫時未有杯測紀錄。' : '暫時未有紀錄。';
    return;
  }
  root.className = 'record-list';
  root.innerHTML = records.slice(0, 50).map((r) => {
    const linkedProfile = findProfile(data.beanProfiles, r.beanProfileId);
    const linkedNote = linkedProfile
      ? `<div class="linked-record-note"><span class="linked-badge">已連結咖啡豆</span><small>${escapeHtml(beanProfileLabel(linkedProfile))}</small></div>`
      : '';
    return `<article class="record"><div class="record-header"><div><strong>${escapeHtml(r.bean)}</strong><small>${escapeHtml(r.date)} · ${escapeHtml(joinPresent([r.country || r.origin, r.variety, r.process, r.roastLevel]))}</small>${linkedNote}</div><div class="record-score"><strong>${Number(r.total).toFixed(1)} / 90</strong><button class="text-button delete-record" data-type="cuppingLogs" data-id="${escapeHtml(r.id)}">刪除</button></div></div><div class="record-tags">${cuppingScoreFields.map((key) => `<span>${cuppingFieldLabels[key]}：${escapeHtml(r[key])}</span>`).join('')}</div>${r.descriptors ? `<p>${escapeHtml(r.descriptors)}</p>` : ''}</article>`;
  }).join('');
}
function renderProfiles() {
  const beanRoot = $('#beanProfileList');
  if (!data.beanProfiles.length) {
    beanRoot.className = 'record-list empty-state';
    beanRoot.textContent = '暫時未有咖啡豆資料。';
  } else {
    beanRoot.className = 'record-list';
    beanRoot.innerHTML = data.beanProfiles.map((profile) => {
      const cuppingCount = findCuppingRecordsForBean(data.cuppingLogs, profile).length;
      return `<article class="record compact-record"><div><strong>${escapeHtml(profile.beanName)}</strong><small>${escapeHtml(joinPresent([profile.country, profile.variety, profile.process, profile.roastLevel, profile.roaster]))}</small><div class="linked-record-note"><span class="linked-badge">${cuppingCount} 次杯測</span></div></div><button class="text-button delete-profile" data-profile-type="beanProfiles" data-id="${escapeHtml(profile.id)}">刪除</button></article>`;
    }).join('');
  }

  const equipmentRoot = $('#equipmentProfileList');
  if (!data.equipmentProfiles.length) {
    equipmentRoot.className = 'record-list empty-state';
    equipmentRoot.textContent = '暫時未有器材組合。';
  } else {
    equipmentRoot.className = 'record-list';
    equipmentRoot.innerHTML = data.equipmentProfiles.map((profile) => `<article class="record compact-record"><div><strong>${escapeHtml(equipmentProfileLabel(profile))}</strong><small>${escapeHtml(joinPresent([profile.grinder, profile.dripper, profile.filter, profile.kettle, profile.scale]))}</small></div><button class="text-button delete-profile" data-profile-type="equipmentProfiles" data-id="${escapeHtml(profile.id)}">刪除</button></article>`).join('');
  }
}
function renderAll() {
  renderBrew();
  renderGrind();
  renderCupping();
  renderProfiles();
  renderProfileSelectors();
  renderAnalysis();
  renderReferenceLibrary();
  renderLastBrewInsight();
  renderDeveloperPanel();
}

document.addEventListener('click', (event) => {
  const duplicateButton = event.target.closest('.duplicate-recipe');
  if (duplicateButton) {
    const recipe = data.brewLogs.find((item) => item.id === duplicateButton.dataset.id);
    if (recipe) {
      applyBrewInput(recipe);
      $('#beanProfileSelect').value = recipe.beanProfileId || '';
      grindSuggestionManual = true;
      lastSuggestionGrinderId = getGrinderSettingConfig($('#grinder').value)?.id || '';
      renderGrindSuggestion();
      updateRecipe();
      scheduleRememberLastBrew();
      captureBrewEvent('recipe_duplicated');
      activateTab('brew', true);
    }
  }
  const deleteButton = event.target.closest('.delete-record');
  if (deleteButton) {
    const { type, id } = deleteButton.dataset;
    data[type] = data[type].filter((item) => item.id !== id);
    saveData(); renderAll();
  }
  const deleteProfile = event.target.closest('.delete-profile');
  if (deleteProfile) {
    const { profileType, id } = deleteProfile.dataset;
    if (profileType === 'beanProfiles') {
      data.cuppingLogs = data.cuppingLogs.map((record) => {
        if (record.beanProfileId !== id) return record;
        const unlinkedRecord = { ...record };
        delete unlinkedRecord.beanProfileId;
        return unlinkedRecord;
      });
    }
    data[profileType] = data[profileType].filter((item) => item.id !== id);
    saveData(); renderAll();
  }
  const clearButton = event.target.closest('[data-clear]');
  if (clearButton && confirm('確定清除此類全部紀錄？')) {
    data[clearButton.dataset.clear] = []; saveData(); renderAll();
  }
});

$('#exportJson').addEventListener('click', () => {
  download(`coffee-lab-backup-${today()}.json`, JSON.stringify(data, null, 2), 'application/json');
  analytics.capture('data_exported', { data_type: 'full_backup' });
  renderDeveloperPanel();
});
$('#exportBrewCsv').addEventListener('click', () => {
  download(`brew-recipe-log-${today()}.csv`, '\ufeff' + rowsToCsv(data.brewLogs), 'text/csv;charset=utf-8');
  analytics.capture('data_exported', { data_type: 'recipe_csv' });
  renderDeveloperPanel();
});
$('#exportGrindCsv').addEventListener('click', () => {
  download(`brew-tasting-log-${today()}.csv`, '\ufeff' + rowsToCsv(data.grindLogs), 'text/csv;charset=utf-8');
  analytics.capture('data_exported', { data_type: 'brew_log_csv' });
  renderDeveloperPanel();
});
$('#exportCuppingCsv').addEventListener('click', () => {
  download(`cupping-log-${today()}.csv`, '\ufeff' + rowsToCsv(data.cuppingLogs), 'text/csv;charset=utf-8');
  analytics.capture('data_exported', { data_type: 'cupping_csv' });
  renderDeveloperPanel();
});
$('#importJson').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    data = migrateData(JSON.parse(await file.text()));
    saveData(); renderAll();
    const restoredLastBrew = Boolean(data.preferences.rememberLastBrew && data.preferences.lastBrew);
    if (restoredLastBrew) applyBrewInput(data.preferences.lastBrew);
    $('#rememberLastBrew').checked = Boolean(data.preferences.rememberLastBrew);
    grindSuggestionManual = restoredLastBrew;
    lastSuggestionGrinderId = getGrinderSettingConfig($('#grinder').value)?.id || '';
    renderGrindSuggestion({ autoApply: !restoredLastBrew });
    updateRecipe(); updateCuppingScore();
    analytics.capture('data_imported', { data_type: 'full_backup' });
    renderDeveloperPanel();
    alert('匯入完成。');
  } catch { alert('無法讀取：請選擇由 Coffee Lab 匯出的 JSON 檔。'); }
  event.target.value = '';
});
$('#clearAll').addEventListener('click', () => {
  if (!confirm('確定清除全部紀錄、咖啡豆資料、器材組合與記憶設定？此動作無法復原。')) return;
  data = structuredClone(defaultData); saveData();
  location.reload();
});

function initialize() {
  $('#rememberLastBrew').checked = Boolean(data.preferences.rememberLastBrew);
  $('#timerAlerts').checked = Boolean(data.preferences.alertsEnabled);
  renderReferenceDatalists();
  renderProfileSelectors();
  const restoredLastBrew = Boolean(data.preferences.rememberLastBrew && data.preferences.lastBrew);
  if (restoredLastBrew) {
    applyBrewInput(data.preferences.lastBrew);
    if (data.preferences.lastBrew.beanProfileId) $('#beanProfileSelect').value = data.preferences.lastBrew.beanProfileId;
  }
  renderAll();
  syncGrindControls();
  grindSuggestionManual = restoredLastBrew;
  lastSuggestionGrinderId = getGrinderSettingConfig($('#grinder').value)?.id || '';
  renderGrindSuggestion({ autoApply: !restoredLastBrew });
  updateRecipe();
  updateCuppingScore();
  renderTimer();
  if (!navigator.share || !navigator.canShare) {
    $('#shareSupportNote').textContent += ' 此瀏覽器未提供圖片系統分享，仍可下載 PNG。';
  }
  saveData();
}

async function initializeBeta() {
  renderPrivacyControls();
  if (betaConsent.completed) {
    await analytics.configure(betaConsent);
    analytics.capture('app_opened');
  } else {
    $('#betaConsentDialog').showModal();
  }
  renderDeveloperPanel();
}

if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  navigator.serviceWorker.register('/service-worker.js').catch(() => {
    showErrorToast('離線功能暫時未能啟用；其他本機紀錄功能仍可使用。');
  });
}
initialize();
initializeBeta().catch(() => showErrorToast('Beta 私隱設定暫時未能載入；已保持所有分析傳送關閉。'));
