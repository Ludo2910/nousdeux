-- =====================================================================
-- VERSION 3.4 : photos (moi, l'autre, les enfants) à la place des initiales
-- Petite image carrée (≈ 10 Ko) rangée directement dans la fiche
-- =====================================================================
alter table public.profiles add column if not exists photo text;
alter table public.children add column if not exists photo text;
do $$ begin
  alter table public.profiles add constraint profiles_photo_taille check (photo is null or length(photo) < 120000);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.children add constraint children_photo_taille check (photo is null or length(photo) < 120000);
exception when duplicate_object then null; end $$;
