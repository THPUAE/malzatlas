import exifr from 'exifr';
import type { PhotoMeta } from '../types';
import { parseExifDateTime } from './dates';

/**
 * Liest EXIF lokal aus der ORIGINALDATEI, bevor das Bild verkleinert wird.
 * Wichtig: reviveValues:false, damit DateTimeOriginal als Rohtext kommt und nicht
 * in die Zeitzone des Browsers umgerechnet wird.
 * Dateidatum, Uploadzeit und aktueller Standort werden bewusst nicht verwendet.
 */
export async function readPhotoMeta(file: Blob, origin: PhotoMeta['origin']): Promise<PhotoMeta> {
  let tags: Record<string, unknown> | undefined;
  try {
    tags = await exifr.parse(file, {
      tiff: true, exif: true, gps: true, ifd1: false, xmp: false, icc: false, iptc: false,
      reviveValues: false, translateValues: false,
      pick: ['DateTimeOriginal', 'CreateDate', 'OffsetTimeOriginal', 'OffsetTime', 'GPSLatitude', 'GPSLatitudeRef', 'GPSLongitude', 'GPSLongitudeRef', 'GPSHPositioningError'],
    });
  } catch { tags = undefined; }
  const meta: PhotoMeta = { origin, hasExif: !!tags && Object.keys(tags).length > 0 };
  if (!tags) return meta;
  const dt = parseExifDateTime(tags.DateTimeOriginal) ?? parseExifDateTime(tags.CreateDate);
  if (dt) { meta.date = dt.date; meta.time = dt.time; }
  const off = tags.OffsetTimeOriginal ?? tags.OffsetTime;
  if (typeof off === 'string') meta.offset = off;
  const gps = gpsFromTags(tags);
  if (gps) meta.gps = gps;
  return meta;
}

export function dmsToDeg(v: unknown, ref: unknown): number | null {
  let deg: number | null = null;
  if (typeof v === 'number') deg = v;
  else if (Array.isArray(v) && v.length >= 1) deg = (+v[0] || 0) + (+v[1] || 0) / 60 + (+v[2] || 0) / 3600;
  if (deg === null || Number.isNaN(deg)) return null;
  if (ref === 'S' || ref === 'W') deg = -Math.abs(deg);
  return deg;
}

export function gpsFromTags(t: Record<string, unknown>): PhotoMeta['gps'] | undefined {
  const lat = dmsToDeg(t.GPSLatitude, t.GPSLatitudeRef);
  const lon = dmsToDeg(t.GPSLongitude, t.GPSLongitudeRef);
  if (lat === null || lon === null) return undefined;
  if (lat === 0 && lon === 0) return undefined; // Platzhalter mancher Apps
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return undefined;
  const acc = typeof t.GPSHPositioningError === 'number' ? t.GPSHPositioningError : undefined;
  return { lat, lon, accuracy: acc };
}
