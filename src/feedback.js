const SATISFACTION_KEY = 'coffeeLabBetaSatisfactionV1';
const LOCAL_FEEDBACK_KEY = 'coffeeLabBetaLocalFeedbackV1';

/**
 * @typedef {{getItem: (key: string) => string | null, setItem: (key: string, value: string) => void, removeItem: (key: string) => void}} StorageLike
 * @typedef {{brewCompletions: number, status: 'pending' | 'answered' | 'dismissed', rating: number | null, updatedAt: string}} SatisfactionState
 */

/** @param {StorageLike | undefined} storage */
export function loadSatisfactionState(storage = globalThis.localStorage) {
  /** @type {SatisfactionState} */
  const fallback = { brewCompletions: 0, status: 'pending', rating: null, updatedAt: '' };
  if (!storage) return fallback;
  try {
    const parsed = JSON.parse(storage.getItem(SATISFACTION_KEY) || '{}');
    return {
      brewCompletions: Math.max(0, Number(parsed.brewCompletions) || 0),
      status: ['answered', 'dismissed'].includes(parsed.status) ? parsed.status : 'pending',
      rating: typeof parsed.rating === 'number' && Number.isFinite(parsed.rating) ? parsed.rating : null,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : ''
    };
  } catch {
    return fallback;
  }
}

/** @param {StorageLike | undefined} storage */
export function recordBrewCompletion(storage = globalThis.localStorage) {
  const current = loadSatisfactionState(storage);
  const next = { ...current, brewCompletions: current.brewCompletions + 1, updatedAt: new Date().toISOString() };
  storage?.setItem(SATISFACTION_KEY, JSON.stringify(next));
  return {
    state: next,
    shouldShow: next.brewCompletions === 3 && next.status === 'pending'
  };
}

/**
 * @param {number | null} rating
 * @param {'answered' | 'dismissed'} status
 * @param {StorageLike | undefined} storage
 */
export function saveSatisfaction(rating, status, storage = globalThis.localStorage) {
  const current = loadSatisfactionState(storage);
  const next = {
    ...current,
    status,
    rating: status === 'answered' && Number.isFinite(rating) ? Math.min(5, Math.max(1, Number(rating))) : null,
    updatedAt: new Date().toISOString()
  };
  storage?.setItem(SATISFACTION_KEY, JSON.stringify(next));
  return next;
}

/** @param {number | null} rating */
export function satisfactionRange(rating) {
  if (!Number.isFinite(rating)) return 'not_answered';
  if (Number(rating) <= 2) return 'low';
  if (Number(rating) === 3) return 'neutral';
  return 'high';
}

/**
 * Text remains local and is only handed to the device share sheet on an explicit user action.
 * @param {{goal?: string, difficulty?: string, feature?: string}} responses
 */
export function buildFeedbackShareText(responses = {}) {
  return [
    'Coffee Lab 封閉 Beta 意見',
    '',
    `1. 想完成甚麼：${String(responses.goal || '').trim() || '未填'}`,
    `2. 困難位置：${String(responses.difficulty || '').trim() || '未填'}`,
    `3. 希望加入功能：${String(responses.feature || '').trim() || '未填'}`
  ].join('\n');
}

/**
 * @param {{goal?: string, difficulty?: string, feature?: string}} responses
 * @param {StorageLike | undefined} storage
 */
export function saveFeedbackLocally(responses, storage = globalThis.localStorage) {
  const record = {
    goal: String(responses.goal || '').trim(),
    difficulty: String(responses.difficulty || '').trim(),
    feature: String(responses.feature || '').trim(),
    createdAt: new Date().toISOString()
  };
  storage?.setItem(LOCAL_FEEDBACK_KEY, JSON.stringify(record));
  return record;
}

/** @param {StorageLike | undefined} storage */
export function clearBetaFeedback(storage = globalThis.localStorage) {
  storage?.removeItem(SATISFACTION_KEY);
  storage?.removeItem(LOCAL_FEEDBACK_KEY);
}
