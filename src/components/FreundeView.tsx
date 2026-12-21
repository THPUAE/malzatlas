import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { feature } from 'topojson-client';
import { useStore } from '../store';
import { Confirm, Flag, Icon, Score } from './ui';
import { cloudConfigured } from '../services/cloud';
import { formatDateDe } from '../lib/dates';
import { countryName } from '../lib/countries';
import { literSumme, literText, type Zeitraum } from '../lib/liter';
import {
  ALLES, anfragen, annehmen, entfernen, FreundeFehler, freigaben, freundeBiere, freundschaften, setzeFreigabe, freundFoto, freundProfilbild, meinBenutzername, nameGueltig, normName, setzeBenutzername, sucheNutzer,
  type Freigabe, type FreundBier, type Freundschaft, type Nutzer,
} from '../services/freunde';
import { mapDataBase, unwrap } from './MapView';
import { loadCities, resolvePlaceText, type City } from '../lib/geo';

const FARBEN = ['#c0392b', '#2471a3', '#7d3c98', '#d68910', '#148f77', '#a04000', '#2e4053', '#b03a2e', '#1e8449', '#6c3483'];
export const farbeVon = (id: string) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return FARBEN[h % FARBEN.length]; };
const kuerzel = (n: string) => n.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '?';
function esc(s: string) { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)); }

export function FreundeView() {
  const s = useStore();
  const [name, setName] = useState<string | null | undefined>(undefined);
  const [fehler, setFehler] = useState<{ text: string; fehlt?: boolean } | null>(null);
  const [liste, setListe] = useState<Freundschaft[]>([]);
  const [biere, setBiere] = useState<FreundBier[]>([]);
  const [fg, setFg] = useState<{ meine: Map<string, Freigabe>; anMich: Map<string, Freigabe>; fehlt: boolean; fotosFehlt?: boolean }>({ meine: new Map(), anMich: new Map(), fehlt: false });
  const [laedt, setLaedt] = useState(false);

  const laden = useCallback(async () => {
    setLaedt(true);
    try {
      const n = await meinBenutzername(); setName(n);
      const [l, b, f] = await Promise.all([freundschaften(), freundeBiere(), freigaben()]);
      setListe(l); setBiere(b); setFg(f); setFehler(null);
    } catch (e) { setFehler({ text: (e as Error).message, fehlt: e instanceof FreundeFehler && e.fehlt }); if (name === undefined) setName(null); }
    finally { setLaedt(false); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (s.session) void laden(); }, [s.session, laden]);

  if (!cloudConfigured() || !s.session) return (
    <div className="wrap content"><div className="empty"><Icon name="users" size={40} /><h2>Freunde brauchen ein Konto</h2>
      <p>Melde dich unter Profil › Konto an. Danach legst du einen Benutzernamen fest, findest Freunde und siehst ihre Biere auf einer eigenen Karte.</p>
      <div className="emptyActions"><button type="button" className="primary" onClick={() => { location.hash = 'profil'; }}><Icon name="user" size={18} />Zum Konto</button></div>
    </div></div>
  );
  if (fehler?.fehlt) return <div className="wrap content"><div className="empty"><Icon name="users" size={40} /><h2>Noch nicht eingerichtet</h2><p>{fehler.text} Die Datei liegt im Projekt unter <code>supabase/freunde.sql</code> und wird einmal im SQL Editor von Supabase ausgeführt.</p></div></div>;
  if (name === undefined) return <p className="wrap note pad" aria-live="polite">Freunde werden geladen …</p>;
  if (!name) return <div className="wrap content freunde"><BenutzernameSetzen onDone={(n) => { setName(n); void laden(); }} /></div>;

  const freunde = liste.filter((f) => f.status === 'freund');
  return (
    <div className="wrap freunde">
      {fehler && <p className="warn" role="alert">{fehler.text}</p>}
      <div className="freundeGrid">
        <section className="paper freundeKarte"><div className="kopf"><h2>Freundeskarte</h2>{laedt ? <small className="note">lädt …</small> : <button type="button" className="linkbtn" onClick={() => void laden()}><Icon name="refresh" size={15} />Aktualisieren</button>}</div>
          {freunde.length ? <FreundeKarte biere={biere} /> : <p className="note">Sobald jemand deine Anfrage annimmt, erscheinen hier seine Biere – nur die deiner Freunde.</p>}
        </section>
        <section className="paper"><h2>Freunde</h2>
          <p className="note">Du bist <b>@{name}</b>.</p>
          <NutzerSuche liste={liste} onChange={laden} />
          <FreundesListe liste={liste} biere={biere} fg={fg} onChange={laden} />
        </section>
      </div>
      <LiterUebersicht freunde={freunde} biere={biere} anMich={fg.anMich} />
      {biere.length > 0 && <Neueste biere={biere} />}
      <p className="note">Freunde sehen von dir Biername, Brauerei, Stil, Land, Datum und Bewertung, dazu Stadt, Menge und Fotos, sofern du das freigibst (Fotos erst, wenn du sie einschaltest). Was jeder einzelne Freund sieht, stellst du in der Freundesliste über „Teilen“ ein. Notizen und Lokalnamen bleiben immer privat. Eine Freundschaft kannst du jederzeit beenden.</p>
    </div>
  );
}

function BenutzernameSetzen({ onDone }: { onDone(n: string): void }) {
  const [v, setV] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  return (
    <section className="paper benutzername">
      <h2>Wähle deinen Benutzernamen</h2>
      <p>Über diesen Namen finden dich deine Freunde. 3–20 Zeichen: Kleinbuchstaben, Ziffern, Punkt und Unterstrich.</p>
      <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { onDone(await setzeBenutzername(v)); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } }}>
        <label className="field"><span>Benutzername</span><input value={v} onChange={(e) => setV(normName(e.target.value))} placeholder="z. B. tim.hopfen" autoCapitalize="none" autoComplete="username" spellCheck={false} maxLength={21} /></label>
        {err && <p className="warn" role="alert">{err}</p>}
        <button type="submit" className="primary" disabled={busy || !nameGueltig(v)}><Icon name="check" size={18} />Speichern</button>
      </form>
    </section>
  );
}

