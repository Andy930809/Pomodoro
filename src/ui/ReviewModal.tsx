import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { PRESETS } from '../lib/timerPresets';
import { formatTime, getModeLabel } from '../lib/timerEngine';
import type { EfficiencyScore, PendingReview, WorkSessionReview } from '../lib/timerTypes';

type ReviewDraft = {
  summary: string;
  distractionNotes: string;
  efficiencyScore: EfficiencyScore | null;
};

const EMPTY_DRAFT: ReviewDraft = {
  summary: '',
  distractionNotes: '',
  efficiencyScore: null,
};

const SCORES: EfficiencyScore[] = [1, 2, 3, 4, 5];

type ReviewModalProps = {
  pendingReview: PendingReview;
  onSubmit: (review: WorkSessionReview) => void;
};

export function ReviewModal({ pendingReview, onSubmit }: ReviewModalProps) {
  const [draft, setDraft] = useState<ReviewDraft>(EMPTY_DRAFT);

  useEffect(() => {
    setDraft(EMPTY_DRAFT);
  }, [pendingReview.sessionId]);

  const isValid =
    draft.summary.trim().length > 0 &&
    draft.distractionNotes.trim().length > 0 &&
    draft.efficiencyScore !== null;

  const presetLabel = PRESETS[pendingReview.presetId].label;
  const nextModeLabel = getModeLabel(pendingReview.nextMode);

  const submittedReview = useMemo<WorkSessionReview | null>(() => {
    if (!isValid || draft.efficiencyScore === null) {
      return null;
    }

    return {
      summary: draft.summary.trim(),
      distractionNotes: draft.distractionNotes.trim(),
      efficiencyScore: draft.efficiencyScore,
    };
  }, [draft, isValid]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!submittedReview) {
      return;
    }

    onSubmit(submittedReview);
  };

  return (
    <div className='review-overlay'>
      <section className='review-panel' aria-label='session review'>
        <form className='review-layout' onSubmit={handleSubmit}>
          <div className='review-intro'>
            <p className='panel-eyebrow'>session review</p>
            <h2>Close the loop before the break starts.</h2>
            <p className='panel-copy'>
              The next {nextModeLabel} begins only after you submit this review.
            </p>

            <div className='review-summary'>
              <span>{presetLabel}</span>
              <span>Round {pendingReview.round}</span>
              <span>{formatTime(pendingReview.durationSeconds)} focus</span>
              <span>Next {nextModeLabel}</span>
            </div>
          </div>

          <div className='review-content'>
            <label className='review-field'>
              <span className='review-field-label'>Task summary</span>
              <textarea
                value={draft.summary}
                onChange={(event) => setDraft((currentDraft) => ({ ...currentDraft, summary: event.target.value }))}
                placeholder='Summarize what was completed in this focus session.'
                rows={5}
              />
            </label>

            <label className='review-field'>
              <span className='review-field-label'>Distractions and causes</span>
              <textarea
                value={draft.distractionNotes}
                onChange={(event) =>
                  setDraft((currentDraft) => ({
                    ...currentDraft,
                    distractionNotes: event.target.value,
                  }))
                }
                placeholder='Record where attention drifted and why it happened.'
                rows={5}
              />
            </label>

            <div className='review-field'>
              <span className='review-field-label'>Efficiency score</span>
              <div className='review-score-row' role='radiogroup' aria-label='efficiency score'>
                {SCORES.map((score) => (
                  <button
                    key={score}
                    type='button'
                    className={draft.efficiencyScore === score ? 'score-button is-active' : 'score-button'}
                    onClick={() =>
                      setDraft((currentDraft) => ({
                        ...currentDraft,
                        efficiencyScore: score,
                      }))
                    }
                    aria-pressed={draft.efficiencyScore === score}
                  >
                    {score}
                  </button>
                ))}
              </div>
            </div>

            <div className='review-actions'>
              <button type='submit' className='primary-button' disabled={!submittedReview}>
                save review and start break
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
