import { db, getMeta, setChangeListener, setMeta } from './db';
import { supabase } from './supabase';
import type { Beer, Brew } from './types';

export type SyncState = 'local' | 'signed-out' | 'offline' | 'syncing' | 'synced' | 'error';

let snapshot: { state: SyncState; lastError: string } = { state: supabase ? 'signed-out' : 'local', lastError: '' };
const listeners = new Set<() => void>();

/** Returnerer samme objekt til tilstanden endres (kreves av useSyncExternalStore). */
export function getSyncState() {
  return snapshot;
}
export function subscribeSync(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function set(s: SyncState, err = '') {
  if (snapshot.state === s && snapshot.lastError === err) return;
  snapshot = { state: s, lastError: err };
  listeners.forEach((f) => f());
}

let running = false;
let again = false;

/** Sender lokale endringer og henter endringer fra skyen. Trygt å kalle ofte. */
export async function syncNow(): Promise<void> {
  if (!supabase) return set('local');
  const { data: session } = await supabase.auth.getSession();
  if (!session.session) return set('signed-out');
  if (!navigator.onLine) return set('offline');
  if (running) {
    again = true;
    return;
  }
  running = true;
  set('syncing');
  try {
    await push();
    await pull();
    set('synced');
  } catch (e) {
    set('error', errorText(e));
  } finally {
    running = false;
    if (again) {
      again = false;
      void syncNow();
    }
  }
}

function errorText(e: unknown): string {
  if (e && typeof e === 'object') {
    const o = e as { message?: string; code?: string; hint?: string };
    const parts = [o.message, o.code && `(kode ${o.code})`, o.hint].filter(Boolean);
    if (parts.length) return parts.join(' ');
  }
  return String(e);
}

async function push() {
  const sb = supabase!;
  const beers = await db.beers.where('dirty').equals(1).toArray();
  if (beers.length) {
    const { error } = await sb.from('beers').upsert(
      beers.map((b) => ({ id: b.id, data: strip(b), updated_at: b.updatedAt, deleted: b.deleted })),
    );
    if (error) throw error;
    await db.beers.bulkUpdate(beers.map((b) => ({ key: b.id, changes: { dirty: 0 } })));
  }
  const brews = await db.brews.where('dirty').equals(1).toArray();
  if (brews.length) {
    const { error } = await sb.from('brews').upsert(
      brews.map((b) => ({ id: b.id, beer_id: b.beerId, data: strip(b), updated_at: b.updatedAt, deleted: b.deleted })),
    );
    if (error) throw error;
    await db.brews.bulkUpdate(brews.map((b) => ({ key: b.id, changes: { dirty: 0 } })));
  }
}

function strip<T extends { dirty: number }>(o: T): Omit<T, 'dirty'> {
  const { dirty: _d, ...rest } = o;
  return rest;
}

interface Row {
  id: string;
  data: Record<string, unknown>;
  updated_at: string;
  synced_at: string;
}

async function pullTable(table: 'beers' | 'brews') {
  const sb = supabase!;
  const key = `lastPull:${table}`;
  const since = (await getMeta(key)) ?? '1970-01-01T00:00:00Z';
  let newest = since;
  for (let page = 0; ; page++) {
    const { data, error } = await sb
      .from(table)
      .select('id,data,updated_at,synced_at')
      .gt('synced_at', since)
      .order('synced_at')
      .range(page * 500, page * 500 + 499);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    for (const r of rows) {
      const local = await (table === 'beers' ? db.beers.get(r.id) : db.brews.get(r.id));
      // Siste endring vinner. En lokal endring som er nyere beholdes og sendes ved neste push.
      if (!local || !local.dirty || local.updatedAt <= r.updated_at) {
        const obj = { ...(r.data as object), dirty: 0 };
        if (table === 'beers') await db.beers.put(obj as Beer);
        else await db.brews.put(obj as Brew);
      }
      if (r.synced_at > newest) newest = r.synced_at;
    }
    if (rows.length < 500) break;
  }
  await setMeta(key, newest);
}

async function pull() {
  await pullTable('beers');
  await pullTable('brews');
}

let timer: ReturnType<typeof setTimeout> | null = null;
function scheduleSync() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), 1500);
}

export function startSync() {
  setChangeListener(scheduleSync);
  if (!supabase) return set('local');
  supabase.auth.onAuthStateChange(() => void syncNow());
  window.addEventListener('online', () => void syncNow());
  window.addEventListener('offline', () => set('offline'));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow();
  });
  setInterval(() => void syncNow(), 60_000);
  void syncNow();
}
