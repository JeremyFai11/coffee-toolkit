import {
  BREW_DATA_SHARING_ENABLED,
  loadConsent,
  SESSION_REPLAY_ENABLED
} from './privacy.js';

export const ANALYTICS_EVENTS = Object.freeze([
  'app_opened',
  'onboarding_started',
  'onboarding_completed',
  'equipment_added',
  'bean_added',
  'brew_started',
  'brew_completed',
  'brew_abandoned',
  'recipe_saved',
  'recipe_duplicated',
  'feedback_opened',
  'feedback_submitted',
  'data_exported',
  'data_imported',
  'pwa_install_prompt_shown',
  'pwa_installed'
]);

const EVENT_SET = new Set(ANALYTICS_EVENTS);
const RECENT_EVENTS_KEY = 'coffeeLabBetaRecentEventsV1';
const MAX_RECENT_EVENTS = 30;
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'development';
const RUNTIME_ENV = import.meta.env || {};

const propertyEnums = Object.freeze({
  device_category: new Set(['mobile', 'tablet', 'desktop']),
  language: new Set(['zh-HK', 'zh-Hant', 'en', 'other']),
  dripper_category: new Set(['conical', 'flat_bottom', 'immersion', 'other', 'not_set']),
  grinder_category: new Set(['hand', 'electric', 'other', 'not_set']),
  onboarding_version: new Set(['beta-v1']),
  brew_step: new Set(['bloom', 'pour_1', 'pour_2', 'pour_3', 'pour_4_plus', 'unknown']),
  completion_time_range: new Set(['under_2m', '2_to_3m', '3_to_4m', '4m_plus', 'unknown']),
  data_type: new Set(['full_backup', 'recipe_csv', 'brew_log_csv', 'cupping_csv', 'debug_info']),
  feedback_type: new Set(['open_feedback', 'third_brew_satisfaction']),
  satisfaction_range: new Set(['low', 'neutral', 'high', 'not_answered'])
});

/**
 * @typedef {import('./privacy.js').BetaConsent} BetaConsent
 * @typedef {{capture: (event: string, properties?: Record<string, unknown>) => void, init: (key: string, config: Record<string, unknown>) => void, opt_in_capturing: () => void, opt_out_capturing: () => void, startSessionRecording: () => void, stopSessionRecording: () => void}} AnalyticsSdk
 * @typedef {{getItem: (key: string) => string | null, setItem: (key: string, value: string) => void, removeItem: (key: string) => void}} StorageLike
 * @typedef {{name?: string, body?: unknown, requestHeaders?: Record<string, unknown>, responseBody?: unknown, responseHeaders?: Record<string, unknown>}} ReplayRequest
 * @typedef {{event: string, properties?: Record<string, unknown>}} PostHogEvent
 */

/** @returns {'mobile' | 'tablet' | 'desktop'} */
export function deviceCategory() {
  const width = globalThis.innerWidth || 1024;
  if (width < 600) return 'mobile';
  if (width < 960) return 'tablet';
  return 'desktop';
}

/**
 * @param {string} value
 * @returns {'zh-HK' | 'zh-Hant' | 'en' | 'other'}
 */
export function languageCategory(value = '') {
  const language = String(value).toLowerCase();
  if (language.startsWith('zh-hk')) return 'zh-HK';
  if (language.startsWith('zh')) return 'zh-Hant';
  if (language.startsWith('en')) return 'en';
  return 'other';
}

/**
 * @param {string} value
 * @returns {'conical' | 'flat_bottom' | 'immersion' | 'other' | 'not_set'}
 */
export function dripperCategory(value = '') {
  const name = String(value).trim().toLowerCase();
  if (!name) return 'not_set';
  if (['v60', 'origami', 'flower', 'crystal eye', 'mugen'].some((term) => name.includes(term))) return 'conical';
  if (['kalita', 'orea', 'april', 'b75'].some((term) => name.includes(term))) return 'flat_bottom';
  if (['switch', 'clever', 'immersion'].some((term) => name.includes(term))) return 'immersion';
  return 'other';
}

