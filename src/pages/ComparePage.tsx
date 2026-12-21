import { Fragment, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { TopBar } from '../components';
import { brewAbv, brewEfficiency, estimateIbu, latestGravity, originalGravity } from '../calc';
import { date, num, stars } from '../format';
import { topStars } from '../recipe';
import type { Brew } from '../types';

type Row = { label: string; a: string; b: string; group?: string };

function rows(A: Brew, B: Brew): Row[] {
  const out: Row[] = [];
  const add = (label: string, fa: (x: Brew) => string, group?: string) => out.push({ label, a: fa(A), b: fa(B), group });
  const n = (v: number | null | undefined, d = 1, u = '') => (v == null ? '–' : `${num(v, d)}${u}`);
  add('Dato', (x) => date(x.date));
  add('Volum', (x) => n(x.recipe.batchLiters, 1, ' L'));
  add('OG', (x) => n(originalGravity(x.gravity), 0));
  add('FG', (x) => n(latestGravity(x.gravity), 0));
  add('ABV', (x) => n(brewAbv(x), 1, ' %'));
  add('Est. IBU', (x) => n(estimateIbu(x.recipe, originalGravity(x.gravity)), 0));
  add('Effektivitet', (x) => { const e = brewEfficiency(x); return e == null ? '–' : `${num(e * 100, 0)} %`; });
  add('Beste vurdering', (x) => (topStars(x) ? stars(topStars(x)) : '–'));

  const maltNames = [...new Set([...A.recipe.malts, ...B.recipe.malts].map((m) => m.name))];
  for (const name of maltNames) {
    add(name || 'Malt', (x) => { const m = x.recipe.malts.find((y) => y.name === name); return m ? `${num(m.kg, 3)} kg` : '–'; }, 'Malt');
  }
  const hopKey = (h: { name: string; minutes: number }) => `${h.minutes} min ${h.name}`;
  const hopKeys = [...new Set([...A.recipe.hops, ...B.recipe.hops].map(hopKey))].sort((p, q) => parseInt(q) - parseInt(p));
  for (const k of hopKeys) {
    add(k, (x) => { const h = x.recipe.hops.find((y) => hopKey(y) === k); return h ? `${num(h.grams, 1)} g${h.alpha != null ? ` · ${num(h.alpha, 1)} %` : ''}` : '–'; }, 'Humle');
  }
  const dryKeys = [...new Set([...A.recipe.dryHops, ...B.recipe.dryHops].map((d) => `Dag ${d.day} ${d.name}`))];
  for (const k of dryKeys) {
    add(k, (x) => { const d = x.recipe.dryHops.find((y) => `Dag ${y.day} ${y.name}` === k); return d ? `${num(d.grams, 1)} g` : '–'; }, 'Tørrhumle');
  }
  add('Gjær', (x) => x.recipe.yeast || '–', 'Prosess');
  add('Mesk', (x) => `${n(x.recipe.mashTemp, 1, ' °C')} · ${n(x.recipe.mashMinutes, 0, ' min')}`, 'Prosess');
  add('Skylling', (x) => `${n(x.recipe.spargeTemp, 1, ' °C')} · ${n(x.recipe.spargeMinutes, 0, ' min')}`, 'Prosess');
  add('Vann mesk/skyll', (x) => `${n(x.recipe.mashWater)} / ${n(x.recipe.spargeWater)} L`, 'Prosess');
  add('Gjæring', (x) => `${n(x.recipe.fermTemp, 1, ' °C')} · ${n(x.recipe.fermDays, 0, ' d')}`, 'Prosess');
  add('Priming', (x) => n(x.recipe.primingGramsPerLiter, 1, ' g/L'), 'Prosess');
  add('Avvik', (x) => x.log.filter((l) => l.note).map((l) => `${l.label}: ${l.note}`).join('; ') || '–', 'Prosess');
  return out;
}

export function ComparePage() {
  const { beerId = '' } = useParams();
  const beer = useLiveQuery(() => db.beers.get(beerId), [beerId]);
  const brews = useLiveQuery(() => db.brews.where('beerId').equals(beerId).filter((b) => !b.deleted).sortBy('number'), [beerId]) ?? [];
  const [aId, setA] = useState<string | null>(null);
  const [bId, setB] = useState<string | null>(null);

  const A = brews.find((x) => x.id === aId) ?? brews[brews.length - 2];
  const B = brews.find((x) => x.id === bId) ?? brews[brews.length - 1];

  return (
    <>
      <TopBar title="Sammenlign" sub={beer?.name} />
      <main>
        {brews.length < 2 || !A || !B ? (
          <div className="empty">Du trenger minst to brygg for å sammenligne.</div>
        ) : (
          <>
            <div className="grid2">
              <label className="field">
                Brygg A
                <select value={A.id} onChange={(e) => setA(e.target.value)}>
                  {brews.map((x) => <option key={x.id} value={x.id}>Nr {x.number} ({date(x.date)})</option>)}
                </select>
              </label>
              <label className="field">
                Brygg B
                <select value={B.id} onChange={(e) => setB(e.target.value)}>
                  {brews.map((x) => <option key={x.id} value={x.id}>Nr {x.number} ({date(x.date)})</option>)}
                </select>
              </label>
            </div>
            <div className="meta">Endrede verdier er markert.</div>
            <div className="card scrollx" style={{ padding: 0 }}>
              <table className="tbl">
                <thead>
                  <tr style={{ background: 'var(--ink)' }}>
                    <th style={{ color: '#fff8ee', padding: '10px 12px' }} />
                    <th style={{ color: '#fff8ee', padding: '10px 12px' }}>Nr {A.number}</th>
                    <th style={{ color: '#fff8ee', padding: '10px 12px' }}>Nr {B.number}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows(A, B).map((r, i, all) => (
                    <Fragment key={`${r.group}-${r.label}`}>
                      {r.group && r.group !== all[i - 1]?.group && (
                        <tr><td colSpan={3} style={{ padding: '10px 12px 4px', fontWeight: 700, fontSize: 13 }}>{r.group}</td></tr>
                      )}
                      <tr className={r.a !== r.b ? 'changed' : ''}>
                        <td style={{ padding: '8px 12px', color: 'var(--muted)' }}>{r.label}</td>
                        <td style={{ padding: '8px 12px' }}>{r.a}</td>
                        <td className="b" style={{ padding: '8px 12px' }}>{r.b}</td>
                      </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
    </>
  );
}
