import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addMinuteToCurrentStage,
  computeNextMode,
  createInitialState,
  formatTime,
  restoreState,
  selectPreset,
  submitReview,
  switchMode,
  tickTimer,
  updateDurations,
} from '../src/lib/timerEngine';

describe('timerEngine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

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
    expect(next.currentStageTotalSeconds).toBe(3000);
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
    expect(next.currentStageTotalSeconds).toBe(1800);
    expect(next.durationsByPreset.classic.shortBreak).toBe(420);
  });

  it('adds one minute to the current stage without changing preset durations', () => {
    const next = addMinuteToCurrentStage(createInitialState());
    expect(next.remainingSeconds).toBe(1560);
    expect(next.currentStageTotalSeconds).toBe(1560);
    expect(next.durationsByPreset.classic.focus).toBe(1500);
  });

  it('moves a completed focus session into review state', () => {
    vi.spyOn(Date, 'now').mockReturnValue(200_000);
    const runningFocus = {
      ...createInitialState(),
      remainingSeconds: 1,
      status: 'running' as const,
    };
    const next = tickTimer(runningFocus);
    expect(next.status).toBe('awaitingReview');
    expect(next.activeMode).toBe('shortBreak');
    expect(next.remainingSeconds).toBe(300);
    expect(next.currentStageTotalSeconds).toBe(300);
    expect(next.cycle).toEqual({ focusCompleted: 1, focusRound: 2 });
    expect(next.pendingReview).toEqual({
      sessionId: 'work-200000-1',
      presetId: 'classic',
      round: 1,
      durationSeconds: 1500,
      completedAt: 200_000,
      nextMode: 'shortBreak',
      nextCycle: { focusCompleted: 1, focusRound: 2 },
    });
  });

  it('submits the review, appends the work session, and starts the break timer', () => {
    vi.spyOn(Date, 'now').mockReturnValue(200_000);
    const completedFocus = tickTimer({
      ...createInitialState(),
      remainingSeconds: 1,
      status: 'running' as const,
    });
    const next = submitReview(completedFocus, {
      summary: 'Finished the inbox cleanup.',
      distractionNotes: 'Checked chat twice because notifications were left on.',
      efficiencyScore: 4,
    });

    expect(next.status).toBe('running');
    expect(next.activeMode).toBe('shortBreak');
    expect(next.remainingSeconds).toBe(300);
    expect(next.pendingReview).toBeNull();
    expect(next.workSessions).toEqual([
      {
        id: 'work-200000-1',
        presetId: 'classic',
        round: 1,
        durationSeconds: 1500,
        completedAt: 200_000,
        breakMode: 'shortBreak',
        review: {
          summary: 'Finished the inbox cleanup.',
          distractionNotes: 'Checked chat twice because notifications were left on.',
          efficiencyScore: 4,
        },
      },
    ]);
  });

  it('restores a running focus session into review state after enough elapsed time', () => {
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
    expect(restored.status).toBe('awaitingReview');
    expect(restored.cycle).toEqual({ focusCompleted: 1, focusRound: 2 });
    expect(restored.pendingReview).toEqual({
      sessionId: 'work-121000-1',
      presetId: 'classic',
      round: 1,
      durationSeconds: 1500,
      completedAt: 121_000,
      nextMode: 'shortBreak',
      nextCycle: { focusCompleted: 1, focusRound: 2 },
    });
  });

  it('uses the updated duration when switching modes', () => {
    const updated = updateDurations(createInitialState(), 'classic', {
      focus: 1500,
      shortBreak: 180,
      longBreak: 900,
    });
    const next = switchMode(updated, 'shortBreak');
    expect(next.remainingSeconds).toBe(180);
    expect(next.currentStageTotalSeconds).toBe(180);
  });
});
