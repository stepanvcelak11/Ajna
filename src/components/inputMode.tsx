import { Keyboard, Mic } from 'lucide-react';
import { useState } from 'react';
import type { InputMode } from './answer';
import { cx } from './ui';
import { canTranscribe } from '../lib/llm';
import { sttSupported } from '../lib/speech';
import { useOnline } from '../lib/ui';

const MODE = 'ajna-steps-mode';

/** Write or speak: a remembered choice plus a small toggle (speaking only where it works). */
export function useInputMode() {
  const online = useOnline();
  const canSpeak = sttSupported || (online && canTranscribe());
  const [mode, setMode] = useState<InputMode>(() => (localStorage.getItem(MODE) === 'speak' ? 'speak' : 'write'));
  const pick = (m: InputMode) => {
    setMode(m);
    try {
      localStorage.setItem(MODE, m);
    } catch {
      /* optional */
    }
  };
  const real: InputMode = mode === 'speak' && canSpeak ? 'speak' : 'write';
  const toggle = canSpeak ? (
    <div className="flex rounded-full border border-line bg-surface p-0.5 text-[11px] font-semibold">
      {(
        [
          ['write', Keyboard, 'Psát'],
          ['speak', Mic, 'Mluvit'],
        ] as const
      ).map(([m, Ico, name]) => (
        <button key={m} onClick={() => pick(m)} className={cx('flex items-center gap-1 rounded-full px-2.5 py-1', real === m ? 'bg-accent text-white' : 'text-muted')}>
          <Ico className="size-3.5" /> {name}
        </button>
      ))}
    </div>
  ) : null;
  return { mode: real, toggle };
}

