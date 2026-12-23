export type Provider = 'openai' | 'anthropic' | 'gemini';
export type Accent = 'en-US' | 'en-GB';
export type MicMode = 'toggle' | 'ptt';
export type AccentColor = 'violet' | 'blue' | 'teal' | 'green' | 'orange' | 'pink';

export interface Settings {
  provider: Provider;
  openaiKey: string;
  anthropicKey: string;
  geminiKey: string;
  openaiModel: string;
  anthropicModel: string;
  geminiModel: string;
  accent: Accent;
  theme: 'dark' | 'light';
  ttsRate: 0.8 | 1;
  micMode: MicMode;
  autoSaveMistakes: boolean;
  autoPlayRoleplay: boolean;
  level: 1 | 2 | 3 | 4 | 5;
  /** grammar topic id every generated sentence should practise (null = mixed) */
  focus: string | null;
  /** daily XP goal */
  dailyGoal: number;
  /** speech-to-text: browser engine, AI transcription of a recording, or automatic choice */
  sttEngine: 'auto' | 'browser' | 'ai';
  /** short sound effects and vibration in games */
  sound: boolean;
  /** the welcome tour has been completed (or skipped) */
  onboarded: boolean;
  /** accent colour of the app */
  color: AccentColor;
  /** ISO date of the last JSON backup */
  lastBackup: string | null;
}

export interface SrsState {
  dueDate: string; // ISO date-time
  easeFactor: number;
  interval: number; // days
  level: number; // successful repetitions in a row
  lapses: number;
  lastReviewed?: string;
}

export type VocabSource = 'starter' | 'rescue' | 'click';

export interface VocabCard {
  id: string;
  en: string; // target word / phrase
  cz: string; // Czech meaning
  pos: string; // part of speech
  example: string; // example sentence; target wrapped in {curly braces}
  collocation?: string;
  source: VocabSource;
  pack?: string;
  createdAt: string;
  srs: SrsState;
}

export type TrapCategory =
  | 'articles'
  | 'prepositions'
  | 'tense'
  | 'word_order'
  | 'false_friend'
  | 'word_choice'
  | 'missing_subject'
  | 'countable_plural'
  | 'question_form'
  | 'negation'
  | 'other';

export interface CzenglishWarning {
  category: TrapCategory;
  error: string; // what the user said
  correction: string; // correct form
  tip_cz: string; // short Czech note
}

export interface Evaluation {
  user_transcript: string;
  grammatical_fix: string;
  native_version: string;
  czenglish_warnings: CzenglishWarning[];
  explanation_cz: string[];
  is_correct: boolean;
  passed: boolean; // task-specific verdict (e.g. target word used naturally)
  main_pattern: string; // the single key structure/trap, in English, short
}

export interface Mistake {
  id: string;
  createdAt: string;
  mode: string;
  prompt_cz?: string;
  user_text: string;
  fix: string;
  native: string;
  warnings: CzenglishWarning[];
  pattern: string;
  dueDate: string;
  interval: number;
  successCount: number; // mastered after 2 successful attempts
  mastered: boolean;
}

export interface DayStats {
  words: number;
  answers: number;
  /** experience points earned that day (older days without it: answers × 10) */
  xp?: number;
  /** answers per exercise route */
  modes?: Record<string, number>;
  /** finished game rounds that day / rounds without a mistake */
  games?: number;
  perfect?: number;
  /** learning-path steps finished that day */
  steps?: number;
}

export interface PhraseStat {
  ok: number;
  fail: number;
  at: string;
}

export interface AppState {
  version: 1;
  settings: Settings;
  vocab: VocabCard[];
  mistakes: Mistake[];
  days: Record<string, DayStats>; // key YYYY-MM-DD (local)
  addedPacks: string[];
  /** recent pass/fail results per level, used to suggest moving up or down */
  levelLog: { level: number; ok: boolean; at: string; focus?: string | null }[];
  /** results of the offline phrase sprint, by phrase id */
  phraseStats: Record<string, PhraseStat>;
  /** per mini-game: rounds played, best score, total correct answers */
  games: Record<string, GameStat>;
  /** achievement ids the learner has already been shown */
  badgesSeen: string[];
  /** sentences the learner got wrong in any exercise, brought back with spaced repetition */
  review: ReviewItem[];
  /** core vocabulary: self-rating + spaced learning per word id */
  core: Record<string, CoreProgress>;
  /** learning path: stars (1-3) per finished node id */
  path: Record<string, number>;
  /** today's "word of the day" attempt */
  wordle: { day: string; guesses: string[] } | null;
  /** day key of the last opened daily-quest chest / Monday key of the last weekly reward */
  questClaim: string | null;
  weekClaim: string | null;
}

export interface GameStat {
  plays: number;
  best: number;
  correct: number;
  /** best (lowest) time in seconds, for timed games */
  bestTime?: number;
  perfect?: number;
}

/**
 * A sentence the learner got wrong somewhere, to be recalled again later (spaced retrieval).
 * translate: Czech → English · fix: correct a wrong sentence · gap: fill the missing word(s).
 */
export interface ReviewItem {
  id: string;
  kind: 'translate' | 'fix' | 'gap';
  /** what the learner sees: Czech sentence, wrong sentence or sentence with ___ */
  prompt: string;
  /** small hint under the prompt (Czech meaning, tense name…) */
  hint?: string;
  /** accepted answers; the first one is shown as the model answer */
  en: string[];
  /** a short explanation shown after answering */
  why?: string;
  /** where it came from (exercise name, Czech) */
  src: string;
  box: number; // 0..REVIEW_BOXES, higher = known longer
  due: string;
  lapses: number;
  added: string;
  mastered?: boolean;
}

/** know = umím, some = trochu, no = neumím; box/due drive the spaced learning of the words you don't know yet */
export interface CoreProgress {
  r: 'know' | 'some' | 'no';
  box: number;
  due: number;
  /** learned through practice (reached the top box) */
  done?: boolean;
}
