import { describe, expect, it } from 'vitest';
import { abv, estimateEbc, estimateIbu, estimateOg, primingSugarGrams, scaleRecipe, brewAbv, learnedEfficiency, addDays } from './calc';
import { parseNum, num } from './format';
import { emptyRecipe } from './recipe';
import type { Brew, Recipe } from './types';

const redAle: Recipe = {
  ...emptyRecipe(),
  batchLiters: 23,
  malts: [
    { name: 'Pale malt', ebc: 5, kg: 4.5 },
    { name: 'Munich malt I', ebc: 15, kg: 1.2 },
    { name: 'Munich malt II', ebc: 25, kg: 1.2 },
    { name: 'Dark Crystal', ebc: 120, kg: 0.2 },
    { name: 'Melanoidin malt', ebc: 60, kg: 0.6 },
    { name: 'Pale chocolate', ebc: 500, kg: 0.1 },
  ],
  hops: [
    { name: 'Warrior', alpha: 15, grams: 20, minutes: 60 },
    { name: 'Protafloc', alpha: null, grams: 1, minutes: 10 },
    { name: 'Cascade', alpha: 5.8, grams: 35, minutes: 0 },
  ],
};

const brew = (og: number, fg: number, r = redAle): Brew => ({
  id: 'b', beerId: 'x', number: 1, date: '2026-09-08', startTime: '10:15', copiedFrom: null, recipe: r,
  log: [], ratings: [], bottledLiters: null, updatedAt: '', deleted: false, dirty: 0,
  gravity: [
    { id: '1', date: '2026-09-08', label: 'Etter kok', kind: 'OG', value: og },
    { id: '2', date: '2026-09-22', label: 'Tapping', kind: 'FG', value: fg },
  ],
});

describe('beregninger', () => {
  it('ABV som i notatboka', () => {
    expect(abv(1056, 1013)).toBeCloseTo(5.64, 2);
    expect(brewAbv(brew(1069, 1013))).toBeCloseTo(7.35, 2);
  });

  it('estimert OG er realistisk', () => {
    const og = estimateOg(redAle, 0.72)!;
    expect(og).toBeGreaterThan(1060);
    expect(og).toBeLessThan(1080);
  });

  it('IBU ignorerer ikke-humle og gir Tinseth-verdi for Warrior 20 g', () => {
    const ibu = estimateIbu(redAle, 1069)!;
    expect(ibu).toBeGreaterThan(20);
    expect(ibu).toBeLessThan(35);
  });

  it('EBC er rødlig', () => {
    const ebc = estimateEbc(redAle)!;
    expect(ebc).toBeGreaterThan(20);
    expect(ebc).toBeLessThan(45);
  });

  it('skalering dobler alt', () => {
    const s = scaleRecipe({ ...redAle, mashWater: 23 }, 46);
    expect(s.malts[0].kg).toBe(9);
    expect(s.hops[0].grams).toBe(40);
    expect(s.mashWater).toBe(46);
  });

  it('effektivitet læres fra brygg', () => {
    const e = learnedEfficiency([brew(1069, 1013)]);
    expect(e.count).toBe(1);
    expect(e.value).toBeGreaterThan(0.6);
    expect(e.value).toBeLessThan(0.85);
  });

  it('priming og datoer', () => {
    expect(primingSugarGrams(6, 21)).toBe(126);
    expect(addDays('2026-09-08', 7)).toBe('2026-09-15');
  });

  it('norske tall', () => {
    expect(parseNum('4,5')).toBe(4.5);
    expect(parseNum('')).toBeNull();
    expect(num(5.78, 1)).toBe('5,8');
  });
});
