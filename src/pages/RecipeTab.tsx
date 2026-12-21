import { Icon, ICONS, NumField, TextField } from '../components';
import { estimateEbc, estimateIbu, estimateOg, learnedEfficiency, scaleRecipe, totalMaltKg } from '../calc';
import { num, parseNum } from '../format';
import type { Brew, Recipe } from '../types';
import type { UpdateBrew } from './BrewPage';

export function RecipeTab({ brew, siblings, update, onDelete }: { brew: Brew; siblings: Brew[]; update: UpdateBrew; onDelete: () => void }) {
  const r = brew.recipe;
  const eff = learnedEfficiency(siblings);
  const og = estimateOg(r, eff.value);
  const ibu = estimateIbu(r, og);
  const ebc = estimateEbc(r);
  const setR = (fn: (r: Recipe) => Recipe) => update((b) => ({ ...b, recipe: fn(b.recipe) }));

  function scale() {
    const v = parseNum(prompt('Nytt volum i liter', String(r.batchLiters).replace('.', ',')) ?? '');
    if (v && v > 0) setR((x) => scaleRecipe(x, v));
  }

  return (
    <>
      <div className="stats">
        <div className="stat"><div className="k">Est. OG</div><div className="v">{og ? Math.round(og) : '–'}</div></div>
        <div className="stat"><div className="k">Est. IBU</div><div className="v">{ibu != null ? Math.round(ibu) : '–'}</div></div>
        <div className="stat"><div className="k">Est. EBC</div><div className="v">{ebc != null ? Math.round(ebc) : '–'}</div></div>
      </div>
      <div className="card row">
        <div className="grow" style={{ fontSize: 14 }}>
          Volum <b>{num(r.batchLiters, 1)} L</b> · effektivitet {num(eff.value * 100, 0)} %
          {eff.count ? ` (snitt av ${eff.count} brygg)` : ' (standard)'}
        </div>
        <button className="btn outline small" onClick={scale}>Skaler</button>
      </div>

      <section className="card">
        <div className="grid2">
          <TextField label="Bryggedato" value={brew.date} onChange={(v) => update((b) => ({ ...b, date: v }))} />
          <TextField label="Starttid" value={brew.startTime} onChange={(v) => update((b) => ({ ...b, startTime: v }))} />
          <NumField label="Bryggnummer" value={brew.number} decimals={0} onChange={(v) => v && update((b) => ({ ...b, number: v }))} />
          <NumField label="Volum" unit="L" value={r.batchLiters} onChange={(v) => v && setR((x) => ({ ...x, batchLiters: v }))} />
        </div>
      </section>

      <section className="card">
        <h2><span>Malt</span><span>{num(totalMaltKg(r), 2)} kg</span></h2>
        {r.malts.length > 0 && (
          <div className="editrow malt" style={{ borderTop: 0, paddingBottom: 0 }}>
            <span className="hdr">Navn</span><span className="hdr">EBC</span><span className="hdr">kg</span><span />
          </div>
        )}
        {r.malts.map((m, i) => (
          <div key={`${i}-${m.name}`} className="editrow malt">
            <input className="inp" aria-label="Maltnavn" defaultValue={m.name} onBlur={(e) => setR((x) => ({ ...x, malts: x.malts.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) }))} />
            <NumField value={m.ebc} unit="EBC" decimals={0} onChange={(v) => setR((x) => ({ ...x, malts: x.malts.map((y, j) => (j === i ? { ...y, ebc: v } : y)) }))} />
            <NumField value={m.kg} unit="kg" decimals={3} onChange={(v) => setR((x) => ({ ...x, malts: x.malts.map((y, j) => (j === i ? { ...y, kg: v ?? 0 } : y)) }))} />
            <button className="iconbtn" aria-label={`Fjern ${m.name}`} onClick={() => setR((x) => ({ ...x, malts: x.malts.filter((_, j) => j !== i) }))}><Icon d={ICONS.trash} size={18} /></button>
          </div>
        ))}
        <button className="btn ghost small" style={{ width: '100%', marginTop: 6 }} onClick={() => setR((x) => ({ ...x, malts: [...x.malts, { name: '', ebc: null, kg: 0 }] }))}>+ Malt</button>
      </section>

      <section className="card">
        <h2><span>Humle og tilsetninger i kok</span></h2>
        {r.hops.length > 0 && (
          <div className="editrow hop" style={{ borderTop: 0, paddingBottom: 0 }}>
            <span className="hdr">Min</span><span className="hdr">Navn</span><span className="hdr">Alfa %</span><span className="hdr">Gram</span><span />
          </div>
        )}
        {r.hops.map((h, i) => (
          <div key={`${i}-${h.name}`} className="editrow hop">
            <NumField value={h.minutes} unit="min" decimals={0} onChange={(v) => setR((x) => ({ ...x, hops: x.hops.map((y, j) => (j === i ? { ...y, minutes: v ?? 0 } : y)) }))} />
            <input className="inp" aria-label="Humle eller tilsetning" defaultValue={h.name} onBlur={(e) => setR((x) => ({ ...x, hops: x.hops.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) }))} />
            <NumField value={h.alpha} unit="alfa %" decimals={1} onChange={(v) => setR((x) => ({ ...x, hops: x.hops.map((y, j) => (j === i ? { ...y, alpha: v } : y)) }))} />
            <NumField value={h.grams} unit="gram" decimals={1} onChange={(v) => setR((x) => ({ ...x, hops: x.hops.map((y, j) => (j === i ? { ...y, grams: v ?? 0 } : y)) }))} />
            <button className="iconbtn" aria-label={`Fjern ${h.name}`} onClick={() => setR((x) => ({ ...x, hops: x.hops.filter((_, j) => j !== i) }))}><Icon d={ICONS.trash} size={18} /></button>
          </div>
        ))}
        <div className="meta" style={{ marginTop: 4 }}>La alfa stå tom for Protafloc, gjærnæring og antiskum.</div>
        <button className="btn ghost small" style={{ width: '100%', marginTop: 6 }} onClick={() => setR((x) => ({ ...x, hops: [...x.hops, { name: '', alpha: null, grams: 0, minutes: 10 }] }))}>+ Tilsetning</button>
      </section>

      <section className="card">
        <h2><span>Tørrhumling</span></h2>
        {r.dryHops.map((d, i) => (
          <div key={`${i}-${d.name}`} className="editrow dry">
            <NumField value={d.day} unit="dag" decimals={0} onChange={(v) => setR((x) => ({ ...x, dryHops: x.dryHops.map((y, j) => (j === i ? { ...y, day: v ?? 0 } : y)) }))} />
            <input className="inp" aria-label="Humlesort" defaultValue={d.name} onBlur={(e) => setR((x) => ({ ...x, dryHops: x.dryHops.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) }))} />
            <NumField value={d.grams} unit="gram" decimals={1} onChange={(v) => setR((x) => ({ ...x, dryHops: x.dryHops.map((y, j) => (j === i ? { ...y, grams: v ?? 0 } : y)) }))} />
            <button className="iconbtn" aria-label={`Fjern ${d.name}`} onClick={() => setR((x) => ({ ...x, dryHops: x.dryHops.filter((_, j) => j !== i) }))}><Icon d={ICONS.trash} size={18} /></button>
          </div>
        ))}
        <button className="btn ghost small" style={{ width: '100%', marginTop: 6 }} onClick={() => setR((x) => ({ ...x, dryHops: [...x.dryHops, { day: 7, name: '', grams: 0 }] }))}>+ Tørrhumle (dag, sort, gram)</button>
      </section>

      <section className="card grid2">
        <TextField label="Gjær" value={r.yeast} placeholder="F.eks. Safale US-05 ×1" onChange={(v) => setR((x) => ({ ...x, yeast: v }))} />
        <NumField label="Kok" unit="min" decimals={0} value={r.boilMinutes} onChange={(v) => setR((x) => ({ ...x, boilMinutes: v ?? 60 }))} />
        <NumField label="Meskevann" unit="L" value={r.mashWater} onChange={(v) => setR((x) => ({ ...x, mashWater: v }))} />
        <NumField label="Skyllevann" unit="L" value={r.spargeWater} onChange={(v) => setR((x) => ({ ...x, spargeWater: v }))} />
        <NumField label="Vann totalt" unit="L" value={r.totalWater} onChange={(v) => setR((x) => ({ ...x, totalWater: v }))} />
        <NumField label="Mesk" unit="°C" value={r.mashTemp} onChange={(v) => setR((x) => ({ ...x, mashTemp: v }))} />
        <NumField label="Mesketid" unit="min" decimals={0} value={r.mashMinutes} onChange={(v) => setR((x) => ({ ...x, mashMinutes: v }))} />
        <NumField label="Skylling" unit="°C" value={r.spargeTemp} onChange={(v) => setR((x) => ({ ...x, spargeTemp: v }))} />
        <NumField label="Skylletid" unit="min" decimals={0} value={r.spargeMinutes} onChange={(v) => setR((x) => ({ ...x, spargeMinutes: v }))} />
        <NumField label="Gjæring" unit="°C" value={r.fermTemp} onChange={(v) => setR((x) => ({ ...x, fermTemp: v }))} />
        <NumField label="Dager til tapping" decimals={0} value={r.fermDays} onChange={(v) => setR((x) => ({ ...x, fermDays: v }))} />
        <NumField label="Priming" unit="g sukker/L" value={r.primingGramsPerLiter} onChange={(v) => setR((x) => ({ ...x, primingGramsPerLiter: v }))} />
      </section>
      <section className="card">
        <TextField label="Notater til oppskriften" multiline value={r.notes} onChange={(v) => setR((x) => ({ ...x, notes: v }))} />
      </section>
      <button className="btn danger small" onClick={onDelete}>Slett dette brygget</button>
    </>
  );
}
