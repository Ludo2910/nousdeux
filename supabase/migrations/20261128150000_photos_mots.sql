-- =====================================================================
-- VERSION 3.5 : photos dans les petits mots (rangées dans Supabase Storage)
-- =====================================================================
alter table public.love_notes add column if not exists photo text;

-- Un « classeur » privé : chaque foyer n'accède qu'à son propre dossier
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nousdeux', 'nousdeux', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "nousdeux: lire son foyer" on storage.objects;
create policy "nousdeux: lire son foyer" on storage.objects for select to authenticated
  using (bucket_id = 'nousdeux' and (storage.foldername(name))[1] = public.my_household()::text);
drop policy if exists "nousdeux: ajouter dans son foyer" on storage.objects;
create policy "nousdeux: ajouter dans son foyer" on storage.objects for insert to authenticated
  with check (bucket_id = 'nousdeux' and (storage.foldername(name))[1] = public.my_household()::text);
drop policy if exists "nousdeux: effacer dans son foyer" on storage.objects;
create policy "nousdeux: effacer dans son foyer" on storage.objects for delete to authenticated
  using (bucket_id = 'nousdeux' and (storage.foldername(name))[1] = public.my_household()::text);

-- Notification : « 📷 Une photo de Ludovic »
create or replace function public.trg_note_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  perform nd_notify_others(new.household_id, new.from_id,
    case when new.hidden then '🔒 Un mot secret de '
         when new.photo is not null then '📷 Une photo de '
         else '💌 Un mot de ' end || nd_name(new.from_id),
    case when new.hidden then 'Ouvre NousDeux pour le découvrir 🤫'
         else coalesce(nullif(left(new.body, 200), ''), 'Ouvre NousDeux pour la voir') end,
    array['love_letter'], 4);
  return new;
end $$;
