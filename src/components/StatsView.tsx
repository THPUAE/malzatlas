import { useStore, usePhoto } from '../store';
import { beerAvg, stats, topBy } from '../lib/collection';
import { countryName } from '../lib/countries';
import { Flag, Icon, Score, toneOf } from './ui';
import type { Beer, Tasting } from '../types';
import { literSumme, literText } from '../lib/liter';

function Thumb({ beer, t }: { beer: Beer; t?: Tasting }) {
  const p = t?.photos.front ?? t?.photos.back;
  const url = usePhoto(!beer.image && p ? p.id + ':t' : undefined);
  const src = beer.image ?? url;
  return <span className="thumb" style={{ ['--tone' as string]: toneOf(beer) }}>{src && <img className={beer.image ? 'product' : 'photo'} src={src} alt="" />}</span>;
}

function Meters({ list, label }: { list: { key: string; count: number }[]; label(k: string): React.ReactNode }) {
  const max = Math.max(1, ...list.map((x) => x.count));
  return (
    <>
      {list.map((x) => (
        <div className="group" key={x.key}>
          <div><span>{label(x.key)}</span><b>{x.count}</b></div>
          <div className="meter" role="img" aria-label={`${x.count} von ${max}`}><div style={{ width: `${(x.count / max) * 100}%` }} /></div>
        </div>
      ))}
    </>
  );
}

export function StatsView({ onOpen }: { onOpen(id: string): void }) {
  const s = useStore();
  const c = { beers: s.beers, tastings: s.tastings };
  const st = stats(c);
  const used = new Set(s.tastings.map((t) => t.beerId));
  const beers = s.beers.filter((b) => used.has(b.id));
  const latest = (id: string) => s.tastings.filter((t) => t.beerId === id).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
  const best = beers.map((b) => ({ b, avg: beerAvg(c, b.id) })).filter((x) => x.avg !== null).sort((a, b) => b.avg! - a.avg! || a.b.name.localeCompare(b.b.name)).slice(0, 5);
  const styles = topBy(beers.map((b) => b.style)).slice(0, 10);
  const origins = topBy(beers.map((b) => b.originCountry));
  const cities = topBy(s.tastings.map((t) => (t.place ? `${t.place.name}|${t.place.country ?? ''}` : undefined))).slice(0, 12);
  if (!st.tastings) return <div className="wrap content"><div className="empty"><Icon name="chart" size={40} /><h2>Noch keine Statistik</h2><p>Sobald du Biere erfasst, siehst du hier Stile, Länder und Städte.</p></div></div>;
  return (
    <div className="wrap">
      <LiterKarte tastings={s.tastings} />
      <div className="statsGrid">
        <section className="paper"><h2>Am besten bewertet</h2>
          {best.length ? best.map(({ b, avg }) => (
            <button type="button" className="mini" key={b.id} onClick={() => onOpen(b.id)}>
              <Thumb beer={b} t={latest(b.id)} />
              <span><b>{b.name}</b><small>{b.style || 'Stil offen'}</small></span>
              <Score value={avg} />
            </button>
          )) : <p className="note">Noch nichts bewertet.</p>}
        </section>
        <section className="paper"><h2>Bierstile</h2>
          {styles.length ? <Meters list={styles} label={(k) => k} /> : <p className="note">Noch keine Stile eingetragen.</p>}
        </section>
        <section className="paper"><h2>Herkunftsländer</h2>
          {origins.length ? <Meters list={origins} label={(k) => <><Flag code={k} /> {countryName(k)}</>} /> : <p className="note">Noch keine Herkunft eingetragen.</p>}
        </section>
        <section className="paper"><h2>Probiert in</h2>
          {cities.length ? <Meters list={cities} label={(k) => k.split('|')[0]} /> : <p className="note">Noch keine Orte eingetragen.</p>}
        </section>
      </div>
      <p className="note">Die Rangliste und Verteilungen berücksichtigen alle {st.tastings} Verkostungen von {st.beers} {st.beers === 1 ? 'Bier' : 'Bieren'}. Stile und Länder zählen jedes Bier einmal, Orte jede Verkostung. Die Durchschnittsnote umfasst nur bewertete Einträge ({st.rated}).</p>
    </div>
  );
}

function LiterKarte({ tastings }: { tastings: Tasting[] }) {
  const e = tastings.map((t) => ({ date: t.date, ml: t.volumeMl }));
  const g = literSumme(e, 'gesamt'), j = literSumme(e, 'jahr'), m = literSumme(e, 'monat');
  return (
    <section className="paper literkarte" aria-label="Getrunkene Liter">
      <h2>Getrunkene Liter</h2>
      <div className="literzahlen">
        <div><b>{literText(g.liter)}</b><span>insgesamt</span></div>
        <div><b>{literText(j.liter)}</b><span>dieses Jahr</span></div>
        <div><b>{literText(m.liter)}</b><span>dieser Monat</span></div>
      </div>
      <p className="note">{g.mitMenge} {g.mitMenge === 1 ? 'Eintrag' : 'Einträge'} mit Menge{g.ohneMenge ? `, ${g.ohneMenge} ohne Mengenangabe (nicht mitgezählt – im Eintrag bei „Füllmenge“ ergänzen)` : ''}. Vergleich mit Freunden unter „Freunde“.</p>
    </section>
  );
}
