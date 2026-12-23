import { Check, ChevronRight, GraduationCap, Package, Play, Search, Trash2 } from 'lucide-react';
import { coreCounts } from '../lib/plan';
import { useMemo, useState } from 'react';
import { SpeakButton } from '../components/Speak';
import { Btn, Card, ExampleText, Label, cx } from '../components/ui';
import { STARTER_PACKS } from '../data/starterPacks';
import { TextExtract } from '../components/TextExtract';
import { navigate } from '../lib/router';
import { formatInterval, isDue, newSrs } from '../lib/srs';
import { setState, uid, useStore } from '../lib/store';
import type { VocabCard } from '../lib/types';
import { toast, setUi } from '../lib/ui';

function addPack(id: string) {
  const pack = STARTER_PACKS.find((p) => p.id === id)!;
  setState((s) => {
    const have = new Set(s.vocab.map((v) => v.en.toLowerCase()));
    const now = new Date().toISOString();
    const cards: VocabCard[] = pack.items
      .filter((it) => !have.has(it.en.toLowerCase()))
      .map((it) => ({ ...it, id: uid(), source: 'starter', pack: pack.title, createdAt: now, srs: newSrs() }));
    return { ...s, vocab: [...s.vocab, ...cards], addedPacks: [...new Set([...s.addedPacks, id])] };
  });
  toast(`Přidáno: ${pack.title}`);
}

