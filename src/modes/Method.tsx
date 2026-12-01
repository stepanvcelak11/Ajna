import { ChevronRight, ExternalLink } from 'lucide-react';
import { Icon, type IconName, type Tone, IconTile } from '../components/icons';
import { Card, Label, ModeHeader, cx } from '../components/ui';
import { navigate, type Route } from '../lib/router';

// What research on language learning says works best, and where each idea lives in the app.
const PRINCIPLES: { icon: IconName; tone: Tone; title: string; text: string; try: [Route, string][] }[] = [
  {
    icon: 'bulb',
    tone: 'violet',
    title: 'Vybavuj si z hlavy, nečti jen',
    text: 'Paměť nejvíc posílí, když si věc musíš sám vybavit: napsat nebo říct větu bez nápovědy. Opakované čtení nebo ťukání správné možnosti je slabší. Proto Ajna skoro všude chce, ať větu napíšeš nebo řekneš celou.',
    try: [
      ['review', 'Chytré opakování'],
      ['tense-steps', 'Schody časů'],
    ],
  },
  {
    icon: 'cards',
    tone: 'pink',
    title: 'Opakuj s rozestupy',
    text: 'Místo jednoho dlouhého učení je lepší krátce opakovat zítra, za pár dní, za týden… Každá chyba z jakéhokoli cvičení se ti sama vrátí v Chytrém opakování (1 → 2 → 4 → 8 → 16 → 35 dní), slovíčka v kartičkách.',
    try: [
      ['review', 'Chytré opakování'],
      ['vocab-review', 'Slovíčka'],
    ],
  },
  {
    icon: 'layers',
    tone: 'sky',
    title: 'Míchej, co se plete',
    text: 'Když trénuješ jen jeden čas, víš předem, co použít. Ve skutečném hovoru musíš poznat, který čas sedí. Studie ukazují, že míchání (interleaving) pomáhá hlavně u gramatiky a časů. Nejdřív se čas nauč na Schodech, pak ho míchej.',
    try: [
      ['tense-drill', 'Mix časů'],
      ['traps', 'Chytáky'],
    ],
  },
  {
    icon: 'chat',
    tone: 'emerald',
    title: 'Hodně srozumitelné angličtiny',
    text: 'Jazyk se z velké části učíš tím, že mu rozumíš: poslech a čtení textů, kterým rozumíš skoro celým (asi 95 % slov). Proto jsou příběhy podle úrovně a u každého slova uvidíš překlad.',
    try: [
      ['stories', 'Příběhy'],
      ['listen', 'Poslech'],
    ],
  },
  {
    icon: 'mic',
    tone: 'rose',
    title: 'Mluv, i když to nejde dokonale',
    text: 'Porozumění samo nestačí. Až když musíš něco říct, zjistíš, co ti chybí (Swainova hypotéza výstupu). Nejvíc pomáhá mluvení s okamžitou opravou: AI ti větu opraví a chybu uloží k opakování.',
    try: [
      ['drill', 'Překládej nahlas'],
      ['roleplay', 'Scénky'],
    ],
  },
  {
    icon: 'bolt',
    tone: 'amber',
    title: 'Plynulost: totéž rychleji',
    text: 'Plynulost se trénuje na tom, co už umíš. Technika 4/3/2: o stejném tématu mluvíš třikrát a pokaždé máš méně času. Mluvíš pak rychleji, s menším zadrháváním a přesněji. Pomáhá i stínování: posloucháš větu a hned ji opakuješ se stejným rytmem.',
    try: [
      ['fluency', 'Mluv na čas 4/3/2'],
      ['listen', 'Poslech a opakuj (stínování)'],
    ],
  },
  {
    icon: 'target',
    tone: 'orange',
    title: 'Chyby jsou palivo',
    text: 'Chyba, kterou uvidíš opravenou a za pár dní si ji sama zkusíš znovu, se naučí nejlíp. Proto se Ajna chyb nebojí: neschovává je, ale ukládá a vrací. Vždy si nejdřív zkus odpovědět, i když si nejsi jistý.',
    try: [
      ['mistakes', 'Banka chyb'],
      ['review', 'Chytré opakování'],
    ],
  },
  {
    icon: 'flame',
    tone: 'teal',
    title: 'Každý den kousek',
    text: '15–20 minut denně funguje líp než 2 hodiny jednou týdně (to je ta samá síla rozestupů). Dnešní trénink je proto krátký a vyvážený: opakování, nové učivo, poslech a mluvení.',
    try: [['home', 'Dnešní trénink']],
  },
];

