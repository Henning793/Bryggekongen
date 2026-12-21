import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { TopBar, useSync } from '../components';
import { supabase } from '../supabase';
import { syncNow } from '../sync';
import { db } from '../db';
import { today } from '../format';
import type { Beer, Brew } from '../types';

export function SettingsPage() {
  const sync = useSync();
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [name, setName] = useState(localStorage.getItem('bk-name') ?? '');

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  async function login() {
    if (!supabase || !email.trim()) return;
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: location.href.split('#')[0], shouldCreateUser: true },
    });
    setMsg(error ? `Feil: ${error.message}` : 'Sjekk e-posten din og trykk på lenken for å logge inn.');
  }

  async function exportJson() {
    const data = { beers: await db.beers.toArray(), brews: await db.brews.toArray(), exportedAt: new Date().toISOString() };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `bryggekongen-${today()}.json`;
    a.click();
  }

  async function importJson(file: File | undefined) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as { beers: Beer[]; brews: Brew[] };
      if (!confirm(`Importere ${data.beers.length} øl og ${data.brews.length} brygg? Eksisterende med samme id overskrives.`)) return;
      await db.beers.bulkPut(data.beers.map((b) => ({ ...b, dirty: 1 })));
      await db.brews.bulkPut(data.brews.map((b) => ({ ...b, dirty: 1 })));
      void syncNow();
      setMsg('Importert.');
    } catch (e) {
      setMsg(`Kunne ikke lese filen: ${e instanceof Error ? e.message : e}`);
    }
  }

  return (
    <>
      <TopBar title="Innstillinger" />
      <main>
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2><span>Konto og synk</span></h2>
          {!supabase && (
            <div className="banner warn">
              Denne versjonen er bygget uten Supabase, så alt lagres bare på denne telefonen. Se README for oppsett.
            </div>
          )}
          {supabase && session && (
            <>
              <div style={{ fontSize: 14 }}>Logget inn som <b>{session.user.email}</b></div>
              <div className="meta">Status: {sync.state === 'synced' ? 'synket' : sync.state === 'syncing' ? 'synker …' : sync.state === 'offline' ? 'uten nett, synker når nettet er tilbake' : sync.state === 'error' ? `feil: ${sync.lastError}` : sync.state}</div>
              {sync.state === 'error' && sync.lastError.toLowerCase().includes('row-level security') && (
                <div className="banner err">E-posten din er ikke lagt inn som medlem av bryggeboka ennå. Den må legges i tabellen household_members i Supabase.</div>
              )}
              <div className="row">
                <button className="btn outline small grow" onClick={() => syncNow()}>Synk nå</button>
                <button className="btn outline small grow" onClick={() => supabase!.auth.signOut()}>Logg ut</button>
              </div>
            </>
          )}
          {supabase && !session && (
            <>
              <label className="field">
                E-post
                <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <button className="btn" onClick={login} disabled={!email.trim()}>Send innloggingslenke</button>
              <div className="meta">Appen virker uten innlogging også. Det du lager nå, synkes når du logger inn.</div>
            </>
          )}
          {msg && <div className="banner ok">{msg}</div>}
        </section>

        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2><span>Navn på vurderinger</span></h2>
          <label className="field">
            Ditt navn
            <input value={name} placeholder="F.eks. Pappa" onChange={(e) => { setName(e.target.value); localStorage.setItem('bk-name', e.target.value); }} />
          </label>
        </section>

        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2><span>Sikkerhetskopi</span></h2>
          <button className="btn outline small" onClick={exportJson}>Last ned alt som fil</button>
          <label className="btn outline small">
            Gjenopprett fra fil
            <input type="file" accept="application/json" className="sr-only" onChange={(e) => importJson(e.target.files?.[0])} />
          </label>
        </section>
        <div className="meta" style={{ textAlign: 'center' }}>Bryggekongen v1 · versjon {__BUILD__}</div>
      </main>
    </>
  );
}
