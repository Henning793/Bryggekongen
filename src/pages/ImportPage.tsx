import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, saveBeer, saveBrew } from '../db';
import { Icon, ICONS, TopBar, useSync } from '../components';
import { supabase } from '../supabase';
import { date, num, uid } from '../format';
import { emptyRecipe, newBrew } from '../recipe';
import type { Brew, GravityKind, LogEntry } from '../types';

interface Parsed {
  beerName: string; style: string; brewNumber: number | null; date: string; startTime: string; batchLiters: number | null;
  malts: { name: string; ebc: number | null; kg: number }[]; yeast: string;
  mashWater: number | null; spargeWater: number | null; totalWater: number | null;
  mashTemp: number | null; mashMinutes: number | null; spargeTemp: number | null; spargeMinutes: number | null; boilMinutes: number | null;
  hops: { name: string; alpha: number | null; grams: number; minutes: number }[];
  dryHops: { day: number; name: string; grams: number }[];
  primingGramsPerLiter: number | null;
  stepTimes: { step: string; label: string; time: string; hopIndex: number | null }[];
  gravity: { date: string; label: string; kind: GravityKind; value: number }[];
  footnotes: string[]; uncertain: string[];
}

/** Gjør bildet mindre (maks 2000 px) og returnerer base64 JPEG. */
async function shrink(file: File): Promise<{ data: string; url: string }> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.85);
  return { data: url.split(',')[1], url };
}

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export function ImportPage() {
  const nav = useNavigate();
  const sync = useSync();
  const beers = useLiveQuery(() => db.beers.filter((b) => !b.deleted).toArray(), []) ?? [];
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [p, setP] = useState<Parsed | null>(null);
  const [beerId, setBeerId] = useState<string>('new');
  const [name, setName] = useState('');

  async function pick(file: File | undefined) {
    if (!file || !supabase) return;
    setError('');
    setP(null);
    setBusy(true);
    try {
      const { data, url } = await shrink(file);
      setPreview(url);
      const { data: res, error: err } = await supabase.functions.invoke('import-notebook', { body: { image: data, mediaType: 'image/jpeg' } });
      if (err) {
        let msg = err.message;
        try { msg = (await (err as { context?: Response }).context?.json())?.error ?? msg; } catch { /* behold melding */ }
        throw new Error(msg);
      }
      const parsed = res as Parsed;
      setP(parsed);
      setName(parsed.beerName);
      const match = beers.find((b) => b.name.trim().toLowerCase() === parsed.beerName.trim().toLowerCase());
      setBeerId(match?.id ?? 'new');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!p) return;
    let id = beerId;
    if (id === 'new') {
      id = uid();
      await saveBeer({ id, name: name.trim() || 'Uten navn', style: p.style, description: '', updatedAt: '', deleted: false, dirty: 1 });
    }
    const existing = await db.brews.where('beerId').equals(id).toArray();
    const number = p.brewNumber ?? (existing.length ? Math.max(...existing.map((b) => b.number)) + 1 : 1);
    const brewDate = isDate(p.date) ? p.date : new Date().toISOString().slice(0, 10);
    const base = emptyRecipe();
    const recipe = {
      ...base,
      batchLiters: p.batchLiters ?? base.batchLiters,
      malts: p.malts, yeast: p.yeast, hops: p.hops, dryHops: p.dryHops,
      mashWater: p.mashWater, spargeWater: p.spargeWater, totalWater: p.totalWater,
      mashTemp: p.mashTemp ?? base.mashTemp, mashMinutes: p.mashMinutes ?? base.mashMinutes,
      spargeTemp: p.spargeTemp ?? base.spargeTemp, spargeMinutes: p.spargeMinutes ?? base.spargeMinutes,
      boilMinutes: p.boilMinutes ?? base.boilMinutes, primingGramsPerLiter: p.primingGramsPerLiter ?? base.primingGramsPerLiter,
      notes: [p.footnotes.length ? `Fotnoter: ${p.footnotes.join(' · ')}` : '', p.uncertain.length ? `Importert fra bilde. Sjekk: ${p.uncertain.join(', ')}` : 'Importert fra bilde.'].filter(Boolean).join('\n'),
    };
    const log: LogEntry[] = p.stepTimes
      .filter((s) => /^\d{1,2}:\d{2}$/.test(s.time))
      .map((s) => {
        const step = s.step === 'hop' && s.hopIndex != null ? `hop-${s.hopIndex}` : s.step === 'other' ? `other-${s.label}` : s.step;
        return { step, label: s.label, at: new Date(`${brewDate}T${s.time.padStart(5, '0')}:00`).toISOString(), note: '' };
      });
    const brew: Brew = {
      ...newBrew(id, number, recipe),
      date: brewDate,
      startTime: p.startTime,
      log,
      gravity: p.gravity.map((g) => ({ id: uid(), date: isDate(g.date) ? g.date : brewDate, label: g.label, kind: g.kind, value: g.value })),
    };
    await saveBrew(brew);
    nav(`/brygg/${brew.id}?fane=oppskrift`, { replace: true });
  }

  const unsure = (field: string) => (p?.uncertain.some((u) => u.toLowerCase().includes(field.toLowerCase())) ? 'unsure' : 'card');

  return (
    <>
      <TopBar title="Importer fra bilde" sub="Fra bryggeboka" />
      <main>
        {!supabase && <div className="banner warn">Bildeimport krever at appen er koblet til Supabase. Se <Link to="/innstillinger">Innstillinger</Link>.</div>}
        {supabase && sync.state === 'signed-out' && <div className="banner warn">Logg inn under <Link to="/innstillinger">Innstillinger</Link> for å bruke bildeimport.</div>}
        {!p && (
          <>
            <div className="dropzone">
              {preview ? <img src={preview} alt="Valgt side" /> : <Icon d={ICONS.camera} size={56} />}
              {busy ? 'Claude leser siden … dette tar gjerne 20–60 sekunder.' : 'Ta bilde av én side i bryggeboka. Claude leser den og fyller ut oppskriften. Du ser over før det lagres.'}
            </div>
            <label className="btn big" style={{ opacity: busy || !supabase ? 0.5 : 1 }}>
              {busy ? 'Leser …' : preview ? 'Ta nytt bilde' : 'Ta bilde eller velg fil'}
              <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy || !supabase} onChange={(e) => pick(e.target.files?.[0])} />
            </label>
            {!navigator.onLine && <div className="banner warn">Bildeimport krever nett.</div>}
          </>
        )}
        {error && <div className="banner err">{error}</div>}
        {p && (
          <>
            <div className="banner warn">
              Sjekk det Claude fant. {p.uncertain.length ? <><b>{p.uncertain.length} felt</b> var vanskelige å lese og er markert.</> : 'Alt så lesbart ut.'} Du kan rette alt i oppskriften etterpå.
            </div>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label className="field">
                Lagre under
                <select value={beerId} onChange={(e) => setBeerId(e.target.value)}>
                  <option value="new">Ny øl</option>
                  {beers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
              {beerId === 'new' && (
                <label className="field">Navn på ølet<input value={name} onChange={(e) => setName(e.target.value)} /></label>
              )}
            </div>
            <div className={unsure('date')}><div className="meta">Dato, nummer og starttid</div>{date(p.date)} · Nr {p.brewNumber ?? '–'} · {p.startTime || '–'}</div>
            <div className={unsure('malt')}><div className="meta">Malt</div>{p.malts.map((m) => `${m.name} ${num(m.kg, 3)} kg`).join(', ') || '–'}</div>
            <div className={unsure('yeast')}><div className="meta">Gjær</div>{p.yeast || '–'}</div>
            <div className={unsure('water')}><div className="meta">Vann mesk / skyll / totalt</div>{num(p.mashWater)} / {num(p.spargeWater)} / {num(p.totalWater)} L</div>
            <div className={unsure('hop')}><div className="meta">Humle og tilsetninger</div>{p.hops.map((h) => `${h.name} ${num(h.grams)} g ${h.minutes} min`).join(', ') || '–'}</div>
            <div className={unsure('dry')}><div className="meta">Tørrhumle</div>{p.dryHops.map((d) => `Dag ${d.day}: ${d.name} ${num(d.grams)} g`).join(', ') || '–'}</div>
            <div className={unsure('gravity')}><div className="meta">Målinger</div>{p.gravity.map((g) => `${g.kind} ${g.value} (${g.label})`).join(' · ') || '–'}</div>
            {p.footnotes.length > 0 && <div className="card"><div className="meta">Fotnoter</div>{p.footnotes.join(' · ')}</div>}
            <button className="btn big" onClick={save}>Lagre og se over oppskriften</button>
            <button className="btn outline" onClick={() => { setP(null); setPreview(null); }}>Forkast</button>
          </>
        )}
      </main>
    </>
  );
}