const DAY: [string, string, string][] = [
  ['1', 'Opakování (5 min)', 'Chytré opakování chyb a slovíčka. Vždy jako první, dokud je to krátké.'],
  ['2', 'Nové učivo (5 min)', 'Lekce na Cestě nebo jeden schod času.'],
  ['3', 'Poslech a čtení (5 min)', 'Příběh nebo poslech. Hlavně rozumět, neřešit každé slovo.'],
  ['4', 'Mluvení (5 min)', 'Mluv na čas, dialog nebo AI. Nahlas, i s chybami.'],
];

const SOURCES: [string, string][] = [
  ['Ullman & Lovelett (2018): spaced repetition a retrieval practice v jazycích', 'https://eclass-b.uoa.gr/modules/document/file.php/GS391/Artikel%20%26%20Materialien/Linguistik%20und%20Didaktik/Ullmann%20%26%20Lovelett%202018%20declarative%20procedural.pdf'],
  ['Přehled studií slovní zásoby dospělých (Studies in SLA)', 'https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/review-of-laboratory-studies-of-adult-second-language-vocabulary-training/18F0A5D1FFC829CE05931B2EEE83124A'],
  ['Pan a kol.: interleaving u slovesných časů', 'https://sc-pan.github.io/pdf/PRKL_2024.pdf'],
  ['Paul Nation: čtyři pilíře (four strands)', 'https://en.wikipedia.org/wiki/Paul_Nation'],
  ['Merrill Swain: hypotéza výstupu', 'https://en.wikipedia.org/wiki/Merrill_Swain'],
  ['Stínování (shadowing): přehled výzkumu', 'https://journals.sagepub.com/doi/10.1177/0033688218771380'],
];

/** Jak se učit: the research behind the app, in plain Czech. */
export default function Method() {
  return (
    <div className="space-y-5 pb-6">
      <ModeHeader title="Jak se učit nejlíp" subtitle="Co říká výzkum a jak to Ajna používá" />

      <section className="space-y-2">
        <Label>Tvých 20 minut denně</Label>
        <Card className="space-y-2.5">
          {DAY.map(([n, t, d]) => (
            <div key={n} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-accent text-xs font-extrabold text-white">{n}</span>
              <div>
                <div className="text-sm font-bold">{t}</div>
                <div className="text-xs leading-snug text-muted">{d}</div>
              </div>
            </div>
          ))}
          <button onClick={() => navigate('home')} className="flex w-full items-center justify-center gap-1 pt-1 text-xs font-semibold text-accent">
            Na úvodní stránce to máš jako Dnešní trénink <ChevronRight className="size-3.5" />
          </button>
        </Card>
      </section>

      <section className="space-y-2.5">
        <Label>8 pravidel, která fungují</Label>
        {PRINCIPLES.map((p, k) => (
          <Card key={p.title} className="space-y-2">
            <div className="flex items-center gap-3">
              <IconTile name={p.icon} tone={p.tone} size="sm" />
              <div className="text-[15px] font-bold leading-snug">
                {k + 1}. {p.title}
              </div>
            </div>
            <p className="text-sm leading-snug text-muted">{p.text}</p>
            <div className="flex flex-wrap gap-1.5">
              {p.try.map(([r, name]) => (
                <button key={r + name} onClick={() => navigate(r)} className={cx('flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-xs font-semibold')}>
                  <Icon name="sparkle" className="size-3 text-accent" /> {name}
                </button>
              ))}
            </div>
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <Label>Zdroje</Label>
        <Card className="space-y-2 text-xs">
          {SOURCES.map(([t, u]) => (
            <a key={u} href={u} target="_blank" rel="noreferrer" className="flex items-start gap-1.5 text-accent">
              <ExternalLink className="mt-0.5 size-3 shrink-0" /> <span>{t}</span>
            </a>
          ))}
          <div className="pt-1 text-[11px] text-muted">Výzkum se v detailech liší, ale vybavování z hlavy a opakování s rozestupy patří k nejlépe doloženým metodám učení vůbec.</div>
        </Card>
      </section>
    </div>
  );
}
