import { SUPABASE_REGION, VERANTWORTLICH } from '../config';

export const DATENSCHUTZ_STAND = '17.12.2026';

/** Datenschutzhinweise der Webapp (Art. 13 DSGVO). */
export function Datenschutz() {
  const mail = <a href={`mailto:${VERANTWORTLICH.email}`}>{VERANTWORTLICH.email}</a>;
  return (
    <div className="datenschutz">
      <p className="note">Stand: {DATENSCHUTZ_STAND}. Malzatlas ist ein privates, nicht kommerzielles Projekt für Freunde.</p>

      <h3>Verantwortlich</h3>
      <p>{VERANTWORTLICH.name}, E-Mail: {mail}</p>

      <h3>Ohne Konto</h3>
      <p>Deine Biere, Fotos und Einstellungen bleiben im Speicher deines Browsers auf deinem Gerät. Der Betreiber hat darauf keinen Zugriff. Die Texterkennung, die Bierdatenbank, die Städtesuche und die Karten laufen auf deinem Gerät. Der Barcode-Scanner nutzt die Kamera nur, solange er geöffnet ist; die Kamerabilder werden auf dem Gerät ausgewertet und nicht gespeichert. Nachgeschlagen wird nur die Barcode-Nummer.</p>

      <h3>Mit Konto</h3>
      <p>Gespeichert werden deine E-Mail-Adresse, dein Passwort (nur verschlüsselt als Prüfwert), deine Biereinträge, Fotos, dein Profilbild, dein Benutzername und – falls eingerichtet – dein Gemini-Schlüssel (nur für dich lesbar). Fotos werden vor dem Hochladen verkleinert, GPS- und andere Metadaten werden entfernt. Als Ort wird die Stadt mit den Koordinaten ihres Zentrums gespeichert, dazu optional Straße und Hausnummer als Text – nie die genauen Koordinaten. Die Adresse sehen Freunde nicht.</p>
      <p>Dafür nutzt Malzatlas den Dienst Supabase (Supabase Inc.) als Auftragsverarbeiter. Die Daten liegen auf Servern in der Region {SUPABASE_REGION}. Rechtsgrundlage ist die Bereitstellung der App, die du nutzt (Art. 6 Abs. 1 lit. b DSGVO).</p>

      <h3>Freunde und gemeinsame Bierdatenbank</h3>
      <p>Deinen Benutzernamen können andere angemeldete Personen finden. Erst wenn du eine Freundschaftsanfrage annimmst oder deine angenommen wird, sehen sich beide gegenseitig: Biername, Brauerei, Stil, Land, Datum, Stadt, Gebinde, Menge und Bewertung. Unter „Teilen“ legst du für jeden Freund fest, ob er deine Biere, die Stadt und die Menge sieht. Ein kleines Vorschaubild deiner Fotos sieht ein Freund nur, wenn du für ihn „Fotos“ einschaltest; das ist standardmäßig aus. Dein Profilbild sehen alle bestätigten Freunde. Notizen, Lokalnamen, Adressen und deine E-Mail-Adresse sehen Freunde nie. Eine Freundschaft kannst du jederzeit beenden.</p>
      <p>Mit Konto teilt Malzatlas außerdem die reinen Bierangaben (Name, Brauerei, Stil, Alkohol, Land, Barcode) in einer gemeinsamen Bierdatenbank, ohne Hinweis darauf, von wem sie stammen. Das kannst du unter Profil › Konto abschalten.</p>

      <h3>Dienste anderer Anbieter</h3>
      <ul>
        <li><b>GitHub Pages</b> (GitHub Inc., USA) liefert die App aus. Dabei verarbeitet GitHub technisch notwendig deine IP-Adresse.</li>
        <li><b>OpenStreetMap Nominatim</b> (OpenStreetMap Foundation, Vereinigtes Königreich; dafür gilt ein Angemessenheitsbeschluss der EU): Wenn ein Standort bekannt ist (Kamera-Standort oder Ortsdaten im Foto), werden einmal die Koordinaten gesendet, um Straße und Hausnummer zu ermitteln, technisch auch deine IP-Adresse. Gespeichert wird nur die Adresse als Text. Abschaltbar im Profil. Adressdaten © OpenStreetMap-Mitwirkende (ODbL).</li>
        <li><b>Open Food Facts</b> (Frankreich): Beim Scannen wird nur die Barcode-Nummer abgefragt, technisch auch deine IP-Adresse. Abschaltbar im Profil.</li>
        <li><b>Google Gemini</b> (Google, USA): nur wenn du selbst einen Schlüssel einrichtest. Dann gehen verkleinerte Etikettenfotos ohne Metadaten an Google. Im kostenlosen Tarif darf Google sie zur Verbesserung seiner Dienste nutzen. Rechtsgrundlage ist deine Einwilligung beim Einrichten (Art. 6 Abs. 1 lit. a DSGVO), Widerruf jederzeit mit „Schlüssel entfernen“.</li>
        <li><b>Standort:</b> Nur wenn du es im Browser erlaubst, wird beim Fotografieren oder bei „Im Glas / vom Fass“ einmal der Standort abgefragt (auch beim Barcode-Scan). Die Stadt wird auf deinem Gerät bestimmt; für Straße und Hausnummer siehe OpenStreetMap oben.</li>
      </ul>

      <h3>Cookies und Tracking</h3>
      <p>Malzatlas verwendet kein Tracking, keine Werbung und keine Analyse-Dienste. Im Browserspeicher liegen nur die Anmeldung und deine Einstellungen, die für die App nötig sind.</p>

      <h3>Speicherdauer und Löschung</h3>
      <p>Deine Daten bleiben gespeichert, bis du sie löschst. Einzelne Einträge löschst du in der App. Möchtest du dein Konto mit allen Daten löschen lassen, schreib eine E-Mail an {mail}. Eine Sicherung deiner Daten kannst du jederzeit unter Profil › Exportieren erstellen.</p>

      <h3>Deine Rechte</h3>
      <p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch sowie auf Widerruf einer Einwilligung. Wende dich dafür an {mail}. Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel bei der Behörde deines Bundeslands.</p>
    </div>
  );
}
