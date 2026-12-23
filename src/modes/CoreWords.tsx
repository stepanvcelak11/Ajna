import { BookOpenCheck, Check, ChevronRight, Eye, GraduationCap, Search, Undo2, Volume2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AnswerBox } from '../components/answer';
import { Choice, GameEnd, GameHeader, type ChoiceState } from '../components/game';
import { useInputMode } from '../components/inputMode';
import { SpeakButton } from '../components/Speak';
import { Btn, Card, Label, ModeHeader, cx } from '../components/ui';
import { CORE_BASE, CORE_WORDS, POS_CZ, type CoreWord } from '../data/coreWords';
import { shuffle } from '../data/wordbank';
import { CORE_DONE, CORE_STEPS, coreStats, gradeCore, learnRound, rateCore, unrated, unrateCore } from '../lib/core';
import { sfx } from '../lib/sfx';
import { speak } from '../lib/speech';
import { recordActivity, recordGame, useStore } from '../lib/store';
import type { CoreProgress } from '../lib/types';

type Section = 'base' | 'more';
type Screen = { k: 'home' } | { k: 'sort'; section: Section } | { k: 'learn'; ids: string[]; n: number } | { k: 'list' };

const R_NAME: Record<CoreProgress['r'], string> = { know: 'Umím', some: 'Trochu', no: 'Neumím' };
const R_CLS: Record<CoreProgress['r'], string> = {
  know: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  some: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  no: 'bg-red-500/12 text-red-600 dark:text-red-300',
};
const SORT_BATCH = 20;

/** Základní slovní zásoba: sort the 2000 most frequent words, then learn the ones you don't know. */
export default function CoreWords() {
  const [scr, setScr] = useState<Screen>({ k: 'home' });
  const home = () => setScr({ k: 'home' });
  if (scr.k === 'sort') return <Sort section={scr.section} onBack={home} />;
  if (scr.k === 'learn') return <Learn key={scr.n} ids={scr.ids} onBack={home} onAgain={() => startLearn(scr.n + 1)} />;
  if (scr.k === 'list') return <WordList onBack={home} />;
  function startLearn(n = 0) {
    const ids = learnRound().map((w) => w.id);
    setScr(ids.length ? { k: 'learn', ids, n } : { k: 'home' });
  }
  return <Home onSort={(section) => setScr({ k: 'sort', section })} onLearn={() => startLearn()} onList={() => setScr({ k: 'list' })} />;
}

