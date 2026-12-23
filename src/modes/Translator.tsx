import { ArrowLeftRight, Check, Copy, Download, Languages, MessagesSquare, Mic, Trash2, Volume2, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MicRecorder } from '../components/MicRecorder';
import { Btn, Card, Label, ModeHeader, cx } from '../components/ui';
import { setListenLang } from '../lib/lang';
import { speak, stopSpeaking } from '../lib/speech';
import { useStore } from '../lib/store';
import { canTranscribe, transcribeAudio } from '../lib/llm';
import { listenLang } from '../lib/lang';
import { loadStt, removeStt, STT_MODELS, sttModel, sttReady, transcribeLocal, type SttModel } from '../lib/localStt';
import { IS_IOS, sttSupported } from '../lib/speech';
import { ENGINE_NAME, loadOffline, offlineReady, removeOffline, translate, type Dir, type Engine, type Progress } from '../lib/translate';
import { useOnline } from '../lib/ui';

type Tab = 'text' | 'talk';
type Line = { id: number; dir: Dir; src: string; out: string; engine: Engine };

const HIST = 'ajna-translate-history';
const PREFS = 'ajna-translate-prefs';
const NAME: Record<Dir, [string, string]> = { 'cs-en': ['Čeština', 'Angličtina'], 'en-cs': ['Angličtina', 'Čeština'] };

function load<T>(k: string, d: T): T {
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(k) ?? 'null') } as T;
  } catch {
    return d;
  }
}
function save(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* optional */
  }
}

/** Překladač: Czech ⇄ English by typing, dictating or as a two-way conversation; works offline with a downloaded model. */
export default function Translator() {
  const accent = useStore((s) => s.settings.accent);
  const online = useOnline();
  const [prefs, setPrefs] = useState(() => load(PREFS, { tab: 'text' as Tab, dir: 'cs-en' as Dir, auto: true, offlineFirst: false, stt: 'auto' as SttPref }));
  const set = (p: Partial<typeof prefs>) => {
    const n = { ...prefs, ...p };
    setPrefs(n);
    save(PREFS, n);
  };
  const langOf = (d: Dir, side: 'from' | 'to') => ((d === 'cs-en') === (side === 'from') ? 'cs-CZ' : accent);

  // the microphone listens in the language you translate from
  useEffect(() => () => setListenLang(null), []);
  const [sttVer, setSttVer] = useState(0);
  useStore((s) => s.settings.geminiKey + s.settings.openaiKey);
  const sttFor = (lang: string) => chooseStt(prefs.stt, lang, online, sttVer);

  return (
    <div className="space-y-4 pb-4">
      <ModeHeader title="Překladač" subtitle="Česky ⇄ anglicky: piš, diktuj nebo konverzuj" />
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface p-1 text-sm font-semibold">
        {(
          [
            ['text', Languages, 'Text a diktování'],
            ['talk', MessagesSquare, 'Konverzace'],
          ] as const
        ).map(([t, Ico, name]) => (
          <button key={t} onClick={() => set({ tab: t })} className={cx('flex items-center justify-center gap-1.5 rounded-xl py-2', prefs.tab === t ? 'bg-accent text-white' : 'text-muted')}>
            <Ico className="size-4" /> {name}
          </button>
        ))}
      </div>
      {prefs.tab === 'text' ? (
        <TextTab dir={prefs.dir} setDir={(d) => set({ dir: d })} auto={prefs.auto} prefer={prefs.offlineFirst ? 'offline' : 'best'} langOf={langOf} sttFor={sttFor} />
      ) : (
        <Talk auto={prefs.auto} prefer={prefs.offlineFirst ? 'offline' : 'best'} langOf={langOf} sttFor={sttFor} />
      )}
      <Card className="space-y-2 text-sm">
        <label className="flex items-center justify-between gap-3">
          <span>Překlad číst nahlas automaticky</span>
          <input type="checkbox" className="size-5 accent-[var(--color-accent)]" checked={prefs.auto} onChange={(e) => set({ auto: e.target.checked })} />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span>
            Vždy překládat offline modelem
            <span className="block text-[11px] text-muted">Jinak se online použije AI (s klíčem), protože překládá přirozeněji.</span>
          </span>
          <input type="checkbox" className="size-5 accent-[var(--color-accent)]" checked={prefs.offlineFirst} onChange={(e) => set({ offlineFirst: e.target.checked })} />
        </label>
      </Card>
      <SpeechSettings pref={prefs.stt} setPref={(stt) => set({ stt })} online={online} onChange={() => setSttVer((v) => v + 1)} />
      <OfflineModels online={online} />
    </div>
  );
}

