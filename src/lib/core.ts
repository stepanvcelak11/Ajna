// Core vocabulary progress: you sort each word (umím / trochu / neumím), then the ones you don't know
// are learned with spaced retrieval: 0 → 1 → 3 → 7 → 16 days, then they count as learned.
import { CORE_WORDS, type CoreWord } from '../data/coreWords';
import { getState, setState } from './store';
import type { CoreProgress } from './types';

const DAY = 86400000;
export const CORE_STEPS = [0, 1, 3, 7, 16];
export const CORE_DONE = CORE_STEPS.length;

export function rateCore(id: string, r: CoreProgress['r']) {
  setState((s) => {
    const core = { ...s.core };
    if (r === 'know') core[id] = { r, box: CORE_DONE, due: 0 };
    else core[id] = { r, box: r === 'some' ? 1 : 0, due: Date.now() };
    return { ...s, core };
  });
}

export function unrateCore(id: string) {
  setState((s) => {
    const core = { ...s.core };
    delete core[id];
    return { ...s, core };
  });
}

/** after a practice answer: right → next box; wrong → back to the start */
export function gradeCore(id: string, ok: boolean) {
  setState((s) => {
    const p = s.core[id];
    if (!p) return s;
    let n: CoreProgress;
    if (ok) {
      const box = p.box + 1;
      n = box >= CORE_DONE ? { r: 'know', box: CORE_DONE, due: 0, done: true } : { ...p, box, due: Date.now() + CORE_STEPS[box] * DAY - 3600000 };
    } else n = { ...p, r: p.r === 'know' ? 'some' : p.r, box: 0, due: Date.now(), done: false };
    return { ...s, core: { ...s.core, [id]: n } };
  });
}

export const isLearning = (p?: CoreProgress) => !!p && p.r !== 'know';
export const isCoreDue = (p?: CoreProgress, now = Date.now()) => isLearning(p) && p!.due <= now;

export function coreStats(core = getState().core) {
  let know = 0;
  let some = 0;
  let no = 0;
  let learned = 0;
  let due = 0;
  const now = Date.now();
  for (const w of CORE_WORDS) {
    const p = core[w.id];
    if (!p) continue;
    if (p.r === 'know') know++;
    else if (p.r === 'some') some++;
    else no++;
    if (p.done) learned++;
    if (isCoreDue(p, now)) due++;
  }
  return { know, some, no, learned, due, rated: know + some + no, total: CORE_WORDS.length };
}

/** words for one learning round: due ones first (lowest box first), at most `max`, new (box 0) ones capped */
export function learnRound(max = 10, maxNew = 6): CoreWord[] {
  const core = getState().core;
  const now = Date.now();
  const due = CORE_WORDS.filter((w) => isCoreDue(core[w.id], now));
  const old = due.filter((w) => core[w.id].box > 0 || core[w.id].r === 'some').sort((a, b) => core[a.id].box - core[b.id].box);
  const fresh = due.filter((w) => core[w.id].box === 0 && core[w.id].r === 'no');
  // always room for a few new words, so the pile of unknown words keeps shrinking
  const oldTake = Math.min(old.length, max - Math.min(fresh.length, 3));
  const newTake = Math.min(fresh.length, maxNew, max - oldTake);
  return [...old.slice(0, oldTake), ...fresh.slice(0, newTake)];
}

/** words not sorted yet, in frequency order, from a section */
export function unrated(section: 'base' | 'more' | 'all', n: number): CoreWord[] {
  const core = getState().core;
  const list = section === 'base' ? CORE_WORDS.slice(0, 1000) : section === 'more' ? CORE_WORDS.slice(1000) : CORE_WORDS;
  return list.filter((w) => !core[w.id]).slice(0, n);
}
