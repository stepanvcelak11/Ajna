// Czech ⇄ English translation with three engines:
//  1. AI (the user's own API key) – best quality, online
//  2. offline model (Helsinki-NLP opus-mt via Transformers.js) – downloaded once (~ 100 MB per direction),
//     then runs entirely in the phone, also without internet
//  3. MyMemory – free online service, used online when there is no key and no offline model
// Plus an instant offline word lookup from the app's own vocabulary as the last resort.
import { enableThreads } from './threads';
import { callJson, hasKey } from './llm';

export type Dir = 'cs-en' | 'en-cs';
export type Engine = 'ai' | 'offline' | 'web' | 'dict';
export const ENGINE_NAME: Record<Engine, string> = { ai: 'AI', offline: 'offline model', web: 'MyMemory', dict: 'slovník aplikace' };

const MODEL: Record<Dir, string> = { 'cs-en': 'Xenova/opus-mt-cs-en', 'en-cs': 'Xenova/opus-mt-en-cs' };
const READY = 'ajna-mt-ready';

export function offlineReady(dir: Dir): boolean {
  try {
    return !!JSON.parse(localStorage.getItem(READY) ?? '{}')[dir];
  } catch {
    return false;
  }
}
function markReady(dir: Dir, ok: boolean) {
  try {
    const m = JSON.parse(localStorage.getItem(READY) ?? '{}');
    m[dir] = ok;
    localStorage.setItem(READY, JSON.stringify(m));
  } catch {
    /* optional */
  }
}

type Translator = (text: string, opts?: Record<string, unknown>) => Promise<{ translation_text: string }[] | { translation_text: string }>;
const loaded: Partial<Record<Dir, Promise<Translator>>> = {};

export type Progress = { loaded: number; total: number };

/** Load (and the first time download) the offline model for one direction. */
export function loadOffline(dir: Dir, onProgress?: (p: Progress) => void): Promise<Translator> {
  if (!loaded[dir]) {
    loaded[dir] = (async () => {
      const tf = await import('@huggingface/transformers');
      tf.env.allowLocalModels = false;
      tf.env.useBrowserCache = true;
      enableThreads(tf.env);
      const files = new Map<string, { loaded: number; total: number }>();
      const t = (await tf.pipeline('translation', MODEL[dir], {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (e: { status: string; file?: string; loaded?: number; total?: number }) => {
          if (e.status === 'progress' && e.file) {
            files.set(e.file, { loaded: e.loaded ?? 0, total: e.total ?? 0 });
            let l = 0;
            let tot = 0;
            files.forEach((f) => {
              l += f.loaded;
              tot += f.total;
            });
            onProgress?.({ loaded: l, total: tot });
          }
        },
      })) as unknown as Translator;
      markReady(dir, true);
      return t;
    })().catch((e) => {
      delete loaded[dir];
      markReady(dir, false);
      throw e;
    });
  }
  return loaded[dir]!;
}

/** Delete the downloaded models to free space. */
export async function removeOffline() {
  try {
    await caches.delete('transformers-cache');
  } catch {
    /* ignore */
  }
  delete loaded['cs-en'];
  delete loaded['en-cs'];
  try {
    localStorage.removeItem(READY);
  } catch {
    /* ignore */
  }
}

async function viaOffline(text: string, dir: Dir) {
  const t = await loadOffline(dir);
  // the model works sentence by sentence; long input is split so nothing gets dropped
  const parts = text.match(/[^.!?\n]+[.!?]*\s*|\n/g) ?? [text];
  const out: string[] = [];
  for (const p of parts) {
    if (!p.trim()) {
      out.push(p);
      continue;
    }
    const r = await t(p.trim(), { max_new_tokens: 256 });
    out.push((Array.isArray(r) ? r[0] : r).translation_text + (/\n$/.test(p) ? '\n' : ' '));
  }
  return out.join('').trim();
}

async function viaAi(text: string, dir: Dir) {
  const [from, to] = dir === 'cs-en' ? ['Czech', 'English'] : ['English', 'Czech'];
  const r = await callJson<{ translation: string }>({
    system: `You are a translator. Translate the user's text from ${from} to natural, everyday ${to}. Keep the meaning, tone and register (casual stays casual). ${to === 'Czech' ? 'Use correct Czech diacritics.' : 'Use natural spoken English a native speaker would say.'} Return only the translation in the JSON field.`,
    user: text,
    schema: { type: 'object', properties: { translation: { type: 'string' } }, required: ['translation'] },
    maxTokens: 1500,
  });
  return (r.translation ?? '').trim();
}

async function viaWeb(text: string, dir: Dir) {
  const pair = dir === 'cs-en' ? 'cs|en' : 'en|cs';
  const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 480))}&langpair=${pair}`);
  if (!res.ok) throw new Error(`MyMemory ${res.status}`);
  const d = await res.json();
  const t: string = d?.responseData?.translatedText ?? '';
  if (!t || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(t)) throw new Error('MyMemory limit');
  return t;
}

/** Translate with the best engine available now. `prefer` = 'offline' forces the downloaded model when there is one. */
export async function translate(text: string, dir: Dir, prefer: 'best' | 'offline' = 'best'): Promise<{ text: string; engine: Engine }> {
  const t = text.trim();
  if (!t) return { text: '', engine: 'dict' };
  const online = navigator.onLine;
  const tries: Engine[] = [];
  if (prefer === 'offline' && offlineReady(dir)) tries.push('offline');
  if (online && hasKey()) tries.push('ai');
  if (offlineReady(dir)) tries.push('offline');
  if (online) tries.push('web');
  let lastErr: unknown = null;
  for (const e of [...new Set(tries)]) {
    try {
      const out = e === 'ai' ? await viaAi(t, dir) : e === 'offline' ? await viaOffline(t, dir) : await viaWeb(t, dir);
      if (out) return { text: out, engine: e };
    } catch (err) {
      lastErr = err;
    }
  }
  const d = await viaDict(t, dir);
  if (d) return { text: d, engine: 'dict' };
  throw lastErr ?? new Error(online ? 'Překlad se nepovedl.' : 'Offline překlad potřebuje stažený model.');
}

// ---------------- last resort: word lookup in the app's own word lists ----------------
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z' -]/g, '')
    .trim();

async function viaDict(text: string, dir: Dir): Promise<string | null> {
  const [{ CORE_WORDS }, { PHRASES }] = await Promise.all([import('../data/coreWords'), import('../data/phrases')]);
  const pairs: [string, string][] = [...PHRASES.map((p) => [p.en, p.cz] as [string, string]), ...CORE_WORDS.map((w) => [w.en, w.cz] as [string, string])];
  const q = fold(text.replace(/[.!?]+$/, ''));
  const hit = pairs.find(([en, cz]) => (dir === 'en-cs' ? fold(en) === q : fold(cz).split(/\s*[,;/]\s*/).includes(q) || fold(cz) === q));
  if (hit) return dir === 'en-cs' ? hit[1] : hit[0];
  if (q.split(' ').length > 4) return null;
  // word by word for very short input
  const words = q.split(' ');
  const out = words.map((w) => {
    const h = pairs.find(([en, cz]) => (dir === 'en-cs' ? fold(en) === w : fold(cz).split(/\s*[,;/]\s*/).includes(w)));
    return h ? (dir === 'en-cs' ? h[1].split(/[,;]/)[0] : h[0]) : null;
  });
  return out.every(Boolean) ? out.join(' ') : null;
}
