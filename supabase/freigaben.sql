-- Malzatlas: Freigaben je Freund (was ein Freund von dir sehen darf).
-- Einmal im Supabase-Dashboard unter „SQL Editor“ › „New query“ einfügen und „Run“ klicken.
-- Voraussetzung: setup.sql und freunde.sql wurden bereits ausgeführt.
-- Ohne Eintrag gilt: alles freigegeben (Biere, Orte, Mengen) – wie bisher.

create table if not exists public.malzatlas_freigaben (
  owner      uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  freund     uuid        not null references auth.users (id) on delete cascade,
  biere      boolean     not null default true,
  ort        boolean     not null default true,
  menge      boolean     not null default true,
  updated_at timestamptz not null default now(),
  primary key (owner, freund),
  check (owner <> freund)
);
grant select, insert, update, delete on public.malzatlas_freigaben to authenticated;
alter table public.malzatlas_freigaben enable row level security;
drop policy if exists "eigene Freigaben verwalten" on public.malzatlas_freigaben;
drop policy if exists "Freigaben an mich lesen"   on public.malzatlas_freigaben;
create policy "eigene Freigaben verwalten" on public.malzatlas_freigaben for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "Freigaben an mich lesen"   on public.malzatlas_freigaben for select to authenticated using (freund = auth.uid());

-- Verkostungen der Freunde – jetzt mit Rücksicht auf die Freigaben der jeweiligen Person
drop function if exists public.malzatlas_freunde_biere();
create function public.malzatlas_freunde_biere()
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
         case when coalesce(fg.ort, true) and jsonb_typeof(t.data->'place') = 'object'
              then jsonb_strip_nulls(jsonb_build_object('name', t.data->'place'->'name', 'country', t.data->'place'->'country',
                                                         'lat', t.data->'place'->'lat', 'lon', t.data->'place'->'lon'))
         end,
         t.data->>'container',
         case when coalesce(fg.menge, true) and jsonb_typeof(t.data->'volumeMl') = 'number' then (t.data->>'volumeMl')::numeric end,
         case when jsonb_typeof(t.data->'rating') = 'number' then (t.data->>'rating')::numeric end,
         b.data->>'name', b.data->>'brewery', b.data->>'style', b.data->>'originCountry',
         t.updated_at
  from malzatlas_items t
  join f on t.user_id = f.fid
  left join malzatlas_freigaben fg on fg.owner = t.user_id and fg.freund = auth.uid()
  left join malzatlas_items b on b.user_id = t.user_id and b.id = t.data->>'beerId' and b.kind = 'beer' and not b.deleted
  left join malzatlas_profile p on p.user_id = t.user_id
  where t.kind = 'tasting' and not t.deleted and coalesce(fg.biere, true)
  order by t.data->>'date' desc nulls last
  limit 5000
$$;
revoke all on function public.malzatlas_freunde_biere() from public, anon;
grant execute on function public.malzatlas_freunde_biere() to authenticated;
