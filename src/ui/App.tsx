import { useEffect, useRef, useState } from 'react';
import { playCompletionSound } from '../lib/audio';
import {
  addMinuteToCurrentStage,
  createInitialState,
  formatTime,
  getCurrentDurations,
  getModeLabel,
  pauseTimer,
  resetCurrentMode,
  resetCycle,
  selectPreset,
  startTimer,
  submitReview,
  switchMode,
  tickTimer,
  toggleSound,
  updateDurations,
} from '../lib/timerEngine';
import { loadState, saveState } from '../lib/storage';
import { PRESETS } from '../lib/timerPresets';
import type { TimerDurations, TimerMode, TimerPresetId, TimerState, WorkSessionReview } from '../lib/timerTypes';
import { ReviewModal } from './ReviewModal';

type SettingsDraft = Record<TimerPresetId, TimerDurations>;

const PRESET_IDS = Object.keys(PRESETS) as TimerPresetId[];
const TIMER_MODES: TimerMode[] = ['focus', 'shortBreak', 'longBreak'];

function toMinutes(seconds: number): string {
  return String(Math.round(seconds / 60));
}

function fromMinutes(value: string, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.round(parsed * 60);
}

function getStatusLabel(status: TimerState['status']): string {
  if (status === 'idle') {
    return 'waiting';
  }
  if (status === 'awaitingReview') {
    return 'review pending';
  }
  return status;
}

