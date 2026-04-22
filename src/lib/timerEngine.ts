import { DEFAULT_MODE, DEFAULT_SOUND_ENABLED, PRESETS, createDefaultDurations } from './timerPresets';
import type {
  BreakMode,
  CycleState,
  PendingReview,
  PersistedSession,
  TimerDurations,
  TimerMode,
  TimerPresetId,
  TimerState,
  TimerStatus,
  WorkSessionRecord,
  WorkSessionReview,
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
    currentStageTotalSeconds: durationsByPreset.classic.focus,
    status: 'idle',
    cycle: initialCycleState,
    soundEnabled: DEFAULT_SOUND_ENABLED,
    pendingReview: null,
    workSessions: [],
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

function createWorkSessionId(completedAt: number, sessionNumber: number): string {
  return `work-${completedAt}-${sessionNumber}`;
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
    currentStageTotalSeconds: nextDurations.focus,
    status: 'idle',
    cycle: initialCycleState,
  };
}

export function switchMode(state: TimerState, mode: TimerMode): TimerState {
  const nextDuration = getCurrentDurations(state)[mode];
  return {
    ...state,
    activeMode: mode,
    remainingSeconds: nextDuration,
    currentStageTotalSeconds: nextDuration,
    status: 'idle',
  };
}

export function startTimer(state: TimerState): TimerState {
  if (state.status === 'awaitingReview') {
    return state;
  }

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
  const nextDuration = getCurrentDurations(state)[state.activeMode];
  return {
    ...state,
    remainingSeconds: nextDuration,
    currentStageTotalSeconds: nextDuration,
    status: 'idle',
  };
}

export function addMinuteToCurrentStage(state: TimerState): TimerState {
  if (state.status === 'awaitingReview') {
    return state;
  }

  return {
    ...state,
    remainingSeconds: state.remainingSeconds + 60,
    currentStageTotalSeconds: state.currentStageTotalSeconds + 60,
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
    currentStageTotalSeconds: durations[state.activeMode],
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
  const nextModeDuration = getCurrentDurations(state)[nextMode];

  if (state.activeMode === 'focus') {
    const completedAt = Date.now();
    const pendingReview: PendingReview = {
      sessionId: createWorkSessionId(completedAt, state.cycle.focusCompleted + 1),
      presetId: state.selectedPreset,
      round: state.cycle.focusRound,
      durationSeconds: state.currentStageTotalSeconds,
      completedAt,
      nextMode: nextMode as BreakMode,
      nextCycle,
    };

    return {
      ...state,
      activeMode: nextMode,
      remainingSeconds: nextModeDuration,
      currentStageTotalSeconds: nextModeDuration,
      status: 'awaitingReview',
      cycle: nextCycle,
      pendingReview,
    };
  }

  return {
    ...state,
    activeMode: nextMode,
    remainingSeconds: nextModeDuration,
    currentStageTotalSeconds: nextModeDuration,
    status: 'idle',
    cycle: nextCycle,
  };
}

export function submitReview(state: TimerState, review: WorkSessionReview): TimerState {
  if (!state.pendingReview) {
    return state;
  }

  const completedSession: WorkSessionRecord = {
    id: state.pendingReview.sessionId,
    presetId: state.pendingReview.presetId,
    round: state.pendingReview.round,
    durationSeconds: state.pendingReview.durationSeconds,
    completedAt: state.pendingReview.completedAt,
    breakMode: state.pendingReview.nextMode,
    review,
  };

  return {
    ...state,
    status: 'running',
    pendingReview: null,
    workSessions: [...state.workSessions, completedSession],
  };
}

export function serializeState(state: TimerState, timestamp: number): PersistedSession {
  return {
    version: 1,
    selectedPreset: state.selectedPreset,
    durationsByPreset: state.durationsByPreset,
    activeMode: state.activeMode,
    remainingSeconds: state.remainingSeconds,
    currentStageTotalSeconds: state.currentStageTotalSeconds,
    status: state.status,
    cycle: state.cycle,
    soundEnabled: state.soundEnabled,
    pendingReview: state.pendingReview,
    workSessions: state.workSessions,
    lastUpdatedAt: timestamp,
  };
}

function parseDurationValue(value: unknown, fallbackValue: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallbackValue;
  }
  return Math.max(60, Math.round(value));
}

function parseCountdownValue(value: unknown, fallbackValue: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallbackValue;
  }
  return Math.max(0, Math.round(value));
}

function parseTimestamp(value: unknown, fallbackValue: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallbackValue;
  }
  return Math.max(0, Math.floor(value));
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

function sanitizePendingReview(raw: unknown, fallbackPresetId: TimerPresetId): PendingReview | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }

  const source = raw as Partial<PendingReview>;
  const presetId = source.presetId === 'deepFocus' ? 'deepFocus' : fallbackPresetId;
  const cycleLength = getPresetCycleLength(presetId);
  const focusCompleted =
    typeof source.nextCycle?.focusCompleted === 'number'
      ? Math.max(0, Math.floor(source.nextCycle.focusCompleted))
      : 0;
  const nextMode: BreakMode = source.nextMode === 'longBreak' ? 'longBreak' : 'shortBreak';
  const completedAt = parseTimestamp(source.completedAt, 0);
  const roundValue = typeof source.round === 'number' ? Math.floor(source.round) : 1;

  return {
    sessionId:
      typeof source.sessionId === 'string' && source.sessionId.trim().length > 0
        ? source.sessionId
        : createWorkSessionId(completedAt, focusCompleted + 1),
    presetId,
    round: Math.min(cycleLength, Math.max(1, roundValue)),
    durationSeconds: parseDurationValue(source.durationSeconds, PRESETS[presetId].durations.focus),
    completedAt,
    nextMode,
    nextCycle: {
      focusCompleted,
      focusRound: focusCompleted % cycleLength + 1,
    },
  };
}

