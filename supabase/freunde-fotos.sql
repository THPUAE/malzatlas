-- Malzatlas: Biere-Fotos für Freunde (nur Vorschaubilder, nur mit Freigabe je Freund).
-- Einmal im Supabase-Dashboard unter „SQL Editor“ › „New query“ einfügen und „Run“ klicken.
-- Voraussetzung: setup.sql, freunde.sql und freigaben.sql wurden bereits ausgeführt.

alter table public.malzatlas_freigaben add column if not exists fotos boolean not null default false;

-- Hilfsfunktion: darf die angemeldete Person die Vorschaubilder von „owner“ sehen?
create or replace function public.malzatlas_darf_fotos_sehen(owner uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from malzatlas_freunde f
    where f.angenommen and ((f.von = auth.uid() and f.an = owner) or (f.an = auth.uid() and f.von = owner))
  ) and exists (
    select 1 from malzatlas_freigaben g where g.owner = owner and g.freund = auth.uid() and g.biere and g.fotos
  )
$$;
revoke all on function public.malzatlas_darf_fotos_sehen(uuid) from public, anon;
grant execute on function public.malzatlas_darf_fotos_sehen(uuid) to authenticated;

-- Freunde dürfen nur Vorschaubilder (Dateiname endet auf _t) lesen, und nur mit Freigabe
drop policy if exists "Vorschaubilder für Freunde" on storage.objects;
create policy "Vorschaubilder für Freunde" on storage.objects for select to authenticated using (
  bucket_id = 'fotos' and name like '%\_t' escape '\'
  and public.malzatlas_darf_fotos_sehen(((storage.foldername(name))[1])::uuid)
);

-- Verkostungen der Freunde – zusätzlich mit Pfad zum Vorschaubild (nur bei Foto-Freigabe)
drop function if exists public.malzatlas_freunde_biere();
create function public.malzatlas_freunde_biere()
returns table (
  freund uuid, benutzername text, verkostung text, datum text, ort jsonb,
  gebinde text, menge_ml numeric, bewertung numeric,
  bier text, brauerei text, stil text, land text, geaendert timestamptz, foto text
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
         t.updated_at,
         case when coalesce(fg.fotos, false) and coalesce(t.data->'photos'->'front'->>'id', t.data->'photos'->'back'->>'id') is not null
              then t.user_id::text || '/' || regexp_replace(coalesce(t.data->'photos'->'front'->>'id', t.data->'photos'->'back'->>'id') || ':t', '[^A-Za-z0-9_.-]', '_', 'g')
         end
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