export function App() {
  const initialStateRef = useRef<TimerState | null>(null);
  if (!initialStateRef.current) {
    initialStateRef.current = loadState() ?? createInitialState();
  }

  const initialState = initialStateRef.current;
  const [state, setState] = useState<TimerState>(initialState);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsPresetId, setSettingsPresetId] = useState<TimerPresetId>('classic');
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft>(() =>
    structuredClone(initialState.durationsByPreset),
  );

  useEffect(() => {
    setSettingsDraft(structuredClone(state.durationsByPreset));
  }, [state.durationsByPreset]);

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    if (state.pendingReview) {
      setIsSettingsOpen(false);
    }
  }, [state.pendingReview]);

  useEffect(() => {
    if (state.status !== 'running') {
      return;
    }

    const intervalId = window.setInterval(() => {
      setState((currentState) => {
        const nextState = tickTimer(currentState);
        const completedInterval =
          currentState.status === 'running' &&
          nextState.status !== 'running' &&
          nextState.activeMode !== currentState.activeMode;

        if (completedInterval && nextState.soundEnabled) {
          playCompletionSound();
        }

        return nextState;
      });
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [state.status]);

  const currentPreset = PRESETS[state.selectedPreset];
  const currentDurations = getCurrentDurations(state);
  const displayedRound =
    state.activeMode === 'focus'
      ? state.cycle.focusRound
      : state.cycle.focusCompleted === 0
        ? 1
        : ((state.cycle.focusCompleted - 1) % currentPreset.cycleLength) + 1;
  const roundLabel = `Round ${displayedRound} of ${currentPreset.cycleLength}`;
  const modeLabel = getModeLabel(state.activeMode);
  const statusLabel = getStatusLabel(state.status);

  const handlePrimaryAction = () => {
    setState((currentState) => {
      if (currentState.status === 'running') {
        return pauseTimer(currentState);
      }
      return startTimer(currentState);
    });
  };

  const handlePresetChange = (presetId: TimerPresetId) => {
    setState((currentState) => selectPreset(currentState, presetId));
  };

  const updateDraftValue = (presetId: TimerPresetId, mode: TimerMode, rawValue: string) => {
    setSettingsDraft((currentDraft) => ({
      ...currentDraft,
      [presetId]: {
        ...currentDraft[presetId],
        [mode]: fromMinutes(rawValue, currentDraft[presetId][mode]),
      },
    }));
  };

  const saveDraft = () => {
    const nextDraft = structuredClone(settingsDraft);
    setState((currentState) => {
      let nextState = currentState;
      for (const presetId of PRESET_IDS) {
        nextState = updateDurations(nextState, presetId, nextDraft[presetId]);
      }
      return nextState;
    });
    setIsSettingsOpen(false);
  };

  const handleReviewSubmit = (review: WorkSessionReview) => {
    setState((currentState) => submitReview(currentState, review));
  };

  return (
    <main className='app-shell'>
      <div className='noise-layer' />
      <div className='ambient ambient-top' />
      <div className='ambient ambient-bottom' />

      <section className='hero-stage'>
        <div className='hero-topline'>
          <div className='preset-strip' aria-label='preset selector'>
            {PRESET_IDS.map((presetId) => (
              <button
                key={presetId}
                type='button'
                className={presetId === state.selectedPreset ? 'preset-button is-active' : 'preset-button'}
                onClick={() => handlePresetChange(presetId)}
              >
                {PRESETS[presetId].label}
              </button>
            ))}
          </div>
          <p className='round-indicator'>{roundLabel}</p>
        </div>

        <section className='timer-stage'>
          <p className='mode-caption'>{modeLabel}</p>
          <div className='timer-readout' aria-live='polite'>
            {formatTime(state.remainingSeconds)}
          </div>

          <div className='action-row'>
            <button type='button' className='primary-button' onClick={handlePrimaryAction}>
              {state.status === 'running' ? 'pause' : state.status === 'paused' ? 'resume' : 'start'}
            </button>
            <button
              type='button'
              className='secondary-button'
              onClick={() => setState((currentState) => resetCurrentMode(currentState))}
              aria-label='reset timer'
            >
              reset
            </button>
            <button
              type='button'
              className='secondary-button'
              onClick={() => {
                setSettingsPresetId(state.selectedPreset);
                setIsSettingsOpen(true);
              }}
              aria-label='open settings'
            >
              settings
            </button>
            <button
              type='button'
              className='secondary-button'
              onClick={() => setState((currentState) => addMinuteToCurrentStage(currentState))}
              aria-label='add one minute'
            >
              +1m
            </button>
          </div>

          <div className='mode-strip' aria-label='timer mode selector'>
            {TIMER_MODES.map((mode) => (
              <button
                key={mode}
                type='button'
                className={mode === state.activeMode ? 'mode-button is-active' : 'mode-button'}
                onClick={() => setState((currentState) => switchMode(currentState, mode))}
              >
                {getModeLabel(mode)}
              </button>
            ))}
          </div>
        </section>
      </section>

      <footer className='status-bar'>
        <span>{currentPreset.label}</span>
        <span>{currentDurations.focus / 60} min focus</span>
        <span>{statusLabel}</span>
      </footer>

      {isSettingsOpen ? (
        <div className='settings-overlay'>
          <section className='settings-panel' aria-label='settings panel'>
            <button
              type='button'
              className='close-button'
              onClick={() => setIsSettingsOpen(false)}
              aria-label='close settings'
            >
              close
            </button>

            <div className='settings-layout'>
              <div className='settings-intro'>
                <p className='panel-eyebrow'>settings</p>
                <h1>Shape your rhythm.</h1>
                <p className='panel-copy'>
                  Keep the timer stage sparse. Adjust the session rules here, then drop back into
                  focus.
                </p>

                <div className='settings-toggle-row'>
                  {PRESET_IDS.map((presetId) => (
                    <button
                      key={presetId}
                      type='button'
                      className={presetId === settingsPresetId ? 'preset-button is-active' : 'preset-button'}
                      onClick={() => setSettingsPresetId(presetId)}
                    >
                      {PRESETS[presetId].label}
                    </button>
                  ))}
                </div>

                <div className='settings-summary'>
                  <span>{roundLabel}</span>
                  <span>{PRESETS[settingsPresetId].label}</span>
                </div>
              </div>

              <div className='settings-content'>
                <section className='settings-section'>
                  <p className='settings-section-label'>durations</p>
                  <div className='duration-list'>
                    {TIMER_MODES.map((mode) => (
                      <label key={mode} className='duration-item'>
                        <span className='duration-name'>{getModeLabel(mode)}</span>
                        <div className='duration-input-wrap'>
                          <input
                            type='number'
                            min='1'
                            inputMode='numeric'
                            value={toMinutes(settingsDraft[settingsPresetId][mode])}
                            onChange={(event) =>
                              updateDraftValue(settingsPresetId, mode, event.target.value)
                            }
                          />
                          <span>min</span>
                        </div>
                      </label>
                    ))}
                  </div>
                </section>

                <section className='settings-section settings-meta'>
                  <div className='settings-row'>
                    <div>
                      <p className='settings-row-title'>completion sound</p>
                      <p className='settings-row-note'>Short cue when one interval ends.</p>
                    </div>
                    <button
                      type='button'
                      className={state.soundEnabled ? 'toggle-button is-active' : 'toggle-button'}
                      onClick={() => setState((currentState) => toggleSound(currentState))}
                    >
                      {state.soundEnabled ? 'on' : 'off'}
                    </button>
                  </div>

                  <div className='settings-row'>
                    <div>
                      <p className='settings-row-title'>current cycle</p>
                      <p className='settings-row-note'>Clear the round counter without changing preset.</p>
                    </div>
                    <button
                      type='button'
                      className='toggle-button'
                      onClick={() => setState((currentState) => resetCycle(currentState))}
                    >
                      reset round
                    </button>
                  </div>
                </section>

                <div className='settings-actions'>
                  <button type='button' className='secondary-button' onClick={() => setIsSettingsOpen(false)}>
                    cancel
                  </button>
                  <button type='button' className='primary-button' onClick={saveDraft}>
                    save
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {state.pendingReview ? (
        <ReviewModal pendingReview={state.pendingReview} onSubmit={handleReviewSubmit} />
      ) : null}
    </main>
  );
}
