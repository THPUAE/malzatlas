import { useState, type ReactNode } from 'react';
import type { Candidate, PhotoRef, PhotoSide, Place, ReviewForm } from '../types';
import { usePhoto } from '../store';
import { FotoGross } from './FotoGross';
import { Icon, StarInput, StatusBadge } from './ui';
import { CityPicker } from './CityPicker';
import { touch } from '../lib/fields';
import { STYLES, styleLabel, findStyle } from '../lib/styles';
import { countryOptions } from '../lib/countries';
import { isValidGtin, normalizeGtin } from '../lib/gtin';
import { textToAbv } from '../lib/parse';
import { isValidIsoDate } from '../lib/dates';
import type { Match } from '../lib/collection';

export const TAGS = ['malzig', 'hopfig', 'fruchtig', 'würzig', 'röstig', 'süß', 'herb', 'säuerlich', 'trocken'];

interface Props {
  form: ReviewForm; setForm(f: ReviewForm | ((f: ReviewForm) => ReviewForm)): void; photos: Partial<Record<PhotoSide, PhotoRef>>; isEdit: boolean;
  matches: Match[]; linkBeer: string | null; setLinkBeer(v: string | 'neu' | null): void; lockedBeer: boolean; locNote: string; pending: boolean;
  onPhotos(): void; onRetryAnalysis(): void; saving: boolean; onSave(): void; dupWarn: string | null; onForceSave(): void; onCancelDup(): void; onKeepDraft(): void; onDiscard(): void; onScanBarcode?(): void; barcodeNote?: string; onAddPhoto?(origin: 'kamera' | 'galerie'): void; photoBusy?: boolean; addressNote?: string;
}

function Thumb({ p, label }: { p?: PhotoRef; label: string }) {
  const url = usePhoto(p ? p.id + ':t' : undefined);
  const [gross, setGross] = useState(false);
  if (!p) return null;
  return (
    <>
      <button type="button" className="thumbbtn" onClick={() => setGross(true)} aria-label={`${label} groß ansehen`}><img src={url} alt="" className="mini" /><span className="lupe"><Icon name="expand" size={13} /></span></button>
      {gross && <FotoGross id={p.id} label={label} onClose={() => setGross(false)} />}
    </>
  );
}

function Field({ form, field, label, children, help }: { form: ReviewForm; field: string; label: string; children: ReactNode; help?: ReactNode }) {
  return (
    <div className={`field ${form.meta[field]?.status === 'prüfen' ? 'check' : ''}`} role="group" aria-label={label.replace(' *', '')}>
      <div className="field-head"><span className="label">{label}</span><StatusBadge meta={form.meta[field]} value={String((form as unknown as Record<string, unknown>)[field] ?? '')} /></div>
      {children}
      {form.meta[field]?.evidence && <p className="evidence">Beleg: {form.meta[field]!.evidence}</p>}
      {help}
    </div>
  );
}

