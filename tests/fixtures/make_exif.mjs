// Schreibt EXIF (Datum, Zeitzone, GPS) in die Testbilder. Aufruf: node tests/fixtures/make_exif.mjs
import piexif from 'piexifjs';
import { readFileSync, writeFileSync } from 'node:fs';
piexif.TAGS.Exif[36881] = { name: 'OffsetTimeOriginal', type: 'Ascii' };
const dir = 'tests/fixtures';
const deg = (v) => { v = Math.abs(v); const d = Math.floor(v); const m = Math.floor((v - d) * 60); const s = Math.round(((v - d) * 60 - m) * 60 * 100); return [[d, 1], [m, 1], [s, 100]]; };
function withExif(src, dst, { dt, off, lat, lon }) {
  const data = readFileSync(`${dir}/${src}`).toString('binary');
  const exif = { '0th': { [piexif.ImageIFD.Make]: 'Testkamera' }, Exif: { [piexif.ExifIFD.DateTimeOriginal]: dt }, GPS: {} };
  if (off) exif.Exif[36881] = off;
  if (lat !== undefined) Object.assign(exif.GPS, { [piexif.GPSIFD.GPSLatitudeRef]: lat >= 0 ? 'N' : 'S', [piexif.GPSIFD.GPSLatitude]: deg(lat), [piexif.GPSIFD.GPSLongitudeRef]: lon >= 0 ? 'E' : 'W', [piexif.GPSIFD.GPSLongitude]: deg(lon) });
  writeFileSync(`${dir}/${dst}`, Buffer.from(piexif.insert(piexif.dump(exif), data), 'binary'));
}
// Münster, Aasee: Vorder- und Rückseite, gleicher Tag, gleiche Position
withExif('front-base.jpg', 'duvel-muenster-front.jpg', { dt: '2024:06:14 19:30:05', off: '+02:00', lat: 51.9555, lon: 7.6110 });
withExif('back-base.jpg', 'duvel-muenster-back.jpg', { dt: '2024:06:14 19:30:41', off: '+02:00', lat: 51.9555, lon: 7.6110 });
// Brügge, kurz nach Mitternacht Ortszeit (UTC wäre noch der Vortag)
withExif('front-base.jpg', 'duvel-brugge-front.jpg', { dt: '2025:04:20 00:30:12', off: '+02:00', lat: 51.2085, lon: 3.2250 });
// Widerspruch: anderer Tag und andere Stadt (Köln)
withExif('back-base.jpg', 'conflict-koeln-back.jpg', { dt: '2025:04:22 18:00:00', off: '+02:00', lat: 50.9384, lon: 6.9599 });
console.log('EXIF geschrieben');
