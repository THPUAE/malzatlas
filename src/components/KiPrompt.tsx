import { Modal } from './ui';
import { setKiFrage } from '../services/analysis';

/** Erscheint einmalig beim ersten Hinzufügen eines Biers (nur Webapp). */
export function KiPrompt({ onSetup, onDecline, onLater }: { onSetup(): void; onDecline(): void; onLater(): void }) {
  return (
    <Modal title="KI-Unterstützung hinterlegen?" onClose={onLater}>
      <div className="kiprompt">
        <p>Malzatlas liest Etiketten schon direkt auf deinem Gerät und gleicht sie mit der Bierdatenbank ab. Wenn du möchtest, kannst du zusätzlich Google Gemini verbinden. Dann liest die KI die Fotos genauer aus und füllt auch seltene Biere vollständig aus, die nicht in der Datenbank stehen.</p>
        <p className="note">Kostenlos mit deinem Google-Konto, ohne Abo und ohne Kreditkarte, in etwa zwei Minuten eingerichtet. Mit Konto bleibt dein Schlüssel privat in deinem Konto und ist auf allen deinen Geräten da.</p>
        <div className="actions">
          <button type="button" className="primary" onClick={() => onSetup()}>Gemini einrichten</button>
          <button type="button" className="soft" onClick={() => { setKiFrage('nein'); onDecline(); }}>Nein danke, nicht mehr fragen</button>
        </div>
      </div>
    </Modal>
  );
}
