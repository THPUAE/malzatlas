-- Malzatlas: Benutzernamen und Freunde.
-- Einmal im Supabase-Dashboard unter „SQL Editor“ › „New query“ einfügen und „Run“ klicken.
-- Voraussetzung: setup.sql wurde bereits ausgeführt.
--
-- Was Freunde sehen (nur nach angenommener Freundschaftsanfrage):
--   Biername, Brauerei, Stil, Herkunftsland, Datum, Trinkort (Stadt), Gebinde, Menge und Bewertung.
-- Was privat bleibt: Fotos, Notizen, Lokalname, Tags, Entwürfe, E-Mail-Adresse.

-- 1) Benutzernamen (für alle angemeldeten Personen suchbar)
create table if not exists public.malzatlas_profile (
  user_id     uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  benutzername text       not null unique check (benutzername ~ '^[a-z0-9_.]{3,20}$'),
  updated_at  timestamptz not null default now()
);
grant select, insert, update, delete on public.malzatlas_profile to authenticated;
alter table public.malzatlas_profile enable row level security;
drop policy if exists "Benutzernamen lesen"         on public.malzatlas_profile;
drop policy if exists "eigenen Benutzernamen anlegen" on public.malzatlas_profile;
drop policy if exists "eigenen Benutzernamen ändern"  on public.malzatlas_profile;
drop policy if exists "eigenen Benutzernamen löschen" on public.malzatlas_profile;
create policy "Benutzernamen lesen"           on public.malzatlas_profile for select to authenticated using (true);
create policy "eigenen Benutzernamen anlegen" on public.malzatlas_profile for insert to authenticated with check (user_id = auth.uid());
create policy "eigenen Benutzernamen ändern"  on public.malzatlas_profile for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "eigenen Benutzernamen löschen" on public.malzatlas_profile for delete to authenticated using (user_id = auth.uid());

-- 2) Freundschaften: „von“ fragt an, „an“ nimmt an. Erst dann sehen sich beide.
create table if not exists public.malzatlas_freunde (
  von         uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  an          uuid        not null references auth.users (id) on delete cascade,
  angenommen  boolean     not null default false,
  erstellt    timestamptz not null default now(),
  primary key (von, an),
  check (von <> an)
);
grant select, insert, delete on public.malzatlas_freunde to authenticated;
-- Ändern darf man nur die Spalte „angenommen“ (verhindert, dass jemand eine Anfrage auf andere Personen umschreibt)
revoke update on public.malzatlas_freunde from authenticated;
grant update (angenommen) on public.malzatlas_freunde to authenticated;
alter table public.malzatlas_freunde enable row level security;
drop policy if exists "eigene Freundschaften lesen"  on public.malzatlas_freunde;
drop policy if exists "Anfrage stellen"              on public.malzatlas_freunde;
drop policy if exists "Anfrage annehmen"             on public.malzatlas_freunde;
drop policy if exists "Freundschaft beenden"         on public.malzatlas_freunde;
create policy "eigene Freundschaften lesen" on public.malzatlas_freunde for select to authenticated using (von = auth.uid() or an = auth.uid());
create policy "Anfrage stellen"             on public.malzatlas_freunde for insert to authenticated with check (von = auth.uid() and angenommen = false);
create policy "Anfrage annehmen"            on public.malzatlas_freunde for update to authenticated using (an = auth.uid()) with check (an = auth.uid());
create policy "Freundschaft beenden"        on public.malzatlas_freunde for delete to authenticated using (von = auth.uid() or an = auth.uid());

-- 3) Verkostungen der Freunde – nur ausgewählte Felder, nur bei angenommener Freundschaft
create or replace function public.malzatlas_freunde_biere()
returns table (
  freund uuid, benutzername text, verkostung text, datum text, ort jsonb,
  gebinde text, menge_ml numeric, bewertung numeric,
  bier text, brauerei text, stil text, land text, geaendert timestamptz
)
language sql stable security definer set search_path = public as $$
  with f as (
    select case when von = auth.uid() then an else von end as fid
    from malzatlas_freunde
    where angenommen and (von = auth.uid() or an = auth.uid())
  )
  select t.user_id, p.benutzername, t.id,
         t.data->>'date',
         case when jsonb_typeof(t.data->'place') = 'object'
              then jsonb_strip_nulls(jsonb_build_object('name', t.data->'place'->'name', 'country', t.data->'place'->'country',
                                                         'lat', t.data->'place'->'lat', 'lon', t.data->'place'->'lon'))
         end,
         t.data->>'container',
         case when jsonb_typeof(t.data->'volumeMl') = 'number' then (t.data->>'volumeMl')::numeric end,
         case when jsonb_typeof(t.data->'rating') = 'number' then (t.data->>'rating')::numeric end,
         b.data->>'name', b.data->>'brewery', b.data->>'style', b.data->>'originCountry',
         t.updated_at
  from malzatlas_items t
  join f on t.user_id = f.fid
  left join malzatlas_items b on b.user_id = t.user_id and b.id = t.data->>'beerId' and b.kind = 'beer' and not b.deleted
  left join malzatlas_profile p on p.user_id = t.user_id
  where t.kind = 'tasting' and not t.deleted
  order by t.data->>'date' desc nulls last
  limit 5000
$$;
revoke all on function public.malzatlas_freunde_biere() from public, anon;
grant execute on function public.malzatlas_freunde_biere() to authenticated;
