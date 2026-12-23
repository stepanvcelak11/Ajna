// The daily plan: a few concrete tasks with progress, shared by the dashboard and game end screens.
import type { IconName, Tone } from '../components/icons';
import { hasKey } from './llm';
import type { Route } from './router';
import { reviewDue } from './review';
import { CORE_WORDS } from '../data/coreWords';
import type { AppState } from './types';

/** words of the core list waiting to be learned now / not sorted yet */
export function coreCounts(core: AppState['core']) {
  const now = Date.now();
  let due = 0;
  let rated = 0;
  for (const id in core) {
    rated++;
    const p = core[id];
    if (p.r !== 'know' && p.due <= now) due++;
  }
  return { due, unrated: Math.max(0, CORE_WORDS.length - rated) };
}
import { isDue } from './srs';
import { getState, todayKey } from './store';
import type { DayStats } from './types';
import { wordOfDay } from '../data/wordle';

const DAILY_GAMES: { route: Route; title: string; target: number; icon: IconName; tone: Tone }[] = [
  { route: 'quiz', title: 'Zahraj si Kvíz', target: 12, icon: 'medal', tone: 'violet' },
  { route: 'builder', title: 'Slož 8 vět', target: 8, icon: 'layers', tone: 'sky' },
  { route: 'listen', title: 'Poslech: 8 vět', target: 8, icon: 'chat', tone: 'emerald' },
  { route: 'match', title: 'Párování (3 tabule)', target: 15, icon: 'sparkle', tone: 'pink' },
  { route: 'grammar', title: 'Gramatika: 10 otázek', target: 10, icon: 'book', tone: 'amber' },
  { route: 'traps', title: 'Chytáky: 10 vět', target: 10, icon: 'target', tone: 'rose' },
  { route: 'verbs', title: 'Nepravidelná slovesa: 10', target: 10, icon: 'ladder', tone: 'teal' },
  { route: 'preps', title: 'Předložky: 10 vět', target: 10, icon: 'flag', tone: 'indigo' },
  { route: 'situations', title: 'Co řekneš? (8 situací)', target: 8, icon: 'dialog', tone: 'pink' },
  { route: 'numbers', title: 'Čísla poslechem: 10', target: 10, icon: 'coins', tone: 'sky' },
  { route: 'blitz', title: 'Blesk: 1 kolo', target: 1, icon: 'bolt', tone: 'amber' },
  { route: 'pronounce', title: 'Výslovnost: 10 slov', target: 10, icon: 'mic', tone: 'rose' },
  { route: 'wordsearch', title: 'Osmisměrka', target: 1, icon: 'target', tone: 'emerald' },
  { route: 'crossword', title: 'Křížovka', target: 1, icon: 'layers', tone: 'rose' },
  { route: 'dialogs', title: 'Dialog: 5 replik', target: 5, icon: 'dialog', tone: 'rose' },
  { route: 'tense-drill', title: 'Slovesné časy: 10 úkolů', target: 10, icon: 'ladder', tone: 'violet' },
  { route: 'gaps', title: 'Doplňovačka: 10 vět', target: 10, icon: 'book', tone: 'sky' },
  { route: 'hangman', title: 'Šibenice: 6 slov', target: 6, icon: 'target', tone: 'emerald' },
];

/**
 * The four strands of a balanced course (Paul Nation): each day touches all of them, plus spaced review first.
 * review = bring back what is fading · learn = new language, deliberately · input = listening/reading for meaning
 * output = speaking and fluency · bonus = a game for fun
 */
export type Strand = 'review' | 'learn' | 'input' | 'output' | 'bonus';
export const STRANDS: Record<Strand, { cz: string; why: string }> = {
  review: { cz: 'Opakování', why: 'Vybavit si z hlavy těsně před zapomenutím' },
  learn: { cz: 'Nové učivo', why: 'Cíleně: gramatika a slovní zásoba' },
  input: { cz: 'Poslech a čtení', why: 'Hodně srozumitelné angličtiny' },
  output: { cz: 'Mluvení', why: 'Říct to sám, nahlas, a plynule' },
  bonus: { cz: 'Bonus', why: 'Pro radost' },
};

export interface Task {
  route: Route;
  title: string;
  done: number;
  target: number;
  icon: IconName;
  tone: Tone;
  strand: Strand;
  ai?: boolean;
}

type Pick = Omit<Task, 'done' | 'strand'> & { count: (m: Record<string, number>, day?: DayStats) => number };
const cnt = (...routes: string[]) => (m: Record<string, number>) => routes.reduce((n, r) => n + (m[r] ?? 0), 0);