/**
 * @param {string} value
 * @returns {'hand' | 'electric' | 'other' | 'not_set'}
 */
export function grinderCategory(value = '') {
  const name = String(value).trim().toLowerCase();
  if (!name) return 'not_set';
  if ([
    'c40',
    'comandante',
    '1zpresso',
    'kingrinder',
    'timemore c2',
    'timemore c3',
    'chestnut',
    'porlex',
    'mini-slim',
    'skerton',
    'kinu',
    'varia evo',
    'mhw-3bomber',
    'q2',
    'q air'
  ].some((term) => name.includes(term))) return 'hand';
  if ([
    'fellow',
    'baratza',
    'sculptor',
    'df64',
    'df83',
    'ek43',
    'x54',
    'varia vs',
    'acaia orbit',
    'niche',
    'breville',
    'sage smart grinder',
    'lagom',
    'kalita',
    'fuji royal',
    'hario v60 electric',
    'eureka',
    'wilfa',
    'feima',
    'yang-chia',
    '飛馬',
    '楊家'
  ].some((term) => name.includes(term))) return 'electric';
  return 'other';
}

/**
 * @param {number} seconds
 * @returns {'under_2m' | '2_to_3m' | '3_to_4m' | '4m_plus' | 'unknown'}
 */
export function completionTimeRange(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return 'unknown';
  if (seconds < 120) return 'under_2m';
  if (seconds < 180) return '2_to_3m';
  if (seconds < 240) return '3_to_4m';
  return '4m_plus';
}

/**
 * @param {string} label
 * @returns {'bloom' | 'pour_1' | 'pour_2' | 'pour_3' | 'pour_4_plus' | 'unknown'}
 */
export function brewStepCategory(label = '') {
  if (label.includes('悶蒸')) return 'bloom';
  const number = Number(label.match(/\d+/)?.[0]);
  if (number === 1) return 'pour_1';
  if (number === 2) return 'pour_2';
  if (number === 3) return 'pour_3';
  if (number >= 4) return 'pour_4_plus';
  return 'unknown';
}

/**
 * Strict allowlist: unknown keys, objects, free text, precise values and identifiers are discarded.
 * @param {Record<string, unknown>} [properties]
 * @returns {Record<string, string>}
 */
export function sanitizeAnalyticsProperties(properties = {}) {
  /** @type {Record<string, string>} */
  const safe = {
    device_category: deviceCategory(),
    app_version: APP_VERSION,
    language: languageCategory(globalThis.navigator?.language || 'zh-HK')
  };
  Object.entries(propertyEnums).forEach(([key, allowed]) => {
    const value = properties[key];
    if (typeof value === 'string' && allowed.has(value)) safe[key] = value;
  });
  return safe;
}

/** @param {StorageLike | undefined} storage */
function readRecentEvents(storage) {
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(RECENT_EVENTS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT_EVENTS) : [];
  } catch {
    return [];
  }
}

export class AnalyticsService {
  /**
   * @param {{sdkLoader?: () => Promise<AnalyticsSdk>, storage?: StorageLike, environment?: {enabled: boolean, key: string, host: string}}} [options]
   */
  constructor(options = {}) {
    this.sdkLoader = options.sdkLoader || (async () => {
      const module = await import('posthog-js');
      return /** @type {AnalyticsSdk} */ (/** @type {unknown} */ (module.default));
    });
    this.storage = options.storage || globalThis.localStorage;
    this.environment = options.environment || {
      enabled: Boolean(RUNTIME_ENV.PROD) && RUNTIME_ENV.VITE_ANALYTICS_ENABLED === 'true',
      key: RUNTIME_ENV.VITE_POSTHOG_KEY || '',
      host: RUNTIME_ENV.VITE_POSTHOG_HOST || ''
    };
    /** @type {AnalyticsSdk | null} */
    this.sdk = null;
    /** @type {BetaConsent} */
    this.consent = loadConsent(this.storage);
    this.initialized = false;
    this.lastError = '';
  }

