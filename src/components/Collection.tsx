import { useMemo, useState } from 'react';
import { useStore, usePhoto } from '../store';
import { emptyFilters, rows, stats, type Filters, type Row, type SortKey } from '../lib/collection';
import { BeerPic, Flag, Icon, Score, fmtNum, type IconName } from './ui';
import { HopLogo } from './art';
import { abvToText } from '../lib/parse';
import { formatDateDe } from '../lib/dates';
import { countryName, countryOptions } from '../lib/countries';
import type { Draft } from '../types';

export function Hero({ title }: { title: string }) {
  const s = useStore();
  const st = stats({ beers: s.beers, tastings: s.tastings });
  const items: { icon: IconName; v: string; l: string; title?: string }[] = [
    { icon: 'beer', v: String(st.beers), l: st.beers === 1 ? 'Bier' : 'Biere' },
    { icon: 'globe', v: String(st.countries), l: st.countries === 1 ? 'Herkunftsland' : 'Herkunftsländer' },
    { icon: 'hop', v: String(st.styles), l: st.styles === 1 ? 'Bierstil' : 'Bierstile' },
    { icon: 'star', v: st.avg === null ? '–' : fmtNum(st.avg, 2).replace(/0$/, ''), l: 'Ø Bewertung', title: st.avg === null ? 'Noch keine bewertete Verkostung' : `aus ${st.rated} bewerteten Verkostungen` },
  ];
  return (
    <section className="hero">
      <div className="scenery" aria-hidden="true" />
      <div className="wrap heroInner">
        <div className="titleline">
          <h1>{title}</h1>
          {s.sampleMode && <button type="button" className="demo" onClick={() => s.setSampleMode(false)} aria-label="Beispieldaten ausblenden">Beispieldaten <Icon name="close" size={13} /></button>}
        </div>
        <div className="numbers">
          {items.map((i) => <div key={i.l} title={i.title}><Icon name={i.icon} size={30} className="metricicon" /><p><b>{i.v}</b><span>{i.l}</span></p></div>)}
        </div>
      </div>
    </section>
  );
}

