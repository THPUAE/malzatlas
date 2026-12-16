-- Malzatlas: Gemeinsame Bierdatenbank („Gemeinschaft“).
-- Einmal im Supabase-Dashboard unter „SQL Editor“ › „New query“ einfügen und „Run“ klicken.
-- Geteilt werden NUR Bierangaben (Name, Brauerei, Stil, Alkohol, Land, Barcode) – keine Bewertungen, Orte, Daten, Fotos oder Notizen.
-- Wer etwas eingetragen hat, ist für andere nicht sichtbar (die öffentliche Ansicht enthält keine Benutzer-ID).

create table if not exists public.malzatlas_bierwissen (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  schluessel text        not null check (char_length(schluessel) between 2 and 260),
  name       text        not null check (char_length(name) between 2 and 120),
  brauerei   text                 check (char_length(brauerei) <= 120),
  stil       text                 check (char_length(stil) <= 80),
  alkohol    numeric(4,1)         check (alkohol between 0 and 20),
  land       text                 check (land ~ '^[A-Z]{2}$'),
  barcode    text                 check (barcode ~ '^[0-9]{8,14}$'),
  updated_at timestamptz not null default now(),
  primary key (user_id, schluessel)
);

grant select, insert, update, delete on public.malzatlas_bierwissen to authenticated;
alter table public.malzatlas_bierwissen enable row level security;
drop policy if exists "eigenes Bierwissen lesen"   on public.malzatlas_bierwissen;
drop policy if exists "eigenes Bierwissen anlegen" on public.malzatlas_bierwissen;
drop policy if exists "eigenes Bierwissen ändern"  on public.malzatlas_bierwissen;
drop policy if exists "eigenes Bierwissen löschen" on public.malzatlas_bierwissen;
create policy "eigenes Bierwissen lesen"   on public.malzatlas_bierwissen for select to authenticated using (user_id = auth.uid());
create policy "eigenes Bierwissen anlegen" on public.malzatlas_bierwissen for insert to authenticated with check (user_id = auth.uid());
create policy "eigenes Bierwissen ändern"  on public.malzatlas_bierwissen for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "eigenes Bierwissen löschen" on public.malzatlas_bierwissen for delete to authenticated using (user_id = auth.uid());

-- Öffentliche, zusammengefasste Ansicht: je Bier die häufigste Angabe und wie viele Personen es eingetragen haben.
create or replace view public.malzatlas_bierwissen_alle as
select schluessel,
       mode() within group (order by name)     as name,
       mode() within group (order by brauerei) as brauerei,
       mode() within group (order by stil)     as stil,
       mode() within group (order by alkohol)  as alkohol,
       mode() within group (order by land)     as land,
       mode() within group (order by barcode)  as barcode,
       count(*)::int                           as anzahl,
       max(updated_at)                         as stand
from public.malzatlas_bierwissen
group by schluessel;
grant select on public.malzatlas_bierwissen_alle to anon, authenticated;
