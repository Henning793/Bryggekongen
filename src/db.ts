import Dexie, { type EntityTable } from 'dexie';
import type { Beer, Brew } from './types';

interface Meta {
  key: string;
  value: string;
}

/** Lokal database i nettleseren (IndexedDB). Alt fungerer uten nett; synk skjer i bakgrunnen. */
export const db = new Dexie('bryggekongen') as Dexie & {
  beers: EntityTable<Beer, 'id'>;
  brews: EntityTable<Brew, 'id'>;
  meta: EntityTable<Meta, 'key'>;
};

db.version(1).stores({
  beers: 'id, name, updatedAt, dirty',
  brews: 'id, beerId, updatedAt, dirty, [beerId+number]',
  meta: 'key',
});

let onChange: (() => void) | null = null;
/** Synk-modulen registrerer seg her for å bli varslet om lokale endringer. */
export function setChangeListener(fn: () => void) {
  onChange = fn;
}

export async function saveBeer(b: Beer) {
  await db.beers.put({ ...b, updatedAt: new Date().toISOString(), dirty: 1 });
  onChange?.();
}

export async function saveBrew(b: Brew) {
  await db.brews.put({ ...b, updatedAt: new Date().toISOString(), dirty: 1 });
  onChange?.();
}

export async function getMeta(key: string): Promise<string | null> {
  return (await db.meta.get(key))?.value ?? null;
}

export async function setMeta(key: string, value: string) {
  await db.meta.put({ key, value });
}