function useTranslate(prefer: 'best' | 'offline') {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (text: string, dir: Dir): Promise<Line | null> => {
    setBusy(true);
    setErr('');
    try {
      const r = await translate(text, dir, prefer);
      return { id: Date.now(), dir, src: text.trim(), out: r.text, engine: r.engine };
    } catch (e) {
      setErr(
        navigator.onLine
          ? `Překlad se nepovedl (${(e as Error).message}). Zkus to znovu.`
          : 'Jsi offline. Offline překlad potřebuje jednou stažený model (dole na této stránce).',
      );
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, run };
}

function TextTab({ dir, setDir, auto, prefer, langOf, sttFor }: { dir: Dir; setDir: (d: Dir) => void; auto: boolean; prefer: 'best' | 'offline'; langOf: (d: Dir, s: 'from' | 'to') => string; sttFor: (lang: string) => Stt }) {
  const stt = sttFor(langOf(dir, 'from'));
  const { busy, err, run } = useTranslate(prefer);
  const [res, setRes] = useState<Line | null>(null);
  const [hist, setHist] = useState<Line[]>(() => load<{ items: Line[] }>(HIST, { items: [] }).items);
  const [reset, setReset] = useState(0);
  const [initial, setInitial] = useState('');
  const [copied, setCopied] = useState(false);
  setListenLang(langOf(dir, 'from'));

  const go = async (text: string) => {
    if (!text.trim()) return;
    const r = await run(text, dir);
    if (!r) return;
    setRes(r);
    if (auto) speak(r.out, { lang: langOf(dir, 'to') });
    const h = [r, ...hist.filter((x) => x.src !== r.src)].slice(0, 20);
    setHist(h);
    save(HIST, { items: h });
  };
  const swap = () => {
    stopSpeaking();
    setDir(dir === 'cs-en' ? 'en-cs' : 'cs-en');
    setInitial(res?.out ?? '');
    setRes(null);
    setReset((x) => x + 1);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="flex-1 rounded-xl bg-surface-2 py-2 text-center text-sm font-bold">{NAME[dir][0]}</div>
        <button onClick={swap} aria-label="Prohodit jazyky" className="grid size-10 place-items-center rounded-full bg-accent text-white active:scale-95">
          <ArrowLeftRight className="size-5" />
        </button>
        <div className="flex-1 rounded-xl bg-surface-2 py-2 text-center text-sm font-bold">{NAME[dir][1]}</div>
      </div>
      <SttNote stt={stt} />
      <MicRecorder
        key={`${dir}-${stt.kind}`}
        noRescue
        autoSubmit
        engine={stt.engine}
        transcriber={stt.transcriber}
        onListeningChange={(on) => on && warmUp(stt, dir)}
        resetKey={reset}
        initialText={initial}
        busy={busy}
        placeholder={dir === 'cs-en' ? 'Napiš nebo nadiktuj česky…' : 'Type or dictate in English…'}
        submitLabel="Přeložit"
        hint={dir === 'cs-en' ? 'Ťukni na mikrofon a mluv česky' : 'Ťukni na mikrofon a mluv anglicky'}
        onSubmit={(t) => void go(t)}
      />
      {err && <Card className="border-amber-500/40 text-sm">{err}</Card>}
      {res && (
        <Card className="space-y-3 border-accent/40 animate-up">
          <div className="text-[11px] text-muted">{res.src}</div>
          <div data-out className="text-xl font-bold leading-snug">
            {res.out}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" className="h-10 text-sm" onClick={() => speak(res.out, { lang: langOf(res.dir, 'to') })}>
              <Volume2 className="size-4" /> Přečíst
            </Btn>
            <Btn
              className="h-10 text-sm"
              onClick={() => {
                void navigator.clipboard?.writeText(res.out);
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              }}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Zkopírováno' : 'Kopírovat'}
            </Btn>
            <span className="ml-auto text-[10px] text-muted">{ENGINE_NAME[res.engine]}</span>
          </div>
          {res.engine === 'dict' && <div className="text-[11px] text-muted">Offline bez staženého modelu umím jen jednotlivá slova a běžné fráze. Pro celé věty si dole stáhni offline model.</div>}
        </Card>
      )}
      {hist.length > 0 && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label>Naposledy</Label>
            <button
              onClick={() => {
                setHist([]);
                save(HIST, { items: [] });
              }}
              className="text-[11px] text-muted"
            >
              Smazat
            </button>
          </div>
          {hist.slice(0, 8).map((h) => (
            <button key={h.id} onClick={() => speak(h.out, { lang: langOf(h.dir, 'to') })} className="flex w-full items-start gap-2 rounded-xl bg-surface-2 px-3 py-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs text-muted">{h.src}</span>
                <span className="block text-sm font-semibold">{h.out}</span>
              </span>
              <Volume2 className="mt-1 size-4 shrink-0 text-accent" />
            </button>
          ))}
        </section>
      )}
    </div>
  );
}

