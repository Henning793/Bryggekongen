import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSyncState, subscribeSync } from './sync';
import { num, parseNum } from './format';

export function Icon({ d, size = 22 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
export const ICONS = {
  back: 'M15 5l-7 7 7 7',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 8.5h.01',
  file: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h6M9 17h6',
  pen: 'M4 20h4L19 9l-4-4L4 16z',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.6 15H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 9.7 4.4V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.3',
  search: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12M20 20l-4.5-4.5',
  plus: 'M12 5v14M5 12h14',
  crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
};

const SYNC_LABEL: Record<string, [string, string]> = {
  local: ['#c9b79e', 'Kun lokalt'],
  'signed-out': ['#c9b79e', 'Ikke logget inn'],
  offline: ['#e9a24a', 'Uten nett – lagres lokalt'],
  syncing: ['#e9a24a', 'Synker …'],
  synced: ['#7cc47c', 'Synket'],
  error: ['#e0645a', 'Synkfeil'],
};

export function TopBar({ title, sub, back = true, right }: { title: string; sub?: string; back?: boolean; right?: ReactNode }) {
  const nav = useNavigate();
  const sync = useSyncExternalStore(subscribeSync, getSyncState);
  const [color, label] = SYNC_LABEL[sync.state];
  return (
    <header className="topbar">
      {back && (
        <button className="iconbtn" aria-label="Tilbake" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))}>
          <Icon d={ICONS.back} />
        </button>
      )}
      <div className="titles">
        <h1>{title}</h1>
        <div className="sub">
          <span className="syncdot" style={{ background: color }} title={label} /> {sub ?? label}
        </div>
      </div>
      {right}
    </header>
  );
}

export function useSync() {
  return useSyncExternalStore(subscribeSync, getSyncState);
}

/** Tallfelt som godtar komma og lagrer når feltet forlates. */
export function NumField({ label, value, onChange, unit, decimals = 2, className }: {
  label?: string; value: number | null; onChange: (v: number | null) => void; unit?: string; decimals?: number; className?: string;
}) {
  const [text, setText] = useState(value == null ? '' : num(value, decimals).replace(/\s/g, ''));
  useEffect(() => {
    setText(value == null ? '' : num(value, decimals).replace(/\s/g, ''));
  }, [value, decimals]);
  const input = (
    <input
      inputMode="decimal"
      value={text}
      aria-label={label ? undefined : unit}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => onChange(parseNum(text))}
      className={label ? undefined : 'inp'}
    />
  );
  if (!label) return input;
  return (
    <label className={`field ${className ?? ''}`}>
      {label}
      {unit ? ` (${unit})` : ''}
      {input}
    </label>
  );
}

export function TextField({ label, value, onChange, placeholder, multiline }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; multiline?: boolean;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="field">
      {label}
      {multiline ? (
        <textarea value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} onBlur={() => text !== value && onChange(text)} />
      ) : (
        <input value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} onBlur={() => text !== value && onChange(text)} />
      )}
    </label>
  );
}

export function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="starpick" role="radiogroup" aria-label="Stjerner">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} role="radio" aria-checked={value === n} aria-label={`${n} stjerner`} className={n <= value ? 'on' : ''} onClick={() => onChange(n)}>
          ★
        </button>
      ))}
    </div>
  );
}
