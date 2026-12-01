// Spaced retrieval of your own mistakes: every sentence you get wrong in an exercise comes back
// later as a recall task (write or say it from memory), at growing intervals: 1 → 2 → 4 → 8 → 16 → 35 days.
// Research on L2 learning finds spaced retrieval practice the most reliable way to make things stick,
// and mixing items from different exercises (interleaving) helps you learn to choose the right form.
import { getState, setState } from './store';
import type { ReviewItem } from './types';

const DAY = 86400000;
/** days until the next review after a correct answer in box n (index = new box) */
export const INTERVALS = [0, 1, 2, 4, 8, 16, 35];
export const MASTER_BOX = INTERVALS.length; // reaching this box = learned for good
const MAX_ITEMS = 600;

const keyOf = (prompt: string) =>
  prompt
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_]+/gu, ' ')
    .trim();

/** Remember a wrong answer. Called by the exercises; the same sentence again resets its progress. */
export function addReview(it: { kind?: ReviewItem['kind']; prompt: string; en: string[]; hint?: string; why?: string; src: string }) {
  if (!it.prompt.trim() || !it.en.length) return;
  const id = keyOf(`${it.kind ?? 'translate'} ${it.prompt}`);
  const now = new Date().toISOString();
  setState((s) => {
    const old = s.review.find((r) => r.id === id);
    let review: ReviewItem[];
    if (old) {
      review = s.review.map((r) => (r.id === id ? { ...r, ...it, kind: it.kind ?? r.kind, box: 0, due: now, lapses: r.lapses + 1, mastered: false } : r));
    } else {
      review = [{ id, kind: it.kind ?? 'translate', prompt: it.prompt, hint: it.hint, en: it.en, why: it.why, src: it.src, box: 0, due: now, lapses: 0, added: now }, ...s.review];
      if (review.length > MAX_ITEMS) {
        // forget mastered ones first, then the oldest
        const keep = review.filter((r) => !r.mastered);
        review = (keep.length > MAX_ITEMS ? keep : [...keep, ...review.filter((r) => r.mastered)]).slice(0, MAX_ITEMS);
      }
    }
    return { ...s, review };
  });
}

/** Result of a review. firstTry = answered right without seeing the answer first in this session. */
export function gradeReview(id: string, firstTry: boolean) {
  setState((s) => ({
    ...s,
    review: s.review.map((r) => {
      if (r.id !== id) return r;
      if (!firstTry) return { ...r, box: 0, lapses: r.lapses + 1, due: new Date(Date.now() + DAY).toISOString() };
      const box = r.box + 1;
      if (box >= MASTER_BOX) return { ...r, box, mastered: true, due: new Date(Date.now() + 120 * DAY).toISOString() };
      return { ...r, box, due: new Date(Date.now() + INTERVALS[box] * DAY).toISOString() };
    }),
  }));
}

export function removeReview(id: string) {
  setState((s) => ({ ...s, review: s.review.filter((r) => r.id !== id) }));
}

export const isReviewDue = (r: ReviewItem, now = Date.now()) => !r.mastered && new Date(r.due).getTime() <= now;
export const reviewDue = (items = getState().review) => items.filter((r) => isReviewDue(r));
