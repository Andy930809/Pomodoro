import { describe, expect, it } from 'vitest';
import {
  computeNextMode,
  createInitialState,
  formatTime,
  restoreState,
  selectPreset,
  switchMode,
  tickTimer,
  updateDurations,
} from '../src/lib/timerEngine';

describe('timerEngine', () => {
  it('formats time as mm:ss', () => {
    expect(formatTime(86)).toBe('01:26');
    expect(formatTime(0)).toBe('00:00');
  });

  it('switches to short break after first focus interval', () => {
    const result = computeNextMode('focus', { focusCompleted: 0, focusRound: 1 }, 'classic');
    expect(result.nextMode).toBe('shortBreak');
    expect(result.nextCycle).toEqual({ focusCompleted: 1, focusRound: 2 });
  });

  it('switches to long break after the fourth focus interval', () => {
    const result = computeNextMode('focus', { focusCompleted: 3, focusRound: 4 }, 'classic');
    expect(result.nextMode).toBe('longBreak');
    expect(result.nextCycle).toEqual({ focusCompleted: 4, focusRound: 1 });
  });

  it('keeps break completion returning to focus without mutating cycle', () => {
    const result = computeNextMode('shortBreak', { focusCompleted: 2, focusRound: 3 }, 'classic');
    expect(result.nextMode).toBe('focus');
    expect(result.nextCycle).toEqual({ focusCompleted: 2, focusRound: 3 });
  });

  it('applies the selected preset and resets focus state', () => {
    const next = selectPreset(createInitialState(), 'deepFocus');
    expect(next.selectedPreset).toBe('deepFocus');
    expect(next.activeMode).toBe('focus');
    expect(next.remainingSeconds).toBe(3000);
    expect(next.cycle).toEqual({ focusCompleted: 0, focusRound: 1 });
  });

  it('updates current preset durations and refreshes active mode duration', () => {
    const current = createInitialState();
    const next = updateDurations(current, 'classic', {
      focus: 1800,
      shortBreak: 420,
      longBreak: 1200,
    });
    expect(next.remainingSeconds).toBe(1800);
    expect(next.durationsByPreset.classic.shortBreak).toBe(420);
  });

  it('moves to the next mode and stops when a running timer completes', () => {
    const runningFocus = {
      ...createInitialState(),
      remainingSeconds: 1,
      status: 'running' as const,
    };
    const next = tickTimer(runningFocus);
    expect(next.status).toBe('idle');
    expect(next.activeMode).toBe('shortBreak');
    expect(next.remainingSeconds).toBe(300);
    expect(next.cycle).toEqual({ focusCompleted: 1, focusRound: 2 });
  });

  it('restores a running session by consuming elapsed time', () => {
    const raw = {
      version: 1,
      selectedPreset: 'classic',
      durationsByPreset: {
        classic: { focus: 1500, shortBreak: 300, longBreak: 900 },
        deepFocus: { focus: 3000, shortBreak: 600, longBreak: 1500 },
      },
      activeMode: 'focus',
      remainingSeconds: 120,
      status: 'running',
      cycle: { focusCompleted: 0, focusRound: 1 },
      soundEnabled: true,
      lastUpdatedAt: 1_000,
    };
    const restored = restoreState(raw, 121_000);
    expect(restored.activeMode).toBe('shortBreak');
    expect(restored.remainingSeconds).toBe(300);
    expect(restored.status).toBe('idle');
    expect(restored.cycle).toEqual({ focusCompleted: 1, focusRound: 2 });
  });

  it('uses the updated duration when switching modes', () => {
    const updated = updateDurations(createInitialState(), 'classic', {
      focus: 1500,
      shortBreak: 180,
      longBreak: 900,
    });
    const next = switchMode(updated, 'shortBreak');
    expect(next.remainingSeconds).toBe(180);
  });
});
