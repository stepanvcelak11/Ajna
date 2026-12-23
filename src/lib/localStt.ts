import { enableThreads } from './threads';
// Offline speech recognition: OpenAI Whisper running in the phone (Transformers.js).
// Needed above all on iPhone, where Safari's own recognition cannot do Czech at all.
// The model is downloaded once and cached; afterwards it works without internet.

export type SttModel = 'small' | 'base';
export const STT_MODELS: Record<SttModel, { id: string; name: string; size: string; note: string }> = {
  small: { id: 'onnx-community/whisper-small', name: 'Přesnější', size: '250 MB', note: 'Dobře rozumí češtině i angličtině.' },
  base: { id: 'onnx-community/whisper-base', name: 'Menší', size: '80 MB', note: 'Rychlejší, ale česky dělá víc chyb.' },
};
const READY = 'ajna-stt-ready';

function readyMap(): Partial<Record<SttModel, boolean>> {
  try {
    return JSON.parse(localStorage.getItem(READY) ?? '{}');
  } catch {
    return {};
  }
}
function mark(m: SttModel, ok: boolean) {
  try {
    localStorage.setItem(READY, JSON.stringify({ ...readyMap(), [m]: ok }));
  } catch {
    /* optional */
  }
}
export const sttReady = (m: SttModel) => !!readyMap()[m];
/** the best downloaded model, if any */
export const sttModel = (): SttModel | null => (sttReady('small') ? 'small' : sttReady('base') ? 'base' : null);

type Asr = (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>;
const loaded: Partial<Record<SttModel, Promise<Asr>>> = {};

export function loadStt(m: SttModel, onProgress?: (p: { loaded: number; total: number }) => void): Promise<Asr> {
  if (!loaded[m]) {
    loaded[m] = (async () => {
      const tf = await import('@huggingface/transformers');
      tf.env.allowLocalModels = false;
      tf.env.useBrowserCache = true;
      enableThreads(tf.env);
      const files = new Map<string, { loaded: number; total: number }>();
      const asr = (await tf.pipeline('automatic-speech-recognition', STT_MODELS[m].id, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (e: { status: string; file?: string; loaded?: number; total?: number }) => {
          if (e.status !== 'progress' || !e.file) return;
          files.set(e.file, { loaded: e.loaded ?? 0, total: e.total ?? 0 });
          let l = 0;
          let t = 0;
          files.forEach((f) => {
            l += f.loaded;
            t += f.total;
          });
          onProgress?.({ loaded: l, total: t });
        },
      })) as unknown as Asr;
      mark(m, true);
      return asr;
    })().catch((e) => {
      delete loaded[m];
      mark(m, false);
      throw e;
    });
  }
  return loaded[m]!;
}

export async function removeStt() {
  for (const m of Object.keys(STT_MODELS) as SttModel[]) {
    delete loaded[m];
    mark(m, false);
  }
  try {
    const c = await caches.open('transformers-cache');
    for (const r of await c.keys()) if (/whisper/.test(r.url)) await c.delete(r);
  } catch {
    /* ignore */
  }
}

/** 16 kHz mono 16-bit WAV (from recorder.ts) → samples */
async function wavSamples(wav: Blob): Promise<Float32Array> {
  const dv = new DataView(await wav.arrayBuffer());
  const n = (dv.byteLength - 44) >> 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = dv.getInt16(44 + i * 2, true) / 32768;
  return out;
}

/** cut the silence at both ends and even out the volume: Whisper is more accurate on clear, loud speech */
function clean(a: Float32Array): Float32Array {
  const win = 320; // 20 ms
  let peak = 0;
  for (let i = 0; i < a.length; i++) peak = Math.max(peak, Math.abs(a[i]));
  if (peak < 0.003) return a;
  const thr = Math.max(0.01, peak * 0.08);
  const loud = (i: number) => {
    let m = 0;
    for (let k = i; k < Math.min(a.length, i + win); k++) m = Math.max(m, Math.abs(a[k]));
    return m > thr;
  };
  let start = 0;
  while (start < a.length && !loud(start)) start += win;
  let end = a.length;
  while (end > start && !loud(end - win)) end -= win;
  const pad = 16000 * 0.25;
  const out = a.slice(Math.max(0, start - pad), Math.min(a.length, end + pad));
  const gain = Math.min(8, 0.9 / peak);
  if (gain > 1.05) for (let i = 0; i < out.length; i++) out[i] *= gain;
  return out;
}

/** Transcribe a recording offline. lang: BCP-47 code like 'cs-CZ' or 'en-US'. */
export async function transcribeLocal(wav: Blob, lang: string): Promise<string> {
  const m = sttModel();
  if (!m) throw new Error('Offline rozpoznávání řeči není stažené.');
  const asr = await loadStt(m);
  const audio = clean(await wavSamples(wav));
  const r = await asr(audio, {
    language: lang.toLowerCase().startsWith('cs') ? 'czech' : 'english',
    task: 'transcribe',
    chunk_length_s: 30,
    stride_length_s: 5,
  });
  const text = (Array.isArray(r) ? r.map((x) => x.text).join(' ') : r.text).trim();
  // Whisper "hears" these in silence
  if (/titulky vytvořil|amara\.org/i.test(text)) return '';
  return /^(\[.*\]|\(.*\)|thank you\.?|děkuji\.?)$/i.test(text) && audio.length < 16000 * 1.5 ? '' : text;
}
