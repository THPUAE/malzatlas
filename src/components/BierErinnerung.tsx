import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { Icon } from './ui';
import { countryName } from '../lib/countries';
import { formatDateDe } from '../lib/dates';
import type { Beer, Tasting } from '../types';

interface Eintrag { beer: Beer; tasting: Tasting }

/** Rückblick: zeigt ein zufällig ausgewähltes, selbst hochgeladenes Bier mit Vorderseitenfoto. */
export function BierErinnerung({ onOpen }: { onOpen(beerId: string): void }) {
  const s = useStore();
  const pool = useMemo<Eintrag[]>(() => {
    const byId = new Map(s.beers.map((b) => [b.id, b]));
    return s.tastings
      .filter((t) => t.photos.front || (s.sampleMode && byId.get(t.beerId)?.image))
      .map((t) => ({ tasting: t, beer: byId.get(t.beerId)! }))
      .filter((e) => e.beer);
  }, [s.beers, s.tastings, s.sampleMode]);
  const [idx, setIdx] = useState(() => Math.random());
  const [zu, setZu] = useState(() => { try { return sessionStorage.getItem('malzatlas.erinnerungZu') === '1'; } catch { return false; } });
  const e = pool.length ? pool[Math.floor(idx * pool.length) % pool.length] : undefined;
  const foto = e?.tasting.photos.front;
  useEffect(() => { if (foto) s.requestPhoto(foto.id); }, [foto?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e || zu) return null;

  const url = foto ? s.photoUrl(foto.id) ?? s.photoUrl(foto.id + ':t') : e.beer.image;
  const pl = e.tasting.place;
  const ort = pl ? [pl.name, pl.country ? countryName(pl.country) : ''].filter(Boolean).join(', ') : '';
  const name = [e.beer.name, e.beer.variant].filter(Boolean).join(' ');
  function anderes() {
    if (pool.length < 2) return;
    let n = idx; const alt = Math.floor(idx * pool.length) % pool.length;
    for (let i = 0; i < 8 && Math.floor(n * pool.length) % pool.length === alt; i++) n = Math.random();
    setIdx(n);
  }
  return (
    <aside className="erinnerung" aria-label="Biererinnerung">
      <div className="erinnerungkopf">
        <span><Icon name="sparkles" size={16} /> Weißt du noch?</span>
        <span className="erinnerungknoepfe">
          {pool.length > 1 && <button type="button" className="round" onClick={anderes} aria-label="Anderes Bier zeigen" title="Anderes Bier"><Icon name="shuffle" size={16} /></button>}
          <button type="button" className="round" onClick={() => { setZu(true); try { sessionStorage.setItem('malzatlas.erinnerungZu', '1'); } catch { /* */ } }} aria-label="Erinnerung ausblenden" title="Ausblenden"><Icon name="close" size={18} /></button>
        </span>
      </div>
      <button type="button" className="erinnerungbild" onClick={() => onOpen(e.beer.id)} aria-label={`${name} öffnen`}>
        {url ? <img src={url} alt="" className={foto ? 'photo' : 'product'} /> : <span className="erinnerungleer"><Icon name="beer" size={40} /></span>}
        <span className="erinnerungchips">
          <span className="chipx name"><Icon name="beer" size={13} />{name}</span>
          {e.beer.style && <span className="chipx"><Icon name="tag" size={13} />{e.beer.style}</span>}
          {ort && <span className="chipx"><Icon name="pin" size={13} />{ort}</span>}
          {e.tasting.date && <span className="chipx"><Icon name="calendar" size={13} />{formatDateDe(e.tasting.date)}</span>}
        </span>
      </button>
    </aside>
  );
}
