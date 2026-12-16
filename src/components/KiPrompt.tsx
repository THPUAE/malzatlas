import { Modal } from './ui';
import { setKiFrage } from '../services/analysis';

/** Erscheint einmalig beim ersten Hinzufügen eines Biers (nur Webapp). */
export function KiPrompt({ onSetup, onDecline, onLater }: { onSetup(): void; onDecline(): void; onLater(): void }) {
  return (
    <Modal title="KI-Unterstützung hinterlegen?" onClose={onLater}>
      <div className="kiprompt">
        <p>Malzatlas liest Etiketten schon direkt auf deinem Gerät und gleicht sie mit der Bierdatenbank ab. Wenn du möchtest, kannst du zusätzlich eine KI-Verbindung hinterlegen. Dann wertet Claude die Fotos aus und füllt Name, Brauerei, Stil, Alkohol, Land und Beschreibung deutlich zuverlässiger aus, auch bei Bieren, die nicht in der Datenbank stehen.</p>
        <p className="note">Dafür brauchst du einen eigenen Analyse-Server mit deinem Anthropic-Schlüssel. Der Schlüssel bleibt auf dem Server und wird nie im Browser gespeichert. Jede Analyse kostet dort ein paar Cent über dein Anthropic-Konto. Fotos werden ohne GPS- und EXIF-Daten gesendet.</p>
        <div className="actions">
          <button type="button" className="primary" onClick={() => onSetup()}>KI-Unterstützung einrichten</button>
          <button type="button" className="soft" onClick={() => { setKiFrage('nein'); onDecline(); }}>Nein danke, nicht mehr fragen</button>
        </div>
      </div>
    </Modal>
  );
}