  /** @param {BetaConsent} consent */
  async configure(consent) {
    this.consent = {
      ...consent,
      sessionReplay: SESSION_REPLAY_ENABLED && consent.sessionReplay,
      brewDataSharing: BREW_DATA_SHARING_ENABLED && consent.brewDataSharing
    };
    if (!this.environment.enabled || !this.environment.key || !this.environment.host || !this.consent.analytics) {
      if (this.sdk) {
        this.sdk.stopSessionRecording();
        this.sdk.opt_out_capturing();
      }
      return false;
    }

    try {
      if (!this.sdk) {
        const sdk = await this.sdkLoader();
        this.sdk = sdk;
        sdk.init(this.environment.key, {
          api_host: this.environment.host,
          defaults: '2026-05-30',
          persistence: 'localStorage',
          person_profiles: 'identified_only',
          autocapture: false,
          capture_pageview: false,
          capture_pageleave: false,
          capture_dead_clicks: false,
          capture_exceptions: false,
          capture_performance: false,
          capture_heatmaps: false,
          disable_surveys: true,
          advanced_disable_flags: true,
          opt_out_capturing_by_default: true,
          opt_out_persistence_by_default: true,
          respect_dnt: true,
          mask_all_text: true,
          mask_all_element_attributes: true,
          disable_session_recording: true,
          enable_recording_console_log: false,
          session_recording: {
            maskAllInputs: true,
            maskTextSelector: '*',
            collectFonts: false,
            recordCrossOriginIframes: false,
            maskCapturedNetworkRequestFn: (/** @type {ReplayRequest} */ request) => {
              if (request?.name) request.name = request.name.split('?')[0];
              if (request) {
                request.body = undefined;
                request.requestHeaders = {};
                request.responseBody = undefined;
                request.responseHeaders = {};
              }
              return request;
            }
          },
          before_send: (/** @type {PostHogEvent | null} */ event) => {
            if (!event || typeof event.event !== 'string') return null;
            if (event.event === '$snapshot') return null;
            if (!EVENT_SET.has(event.event)) return null;
            event.properties = sanitizeAnalyticsProperties(event.properties || {});
            return event;
          }
        });
        this.initialized = true;
      }
      const sdk = this.sdk;
      if (!sdk) return false;
      sdk.opt_in_capturing();
      sdk.stopSessionRecording();
      this.lastError = '';
      return true;
    } catch {
      this.lastError = 'analytics_initialization_failed';
      return false;
    }
  }

  /**
   * @param {string} event
   * @param {Record<string, unknown>} [properties]
   */
  capture(event, properties = {}) {
    if (!EVENT_SET.has(event)) return false;
    const safeProperties = sanitizeAnalyticsProperties(properties);
    const sent = Boolean(this.environment.enabled && this.sdk && this.consent.analytics);
    this.recordRecentEvent(event, safeProperties, sent);
    if (sent) this.sdk?.capture(event, safeProperties);
    return sent;
  }

  /**
   * @param {string} event
   * @param {Record<string, string>} properties
   * @param {boolean} sent
   */
  recordRecentEvent(event, properties, sent) {
    if (!this.storage) return;
    const recent = readRecentEvents(this.storage);
    recent.unshift({
      event,
      properties,
      sent,
      at: new Date().toISOString()
    });
    this.storage.setItem(RECENT_EVENTS_KEY, JSON.stringify(recent.slice(0, MAX_RECENT_EVENTS)));
  }

  getRecentEvents() {
    return readRecentEvents(this.storage);
  }

  clearDiagnostics() {
    this.storage?.removeItem(RECENT_EVENTS_KEY);
    this.lastError = '';
  }

  getStatus() {
    return {
      available: Boolean(this.environment.enabled && this.environment.key && this.environment.host),
      initialized: this.initialized,
      analytics: this.consent.analytics,
      sessionReplay: false,
      brewDataSharing: false,
      lastError: this.lastError
    };
  }
}

export const analytics = new AnalyticsService();
