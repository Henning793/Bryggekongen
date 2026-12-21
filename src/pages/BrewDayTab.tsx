import { useEffect, useRef, useState } from 'react';
import { Icon, ICONS } from '../components';
import { askNotificationPermission, beep, keepAwake, notify, unlockAudio } from '../alerts';
import { clock, time } from '../format';
import { buildSteps, mergedLog } from '../recipe';
import type { Brew, LogEntry } from '../types';
import type { UpdateBrew } from './BrewPage';

const WARN_SECONDS = 5 * 60;

interface TimerState {
  /** Når timeren sist ble startet (ms), eller null hvis pauset. */
  runningSince: number | null;
  /** Sekunder igjen da timeren sist ble startet eller pauset. */
  leftAt: number;
  /** Varsler som allerede er gitt, så de ikke gjentas. */
  fired: string[];
}

const key = (id: string) => `bk-timer-${id}`;
function loadTimer(id: string, boilMinutes: number): TimerState {
  try {
    const raw = localStorage.getItem(key(id));
    if (raw) return JSON.parse(raw) as TimerState;
  } catch {
    /* ignorer */
  }
  return { runningSince: null, leftAt: boilMinutes * 60, fired: [] };
}
const leftNow = (t: TimerState) => (t.runningSince == null ? t.leftAt : Math.max(0, t.leftAt - (Date.now() - t.runningSince) / 1000));

