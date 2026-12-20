import { useEffect, useRef, useState } from 'react';
import { useStore, usePhoto } from '../store';
import type { Container, Draft, PhotoMeta, PhotoRef, PhotoSide, ReviewForm, Suggestion } from '../types';
import { Icon, Modal } from './ui';
import { Review } from './Review';
import { emptyForm, applySuggestions } from '../lib/fields';
import { mergePhotoMeta } from '../lib/merge';
import { readPhotoMeta } from '../lib/exif';
import { ACCEPTED, decodeAny, render, sha256, ImageFormatError } from '../lib/image';
import { newId, nowIso } from '../lib/ids';
import { todayLocal, timeLocal } from '../lib/dates';
import { cityToPlace, loadCities, resolvePlaceText, reverseGeocode } from '../lib/geo';
import { detectBarcode } from '../services/barcode';
import { analysisAvailability, analyzeImages } from '../services/analysis';
import { lookupBarcode } from '../services/catalog';
import { loadBeerDb, lookupDbBarcode, countryFromBarcode } from '../services/beerdb';
import { recognizeText, ocrEnabled, ocrAvailable, nameFromLines } from '../services/ocr';
import { lexiconFor } from '../lib/lexicon';
import { refineForm } from '../lib/refine';
import { BarcodeScanner } from './BarcodeScanner';
import { adresseVon, type Adresse } from '../services/adresse';
import { canGeolocate, isArtifact, locateOnce } from '../services/platform';
import { buildRecords, duplicateHint, formFromRecords, findMatches } from '../lib/collection';
import { abvToText } from '../lib/parse';
import { FassSuche } from './FassSuche';
import { teileBier } from '../services/gemeinschaft';
import type { SearchHit } from '../lib/beersearch';

type Stage = 'quelle' | 'fotos' | 'analyse' | 'pruefen' | 'fass' | 'fassfoto';
const SIDE_LABEL: Record<PhotoSide, string> = { front: 'Vorderseite', back: 'Rückseite' };
const CONSENT_KEY = 'malzatlas.aiConsent';
const getConsent = () => { try { return localStorage.getItem(CONSENT_KEY) ?? ''; } catch { return ''; } };

interface Step { label: string; state: 'wartet' | 'läuft' | 'fertig' | 'übersprungen' | 'fehler'; note?: string }

export interface ScanInit { draft?: Draft; beerId?: string; editTastingId?: string; source?: Draft['source'] }

