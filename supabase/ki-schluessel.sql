-- Malzatlas: Gemini-Schlüssel privat im eigenen Konto (damit er auf allen Geräten und in Safari wie in der Home-App da ist).
-- Einmal im Supabase-Dashboard unter „SQL Editor“ › „New query“ einfügen und „Run“ klicken.
-- Jede Person kann nur ihre eigene Zeile lesen und ändern; nicht angemeldete Zugriffe sind gesperrt.

create table if not exists public.malzatlas_einstellungen (
  user_id  uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  ki       jsonb,                                   -- {anbieter, schluessel, modell} oder null (= entfernt)
  geaendert timestamptz not null default now()
);
alter table public.malzatlas_einstellungen enable row level security;
revoke all on public.malzatlas_einstellungen from anon, public;
grant select, insert, update, delete on public.malzatlas_einstellungen to authenticated;

drop policy if exists "Eigene Einstellungen" on public.malzatlas_einstellungen;
create policy "Eigene Einstellungen" on public.malzatlas_einstellungen for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
