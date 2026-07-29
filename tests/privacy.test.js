import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  defaultConsent,
  loadConsent,
  normalizeConsent,
  saveConsent
} from '../src/privacy.js';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
}

test('all optional data collection is off by default', () => {
  assert.deepEqual(defaultConsent(), {
    necessaryStorage: true,
    analytics: false,
    sessionReplay: false,
    brewDataSharing: false,
    completed: false,
    consentVersion: CONSENT_VERSION,
    updatedAt: ''
  });
});

test('only anonymous product analytics can be enabled in the initial Beta', () => {
  const storage = memoryStorage();
  const saved = saveConsent({
    analytics: true,
    sessionReplay: true,
    brewDataSharing: true
  }, storage, new Date('2026-07-29T00:00:00.000Z'));

  assert.equal(saved.analytics, true);
  assert.equal(saved.sessionReplay, false);
  assert.equal(saved.brewDataSharing, false);
  assert.equal(saved.necessaryStorage, true);
  assert.equal(saved.completed, true);
  assert.deepEqual(loadConsent(storage), saved);
  assert.ok(storage.getItem(CONSENT_STORAGE_KEY));
});

test('an old or malformed consent record never opts a user in', () => {
  const old = normalizeConsent({
    consentVersion: 'old-version',
    analytics: true,
    sessionReplay: true,
    brewDataSharing: true,
    completed: true
  });
  assert.equal(old.analytics, false);
  assert.equal(old.sessionReplay, false);
  assert.equal(old.brewDataSharing, false);
  assert.equal(old.completed, false);

  const storage = memoryStorage();
  storage.setItem(CONSENT_STORAGE_KEY, '{broken json');
  assert.deepEqual(loadConsent(storage), defaultConsent());
});
