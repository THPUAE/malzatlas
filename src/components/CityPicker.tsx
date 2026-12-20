import { useEffect, useState } from 'react';
import type { Place } from '../types';
import { cityToPlace, loadCities, resolvePlaceText, searchCities, type City } from '../lib/geo';
import { countryName, countryOptions } from '../lib/countries';
import { Icon } from './ui';

/** „Stadt suchen“: lokal über GeoNames-Daten; bei gleichnamigen Orten mit Region und Land. Freitext bleibt möglich (ohne Kartenpunkt). */
export function CityPicker({ id, label, value, text, onChange }: { id: string; label: string; value?: Place; text: string; onChange(place: Place | undefined, text: string): void }) {
  const [q, setQ] = useState(text);
  const [country, setCountry] = useState('');
  const [list, setList] = useState<City[] | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => { setQ(text); }, [text]);
  useEffect(() => { if (open && !list) loadCities().then(setList).catch(() => setErr('Ortsliste nicht verfügbar – der Ort wird als Text ohne Kartenpunkt gespeichert.')); }, [open, list]);
  const results = list && q.trim().length >= 2 && (!value || value.name !== q) ? searchCities(list, q, country || undefined, 8) : [];
  return (
    <div className="citypicker">
      <label htmlFor={id}>{label}</label>
      <div className="row gap">
        <input id={id} value={q} autoComplete="off" placeholder="Stadt suchen …" onFocus={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); onChange(undefined, e.target.value); }} aria-autocomplete="list" aria-controls={`${id}-list`} />
        <select aria-label="Land eingrenzen" value={country} onChange={(e) => setCountry(e.target.value)} className="narrow">
          <option value="">Land</option>
          {countryOptions().map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </div>
      {value?.cityId ? (
        <p className="small ok"><Icon name="check" size={14} /> {value.name}{value.region ? `, ${value.region}` : ''}, {countryName(value.country)} – mit Kartenpunkt (Stadtzentrum)</p>
      ) : q.trim() ? (() => { const auto = list ? resolvePlaceText(list, q) : null; return auto
        ? <p className="small muted">Ohne Auswahl wird beim Speichern <b>{auto.name}{auto.region ? `, ${auto.region}` : ''}, {countryName(auto.country)}</b> verwendet. Andere Stadt? Unten antippen.</p>
        : <p className="small muted">Ohne Auswahl wird „{q.trim()}“ als Text ohne Kartenpunkt gespeichert. Bitte eine Stadt aus der Liste antippen.</p>; })() : null}
      {err && <p className="small warn">{err}</p>}
      {open && results.length > 0 && (
        <ul className="suggest" id={`${id}-list`} role="listbox">
          {results.map((c) => (
            <li key={c.id}><button type="button" role="option" aria-selected={false} onClick={() => { const p = cityToPlace(c, 'manuell'); setQ(c.name); setOpen(false); onChange(p, c.name); }}>
              <strong>{c.name}</strong> <span className="muted">{[c.region, countryName(c.country)].filter(Boolean).join(', ')}</span>
            </button></li>
          ))}
        </ul>
      )}
      {open && list === null && !err && <p className="small muted">Ortsliste wird geladen …</p>}
    </div>
  );
}
