import { STORAGE_KEY, restoreState, serializeState } from './timerEngine';
import type { TimerState } from './timerTypes';

export function loadState(now = Date.now()): TimerState | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const rawValue = window.localStorage.getItem(STORAGE_KEY);
  if (!rawValue) {
    return null;
  }

  try {
    return restoreState(JSON.parse(rawValue), now);
  } catch {
    return null;
  }
}

export function saveState(state: TimerState, now = Date.now()) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeState(state, now)));
}
