import type { TimerDurations, TimerMode, TimerPreset, TimerPresetId } from './timerTypes';

export const DEFAULT_MODE: TimerMode = 'focus';

export const DEFAULT_SOUND_ENABLED = true;

export const PRESETS: Record<TimerPresetId, TimerPreset> = {
  classic: {
    id: 'classic',
    label: 'Classic',
    cycleLength: 4,
    durations: {
      focus: 25 * 60,
      shortBreak: 5 * 60,
      longBreak: 15 * 60,
    },
  },
  deepFocus: {
    id: 'deepFocus',
    label: 'Deep Focus',
    cycleLength: 4,
    durations: {
      focus: 50 * 60,
      shortBreak: 10 * 60,
      longBreak: 25 * 60,
    },
  },
};

export function createDefaultDurations(): Record<TimerPresetId, TimerDurations> {
  return {
    classic: { ...PRESETS.classic.durations },
    deepFocus: { ...PRESETS.deepFocus.durations },
  };
}