export function ScanFlow({ init, onClose, onSaved }: { init: ScanInit; onClose(): void; onSaved(beerId: string): void }) {
  const s = useStore();
  const editT = init.editTastingId ? s.tastings.find((t) => t.id === init.editTastingId) : undefined;
  const editB = editT ? s.beers.find((b) => b.id === editT.beerId) : undefined;
  const retasteB = init.beerId ? s.beers.find((b) => b.id === init.beerId) : undefined;
  const [draft, setDraft] = useState<Draft>(() => {
    if (init.draft) return init.draft;
    const form = editB ? formFromRecords(editB, editT) : retasteB ? formFromRecords(retasteB) : emptyForm();
    return { id: editT ? editT.id : newId('d'), createdAt: nowIso(), updatedAt: nowIso(), source: init.source ?? 'galerie', photos: editT ? { ...editT.photos } : {}, photoMeta: {}, form, beerId: editB?.id ?? retasteB?.id };
  });
  const [stage, setStage] = useState<Stage>(init.draft ? 'pruefen' : editT ? 'pruefen' : init.source === 'manuell' ? 'pruefen' : 'fotos');
  const [busySide, setBusySide] = useState<PhotoSide | null>(null);
  const [photoErr, setPhotoErr] = useState('');
  const [steps, setSteps] = useState<Step[]>([]);
  const [consentAsk, setConsentAsk] = useState<null | { provider: string; resolve(v: 'once' | 'always' | 'no'): void }>(null);
  const [saving, setSaving] = useState(false);
  const [dupWarn, setDupWarn] = useState<string | null>(null);
  const [linkBeer, setLinkBeer] = useState<string | 'neu' | null>(draft.beerId ?? null);
  const [locNote, setLocNote] = useState('');
  const [scanner, setScanner] = useState(false);
  const [bcNote, setBcNote] = useState('');
  const [adrNote, setAdrNote] = useState('');
  /** Straße/Hausnummer per OpenStreetMap: nur die Koordinaten gehen raus, gespeichert wird nur der Text. */
  const adrP = useRef<Promise<Adresse | null> | null>(null);
  /** Startet die Abfrage; übernommen wird erst mit adresseAnwenden(), nachdem der Ablauf sein Formular gesetzt hat. */
  function adresseHolen(lat: number, lon: number) { adrP.current = adresseVon(lat, lon).catch(() => null); }
  async function adresseAnwenden() {
    const p = adrP.current; adrP.current = null;
    if (!p) return;
    try {
      const a = await p;
      if (!a) return;
      setDraft((d) => {
        let f = d.form;
        if (!f.address?.trim() && !f.meta.address?.touched) f = { ...f, address: a.strasse, meta: { ...f.meta, address: { status: 'prüfen', source: 'gerät', evidence: 'Aus dem Standort ermittelt (Adressdaten © OpenStreetMap-Mitwirkende)' } } };
        if (a.lokal && !f.venue.trim() && !f.meta.venue?.touched) f = { ...f, venue: a.lokal, meta: { ...f.meta, venue: { status: 'prüfen', source: 'gerät', evidence: 'Lokal in der Nähe laut OpenStreetMap' } } };
        return f === d.form ? d : { ...d, form: f };
      });
      setAdrNote('Adressdaten © OpenStreetMap-Mitwirkende – bitte prüfen.');
    } catch { /* Adresse ist optional */ }
  }
  const [unerkannt, setUnerkannt] = useState(false);
  const [glasPopup, setGlasPopup] = useState<null | 'glas' | 'unerkannt'>(null);
  const [fassHit, setFassHit] = useState<{ hit: SearchHit | null; name: string } | null>(null);
  const [fassMenge, setFassMenge] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const consentRef = useRef<((v: 'once' | 'always' | 'no') => void) | null>(null);
  const abortAll = () => { abortRef.current?.abort(); consentRef.current?.('no'); };
  const savedRef = useRef(false);
  /** GPS-Rohdaten nur im Arbeitsspeicher. */
  const gpsRef = useRef<Partial<Record<PhotoSide, PhotoMeta['gps']>>>({});
  const fileRefs = { kamera: useRef<HTMLInputElement>(null), galerie: useRef<HTMLInputElement>(null) };
  const pendingSide = useRef<PhotoSide>('front');
  const isEdit = !!editT;

  const setForm = (f: ReviewForm | ((f: ReviewForm) => ReviewForm)) => setDraft((d) => ({ ...d, form: typeof f === 'function' ? f(d.form) : f, updatedAt: nowIso() }));

  /** Live gescannter Barcode: in Sammlung, Bierdatenbank und (falls an) Open Food Facts nachschlagen. */
  const barcodeGescannt = async (code: string) => {
    setScanner(false);
    setBcNote(`Barcode ${code} gelesen – wird nachgeschlagen …`);
    const sugg: Suggestion[] = [];
    let quelle = '';
    const known = s.beers.find((b) => b.barcodes.includes(code));
    const db = await loadBeerDb().catch(() => null);
    if (known) {
      quelle = 'deiner Sammlung';
      for (const [field, value] of [['name', known.name], ['brewery', known.brewery], ['variant', known.variant], ['style', known.style], ['originCountry', known.originCountry], ['abvText', abvToText(known.abv)]] as const) {
        if (value) sugg.push({ field, value, source: 'sammlung', evidence: `aus deinem Eintrag „${known.name}“ (gleicher Barcode)` });
      }
    } else {
      const hit = db ? lookupDbBarcode(db, code) : undefined;
      if (hit) {
        quelle = 'der Bierdatenbank (Open Food Facts)';
        const ev = `Barcode ${code} in der Bierdatenbank (Open Food Facts)`;
        const put = (field: Suggestion['field'], value: string | undefined, uncertain = true) => { if (value) sugg.push({ field, value, source: 'bierdatenbank', evidence: ev, uncertain }); };
        put('name', hit.name, false); put('brewery', hit.brewery); put('style', hit.style); put('originCountry', hit.country || countryFromBarcode(code));
        if (hit.abv !== undefined) put('abvText', `${String(hit.abv).replace('.', ',')} % vol.`);
        if (hit.ml) put('volumeText', `${hit.ml} ml`);
      } else if (navigator.onLine !== false) {
        try { const r = await lookupBarcode(code); if (r.length) { quelle = 'Open Food Facts'; sugg.push(...r); } } catch { /* nicht erreichbar */ }
      }
    }
    const name = sugg.find((x) => x.field === 'name')?.value;
    setForm((f) => {
      // Gescannter Code ersetzt einen gelesenen; ein Treffer ersetzt die nur geratenen Felder (nicht deine Eingaben)
      let n: ReviewForm = { ...f, barcode: code, meta: { ...f.meta, barcode: { status: 'erkannt', source: 'barcode', evidence: 'Barcode mit der Kamera gescannt' } } };
      if (name) for (const x of sugg) if (!n.meta[x.field]?.touched) { n = { ...n, [x.field]: '' }; delete n.meta[x.field]; }
      n = applySuggestions(n, sugg);
      if (name) n = refineForm(n, lexiconFor(s.beers), '', db).form;
      return n;
    });
    if (name) { setUnerkannt(false); setGlasPopup(null); }
    // Live gescannt heißt: Das Bier ist jetzt in der Hand. Fehlen Zeit und Ort (z. B. ohne Foto), gelten jetzt und hier.
    // Galeriefotos ohne Ort bekommen keinen aktuellen Standort, weil sie von woanders stammen können.
    const nurGalerie = (['front', 'back'] as const).some((x) => draft.photos[x]) && !(['front', 'back'] as const).some((x) => draft.photoMeta?.[x]?.origin === 'kamera');
    if (!nurGalerie) {
      setForm((f) => (f.date ? f : { ...f, date: todayLocal(), time: f.time || timeLocal(), meta: { ...f.meta, date: { status: 'erkannt', source: 'gerät', evidence: 'Zeitpunkt des Scans' } } }));
      if (!draft.form.place && !draft.form.placeText && !draft.form.meta.place?.touched) void ortJetzt();
    }
    setBcNote(name ? `„${name}“ aus ${quelle} übernommen – bitte kurz prüfen.` : `Barcode ${code} gelesen, aber in keiner Datenbank gefunden. Trag den Namen selbst ein oder suche per Namen.`);
  };
  const hasContent = !!(draft.photos.front || draft.photos.back || draft.form.name.trim());

  // ---------- Fotos
  async function addPhoto(side: PhotoSide, file: File, origin: 'kamera' | 'galerie') {
    setBusySide(side); setPhotoErr('');
    try {
      // 1) Original-Metadaten lesen, bevor irgendetwas verkleinert wird
      const meta = await readPhotoMeta(file, origin);
      if (origin === 'kamera') {
        const today = todayLocal();
        if (meta.date && meta.date !== today) meta.origin = 'galerie'; // in der Kameraauswahl wurde ein älteres Foto gewählt
        else { meta.date = today; meta.time = timeLocal(); }
      }
      const hash = await sha256(file);
      // 2) Ausrichten (EXIF-Orientation) und erst danach verkleinerte Kopien ohne Metadaten erzeugen
      const bmp = await decodeAny(file);
      const full = await render(bmp, isArtifact ? 1280 : 1800, 0, 0.85, isArtifact ? 170_000 : undefined);
      const thumb = await render(bmp, 480, 0, 0.8);
      const id = newId('p');
      await s.putPhoto(id, full.blob);
      await s.putPhoto(id + ':t', thumb.blob);
      const old = draft.photos[side];
      gpsRef.current[side] = meta.gps;
      const { gps: _g, ...safeMeta } = meta; // eslint-disable-line @typescript-eslint/no-unused-vars
      setDraft((d) => ({ ...d, photos: { ...d.photos, [side]: { id, w: full.w, h: full.h, hash } as PhotoRef }, photoMeta: { ...d.photoMeta, [side]: safeMeta }, updatedAt: nowIso() }));
      if (old && !isEdit) { s.repo?.deletePhoto(old.id); s.repo?.deletePhoto(old.id + ':t'); }
    } catch (e) {
      setPhotoErr(e instanceof ImageFormatError ? e.message : `Das Foto konnte nicht verarbeitet werden. ${(e as Error).message ?? ''} Alternativ: als JPEG wählen oder manuell eintragen.`);
    } finally { setBusySide(null); }
  }
  function pick(side: PhotoSide, origin: 'kamera' | 'galerie') { pendingSide.current = side; setDraft((d) => (d.photos.front || d.photos.back ? d : { ...d, source: origin })); fileRefs[origin].current?.click(); }
  async function onFiles(origin: 'kamera' | 'galerie', files: FileList | null) {
    if (!files?.length) return; // abgebrochene Auswahl: nichts passiert, nichts geht verloren
    const list = Array.from(files).slice(0, 2);
    const first = pendingSide.current;
    await addPhoto(first, list[0], origin);
    if (list[1]) await addPhoto(first === 'front' ? 'back' : 'front', list[1], origin);
  }
  function swap() {
    setDraft((d) => ({ ...d, photos: { front: d.photos.back, back: d.photos.front }, photoMeta: { front: d.photoMeta.back, back: d.photoMeta.front } }));
    gpsRef.current = { front: gpsRef.current.back, back: gpsRef.current.front };
  }
  async function rotate(side: PhotoSide) {
    const p = draft.photos[side]; if (!p) return;
    setBusySide(side);
    try {
      const blob = await s.getPhoto(p.id); if (!blob) return;
      const bmp = await decodeAny(blob);
      const full = await render(bmp, 4000, 90, 0.9, isArtifact ? 170_000 : undefined);
      const thumb = await render(bmp, 480, 90, 0.8);
      const id = newId('p');
      await s.putPhoto(id, full.blob); await s.putPhoto(id + ':t', thumb.blob);
      setDraft((d) => ({ ...d, photos: { ...d.photos, [side]: { ...p, id, w: full.w, h: full.h } } }));
    } finally { setBusySide(null); }
  }
  function removePhoto(side: PhotoSide) {
    setDraft((d) => { const ph = { ...d.photos }; delete ph[side]; const pm = { ...d.photoMeta }; delete pm[side]; return { ...d, photos: ph, photoMeta: pm }; });
    delete gpsRef.current[side];
  }

  // ---------- Analyse
  const upd = (i: number, st: Step['state'], note?: string) => setSteps((l) => l.map((x, j) => (j === i ? { ...x, state: st, note: note ?? x.note } : x)));

  async function runAnalysis(withNetwork = true) {
    const ac = new AbortController(); abortRef.current = ac;
    const avail = await analysisAvailability();
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    const useOcr = ocrAvailable() && ocrEnabled();
    const dbP = loadBeerDb(); // Bierdatenbank parallel laden
    let ocrText = '';
    let kiGlas = false;
    setGlasPopup(null);
    const plan: Step[] = [
      { label: 'Aufnahmedaten werden gelesen', state: 'wartet' },
      { label: 'Ort wird ermittelt', state: 'wartet' },
      { label: 'Barcode wird gesucht', state: 'wartet' },
      { label: 'Etikett wird gelesen', state: 'wartet' },
      { label: 'Katalog wird abgefragt', state: 'wartet' },
      { label: 'Schreibweise wird abgeglichen', state: 'wartet' },
    ];
    setSteps(plan); setStage('analyse');
    let d = draft;
    let form = d.form;
    const metas: Partial<Record<PhotoSide, PhotoMeta>> = { ...d.photoMeta };
    let pending = false;
    const check = () => { if (ac.signal.aborted) throw new DOMException('Abgebrochen', 'AbortError'); };
    try {
      // 1 Datum
      upd(0, 'läuft');
      const sidesWithMeta = (['front', 'back'] as const).filter((x) => metas[x]);
      upd(0, 'fertig', sidesWithMeta.some((x) => metas[x]?.date) ? undefined : 'Kein Aufnahmedatum im Foto – bitte „Datum wählen“.');
      check();
      // 2 Ort
      upd(1, 'läuft');
      const gpsSides = (['front', 'back'] as const).filter((x) => gpsRef.current[x]);
      const camera = sidesWithMeta.some((x) => metas[x]?.origin === 'kamera');
      if (gpsSides.length) {
        try {
          const cities = await loadCities();
          { const g0 = gpsRef.current[gpsSides[0]]!; adresseHolen(g0.lat, g0.lon); }
          for (const side of gpsSides) {
            const g = gpsRef.current[side]!;
            const c = reverseGeocode(cities, g.lat, g.lon);
            metas[side] = { ...metas[side]!, place: c ? cityToPlace(c, 'gps-foto') : undefined };
          }
          upd(1, 'fertig', 'Fotoort als Vorschlag übernommen');
        } catch { upd(1, 'fehler', 'Ortsliste nicht erreichbar – bitte „Stadt suchen“.'); }
      } else if (camera && canGeolocate() && !form.meta.place?.touched) {
        try {
          const pos = await locateOnce();
          if (pos.accuracy > 3000) upd(1, 'fehler', 'Standort zu ungenau – bitte Stadt wählen.');
          else {
            if (pos.accuracy <= 150) adresseHolen(pos.lat, pos.lon);
            const cities = await loadCities();
            const c = reverseGeocode(cities, pos.lat, pos.lon);
            const side = sidesWithMeta.find((x) => metas[x]?.origin === 'kamera')!;
            if (c) { metas[side] = { ...metas[side]!, place: cityToPlace(c, 'gerät') }; upd(1, 'fertig', 'Einmalige Standortabfrage'); }
            else upd(1, 'fehler', 'Keine Stadt in der Nähe gefunden – bitte Stadt wählen.');
          }
        } catch (e) { upd(1, 'übersprungen', `${(e as Error).message} Du kannst die Stadt selbst wählen.`); setLocNote((e as Error).message); }
      } else {
        upd(1, 'übersprungen', camera && isArtifact ? 'Standort ist in der Claude-Vorschau gesperrt – bitte Stadt wählen.' : 'Keine Ortsdaten im Foto – bitte „Stadt suchen“.');
      }
      gpsRef.current = {}; // genaue Positionen werden verworfen
      form = mergePhotoMeta(form, [metas.front, metas.back]);
      d = { ...d, photoMeta: metas, form };
      setDraft(d);
      check();
      // 3 Barcode
      upd(2, 'läuft');
      const sugg: Suggestion[] = [];
      let code: string | null = null;
      for (const side of ['back', 'front'] as const) {
        const p = d.photos[side]; if (!p || code) continue;
        const blob = await s.getPhoto(p.id);
        if (blob) code = await detectBarcode(blob);
      }
      if (code) {
        sugg.push({ field: 'barcode', value: code, source: 'barcode', evidence: 'Barcode mit gültiger Prüfziffer im Foto' });
        const known = s.beers.find((b) => b.barcodes.includes(code!));
        if (known) {
          for (const [field, value] of [['name', known.name], ['brewery', known.brewery], ['variant', known.variant], ['style', known.style], ['originCountry', known.originCountry], ['abvText', abvToText(known.abv)]] as const) {
            if (value) sugg.push({ field, value, source: 'sammlung', evidence: `aus deinem Eintrag „${known.name}“ (gleicher Barcode)` });
          }
        }
        upd(2, 'fertig', code);
      } else upd(2, 'fertig', 'Kein lesbarer Barcode');
      form = applySuggestions(form, sugg); d = { ...d, form }; setDraft(d);
      check();
      // 4 Etikett
      upd(3, 'läuft');
      const imgs: Blob[] = [];
      for (const side of ['front', 'back'] as const) { const p = d.photos[side]; if (p) { const b = await s.getPhoto(p.id); if (b) imgs.push(b); } }
      let read = false;
      if (!imgs.length) upd(3, 'übersprungen', 'Kein Foto');
      else {
        if (useOcr) {
          try {
            const nameSide = d.photos.front ? 'front' : 'back';
            for (const side of ['front', 'back'] as const) {
              const p = d.photos[side]; if (!p) continue;
              const b = await s.getPhoto(p.id); if (!b) continue;
              upd(3, 'läuft', `Texterkennung auf dem Gerät: ${SIDE_LABEL[side]}`);
              const r = await recognizeText(b, SIDE_LABEL[side], ac.signal);
              ocrText += r.text + '\n';
              if (side === nameSide) { const nm = nameFromLines(r.lines); if (nm) r.suggestions.unshift({ field: 'name', value: nm, source: 'texterkennung', evidence: `größte Schrift auf der ${SIDE_LABEL[side]}`, uncertain: true }); }
              form = applySuggestions(form, r.suggestions);
            }
            d = { ...d, form }; setDraft(d); read = true;
          } catch (e) { if ((e as Error).name === 'AbortError') throw e; upd(3, 'läuft', 'Texterkennung nicht verfügbar'); }
        }
        check();
        if (avail.available && withNetwork) {
          if (!online) { pending = true; upd(3, 'übersprungen', 'Offline – Analyse später nachholen'); }
          else {
            let c = getConsent();
            if (c !== 'always' && c !== 'never') {
              c = await new Promise<string>((resolve) => { const r = (v: 'once' | 'always' | 'no') => { consentRef.current = null; setConsentAsk(null); if (v === 'always') { try { localStorage.setItem(CONSENT_KEY, 'always'); } catch { /* */ } } resolve(v === 'no' ? 'never-once' : 'yes'); }; consentRef.current = r; setConsentAsk({ provider: avail.provider, resolve: r }); });
            }
            check();
            if (c === 'yes' || c === 'always') {
              const res = await analyzeImages(imgs, ac.signal);
              form = applySuggestions(form, res.suggestions);
              if (res.candidates.length > 1) form = { ...form, candidates: res.candidates };
              kiGlas = res.motiv === 'glas';
              d = { ...d, form }; setDraft(d); read = true;
              upd(3, 'fertig', res.note ? `KI: ${res.note}` : 'KI-Bildanalyse');
            } else upd(3, read ? 'fertig' : 'übersprungen', read ? 'Lokale Texterkennung' : 'Nur lokale Auswertung gewählt');
          }
        } else {
          upd(3, read ? 'fertig' : 'übersprungen', read ? 'Lokale Texterkennung' : avail.reason ?? 'Keine Texterkennung eingerichtet – bitte Felder selbst ausfüllen.');
        }
      }
      check();
      // 5 Katalog
      upd(4, 'läuft');
      const bc = form.barcode;
      const db = await dbP;
      const hit = bc && db ? lookupDbBarcode(db, bc) : undefined;
      if (hit) {
        const ev = `Barcode ${bc} in der Bierdatenbank (Open Food Facts)`;
        const dsug: Suggestion[] = [];
        const put = (field: Suggestion['field'], value: string | undefined, uncertain = true) => { if (value) dsug.push({ field, value, source: 'bierdatenbank', evidence: ev, uncertain }); };
        put('name', hit.name, false); put('brewery', hit.brewery); put('style', hit.style);
        put('originCountry', hit.country || undefined);
        if (!hit.country) { const cc = countryFromBarcode(bc!); if (cc) dsug.push({ field: 'originCountry', value: cc, source: 'bierdatenbank', evidence: `Ländercode im Barcode ${bc} (GS1) – zeigt das Land des Herstellers, bitte prüfen`, uncertain: true }); }
        if (hit.abv !== undefined) put('abvText', `${String(hit.abv).replace('.', ',')} % vol.`);
        if (hit.ml) put('volumeText', `${hit.ml} ml`);
        form = applySuggestions(form, dsug);
        upd(4, 'fertig', `„${hit.name}“ in der Bierdatenbank gefunden – bitte prüfen`);
      } else if (bc && online) {
        try { const r = await lookupBarcode(bc, ac.signal); form = applySuggestions(form, r); upd(4, r.length ? 'fertig' : 'übersprungen', r.length ? 'Open Food Facts (ODbL) – bitte prüfen' : 'Barcode nicht in der Bierdatenbank'); }
        catch (e) { if ((e as Error).name === 'AbortError') throw e; upd(4, 'fehler', 'Katalog nicht erreichbar'); }
      } else upd(4, bc ? 'übersprungen' : 'fertig', bc ? 'Barcode nicht in der Bierdatenbank' : db ? `Bierdatenbank bereit (${db.byCode.size.toLocaleString('de-DE')} Biere) – Suche über den Namen` : 'Ohne Barcode keine Katalogabfrage');
      check();
      // 6 Schreibweise & bekannte Biere
      upd(5, 'läuft');
      const rf = refineForm(form, lexiconFor(s.beers), ocrText, db);
      form = { ...rf.form, rawText: ocrText.trim().slice(0, 6000) || undefined };
      const nichtErkannt = !rf.match && (!form.name.trim() || form.meta.name?.source === 'texterkennung');
      setUnerkannt(nichtErkannt || kiGlas);
      if (!isEdit && !retasteB && (nichtErkannt || kiGlas)) setGlasPopup(kiGlas ? 'glas' : 'unerkannt');
      upd(5, 'fertig', rf.match ? `Erkannt als „${rf.match.name}“${rf.match.source === 'bierdatenbank' ? ' (Bierdatenbank)' : ''} – Angaben ergänzt, bitte prüfen` : rf.corrections.length ? `${rf.corrections.length} Schreibweise${rf.corrections.length > 1 ? 'n' : ''} korrigiert` : 'Kein bekanntes Bier gefunden – Angaben wie gelesen');
      d = { ...d, form, analysisPending: pending };
    } catch (e) {
      const aborted = (e as Error).name === 'AbortError';
      setSteps((l) => l.map((x) => (x.state === 'läuft' || x.state === 'wartet' ? { ...x, state: aborted ? 'übersprungen' : x.state === 'läuft' ? 'fehler' : 'übersprungen', note: aborted ? 'abgebrochen' : x.state === 'läuft' ? (e as Error).message : x.note } : x)));
      d = { ...d, form: mergePhotoMeta(form, [metas.front, metas.back]) };
      gpsRef.current = {};
    }
    abortRef.current = null;
    setDraft(d);
    if (!isEdit) await s.saveDraft({ ...d, updatedAt: nowIso() }).catch(() => undefined);
    setStage('pruefen');
    void adresseAnwenden();
  }

  useEffect(() => () => abortRef.current?.abort(), []);

  // ---------- Vom Fass: Bier per Suche gewählt (oder frei eingegeben)
  async function fassWahl(hit: SearchHit | null, freiName = '') {
    // Ort aus den GPS-Daten der Fotos (z. B. Galeriebild aus dem Urlaub) – hat Vorrang vor dem aktuellen Gerätestandort
    const metas = { ...draft.photoMeta };
    const gpsSides = (['front', 'back'] as const).filter((x) => gpsRef.current[x] && metas[x]);
    if (gpsSides.length) {
      try {
        const cities = await loadCities();
        { const g0 = gpsRef.current[gpsSides[0]]!; adresseHolen(g0.lat, g0.lon); }
        for (const side of gpsSides) { const g = gpsRef.current[side]!; const c = reverseGeocode(cities, g.lat, g.lon); metas[side] = { ...metas[side]!, place: c ? cityToPlace(c, 'gps-foto') : undefined }; }
      } catch { /* Ortsliste nicht erreichbar – Stadt lässt sich von Hand wählen */ }
      gpsRef.current = {}; // genaue Positionen werden verworfen
    }
    const nurGalerie = (['front', 'back'] as const).some((x) => metas[x]) && !(['front', 'back'] as const).some((x) => metas[x]?.origin === 'kamera');
    let form = mergePhotoMeta(draft.form, [metas.front, metas.back]);
    // Angaben aus einem vorherigen (erfolglosen) Etikett-Scan verwerfen – die Auswahl gilt
    const meta = { ...form.meta };
    for (const k of ['name', 'brewery', 'variant', 'style', 'abvText', 'originCountry', 'barcode', 'volumeText']) if (!meta[k]?.touched) delete meta[k];
    form = { ...form, meta, conflicts: (form.conflicts ?? []).filter((c) => c.field === 'date' || c.field === 'place'), candidates: undefined, image: undefined,
      ...Object.fromEntries((['name', 'brewery', 'variant', 'style', 'abvText', 'originCountry', 'barcode', 'volumeText'] as const).filter((k) => !form.meta[k]?.touched).map((k) => [k, ''])) };
    setUnerkannt(false);
    if (hit) {
      const ev = `ausgewählt aus ${hit.source === 'sammlung' ? 'deiner Sammlung' : hit.source === 'katalog' ? 'dem Malzatlas-Katalog' : hit.source === 'gemeinschaft' ? `der gemeinsamen Bierdatenbank (${hit.anzahl ?? 1} ${hit.anzahl === 1 ? 'Eintrag' : 'Einträge'})` : 'der Bierdatenbank (Open Food Facts, Wikidata)'}`;
      const sg: Suggestion[] = [];
      const src = hit.source === 'gemeinschaft' ? 'bierdatenbank' : hit.source;
      const put = (field: Suggestion['field'], value: string | undefined, uncertain: boolean) => { if (value) sg.push({ field, value, source: src, evidence: ev, uncertain }); };
      put('name', hit.name, false);
      const sicher = hit.source === 'sammlung' || hit.source === 'katalog';
      put('brewery', hit.brewery, !sicher); put('style', hit.style, !sicher); put('originCountry', hit.country || (hit.code ? countryFromBarcode(hit.code) : undefined), !sicher);
      if (hit.abv !== undefined) put('abvText', `${String(hit.abv).replace('.', ',')} % vol.`, !sicher);
      form = applySuggestions(form, sg);
      if (hit.image && hit.source === 'katalog') form = { ...form, image: hit.image };
    } else if (freiName) {
      form = { ...form, name: freiName, meta: { ...form.meta, name: { status: 'bestätigt', source: 'manuell', touched: true } } };
    }
    form = { ...form, container: 'fass', meta: { ...form.meta, container: { status: 'erkannt', source: 'manuell', evidence: 'Vom Fass gewählt' } } };
    if (fassMenge && !form.meta.volumeText?.touched) form = { ...form, volumeText: `${fassMenge} ml`, meta: { ...form.meta, volumeText: { status: 'bestätigt', source: 'manuell', touched: true, evidence: 'Menge beim Glas gewählt' } } };
    if (!form.date) form = { ...form, date: todayLocal(), time: form.time || timeLocal(), meta: { ...form.meta, date: { status: 'erkannt', source: 'gerät', evidence: 'Zeitpunkt der Eingabe' } } };
    if (hit?.beerId) setLinkBeer(hit.beerId);
    setDraft((d) => ({ ...d, photoMeta: metas, source: d.photos.front || d.photos.back ? d.source : 'manuell', form }));
    setStage('pruefen');
    void adresseAnwenden();
    // Galeriefoto ohne Ortsdaten: NICHT den aktuellen Standort nehmen (das Foto kann von woanders stammen)
    if (nurGalerie && !form.place && !form.meta.place?.touched) { setLocNote('Im Foto ist kein Ort gespeichert – bitte „Stadt suchen“.'); return; }
    // Trinkort: einmalige Standortabfrage (nur Stadt), wenn noch keiner bekannt ist
    if (!form.place && !form.placeText && !form.meta.place?.touched) await ortJetzt();
  }

  /** Einmalige Standortabfrage: nur die Stadt wird übernommen, die genaue Position verworfen. */
  async function ortJetzt() {
    if (!canGeolocate()) return;
    try {
      const pos = await locateOnce();
      if (pos.accuracy > 3000) return;
      if (pos.accuracy <= 150) adresseHolen(pos.lat, pos.lon);
      const c = reverseGeocode(await loadCities(), pos.lat, pos.lon);
      if (!c) return;
      const place = cityToPlace(c, 'gerät');
      setDraft((d) => (d.form.place || d.form.placeText || d.form.meta.place?.touched ? d : { ...d, form: { ...d.form, place, placeText: place.name, meta: { ...d.form.meta, place: { status: 'erkannt', source: 'gerät', evidence: 'Einmalige Standortabfrage, Stadt als Vorschlag' } } } }));
      void adresseAnwenden();
    } catch (e) { setLocNote((e as Error).message); }
  }

  // ---------- Speichern
  async function save(force = false) {
    if (saving || savedRef.current) return; // Doppeltippen erzeugt keinen zweiten Eintrag
    let f = draft.form;
    // Ort nur eingetippt (kein Vorschlag gewählt): passende Stadt suchen, damit der Eintrag einen Kartenpunkt bekommt
    if ((f.place?.lat === undefined) && f.placeText.trim()) {
      try { const c = resolvePlaceText(await loadCities(), f.placeText); if (c) f = { ...f, place: cityToPlace(c, 'text') }; } catch { /* ohne Kartenpunkt speichern */ }
    }
    if (!f.name.trim()) return;
    const coll = { beers: s.beers, tastings: s.tastings.filter((t) => t.id !== (editT?.id ?? '')) };
    const existingBeer = isEdit ? editB : linkBeer && linkBeer !== 'neu' ? s.beers.find((b) => b.id === linkBeer) : undefined;
    if (!force && !isEdit) {
      const hint = duplicateHint(coll, existingBeer?.id, f.date, f.place, [draft.photos.front?.hash, draft.photos.back?.hash].filter(Boolean) as string[]);
      if (hint) { setDupWarn(hint); return; }
    }
    setSaving(true);
    try {
      const tastingId = isEdit ? editT!.id : 't' + draft.id.replace(/^d/, '');
      const { beer, tasting } = buildRecords(f, { tastingId, existingBeer, existingTasting: editT, photos: draft.photos, updateBeer: isEdit || !existingBeer });
      await s.saveBeer(beer);
      await s.saveTasting(tasting);
      void teileBier(beer);
      if (isEdit && editT) {
        for (const side of ['front', 'back'] as const) {
          const old = editT.photos[side];
          if (old && old.id !== draft.photos[side]?.id) { s.repo?.deletePhoto(old.id); s.repo?.deletePhoto(old.id + ':t'); }
        }
      }
      if (!isEdit) await s.removeDraft(draft.id, true).catch(() => undefined);
      savedRef.current = true;
      s.toast(isEdit ? 'Änderungen gespeichert.' : `„${beer.name}“ ist in deinem Bierpass.`);
      onSaved(beer.id);
    } catch (e) {
      s.toast(`Speichern fehlgeschlagen: ${(e as Error).message}. Dein Entwurf bleibt erhalten.`);
      await s.saveDraft(draft).catch(() => undefined);
      setSaving(false);
    }
  }
  async function keepDraft() {
    if (hasContent && !isEdit) { await s.saveDraft({ ...draft, updatedAt: nowIso() }); s.toast('Als Entwurf gespeichert.'); }
    onClose();
  }
  async function discard() {
    if (!isEdit) {
      if (s.drafts.some((x) => x.id === draft.id)) await s.removeDraft(draft.id);
      else for (const p of [draft.photos.front, draft.photos.back]) if (p) { s.repo?.deletePhoto(p.id); s.repo?.deletePhoto(p.id + ':t'); }
    }
    onClose();
  }
  const matches = !isEdit ? findMatches({ beers: s.beers, tastings: s.tastings }, draft.form) : [];
  useEffect(() => {
    if (isEdit || draft.beerId) return;
    const strong = matches.find((m) => m.reason === 'barcode' || m.note.startsWith('gleicher'));
    setLinkBeer((cur) => (cur === null || (cur !== 'neu' && !matches.some((m) => m.beer.id === cur)) ? (strong ? strong.beer.id : null) : cur));
  }, [matches.map((m) => m.beer.id).join(), isEdit]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = isEdit ? 'Verkostung bearbeiten' : retasteB ? `Erneut probiert: ${retasteB.name}` : stage === 'quelle' || stage === 'fotos' ? 'Bier scannen' : stage === 'fass' || stage === 'fassfoto' ? 'Im Glas / vom Fass' : stage === 'analyse' ? 'Etiketten werden gelesen' : isEdit ? 'Eintrag bearbeiten' : 'Scan prüfen';
  const closeReq = () => { if (stage === 'analyse') abortAll(); else if (hasContent && !isEdit) keepDraft(); else onClose(); };

  return (
    <Modal title={title} onClose={closeReq} wide={stage === 'pruefen'}>
      <input ref={fileRefs.kamera} type="file" accept={ACCEPTED} capture="environment" hidden onChange={(e) => { onFiles('kamera', e.target.files); e.target.value = ''; }} />
      <input ref={fileRefs.galerie} type="file" accept={ACCEPTED} multiple hidden onChange={(e) => { onFiles('galerie', e.target.files); e.target.value = ''; }} />

      {stage === 'fass' && <FassSuche fotoId={(draft.photos.front ?? draft.photos.back)?.id} onPick={(h) => { setFassHit({ hit: h, name: h.name }); setStage('fassfoto'); }} onFree={(n) => { setFassHit({ hit: null, name: n }); setStage('fassfoto'); }} onBack={() => setStage('fotos')} />}
      {stage === 'fassfoto' && fassHit && (
        <div className="fassfoto">
          <div className="fassgewaehlt"><Icon name="beer" size={20} /><span><b>{fassHit.name}</b>{fassHit.hit && <small>{[fassHit.hit.brewery, fassHit.hit.style].filter(Boolean).join(' · ')}</small>}</span>
            <button type="button" className="linkbtn" onClick={() => setStage('fass')}>Ändern</button></div>
          <p className="lead">Möchtest du dein Glas fotografieren? Mach ein Foto oder wähle eins aus deiner Mediathek.</p>
          <div className="slots one">
            <PhotoSlot side="front" label="Dein Glas" photo={draft.photos.front} busy={busySide === 'front'}
              onCamera={() => pick('front', 'kamera')} onGallery={() => pick('front', 'galerie')} onRotate={() => rotate('front')} onRemove={() => removePhoto('front')} />
          </div>
          {photoErr && <p className="warn" role="alert">{photoErr}</p>}
          <fieldset className="mengewahl"><legend>Wie viel? <small>für deinen Liter-Zähler</small></legend>
            <div className="chips">{[200, 300, 330, 400, 500, 1000].map((ml) => (
              <button key={ml} type="button" className="mengechip" aria-pressed={fassMenge === ml} onClick={() => setFassMenge(fassMenge === ml ? null : ml)}>{ml >= 1000 ? `${ml / 1000} l` : `0,${String(ml / 10).padStart(2, '0').replace(/0$/, '')} l`}</button>))}</div>
          </fieldset>
          <div className="scanButtons">
            <button type="button" className="primary" disabled={!!busySide} onClick={() => { void fassWahl(fassHit.hit, fassHit.hit ? '' : fassHit.name); }}><Icon name="check" size={19} />{draft.photos.front ? 'Weiter' : 'Ohne Foto weiter'}</button>
          </div>
        </div>
      )}
      {(stage === 'quelle' || stage === 'fotos') && (
        <>
          <button type="button" className="glaswahl" onClick={() => setStage('fass')}>
            <span className="glasicon"><Icon name="beer" size={26} /></span>
            <span><b>Im Glas oder vom Fass?</b><small>Kein Etikett zur Hand – Bier einfach per Namen suchen, danach Glas fotografieren</small></span>
            <Icon name="chevronRight" size={20} />
          </button>
          <button type="button" className="glaswahl" onClick={() => { setBcNote(''); setScanner(true); }}>
            <span className="glasicon"><Icon name="barcode" size={26} /></span>
            <span><b>Barcode scannen</b><small>Flasche oder Dose mit Strichcode – am schnellsten und sichersten erkannt</small></span>
            <Icon name="chevronRight" size={20} />
          </button>
          <p className="lead">Flasche oder Dose? Fotografiere die Etiketten möglichst gerade und ohne Spiegelungen. Ein Foto reicht zum Start – Malzatlas liest das Etikett und trägt bekannte Angaben selbst ein.</p>
          <div className="slots">
            {(['front', 'back'] as const).map((side) => (
              <PhotoSlot key={side} side={side} photo={draft.photos[side]} busy={busySide === side}
                onCamera={() => pick(side, 'kamera')} onGallery={() => pick(side, 'galerie')} onRotate={() => rotate(side)} onRemove={() => removePhoto(side)} />
            ))}
          </div>
          {photoErr && <p className="warn" role="alert">{photoErr}</p>}
          <div className="readinfo" role="status">
            {draft.photos.front || draft.photos.back
              ? <><span>{[draft.photos.front, draft.photos.back].filter(Boolean).length} von 2 Fotos geladen</span>{draft.photos.front && draft.photos.back && <button type="button" className="linkbtn" onClick={swap}><Icon name="refresh" size={15} />Seiten tauschen</button>}</>
              : isArtifact ? 'Wähle Fotos aus deiner Galerie. Datum und Ort übernimmt Malzatlas aus den Fotodaten.' : 'Die Kamera verwendet mit deiner Freigabe den aktuellen Ort. Bei Galeriebildern zählen nur die Fotodaten.'}
          </div>
          <div className="scanButtons">
            <button type="button" className="primary" disabled={!draft.photos.front && !draft.photos.back || !!busySide} onClick={() => runAnalysis()}><Icon name="scanText" size={19} />Etiketten lesen</button>
            <button type="button" className="soft" onClick={() => { setDraft((d) => (d.photos.front || d.photos.back ? d : { ...d, source: 'manuell' })); setStage('pruefen'); }}><Icon name="edit" size={17} />Manuell eintragen</button>
          </div>
          <div className="privacy"><Icon name="shield" size={17} />{isArtifact ? 'Fotos bleiben privat in deinem Claude-Konto. Claude liest sie erst nach deiner Freigabe.' : 'Bilder und Texterkennung bleiben auf diesem Gerät.'}</div>
        </>
      )}

      {stage === 'analyse' && (
        <div className="analysis" aria-live="polite">
          <ol className="steps">
            {steps.map((st) => (
              <li key={st.label} className={`step s-${st.state === 'übersprungen' ? 'skip' : st.state === 'läuft' ? 'run' : st.state === 'fertig' ? 'done' : st.state === 'fehler' ? 'err' : 'wait'}`}>
                <span className="step-dot" aria-hidden="true" /> <span><strong>{st.label}</strong>{st.note && <small>{st.note}</small>}</span>
                <span className="sr-only">{st.state}</span>
              </li>
            ))}
          </ol>
          {consentAsk && (
            <div className="consent" role="dialog" aria-label="Bildanalyse freigeben">
              <h3>{isArtifact ? 'Etikett von Claude lesen lassen?' : 'Etikett von der KI lesen lassen?'}</h3>
              <p>Anbieter: <strong>{consentAsk.provider}</strong>. Übertragen werden nur verkleinerte Kopien deiner Fotos, ohne GPS- und EXIF-Daten, direkt an diesen Anbieter. Die Auswertung wird nicht in deinem Bierpass veröffentlicht.</p>
              <div className="row gap wrap">
                <button type="button" className="primary" onClick={() => consentAsk.resolve('once')}>Diesmal erlauben</button>
                <button type="button" className="soft" onClick={() => consentAsk.resolve('always')}>Immer erlauben</button>
                <button type="button" className="soft" onClick={() => consentAsk.resolve('no')}>Nur lokal auswerten</button>
              </div>
            </div>
          )}
          <div className="bottom">
            <button type="button" className="soft" onClick={abortAll}>Ohne Analyse weiter</button>
          </div>
        </div>
      )}

      {stage === 'pruefen' && glasPopup && (
        <GlasHinweis art={glasPopup} onFass={() => { setGlasPopup(null); setStage('fass'); }} onWeiter={() => setGlasPopup(null)} />
      )}
      {stage === 'pruefen' && unerkannt && !isEdit && (
        <button type="button" className="glaswahl hinweis" onClick={() => setStage('fass')}>
          <span className="glasicon"><Icon name="beer" size={24} /></span>
          <span><b>Bier nicht erkannt? Im Glas oder vom Fass?</b><small>Suche das Bier per Namen – dein Foto bleibt als Glasfoto erhalten.</small></span>
          <Icon name="chevronRight" size={20} />
        </button>
      )}
      {stage === 'pruefen' && !unerkannt && !isEdit && !draft.beerId && (
        <button type="button" className="linkbtn falschesbier" onClick={() => setStage('fass')}><Icon name="search" size={16} />Falsches Bier erkannt? Per Namen suchen</button>
      )}
      {stage === 'pruefen' && (
        <Review
          form={draft.form} setForm={setForm} photos={draft.photos} isEdit={isEdit}
          matches={matches} linkBeer={linkBeer} setLinkBeer={setLinkBeer} lockedBeer={!!draft.beerId && !isEdit}
          locNote={locNote} pending={!!draft.analysisPending}
          onPhotos={() => setStage('fotos')}
          onRetryAnalysis={() => runAnalysis()}
          saving={saving} onSave={() => save()} dupWarn={dupWarn} onForceSave={() => { setDupWarn(null); save(true); }} onCancelDup={() => setDupWarn(null)}
          onKeepDraft={keepDraft} onDiscard={discard}
          onScanBarcode={() => { setBcNote(''); setScanner(true); }} barcodeNote={bcNote}
          onAddPhoto={(o) => pick('front', o)} photoBusy={busySide !== null} addressNote={adrNote}
        />
      )}
      {scanner && <BarcodeScanner onCode={(c) => { if (stage !== 'pruefen') setStage('pruefen'); void barcodeGescannt(c); }} onClose={() => setScanner(false)} />}
    </Modal>
  );
}

/** Hinweis nach dem Etikett-Scan: Bier nicht erkannt oder (laut KI) ein Glas fotografiert. */
function GlasHinweis({ art, onFass, onWeiter }: { art: 'glas' | 'unerkannt'; onFass(): void; onWeiter(): void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    // Escape schließt nur diesen Hinweis, nicht den ganzen Scan
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onWeiter(); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="overlay glaspopup" role="alertdialog" aria-modal="true" aria-labelledby="glaspopup-t" aria-describedby="glaspopup-d">
      <div className="sheet">
        <div className="glaspopup-icon"><Icon name="beer" size={34} /></div>
        <h2 id="glaspopup-t">{art === 'glas' ? 'Sieht nach einem Glas aus' : 'Kein Etikett erkannt'}</h2>
        <p id="glaspopup-d">{art === 'glas'
          ? 'Auf dem Foto ist ein Bierglas ohne lesbares Etikett. Für einen sicheren Eintrag gehe über „Im Glas oder vom Fass“: Du suchst das Bier per Namen, dein Foto bleibt als Glasfoto erhalten.'
          : 'Hast du ein Glas fotografiert? Dann gehe für einen sicheren Eintrag über „Im Glas oder vom Fass“: Du suchst das Bier per Namen, dein Foto bleibt als Glasfoto erhalten.'}</p>
        <div className="glaspopup-btns">
          <button ref={ref} type="button" className="primary" onClick={onFass}><Icon name="search" size={18} />Im Glas / vom Fass – per Namen suchen</button>
          <button type="button" className="soft" onClick={onWeiter}>{art === 'glas' ? 'Trotzdem so weitermachen' : 'Selbst ausfüllen'}</button>
        </div>
      </div>
    </div>
  );
}

function PhotoSlot({ side, label, photo, busy, onCamera, onGallery, onRotate, onRemove }: { side: PhotoSide; label?: string; photo?: PhotoRef; busy: boolean; onCamera(): void; onGallery(): void; onRotate(): void; onRemove(): void }) {
  const url = usePhoto(photo ? photo.id + ':t' : undefined);
  const L = label ?? SIDE_LABEL[side];
  return (
    <section className="slot">
      <h3>{L}</h3>
      <div className="shot">
        {busy ? <span className="spinner" aria-label="Foto wird verarbeitet" /> : url ? <img src={url} alt={L} /> : <Icon name={side === 'front' ? 'scan' : 'barcode'} size={37} />}
        {photo && !busy && <button type="button" className="round removeshot" onClick={onRemove} aria-label={`${L} entfernen`}><Icon name="close" size={17} /></button>}
        {photo && !busy && <button type="button" className="round turnshot" onClick={onRotate} aria-label={`${L} drehen`}><Icon name="rotate" size={17} /></button>}
      </div>
      <button type="button" className="primary" onClick={onCamera} aria-label={`${L}: Kamera`} disabled={busy}><Icon name="camera" size={18} />Kamera</button>
      <button type="button" className="soft" onClick={onGallery} aria-label={`${L}: ${photo ? 'ersetzen aus Galerie' : 'aus Galerie'}`} disabled={busy}><Icon name="image" size={18} />Galerie</button>
    </section>
  );
}
