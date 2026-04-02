import { DEFAULT_MODE, DEFAULT_SOUND_ENABLED, PRESETS, createDefaultDurations } from './timerPresets';
import type {
  CycleState,
  PersistedSession,
  TimerDurations,
  TimerMode,
  TimerPresetId,
  TimerState,
  TimerStatus,
} from './timerTypes';

export const STORAGE_KEY = 'tomato-clock.session.v1';

export const initialCycleState: CycleState = {
  focusCompleted: 0,
  focusRound: 1,
};

export function createInitialState(): TimerState {
  const durationsByPreset = createDefaultDurations();
  return {
    selectedPreset: 'classic',
    durationsByPreset,
    activeMode: DEFAULT_MODE,
    remainingSeconds: durationsByPreset.classic.focus,
    status: 'idle',
    cycle: initialCycleState,
    soundEnabled: DEFAULT_SOUND_ENABLED,
  };
}

export function getPresetCycleLength(presetId: TimerPresetId): number {
  return PRESETS[presetId].cycleLength;
}

export function getCurrentDurations(state: TimerState): TimerDurations {
  return state.durationsByPreset[state.selectedPreset];
}

export function formatTime(totalSeconds: number): string {
  const safeValue = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeValue / 60);
  const seconds = safeValue % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function getModeLabel(mode: TimerMode): string {
  if (mode === 'focus') {
    return 'pomodoro';
  }
  if (mode === 'shortBreak') {
    return 'short break';
  }
  return 'long break';
}

export function computeNextMode(
  activeMode: TimerMode,
  cycle: CycleState,
  presetId: TimerPresetId,
): { nextMode: TimerMode; nextCycle: CycleState } {
  if (activeMode !== 'focus') {
    return {
      nextMode: 'focus',
      nextCycle: cycle,
    };
  }

  const cycleLength = getPresetCycleLength(presetId);
  const nextCompleted = cycle.focusCompleted + 1;
  const nextRound = (nextCompleted % cycleLength) + 1;
  const nextMode = nextCompleted % cycleLength === 0 ? 'longBreak' : 'shortBreak';

  return {
    nextMode,
    nextCycle: {
      focusCompleted: nextCompleted,
      focusRound: nextRound,
    },
  };
}

export function selectPreset(state: TimerState, presetId: TimerPresetId): TimerState {
  const nextDurations = state.durationsByPreset[presetId];
  return {
    ...state,
    selectedPreset: presetId,
    activeMode: DEFAULT_MODE,
    remainingSeconds: nextDurations.focus,
    status: 'idle',
    cycle: initialCycleState,
  };
}

export function switchMode(state: TimerState, mode: TimerMode): TimerState {
  return {
    ...state,
    activeMode: mode,
    remainingSeconds: getCurrentDurations(state)[mode],
    status: 'idle',
  };
}

export function startTimer(state: TimerState): TimerState {
  return {
    ...state,
    status: 'running',
  };
}

export function pauseTimer(state: TimerState): TimerState {
  return {
    ...state,
    status: 'paused',
  };
}

export function resetCurrentMode(state: TimerState): TimerState {
  return {
    ...state,
    remainingSeconds: getCurrentDurations(state)[state.activeMode],
    status: 'idle',
  };
}

export function updateDurations(
  state: TimerState,
  presetId: TimerPresetId,
  durations: TimerDurations,
): TimerState {
  const durationsByPreset = {
    ...state.durationsByPreset,
    [presetId]: durations,
  };

  if (presetId !== state.selectedPreset) {
    return {
      ...state,
      durationsByPreset,
    };
  }

  return {
    ...state,
    durationsByPreset,
    remainingSeconds: durations[state.activeMode],
    status: 'idle',
    cycle: initialCycleState,
  };
}

export function toggleSound(state: TimerState): TimerState {
  return {
    ...state,
    soundEnabled: !state.soundEnabled,
  };
}

export function resetCycle(state: TimerState): TimerState {
  return {
    ...state,
    cycle: initialCycleState,
  };
}

