import { Brain, Check, ChevronRight, Repeat, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AnswerBox } from '../components/answer';
import { GameEnd, GameHeader } from '../components/game';
import { useInputMode } from '../components/inputMode';
import { SpeakButton } from '../components/Speak';
import { Btn, Card, Label, ModeHeader, cx } from '../components/ui';
import { shuffle } from '../data/wordbank';
import { checkAny } from '../lib/match';
import { gradeReview, INTERVALS, isReviewDue, MASTER_BOX, removeReview } from '../lib/review';
import { navigate } from '../lib/router';
import { sfx } from '../lib/sfx';
import { getState, recordActivity, recordGame, useStore } from '../lib/store';
import type { ReviewItem } from '../lib/types';

const ROUND = 15;
const TASK: Record<ReviewItem['kind'], string> = { translate: 'Řekni anglicky', fix: 'Oprav větu', gap: 'Doplň chybějící slovo' };

/** Chytré opakování: your own mistakes from every exercise, back at growing intervals. */
export default function Review() {
  const items = useStore((s) => s.review);
  const [run, setRun] = useState<{ ids: string[]; extra: boolean; n: number } | null>(null);
  const due = items.filter((r) => isReviewDue(r));
  const learning = items.filter((r) => !r.mastered);
  const mastered = items.length - learning.length;
  const nextDue = learning.filter((r) => !isReviewDue(r)).sort((a, b) => a.due.localeCompare(b.due))[0];

  if (run) return <Play key={run.n} ids={run.ids} extra={run.extra} onBack={() => setRun(null)} onAgain={() => setRun(start(run.extra, run.n + 1))} />;

  function start(extra: boolean, n = 0) {
    const s = getState().review;
    const pool = extra ? [...s.filter((r) => !r.mastered)].sort((a, b) => a.box - b.box || b.lapses - a.lapses) : s.filter((r) => isReviewDue(r));
    // mix the exercises together (interleaving) but keep the most-missed ones in the round
    const pick = [...pool].sort((a, b) => b.lapses - a.lapses || a.due.localeCompare(b.due)).slice(0, ROUND);
    return { ids: shuffle(pick).map((r) => r.id), extra, n };
  }

  const bySrc = Object.entries(
    learning.reduce<Record<string, number>>((m, r) => {
      m[r.src] = (m[r.src] ?? 0) + 1;
      return m;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-4 pb-4">
      <ModeHeader title="Chytré opakování" subtitle="Tvoje chyby ze všech cvičení, v pravou chvíli znovu" />
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-fuchsia-500 to-violet-600 p-5 text-white shadow-md">
        <span className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-white/15" />
        <Brain className="mb-2 size-8" />
        <div className="text-4xl font-extrabold">{due.length}</div>
        <div className="text-sm text-white/85">{due.length === 1 ? 'věta čeká' : due.length >= 2 && due.length <= 4 ? 'věty čekají' : 'vět čeká'} na zopakování</div>
        <div className="mt-3 flex gap-4 text-xs text-white/85">
          <span>Učíš se: {learning.length}</span>
          <span>Naučeno: {mastered}</span>
        </div>
        {due.length > 0 ? (
          <Btn className="mt-4 h-12 w-full border-0 bg-white text-violet-700" onClick={() => setRun(start(false))}>
            Opakovat {Math.min(due.length, ROUND)} <ChevronRight className="size-4" />
          </Btn>
        ) : (
          <div className="mt-3 rounded-xl bg-white/15 px-3 py-2 text-xs">
            {learning.length
              ? `Teď nic nečeká. Další věta se vrátí ${nextDue ? when(nextDue.due) : 'brzy'}.`
              : 'Zatím tu nic není. Když v jakémkoli cvičení uděláš chybu, věta se sem uloží a vrátí se ti zítra, pak za 2, 4, 8, 16 a 35 dní.'}
          </div>
        )}
      </div>

      {due.length === 0 && learning.length > 0 && (
        <Btn className="h-11 w-full text-sm" onClick={() => setRun(start(true))}>
          <Repeat className="size-4" /> Procvičit nejslabší věty navíc
        </Btn>
      )}

      <Card className="space-y-2 text-sm leading-snug">
        <div className="font-bold">Proč to funguje</div>
        <p className="text-muted">
          Nejlíp si věc zapamatuješ, když si ji <b className="text-fg">vybavíš z hlavy</b> (ne jen přečteš), a to <b className="text-fg">s rozestupy</b>: zítra, za pár dní, za týden… Každé
          vybavení těsně před zapomenutím paměť posílí. Proto se tu vrací přesně to, co ti nešlo, a promíchané ze všech cvičení, aby ses učil poznat, co kam patří.
        </p>
        <div className="flex gap-1">
          {INTERVALS.slice(1).map((d, k) => (
            <div key={k} className="flex-1 text-center">
              <div className={cx('h-1.5 rounded-full', k < 2 ? 'bg-fuchsia-500' : k < 4 ? 'bg-violet-500' : 'bg-emerald-500')} />
              <div className="mt-1 text-[10px] text-muted">{d} d</div>
            </div>
          ))}
        </div>
      </Card>

      {bySrc.length > 0 && (
        <section>
          <Label className="mb-2">Odkud tvoje chyby jsou</Label>
          <div className="flex flex-wrap gap-1.5">
            {bySrc.map(([src, n]) => (
              <span key={src} className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-semibold">
                {src} · {n}
              </span>
            ))}
          </div>
        </section>
      )}

      <Btn variant="ghost" className="w-full text-xs" onClick={() => navigate('method')}>
        Jak se s Ajnou učit nejefektivněji
      </Btn>
    </div>
  );
}

function when(iso: string) {
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  return d <= 0 ? 'ještě dnes' : d === 1 ? 'zítra' : `za ${d} dní`;
}

function Play({ ids, extra, onBack, onAgain }: { ids: string[]; extra: boolean; onBack: () => void; onAgain: () => void }) {
  const all = useStore((s) => s.review);
  const { mode, toggle } = useInputMode();
  // queue of ids; a missed sentence comes back once more at the end of the round
  const [queue, setQueue] = useState(ids);
  const [i, setI] = useState(0);
  const [firstMiss, setFirstMiss] = useState<Record<string, boolean>>({});
  const [res, setRes] = useState<{ ok: boolean; said: string; target: string; own?: boolean } | null>(null);
  const [score, setScore] = useState(0);
  const [xp, setXp] = useState(0);
  const [end, setEnd] = useState<{ best: boolean } | null>(null);
  const byId = useMemo(() => new Map(all.map((r) => [r.id, r])), [all]);
  const it = byId.get(queue[i]);
  const again = i >= ids.length; // second try at the end of the round

  const grade = (ok: boolean) => {
    if (!it) return;
    if (!again) {
      if (ok) setScore((s) => s + 1);
      // extra practice outside the schedule only counts misses
      if (!extra || !ok) gradeReview(it.id, ok);
      if (!ok) {
        setFirstMiss((m) => ({ ...m, [it.id]: true }));
        setQueue((q) => [...q, it.id]);
      }
    }
    const gain = ok ? (again ? 1 : 4) : 0;
    setXp((x) => x + gain);
    recordActivity('review', gain);
  };

  const submit = (said: string) => {
    if (!it) return;
    const r = checkAny(it.en, said);
    setRes({ ...r, said });
    if (r.ok) sfx.correct(1);
    else sfx.wrong();
    grade(r.ok);
  };
  const own = () => {
    if (!res || res.ok || !it) return;
    setRes({ ...res, ok: true, own: true });
    if (!again) {
      // undo the miss
      setQueue((q) => q.slice(0, -1));
      setFirstMiss((m) => ({ ...m, [it.id]: false }));
      setScore((s) => s + 1);
      if (!extra) gradeReview(it.id, true);
    }
    setXp((x) => x + 3);
  };
  const next = () => {
    setRes(null);
    if (i + 1 >= queue.length) setEnd({ best: recordGame('review', score, ids.length) });
    else setI(i + 1);
  };

  if (end || !it)
    return (
      <div>
        <GameHeader title="Chytré opakování" i={ids.length} total={ids.length} combo={0} onBack={onBack} />
        <GameEnd score={score} total={ids.length} xp={xp} best={end?.best} icon="cards" tone="violet" extra="napoprvé z hlavy" onAgain={onAgain} onContinue={onBack}>
          <Card className="mb-3 text-left text-sm leading-snug">
            {Object.values(firstMiss).some(Boolean)
              ? 'Věty, které ti dnes nešly, se vrátí zítra. Ty, co šly, až za delší dobu.'
              : 'Všechno z hlavy! Tyhle věty se ti vrátí až za delší dobu.'}
          </Card>
        </GameEnd>
      </div>
    );

  const total = queue.length;
  return (
    <div className="space-y-3">
      <GameHeader title="Chytré opakování" subtitle={`${it.src}${again ? ' · ještě jednou' : ''} · ${xp} XP`} i={i} total={total} combo={0} onBack={onBack} />
      <Card className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label>{TASK[it.kind]}</Label>
          {toggle}
        </div>
        <div data-cz className={cx('text-xl font-bold leading-snug', it.kind === 'fix' && 'text-red-500 line-through decoration-red-500/40')}>
          {it.prompt}
        </div>
        {it.hint && <div className="text-xs text-muted">{it.hint}</div>}
        <div className="flex gap-1">
          {Array.from({ length: MASTER_BOX - 1 }, (_, k) => (
            <span key={k} className={cx('h-1 flex-1 rounded-full', k < it.box ? 'bg-emerald-500' : 'bg-surface-3')} />
          ))}
        </div>
      </Card>

      {!res ? (
        <AnswerBox
          mode={mode}
          onSubmit={submit}
          resetKey={`${i}-${mode}`}
          placeholder={it.kind === 'gap' ? 'Chybějící slovo…' : 'Napiš celou větu anglicky…'}
          hint="Ťukni na mikrofon a řekni to anglicky"
        />
      ) : (
        <div className="space-y-3 animate-up">
          <Card className={cx('space-y-1.5', res.ok ? 'border-emerald-500/50 bg-emerald-500/6' : 'border-red-500/40 bg-red-500/5')}>
            <div className={cx('flex items-center gap-1.5 text-sm font-bold', res.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500')}>
              {res.ok ? <Check className="size-4" /> : <X className="size-4" />}
              {res.ok ? (res.own ? 'Uznáno' : 'Správně!') : again ? 'Ještě ne, zítra to přijde znovu' : 'Ještě ne, na konci kola to zkusíš znovu'}
            </div>
            {!res.ok && (
              <div className="text-xs">
                {mode === 'speak' ? 'Mikrofon slyšel' : 'Napsal jsi'}: <span className="text-muted">„{res.said}“</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <div className="flex-1 text-[15px] font-semibold">{it.kind === 'gap' ? it.prompt.replace(/_+/, res.target) : res.target}</div>
              <SpeakButton text={it.kind === 'gap' ? it.prompt.replace(/_+/, res.target) : res.target} compact />
            </div>
            {it.why && <div className="text-xs leading-snug text-muted">{it.why}</div>}
          </Card>
          <div className="flex gap-2">
            {!res.ok && (
              <Btn className="flex-1 text-xs" onClick={own}>
                <Check className="size-4" /> Měl jsem to dobře
              </Btn>
            )}
            <Btn variant="primary" className="h-12 flex-1" onClick={next}>
              {i + 1 >= queue.length ? 'Výsledek' : 'Další'} <ChevronRight className="size-4" />
            </Btn>
          </div>
          {res.ok && it.box >= 1 && (
            <button
              onClick={() => {
                removeReview(it.id);
                next();
              }}
              className="mx-auto flex items-center gap-1 text-[11px] text-muted"
            >
              <Trash2 className="size-3" /> Tohle už umím, nezobrazovat
            </button>
          )}
        </div>
      )}
    </div>
  );
}
