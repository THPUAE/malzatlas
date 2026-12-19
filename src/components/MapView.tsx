import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { feature } from 'topojson-client';
import { useStore } from '../store';
import { Flag, Icon, Score, toneOf } from './ui';
import { formatDateDe } from '../lib/dates';
import { BierErinnerung } from './BierErinnerung';
import { buildGroups, type Group, type Item, type Mode } from '../lib/mapgroups';


let dataBase = '';
export function setMapDataBase(u: string) { dataBase = u; }
export const mapDataBase = () => dataBase;

/** Ringe, die die Datumsgrenze kreuzen, ohne Sprung zeichnen (sonst entstehen Linien quer über die Karte). */
export function unwrap(fc: GeoJSON.FeatureCollection): GeoJSON.FeatureCollection {
  const ring = (r: number[][]) => { const out: number[][] = []; let off = 0; r.forEach((pt, i) => { if (i) { const d = pt[0] - r[i - 1][0]; if (d > 180) off -= 360; else if (d < -180) off += 360; } out.push([pt[0] + off, pt[1]]); }); return out; };
  for (const f of fc.features) {
    const g = f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
    if (g?.type === 'Polygon') g.coordinates = g.coordinates.map(ring);
    else if (g?.type === 'MultiPolygon') g.coordinates = g.coordinates.map((p) => p.map(ring));
  }
  return fc;
}

function esc(s: string) { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)); }