export function tickTimer(state: TimerState, stepSeconds = 1): TimerState {
  if (state.status !== 'running') {
    return state;
  }

  const nextRemaining = state.remainingSeconds - stepSeconds;
  if (nextRemaining > 0) {
    return {
      ...state,
      remainingSeconds: nextRemaining,
    };
  }

  const { nextMode, nextCycle } = computeNextMode(state.activeMode, state.cycle, state.selectedPreset);
  return {
    ...state,
    activeMode: nextMode,
    remainingSeconds: getCurrentDurations(state)[nextMode],
    status: 'idle',
    cycle: nextCycle,
  };
}

export function serializeState(state: TimerState, timestamp: number): PersistedSession {
  return {
    version: 1,
    selectedPreset: state.selectedPreset,
    durationsByPreset: state.durationsByPreset,
    activeMode: state.activeMode,
    remainingSeconds: state.remainingSeconds,
    status: state.status,
    cycle: state.cycle,
    soundEnabled: state.soundEnabled,
    lastUpdatedAt: timestamp,
  };
}

function parseDurationValue(value: unknown, fallbackValue: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallbackValue;
  }
  return Math.max(60, Math.round(value));
}

function sanitizeDurations(raw: unknown, fallback: Record<TimerPresetId, TimerDurations>) {
  const source =
    typeof raw === 'object' && raw !== null
      ? (raw as Partial<Record<TimerPresetId, Partial<TimerDurations>>>)
      : {};

  return {
    classic: {
      focus: parseDurationValue(source.classic?.focus, fallback.classic.focus),
      shortBreak: parseDurationValue(source.classic?.shortBreak, fallback.classic.shortBreak),
      longBreak: parseDurationValue(source.classic?.longBreak, fallback.classic.longBreak),
    },
    deepFocus: {
      focus: parseDurationValue(source.deepFocus?.focus, fallback.deepFocus.focus),
      shortBreak: parseDurationValue(source.deepFocus?.shortBreak, fallback.deepFocus.shortBreak),
      longBreak: parseDurationValue(source.deepFocus?.longBreak, fallback.deepFocus.longBreak),
    },
  };
}

export function restoreState(raw: unknown, now: number): TimerState {
  const fallback = createInitialState();

  if (typeof raw !== 'object' || raw === null) {
    return fallback;
  }

  const session = raw as Partial<PersistedSession>;
  const presetId = session.selectedPreset === 'deepFocus' ? 'deepFocus' : 'classic';
  const durationsByPreset = sanitizeDurations(session.durationsByPreset, fallback.durationsByPreset);
  const activeMode: TimerMode =
    session.activeMode === 'shortBreak' || session.activeMode === 'longBreak'
      ? session.activeMode
      : 'focus';
  const status: TimerStatus =
    session.status === 'running' || session.status === 'paused' ? session.status : 'idle';
  const lastUpdatedAt = typeof session.lastUpdatedAt === 'number' ? session.lastUpdatedAt : now;
  const elapsedSeconds = Math.max(0, Math.floor((now - lastUpdatedAt) / 1000));
  const cycleLength = getPresetCycleLength(presetId);
  const focusCompleted =
    typeof session.cycle?.focusCompleted === 'number'
      ? Math.max(0, Math.floor(session.cycle.focusCompleted))
      : 0;
  const focusRound = focusCompleted % cycleLength + 1;

  let restoredState: TimerState = {
    selectedPreset: presetId,
    durationsByPreset,
    activeMode,
    remainingSeconds: parseDurationValue(
      session.remainingSeconds,
      durationsByPreset[presetId][activeMode],
    ),
    status,
    cycle: {
      focusCompleted,
      focusRound,
    },
    soundEnabled:
      typeof session.soundEnabled === 'boolean' ? session.soundEnabled : DEFAULT_SOUND_ENABLED,
  };

  if (restoredState.status !== 'running') {
    return restoredState;
  }

  let remainingElapsed = elapsedSeconds;
  while (remainingElapsed > 0 && restoredState.status === 'running') {
    if (remainingElapsed < restoredState.remainingSeconds) {
      restoredState = {
        ...restoredState,
        remainingSeconds: restoredState.remainingSeconds - remainingElapsed,
      };
      remainingElapsed = 0;
      break;
    }

    remainingElapsed -= restoredState.remainingSeconds;
    restoredState = tickTimer(restoredState, restoredState.remainingSeconds);
  }

  return restoredState;
}