const LEARN: Pick[] = [
  { route: 'path', title: 'Cesta: 1 lekce', target: 1, icon: 'flag', tone: 'violet', count: (_m, d) => d?.steps ?? 0 },
  { route: 'tense-steps', title: 'Schody časů: 1 schod (6 vět)', target: 6, icon: 'ladder', tone: 'emerald', count: cnt('tense-steps') },
  { route: 'path', title: 'Cesta: 1 lekce', target: 1, icon: 'flag', tone: 'violet', count: (_m, d) => d?.steps ?? 0 },
  { route: 'tense-drill', title: 'Mix časů: 10 úkolů', target: 10, icon: 'ladder', tone: 'violet', count: cnt('tense-drill') },
];
const INPUT: Pick[] = [
  { route: 'stories', title: 'Přečti a poslechni si příběh', target: 5, icon: 'book', tone: 'amber', count: cnt('stories') },
  { route: 'listen', title: 'Poslech: 8 vět', target: 8, icon: 'chat', tone: 'emerald', count: cnt('listen', 'dictation') },
];
const OUTPUT: Pick[] = [
  { route: 'fluency', title: 'Mluv na čas: 4/3/2 nebo 3 otázky', target: 3, icon: 'mic', tone: 'emerald', count: cnt('fluency') },
  { route: 'dialogs', title: 'Dialog: 5 replik nahlas', target: 5, icon: 'dialog', tone: 'rose', count: cnt('dialogs') },
  { route: 'pronounce', title: 'Výslovnost: 10 slov', target: 10, icon: 'mic', tone: 'rose', count: cnt('pronounce') },
];
// with an AI key: speaking with real corrective feedback
const OUTPUT_AI: Pick[] = [
  { route: 'drill', title: 'Přelož nahlas 5 vět (AI opraví)', target: 5, icon: 'swap', tone: 'sky', count: cnt('drill'), ai: true },
  { route: 'monologue', title: 'Řekni 1 monolog (AI opraví)', target: 1, icon: 'mic', tone: 'emerald', count: cnt('monologue'), ai: true },
  { route: 'roleplay', title: 'Scénka s AI: 4 repliky', target: 4, icon: 'dialog', tone: 'amber', count: cnt('roleplay'), ai: true },
];

const dayNo = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);

export function dailyPlan(day: DayStats | undefined, vocabCount: number, vocabDue: number, mistakesDue: number, reviewDue = 0, core = { due: 0, unrated: 0 }): Task[] {
  const m = day?.modes ?? {};
  const n = dayNo();
  const tasks: Task[] = [];
  const add = (p: Pick, strand: Strand) => {
    const done = Math.min(p.count(m, day), p.target);
    tasks.push({ route: p.route, title: p.title, done, target: p.target, icon: p.icon, tone: p.tone, ai: p.ai, strand });
  };

  // 1. review first: spaced retrieval of mistakes and words
  const reviewed = m.review ?? 0;
  if (reviewDue > 0 || reviewed > 0) {
    const target = Math.max(1, Math.min(10, reviewed + reviewDue));
    tasks.push({ route: 'review', title: 'Chytré opakování chyb', done: Math.min(reviewed, target), target, icon: 'cards', tone: 'violet', strand: 'review' });
  }
  const cards = (m['vocab-review'] ?? 0) + (m.cards ?? 0);
  if (vocabCount > 0 && (vocabDue > 0 || cards > 0)) {
    // step 1 + step 2 per card both count as answers, so 10 answers ≈ 5 cards
    tasks.push({ route: 'vocab-review', title: 'Zopakuj slovíčka', done: Math.min(cards, 10), target: vocabDue === 0 ? Math.max(1, Math.min(cards, 10)) : 10, icon: 'cards', tone: 'pink', strand: 'review' });
  }
  const coreDone = m['core-words'] ?? 0;
  if (core.due > 0) {
    tasks.push({ route: 'core-words', title: 'Douč základní slovíčka', done: Math.min(coreDone, 10), target: 10, icon: 'book', tone: 'emerald', strand: 'review' });
  } else if (core.unrated > 0) {
    tasks.push({ route: 'core-words', title: 'Otestuj se ze základních slov', done: Math.min(coreDone, 20), target: 20, icon: 'book', tone: 'emerald', strand: 'learn' });
  }
  const fixed = m['mistake-practice'] ?? 0;
  if (mistakesDue > 0 || fixed > 0) {
    tasks.push({ route: 'mistake-practice', title: 'Oprav své chyby z mluvení', done: Math.min(fixed, 3), target: mistakesDue === 0 ? Math.max(1, Math.min(fixed, 3)) : 3, icon: 'target', tone: 'rose', ai: true, strand: 'review' });
  }

  // 2.–4. one task for each of the other strands, rotating day by day
  add(LEARN[n % LEARN.length], 'learn');
  add(INPUT[n % INPUT.length], 'input');
  const out = hasKey() ? [...OUTPUT, ...OUTPUT_AI] : OUTPUT;
  add(out[n % out.length], 'output');

  // 5. a small game for fun
  tasks.push({ route: 'wordle', title: 'Slovo dne', done: Math.min(m.wordle ?? 0, 1), target: 1, icon: 'sparkle', tone: 'emerald', strand: 'bonus' });
  const g = DAILY_GAMES[n % DAILY_GAMES.length];
  if (g.route !== 'wordle' && !tasks.some((t) => t.route === g.route))
    tasks.push({ route: g.route, title: g.title, done: Math.min(m[g.route] ?? 0, g.target), target: g.target, icon: g.icon, tone: g.tone, strand: 'bonus' });
  return tasks;
}

/** Next unfinished task of today's plan (AI tasks are skipped while offline / without a key). */
export function nextTask(except?: Route): Task | undefined {
  const s = getState();
  const plan = dailyPlan(
    s.days[todayKey()],
    s.vocab.length,
    s.vocab.filter((v) => isDue(v.srs.dueDate)).length,
    s.mistakes.filter((m) => !m.mastered && isDue(m.dueDate)).length,
    reviewDue(s.review).length,
    coreCounts(s.core),
  );
  const usable = (t: Task) => t.done < t.target && t.route !== except && !(t.ai && (!navigator.onLine || !hasKey()));
  return plan.find(usable);
}

export function wordleDoneToday() {
  const w = getState().wordle;
  return !!w && w.day === todayKey() && (w.guesses.includes(wordOfDay(w.day)[0]) || w.guesses.length >= 6);
}