/** Two people, two languages: each speaks, the app translates and reads it out for the other one. */
function Talk({ auto, prefer, langOf, sttFor }: { auto: boolean; prefer: 'best' | 'offline'; langOf: (d: Dir, s: 'from' | 'to') => string; sttFor: (lang: string) => Stt }) {
  const { busy, err, run } = useTranslate(prefer);
  const [side, setSide] = useState<Dir>('cs-en');
  const stt = sttFor(langOf(side, 'from'));
  const [lines, setLines] = useState<Line[]>([]);
  const [n, setN] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  setListenLang(langOf(side, 'from'));
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [lines.length]);

  const go = async (text: string) => {
    const r = await run(text, side);
    setN((x) => x + 1);
    if (!r) return;
    setLines((l) => [...l, r]);
    if (auto) speak(r.out, { lang: langOf(side, 'to') });
  };

  return (
    <div className="space-y-3">
      <div className="text-xs leading-snug text-muted">Vyber, kdo mluví. Ty česky, druhý anglicky. Aplikace řeč přeloží a přečte nahlas tomu druhému.</div>
      <div className="min-h-40 space-y-2 rounded-2xl border border-line bg-surface p-3">
        {lines.length === 0 && <div className="py-8 text-center text-sm text-muted">Tady se objeví rozhovor</div>}
        {lines.map((l) => {
          const me = l.dir === 'cs-en';
          return (
            <div key={l.id} className={cx('flex', me ? 'justify-end' : 'justify-start')}>
              <button
                onClick={() => speak(l.out, { lang: langOf(l.dir, 'to') })}
                className={cx('max-w-[85%] rounded-2xl px-3.5 py-2 text-left animate-up', me ? 'rounded-br-md bg-accent text-white' : 'rounded-bl-md border border-line bg-surface-2')}
              >
                <div className={cx('text-[11px]', me ? 'text-white/75' : 'text-muted')}>{l.src}</div>
                <div className="text-[16px] font-semibold leading-snug">{l.out}</div>
              </button>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      {err && <Card className="border-amber-500/40 text-sm">{err}</Card>}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ['cs-en', 'Já česky', 'překlad do angličtiny'],
            ['en-cs', 'Druhý anglicky', 'překlad do češtiny'],
          ] as const
        ).map(([d, t, sub]) => (
          <button key={d} onClick={() => setSide(d)} className={cx('rounded-2xl border-2 p-2.5 text-left', side === d ? 'border-accent bg-accent/10' : 'border-line')}>
            <div className="text-sm font-bold">{t}</div>
            <div className="text-[11px] text-muted">{sub}</div>
          </button>
        ))}
      </div>
      <SttNote stt={stt} />
      <MicRecorder
        key={`${side}-${stt.kind}`}
        noRescue
        autoSubmit
        engine={stt.engine}
        transcriber={stt.transcriber}
        onListeningChange={(on) => on && warmUp(stt, side)}
        busy={busy}
        placeholder={side === 'cs-en' ? 'Mluv nebo piš česky…' : 'Speak or type in English…'}
        resetKey={`${side}-${n}`}
        submitLabel="Přeložit"
        hint={side === 'cs-en' ? 'Ťukni na mikrofon a mluv česky' : 'Tap the microphone and speak English'}
        onSubmit={(t) => void go(t)}
      />
    </div>
  );
}

