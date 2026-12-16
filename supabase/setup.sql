-- Malzatlas: Einrichtung für Konten und Synchronisierung.
-- Einmal im Supabase-Dashboard unter „SQL Editor“ › „New query“ einfügen und „Run“ klicken.

-- 1) Tabelle für Biere, Verkostungen und Entwürfe (je Eintrag eine Zeile, Inhalt als JSON)
create table if not exists public.malzatlas_items (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  kind       text        not null check (kind in ('beer', 'tasting', 'draft')),
  data       jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists malzatlas_items_sync on public.malzatlas_items (user_id, updated_at);

-- Server-Zeitstempel bei jeder Änderung (Grundlage für den Abgleich zwischen Geräten)
create or replace function public.malzatlas_touch() returns trigger language plpgsql as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists malzatlas_touch on public.malzatlas_items;
create trigger malzatlas_touch before insert or update on public.malzatlas_items
  for each row execute function public.malzatlas_touch();

-- 2) Zugriffsregeln: Jede Person sieht und ändert ausschließlich ihre eigenen Zeilen
-- Angemeldete Nutzer dürfen die Tabelle grundsätzlich verwenden (neuere Projekte geben das nicht automatisch frei);
-- welche Zeilen, regeln die Policies darunter. Nicht angemeldete Besucher (anon) erhalten keinen Zugriff.
grant select, insert, update, delete on public.malzatlas_items to authenticated;
alter table public.malzatlas_items enable row level security;
drop policy if exists "eigene Einträge lesen"   on public.malzatlas_items;
drop policy if exists "eigene Einträge anlegen" on public.malzatlas_items;
drop policy if exists "eigene Einträge ändern"  on public.malzatlas_items;
drop policy if exists "eigene Einträge löschen" on public.malzatlas_items;
create policy "eigene Einträge lesen"   on public.malzatlas_items for select to authenticated using (user_id = auth.uid());
create policy "eigene Einträge anlegen" on public.malzatlas_items for insert to authenticated with check (user_id = auth.uid());
create policy "eigene Einträge ändern"  on public.malzatlas_items for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "eigene Einträge löschen" on public.malzatlas_items for delete to authenticated using (user_id = auth.uid());

-- 3) Privater Speicher für Fotos: Ordner = Benutzer-ID, nur die eigene Person hat Zugriff
insert into storage.buckets (id, name, public, file_size_limit)
values ('fotos', 'fotos', false, 10485760)
on conflict (id) do nothing;
drop policy if exists "eigene Fotos lesen"   on storage.objects;
drop policy if exists "eigene Fotos anlegen" on storage.objects;
drop policy if exists "eigene Fotos ändern"  on storage.objects;
drop policy if exists "eigene Fotos löschen" on storage.objects;
create policy "eigene Fotos lesen"   on storage.objects for select to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "eigene Fotos anlegen" on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "eigene Fotos ändern"  on storage.objects for update to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "eigene Fotos löschen" on storage.objects for delete to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
