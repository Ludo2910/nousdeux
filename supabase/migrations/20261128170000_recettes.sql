-- =====================================================================
-- VERSION 3.7 : nos recettes (avec photos dans le classeur privé)
-- =====================================================================
create table if not exists public.recipes (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  title         text not null,
  category      text not null default 'plat',
  photos        text[] not null default '{}',
  servings      integer,
  prep_min      integer,
  cook_min      integer,
  ingredients   text,
  steps         text,
  notes         text,
  source_url    text,
  favorite      boolean not null default false,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.recipes enable row level security;
drop policy if exists "foyer: tout" on public.recipes;
create policy "foyer: tout" on public.recipes for all
  using (household_id = public.my_household())
  with check (household_id = public.my_household());
do $$ begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'recipes') then
    alter publication supabase_realtime add table public.recipes;
  end if;
end $$;
grant select, insert, update, delete on public.recipes to authenticated;
