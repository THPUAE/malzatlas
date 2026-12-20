import { useEffect, useRef, useState } from 'react';
import { detectBarcodeFrame } from '../services/barcode';
import { Icon } from './ui';

/**
 * Live-Barcode-Scanner mit der Rückkamera. Die Bilder werden nur auf dem Gerät ausgewertet
 * und nicht gespeichert; gefunden werden nur EAN/UPC-Codes mit gültiger Prüfziffer.
 */
export function BarcodeScanner({ onCode, onClose }: { onCode(code: string): void; onClose(): void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const fertig = useRef(false);

  useEffect(() => {
    let stream: MediaStream | null = null; let timer = 0; let aus = false;
    const canvas = document.createElement('canvas');
    const stop = () => { aus = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
    const tick = async () => {
      const v = video.current;
      if (aus || !v || v.readyState < 2 || !v.videoWidth) { timer = window.setTimeout(tick, 200); return; }
      // Mittleren Bereich auswerten (dort liegt der Rahmen), auf höchstens 900 px Breite
      const sw = v.videoWidth * 0.8, sh = Math.min(v.videoHeight * 0.5, sw * 0.6);
      const sc = Math.min(1, 900 / sw);
      canvas.width = Math.round(sw * sc); canvas.height = Math.round(sh * sc);
      canvas.getContext('2d', { willReadFrequently: true })!.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
      const code = await detectBarcodeFrame(canvas).catch(() => null);
      if (aus) return;
      if (code && !fertig.current) { fertig.current = true; try { navigator.vibrate?.(60); } catch { /* */ } stop(); onCode(code); return; }
      timer = window.setTimeout(tick, 150);
    };
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setFehler('Dieser Browser erlaubt keinen Kamerazugriff. Fotografiere den Barcode stattdessen als Rückseite.'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (aus) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = video.current!; v.srcObject = stream; await v.play().catch(() => undefined);
        setLaeuft(true); tick();
      } catch (e) {
        const n = (e as Error).name;
        setFehler(n === 'NotAllowedError' || n === 'SecurityError'
          ? 'Kein Kamerazugriff. Erlaube die Kamera für diese Seite (iPhone: Einstellungen › Safari › Kamera) oder fotografiere den Barcode als Rückseite.'
          : 'Die Kamera konnte nicht gestartet werden. Fotografiere den Barcode stattdessen als Rückseite.');
      }
    })();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    document.addEventListener('keydown', onKey, true);
    return () => { stop(); document.removeEventListener('keydown', onKey, true); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="overlay bcscan" role="dialog" aria-modal="true" aria-label="Barcode scannen">
      <video ref={video} playsInline muted autoPlay aria-hidden="true" />
      <div className="bcrahmen" aria-hidden="true"><span /></div>
      <div className="bcinfo">
        {fehler ? <p role="alert">{fehler}</p> : <p aria-live="polite">{laeuft ? 'Halte den Barcode in den Rahmen. Er wird automatisch erkannt.' : 'Kamera wird gestartet …'}</p>}
        <button type="button" className="soft" onClick={onClose}><Icon name="close" size={18} />Abbrechen</button>
      </div>
    </div>
  );
}
