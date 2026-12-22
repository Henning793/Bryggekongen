import type { Brew, LogEntry, Recipe } from './types';
import { today, nowTime, uid } from './format';

export function emptyRecipe(): Recipe {
  return {
    batchLiters: 23,
    malts: [],
    yeast: '',
    mashWater: null,
    spargeWater: null,
    totalWater: null,
    mashTemp: 66,
    mashMinutes: 60,
    spargeTemp: 78,
    spargeMinutes: 10,
    boilMinutes: 60,
    hops: [],
    dryHops: [],
    fermTemp: 19,
    fermDays: 14,
    primingGramsPerLiter: 6,
    notes: '',
  };
}

export interface StepDef {
  step: string;
  label: string;
  plan: string;
  /** Minutter før kokslutt for tilsetninger i koket. */
  boilMinute?: number;
}

const fmt = (v: number | null, unit: string) => (v == null ? '' : `${String(v).replace('.', ',')} ${unit}`);

/** Steglisten for bryggedagen, generert fra oppskriften. */
export function buildSteps(r: Recipe): StepDef[] {
  const steps: StepDef[] = [
    { step: 'mash', label: 'Start mesk', plan: [fmt(r.mashTemp, '°C'), fmt(r.mashMinutes, 'min')].filter(Boolean).join(' · ') },
    { step: 'sparge', label: 'Start skylling', plan: [fmt(r.spargeTemp, '°C'), fmt(r.spargeMinutes, 'min')].filter(Boolean).join(' · ') },
    { step: 'boil', label: 'Start kok', plan: `${r.boilMinutes} min` },
  ];
  r.hops
    .map((h, i) => ({ h, i }))
    .sort((a, b) => b.h.minutes - a.h.minutes)
    .forEach(({ h, i }) => {
      steps.push({
        step: `hop-${i}`,
        label: `${h.name} ${String(h.grams).replace('.', ',')} g`,
        plan: `${h.minutes} min før slutt${h.alpha != null ? ` · ${String(h.alpha).replace('.', ',')} % alfa` : ''}`,
        boilMinute: h.minutes,
      });
    });
  steps.push({ step: 'boil-end', label: 'Kok ferdig, kjøling', plan: '' });
  steps.push({ step: 'yeast', label: 'Gjær tilsatt', plan: r.yeast });
  r.dryHops.forEach((d, i) => {
    steps.push({ step: `dry-${i}`, label: `Tørrhumling: ${d.name} ${String(d.grams).replace('.', ',')} g`, plan: `Dag ${d.day}` });
  });
  steps.push({ step: 'bottle', label: 'Tapping', plan: r.primingGramsPerLiter ? `${String(r.primingGramsPerLiter).replace('.', ',')} g sukker per liter` : '' });
  return steps;
}

/** Slår sammen lagrede loggposter med steglisten (ny oppskrift kan gi nye steg). */
export function mergedLog(r: Recipe, log: LogEntry[]): (StepDef & LogEntry)[] {
  const defs = buildSteps(r);
  const merged = defs.map((s) => {
    const e = log.find((l) => l.step === s.step);
    return { ...s, at: e?.at ?? null, note: e?.note ?? '' };
  });
  // Poster som ikke hører til et steg i oppskriften (f.eks. fra bildeimport) vises til slutt.
  const extra = log.filter((l) => !defs.some((d) => d.step === l.step)).map((l) => ({ ...l, plan: '' }));
  return [...merged, ...extra];
}

/** Nytt brygg som kopi av et tidligere: samme oppskrift, tom logg, målinger og vurderinger. */
/** Eldste først: bryggedato, så nummer. Brygg uten dato kommer først. */
export function byDate(a: Brew, b: Brew): number {
  return (a.date || '').localeCompare(b.date || '') || a.number - b.number;
}

export function copyBrew(from: Brew, number: number): Brew {
  return {
    id: uid(),
    beerId: from.beerId,
    number,
    date: today(),
    startTime: nowTime(),
    copiedFrom: from.id,
    recipe: structuredClone(from.recipe),
    log: [],
    gravity: [],
    ratings: [],
    bottledLiters: null,
    updatedAt: new Date().toISOString(),
    deleted: false,
    dirty: 1,
  };
}

export function newBrew(beerId: string, number: number, recipe: Recipe = emptyRecipe()): Brew {
  return {
    id: uid(), beerId, number, date: today(), startTime: nowTime(), copiedFrom: null, recipe,
    log: [], gravity: [], ratings: [], bottledLiters: null,
    updatedAt: new Date().toISOString(), deleted: false, dirty: 1,
  };
}

export function bestBrew(brews: Brew[]): Brew | null {
  if (!brews.length) return null;
  const score = (b: Brew) => (b.ratings.length ? Math.max(...b.ratings.map((r) => r.stars)) : 0);
  return [...brews].sort((a, b) => score(b) - score(a) || byDate(b, a))[0];
}

export function topStars(b: Brew): number {
  return b.ratings.length ? Math.max(...b.ratings.map((r) => r.stars)) : 0;
}
