import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, saveBeer, saveBrew } from '../db';
import { TextField, TopBar } from '../components';
import { brewAbv, learnedEfficiency } from '../calc';
import { date, num, stars } from '../format';
import { bestBrew, byDate, copyBrew, newBrew, topStars } from '../recipe';
import type { Brew } from '../types';

/** Kort beskrivelse av hva som er endret fra brygget det ble kopiert fra. */
function changeSummary(b: Brew, all: Brew[]): string {
  const from = all.find((x) => x.id === b.copiedFrom);
  if (!from) return b.number === 1 || !b.copiedFrom ? 'Første versjon' : '';
  const out: string[] = [];
  const r = b.recipe, f = from.recipe;
  const maltChanged = r.malts.some((m) => { const o = f.malts.find((x) => x.name === m.name); return !o || o.kg !== m.kg; }) || r.malts.length !== f.malts.length;
  const hopChanged = JSON.stringify(r.hops) !== JSON.stringify(f.hops);
  const dryChanged = JSON.stringify(r.dryHops) !== JSON.stringify(f.dryHops);
  if (maltChanged) out.push('malt');
  if (hopChanged) out.push('humle');
  if (dryChanged) out.push('tørrhumle');
  if (r.yeast !== f.yeast) out.push('gjær');
  if (r.mashTemp !== f.mashTemp || r.mashMinutes !== f.mashMinutes) out.push('mesk');
  const notes = b.log.filter((l) => l.note).length;
  const parts = [out.length ? `Endret: ${out.join(', ')}` : `Lik Nr ${from.number}`];
  if (notes) parts.push(`${notes} avvik`);
  return parts.join(' · ');
}

export function BeerPage() {
  const { beerId = '' } = useParams();
  const nav = useNavigate();
  const beer = useLiveQuery(() => db.beers.get(beerId), [beerId]);
  const brews = useLiveQuery(() => db.brews.where('beerId').equals(beerId).filter((b) => !b.deleted).toArray().then((l) => l.sort(byDate)), [beerId]) ?? [];

  if (beer === undefined) return <TopBar title="Laster …" />;
  if (!beer || beer.deleted) return (<><TopBar title="Fant ikke ølet" /><main><Link to="/">Til forsiden</Link></main></>);

  const best = bestBrew(brews);
  const nextNo = brews.length ? Math.max(...brews.map((b) => b.number)) + 1 : 1;
  const eff = learnedEfficiency(brews);

  async function startFrom(from: Brew | null) {
    const b = from ? copyBrew(from, nextNo) : newBrew(beerId, nextNo);
    await saveBrew(b);
    nav(`/brygg/${b.id}?fane=${from ? 'bryggedag' : 'oppskrift'}`);
  }

  async function remove() {
    if (!beer || !confirm(`Slette ${beer.name} og alle bryggene?`)) return;
    await saveBeer({ ...beer, deleted: true });
    for (const b of brews) await saveBrew({ ...b, deleted: true });
    nav('/');
  }

  return (
    <>
      <TopBar title={beer.name} sub={[beer.style, `${brews.length} brygg`].filter(Boolean).join(' · ')} />
      <main>
        {best ? (
          <button className="btn big" onClick={() => startFrom(best)}>
            Nytt brygg (kopi av {topStars(best) ? 'beste' : 'siste'}: Nr {best.number})
          </button>
        ) : (
          <button className="btn big" onClick={() => startFrom(null)}>
            Lag første brygg
          </button>
        )}
        {brews.length >= 2 && (
          <Link className="btn outline" to={`/ol/${beerId}/sammenlign`}>
            Sammenlign to brygg
          </Link>
        )}
        <div className="section-label">Alle brygg</div>
        {brews.length === 0 && <div className="empty">Ingen brygg ennå.</div>}
        {[...brews].reverse().map((b) => {
          const a = brewAbv(b);
          const s = topStars(b);
          return (
            <div key={b.id} className="row">
              <Link to={`/brygg/${b.id}`} className="listbtn grow" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14 }}>
                <span className="badge">Nr {b.number}</span>
                <span className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span className="row" style={{ justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: 600 }}>{date(b.date)}</span>
                    <span className="abv">{a != null ? `${num(a, 1)} %` : ''}</span>
                  </span>
                  {s > 0 && <span className="stars">{stars(s)}</span>}
                  <span className="meta">{changeSummary(b, brews)}</span>
                </span>
              </Link>
            </div>
          );
        })}
        {brews.length > 0 && (
          <div className="meta">
            Bryggeeffektivitet: {num(eff.value * 100, 0)} %{eff.count ? ` (snitt av ${eff.count} brygg med målt OG)` : ' (standard, til du har målt OG)'}
          </div>
        )}
        <div className="section-label">Om ølet</div>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <TextField label="Navn" value={beer.name} onChange={(v) => v.trim() && saveBeer({ ...beer, name: v.trim() })} />
          <TextField label="Stil" value={beer.style} placeholder="F.eks. American Pale Ale" onChange={(v) => saveBeer({ ...beer, style: v })} />
          <TextField label="Beskrivelse" multiline value={beer.description} onChange={(v) => saveBeer({ ...beer, description: v })} />
        </div>
        {brews.length > 0 && best && (
          <details className="card">
            <summary style={{ cursor: 'pointer', fontWeight: 600, minHeight: 32 }}>Start nytt brygg fra et annet brygg</summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
              {[...brews].reverse().map((b) => (
                <button key={b.id} className="btn outline small" onClick={() => startFrom(b)}>
                  Kopier Nr {b.number} ({date(b.date)})
                </button>
              ))}
              <button className="btn ghost small" onClick={() => startFrom(null)}>Tomt brygg</button>
            </div>
          </details>
        )}
        <button className="btn danger small" onClick={remove}>Slett øl</button>
      </main>
    </>
  );
}
