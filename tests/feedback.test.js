import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFeedbackShareText,
  loadSatisfactionState,
  recordBrewCompletion,
  satisfactionRange,
  saveSatisfaction
} from '../src/feedback.js';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key)
  };
}

test('the satisfaction prompt appears once after the third completed brew', () => {
  const storage = memoryStorage();
  assert.equal(recordBrewCompletion(storage).shouldShow, false);
  assert.equal(recordBrewCompletion(storage).shouldShow, false);
  assert.equal(recordBrewCompletion(storage).shouldShow, true);
  assert.equal(recordBrewCompletion(storage).shouldShow, false);
});

test('dismissing the satisfaction prompt prevents repeat prompts', () => {
  const storage = memoryStorage();
  recordBrewCompletion(storage);
  recordBrewCompletion(storage);
  saveSatisfaction(null, 'dismissed', storage);
  assert.equal(recordBrewCompletion(storage).shouldShow, false);
  assert.equal(loadSatisfactionState(storage).status, 'dismissed');
  assert.equal(loadSatisfactionState(storage).rating, null);
});

test('satisfaction values become anonymous ranges', () => {
  assert.equal(satisfactionRange(1), 'low');
  assert.equal(satisfactionRange(3), 'neutral');
  assert.equal(satisfactionRange(5), 'high');
  assert.equal(satisfactionRange(null), 'not_answered');
});

test('feedback share text contains only fields the user explicitly entered', () => {
  const result = buildFeedbackShareText({
    goal: '儲存沖煮',
    difficulty: '找不到按鈕',
    feature: '希望有搜尋'
  });
  assert.match(result, /儲存沖煮/);
  assert.match(result, /找不到按鈕/);
  assert.match(result, /希望有搜尋/);
  assert.doesNotMatch(result, /email|name/i);
});
