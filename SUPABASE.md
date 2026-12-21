# Konten und Synchronisierung einrichten (Supabase, kostenlos)

Ohne diese Einrichtung speichert die Webapp nur im Browser des jeweiligen Geräts. Mit einem Supabase-Projekt
bekommt jede Person ein eigenes Malzatlas-Konto (E-Mail + Passwort), und ihr Bierpass ist auf allen Geräten gleich.

**Kosten:** Der kostenlose Supabase-Tarif reicht für einen privaten Bierpass (u. a. 500 MB Datenbank, 1 GB Dateien
für Fotos, 50.000 monatlich aktive Nutzer). Achtung: Kostenlose Projekte werden nach etwa einer Woche ohne Nutzung
pausiert und lassen sich im Dashboard mit einem Klick wieder starten. Aktuelle Bedingungen: https://supabase.com/pricing

## Schritte

1. Auf https://supabase.com ein Konto anlegen und **New project** wählen. Name z. B. `malzatlas`,
   Region **Central EU (Frankfurt)**, ein sicheres Datenbank-Passwort vergeben (wird für die App nicht gebraucht).
2. Im Projekt **SQL Editor › New query** öffnen, den Inhalt von `supabase/setup.sql` einfügen und **Run** klicken.
   Das legt die Tabelle, die Zugriffsregeln (jede Person sieht nur ihre eigenen Daten) und den privaten Foto-Speicher an.
3. **Authentication › URL Configuration:** bei **Site URL** die Adresse der App eintragen,
   z. B. `https://thpuae.github.io/malzatlas/`, und dieselbe Adresse unter **Redirect URLs** hinzufügen.
4. **Project Settings › API** (bzw. **Data API**): die **Project URL** und den **anon / publishable key** kopieren
   und in `src/config.ts` eintragen. Beide Werte sind für die Veröffentlichung gedacht; geheim bleiben muss nur der
   `service_role`-Schlüssel – den nie in die App eintragen.
5. Änderung ins Repository übernehmen – GitHub Actions veröffentlicht die App automatisch neu.

## So funktioniert es

- Das Gerät bleibt der erste Speicher (offline nutzbar). Änderungen kommen in eine Warteschlange und werden
  hochgeladen, sobald Internet da ist; Änderungen anderer Geräte werden beim Öffnen der App, beim Zurückkehren
  und jede Minute geholt. Bei gleichzeitigen Änderungen gewinnt der neuere Stand.
- Fotos liegen im privaten Bucket `fotos` im Ordner der Benutzer-ID.
- Beim ersten Anmelden auf einem Gerät werden die bisherigen Einträge ohne Konto ins Konto übernommen.
- Bestätigungs-E-Mails verschickt Supabase im kostenlosen Tarif mit einem kleinen Kontingent (wenige pro Stunde).
  Für mehr Personen unter **Authentication › Emails** einen eigenen SMTP-Versand einrichten.

## Gemeinsame Bierdatenbank (optional)

Damit Bierangaben aller Konten als Vorschläge für alle erscheinen, einmal den Inhalt von `supabase/gemeinschaft.sql`
im SQL Editor ausführen. Geteilt werden nur Name, Brauerei, Stil, Alkohol, Land und Barcode – keine Bewertungen,
Orte, Daten, Fotos oder Notizen, und die öffentliche Ansicht enthält keine Benutzer-ID. Ohne diesen Schritt
funktioniert die App wie bisher, nur ohne gemeinsame Vorschläge.

## Freunde, Freundeskarte und Liter-Vergleich (optional)

Einmal den Inhalt von `supabase/freunde.sql` im SQL Editor ausführen. Danach wählt jede Person unter „Freunde“
einen Benutzernamen, sucht andere per Benutzername und schickt Anfragen. Erst nach dem Annehmen sehen sich beide
gegenseitig: Biername, Brauerei, Stil, Land, Datum, Stadt, Gebinde, Menge und Bewertung. Fotos, Notizen, Lokalnamen
und E-Mail-Adressen bleiben privat. Die Freundschaft kann jede Seite jederzeit beenden.

## Freigaben je Freund (optional, nach freunde.sql)

`supabase/freigaben.sql` einmal ausführen. Danach legt jede Person pro Freund fest, ob dieser ihre Biere, Trinkorte
und Mengen sieht (Freunde › Teilen). Ohne Einstellung ist alles freigegeben.

## Fotos für Freunde (optional, nach freigaben.sql)

`supabase/freunde-fotos.sql` einmal ausführen. Danach gibt es unter Freunde › Teilen den Schalter „Fotos meiner
Biere“. Standardmäßig ist er aus. Nur wenn er für einen Freund an ist, darf dieser die kleinen Vorschaubilder
(`…_t`) dieser Person aus dem privaten Bucket laden; die großen Fotos bleiben privat. Die Freundeskarte zeigt dann
das Bierfoto statt der Initialen, ein Tipp darauf zeigt, von wem es ist.

## Profilbilder für Freunde (nach freunde-fotos.sql)

`supabase/freunde-profilbild.sql` einmal ausführen. Bestätigte Freunde dürfen danach genau die Datei
`<uid>/profilbild` lesen. Das Skript korrigiert außerdem `malzatlas_darf_fotos_sehen`: Der Parameter hieß wie die
Spalte `owner` und wurde als Spalte gelesen, sodass eine Foto-Freigabe eines Freundes auch die Vorschaubilder
anderer Freunde lesbar machte. Jetzt gilt die Freigabe nur für die Person, die sie erteilt hat.

## Gemini-Schlüssel im Konto (optional)

`supabase/ki-schluessel.sql` einmal ausführen. Danach wird ein im Profil eingerichteter Gemini-Schlüssel zusätzlich
privat in `malzatlas_einstellungen` gespeichert (nur die eigene Person kann die Zeile lesen oder ändern) und nach dem
Anmelden auf jedem Gerät übernommen. Entfernen im Profil entfernt ihn auch aus dem Konto. Ohne die Tabelle bleibt
der Schlüssel wie bisher nur auf dem Gerät.
