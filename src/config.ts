// Supabase-Projekt für Konten und Synchronisierung in der Webapp.
// Beide Werte sind öffentlich (stehen in jeder ausgelieferten App); geschützt werden die Daten durch die
// Zeilen-Sicherheitsregeln (RLS) in supabase/setup.sql. Leer = Webapp speichert nur lokal.
export const SUPABASE_URL = 'https://atomavtnptzrxfooncij.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_oMweRSWpdgeeDWovUJPqJA_WWYOuT8R';

// Verantwortliche Person für die Datenschutzhinweise (erscheint öffentlich in der App).
export const VERANTWORTLICH = { name: 'Tim Holtmann', email: 'adressevontim@gmail.com' };
// Region des Supabase-Projekts (Project Settings › General).
export const SUPABASE_REGION = 'eu-central-1 (Frankfurt am Main)';
