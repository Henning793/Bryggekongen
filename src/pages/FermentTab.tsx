import { useEffect, useState } from 'react';
import { Icon, ICONS, NumField } from '../components';
import { addDays, brewAbv, originalGravity, primingSugarGrams } from '../calc';
import { askNotificationPermission, downloadIcs, notify } from '../alerts';
import { date, num, parseNum, today, uid } from '../format';
import type { Brew, GravityKind } from '../types';
import type { UpdateBrew } from './BrewPage';

const LABELS: [string, GravityKind][] = [
  ['Før kok', 'SG'],
  ['Etter kok', 'OG'],
  ['Tørrhumling', 'SG'],
  ['Underveis', 'SG'],
  ['Tapping', 'FG'],
];

export function reminders(b: Brew) {
  if (!b.date) return []; // ukjent bryggedato gir ingen påminnelser
  const out = b.recipe.dryHops.map((d) => ({
    key: `dry-${d.day}-${d.name}`,
    date: addDays(b.date, d.day),
    title: `Tørrhumling: ${d.name} ${num(d.grams, 1)} g`,
  }));
  if (b.recipe.fermDays) out.push({ key: 'bottle', date: addDays(b.date, b.recipe.fermDays), title: 'Tapping' });
  return out.sort((a, c) => a.date.localeCompare(c.date));
}

export function FermentTab({ brew, beerName, update }: { brew: Brew; beerName: string; update: UpdateBrew }) {
  const [label, setLabel] = useState('Etter kok');
  const [kind, setKind] = useState<GravityKind>('OG');
  const [value, setValue] = useState('');
  const [when, setWhen] = useState(today());
  const a = brewAbv(brew);
  const og = originalGravity(brew.gravity);
  const rem = reminders(brew);
  const liters = brew.bottledLiters ?? brew.recipe.batchLiters;
  const gpl = brew.recipe.primingGramsPerLiter ?? 6;

  // Varsel når appen åpnes på eller etter en påminnelsesdag (én gang per påminnelse).
  useEffect(() => {
    const t = today();
    for (const r of rem) {
      const k = `bk-reminded-${brew.id}-${r.key}`;
      if (r.date <= t && !localStorage.getItem(k) && !brew.log.find((l) => l.step.startsWith(r.key === 'bottle' ? 'bottle' : 'dry') && l.at)) {
        localStorage.setItem(k, '1');
        void notify(`${beerName} Nr ${brew.number}`, `${r.title} (${date(r.date)})`, k);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brew.id]);

  async function add() {
    let v = parseNum(value);
    if (v == null) return;
    if (v < 2) v = Math.round(v * 1000); // 1,056 → 1056
    setValue('');
    await update((b) => ({ ...b, gravity: [...b.gravity, { id: uid(), date: when, label, kind, value: v! }].sort((x, y) => x.date.localeCompare(y.date)) }));
  }

  return (
    <>
      <section className="card">
        <h2>
          <span>Målinger</span>
          <span style={{ fontSize: 22, color: 'var(--accent)' }}>{a != null ? `${num(a, 1)} % ABV` : og ? `OG ${og}` : ''}</span>
        </h2>
        {brew.gravity.length > 0 ? (
          <table className="tbl">
            <thead><tr><th>Dato</th><th>Når</th><th>Type</th><th className="num">Verdi</th><th /></tr></thead>
            <tbody>
              {brew.gravity.map((g) => (
                <tr key={g.id}>
                  <td>{date(g.date).slice(0, 5)}</td>
                  <td>{g.label}</td>
                  <td style={{ fontWeight: 600 }}>{g.kind}</td>
                  <td className="num" style={{ fontWeight: 600 }}>{g.value}</td>
                  <td style={{ width: 44 }}>
                    <button className="iconbtn" aria-label={`Slett måling ${g.value}`} onClick={() => confirm('Slette målingen?') && update((b) => ({ ...b, gravity: b.gravity.filter((x) => x.id !== g.id) }))}>
                      <Icon d={ICONS.trash} size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="meta">Ingen målinger ennå.</div>
        )}
        <div className="grid2" style={{ marginTop: 10 }}>
          <label className="field">
            Når
            <select value={label} onChange={(e) => { setLabel(e.target.value); setKind(LABELS.find((l) => l[0] === e.target.value)![1]); }}>
              {LABELS.map(([l]) => <option key={l}>{l}</option>)}
            </select>
          </label>
          <label className="field">
            Type
            <select value={kind} onChange={(e) => setKind(e.target.value as GravityKind)}>
              <option>OG</option><option>SG</option><option>FG</option>
            </select>
          </label>
          <label className="field">
            Dato
            <input type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
          <label className="field">
            Verdi (f.eks. 1056)
            <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          </label>
        </div>
        <button className="btn small" style={{ width: '100%', marginTop: 10 }} onClick={add} disabled={!value.trim()}>+ Legg til måling</button>
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2><span>Påminnelser</span></h2>
        {rem.length === 0 && <div className="meta">Legg inn tørrhumling og dager til tapping i oppskriften.</div>}
        {rem.map((r) => (
          <div key={r.key} className="row" style={{ fontSize: 14 }}>
            <span className="syncdot" style={{ background: r.date <= today() ? 'var(--amber)' : 'var(--input)' }} />
            <span className="grow">{r.title}</span>
            <span style={{ fontWeight: 600 }}>{date(r.date)}</span>
          </div>
        ))}
        {rem.length > 0 && (
          <div className="row">
            <button className="btn outline small grow" onClick={() => downloadIcs(`${beerName}-nr${brew.number}.ics`, rem.map((r) => ({ date: r.date, title: `${beerName}: ${r.title}`, description: `Brygg Nr ${brew.number}, brygget ${date(brew.date)}` })))}>
              Legg i kalenderen
            </button>
            <button className="btn outline small grow" onClick={async () => { if (await askNotificationPermission()) void notify('Varsler er på', 'Du får varsel når du åpner appen på en påminnelsesdag.'); }}>
              Slå på varsler
            </button>
          </div>
        )}
        <div className="meta">Kalenderen varsler selv om appen er lukket.</div>
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2><span>Primingkalkulator</span></h2>
        <div className="grid2">
          <NumField label="Volum til flasking" unit="L" value={liters} onChange={(v) => update((b) => ({ ...b, bottledLiters: v }))} />
          <NumField label="Sukker" unit="g/L" value={gpl} onChange={(v) => update((b) => ({ ...b, recipe: { ...b.recipe, primingGramsPerLiter: v } }))} />
        </div>
        <div className="banner warn" style={{ fontSize: 15 }}>
          Tilsett <b>{num(primingSugarGrams(gpl, liters), 0)} g sukker</b>
        </div>
      </section>
    </>
  );
}
