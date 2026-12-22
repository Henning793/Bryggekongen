import type { Brew, GravityReading, Malt, Recipe } from './types';

/** ABV fra OG og FG oppgitt som 1056-format. */
export function abv(og: number, fg: number): number {
  return ((og - fg) * 131.25) / 1000;
}

/** Ekstraktpotensial i "punkter · liter per kg" (1 kg i 1 L ved 100 % effektivitet). */
export function maltPotential(m: Malt): number {
  const n = m.name.toLowerCase();
  if (n.includes('havre') || n.includes('oat')) return 270;
  if (m.ebc != null && m.ebc >= 300) return 250; // sjokolade, black, roasted
  if (m.ebc != null && m.ebc >= 60) return 280; // krystall/cara
  return 300;
}

export function totalMaltKg(r: Recipe): number {
  return r.malts.reduce((s, m) => s + (m.kg || 0), 0);
}

function extractPoints(r: Recipe): number {
  return r.malts.reduce((s, m) => s + (m.kg || 0) * maltPotential(m), 0);
}

export const DEFAULT_EFFICIENCY = 0.72;

/** Estimert OG (1056-format) ut fra oppskrift og bryggeeffektivitet (0–1). */
export function estimateOg(r: Recipe, efficiency = DEFAULT_EFFICIENCY): number | null {
  if (!r.batchLiters || r.malts.length === 0) return null;
  return 1000 + (extractPoints(r) * efficiency) / r.batchLiters;
}

/** Faktisk effektivitet for et brygg ut fra målt OG. */
export function brewEfficiency(b: Brew): number | null {
  const og = originalGravity(b.gravity);
  const pts = extractPoints(b.recipe);
  if (!og || !pts || !b.recipe.batchLiters) return null;
  const e = ((og - 1000) * b.recipe.batchLiters) / pts;
  return e > 0.3 && e < 1 ? e : null;
}

/** Gjennomsnittlig effektivitet fra tidligere brygg, eller standardverdi. */
export function learnedEfficiency(brews: Brew[]): { value: number; count: number } {
  const vals = brews.map(brewEfficiency).filter((v): v is number => v != null);
  if (vals.length === 0) return { value: DEFAULT_EFFICIENCY, count: 0 };
  return { value: vals.reduce((a, b) => a + b, 0) / vals.length, count: vals.length };
}

/** IBU etter Tinseth. Bruker estimert OG som kokegravitet. */
export function estimateIbu(r: Recipe, og: number | null): number | null {
  if (!r.batchLiters) return null;
  const g = (og ?? 1050) / 1000;
  const bigness = 1.65 * Math.pow(0.000125, g - 1);
  let ibu = 0;
  for (const h of r.hops) {
    if (h.alpha == null || !h.grams) continue;
    const boilTime = (1 - Math.exp(-0.04 * h.minutes)) / 4.15;
    const util = bigness * boilTime;
    ibu += (util * (h.alpha / 100) * h.grams * 1000) / r.batchLiters;
  }
  return ibu;
}

/** Farge i EBC etter Morey. */
export function estimateEbc(r: Recipe): number | null {
  if (!r.batchLiters) return null;
  const gallons = r.batchLiters / 3.785;
  const mcu = r.malts.reduce((s, m) => s + ((m.kg || 0) * 2.2046 * ((m.ebc ?? 0) / 1.97)) / gallons, 0);
  if (mcu <= 0) return null;
  return 1.4922 * Math.pow(mcu, 0.6859) * 1.97;
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
const scaleNullable = (v: number | null, f: number, d: number) => (v == null ? null : round(v * f, d));

/** Skalerer oppskriften til nytt volum. */
export function scaleRecipe(r: Recipe, newLiters: number): Recipe {
  if (!r.batchLiters || !newLiters) return r;
  const f = newLiters / r.batchLiters;
  return {
    ...r,
    batchLiters: newLiters,
    malts: r.malts.map((m) => ({ ...m, kg: round(m.kg * f, 3) })),
    hops: r.hops.map((h) => ({ ...h, grams: round(h.grams * f, 1) })),
    dryHops: r.dryHops.map((d) => ({ ...d, grams: round(d.grams * f, 1) })),
    mashWater: scaleNullable(r.mashWater, f, 1),
    spargeWater: scaleNullable(r.spargeWater, f, 1),
    totalWater: scaleNullable(r.totalWater, f, 1),
  };
}

export function primingSugarGrams(gramsPerLiter: number, liters: number): number {
  return round(gramsPerLiter * liters, 0);
}

export function originalGravity(g: GravityReading[]): number | null {
  const og = g.filter((x) => x.kind === 'OG');
  if (og.length) return og[og.length - 1].value;
  return null;
}

/** Siste målte gravitet etter OG (FG foretrekkes). */
export function latestGravity(g: GravityReading[]): number | null {
  const fg = g.filter((x) => x.kind === 'FG');
  if (fg.length) return fg[fg.length - 1].value;
  const sg = [...g].filter((x) => x.kind === 'SG').sort((a, b) => a.date.localeCompare(b.date));
  return sg.length ? sg[sg.length - 1].value : null;
}

export function brewAbv(b: Brew): number | null {
  const og = originalGravity(b.gravity);
  const last = latestGravity(b.gravity);
  if (og == null || last == null || last >= og) return null;
  return abv(og, last);
}

/** Datoen for dag N etter bryggedato (dag 0 = bryggedag). */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return ''; // ukjent bryggedato
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
