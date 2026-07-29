import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANALYTICS_EVENTS,
  AnalyticsService,
  completionTimeRange,
  sanitizeAnalyticsProperties
} from '../src/analytics.js';
import { saveConsent } from '../src/privacy.js';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key)
  };
}

function makeSdk() {
  const calls = [];
  return {
    calls,
    sdk: {
      init: (key, config) => calls.push(['init', key, config]),
      capture: (event, properties) => calls.push(['capture', event, properties]),
      opt_in_capturing: () => calls.push(['opt_in']),
      opt_out_capturing: () => calls.push(['opt_out']),
      startSessionRecording: () => calls.push(['replay_start']),
      stopSessionRecording: () => calls.push(['replay_stop'])
    }
  };
}

test('the strict property allowlist removes personal and free-text data', () => {
  const safe = sanitizeAnalyticsProperties({
    device_category: 'mobile',
    dripper_category: 'conical',
    completion_time_range: '2_to_3m',
    name: 'Jeremy',
    email: 'person@example.com',
    tasting_notes: '莓果和焦糖',
    recipe: { coffee: 16, water: 250 },
    exact_temperature: 93,
    custom_text: 'private',
    form_data: 'input contents',
    $current_url: 'https://coffee.example/brew?bean=secret',
    url_query: 'bean=secret',
    request_body: '{"token":"secret"}',
    response_body: '{"record":"private"}',
    api_content: 'private payload'
  });

  assert.equal(safe.dripper_category, 'conical');
  assert.equal(safe.completion_time_range, '2_to_3m');
  [
    'name',
    'email',
    'tasting_notes',
    'recipe',
    'exact_temperature',
    'custom_text',
    'form_data',
    '$current_url',
    'url_query',
    'request_body',
    'response_body',
    'api_content'
  ]
    .forEach((key) => assert.equal(Object.hasOwn(safe, key), false));
});

test('PostHog is never loaded in a disabled environment', async () => {
  let loaded = false;
  const storage = memoryStorage();
  const service = new AnalyticsService({
    storage,
    environment: { enabled: false, key: 'public-project-token', host: 'https://example.test' },
    sdkLoader: async () => {
      loaded = true;
      return makeSdk().sdk;
    }
  });
  const consent = saveConsent({ analytics: true }, storage);

  assert.equal(await service.configure(consent), false);
  assert.equal(loaded, false);
  assert.equal(service.capture('app_opened'), false);
});

test('only allowlisted anonymous events start and Session Replay stays hard-disabled', async () => {
  const storage = memoryStorage();
  const mock = makeSdk();
  const service = new AnalyticsService({
    storage,
    environment: { enabled: true, key: 'public-project-token', host: 'https://example.test' },
    sdkLoader: async () => mock.sdk
  });
  const analyticsOnly = saveConsent({
    analytics: true,
    sessionReplay: false,
    brewDataSharing: false
  }, storage);

  assert.equal(await service.configure(analyticsOnly), true);
  const init = mock.calls.find(([name]) => name === 'init');
  const config = init?.[2];
  assert.equal(config.autocapture, false);
  assert.equal(config.disable_session_recording, true);
  assert.equal(config.session_recording.maskAllInputs, true);
  assert.equal(config.session_recording.maskTextSelector, '*');
  assert.equal(config.mask_all_text, true);
  assert.equal(config.mask_all_element_attributes, true);
  assert.equal(mock.calls.some(([name]) => name === 'replay_start'), false);

  const filtered = config.before_send({
    event: 'app_opened',
    properties: {
      device_category: 'mobile',
      $current_url: 'https://coffee.example/brew?bean=secret',
      $referrer: 'https://search.example/?q=private',
      form_data: 'private',
      api_content: 'private'
    }
  });
  assert.equal(filtered.event, 'app_opened');
  assert.equal(filtered.properties.device_category, 'mobile');
  ['$current_url', '$referrer', 'form_data', 'api_content']
    .forEach((key) => assert.equal(Object.hasOwn(filtered.properties, key), false));
  assert.equal(config.before_send({ event: '$snapshot', properties: {} }), null);
  assert.equal(config.before_send({ event: '$pageview', properties: {} }), null);

  const replayRequest = config.session_recording.maskCapturedNetworkRequestFn({
    name: 'https://api.example.test/records?token=secret',
    body: { token: 'secret' },
    requestHeaders: { authorization: 'secret' },
    responseBody: { private: true },
    responseHeaders: { 'x-secret': 'yes' }
  });
  assert.equal(replayRequest.name, 'https://api.example.test/records');
  assert.equal(replayRequest.body, undefined);
  assert.deepEqual(replayRequest.requestHeaders, {});
  assert.equal(replayRequest.responseBody, undefined);
  assert.deepEqual(replayRequest.responseHeaders, {});

  assert.equal(service.capture('app_opened', { email: 'never@example.com' }), true);
  const capture = mock.calls.find(([name]) => name === 'capture');
  assert.equal(Object.hasOwn(capture[2], 'email'), false);

  const replayConsent = saveConsent({
    analytics: false,
    sessionReplay: true,
    brewDataSharing: true
  }, storage);
  assert.equal(await service.configure(replayConsent), false);
  assert.equal(service.getStatus().sessionReplay, false);
  assert.equal(service.getStatus().brewDataSharing, false);
  assert.equal(mock.calls.some(([name]) => name === 'replay_start'), false);
  assert.equal(service.capture('app_opened'), false);
});

test('unknown events are rejected and all required event names are registered', () => {
  const service = new AnalyticsService({
    storage: memoryStorage(),
    environment: { enabled: false, key: '', host: '' }
  });
  assert.equal(service.capture('free_text_event'), false);
  assert.equal(ANALYTICS_EVENTS.length, 16);
  assert.equal(new Set(ANALYTICS_EVENTS).size, 16);
});

test('completion time is recorded only as a coarse range', () => {
  assert.equal(completionTimeRange(119), 'under_2m');
  assert.equal(completionTimeRange(120), '2_to_3m');
  assert.equal(completionTimeRange(180), '3_to_4m');
  assert.equal(completionTimeRange(240), '4m_plus');
  assert.equal(completionTimeRange(Number.NaN), 'unknown');
});
