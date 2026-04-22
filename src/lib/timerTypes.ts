export type TimerMode = 'focus' | 'shortBreak' | 'longBreak';

export type TimerPresetId = 'classic' | 'deepFocus';

export type BreakMode = Exclude<TimerMode, 'focus'>;

export type TimerPreset = {
  id: TimerPresetId;
  label: string;
  cycleLength: number;
  durations: Record<TimerMode, number>;
};

export type TimerStatus = 'idle' | 'running' | 'paused' | 'awaitingReview';

export type TimerDurations = Record<TimerMode, number>;

export type CycleState = {
  focusCompleted: number;
  focusRound: number;
};

export type EfficiencyScore = 1 | 2 | 3 | 4 | 5;

export type WorkSessionReview = {
  summary: string;
  distractionNotes: string;
  efficiencyScore: EfficiencyScore;
};

export type PendingReview = {
  sessionId: string;
  presetId: TimerPresetId;
  round: number;
  durationSeconds: number;
  completedAt: number;
  nextMode: BreakMode;
  nextCycle: CycleState;
};

export type WorkSessionRecord = {
  id: string;
  presetId: TimerPresetId;
  round: number;
  durationSeconds: number;
  completedAt: number;
  breakMode: BreakMode;
  review: WorkSessionReview;
};

export type PersistedSession = {
  version: 1;
  selectedPreset: TimerPresetId;
  durationsByPreset: Record<TimerPresetId, TimerDurations>;
  activeMode: TimerMode;
  remainingSeconds: number;
  currentStageTotalSeconds: number;
  status: TimerStatus;
  cycle: CycleState;
  soundEnabled: boolean;
  pendingReview: PendingReview | null;
  workSessions: WorkSessionRecord[];
  lastUpdatedAt: number;
};

export type TimerState = {
  selectedPreset: TimerPresetId;
  durationsByPreset: Record<TimerPresetId, TimerDurations>;
  activeMode: TimerMode;
  remainingSeconds: number;
  currentStageTotalSeconds: number;
  status: TimerStatus;
  cycle: CycleState;
  soundEnabled: boolean;
  pendingReview: PendingReview | null;
  workSessions: WorkSessionRecord[];
};