function Home({ onSort, onLearn, onList }: { onSort: (s: Section) => void; onLearn: () => void; onList: () => void }) {
  const core = useStore((s) => s.core);
  const st = useMemo(() => coreStats(core), [core]);
  const baseLeft = useMemo(() => CORE_WORDS.slice(0, CORE_BASE).filter((w) => !core[w.id]).length, [core]);
  const moreLeft = useMemo(() => CORE_WORDS.slice(CORE_BASE).filter((w) => !core[w.id]).length, [core]);
  const learning = st.some + st.no;
  const pct = (n: number) => `${(n / st.total) * 100}%`;
  const nextDue = useMemo(() => {
    const t = Object.values(core)
      .filter((p) => p.r !== 'know' && p.due > Date.now())
      .map((p) => p.due)
      .sort((a, b) => a - b)[0];
    return t ? Math.ceil((t - Date.now()) / 86400000) : null;
  }, [core]);

  return (
    <div className="space-y-4 pb-4">
      <ModeHeader title="Základní slovní zásoba" subtitle={`${st.total} nejčastějších anglických slov`} />
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 p-5 text-white shadow-md">
        <span className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-white/15" />
        <GraduationCap className="mb-2 size-8" />
        <div className="text-4xl font-extrabold tabular-nums">
          {st.know}
          <span className="text-lg font-bold text-white/75"> / {st.total}</span>
        </div>
        <div className="text-sm text-white/85">slov umíš</div>
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-white/20">
          <div className="bg-white" style={{ width: pct(st.know) }} />
          <div className="bg-amber-300" style={{ width: pct(st.some) }} />
          <div className="bg-red-300" style={{ width: pct(st.no) }} />
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/85">
          <span>Umím {st.know}</span>
          <span>Trochu {st.some}</span>
          <span>Neumím {st.no}</span>
          <span>Netříděno {st.total - st.rated}</span>
          {st.learned > 0 && <span>Doučeno {st.learned}</span>}
        </div>
        {st.due > 0 ? (
          <Btn className="mt-4 h-12 w-full border-0 bg-white text-teal-700" onClick={onLearn}>
            Učit se ({Math.min(st.due, 10)} slov) <ChevronRight className="size-4" />
          </Btn>
        ) : (
          <div className="mt-3 rounded-xl bg-white/15 px-3 py-2 text-xs">
            {learning
              ? `Teď nic nečeká. Další slova přijdou ${nextDue === 1 ? 'zítra' : nextDue ? `za ${nextDue} dní` : 'brzy'}. Mezitím si roztřiď další slova.`
              : 'Nejdřív si slova roztřiď: u každého řekni, jestli ho umíš, umíš trochu, nebo neumíš. Pak se tu budeš učit ta, co neumíš.'}
          </div>
        )}
      </div>

      <section className="space-y-2">
        <Label>1. Otestuj se</Label>
        {(
          [
            ['base', `Základ: slova 1–${CORE_BASE}`, 'Nejčastější slova. Pokryjí asi 3/4 běžného textu.', baseLeft],
            ['more', `Rozšíření: slova ${CORE_BASE + 1}–${st.total}`, 'S nimi rozumíš zhruba 80 % textu. Úroveň B1.', moreLeft],
          ] as const
        ).map(([sec, t, d, left]) => (
          <button key={sec} disabled={!left} onClick={() => onSort(sec)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-4 text-left disabled:opacity-60">
            <BookOpenCheck className="size-7 shrink-0 text-emerald-500" />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{t}</span>
              <span className="block text-xs text-muted">{d}</span>
              <span className="mt-1 block text-[11px] font-semibold text-accent">{left ? `Zbývá roztřídit ${left}` : 'Vše roztříděno'}</span>
            </span>
            {!!left && <ChevronRight className="size-5 text-muted" />}
          </button>
        ))}
      </section>

      <section className="space-y-2">
        <Label>2. Douč se, co neumíš</Label>
        <Card className="space-y-2 text-sm leading-snug">
          <p className="text-muted">
            Slova označená <b className="text-fg">Neumím</b> a <b className="text-fg">Trochu</b> se tu učíš po {10} kouscích: nejdřív je uvidíš, pak poznáváš význam a nakonec je sám řekneš nebo
            napíšeš anglicky. Každé se vrací s rozestupy, a když ho zvládneš {CORE_DONE}× za sebou, přesune se do Umím.
          </p>
          <div className="flex gap-1">
            {CORE_STEPS.map((d, k) => (
              <div key={k} className="flex-1 text-center">
                <div className={cx('h-1.5 rounded-full', k < 2 ? 'bg-red-400' : k < 4 ? 'bg-amber-400' : 'bg-emerald-500')} />
                <div className="mt-1 text-[10px] text-muted">{d ? `${d} d` : 'hned'}</div>
              </div>
            ))}
          </div>
          <Btn variant="primary" className="h-11 w-full" disabled={!st.due} onClick={onLearn}>
            <GraduationCap className="size-4" /> {st.due ? `Učit se (${st.due} čeká)` : 'Nic teď nečeká'}
          </Btn>
        </Card>
      </section>

      <Btn className="h-11 w-full text-sm" onClick={onList}>
        <Search className="size-4" /> Všechna slova a jejich stav
      </Btn>
      <div className="px-1 text-[11px] leading-snug text-muted">
        Kolik slov stačí? Výzkumy slovní zásoby uvádějí, že 1000 nejčastějších slov pokryje asi 75 % běžného textu a 2000 slov asi 80 %. Úroveň B1 odpovídá zhruba 2000–3000 slovům. Seznam
        je sestavený podle frekvenčních seznamů jako NGSL a Oxford 3000.
      </div>
    </div>
  );
}

/** Self-test: one word at a time, Umím / Trochu / Neumím. */
function Sort({ section, onBack }: { section: Section; onBack: () => void }) {
  const [batch] = useState(() => unrated(section, SORT_BATCH));
  const [i, setI] = useState(0);
  const [show, setShow] = useState(false);
  const [done, setDone] = useState<{ id: string; r: CoreProgress['r'] }[]>([]);
  const w = batch[i];
  const rate = (r: CoreProgress['r']) => {
    if (!w) return;
    rateCore(w.id, r);
    setDone((d) => [...d, { id: w.id, r }]);
    recordActivity('core-words', 1);
    setShow(false);
    setI(i + 1);
  };
  const undo = () => {
    const last = done[done.length - 1];
    if (!last) return;
    unrateCore(last.id);
    setDone((d) => d.slice(0, -1));
    setShow(false);
    setI(i - 1);
  };

  if (!w) {
    const c = (r: CoreProgress['r']) => done.filter((d) => d.r === r).length;
    return (
      <div className="space-y-4">
        <ModeHeader title="Roztříděno" subtitle={`${done.length} slov`} onBack={onBack} />
        <Card className="grid grid-cols-3 gap-2 text-center">
          {(['know', 'some', 'no'] as const).map((r) => (
            <div key={r} className={cx('rounded-xl py-3', R_CLS[r])}>
              <div className="text-2xl font-extrabold">{c(r)}</div>
              <div className="text-xs font-semibold">{R_NAME[r]}</div>
            </div>
          ))}
        </Card>
        {c('some') + c('no') > 0 && <Card className="text-sm leading-snug">Slova, která neumíš, teď čekají v sekci Učit se. Nauč se je po malých dávkách.</Card>}
        <Btn variant="primary" className="h-12 w-full" onClick={onBack}>
          Hotovo <ChevronRight className="size-4" />
        </Btn>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <GameHeader title="Umíš to slovo?" subtitle={section === 'base' ? 'Základ' : 'Rozšíření'} i={i} total={batch.length} combo={0} onBack={onBack} />
      <Card className="space-y-3 py-8 text-center">
        <div className="text-[11px] uppercase tracking-wider text-muted">{POS_CZ[w.pos]}</div>
        <div data-en className="text-4xl font-extrabold">
          {w.en}
        </div>
        <button onClick={() => speak(w.en)} className="mx-auto flex items-center gap-1 text-sm font-semibold text-accent">
          <Volume2 className="size-4" /> Poslechnout
        </button>
        {show ? (
          <div data-cz className="text-lg font-semibold text-emerald-600 dark:text-emerald-400 animate-up">
            {w.cz}
          </div>
        ) : (
          <button onClick={() => setShow(true)} className="mx-auto flex items-center gap-1 text-xs text-muted">
            <Eye className="size-3.5" /> Ukázat význam
          </button>
        )}
      </Card>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['know', 'bg-emerald-500'],
            ['some', 'bg-amber-500'],
            ['no', 'bg-red-500'],
          ] as const
        ).map(([r, bg]) => (
          <button key={r} onClick={() => rate(r)} className={cx('h-14 rounded-2xl text-base font-bold text-white shadow-sm active:scale-95', bg)}>
            {R_NAME[r]}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px] text-muted">
        <span>Umím = hned vím, co znamená, a umím ho říct.</span>
        {done.length > 0 && (
          <button onClick={undo} className="flex items-center gap-1 font-semibold">
            <Undo2 className="size-3.5" /> Zpět
          </button>
        )}
      </div>
    </div>
  );
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/^\s*(to|a|an|the)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

type Step = 'intro' | 'meaning' | 'pick-en' | 'say';
function stepFor(box: number, seen: boolean): Step {
  if (box === 0) return seen ? 'meaning' : 'intro';
  if (box === 1) return 'pick-en';
  return 'say';
}

/** One learning round: see → recognise → recall. A missed word comes back at the end of the round. */
function Learn({ ids, onBack, onAgain }: { ids: string[]; onBack: () => void; onAgain: () => void }) {
  const core = useStore((s) => s.core);
  const { mode, toggle } = useInputMode();
  const byId = useMemo(() => new Map(CORE_WORDS.map((w) => [w.id, w])), []);
  // the box each word had when the round started decides the exercise; an intro is followed by its quiz
  const [start] = useState(() => Object.fromEntries(ids.map((id) => [id, core[id]?.box ?? 0])));
  const [queue, setQueue] = useState<{ id: string; step: Step }[]>(() => ids.map((id) => ({ id, step: stepFor(start[id], false) })));
  const [i, setI] = useState(0);
  const [res, setRes] = useState<{ ok: boolean; said?: string; pick?: string } | null>(null);
  const [missed, setMissed] = useState<Record<string, boolean>>({});
  const [score, setScore] = useState(0);
  const [xp, setXp] = useState(0);
  const [end, setEnd] = useState<{ best: boolean } | null>(null);
  const cur = queue[i];
  const w = cur ? byId.get(cur.id) : undefined;

  const options = useMemo(() => {
    if (!w || !cur || (cur.step !== 'meaning' && cur.step !== 'pick-en')) return [];
    const same = CORE_WORDS.filter((x) => x.pos === w.pos && x.id !== w.id && x.cz !== w.cz);
    return shuffle([w, ...shuffle(same).slice(0, 3)]);
  }, [w, cur]);

  const answer = (ok: boolean, extra: { said?: string; pick?: string } = {}) => {
    if (!w) return;
    setRes({ ok, ...extra });
    if (ok) sfx.correct(1);
    else sfx.wrong();
    const firstTry = !missed[w.id];
    if (firstTry) {
      gradeCore(w.id, ok);
      if (ok) setScore((s) => s + 1);
    }
    if (!ok) {
      setMissed((m) => ({ ...m, [w.id]: true }));
      setQueue((q) => [...q, { id: w.id, step: cur!.step === 'say' ? 'say' : 'meaning' }]);
    }
    const g = ok ? (firstTry ? 3 : 1) : 0;
    setXp((x) => x + g);
    recordActivity('core-words', g);
  };
  const next = () => {
    setRes(null);
    if (i + 1 >= queue.length) setEnd({ best: recordGame('core-words', score, ids.length) });
    else setI(i + 1);
  };

  if (end || !w || !cur)
    return (
      <div>
        <GameHeader title="Slovíčka ze základu" i={ids.length} total={ids.length} combo={0} onBack={onBack} />
        <GameEnd score={score} total={ids.length} xp={xp} best={end?.best} icon="cards" tone="emerald" extra="napoprvé správně" onAgain={onAgain} onContinue={onBack}>
          <Card className="mb-3 text-left text-sm leading-snug">
            {Object.values(missed).some(Boolean) ? 'Slova, co ti nešla, přijdou znovu hned příště. Ta, co šla, až za pár dní.' : 'Všechno napoprvé! Slova se vrátí s delším rozestupem.'}
          </Card>
        </GameEnd>
      </div>
    );

  const box = core[w.id]?.box ?? 0;
  return (
    <div className="space-y-3">
      <GameHeader title="Slovíčka ze základu" subtitle={`${xp} XP`} i={i} total={queue.length} combo={0} onBack={onBack} />

      {cur.step === 'intro' && (
        <div className="space-y-3 animate-up">
          <Card className="space-y-2 py-7 text-center">
            <Label>Nové slovo</Label>
            <div data-en className="text-4xl font-extrabold">
              {w.en}
            </div>
            <div className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">{w.cz}</div>
            <div className="text-[11px] text-muted">{POS_CZ[w.pos]}</div>
            <SpeakButton text={w.en} />
          </Card>
          <div className="text-center text-xs text-muted">Řekni si ho nahlas, pak pokračuj. Hned si ho ověříš.</div>
          <Btn
            variant="primary"
            className="h-12 w-full"
            onClick={() => {
              setQueue((q) => [...q.slice(0, i + 1), { id: w.id, step: 'meaning' }, ...q.slice(i + 1)]);
              setI(i + 1);
            }}
          >
            Dál <ChevronRight className="size-4" />
          </Btn>
        </div>
      )}

      {(cur.step === 'meaning' || cur.step === 'pick-en') && (
        <>
          <Card className="space-y-1 text-center">
            <Label>{cur.step === 'meaning' ? 'Co to znamená?' : 'Jak se to řekne anglicky?'}</Label>
            <div data-prompt className="py-2 text-3xl font-extrabold">
              {cur.step === 'meaning' ? w.en : w.cz}
            </div>
            {cur.step === 'meaning' && (
              <button onClick={() => speak(w.en)} className="mx-auto flex items-center gap-1 text-xs font-semibold text-accent">
                <Volume2 className="size-3.5" /> Poslechnout
              </button>
            )}
          </Card>
          <div className="space-y-2">
            {options.map((o) => {
              const state: ChoiceState = !res ? 'idle' : o.id === w.id ? 'correct' : o.id === res.pick ? 'wrong' : 'dim';
              return (
                <Choice
                  key={o.id}
                  state={state}
                  onClick={() => {
                    answer(o.id === w.id, { pick: o.id });
                    if (cur.step === 'pick-en' || o.id === w.id) speak(w.en);
                  }}
                >
                  {cur.step === 'meaning' ? o.cz : o.en}
                </Choice>
              );
            })}
          </div>
        </>
      )}

      {cur.step === 'say' && (
        <>
          <Card className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <Label>Řekni anglicky</Label>
              {toggle}
            </div>
            <div data-prompt className="text-2xl font-extrabold">
              {w.cz}
            </div>
            <div className="text-[11px] text-muted">
              {POS_CZ[w.pos]} · {w.en.length} písmen · začíná na „{w.en[0]}“
            </div>
          </Card>
          {!res && (
            <AnswerBox
              mode={mode}
              resetKey={`${i}-${mode}`}
              placeholder="Anglické slovo…"
              hint="Ťukni na mikrofon a řekni slovo anglicky"
              onSubmit={(t) => {
                const said = fold(t);
                const ok = said === fold(w.en) || said.split(' ').includes(fold(w.en));
                answer(ok, { said: t });
                speak(w.en);
              }}
            />
          )}
        </>
      )}

      {res && cur.step !== 'intro' && (
        <div className="space-y-3 animate-up">
          <Card className={cx('space-y-1', res.ok ? 'border-emerald-500/50 bg-emerald-500/6' : 'border-red-500/40 bg-red-500/5')}>
            <div className={cx('flex items-center gap-1.5 text-sm font-bold', res.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500')}>
              {res.ok ? <Check className="size-4" /> : <X className="size-4" />}
              {res.ok ? 'Správně!' : 'Ještě ne, na konci kola přijde znovu'}
            </div>
            {res.said !== undefined && !res.ok && <div className="text-xs text-muted">„{res.said}“</div>}
            <div className="flex items-center gap-2">
              <div className="flex-1 text-[15px]">
                <b>{w.en}</b> = {w.cz}
              </div>
              <SpeakButton text={w.en} compact />
            </div>
            {res.ok && !missed[w.id] && (
              <div className="flex gap-1 pt-1">
                {Array.from({ length: CORE_DONE }, (_, k) => (
                  <span key={k} className={cx('h-1 flex-1 rounded-full', k < box ? 'bg-emerald-500' : 'bg-surface-3')} />
                ))}
              </div>
            )}
          </Card>
          <div className="flex gap-2">
            {!res.ok && res.said !== undefined && (
              <Btn
                className="flex-1 text-xs"
                onClick={() => {
                  // undo the miss: the word was right, the microphone or a typo was not
                  setQueue((q) => q.slice(0, -1));
                  setMissed((m) => ({ ...m, [w.id]: false }));
                  gradeCore(w.id, true);
                  setScore((s) => s + 1);
                  setRes({ ...res, ok: true });
                }}
              >
                <Check className="size-4" /> Měl jsem to dobře
              </Btn>
            )}
            <Btn variant="primary" className="h-12 flex-1" onClick={next}>
              {i + 1 >= queue.length ? 'Výsledek' : 'Další'} <ChevronRight className="size-4" />
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}

const FILTERS = [
  ['all', 'Vše'],
  ['no', 'Neumím'],
  ['some', 'Trochu'],
  ['know', 'Umím'],
  ['none', 'Netříděno'],
] as const;

function WordList({ onBack }: { onBack: () => void }) {
  const core = useStore((s) => s.core);
  const [f, setF] = useState<(typeof FILTERS)[number][0]>('all');
  const [q, setQ] = useState('');
  const [n, setN] = useState(80);
  const list = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return CORE_WORDS.map((w, k) => ({ w, k })).filter(({ w }) => {
      const p = core[w.id];
      if (f === 'none' ? p : f !== 'all' && p?.r !== f) return false;
      return !qq || w.en.toLowerCase().includes(qq) || w.cz.toLowerCase().includes(qq);
    });
  }, [core, f, q]);
  const cycle = (w: CoreWord) => {
    const r = core[w.id]?.r;
    if (!r) rateCore(w.id, 'know');
    else if (r === 'know') rateCore(w.id, 'some');
    else if (r === 'some') rateCore(w.id, 'no');
    else unrateCore(w.id);
  };
  return (
    <div className="space-y-3 pb-4">
      <ModeHeader title="Všechna slova" subtitle={`${list.length} slov`} onBack={onBack} />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setN(80);
        }}
        placeholder="Hledat česky nebo anglicky…"
        className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-accent/60"
      />
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {FILTERS.map(([k, name]) => (
          <button key={k} onClick={() => setF(k)} className={cx('shrink-0 rounded-full border px-3 py-1 text-xs font-semibold', f === k ? 'border-accent bg-accent text-white' : 'border-line')}>
            {name}
          </button>
        ))}
      </div>
      <div className="text-[11px] text-muted">Ťukni na stav slova a změníš ho.</div>
      <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {list.slice(0, n).map(({ w, k }) => {
          const p = core[w.id];
          return (
            <div key={w.id} className="flex items-center gap-2 px-3 py-2">
              <span className="w-9 shrink-0 text-[10px] tabular-nums text-muted">{k + 1}</span>
              <button onClick={() => speak(w.en)} className="min-w-0 flex-1 text-left">
                <span className="block text-sm font-semibold">{w.en}</span>
                <span className="block truncate text-xs text-muted">{w.cz}</span>
              </button>
              <button onClick={() => cycle(w)} className={cx('shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold', p ? R_CLS[p.r] : 'bg-surface-3 text-muted')}>
                {p ? (p.done ? 'Doučeno' : R_NAME[p.r]) : '?'}
              </button>
            </div>
          );
        })}
      </div>
      {list.length > n && (
        <Btn className="w-full" onClick={() => setN(n + 120)}>
          Zobrazit další
        </Btn>
      )}
    </div>
  );
}
