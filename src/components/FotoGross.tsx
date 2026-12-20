import { useEffect, useRef } from 'react';
import { usePhoto } from '../store';
import { Icon } from './ui';

/** Foto bildschirmfüllend ansehen (Zoomen mit zwei Fingern möglich). Escape schließt nur das Foto. */
export function FotoGross({ id, label, onClose }: { id: string; label: string; onClose(): void }) {
  const gross = usePhoto(id); const klein = usePhoto(id + ':t');
  const url = gross ?? klein;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="fotogross" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {url ? <img src={url} alt={label} /> : <p className="note">Foto wird geladen …</p>}
      <button ref={ref} type="button" className="round cross" onClick={onClose} aria-label="Foto schließen"><Icon name="close" /></button>
      <small>{label} · mit zwei Fingern zoomen</small>
    </div>
  );
}
