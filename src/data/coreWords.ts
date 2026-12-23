// Core vocabulary: about 2000 of the most frequent English words with Czech meanings.
// Compiled for this app after general-frequency lists (NGSL, Oxford 3000). Roughly:
// the first 1000 words cover ~75 % of everyday text, 2000 words ~80 %.
import w1 from './core/w1';
import w2 from './core/w2';
import w3 from './core/w3';
import w4 from './core/w4';
import w5 from './core/w5';

export type Pos = 'n' | 'v' | 'adj' | 'adv' | 'prep' | 'pron' | 'det' | 'conj' | 'num' | 'mod';
export interface CoreWord {
  id: string;
  en: string;
  cz: string;
  pos: Pos;
  /** 1–5: frequency band (1 = most frequent) */
  band: number;
}
export const POS_CZ: Record<Pos, string> = {
  n: 'podst. jm.',
  v: 'sloveso',
  adj: 'příd. jm.',
  adv: 'příslovce',
  prep: 'předložka',
  pron: 'zájmeno',
  det: 'určovatel',
  conj: 'spojka',
  num: 'číslovka',
  mod: 'modální',
};

function parse(): CoreWord[] {
  const seen = new Set<string>();
  const out: CoreWord[] = [];
  [w1, w2, w3, w4, w5].forEach((src, i) => {
    for (const line of src.split('\n')) {
      const parts = line.split(';').map((x) => x.trim());
      if (parts.length < 3) continue;
      const en = parts[0];
      const pos = parts[parts.length - 1];
      const cz = parts.slice(1, -1).join('; ');
      if (!en || !cz || !pos) continue;
      const id = en.toLowerCase();
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, en, cz, pos: pos as Pos, band: i + 1 });
    }
  });
  return out;
}

export const CORE_WORDS: CoreWord[] = parse();
export const CORE_BASE = 1000;
