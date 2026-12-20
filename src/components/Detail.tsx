import { useState } from 'react';
import { useStore, usePhoto } from '../store';
import { Confirm, Flag, Icon, Modal, Score, Stars, toneOf } from './ui';
import { HopLogo } from './art';
import { abvToText } from '../lib/parse';
import { formatDateDe } from '../lib/dates';
import { countryName } from '../lib/countries';
import { findStyle, styleLabel } from '../lib/styles';
import { beerAvg } from '../lib/collection';
import type { Tasting } from '../types';

const CONTAINER: Record<string, string> = { flasche: 'Flasche', dose: 'Dose', fass: 'Fassbier', andere: 'Anderes Gebinde' };

export function Detail({ beerId, onClose, onRetaste, onEdit }: { beerId: string; onClose(): void; onRetaste(beerId: string): void; onEdit(tastingId: string): void }) {
  const s = useStore();
  const b = s.beers.find((x) => x.id === beerId);
  const ts = s.tastings.filter((t) => t.beerId === beerId).sort((a, c) => (c.date ?? '').localeCompare(a.date ?? ''));
  const [sel, setSel] = useState<string | null>(ts[0]?.id ?? null);
  const [side, setSide] = useState<'produkt' | 'front' | 'back'>(b?.image ? 'produkt' : 'front');
  const [confirm, setConfirm] = useState<null | { kind: 'tasting' | 'beer'; id: string }>(null);
  const cur = ts.find((t) => t.id === sel) ?? ts[0];
  const sides = cur ? (['front', 'back'] as const).filter((x) => cur.photos[x]) : [];
  const shown = side === 'produkt' && b?.image ? 'produkt' : sides.includes(side as 'front') ? side : sides[0];
  const photoUrl = usePhoto(shown && shown !== 'produkt' && cur ? cur.photos[shown]?.id : undefined);
  if (!b) return null;
  const style = findStyle(b.style);
  const avg = beerAvg({ beers: s.beers, tastings: s.tastings }, b.id);
  const origin = b.brewedAt ? `${b.brewedAt.name}${b.originCountry ? `, ${countryName(b.originCountry)}` : ''}` : b.originCountry ? countryName(b.originCountry) : '';

  return (
    <Modal title={s.sampleMode ? 'Beispielverkostung' : 'Verkostung'} onClose={onClose}>
      <div className="bigpic" style={{ ['--tone' as string]: toneOf(b) }}>
        {shown === 'produkt' ? <img className="product" src={b.image} alt={b.name} /> : photoUrl ? <img className="photo" src={photoUrl} alt={shown === 'back' ? 'Rückseite' : 'Vorderseite'} /> : <HopLogo size={56} />}
        <button type="button" className={`round favorite ${b.favorite ? 'liked' : ''}`} aria-pressed={b.favorite} onClick={() => s.toggleFavorite(b.id)} aria-label={b.favorite ? 'Aus Favoriten entfernen' : 'Als Favorit markieren'}>
          <Icon name={b.favorite ? 'heartFill' : 'heart'} size={19} />
        </button>
      </div>
      {(sides.length > 0 && (b.image || sides.length > 1)) && (
        <div className="sides" role="group" aria-label="Bild wählen">
          {b.image && <button type="button" className="soft" aria-pressed={shown === 'produkt'} onClick={() => setSide('produkt')}>Produkt</button>}
          {sides.map((x) => <button key={x} type="button" className="soft" aria-pressed={shown === x} onClick={() => setSide(x)}>{x === 'front' ? 'Vorderseite' : 'Rückseite'}</button>)}
        </div>
      )}
      <div className="detailname"><h2>{b.name}{b.variant ? ` ${b.variant}` : ''}</h2><Score value={avg} /></div>
      {cur && <p className="where"><Icon name="pin" size={17} />{[cur.place ? `${cur.place.name}${cur.place.country ? `, ${countryName(cur.place.country)}` : ''}` : 'Ort offen', formatDateDe(cur.date, true)].join(' · ')}</p>}
      <dl>
        <div><dt>Brauerei</dt><dd>{b.brewery || <span className="note">offen</span>}</dd></div>
        <div><dt>Bierstil</dt><dd>{b.style || <span className="note">offen</span>}</dd></div>
        <div><dt>Herkunft</dt><dd>{origin ? <>{b.originCountry && <Flag code={b.originCountry} />}{origin}</> : <span className="note">offen</span>}</dd></div>
        <div><dt>Alkoholgehalt</dt><dd>{abvToText(b.abv) || <span className="note">offen</span>}</dd></div>
        {cur?.container && <div><dt>Gebinde</dt><dd>{CONTAINER[cur.container]}{cur.volumeMl ? ` · ${cur.volumeMl} ml` : ''}</dd></div>}
        {cur?.address && <div><dt>Adresse</dt><dd>{cur.address}</dd></div>}
        {cur?.venue && <div><dt>Lokal</dt><dd>{cur.venue}</dd></div>}
        {b.barcodes.length > 0 && <div><dt>Barcode</dt><dd>{b.barcodes.join(', ')}</dd></div>}
        {b.details.plato !== undefined && <div><dt>Stammwürze</dt><dd>{String(b.details.plato).replace('.', ',')} °P</dd></div>}
        {b.details.ibu !== undefined && <div><dt>Bittere</dt><dd>{b.details.ibu} IBU</dd></div>}
        {b.details.ingredients && <div><dt>Zutaten</dt><dd>{b.details.ingredients}</dd></div>}
      </dl>
      {cur && cur.tags.length > 0 && <div className="tags">{cur.tags.map((t) => <span key={t}>{t[0].toUpperCase() + t.slice(1)}</span>)}</div>}
      {cur?.note && <p className="memo">{cur.note}</p>}
      {style && <p className="note"><strong>Stilhinweis{style.code ? ` (BJCP 2021, ${style.code})` : ''}:</strong> {style.hint} Allgemein für {styleLabel(style)}, nicht speziell für dieses Bier.</p>}
      {b.fact && <p className="note"><strong>Brauerei-Fakt:</strong> {b.fact.text} Quelle: {b.fact.source}</p>}

      {ts.length > 1 && (
        <section className="section">
          <h3>Alle Verkostungen ({ts.length})</h3>
          <ol className="history">
            {ts.map((t) => <HistoryItem key={t.id} t={t} active={t.id === cur?.id} onSelect={() => setSel(t.id)} onDelete={() => setConfirm({ kind: 'tasting', id: t.id })} disabled={s.sampleMode} />)}
          </ol>
        </section>
      )}
      {s.sampleMode ? <p className="note">In der Beispielansicht kannst du nichts verändern.</p> : (
        <div className="bottom">
          <button type="button" className="round cross danger" onClick={() => setConfirm(ts.length > 1 ? { kind: 'beer', id: b.id } : { kind: 'beer', id: b.id })} aria-label="Bier löschen"><Icon name="trash" size={19} /></button>
          {cur && <button type="button" className="soft" onClick={() => onEdit(cur.id)}><Icon name="edit" size={18} /> Bearbeiten</button>}
          <button type="button" className="primary" onClick={() => onRetaste(b.id)}><Icon name="plus" size={18} /> Erneut probiert</button>
        </div>
      )}
      {confirm && (
        <Confirm
          title={confirm.kind === 'beer' ? 'Bier löschen?' : 'Verkostung löschen?'}
          text={confirm.kind === 'beer' ? `„${b.name}“ und ${ts.length === 1 ? 'die Verkostung' : `alle ${ts.length} Verkostungen`} mit Fotos werden gelöscht.` : 'Diese Verkostung mit ihren Fotos wird gelöscht. Das lässt sich nicht rückgängig machen.'}
          confirmLabel="Löschen" danger
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            const c = confirm; setConfirm(null);
            if (c.kind === 'beer') { await s.removeBeer(c.id); s.toast('Bier gelöscht.'); onClose(); }
            else { const last = ts.length === 1; await s.removeTasting(c.id); s.toast('Verkostung gelöscht.'); if (last) onClose(); }
          }}
        />
      )}
    </Modal>
  );
}