function OfflineModels({ online }: { online: boolean }) {
  const [ready, setReady] = useState({ 'cs-en': offlineReady('cs-en'), 'en-cs': offlineReady('en-cs') });
  const [prog, setProg] = useState<Partial<Record<Dir, Progress>>>({});
  const [err, setErr] = useState('');
  const get = async (d: Dir) => {
    setErr('');
    setProg((p) => ({ ...p, [d]: { loaded: 0, total: 0 } }));
    try {
      await loadOffline(d, (p) => setProg((x) => ({ ...x, [d]: p })));
      setReady((r) => ({ ...r, [d]: true }));
    } catch (e) {
      setErr(`Stažení se nepovedlo: ${(e as Error).message}`);
    } finally {
      setProg((p) => ({ ...p, [d]: undefined }));
    }
  };
  const mb = (b: number) => `${Math.round(b / 1e6)} MB`;
  return (
    <section className="space-y-2">
      <Label className="flex items-center gap-1.5">
        <WifiOff className="size-3.5" /> Offline překlad
      </Label>
      <Card className="space-y-3 text-sm">
        <div className="text-xs leading-snug text-muted">
          Stáhni si překladové modely (asi 120 MB na každý směr a jednou 25 MB překladový program, ideálně přes Wi-Fi). Pak překladač funguje i bez internetu, přímo v telefonu.
        </div>
        {(['cs-en', 'en-cs'] as Dir[]).map((d) => {
          const p = prog[d];
          return (
            <div key={d} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {NAME[d][0]} → {NAME[d][1]}
                </div>
                {p ? (
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
                    <div className="h-full bg-accent transition-[width]" style={{ width: `${p.total ? (p.loaded / p.total) * 100 : 5}%` }} />
                  </div>
                ) : (
                  <div className={cx('text-[11px]', ready[d] ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted')}>{ready[d] ? 'Staženo, funguje offline' : 'Nestaženo'}</div>
                )}
                {p && p.total > 0 && <div className="text-[10px] text-muted tabular-nums">{`${mb(p.loaded)} / ${mb(p.total)}`}</div>}
              </div>
              {!ready[d] && !p && (
                <Btn className="h-9 text-xs" disabled={!online} onClick={() => void get(d)}>
                  <Download className="size-4" /> Stáhnout
                </Btn>
              )}
            </div>
          );
        })}
        {(ready['cs-en'] || ready['en-cs']) && (
          <button
            onClick={() => {
              void removeOffline().then(() => setReady({ 'cs-en': false, 'en-cs': false }));
            }}
            className="flex items-center gap-1 text-[11px] text-muted"
          >
            <Trash2 className="size-3" /> Smazat stažené modely
          </button>
        )}
        {err && <div className="text-xs text-red-500">{err}</div>}
        {!online && !ready['cs-en'] && !ready['en-cs'] && <div className="text-xs text-amber-600">Stáhnout jde jen s internetem.</div>}
      </Card>
    </section>
  );
}

// ---------------- speech recognition for dictation ----------------
type SttPref = 'auto' | 'ai' | 'offline' | 'phone';
type SttKind = 'ai' | 'offline' | 'phone' | 'none';
interface Stt {
  kind: SttKind;
  engine: 'browser' | 'record';
  transcriber?: (wav: Blob) => Promise<string>;
  /** why dictation will not work now (shown above the microphone) */
  problem?: string;
}
const STT_NAME: Record<SttKind, string> = { ai: 'AI přepis (tvůj klíč)', offline: 'offline model v telefonu', phone: 'rozpoznávání telefonu', none: 'nedostupné' };

function chooseStt(pref: SttPref, lang: string, online: boolean, _ver: number): Stt {
  const cz = lang.startsWith('cs');
  const ai: Stt = { kind: 'ai', engine: 'record', transcriber: transcribeAudio };
  const off: Stt = { kind: 'offline', engine: 'record', transcriber: (wav) => transcribeLocal(wav, listenLang() ?? lang) };
  const phone: Stt = { kind: 'phone', engine: 'browser' };
  const aiOk = online && canTranscribe() && !!navigator.mediaDevices?.getUserMedia;
  const offOk = !!sttModel() && !!navigator.mediaDevices?.getUserMedia;
  // iPhone/iPad: Safari's recognition does not know Czech at all and needs internet for English
  const phoneOk = sttSupported && online && !(IS_IOS && cz);
  if (pref === 'ai') return aiOk ? ai : { ...phone, kind: 'none', problem: online ? 'AI přepis potřebuje API klíč (Nastavení).' : 'AI přepis potřebuje internet.' };
  if (pref === 'offline') return offOk ? off : { ...phone, kind: 'none', problem: 'Offline rozpoznávání řeči ještě není stažené (dole na této stránce).' };
  if (pref === 'phone') return phoneOk ? phone : { ...phone, kind: 'none', problem: phoneProblem(cz, online) };
  if (aiOk) return ai;
  if (offOk) return off;
  if (phoneOk) return phone;
  return { ...phone, kind: 'none', problem: phoneProblem(cz, online) };
}

function phoneProblem(cz: boolean, online: boolean) {
  if (IS_IOS && cz) return 'Safari na iPhonu neumí rozpoznávat češtinu. Stáhni si dole offline rozpoznávání řeči, nebo nastav AI klíč, nebo ťukni do pole a použij mikrofon na klávesnici.';
  if (!sttSupported) return 'Tento prohlížeč neumí rozpoznávat řeč. Stáhni si dole offline rozpoznávání řeči, nebo použij mikrofon na klávesnici.';
  if (!online) return 'Bez internetu rozpoznávání telefonu nefunguje. Stáhni si (s internetem) offline rozpoznávání řeči, nebo použij mikrofon na klávesnici.';
  return 'Diktování teď není dostupné.';
}

/** start loading the on-device models while the person is still speaking, so the result comes sooner */
function warmUp(stt: Stt, dir: Dir) {
  const m = stt.kind === 'offline' ? sttModel() : null;
  if (m) void loadStt(m).catch(() => {});
  if (offlineReady(dir) && (!navigator.onLine || !canTranscribe())) void loadOffline(dir).catch(() => {});
}

function SttNote({ stt }: { stt: Stt }) {
  if (stt.problem)
    return (
      <Card className="flex gap-2 border-amber-500/40 bg-amber-500/8 text-xs leading-snug">
        <Mic className="mt-0.5 size-4 shrink-0 text-amber-500" />
        <span>
          {stt.problem}
          <button
            onClick={() => document.getElementById('stt-settings')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="mt-1.5 block font-semibold text-accent"
          >
            Nastavit diktování ↓
          </button>
        </span>
      </Card>
    );
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-muted">
      <Mic className="size-3.5" /> Diktování: {STT_NAME[stt.kind]}. Po zastavení mikrofonu se to samo přeloží.
    </div>
  );
}

function SpeechSettings({ pref, setPref, online, onChange }: { pref: SttPref; setPref: (p: SttPref) => void; online: boolean; onChange: () => void }) {
  const [prog, setProg] = useState<{ m: SttModel; p: Progress } | null>(null);
  const [err, setErr] = useState('');
  const [, force] = useState(0);
  const get = async (m: SttModel) => {
    setErr('');
    setProg({ m, p: { loaded: 0, total: 0 } });
    try {
      await loadStt(m, (p) => setProg({ m, p }));
      onChange();
    } catch (e) {
      setErr(`Stažení se nepovedlo: ${(e as Error).message}`);
    } finally {
      setProg(null);
      force((x) => x + 1);
    }
  };
  const mb = (b: number) => `${Math.round(b / 1e6)} MB`;
  const any = sttReady('small') || sttReady('base');
  return (
    <section id="stt-settings" className="scroll-mt-4 space-y-2">
      <Label className="flex items-center gap-1.5">
        <Mic className="size-3.5" /> Diktování
      </Label>
      <Card className="space-y-3 text-sm">
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-surface-2 p-1 text-[11px] font-semibold">
          {(
            [
              ['auto', 'Auto'],
              ['offline', 'Offline'],
              ['ai', 'AI'],
              ['phone', 'Telefon'],
            ] as const
          ).map(([k, name]) => (
            <button key={k} onClick={() => setPref(k)} className={cx('rounded-lg py-1.5', pref === k ? 'bg-accent text-white' : 'text-muted')}>
              {name}
            </button>
          ))}
        </div>
        <div className="text-xs leading-snug text-muted">
          Offline rozpoznávání řeči (Whisper) běží přímo v telefonu, funguje i bez internetu a na iPhonu, kde Safari česky diktovat neumí. Stačí ho jednou stáhnout přes Wi-Fi. Přepis trvá pár vteřin. Bez modelu můžeš ťuknout do pole a diktovat mikrofonem na klávesnici telefonu.
        </div>
        {(Object.keys(STT_MODELS) as SttModel[]).map((m) => {
          const info = STT_MODELS[m];
          const p = prog?.m === m ? prog.p : null;
          const ready = sttReady(m);
          return (
            <div key={m} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {info.name} <span className="text-xs font-normal text-muted">· {info.size}</span>
                </div>
                {p ? (
                  <>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
                      <div className="h-full bg-accent transition-[width]" style={{ width: `${p.total ? (p.loaded / p.total) * 100 : 5}%` }} />
                    </div>
                    {p.total > 0 && <div className="text-[10px] text-muted tabular-nums">{`${mb(p.loaded)} / ${mb(p.total)}`}</div>}
                  </>
                ) : (
                  <div className={cx('text-[11px]', ready ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted')}>{ready ? 'Staženo, funguje offline' : info.note}</div>
                )}
              </div>
              {!ready && !p && (
                <Btn className="h-9 text-xs" disabled={!online || !!prog} onClick={() => void get(m)}>
                  <Download className="size-4" /> Stáhnout
                </Btn>
              )}
            </div>
          );
        })}
        {any && (
          <button
            onClick={() => {
              void removeStt().then(() => {
                onChange();
                force((x) => x + 1);
              });
            }}
            className="flex items-center gap-1 text-[11px] text-muted"
          >
            <Trash2 className="size-3" /> Smazat rozpoznávání řeči
          </button>
        )}
        {err && <div className="text-xs text-red-500">{err}</div>}
      </Card>
    </section>
  );
}