function sanitizeReview(raw: unknown): WorkSessionReview | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }

  const source = raw as Partial<WorkSessionReview>;
  const efficiencyScore =
    source.efficiencyScore === 1 ||
    source.efficiencyScore === 2 ||
    source.efficiencyScore === 3 ||
    source.efficiencyScore === 4 ||
    source.efficiencyScore === 5
      ? source.efficiencyScore
      : null;

  if (typeof source.summary !== 'string' || typeof source.distractionNotes !== 'string' || !efficiencyScore) {
    return null;
  }

  return {
    summary: source.summary,
    distractionNotes: source.distractionNotes,
    efficiencyScore,
  };
}

function sanitizeWorkSessions(raw: unknown): WorkSessionRecord[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const sessions: WorkSessionRecord[] = [];

  for (const item of raw) {
    if (typeof item !== 'object' || item === null) {
      continue;
    }

    const source = item as Partial<WorkSessionRecord>;
    const review = sanitizeReview(source.review);
    if (!review) {
      continue;
    }

    const presetId = source.presetId === 'deepFocus' ? 'deepFocus' : 'classic';
    const cycleLength = getPresetCycleLength(presetId);
    const completedAt = parseTimestamp(source.completedAt, 0);
    const durationSeconds = parseDurationValue(source.durationSeconds, PRESETS[presetId].durations.focus);
    const roundValue = typeof source.round === 'number' ? Math.floor(source.round) : 1;
    const breakMode: BreakMode = source.breakMode === 'longBreak' ? 'longBreak' : 'shortBreak';

    sessions.push({
      id:
        typeof source.id === 'string' && source.id.trim().length > 0
          ? source.id
          : createWorkSessionId(completedAt, sessions.length + 1),
      presetId,
      round: Math.min(cycleLength, Math.max(1, roundValue)),
      durationSeconds,
      completedAt,
      breakMode,
      review,
    });
  }

  return sessions;
}

export function restoreState(raw: unknown, now: number): TimerState {
  const fallback = createInitialState();

  if (typeof raw !== 'object' || raw === null) {
    return fallback;
  }

  const session = raw as Partial<PersistedSession>;
  const presetId = session.selectedPreset === 'deepFocus' ? 'deepFocus' : 'classic';
  const durationsByPreset = sanitizeDurations(session.durationsByPreset, fallback.durationsByPreset);
  const baseActiveMode: TimerMode =
    session.activeMode === 'shortBreak' || session.activeMode === 'longBreak'
      ? session.activeMode
      : 'focus';
  const pendingReview = sanitizePendingReview(session.pendingReview, presetId);
  const activeMode = pendingReview ? pendingReview.nextMode : baseActiveMode;
  const status: TimerStatus = pendingReview
    ? 'awaitingReview'
    : session.status === 'running' || session.status === 'paused'
      ? session.status
      : 'idle';
  const lastUpdatedAt = typeof session.lastUpdatedAt === 'number' ? session.lastUpdatedAt : now;
  const elapsedSeconds = Math.max(0, Math.floor((now - lastUpdatedAt) / 1000));
  const cycleLength = getPresetCycleLength(presetId);
  const focusCompleted = pendingReview
    ? pendingReview.nextCycle.focusCompleted
    : typeof session.cycle?.focusCompleted === 'number'
      ? Math.max(0, Math.floor(session.cycle.focusCompleted))
      : 0;
  const focusRound = focusCompleted % cycleLength + 1;
  const remainingSeconds = parseCountdownValue(
    session.remainingSeconds,
    durationsByPreset[presetId][activeMode],
  );
  const currentStageTotalSeconds = Math.max(
    parseDurationValue(session.currentStageTotalSeconds, durationsByPreset[presetId][activeMode]),
    remainingSeconds,
  );

  let restoredState: TimerState = {
    selectedPreset: presetId,
    durationsByPreset,
    activeMode,
    remainingSeconds,
    currentStageTotalSeconds,
    status,
    cycle: {
      focusCompleted,
      focusRound,
    },
    soundEnabled:
      typeof session.soundEnabled === 'boolean' ? session.soundEnabled : DEFAULT_SOUND_ENABLED,
    pendingReview,
    workSessions: sanitizeWorkSessions(session.workSessions),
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

    const completedAt = now - Math.max(0, remainingElapsed - restoredState.remainingSeconds) * 1000;
    remainingElapsed -= restoredState.remainingSeconds;
    const completedState = tickTimer(restoredState, restoredState.remainingSeconds);
    if (completedState.pendingReview) {
      restoredState = {
        ...completedState,
        pendingReview: {
          ...completedState.pendingReview,
          completedAt,
          sessionId: createWorkSessionId(completedAt, restoredState.cycle.focusCompleted + 1),
        },
      };
      continue;
    }

    restoredState = completedState;
  }

  return restoredState;
}
