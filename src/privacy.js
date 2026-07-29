export const CONSENT_VERSION = 'beta-consent-v1';
export const CONSENT_STORAGE_KEY = 'coffeeLabBetaConsentV1';
export const SESSION_REPLAY_ENABLED = false;
export const BREW_DATA_SHARING_ENABLED = false;

/**
 * @typedef {Object} BetaConsent
 * @property {true} necessaryStorage
 * @property {boolean} analytics
 * @property {boolean} sessionReplay
 * @property {boolean} brewDataSharing
 * @property {boolean} completed
 * @property {string} consentVersion
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} StorageLike
 * @property {(key: string) => string | null} getItem
 * @property {(key: string, value: string) => void} setItem
 */

/** @returns {BetaConsent} */
export function defaultConsent() {
  return {
    necessaryStorage: true,
    analytics: false,
    sessionReplay: false,
    brewDataSharing: false,
    completed: false,
    consentVersion: CONSENT_VERSION,
    updatedAt: ''
  };
}

/**
 * @param {unknown} raw
 * @returns {BetaConsent}
 */
export function normalizeConsent(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const value = /** @type {Record<string, unknown>} */ (source);
  const sameVersion = value.consentVersion === CONSENT_VERSION;
  return {
    necessaryStorage: true,
    analytics: sameVersion && value.analytics === true,
    sessionReplay: SESSION_REPLAY_ENABLED && sameVersion && value.sessionReplay === true,
    brewDataSharing: BREW_DATA_SHARING_ENABLED && sameVersion && value.brewDataSharing === true,
    completed: sameVersion && value.completed === true,
    consentVersion: CONSENT_VERSION,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : ''
  };
}

/**
 * @param {StorageLike | undefined} [storage]
 * @returns {BetaConsent}
 */
export function loadConsent(storage = globalThis.localStorage) {
  if (!storage) return defaultConsent();
  try {
    const saved = storage.getItem(CONSENT_STORAGE_KEY);
    return saved ? normalizeConsent(JSON.parse(saved)) : defaultConsent();
  } catch {
    return defaultConsent();
  }
}

/**
 * @param {Partial<BetaConsent>} choices
 * @param {StorageLike | undefined} [storage]
 * @param {Date} [now]
 * @returns {BetaConsent}
 */
export function saveConsent(choices, storage = globalThis.localStorage, now = new Date()) {
  const consent = normalizeConsent({
    ...choices,
    completed: true,
    consentVersion: CONSENT_VERSION,
    updatedAt: now.toISOString()
  });
  if (storage) storage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(consent));
  return consent;
}
