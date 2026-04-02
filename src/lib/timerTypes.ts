export type TimerMode = 'focus' | 'shortBreak' | 'longBreak';

export type TimerPresetId = 'classic' | 'deepFocus';

export type TimerPreset = {
  id: TimerPresetId;
  label: string;
  cycleLength: number;
  durations: Record<TimerMode, number>;
};

export type TimerStatus = 'idle' | 'running' | 'paused';

export type TimerDurations = Record<TimerMode, number>;

export type CycleState = {
  focusCompleted: number;
  focusRound: number;
};

export type PersistedSession = {
  version: 1;
  selectedPreset: TimerPresetId;
  durationsByPreset: Record<TimerPresetId, TimerDurations>;
  activeMode: TimerMode;
  remainingSeconds: number;
  status: TimerStatus;
  cycle: CycleState;
  soundEnabled: boolean;
  lastUpdatedAt: number;
};

export type TimerState = {
  selectedPreset: TimerPresetId;
  durationsByPreset: Record<TimerPresetId, TimerDurations>;
  activeMode: TimerMode;
  remainingSeconds: number;
  status: TimerStatus;
  cycle: CycleState;
  soundEnabled: boolean;
};