export function MapView({ onOpen, title }: { onOpen(beerId: string): void; title: string }) {
  const s = useStore();
  const [mode, setMode] = useState<Mode>('trinkorte');
  const [sel, setSel] = useState<Group | null>(null);
  const [mapErr, setMapErr] = useState('');
  const [tileNote, setTileNote] = useState('');
  const [full, setFull] = useState(false);
  // Vollbild: Karte füllt den ganzen Bildschirm (funktioniert auch auf dem iPhone, ohne Browser-Vollbildmodus).
  useEffect(() => {
    const t = setTimeout(() => map.current?.invalidateSize(), 60);
    if (!full) return () => clearTimeout(t);
    document.body.classList.add('noscroll');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    document.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); document.body.classList.remove('noscroll'); document.removeEventListener('keydown', onKey); };
  }, [full]);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.MarkerClusterGroup | null>(null);
  const { groups, without } = useMemo(() => buildGroups(s.beers, s.tastings, mode), [s.beers, s.tastings, mode]);

  // Fotos der Marker laden
  useEffect(() => { for (const g of groups) { const t = g.items[0].tasting; const p = t?.photos.front ?? t?.photos.back; if (p) s.requestPhoto(p.id + ':t'); } }, [groups]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!el.current || map.current) return;
    try {
      const m = L.map(el.current, { worldCopyJump: true, zoomControl: false, minZoom: 1, maxZoom: 12, attributionControl: true, zoomSnap: 0.25, maxBounds: [[-85, -400], [85, 400]], maxBoundsViscosity: 0.8 }).setView([30, 10], 2);
      L.control.zoom({ position: 'topright' }).addTo(m);
      m.attributionControl.setPrefix(false);
      map.current = m;
      // Eigene Grundkarte aus Natural Earth (wie in der Vorlage): funktioniert offline und ohne externe Kartendienste.
      fetch(dataBase + 'data/countries-50m.json').then((r) => r.json()).then((topo) => {
        const geo = unwrap(feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection);
        L.geoJSON(geo, { style: { color: '#b4c2a4', weight: 0.8, fillColor: '#eef0dc', fillOpacity: 1 }, interactive: false, attribution: 'Natural Earth · GeoNames · Leaflet' }).addTo(m);
      }).catch(() => setTileNote('Länderumrisse nicht geladen.'));
      layer.current = L.markerClusterGroup({
        showCoverageOnHover: false, maxClusterRadius: 48, zoomToBoundsOnClick: false,
        iconCreateFunction: (c) => L.divIcon({ html: `<span>${c.getChildCount()}</span>`, className: 'cluster', iconSize: [46, 46] }),
      }).addTo(m);
      // Tipp auf einen Kreis mit Zahl: alle Biere darin auflisten und hineinzoomen
      layer.current.on('clusterclick', (e: L.LeafletEvent) => {
        const cl = (e as L.LeafletEvent & { layer: L.MarkerCluster }).layer;
        const gs: Group[] = cl.getAllChildMarkers().map((x: L.Marker) => (x as L.Marker & { grp?: Group }).grp).filter((x: Group | undefined): x is Group => !!x);
        if (gs.length) {
          const labels: string[] = [...new Set(gs.map((x) => x.label))];
          const items = gs.flatMap((x) => x.items);
          setSel({ key: 'cluster:' + gs.map((x) => x.key).join(','), label: labels.length === 1 ? labels[0] : `${labels.length} Orte`, sub: labels.length === 1 ? gs[0].sub : labels.slice(0, 4).join(', ') + (labels.length > 4 ? ' …' : ''), lat: cl.getLatLng().lat, lon: cl.getLatLng().lng, items, exact: gs.every((x) => x.exact) });
        }
        if (m.getZoom() < m.getMaxZoom()) cl.zoomToBounds({ padding: [40, 40] }); else cl.spiderfy();
      });
    } catch (e) { setMapErr(`Die Karte konnte nicht geladen werden (${(e as Error).message}). Hier ist die Ortsliste.`); }
    return () => { map.current?.remove(); map.current = null; layer.current = null; };
  }, []);

  const urlsKey = groups.map((g) => { const t = g.items[0].tasting; const p = t?.photos.front ?? t?.photos.back; return p ? s.photoUrl(p.id + ':t') ?? '' : ''; }).join('|');
  useEffect(() => {
    const lg = layer.current; if (!lg) return;
    lg.clearLayers();
    for (const g of groups) {
      const it = g.items[0]; const t = it.tasting; const p = t?.photos.front ?? t?.photos.back;
      const url = it.beer.image ?? (p ? s.photoUrl(p.id + ':t') : undefined);
      const count = g.items.length;
      const img = url ? `<img class="${it.beer.image ? 'product' : 'photo'}" src="${esc(url)}" alt="">` : '';
      const html = `<div class="locmarker ${g.exact ? '' : 'approx'}"><div class="beermarker" style="--tone:${toneOf(it.beer)}">${img}</div>${count > 1 ? `<b>${count}</b>` : ''}</div>`;
      const mk = L.marker([g.lat, g.lon], { icon: L.divIcon({ html, className: 'mk', iconSize: [52, 60], iconAnchor: [26, 58] }), title: `${g.label}: ${count} ${count === 1 ? 'Eintrag' : 'Einträge'}`, keyboard: true, alt: g.label });
      (mk as L.Marker & { grp?: Group }).grp = g;
      mk.on('click', () => setSel(g));
      lg.addLayer(mk);
    }
    fitAll(false);
  }, [groups, urlsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  function fitAll(animate = true) {
    const m = map.current; if (!m) return;
    if (!groups.length) { m.setView([30, 10], 2, { animate }); return; }
    const b = L.latLngBounds(groups.map((g) => [g.lat, g.lon] as [number, number]));
    m.fitBounds(b.pad(0.3), { maxZoom: 9, animate });
    const minZ = m.getSize().x > 560 ? 2 : 1;
    if (m.getZoom() < minZ) m.setZoom(minZ, { animate });
  }

  const sorted = [...groups].sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label, 'de'));
  return (
    <section className="wrap atlas">
      <div className="maphead">
        <div className="titleline"><h1>{title}</h1>{s.sampleMode && <button type="button" className="demo" onClick={() => s.setSampleMode(false)} aria-label="Beispieldaten ausblenden">Beispieldaten <Icon name="close" size={13} /></button>}</div>
        <div className="segmented" role="group" aria-label="Kartenansicht">
          <button type="button" aria-pressed={mode === 'trinkorte'} onClick={() => { setMode('trinkorte'); setSel(null); }}><Icon name="pin" size={18} />Trinkorte</button>
          <button type="button" aria-pressed={mode === 'herkunft'} onClick={() => { setMode('herkunft'); setSel(null); }}><Icon name="beer" size={18} />Bierherkunft</button>
        </div>
      </div>
      <div className="atlasGrid">
        <div className="atlasLeft">
        <div className={`canvasWrap${full ? ' full' : ''}`} role={full ? 'dialog' : undefined} aria-modal={full || undefined} aria-label={full ? 'Karte im Vollbild' : undefined}>
          {!mapErr && <div ref={el} id="map" role="region" aria-label={mode === 'trinkorte' ? 'Karte der Trinkorte' : 'Karte der Bierherkunft'} />}
          {mapErr && <p className="warn">{mapErr}</p>}
          <div className="mapbtns">
            <button type="button" onClick={() => setFull(!full)} aria-label={full ? 'Vollbild beenden' : 'Karte im Vollbild'} title={full ? 'Vollbild beenden' : 'Vollbild'}><Icon name={full ? 'shrink' : 'fullscreen'} size={19} /></button>
            <button type="button" id="fit" onClick={() => { setSel(null); fitAll(); }} aria-label="Alle Orte zeigen" title="Alle Orte zeigen"><Icon name="globe" size={19} /></button>
          </div>
          {sel && (
            <div className="fullsel paper" role="region" aria-label={`Biere in ${sel.label}`}>
              <div className="fullselhead"><div><h2>{sel.label}</h2><p className="placemeta">{sel.sub} · {sel.items.length} {sel.items.length === 1 ? 'Eintrag' : 'Einträge'}</p></div>
                <button type="button" className="round cross" onClick={() => setSel(null)} aria-label="Ort schließen"><Icon name="close" size={18} /></button></div>
              <ItemList items={sel.items} onOpen={(id) => { setFull(false); onOpen(id); }} />
            </div>
          )}
        </div>
          <BierErinnerung onOpen={onOpen} />
        </div>
        <div id="places" className="paper" aria-live="polite">
          {sel ? (
            <>
              <button type="button" className="linkbtn allplaces" onClick={() => setSel(null)}><Icon name="back" size={17} />Alle Orte</button>
              <h2>{sel.label}</h2>
              <p className="placemeta">{sel.sub}{sel.exact ? '' : ' · Land der Marke, kein belegter Ort'} · {sel.items.length} {sel.items.length === 1 ? 'Eintrag' : 'Einträge'}</p>
              <ItemList items={sel.items} onOpen={onOpen} />
            </>
          ) : (
            <>
              <h2>{sorted.length} {sorted.length === 1 ? 'Ort' : 'Orte'}</h2>
              {!sorted.length && <p className="note">{mode === 'trinkorte' ? 'Noch keine Trinkorte. Wähle beim Speichern eine Stadt.' : 'Noch keine Herkunft eingetragen.'}</p>}
              {sorted.map((g) => {
                const it = g.items[0]; const p = it.tasting?.photos.front ?? it.tasting?.photos.back; const url = it.beer.image ?? (p ? s.photoUrl(p.id + ':t') : undefined);
                return (
                  <button type="button" key={g.key} className="placeBtn" onClick={() => { setSel(g); map.current?.setView([g.lat, g.lon], g.exact ? 7 : 4); }}>
                    <span className="thumb" style={{ ['--tone' as string]: toneOf(it.beer) }}>{url && <img className={it.beer.image ? 'product' : 'photo'} src={url} alt="" />}</span>
                    <span><b>{g.label}</b><small>{g.sub}</small></span>
                    <b>{g.items.length}</b><Icon name="chevronRight" size={17} />
                  </button>
                );
              })}
              {without.length > 0 && (
                <details>
                  <summary>Ohne Kartenpunkt ({without.length})</summary>
                  <ItemList items={without} onOpen={onOpen} />
                </details>
              )}
            </>
          )}
        </div>
      </div>
      <p className="note">{mode === 'trinkorte' ? 'Trinkorte zeigen das Stadtzentrum, nie deine genaue Position.' : 'Bierherkunft zeigt den Markenursprung; ist nur das Land bekannt, steht der Punkt in der Landesmitte.'}{tileNote ? ` ${tileNote}` : ''}</p>
    </section>
  );
}

function ItemList({ items, onOpen }: { items: Item[]; onOpen(id: string): void }) {
  const s = useStore();
  return (
    <div>
      {items.map(({ beer, tasting }) => {
        const p = tasting?.photos.front ?? tasting?.photos.back;
        const url = beer.image ?? (p ? s.photoUrl(p.id + ':t') : undefined);
        return (
          <button type="button" className="mini" key={(tasting?.id ?? '') + beer.id} onClick={() => onOpen(beer.id)}>
            <span className="thumb" style={{ ['--tone' as string]: toneOf(beer) }}>{url && <img className={beer.image ? 'product' : 'photo'} src={url} alt="" />}</span>
            <span><b>{beer.originCountry && <Flag code={beer.originCountry} />} {beer.name}</b><small>{tasting ? `${formatDateDe(tasting.date, 'monat')} · ${tasting.place?.name ?? 'Ort offen'}` : ''}</small></span>
            <Score value={tasting?.rating} />
          </button>
        );
      })}
    </div>
  );
}
