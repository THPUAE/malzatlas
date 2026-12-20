// Datenmodell von Malzatlas. Katalogdaten (Bier) und private Verkostungen sind getrennt.

/** Status eines vorgeschlagenen oder eingegebenen Feldes. */
export type FieldStatus = 'erkannt' | 'prüfen' | 'offen' | 'bestätigt';

/** Herkunft eines Feldwerts. */
export type FieldSource =
  | 'manuell'
  | 'exif'
  | 'gerät'
  | 'barcode'
  | 'claude'
  | 'bierdatenbank'
  | 'texterkennung'
  | 'openfoodfacts'
  | 'sammlung'
  | 'katalog'
  | 'schreibweise'
  | 'beispiel';

export interface FieldMeta {
  status: FieldStatus;
  source?: FieldSource;
  /** Belegstelle, z. B. „5,2 % vol. auf der Rückseite“. */
  evidence?: string;
  /** Einheit, falls relevant (z. B. „% vol.“, „ml“, „°P“). */
  unit?: string;
  /** true, sobald du das Feld selbst geändert hast. Spätere Erkennung überschreibt es nie. */
  touched?: boolean;
}

/** Alkoholangabe. „alkoholfrei“, „unter 0,5 %“ und „0,0 %“ sind unterschiedliche Aussagen. */
export type Abv =
  | { kind: 'prozent'; value: number }
  | { kind: 'alkoholfrei' }
  | { kind: 'unter05' };

export interface Place {
  /** GeoNames-ID der Stadt, falls zugeordnet. */
  cityId?: number;
  name: string;
  region?: string;
  /** ISO-3166-1-alpha-2 */
  country?: string;
  /** Koordinaten des Stadtzentrums (nie die genaue Fotoposition). */
  lat?: number;
  lon?: number;
  source: 'gps-foto' | 'gerät' | 'manuell' | 'text' | 'beispiel' | 'katalog';
}

export interface ProductDetails {
  ingredients?: string;
  hops?: string;
  plato?: number;
  ibu?: number;
  ebc?: number;
  fermentation?: string;
  servingTemp?: string;
}

export interface Beer {
  id: string;
  name: string;
  brewery?: string;
  variant?: string;
  style?: string;
  /** Land der Marke (ISO alpha-2). */
  originCountry?: string;
  /** Tatsächlicher Brauort, nur wenn belegt. */
  brewedAt?: Place;
  bottler?: string;
  importer?: string;
  abv?: Abv;
  barcodes: string[];
  vintage?: string;
  details: ProductDetails;
  /** Belegter Brauerei-Fakt mit Quelle (optional). */
  fact?: { text: string; source: string };
  favorite: boolean;
  /** Produktbild aus dem Malzatlas-Katalog (relativer Pfad), nur bei sicherer Zuordnung. */
  image?: string;
  /** Hintergrundton der Bildkachel (Index). */
  tone?: number;
  fields: Record<string, FieldMeta>;
  createdAt: string;
  updatedAt: string;
}

export type Container = 'flasche' | 'dose' | 'fass' | 'andere';
export type PhotoSide = 'front' | 'back';

export interface PhotoRef {
  /** ID des Bildes im Bildspeicher (große Kopie: id, Vorschau: id + ':t'). */
  id: string;
  w: number;
  h: number;
  /** SHA-256 der Originaldatei, für Duplikathinweise. */
  hash?: string;
}

export interface Tasting {
  id: string;
  beerId: string;
  /** Lokales Kalenderdatum YYYY-MM-DD, null wenn unbekannt. */
  date: string | null;
  time?: string;
  dateSource?: 'exif' | 'gerät' | 'manuell' | 'beispiel';
  place?: Place;
  /** Straße und Hausnummer (optional, privat – nie für Freunde sichtbar) */
  address?: string;
  venue?: string;
  photos: Partial<Record<PhotoSide, PhotoRef>>;
  container?: Container;
  volumeMl?: number;
  /** 0,5 bis 5 in halben Schritten; undefined = unbewertet. */
  rating?: number;
  note?: string;
  tags: string[];
  reorder?: 'ja' | 'nein';
  fields: Record<string, FieldMeta>;
  createdAt: string;
  updatedAt: string;
}

/** Ein noch nicht gespeicherter Scan. Bleibt bei Abbruch oder Fehler erhalten. */
export interface Draft {
  id: string;
  createdAt: string;
  updatedAt: string;
  source: 'kamera' | 'galerie' | 'manuell';
  photos: Partial<Record<PhotoSide, PhotoRef>>;
  photoMeta: Partial<Record<PhotoSide, PhotoMeta>>;
  form: ReviewForm;
  /** Bier, falls „Erneut probiert“. */
  beerId?: string;
  analysisPending?: boolean;
}

/** Aus einer Fotodatei gelesene Metadaten (vor dem Verkleinern). */
export interface PhotoMeta {
  origin: 'kamera' | 'galerie';
  /** Lokales Aufnahmedatum aus EXIF (DateTimeOriginal), ohne Zeitzonen-Umrechnung. */
  date?: string;
  time?: string;
  offset?: string;
  /** Nur flüchtig im Arbeitsspeicher, wird nie gespeichert. */
  gps?: { lat: number; lon: number; accuracy?: number };
  /** Aus GPS abgeleitete Stadt (Vorschlag). */
  place?: Place;
  hasExif: boolean;
}

/** Formularzustand der Prüfansicht. */
export interface ReviewForm {
  name: string;
  brewery: string;
  variant: string;
  style: string;
  originCountry: string;
  brewedAtText: string;
  brewedAt?: Place;
  abvText: string;
  barcode: string;
  volumeText: string;
  container: Container | '';
  date: string;
  time: string;
  place?: Place;
  placeText: string;
  address?: string;
  venue: string;
  rating?: number;
  tags: string[];
  note: string;
  reorder?: 'ja' | 'nein';
  ingredients: string;
  plato: string;
  ibu: string;
  meta: Record<string, FieldMeta>;
  /** Produktbild aus dem Katalog, wenn das Bier sicher zugeordnet wurde. */
  image?: string;
  /** Erkannter Etikettentext (nur zur Anzeige in der Prüfansicht). */
  rawText?: string;
  /** Bis zu drei Varianten bei mehrdeutiger Erkennung. */
  candidates?: Candidate[];
  conflicts?: Conflict[];
}

export interface Candidate {
  label: string;
  distinguishing: string;
  values: Partial<Pick<ReviewForm, 'name' | 'brewery' | 'variant' | 'style' | 'abvText' | 'originCountry'>>;
}

export interface Conflict {
  field: 'date' | 'place' | 'abvText';
  options: { label: string; value: string; place?: Place }[];
}

export interface Suggestion {
  field: keyof ReviewForm;
  value: string;
  source: FieldSource;
  evidence?: string;
  unit?: string;
  uncertain?: boolean;
}
