import { useEffect, useRef, type ReactNode } from 'react';
import HOP from '../assets/hop.svg';
import { countryName, flagEmoji } from '../lib/countries';
import type { FieldMeta } from '../types';
import { SOURCE_LABEL } from '../lib/fields';

import {
  LayoutGrid, List, Map as MapIcon, ScanLine, Heart, ChartNoAxesColumn, User, Search, SlidersHorizontal, X, Camera, Images, Pencil,
  ArrowLeftRight, RotateCw, Trash2, Replace, MapPin, ChevronLeft, Plus, Download, Upload, Check, LocateFixed, RefreshCw, BookOpen,
  Star, Beer, Globe, Hop, ArrowUpDown, ChevronDown, ChevronRight, ShieldCheck, Info, ScanBarcode, ScanText, Maximize2, ImagePlus, Sparkles, Minimize2, Expand, Shuffle, Tag, CalendarDays,
  Users, type LucideIcon,
} from 'lucide-react';
import { TONES } from '../data/catalog';
import type { Beer as BeerT } from '../types';

const ICONS = {
  grid: LayoutGrid, list: List, map: MapIcon, scan: ScanLine, heart: Heart, heartFill: Heart, chart: ChartNoAxesColumn, user: User, search: Search,
  filter: SlidersHorizontal, close: X, camera: Camera, image: Images, edit: Pencil, swap: ArrowLeftRight, rotate: RotateCw, trash: Trash2, replace: Replace,
  pin: MapPin, back: ChevronLeft, plus: Plus, download: Download, upload: Upload, check: Check, locate: LocateFixed, refresh: RefreshCw, book: BookOpen,
  star: Star, beer: Beer, globe: Globe, hop: Hop, sort: ArrowUpDown, chevronDown: ChevronDown, chevronRight: ChevronRight, shield: ShieldCheck, info: Info,
  barcode: ScanBarcode, scanText: ScanText, expand: Maximize2, imagePlus: ImagePlus, sparkles: Sparkles, fullscreen: Expand, shrink: Minimize2, shuffle: Shuffle, tag: Tag, calendar: CalendarDays, users: Users,
} satisfies Record<string, LucideIcon>;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, label, className }: { name: IconName; size?: number; label?: string; className?: string }) {
  const C = ICONS[name];
  const fill = name === 'heartFill' || (name === 'star' && className?.includes('fill'));
  return <C size={size} strokeWidth={1.9} fill={fill ? 'currentColor' : 'none'} className={`i ${className ?? ''}`} aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label} />;
}

