import { useState } from 'react';
import { Icon, ICONS, StarPicker } from '../components';
import { date, stars, today, uid } from '../format';
import { supabase } from '../supabase';
import type { Brew } from '../types';
import type { UpdateBrew } from './BrewPage';

export function RatingTab({ brew, update }: { brew: Brew; update: UpdateBrew }) {
  const [n, setN] = useState(0);
  const [text, setText] = useState('');
  const [when, setWhen] = useState(today());

  async function save() {
    if (!n) return;
    let by = localStorage.getItem('bk-name') ?? '';
    if (supabase && !by) {
      const { data } = await supabase.auth.getUser();
      by = data.user?.email ?? '';
    }
    await update((b) => ({ ...b, ratings: [...b.ratings, { id: uid(), date: when, stars: n, text: text.trim(), by }] }));
    setN(0);
    setText('');
  }

  const hasBottling = brew.ratings.length === 0;

  return (
    <>
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2><span>{hasBottling ? 'Vurdering ved tapping' : 'Ny vurdering'}</span></h2>
        <StarPicker value={n} onChange={setN} />
        <label className="field">
          Hvordan smaker den?
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Fritekst" />
        </label>
        <label className="field">
          Dato
          <input type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <button className="btn" onClick={save} disabled={!n}>Lagre vurdering</button>
      </section>
      {brew.ratings.length > 0 && <div className="section-label">Tidligere vurderinger</div>}
      {[...brew.ratings].reverse().map((r) => (
        <div key={r.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="stars" aria-label={`${r.stars} av 5`}>{stars(r.stars)}</span>
            <span className="row">
              <span className="meta">{date(r.date)}{r.by ? ` · ${r.by}` : ''}</span>
              <button className="iconbtn" aria-label="Slett vurdering" onClick={() => confirm('Slette vurderingen?') && update((b) => ({ ...b, ratings: b.ratings.filter((x) => x.id !== r.id) }))}>
                <Icon d={ICONS.trash} size={18} />
              </button>
            </span>
          </div>
          {r.text && <div style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{r.text}</div>}
        </div>
      ))}
    </>
  );
}