export function Review(props: Props) {
  const { form, setForm, photos } = props;
  const set = <K extends keyof ReviewForm>(k: K, v: ReviewForm[K]) => setForm((f) => touch(f, k, v));
  const abvParsed = form.abvText.trim() ? textToAbv(form.abvText) : undefined;
  const code = normalizeGtin(form.barcode);
  const nameOk = form.name.trim().length > 0;
  const dateBad = form.date && !isValidIsoDate(form.date);
  const [showMore, setShowMore] = useState(props.isEdit);
  const applyCandidate = (c: Candidate) => setForm((f) => {
    let n = f;
    for (const [k, v] of Object.entries(c.values)) if (v) n = touch(n, k as keyof ReviewForm, v);
    return { ...n, candidates: undefined };
  });
  const chooseConflict = (field: 'date' | 'place' | 'abvText', value: string, place?: Place) => setForm((f) => {
    if (field === 'place' && place) return touch(touch(f, 'place', place), 'placeText', place.name);
    return touch(f, field, value);
  });

  return (
    <form className="review" onSubmit={(e) => { e.preventDefault(); props.onSave(); }} noValidate>
      {!props.isEdit && (form.meta.name?.source === 'katalog' || form.meta.name?.source === 'sammlung') && (
        <div className="found">
          {form.image && <img src={form.image} alt="" />}
          <p><strong>{form.meta.name.source === 'sammlung' ? 'Aus deiner Sammlung erkannt.' : 'Bekanntes Bier erkannt.'}</strong> Name, Brauerei, Stil und Herkunft wurden ergänzt und richtig geschrieben. Prüfe vor allem den Alkoholgehalt – er kann je nach Abfüllung abweichen.</p>
        </div>
      )}
      {!props.isEdit && form.meta.name?.source === 'bierdatenbank' && (
        <div className="found">
          <p><strong>In der Bierdatenbank gefunden.</strong> Die Angaben stammen aus Open Food Facts, einer offenen Datenbank, die Freiwillige pflegen. Sie sind deshalb auf „prüfen“ gesetzt – vergleiche sie kurz mit dem Etikett.</p>
        </div>
      )}
      {!props.isEdit && form.rawText && <details className="raw"><summary>Erkannten Text ansehen</summary><p>{form.rawText}</p></details>}
      {(photos.front || photos.back) && (
        <div className="review-photos">
          <Thumb p={photos.front} label="Vorderseite" /><Thumb p={photos.back} label="Rückseite" />
          <button type="button" className="btn ghost sm" onClick={props.onPhotos}><Icon name="image" size={18} /> Fotos ändern</button>
          {props.pending && <button type="button" className="btn ghost sm" onClick={props.onRetryAnalysis}><Icon name="refresh" size={18} /> Analyse jetzt nachholen</button>}
        </div>
      )}
      {!photos.front && !photos.back && props.onAddPhoto && (
        <div className="fotoplus" role="group" aria-label="Foto hinzufügen">
          <span className="label">Foto vom Bier <small>(optional)</small></span>
          {props.photoBusy ? <span className="spinner" aria-label="Foto wird verarbeitet" /> : (
            <div className="row gap">
              <button type="button" className="btn ghost sm" onClick={() => props.onAddPhoto!('kamera')}><Icon name="camera" size={18} /> Kamera</button>
              <button type="button" className="btn ghost sm" onClick={() => props.onAddPhoto!('galerie')}><Icon name="image" size={18} /> Galerie</button>
            </div>
          )}
        </div>
      )}
      {props.onScanBarcode && !props.isEdit && (
        <div className="bcfeld">
          <button type="button" className="soft bcbtn" onClick={props.onScanBarcode}><Icon name="barcode" size={20} />{form.barcode ? 'Barcode erneut scannen' : 'Barcode scannen – Bier sicher erkennen'}</button>
          {props.barcodeNote && <p className="small" role="status">{props.barcodeNote}</p>}
        </div>
      )}

      {form.conflicts?.map((c) => (
        <div key={c.field} className="conflict" role="group" aria-label="Widersprüchliche Angaben">
          <strong>{c.field === 'date' ? 'Welches Datum gilt?' : c.field === 'place' ? 'Welche Stadt gilt?' : 'Welcher Alkoholgehalt stimmt?'}</strong>
          <div className="row gap wrap">{c.options.map((o) => <button key={o.value} type="button" className="chip" onClick={() => chooseConflict(c.field, o.value, o.place)}>{o.label}</button>)}</div>
        </div>
      ))}
      {form.candidates && form.candidates.length > 1 && (
        <div className="conflict" role="group" aria-label="Mögliche Varianten">
          <strong>Mehrere Produkte passen. Welches ist es?</strong>
          <div className="cands">{form.candidates.slice(0, 3).map((c) => <button key={c.label} type="button" className="cand" onClick={() => applyCandidate(c)}><strong>{c.label}</strong><small>{c.distinguishing}</small></button>)}</div>
        </div>
      )}

      {!props.isEdit && !props.lockedBeer && props.matches.length > 0 && (
        <fieldset className="matches">
          <legend>Kennst du dieses Bier schon?</legend>
          {props.matches.map((m) => (
            <label key={m.beer.id} className="radio"><input type="radio" name="link" checked={props.linkBeer === m.beer.id} onChange={() => props.setLinkBeer(m.beer.id)} />
              <span>Weitere Verkostung von <strong>{m.beer.name}{m.beer.variant ? ` ${m.beer.variant}` : ''}</strong> <small className="muted">({m.note})</small></span></label>
          ))}
          <label className="radio"><input type="radio" name="link" checked={props.linkBeer === 'neu' || props.linkBeer === null} onChange={() => props.setLinkBeer('neu')} /><span>Als neues Bier speichern</span></label>
          <p className="small muted">Bei „weitere Verkostung“ werden nur Produktdaten geteilt; Ort, Datum und Bewertung bleiben eigene Angaben.</p>
        </fieldset>
      )}
      {props.lockedBeer && <p className="hint">Neue Verkostung eines bekannten Biers – Produktdaten wurden übernommen, Ort, Datum und Bewertung sind neu.</p>}

      <div className="fgrid">
        <Field form={form} field="name" label="Biername *">
          <input value={form.name} onChange={(e) => set('name', e.target.value)} required aria-required="true" aria-invalid={!nameOk} placeholder="z. B. Duvel" lang="und" />
        </Field>
        <Field form={form} field="brewery" label="Brauerei"><input value={form.brewery} onChange={(e) => set('brewery', e.target.value)} lang="und" /></Field>
        <Field form={form} field="style" label="Stil" help={findStyle(form.style)?.code ? <p className="small muted">BJCP 2021 {findStyle(form.style)!.code}</p> : null}>
          <input value={form.style} onChange={(e) => set('style', e.target.value)} list="styles" placeholder="Vorschlag wählen oder frei eingeben" />
          <datalist id="styles">{STYLES.map((s) => <option key={s.name} value={s.name}>{styleLabel(s)}</option>)}</datalist>
        </Field>
        <Field form={form} field="abvText" label="Alkohol" help={form.abvText.trim() && !abvParsed ? <p className="small warn">Bitte als „5,2“, „alkoholfrei“ oder „&lt; 0,5“ angeben.</p> : null}>
          <div className="row gap">
            <input value={form.abvText} onChange={(e) => set('abvText', e.target.value)} inputMode="decimal" placeholder="z. B. 5,2 % vol." />
            <select aria-label="Schnellauswahl Alkohol" value="" onChange={(e) => e.target.value && set('abvText', e.target.value)} className="narrow">
              <option value="">…</option><option value="alkoholfrei">alkoholfrei</option><option value="< 0,5 % vol.">unter 0,5 %</option><option value="0,0 % vol.">0,0 %</option>
            </select>
          </div>
        </Field>
        <Field form={form} field="originCountry" label="Herkunft der Marke">
          <select value={form.originCountry} onChange={(e) => set('originCountry', e.target.value)}>
            <option value="">offen</option>{countryOptions().map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </Field>
        <Field form={form} field="place" label="Trinkort" help={props.locNote ? <p className="small muted">{props.locNote} Wähle die Stadt einfach selbst.</p> : form.meta.place?.source === 'exif' || form.meta.place?.source === 'gerät' ? <p className="small muted">Vorschlag aus dem Foto bzw. Gerät – bitte bestätigen oder ändern.</p> : null}>
          <CityPicker id="drinkplace" label="Stadt" value={form.place} text={form.placeText} onChange={(p, t) => setForm((f) => touch(touch(f, 'place', p), 'placeText', t))} />
        </Field>
        <Field form={form} field="address" label="Straße und Hausnummer (optional)" help={props.addressNote ? <p className="small muted">{props.addressNote}</p> : null}>
          <input value={form.address ?? ''} onChange={(e) => set('address', e.target.value)} placeholder="z. B. Kreuzstraße 4" autoComplete="street-address" />
        </Field>
        <Field form={form} field="date" label="Datum" help={dateBad ? <p className="small warn">Ungültiges Datum.</p> : !form.date ? <p className="small muted">Kein Aufnahmedatum vorhanden – „Datum wählen“ oder offen lassen.</p> : null}>
          <div className="row gap">
            <input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} aria-label="Datum wählen" />
            <input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} aria-label="Uhrzeit (optional)" className="narrow" />
          </div>
        </Field>
      </div>

      <div className="field">
        <span className="label">Bewertung</span>
        <StarInput value={form.rating} onChange={(v) => set('rating', v)} />
      </div>
      <div className="field">
        <span className="label">Geschmack</span>
        <div className="chips">{TAGS.map((t) => <button key={t} type="button" className={`chip ${form.tags.includes(t) ? 'on' : ''}`} aria-pressed={form.tags.includes(t)} onClick={() => set('tags', form.tags.includes(t) ? form.tags.filter((x) => x !== t) : [...form.tags, t])}>{t}</button>)}</div>
      </div>
      <div className="field">
        <span className="label">Würde ich wieder bestellen?</span>
        <div className="seg" role="radiogroup" aria-label="Würde ich wieder bestellen?">
          {(['ja', 'nein'] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={form.reorder === v} aria-pressed={form.reorder === v} onClick={() => set('reorder', form.reorder === v ? undefined : v)}>{v === 'ja' ? 'Ja' : 'Nein'}</button>)}
        </div>
      </div>
      <div className="field"><label className="label" htmlFor="note">Notiz</label><textarea id="note" rows={2} value={form.note} onChange={(e) => set('note', e.target.value)} /></div>

      <button type="button" className="btn link" aria-expanded={showMore} onClick={() => setShowMore(!showMore)}>{showMore ? 'Weniger Angaben' : 'Mehr Angaben (Variante, Barcode, Gebinde, Brauort …)'}</button>
      {showMore && (
        <div className="fgrid">
          <Field form={form} field="variant" label="Variante / Edition"><input value={form.variant} onChange={(e) => set('variant', e.target.value)} placeholder="z. B. Alkoholfrei, Barrel Aged 2024" /></Field>
          <Field form={form} field="barcode" label="Barcode (GTIN/EAN)" help={form.barcode && !isValidGtin(code) ? <p className="small warn">Prüfziffer passt nicht – bitte kontrollieren.</p> : null}>
            <div className="row gap"><input value={form.barcode} onChange={(e) => set('barcode', e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" />{props.onScanBarcode && <button type="button" className="btn ghost sm" onClick={props.onScanBarcode} aria-label="Barcode mit der Kamera scannen"><Icon name="barcode" size={18} /></button>}</div>
          </Field>
          <Field form={form} field="container" label="Gebinde">
            <select value={form.container} onChange={(e) => set('container', e.target.value as ReviewForm['container'])}><option value="">offen</option><option value="flasche">Flasche</option><option value="dose">Dose</option><option value="fass">Fassbier</option><option value="andere">Anderes</option></select>
          </Field>
          <Field form={form} field="volumeText" label="Füllmenge"><input value={form.volumeText} onChange={(e) => set('volumeText', e.target.value)} placeholder="z. B. 330 ml" /></Field>
          <Field form={form} field="venue" label="Lokalität (optional)"><input value={form.venue} onChange={(e) => set('venue', e.target.value)} placeholder="z. B. Biergarten am See" /></Field>
          <Field form={form} field="brewedAtText" label="Herkunftsort (Brauerei)" help={<p className="small muted">Stadt der Brauerei bzw. Marke. Nennt das Etikett einen anderen Brauort, trag diesen ein. Eine reine Vertriebs- oder Importeursadresse ist kein Brauort.</p>}>
            <CityPicker id="brewplace" label="Stadt" value={form.brewedAt} text={form.brewedAtText} onChange={(p, t) => setForm((f) => touch({ ...f, brewedAt: p }, 'brewedAtText', t))} />
          </Field>
          <Field form={form} field="ingredients" label="Zutaten"><textarea rows={2} value={form.ingredients} onChange={(e) => set('ingredients', e.target.value)} /></Field>
          <Field form={form} field="plato" label="Stammwürze (°P)"><input value={form.plato} onChange={(e) => set('plato', e.target.value)} inputMode="decimal" /></Field>
          <Field form={form} field="ibu" label="Bittere (IBU)"><input value={form.ibu} onChange={(e) => set('ibu', e.target.value)} inputMode="numeric" /></Field>
        </div>
      )}

      {props.dupWarn && (
        <div className="conflict" role="alertdialog" aria-label="Mögliches Duplikat">
          <strong>Mögliches Duplikat:</strong> {props.dupWarn}
          <div className="row gap wrap"><button type="button" className="btn ghost sm" onClick={props.onCancelDup}>Zurück</button><button type="button" className="btn primary sm" onClick={props.onForceSave}>Trotzdem als weitere Verkostung speichern</button></div>
        </div>
      )}

      {!props.isEdit && <div className="row gap draftline"><button type="button" className="btn ghost sm" onClick={props.onKeepDraft}>Als Entwurf behalten</button><button type="button" className="btn link danger sm" onClick={props.onDiscard}>Verwerfen</button></div>}
      <div className="sticky-actions">
        <button type="submit" className="btn primary" disabled={!nameOk || props.saving || !!dateBad} aria-disabled={!nameOk || props.saving}>
          <Icon name="check" size={19} />{props.saving ? 'Wird gespeichert …' : props.isEdit ? 'Änderungen speichern' : 'Speichern'}
        </button>
      </div>
      {!nameOk && <p className="small muted right">Für einen vollständigen Eintrag brauchst du nur einen Namen.</p>}
    </form>
  );
}