export default function Vocab() {
  const vocab = useStore((s) => s.vocab);
  const added = useStore((s) => s.addedPacks);
  const level = useStore((s) => s.settings.level);
  const [q, setQ] = useState('');
  const [extractOpen, setExtractOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'due' | 'mine'>('all');
  const due = vocab.filter((v) => isDue(v.srs.dueDate)).length;
  const coreMap = useStore((s) => s.core);
  const cc = coreCounts(coreMap);
  const coreKnow = Object.values(coreMap).filter((p) => p.r === 'know').length;
  const coreLine = cc.due ? `${cc.due} slov čeká na doučení · umíš ${coreKnow}` : Object.keys(coreMap).length ? `Umíš ${coreKnow} z 2000+ · zbývá roztřídit ${cc.unrated}` : '2000 nejčastějších slov: zjisti, která umíš, a douč zbytek';

  const list = useMemo(() => {
    const t = q.toLowerCase();
    return vocab
      .filter((v) => (filter === 'due' ? isDue(v.srs.dueDate) : filter === 'mine' ? v.source !== 'starter' : true))
      .filter((v) => !t || v.en.toLowerCase().includes(t) || v.cz.toLowerCase().includes(t));
  }, [vocab, q, filter]);

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-semibold">Slovíčka</h1>
          <div className="text-xs text-muted">
            {vocab.length} karet · {due} k opakování
          </div>
        </div>
        <div className="flex gap-2">
        <Btn disabled={!vocab.length} onClick={() => navigate('cards')}>
          Kartičky
        </Btn>
        <Btn variant="primary" disabled={!due} onClick={() => navigate('vocab-review')}>
          <Play className="size-4" /> Opakovat {due > 0 && `(${Math.min(due, 20)})`}
        </Btn>
        </div>
      </div>

      <button onClick={() => navigate('core-words')} className="relative flex w-full items-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 p-4 text-left text-white shadow-md active:scale-[0.99]">
        <span className="pointer-events-none absolute -right-6 -top-8 size-28 rounded-full bg-white/15" />
        <GraduationCap className="size-9 shrink-0" />
        <span className="relative min-w-0 flex-1">
          <span className="block font-extrabold">Základní slovní zásoba</span>
          <span className="block text-xs text-white/85">{coreLine}</span>
        </span>
        <ChevronRight className="size-5" />
      </button>

      <div>
        <Label className="mb-2">Balíčky slovíček · nejdřív pro tvou úroveň</Label>
        <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1 snap-x">
          {[...STARTER_PACKS].sort((a, b) => Math.abs(a.level - Math.min(level, 4)) - Math.abs(b.level - Math.min(level, 4)) || a.level - b.level).map((p) => {
            const has = added.includes(p.id);
            const mine = p.level === Math.min(level, 4);
            return (
              <div key={p.id} className={cx('snap-start shrink-0 w-44 rounded-2xl border bg-surface p-3', mine ? 'border-accent/50' : 'border-line')}>
                <div className="flex items-center justify-between">
                  <Package className="size-4 text-accent" />
                  <span
                    className={cx(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                      mine ? 'bg-accent text-white' : 'bg-surface-3 text-muted',
                    )}
                  >
                    {['A1', 'A2', 'B1', 'B2'][p.level - 1]}
                  </span>
                </div>
                <div className="mt-2 text-sm font-medium leading-tight">{p.title}</div>
                <div className="text-[11px] text-muted">
                  {p.cz} · {p.items.length}
                </div>
                <Btn variant={has ? 'ghost' : 'secondary'} className="mt-2 h-8 w-full text-xs" disabled={has} onClick={() => addPack(p.id)}>
                  {has ? (
                    <>
                      <Check className="size-3.5" /> Přidáno
                    </>
                  ) : (
                    'Přidat'
                  )}
                </Btn>
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Hledat…"
              className="w-full h-10 rounded-xl border border-line bg-surface-2 pl-9 pr-3 text-[16px] outline-none focus:border-accent/60"
            />
          </div>
          <Btn variant="secondary" className="h-10 px-3" onClick={() => setUi({ rescueOpen: true })}>
            + Přidat
          </Btn>
          <Btn variant="secondary" className="h-10 px-3" onClick={() => setExtractOpen(true)}>
            Z textu
          </Btn>
        </div>
        <div className="flex gap-1.5">
          {(['all', 'due', 'mine'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cx(
                'rounded-full px-3 py-1 text-xs border',
                filter === f ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted',
              )}
            >
              {f === 'all' ? 'Vše' : f === 'due' ? 'K opakování' : 'Moje uložená'}
            </button>
          ))}
        </div>
      </div>

      <TextExtract open={extractOpen} onClose={() => setExtractOpen(false)} />

      {list.length === 0 ? (
        <Card className="text-center text-sm text-muted py-8">
          {vocab.length ? 'Nic nenalezeno.' : 'Zatím žádná slovíčka. Přidej balíček výše nebo použij „Nevím slovo“.'}
        </Card>
      ) : (
        <div className="space-y-2">
          {list.map((v) => (
            <VocabRow key={v.id} v={v} />
          ))}
        </div>
      )}
    </div>
  );
}

function VocabRow({ v }: { v: VocabCard }) {
  const [open, setOpen] = useState(false);
  const due = isDue(v.srs.dueDate);
  return (
    <Card className="py-3" onClick={() => setOpen((o) => !o)}>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium truncate">{v.en}</span>
            {due && <span className="size-1.5 rounded-full bg-accent shrink-0" />}
          </div>
          <div className="text-xs text-muted truncate">{v.cz}</div>
        </div>
        <span className="text-[10px] text-muted tabular-nums">
          {v.srs.level === 0 && !v.srs.lastReviewed ? 'nové' : `${formatInterval(v.srs.interval)}`}
        </span>
        <SpeakButton text={v.en} compact />
      </div>
      {open && (
        <div className="mt-3 space-y-2 text-sm animate-up" onClick={(e) => e.stopPropagation()}>
          <div className="text-xs text-muted">{v.pos}</div>
          <ExampleText text={v.example} />
          {v.collocation && <div className="text-xs text-muted">{v.collocation}</div>}
          <div className="flex justify-between items-center pt-1">
            <span className="text-[11px] text-muted">
              Další opakování: {new Date(v.srs.dueDate).toLocaleDateString('cs-CZ')} · ease {v.srs.easeFactor.toFixed(2)}
            </span>
            <Btn
              variant="danger"
              className="h-8 px-2.5"
              onClick={() => setState((s) => ({ ...s, vocab: s.vocab.filter((x) => x.id !== v.id) }))}
            >
              <Trash2 className="size-3.5" />
            </Btn>
          </div>
        </div>
      )}
    </Card>
  );
}