function NutzerSuche({ liste, onChange }: { liste: Freundschaft[]; onChange(): void }) {
  const [q, setQ] = useState(''); const [hits, setHits] = useState<Nutzer[]>([]); const [err, setErr] = useState(''); const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    const n = normName(q); if (n.length < 2) { setHits([]); return; }
    const t = setTimeout(() => { sucheNutzer(n).then(setHits).catch((e) => setErr((e as Error).message)); }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const status = (id: string) => liste.find((f) => f.other === id)?.status;
  return (
    <div className="nutzersuche">
      <label className="field"><span>Freunde finden</span>
        <div className="query"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Benutzername suchen" autoCapitalize="none" spellCheck={false} aria-label="Benutzername suchen" /></div></label>
      {err && <p className="warn">{err}</p>}
      {normName(q).length >= 2 && (
        <ul className="nutzerhits">
          {hits.map((h) => { const st = status(h.user_id); return (
            <li key={h.user_id}><span className="fav" style={{ background: farbeVon(h.user_id) }}>{kuerzel(h.benutzername)}</span><b>@{h.benutzername}</b>
              {st === 'freund' ? <span className="note">Freund</span> : st === 'ausgehend' ? <span className="note">Angefragt</span> :
                <button type="button" className="primary small" disabled={busy === h.user_id} onClick={async () => { setBusy(h.user_id); try { await anfragen(h.user_id); onChange(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } }}>
                  <Icon name="plus" size={16} />{st === 'eingehend' ? 'Annehmen' : 'Hinzufügen'}</button>}
            </li>); })}
          {!hits.length && <li className="note">Niemand mit diesem Namen gefunden.</li>}
        </ul>
      )}
    </div>
  );
}

function FreundesListe({ liste, biere, fg, onChange }: { liste: Freundschaft[]; biere: FreundBier[]; fg: { meine: Map<string, Freigabe>; anMich: Map<string, Freigabe>; fehlt: boolean; fotosFehlt?: boolean }; onChange(): void }) {
  const [offen, setOffen] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [ende, setEnde] = useState<Freundschaft | null>(null);
  const run = async (f: () => Promise<void>) => { try { setErr(''); await f(); onChange(); } catch (e) { setErr((e as Error).message); } };
  const ein = liste.filter((f) => f.status === 'eingehend'), aus = liste.filter((f) => f.status === 'ausgehend'), fr = liste.filter((f) => f.status === 'freund');
  const anzahl = (id: string) => biere.filter((b) => b.freund === id).length;
  const avatare = useFreundAvatare(fr.map((f) => f.other));
  return (
    <div className="freundesliste">
      {err && <p className="warn" role="alert">{err}</p>}
      {ein.length > 0 && <><h3>Anfragen an dich</h3><ul>{ein.map((f) => (
        <li key={f.other}><span className="fav" style={{ background: farbeVon(f.other) }}>{kuerzel(f.name)}</span><b>@{f.name}</b>
          <button type="button" className="primary small" onClick={() => run(() => annehmen(f.other))}><Icon name="check" size={16} />Annehmen</button>
          <button type="button" className="soft small" onClick={() => run(() => entfernen(f.other))}>Ablehnen</button></li>))}</ul></>}
      <h3>Deine Freunde ({fr.length})</h3>
      {fr.length ? <ul>{fr.map((f) => (
        <li key={f.other} className="freundzeile"><div className="zeile"><Fav id={f.other} name={f.name} bild={avatare[f.other]} /><span><b>@{f.name}</b><small>{anMichText(fg.anMich.get(f.other), anzahl(f.other))}</small></span>
          <button type="button" className="soft small" aria-expanded={offen === f.other} onClick={() => setOffen(offen === f.other ? null : f.other)}>Teilen</button></div>
          {offen === f.other && <FreigabeEinstellen name={f.name} wert={fg.meine.get(f.other) ?? ALLES} fehlt={fg.fehlt} fotosFehlt={!!fg.fotosFehlt} onSave={(v) => run(() => setzeFreigabe(f.other, v))} onEnde={() => setEnde(f)} />}</li>))}</ul>
        : <p className="note">Noch keine Freunde. Suche oben nach einem Benutzernamen.</p>}
      {aus.length > 0 && <><h3>Gesendete Anfragen</h3><ul>{aus.map((f) => (
        <li key={f.other}><span className="fav" style={{ background: farbeVon(f.other) }}>{kuerzel(f.name)}</span><b>@{f.name}</b><span className="note">wartet</span>
          <button type="button" className="linkbtn" onClick={() => run(() => entfernen(f.other))}>Zurückziehen</button></li>))}</ul></>}
      {ende && <Confirm title="Freundschaft beenden?" text={`@${ende.name} sieht dann deine Biere nicht mehr und du nicht mehr die von @${ende.name}.`} confirmLabel="Beenden" danger
        onCancel={() => setEnde(null)} onConfirm={() => { const o = ende.other; setEnde(null); void run(() => entfernen(o)); }} />}
    </div>
  );
}

function anMichText(f: Freigabe | undefined, n: number) {
  if (f && !f.biere) return 'teilt keine Biere mit dir';
  const teile = [`${n} ${n === 1 ? 'Bier' : 'Biere'}`];
  if (f && !f.ort) teile.push('ohne Orte'); if (f && !f.menge) teile.push('ohne Mengen');
  return teile.join(' · ');
}

function FreigabeEinstellen({ name, wert, fehlt, fotosFehlt, onSave, onEnde }: { name: string; wert: Freigabe; fehlt: boolean; fotosFehlt: boolean; onSave(v: Freigabe): void; onEnde(): void }) {
  const [v, setV] = useState<Freigabe>(wert);
  const set = (k: keyof Freigabe, x: boolean) => { const n = { ...v, [k]: x }; setV(n); onSave(n); };
  return (
    <div className="freigabe" role="group" aria-label={`Was @${name} von dir sieht`}>
      <p className="note">Was <b>@{name}</b> von dir sieht:</p>
      {fehlt && <p className="warn">Diese Einstellung ist auf dem Server noch nicht eingerichtet (supabase/freigaben.sql).</p>}
      <label className="switch"><input type="checkbox" checked={v.biere} disabled={fehlt} onChange={(e) => set('biere', e.target.checked)} /> Meine Biere zeigen</label>
      <label className="switch"><input type="checkbox" checked={v.biere && v.ort} disabled={fehlt || !v.biere} onChange={(e) => set('ort', e.target.checked)} /> Wo ich getrunken habe (Stadt, Freundeskarte)</label>
      <label className="switch"><input type="checkbox" checked={v.biere && v.menge} disabled={fehlt || !v.biere} onChange={(e) => set('menge', e.target.checked)} /> Wie viel ich getrunken habe (Liter)</label>
      <label className="switch"><input type="checkbox" checked={v.biere && v.fotos} disabled={fehlt || fotosFehlt || !v.biere} onChange={(e) => set('fotos', e.target.checked)} /> Fotos meiner Biere (kleines Vorschaubild)</label>
      {fotosFehlt && <p className="note">Fotos teilen ist auf dem Server noch nicht eingerichtet (supabase/freunde-fotos.sql).</p>}
      <button type="button" className="linkbtn" onClick={onEnde}>Freundschaft beenden</button>
    </div>
  );
}

/** Lädt die Vorschaubilder der Freunde (nur vorhanden, wenn der Freund Fotos mit dir teilt). */
function useFreundFotos(biere: FreundBier[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = biere.map((b) => b.foto ?? '').join('|');
  useEffect(() => {
    let on = true;
    for (const p of new Set(biere.map((b) => b.foto).filter(Boolean) as string[])) {
      void freundFoto(p).then((u) => { if (on && u) setUrls((x) => (x[p] ? x : { ...x, [p]: u })); });
    }
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return urls;
}

/** Profilbilder der Freunde (sichtbar für bestätigte Freunde). */
function useFreundAvatare(ids: string[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = [...new Set(ids)].sort().join('|');
  useEffect(() => {
    let on = true;
    for (const id of new Set(ids)) void freundProfilbild(id).then((u) => { if (on && u) setUrls((x) => (x[id] ? x : { ...x, [id]: u })); });
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return urls;
}

/** Rundes Profilbild eines Freundes, sonst seine Initialen. */
function Fav({ id, name, bild }: { id: string; name: string; bild?: string }) {
  return bild
    ? <img className="fav favbild" src={bild} alt="" style={{ borderColor: farbeVon(id) }} />
    : <span className="fav" style={{ background: farbeVon(id) }}>{kuerzel(name)}</span>;
}

function FreundeKarte({ biere }: { biere: FreundBier[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.MarkerClusterGroup | null>(null);
  const [full, setFull] = useState(false);
  // Ältere Einträge mit nur eingetipptem Ort (z. B. „Palma“) hier auf dem Gerät einer Stadt zuordnen
  const [staedte, setStaedte] = useState<City[] | null>(null);
  const brauchtListe = biere.some((b) => b.ort?.name && typeof b.ort.lat !== 'number');
  useEffect(() => { if (brauchtListe && !staedte) loadCities().then(setStaedte).catch(() => undefined); }, [brauchtListe, staedte]);
  const aufgeloest = useMemo(() => biere.map((b) => {
    if (!staedte || !b.ort?.name || typeof b.ort.lat === 'number') return b;
    const c = resolvePlaceText(staedte, b.ort.name);
    return c ? { ...b, ort: { ...b.ort, name: c.name, country: c.country, lat: c.lat, lon: c.lon } } : b;
  }), [biere, staedte]);
  const mitOrt = useMemo(() => aufgeloest.filter((b) => typeof b.ort?.lat === 'number' && typeof b.ort?.lon === 'number'), [aufgeloest]);
  const ohneOrt = aufgeloest.filter((b) => !(typeof b.ort?.lat === 'number' && typeof b.ort?.lon === 'number'));
  const fotos = useFreundFotos(mitOrt);
  const avatare = useFreundAvatare(mitOrt.map((b) => b.freund));
  const gepasst = useRef<FreundBier[] | null>(null);
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { worldCopyJump: true, zoomControl: false, minZoom: 1, maxZoom: 12, zoomSnap: 0.25, maxBounds: [[-85, -400], [85, 400]], maxBoundsViscosity: 0.8 }).setView([30, 10], 2);
    L.control.zoom({ position: 'topright' }).addTo(m); m.attributionControl.setPrefix(false);
    fetch(mapDataBase() + 'data/countries-50m.json').then((r) => r.json()).then((topo) => {
      L.geoJSON(unwrap(feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection), { style: { color: '#b4c2a4', weight: 0.8, fillColor: '#eef0dc', fillOpacity: 1 }, interactive: false, attribution: 'Natural Earth · Leaflet' }).addTo(m).bringToBack();
    }).catch(() => undefined);
    layer.current = L.markerClusterGroup({ animate: false, showCoverageOnHover: false, maxClusterRadius: 44, iconCreateFunction: (c) => L.divIcon({ html: `<span>${c.getChildCount()}</span>`, className: 'cluster', iconSize: [44, 44] }) }).addTo(m);
    map.current = m;
    return () => { m.stop(); m.off(); m.remove(); map.current = null; layer.current = null; };
  }, []);
  useEffect(() => {
    const lg = layer.current, m = map.current; if (!lg || !m) return;
    lg.clearLayers();
    for (const b of mitOrt) {
      const n = b.benutzername ?? '?';
      const url = b.foto ? fotos[b.foto] : undefined;
      const av = avatare[b.freund];
      const fb = farbeVon(b.freund);
      // Links das Bier, rechts das Profilbild; fehlt eins, füllt das andere den Kreis
      const bilder = [url, av].filter(Boolean) as string[];
      const icon = bilder.length
        ? L.divIcon({ className: 'fpin foto', html: `<span class="fbild${bilder.length === 2 ? ' geteilt' : ''}" style="border-color:${fb}">${bilder.map((u) => `<img src="${esc(u)}" alt="">`).join('')}</span><i style="background:${fb}">${esc(kuerzel(n))}</i>`, iconSize: [48, 48], iconAnchor: [24, 24] })
        : L.divIcon({ className: 'fpin', html: `<span style="background:${fb}">${esc(kuerzel(n))}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] });
      const ort = [b.ort?.name, b.ort?.country ? countryName(b.ort.country) : ''].filter(Boolean).join(', ');
      L.marker([b.ort!.lat!, b.ort!.lon!], { icon, title: `@${n}: ${b.bier ?? 'Bier'}` }).bindPopup(
        `<div class="fpop">${url ? `<img src="${esc(url)}" alt="">` : ''}<b class="fpopvon" style="color:${farbeVon(b.freund)}">${av ? `<img class="fpopav" src="${esc(av)}" alt="" style="border-color:${farbeVon(b.freund)}">` : ''}von @${esc(n)}</b><strong>${esc(b.bier ?? 'Unbekanntes Bier')}</strong>${b.stil ? `<small>${esc(b.stil)}</small>` : ''}<small>${esc(ort)}${b.datum ? ' · ' + esc(formatDateDe(b.datum)) : ''}</small></div>`,
      ).addTo(lg);
    }
    // Nur neu einpassen, wenn sich die Biere ändern – nicht, wenn ein Foto nachlädt
    if (mitOrt.length && gepasst.current !== mitOrt) { gepasst.current = mitOrt; const bd = L.latLngBounds(mitOrt.map((b) => [b.ort!.lat!, b.ort!.lon!] as [number, number])); m.fitBounds(bd.pad(0.3), { maxZoom: 6, animate: false }); }
  }, [mitOrt, fotos, avatare]);
  useEffect(() => { const t = setTimeout(() => map.current?.invalidateSize(), 60); return () => clearTimeout(t); }, [full]);
  return (
    <>
      <div className={`canvasWrap fkarte ${full ? 'full' : ''}`}>
        <div ref={el} className="canvas" role="region" aria-label="Karte mit den Bieren deiner Freunde" />
        <div className="mapbtns"><button type="button" className="round" aria-label={full ? 'Vollbild beenden' : 'Freundeskarte im Vollbild'} onClick={() => setFull(!full)}><Icon name={full ? 'shrink' : 'fullscreen'} size={18} /></button></div>
      </div>
      {ohneOrt.length > 0 && (
        <details className="note ohneort">
          <summary>{ohneOrt.length} {ohneOrt.length === 1 ? 'Bier ist' : 'Biere sind'} nicht auf der Karte</summary>
          <ul>{ohneOrt.map((b) => (
            <li key={b.freund + b.verkostung}><b>@{b.benutzername ?? '?'}</b>: {b.bier ?? 'Unbekanntes Bier'}{b.datum ? ` (${formatDateDe(b.datum)})` : ''} – {b.ort?.name ? `Ort „${b.ort.name}“ nicht gefunden` : 'kein Ort angegeben oder nicht geteilt'}</li>
          ))}</ul>
        </details>
      )}
    </>
  );
}

function LiterUebersicht({ freunde, biere, anMich }: { freunde: Freundschaft[]; biere: FreundBier[]; anMich: Map<string, Freigabe> }) {
  const s = useStore();
  const [z, setZ] = useState<Zeitraum>('gesamt');
  // Beispieldaten zählen nicht mit
  const ich = literSumme(s.sampleMode ? [] : s.tastings.map((t) => ({ date: t.date, ml: t.volumeMl })), z);
  const rows = [{ id: 'ich', name: 'Du', farbe: 'var(--green)', ...ich },
    ...freunde.filter((f) => { const g = anMich.get(f.other); return !g || (g.biere && g.menge); }).map((f) => ({ id: f.other, name: '@' + f.name, farbe: farbeVon(f.other), ...literSumme(biere.filter((b) => b.freund === f.other).map((b) => ({ date: b.datum, ml: b.menge_ml })), z) }))]
    .sort((a, b) => b.liter - a.liter);
  const max = Math.max(0.01, ...rows.map((r) => r.liter));
  return (
    <section className="paper literbox" aria-label="Getrunkene Liter">
      <div className="kopf"><h2>Getrunkene Liter</h2>
        <div className="segmented" role="group" aria-label="Zeitraum">{(['gesamt', 'jahr', 'monat'] as const).map((k) => <button key={k} type="button" aria-pressed={z === k} onClick={() => setZ(k)}>{k === 'gesamt' ? 'Gesamt' : k === 'jahr' ? 'Dieses Jahr' : 'Dieser Monat'}</button>)}</div></div>
      <ul className="literliste">{rows.map((r, i) => (
        <li key={r.id} className={r.id === 'ich' ? 'ich' : ''}>
          <span className="rang">{i + 1}.</span><b>{r.name}</b><span className="liter">{literText(r.liter)}</span>
          <div className="meter" role="img" aria-label={`${literText(r.liter)}`}><div style={{ width: `${(r.liter / max) * 100}%`, background: r.farbe }} /></div>
          <small>{r.mitMenge} {r.mitMenge === 1 ? 'Bier' : 'Biere'} mit Menge{r.ohneMenge ? ` · ${r.ohneMenge} ohne Mengenangabe (nicht mitgezählt)` : ''}</small>
        </li>))}</ul>
      {freunde.some((f) => { const g = anMich.get(f.other); return g && (!g.biere || !g.menge); }) && <p className="note">Nicht in der Rangliste, weil sie keine Mengen mit dir teilen: {freunde.filter((f) => { const g = anMich.get(f.other); return g && (!g.biere || !g.menge); }).map((f) => '@' + f.name).join(', ')}.</p>}
      <p className="note">Gezählt wird die Menge, die beim Eintrag angegeben ist (z. B. „0,5 l“ vom Etikett oder beim Glas/Fass gewählt).</p>
    </section>
  );
}

function Neueste({ biere }: { biere: FreundBier[] }) {
  const top = biere.slice(0, 12);
  const fotos = useFreundFotos(top);
  const avatare = useFreundAvatare(top.map((b) => b.freund));
  return (
    <section className="paper neueste"><h2>Zuletzt bei deinen Freunden</h2>
      <ul>{top.map((b) => (
        <li key={b.freund + b.verkostung}>{b.foto && fotos[b.foto] ? <img className="fthumb" src={fotos[b.foto]} alt="" style={{ borderColor: farbeVon(b.freund) }} /> : <Fav id={b.freund} name={b.benutzername ?? '?'} bild={avatare[b.freund]} />}
          <span><b>{b.bier ?? 'Unbekanntes Bier'}</b><small>@{b.benutzername} · {[b.stil, b.ort?.name].filter(Boolean).join(' · ')}{b.datum ? ' · ' + formatDateDe(b.datum) : ''}</small></span>
          {b.land && <Flag code={b.land} />}{b.bewertung != null && <Score value={b.bewertung} />}
        </li>))}</ul>
    </section>
  );
}
