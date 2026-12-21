-- Malzatlas: Profilbilder für Freunde + Korrektur der Foto-Freigabe.
-- Einmal im Supabase-Dashboard unter „SQL Editor“ › „New query“ einfügen und „Run“ klicken.
-- Voraussetzung: freunde.sql, freigaben.sql und freunde-fotos.sql wurden bereits ausgeführt.

-- Korrektur: Der Parameter hieß wie die Spalte „owner“ und wurde dadurch als Spalte gelesen.
-- Jetzt wird er eindeutig als $1 angesprochen: Fotos sieht nur, wem genau diese Person sie freigegeben hat.
create or replace function public.malzatlas_darf_fotos_sehen(owner uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from malzatlas_freunde f
    where f.angenommen and ((f.von = auth.uid() and f.an = $1) or (f.an = auth.uid() and f.von = $1))
  ) and exists (
    select 1 from malzatlas_freigaben g where g.owner = $1 and g.freund = auth.uid() and g.biere and g.fotos
  )
$$;
revoke all on function public.malzatlas_darf_fotos_sehen(uuid) from public, anon;
grant execute on function public.malzatlas_darf_fotos_sehen(uuid) to authenticated;

-- Ist „andere“ ein bestätigter Freund der angemeldeten Person?
create or replace function public.malzatlas_ist_freund(andere uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from malzatlas_freunde f
    where f.angenommen and ((f.von = auth.uid() and f.an = $1) or (f.an = auth.uid() and f.von = $1))
  )
$$;
revoke all on function public.malzatlas_ist_freund(uuid) from public, anon;
grant execute on function public.malzatlas_ist_freund(uuid) to authenticated;

-- Bestätigte Freunde dürfen genau die Datei <uid>/profilbild lesen – sonst nichts.
drop policy if exists "Profilbild für Freunde" on storage.objects;
create policy "Profilbild für Freunde" on storage.objects for select to authenticated using (
  bucket_id = 'fotos'
  and name = (storage.foldername(name))[1] || '/profilbild'
  and public.malzatlas_ist_freund(((storage.foldername(name))[1])::uuid)
);
