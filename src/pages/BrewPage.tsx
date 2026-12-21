import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, saveBrew } from '../db';
import { TopBar } from '../components';
import { date } from '../format';
import type { Brew } from '../types';
import { RecipeTab } from './RecipeTab';
import { BrewDayTab } from './BrewDayTab';
import { FermentTab } from './FermentTab';
import { RatingTab } from './RatingTab';

const TABS = [
  ['oppskrift', 'Oppskrift'],
  ['bryggedag', 'Bryggedag'],
  ['gjaering', 'Gjæring'],
  ['vurdering', 'Vurdering'],
] as const;

export type UpdateBrew = (fn: (b: Brew) => Brew) => Promise<void>;

export function BrewPage() {
  const { brewId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const tab = params.get('fane') ?? 'oppskrift';
  const brew = useLiveQuery(() => db.brews.get(brewId), [brewId]);
  const beer = useLiveQuery(() => (brew ? db.beers.get(brew.beerId) : undefined), [brew?.beerId]);
  const siblings = useLiveQuery(() => (brew ? db.brews.where('beerId').equals(brew.beerId).filter((b) => !b.deleted && b.id !== brew.id).toArray() : []), [brew?.beerId, brew?.id]) ?? [];

  if (brew === undefined) return <TopBar title="Laster …" />;
  if (!brew || brew.deleted) return <TopBar title="Fant ikke brygget" />;

  // Leser alltid nyeste versjon fra databasen før endring, så to raske endringer ikke overskriver hverandre.
  const update: UpdateBrew = async (fn) => {
    const cur = await db.brews.get(brewId);
    if (cur) await saveBrew(fn(cur));
  };

  async function remove() {
    if (!brew || !confirm(`Slette brygg Nr ${brew.number}?`)) return;
    await saveBrew({ ...brew, deleted: true });
    nav(`/ol/${brew.beerId}`, { replace: true });
  }

  return (
    <>
      <TopBar title={`${beer?.name ?? ''} · Nr ${brew.number}`} sub={`Brygget ${date(brew.date)}`} />
      <main>
        <div className="tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setParams({ fane: id }, { replace: true })}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'oppskrift' && <RecipeTab brew={brew} siblings={siblings} update={update} onDelete={remove} />}
        {tab === 'bryggedag' && <BrewDayTab brew={brew} update={update} />}
        {tab === 'gjaering' && <FermentTab brew={brew} beerName={beer?.name ?? ''} update={update} />}
        {tab === 'vurdering' && <RatingTab brew={brew} update={update} />}
      </main>
    </>
  );
}