function DraftStrip({ onOpenDraft }: { onOpenDraft(d: Draft): void }) {
  const s = useStore();
  if (!s.drafts.length) return null;
  return (
    <section className="drafts" aria-label="Entwürfe">
      <h2 className="h3">Entwürfe <span className="muted">({s.drafts.length})</span></h2>
      <div className="draft-row">
        {[...s.drafts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((d) => <DraftChip key={d.id} d={d} onOpen={() => onOpenDraft(d)} />)}
      </div>
    </section>
  );
}
function DraftChip({ d, onOpen }: { d: Draft; onOpen(): void }) {
  const url = usePhoto((d.photos.front ?? d.photos.back)?.id ? (d.photos.front ?? d.photos.back)!.id + ':t' : undefined);
  return (
    <button type="button" className="draft-chip" onClick={onOpen}>
      {url ? <img src={url} alt="" /> : <span className="ph-mini"><Icon name="edit" /></span>}
      <span><strong>{d.form.name || 'Ohne Namen'}</strong><small>{d.analysisPending ? 'Analyse ausstehend' : 'weiter bearbeiten'}</small></span>
    </button>
  );
}

export function CollectionView({ onOpen, onScan, onOpenDraft, favoritesOnly = false }: { onOpen(beerId: string): void; onScan(): void; onOpenDraft(d: Draft): void; favoritesOnly?: boolean }) {
  const s = useStore();
  const [f, setF] = useState<Filters>(() => ({ ...emptyFilters(), favorites: favoritesOnly }));
  const [sort, setSort] = useState<SortKey>('datum');
  const [view, setView] = useState<'kacheln' | 'liste'>(() => { try { return (localStorage.getItem('malzatlas.view') as 'liste') || 'kacheln'; } catch { return 'kacheln'; } });
  const [showFilters, setShowFilters] = useState(false);
  const filters = { ...f, favorites: favoritesOnly || f.favorites };
  const list = useMemo(() => rows({ beers: s.beers, tastings: s.tastings }, filters, sort), [s.beers, s.tastings, filters.q, filters.origin, filters.drankIn, filters.style, filters.year, filters.abv, filters.favorites, filters.minRating, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const setView2 = (v: 'kacheln' | 'liste') => { setView(v); try { localStorage.setItem('malzatlas.view', v); } catch { /* */ } };
  const origins = [...new Set(s.beers.map((b) => b.originCountry).filter(Boolean))] as string[];
  const drank = [...new Set(s.tastings.map((t) => t.place?.country).filter(Boolean))] as string[];
  const styles = [...new Set(s.beers.map((b) => b.style).filter(Boolean))] as string[];
  const years = [...new Set(s.tastings.map((t) => t.date?.slice(0, 4)).filter(Boolean))].sort().reverse() as string[];
  const activeCount = [f.origin, f.drankIn, f.style, f.year, f.abv, f.minRating ? 'x' : '', !favoritesOnly && f.favorites ? 'x' : ''].filter(Boolean).length;
  const total = s.tastings.length;

  return (
    <div className="wrap content">
      {!favoritesOnly && <DraftStrip onOpenDraft={onOpenDraft} />}
      <div className="tools" role="search">
        <label className="query">
          <Icon name="search" size={19} />
          <span className="sr-only">Suchen</span>
          <input type="search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Bier, Brauerei oder Ort suchen" enterKeyHint="search" />
        </label>
        <button type="button" className={`bordered filter ${showFilters || activeCount ? 'active' : ''}`} aria-expanded={showFilters} aria-controls="filters" onClick={() => setShowFilters(!showFilters)}>
          <Icon name="filter" size={18} /><span>Filter</span>{activeCount > 0 && <b>{activeCount}</b>}
        </button>
        <label className="sort"><Icon name="sort" size={18} /><span className="sr-only">Sortierung</span>
          <span className="select">
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sortierung">
              <option value="datum">Neueste zuerst</option><option value="alt">Älteste zuerst</option><option value="bewertung">Beste Bewertung</option><option value="name">Name A–Z</option>
            </select><Icon name="chevronDown" size={17} />
          </span>
        </label>
        <div className="switch" role="group" aria-label="Ansicht">
          <button type="button" aria-pressed={view === 'kacheln'} onClick={() => setView2('kacheln')} aria-label="Kachelansicht"><Icon name="grid" size={19} /></button>
          <button type="button" aria-pressed={view === 'liste'} onClick={() => setView2('liste')} aria-label="Listenansicht"><Icon name="list" size={19} /></button>
        </div>
      </div>
      {showFilters && (
        <div className="filters" id="filters">
          <label>Herkunft<select value={f.origin} onChange={(e) => setF({ ...f, origin: e.target.value })}><option value="">alle</option>{origins.map((c) => <option key={c} value={c}>{countryName(c)}</option>)}</select></label>
          <label>Getrunken in<select value={f.drankIn} onChange={(e) => setF({ ...f, drankIn: e.target.value })}><option value="">überall</option>{drank.map((c) => <option key={c} value={c}>{countryName(c)}</option>)}</select></label>
          <label>Stil<select value={f.style} onChange={(e) => setF({ ...f, style: e.target.value })}><option value="">alle</option>{styles.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label>Jahr<select value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })}><option value="">alle</option>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
          <label>Alkohol<select value={f.abv} onChange={(e) => setF({ ...f, abv: e.target.value as Filters['abv'] })}><option value="">alle</option><option value="frei">alkoholfrei</option><option value="bis5">bis 5 %</option><option value="5bis8">über 5 bis 8 %</option><option value="ueber8">über 8 %</option></select></label>
          <label>Mindestens<select value={f.minRating} onChange={(e) => setF({ ...f, minRating: +e.target.value })}><option value={0}>jede Bewertung</option>{[3, 3.5, 4, 4.5, 5].map((r) => <option key={r} value={r}>{String(r).replace('.', ',')} Sterne</option>)}</select></label>
          {!favoritesOnly && <label className="check"><input type="checkbox" checked={f.favorites} onChange={(e) => setF({ ...f, favorites: e.target.checked })} /> Nur Favoriten</label>}
          <button type="button" className="soft" onClick={() => setF({ ...emptyFilters(), q: f.q })}>Filter zurücksetzen</button>
        </div>
      )}
      {list.length === 0 ? (
        <div className="empty">
          {total === 0 && !favoritesOnly ? (
            <>
              <HopLogo size={52} />
              <h2>Dein Bierpass ist noch leer</h2>
              <p>Fotografiere Vorder- und Rückseite deines nächsten Biers. Malzatlas liest das Etikett und trägt bekannte Angaben selbst ein.</p>
              <div className="emptyActions">
                <button type="button" className="scan" onClick={onScan}><Icon name="scan" size={19} /> Bier scannen</button>
                <button type="button" className="soft" onClick={() => s.setSampleMode(true)}>Beispieldaten ansehen</button>
              </div>
            </>
          ) : favoritesOnly && !s.beers.some((b) => b.favorite) ? (
            <><Icon name="heart" size={40} /><h2>Noch keine Favoriten</h2><p>Tippe auf das Herz eines Biers, um es hier zu sammeln.</p></>
          ) : (
            <><Icon name="search" size={40} /><h2>Nichts gefunden</h2><p>Ändere Suche oder Filter.</p></>
          )}
        </div>
      ) : (
        <>
          <p className="sr-only" aria-live="polite">{list.length} {list.length === 1 ? 'Bier' : 'Biere'} · {list.reduce((n, r) => n + r.count, 0)} Verkostungen</p>
          <ul className={`grid ${view === 'liste' ? 'rows' : ''}`}>
            {list.map((r) => <li key={r.beer.id} className="card"><BeerCard r={r} onOpen={onOpen} /></li>)}
          </ul>
        </>
      )}
    </div>
  );
}

function Fav({ id, on, name }: { id: string; on: boolean; name: string }) {
  const s = useStore();
  return (
    <button type="button" className={`round favorite ${on ? 'liked' : ''}`} aria-pressed={on} aria-label={on ? `${name} aus Favoriten entfernen` : `${name} als Favorit markieren`} onClick={(e) => { e.stopPropagation(); s.toggleFavorite(id); }}>
      <Icon name={on ? 'heartFill' : 'heart'} size={19} />
    </button>
  );
}

export function BeerCard({ r, onOpen }: { r: Row; onOpen(id: string): void }) {
  const ph = r.latest.photos.front ?? r.latest.photos.back;
  const url = usePhoto(!r.beer.image && ph ? ph.id + ':t' : undefined);
  const { beer: b, latest: t } = r;
  return (
    <>
      <button type="button" className="cardface" onClick={() => onOpen(b.id)} aria-label={`${b.name} öffnen`}>
        <BeerPic beer={b} photoUrl={url}>
          {b.originCountry && <Flag code={b.originCountry} />}
          {r.count > 1 && <span className="count" title={`${r.count} Verkostungen`}>{r.count}×</span>}
        </BeerPic>
        <div className="info">
          <div className="nameLine"><h3>{b.name}{b.variant ? ` ${b.variant}` : ''}</h3><Score value={r.avg} /></div>
          <p className="beertype">{[b.style, abvToText(b.abv)].filter(Boolean).join(' · ') || 'Stil offen'}</p>
          <div className="meta"><span><Icon name="pin" size={15} />{t.place?.name ?? 'Ort offen'}</span>{t.date ? <time dateTime={t.date}>{formatDateDe(t.date, 'monat')}</time> : <time>Datum offen</time>}</div>
        </div>
      </button>
      <Fav id={b.id} on={b.favorite} name={b.name} />
    </>
  );
}
export { countryOptions };