export function BrewDayTab({ brew, update }: { brew: Brew; update: UpdateBrew }) {
  const steps = mergedLog(brew.recipe, brew.log);
  const boilSteps = buildSteps(brew.recipe).filter((s) => s.boilMinute != null);
  const [timer, setTimer] = useState<TimerState>(() => loadTimer(brew.id, brew.recipe.boilMinutes));
  const [, tick] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [alarmText, setAlarmText] = useState('');
  const timerRef = useRef(timer);
  timerRef.current = timer;

  const persist = (t: TimerState) => {
    setTimer(t);
    localStorage.setItem(key(brew.id), JSON.stringify(t));
  };

  const left = leftNow(timer);
  const running = timer.runningSince != null;

  // Hvert sekund: oppdater klokka og sjekk om det er tid for et varsel.
  useEffect(() => {
    if (!running) return;
    void keepAwake(true);
    const iv = setInterval(() => {
      const t = timerRef.current;
      const l = leftNow(t);
      const fire: { id: string; title: string; body: string }[] = [];
      for (const s of boilSteps) {
        const at = s.boilMinute! * 60;
        if (l <= at + WARN_SECONDS && l > at && at + WARN_SECONDS < brew.recipe.boilMinutes * 60 && !t.fired.includes(`warn-${s.step}`)) {
          fire.push({ id: `warn-${s.step}`, title: `Om ${Math.ceil((l - at) / 60)} min: ${s.label}`, body: 'Gjør klar tilsetningen.' });
        }
        if (l <= at && !t.fired.includes(`now-${s.step}`)) {
          fire.push({ id: `now-${s.step}`, title: `Nå: ${s.label}`, body: s.plan });
        }
      }
      if (l <= 0 && !t.fired.includes('end')) fire.push({ id: 'end', title: 'Koket er ferdig', body: 'Slå av varmen og start kjøling.' });
      if (fire.length) {
        const next = { ...t, fired: [...t.fired, ...fire.map((f) => f.id)] };
        if (l <= 0) {
          next.runningSince = null;
          next.leftAt = 0;
        }
        persist(next);
        const f = fire[fire.length - 1];
        setAlarmText(f.title);
        beep(f.id.startsWith('now') || f.id === 'end' ? 4 : 2);
        void notify(f.title, f.body, f.id);
      }
      tick((n) => n + 1);
    }, 1000);
    return () => {
      clearInterval(iv);
      void keepAwake(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, brew.id, JSON.stringify(boilSteps)]);

  const upcoming = boilSteps.filter((s) => s.boilMinute! * 60 < left).sort((a, b) => b.boilMinute! - a.boilMinute!)[0];

  function setEntry(step: string, label: string, patch: Partial<LogEntry>) {
    return update((b) => {
      const exists = b.log.find((l) => l.step === step);
      const log = exists
        ? b.log.map((l) => (l.step === step ? { ...l, ...patch } : l))
        : [...b.log, { step, label, at: null, note: '', ...patch }];
      return { ...b, log };
    });
  }

  async function toggleTimer() {
    unlockAudio();
    if (running) {
      persist({ ...timer, runningSince: null, leftAt: left });
      return;
    }
    void askNotificationPermission();
    const starting = timer.leftAt === brew.recipe.boilMinutes * 60;
    // 60-minutters humle (lik koketiden) skal i med en gang: marker den som varslet ved start.
    const atStart = starting ? boilSteps.filter((s) => s.boilMinute! >= brew.recipe.boilMinutes).map((s) => `now-${s.step}`) : [];
    persist({ ...timer, runningSince: Date.now(), fired: [...timer.fired, ...atStart] });
    if (starting) {
      const boil = steps.find((s) => s.step === 'boil');
      if (boil && !boil.at) await setEntry('boil', boil.label, { at: new Date().toISOString() });
      if (atStart.length) setAlarmText(`Nå: ${boilSteps.filter((s) => s.boilMinute! >= brew.recipe.boilMinutes).map((s) => s.label).join(', ')}`);
    }
  }

  function resetTimer() {
    if (!confirm('Nullstille koketimeren?')) return;
    persist({ runningSince: null, leftAt: brew.recipe.boilMinutes * 60, fired: [] });
    setAlarmText('');
  }

  function adjust(sec: number) {
    const l = Math.max(0, Math.min(brew.recipe.boilMinutes * 60, left + sec));
    persist({ ...timer, leftAt: l, runningSince: running ? Date.now() : null });
  }

  async function tapStep(s: (typeof steps)[number]) {
    if (s.at) {
      if (!confirm(`Fjerne tidspunktet for «${s.label}»?`)) return;
      await setEntry(s.step, s.label, { at: null });
    } else {
      await setEntry(s.step, s.label, { at: new Date().toISOString() });
    }
  }

  const untilNext = upcoming ? left - upcoming.boilMinute! * 60 : 0;

  return (
    <>
      <section className="timer" aria-label="Koketimer">
        <div className="row" style={{ justifyContent: 'space-between', fontSize: 13, color: '#e8d6be' }}>
          <span>Koketimer · {brew.recipe.boilMinutes} min</span>
          <span>{upcoming ? `Neste: ${upcoming.label} om ${clock(untilNext)}` : left > 0 ? 'Ingen flere tilsetninger' : ''}</span>
        </div>
        <div className="clock" role="timer" aria-live="off">{clock(left)}</div>
        {alarmText && <div className="alarm" role="alert">{alarmText}</div>}
        <div className="row">
          <button className="btn grow" onClick={toggleTimer} disabled={left <= 0}>
            {running ? 'Pause' : timer.leftAt === brew.recipe.boilMinutes * 60 ? 'Start kok' : 'Fortsett'}
          </button>
          <button className="btn outline small" onClick={() => adjust(-60)} aria-label="Ett minutt fram">−1 min</button>
          <button className="btn outline small" onClick={() => adjust(60)} aria-label="Ett minutt tilbake">+1 min</button>
        </div>
        {(running || timer.leftAt !== brew.recipe.boilMinutes * 60) && (
          <button className="btn outline small" onClick={resetTimer}>Nullstill</button>
        )}
      </section>
      <div className="meta">
        Trykk på et steg når du gjør det, så lagres klokkeslettet. Blyanten er for avvik, f.eks. «brukte Amarillo 48 g i stedet for Simcoe». Skjermen holdes våken mens timeren går.
      </div>
      {steps.map((s) => (
        <div key={s.step} className="step">
          <div className="row" style={{ gap: 6 }}>
            <button className={`tap ${s.at ? 'done' : ''}`} onClick={() => tapStep(s)}>
              <span className="box" aria-hidden="true">{s.at ? '✓' : ''}</span>
              <span className="grow">
                <span className="lbl">{s.label}</span>
                {s.plan && <span className="plan">{s.plan}</span>}
              </span>
              {s.at && <span className="t">kl {time(s.at)}</span>}
            </button>
            <button className="notebtn" aria-label={`Notat om avvik for ${s.label}`} onClick={() => setEditing(editing === s.step ? null : s.step)}>
              <Icon d={ICONS.pen} size={20} />
            </button>
          </div>
          {s.note && editing !== s.step && <div className="note">Avvik: {s.note}</div>}
          {editing === s.step && (
            <label className="field" style={{ padding: '0 4px 4px' }}>
              Notat om avvik
              <input
                autoFocus
                defaultValue={s.note}
                placeholder="F.eks. brukte Amarillo 48 g i stedet for Simcoe"
                onBlur={(e) => {
                  void setEntry(s.step, s.label, { note: e.target.value.trim() });
                  setEditing(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            </label>
          )}
        </div>
      ))}
    </>
  );
}
