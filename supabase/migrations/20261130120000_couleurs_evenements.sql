-- =====================================================================
-- VERSION 4.9 : couleurs des événements par nom
--   « Violon » en orange → tous les « Violon » (NousDeux, Google, iCloud) en orange,
--   pour vous deux
-- =====================================================================
create table if not exists public.event_colors (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  key text not null,              -- le titre simplifié (minuscules, sans accents)
  label text,                     -- le titre tel qu'affiché
  color text not null,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (household_id, key)
);
alter table public.event_colors enable row level security;
drop policy if exists "foyer" on public.event_colors;
create policy "foyer" on public.event_colors for all
  using (household_id = public.my_household()) with check (household_id = public.my_household());

do $$ begin
  alter publication supabase_realtime add table public.event_colors;
exception when duplicate_object then null; end $$;
