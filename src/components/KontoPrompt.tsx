import { useEffect } from 'react';
import { Icon, Modal } from './ui';
import { CloudAccount } from './CloudAccount';
import { useStore } from '../store';
import { cloudConfigured } from '../services/cloud';

const KEY = 'malzatlas.kontoFrage';
/** true, wenn beim Öffnen gefragt werden soll (Webapp mit Konten, nicht angemeldet, noch nicht abgelehnt). */
export function kontoFrageOffen(): boolean {
  if (!cloudConfigured()) return false;
  try { return localStorage.getItem(KEY) === null; } catch { return false; }
}
export const setKontoFrage = (v: 'nein' | 'angemeldet') => { try { localStorage.setItem(KEY, v); } catch { /* */ } };

/** Erscheint beim Öffnen der Webapp, solange kein Konto angemeldet ist und die Frage nicht abgelehnt wurde. */
export function KontoPrompt({ onClose }: { onClose(): void }) {
  const s = useStore();
  useEffect(() => { if (s.session) { setKontoFrage('angemeldet'); onClose(); } }, [s.session]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal title="Konto anlegen und Biere sichern?" onClose={onClose}>
      <div className="kontoprompt">
        <ul className="vorteile">
          <li><Icon name="shield" size={18} />Deine Biere und Fotos sind gesichert, auch wenn du den Browser leerst oder das Handy wechselst.</li>
          <li><Icon name="refresh" size={18} />Derselbe Bierpass auf Handy, Tablet und Computer.</li>
          <li><Icon name="users" size={18} />Freunde hinzufügen, Freundeskarte und Liter-Vergleich.</li>
        </ul>
        <p className="note">Kostenlos, nur E-Mail und Passwort. Ohne Konto bleibt dein Bierpass nur in diesem Browser auf diesem Gerät.</p>
        <CloudAccount startMode="neu" intro={false} />
        <button type="button" className="linkbtn ohnekonto" onClick={() => { setKontoFrage('nein'); onClose(); }}>Erstmal ohne Konto weiter</button>
        <p className="note small">Du kannst das Konto jederzeit später anlegen: oben rechts auf dein Profil › Konto.</p>
      </div>
    </Modal>
  );
}