function HistoryItem({ t, active, onSelect, onDelete, disabled }: { t: Tasting; active: boolean; onSelect(): void; onDelete(): void; disabled: boolean }) {
  const ph = t.photos.front ?? t.photos.back;
  const url = usePhoto(ph ? ph.id + ':t' : undefined);
  return (
    <li className={`hist ${active ? 'on' : ''}`}>
      <button type="button" className="hist-main" onClick={onSelect} aria-current={active}>
        <span className="row-img">{url ? <img src={url} alt="" /> : null}</span>
        <span className="row-text">
          <strong>{formatDateDe(t.date, true)}{t.time ? `, ${t.time} Uhr` : ''}</strong>
          <small>{[t.place ? `${t.place.name}${t.place.country ? ` (${countryName(t.place.country)})` : ''}` : 'Ort offen', t.venue, t.container ? CONTAINER[t.container] : '', t.volumeMl ? `${t.volumeMl} ml` : ''].filter(Boolean).join(' · ')}</small>
          {t.place?.source === 'text' && <small className="muted">ohne Kartenpunkt</small>}
          {t.tags.length > 0 && <small className="tags">{t.tags.join(' · ')}</small>}
          {t.note && <small className="note">„{t.note}“</small>}
          {t.reorder && <small>Würde ich wieder bestellen: {t.reorder}</small>}
        </span>
        <Stars value={t.rating} small />
      </button>
      <button type="button" className="round cross" onClick={onDelete} aria-label="Verkostung löschen" disabled={disabled}><Icon name="trash" size={20} /></button>
    </li>
  );
}
