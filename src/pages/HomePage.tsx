import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, saveBeer } from '../db';
import { Icon, ICONS, TopBar } from '../components';
import { brewAbv } from '../calc';
import { date, num, stars, uid } from '../format';
import { topStars } from '../recipe';

export function HomePage() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const beers = useLiveQuery(() => db.beers.filter((b) => !b.deleted).toArray(), []) ?? [];
  const brews = useLiveQuery(() => db.brews.filter((b) => !b.deleted).toArray(), []) ?? [];

  const needle = q.trim().toLowerCase();
  const rows = beers
    .map((beer) => {
      const bs = brews.filter((b) => b.beerId === beer.id).sort((a, b) => a.number - b.number);
      const last = bs[bs.length - 1];
      const haystack = [beer.name, beer.style, ...bs.flatMap((b) => [...b.recipe.malts.map((m) => m.name), ...b.recipe.hops.map((h) => h.name), b.recipe.yeast])]
        .join(' ')
        .toLowerCase();
      return { beer, count: bs.length, last, best: Math.max(0, ...bs.map(topStars)), abv: last ? brewAbv(last) : null, haystack };
    })
    .filter((r) => !needle || r.haystack.includes(needle))
    .sort((a, b) => (b.last?.date ?? '').localeCompare(a.last?.date ?? '') || a.beer.name.localeCompare(b.beer.name));

  async function addBeer() {
    const name = prompt('Navn på ølet (f.eks. Lucky Jack APA)');
    if (!name?.trim()) return;
    const id = uid();
    await saveBeer({ id, name: name.trim(), style: '', description: '', updatedAt: '', deleted: false, dirty: 1 });
    nav(`/ol/${id}`);
  }

  return (
    <>
      <TopBar
        title="Bryggekongen"
        back={false}
        right={
          <Link to="/innstillinger" className="iconbtn" aria-label="Innstillinger" style={{ color: '#fff8ee' }}>
            <Icon d={ICONS.gear} />
          </Link>
        }
      />
      <main>
        <div className="row">
          <Link to="/importer" className="btn outline grow">
            <Icon d={ICONS.camera} size={18} /> Importer fra bilde
          </Link>
          <button className="btn grow" onClick={addBeer}>
            + Ny øl
          </button>
        </div>
        <label className="field">
          <span className="sr-only">Søk</span>
          <input type="search" placeholder="Søk i øl, stil eller ingrediens" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {rows.length === 0 && (
          <div className="empty">
            {beers.length === 0 ? 'Ingen øl ennå. Trykk «+ Ny øl», eller importer en side fra bryggeboka.' : 'Ingen treff.'}
          </div>
        )}
        {rows.map((r) => (
          <Link key={r.beer.id} to={`/ol/${r.beer.id}`} className="listbtn">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span className="name">{r.beer.name}</span>
              <span className="abv">{r.abv != null ? `${num(r.abv, 1)} %` : ''}</span>
            </div>
            <div className="meta">
              {[r.beer.style, `${r.count} brygg`, r.last ? `sist ${date(r.last.date)}` : ''].filter(Boolean).join(' · ')}
            </div>
            {r.best > 0 && <div className="stars" aria-label={`Beste vurdering ${r.best} av 5`}>{stars(r.best)}</div>}
          </Link>
        ))}
      </main>
    </>
  );
}
