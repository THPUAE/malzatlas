import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, usePhoto } from '../store';
import { Flag, Icon } from './ui';
import { loadBeerDb, type BeerDb } from '../services/beerdb';
import { searchBeers, type SearchHit } from '../lib/beersearch';

const QUELLE: Record<SearchHit['source'], string> = { sammlung: 'Sammlung', katalog: 'Katalog', bierdatenbank: 'Bierdatenbank', gemeinschaft: 'Gemeinschaft' };

/** „Vom Fass“: Bier per Namenssuche wählen, ohne Etikett. */
export function FassSuche({ onPick, onFree, onBack, fotoId }: { onPick(h: SearchHit): void; onFree(name: string): void; onBack(): void; fotoId?: string }) {
  const s = useStore();
  const foto = usePhoto(fotoId);
  const [gross, setGross] = useState(false);
  const [q, setQ] = useState('');
  const [db, setDb] = useState<BeerDb | null>(null);
  const [dbLaedt, setDbLaedt] = useState(true);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { let on = true; loadBeerDb().then((d) => { if (on) { setDb(d); setDbLaedt(false); } }); if (!fotoId) ref.current?.focus(); return () => { on = false; }; }, []);
  const hits = useMemo(() => searchBeers(q, s.beers, db), [q, s.beers, db]);
  const frei = q.trim();
  return (
    <div className="fass">
      {foto && (
        <button type="button" className={`fassfotoansicht${gross ? ' gross' : ''}`} onClick={() => setGross(!gross)} aria-label={gross ? 'Foto verkleinern' : 'Dein Foto vergrößern'} aria-pressed={gross}>
          <img src={foto} alt="Dein Foto" />
          <small><Icon name={gross ? 'shrink' : 'expand'} size={14} />{gross ? 'Tippen zum Verkleinern' : 'Dein Foto – tippen zum Vergrößern'}</small>
        </button>
      )}
      <p className="lead">Welches Bier trinkst du? Tippe die ersten Buchstaben, zum Beispiel „Augus“ oder „Gutt“. Gebinde wird auf „Fassbier“ gesetzt – das kannst du danach ändern.</p>
      <label className="block">Biername oder Brauerei
        <input ref={ref} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="z. B. Augustiner Helles" autoComplete="off" enterKeyHint="search"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (hits[0]) onPick(hits[0]); else if (frei) onFree(frei); } }} />
      </label>
      {dbLaedt && frei.length >= 2 && <p className="note">Bierdatenbank wird geladen …</p>}
      {hits.length > 0 && (
        <ul className="fasshits" aria-label="Vorschläge">
          {hits.map((h, i) => (
            <li key={i}>
              <button type="button" onClick={() => onPick(h)}>
                <span className="fassname"><b>{h.name}</b><small>{[h.brewery, h.style, h.abv !== undefined ? `${String(h.abv).replace('.', ',')} %` : ''].filter(Boolean).join(' · ') || 'keine weiteren Angaben'}</small></span>
                <span className="fassmeta">{h.country && <Flag code={h.country} />}<span className={`fassquelle ${h.source}`}>{QUELLE[h.source]}{h.anzahl && h.anzahl > 1 ? ` · ${h.anzahl}` : ''}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {frei.length >= 2 && !dbLaedt && !hits.length && <p className="note">Kein passendes Bier gefunden. Du kannst den Namen trotzdem übernehmen und den Rest selbst ausfüllen.</p>}
      <div className="actions">
        {frei.length >= 2 && <button type="button" className="soft" onClick={() => onFree(frei)}>„{frei.length > 28 ? frei.slice(0, 27) + '…' : frei}“ ohne Vorschlag übernehmen</button>}
        <button type="button" className="linkbtn" onClick={onBack}><Icon name="back" size={16} />Zurück</button>
      </div>
    </div>
  );
}