const FLAGS = import.meta.glob('../../node_modules/flag-icons/flags/4x3/*.svg', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const flagUrl = (code: string) => FLAGS[`../../node_modules/flag-icons/flags/4x3/${code.toLowerCase()}.svg`];

export function Flag({ code, withName = false, big = false }: { code?: string; withName?: boolean; big?: boolean }) {
  if (!code) return null;
  const url = flagUrl(code);
  return (
    <>
      {url ? <img className={`flag ${big ? 'big' : ''}`} src={url} alt={withName ? '' : countryName(code)} title={countryName(code)} /> : <span className="flag-emoji" title={countryName(code)}>{flagEmoji(code)}</span>}
      {withName && <span>{countryName(code)}</span>}
    </>
  );
}

export function toneOf(b: Pick<BeerT, 'id' | 'tone'>): string {
  if (b.tone !== undefined) return TONES[b.tone % TONES.length];
  let h = 0; for (const ch of b.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/** Bildfläche einer Bierkachel: Produktbild (Katalog) oder dein Foto, sonst Hopfen-Signet. */
export function BeerPic({ beer, photoUrl, className = 'pic', children }: { beer: BeerT; photoUrl?: string; className?: string; children?: ReactNode }) {
  return (
    <div className={className} style={{ ['--tone' as string]: toneOf(beer) }}>
      {beer.image ? <img className={`product ${/asahi|sapp|del/.test(beer.image) ? 'short' : ''}`} src={beer.image} alt={beer.name} loading="lazy" />
        : photoUrl ? <img className="photo" src={photoUrl} alt={beer.name} loading="lazy" />
          : <img className="nopic" src={HOP} alt="" />}
      {children}
    </div>
  );
}

/** Kompakte Bewertung wie „★ 4,5“. */
export function Score({ value }: { value?: number | null }) {
  if (value === undefined || value === null) return null;
  return <span className="score" aria-label={`${fmtNum(value)} von 5 Sternen`}><Icon name="star" size={16} className="fill" />{fmtNum(value)}</span>;
}
export const fmtNum = (v: number, d = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });

/** Sternanzeige: halbe Sterne möglich; unbewertet wird als Text gezeigt, nicht als null Sterne. */
export function Stars({ value, small = false }: { value?: number | null; small?: boolean }) {
  if (value === undefined || value === null) return <span className={`stars none ${small ? 'sm' : ''}`}>unbewertet</span>;
  const label = `${value.toLocaleString('de-DE', { maximumFractionDigits: 1 })} von 5 Sternen`;
  return (
    <span className={`stars ${small ? 'sm' : ''}`} role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((i) => {
        const f = value >= i ? 1 : value >= i - 0.5 ? 0.5 : 0;
        return (
          <svg key={i} viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id={`g${i}${f}`}><stop offset={`${f * 100}%`} stopColor="currentColor" /><stop offset={`${f * 100}%`} stopColor="transparent" /></linearGradient></defs>
            <path d="M12 3.5l2.6 5.5 6 .7-4.4 4.1 1.2 6-5.4-3-5.4 3 1.2-6L3.4 9.7l6-.7z" fill={`url(#g${i}${f})`} stroke="currentColor" strokeWidth="1.3" /></svg>
        );
      })}
      <span className="stars-num">{value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
    </span>
  );
}

/** Bewertungseingabe 0,5–5 und „unbewertet“. */
export function StarInput({ value, onChange }: { value?: number; onChange(v?: number): void }) {
  const steps = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  return (
    <div className="star-input">
      <div className="star-row" role="radiogroup" aria-label="Bewertung">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className="star-cell">
            {[i - 0.5, i].map((v) => (
              <button key={v} type="button" role="radio" aria-checked={value === v} aria-label={`${String(v).replace('.', ',')} Sterne`}
                className={`half ${v % 1 ? 'l' : 'r'} ${value !== undefined && value >= v ? 'on' : ''}`} onClick={() => onChange(v)} />
            ))}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.5 6 .7-4.4 4.1 1.2 6-5.4-3-5.4 3 1.2-6L3.4 9.7l6-.7z" /></svg>
            <i className="fillmask" style={{ width: value === undefined ? 0 : value >= i ? '100%' : value >= i - 0.5 ? '50%' : 0 }} aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.5 6 .7-4.4 4.1 1.2 6-5.4-3-5.4 3 1.2-6L3.4 9.7l6-.7z" /></svg>
            </i>
          </span>
        ))}
      </div>
      <span className="star-val">{value === undefined ? 'unbewertet' : `${String(value).replace('.', ',')} / 5`}</span>
      <button type="button" className={`chip ${value === undefined ? 'on' : ''}`} onClick={() => onChange(undefined)}>Unbewertet</button>
      <span className="sr-only">{steps.length} Stufen</span>
    </div>
  );
}

export function StatusBadge({ meta, value }: { meta?: FieldMeta; value?: string }) {
  const st = meta?.status ?? (value ? 'erkannt' : 'offen');
  const label = { erkannt: 'erkannt', prüfen: 'prüfen', offen: 'offen', bestätigt: 'bestätigt' }[st];
  const src = meta?.source ? ` · ${SOURCE_LABEL[meta.source] ?? meta.source}` : '';
  return <span className={`badge b-${st === 'prüfen' ? 'pruefen' : st === 'bestätigt' ? 'ok' : st}`}>{label}{st !== 'offen' && src}</span>;
}

export function Modal({ title, onClose, children, wide = false, labelledBy }: { title: string; onClose(): void; children: ReactNode; wide?: boolean; labelledBy?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // onClose ändert sich bei vielen Aufrufern mit jedem Rendern (z. B. bei jedem Tastendruck im Formular).
  // Deshalb nur über eine Referenz nutzen: Der Dialog setzt den Fokus nur EINMAL beim Öffnen –
  // sonst springt er nach jedem Buchstaben aus dem Eingabefeld und die Tastatur schließt sich.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('noscroll');
    return () => { document.removeEventListener('keydown', onKey); document.body.classList.remove('noscroll'); prev?.focus?.(); };
  }, []);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) closeRef.current(); }}>
      <div className={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={labelledBy ? undefined : title} aria-labelledby={labelledBy} tabIndex={-1} ref={ref}>
        <div className="topline">
          <h2 id={labelledBy}>{title}</h2>
          <button type="button" className="round cross" onClick={onClose} aria-label="Schließen"><Icon name="close" /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Confirm({ title, text, confirmLabel, danger, onConfirm, onCancel }: { title: string; text: string; confirmLabel: string; danger?: boolean; onConfirm(): void; onCancel(): void }) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p>{text}</p>
      <div className="row end gap">
        <button type="button" className="btn ghost" onClick={onCancel}>Abbrechen</button>
        <button type="button" className={`btn ${danger ? 'danger' : 'primary'}`} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}
