-- =====================================================================
-- VERSION 3.1 : listes d'achats fréquents (modèles de courses partagés)
-- =====================================================================
create table if not exists public.shopping_favorites (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  name          text not null,
  icon          text not null default '⭐',
  items         text[] not null default '{}',
  position      integer not null default 0,
  created_at    timestamptz not null default now()
);
alter table public.shopping_favorites enable row level security;
drop policy if exists "foyer: tout" on public.shopping_favorites;
create policy "foyer: tout" on public.shopping_favorites for all
  using (household_id = public.my_household())
  with check (household_id = public.my_household());
do $$ begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shopping_favorites') then
    alter publication supabase_realtime add table public.shopping_favorites;
  end if;
end $$;
grant select, insert, update, delete on public.shopping_favorites to authenticated;

-- Restauration d'une sauvegarde (sans envoyer de notifications)
create or replace function public.nd_restore(p_table text, p_rows jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare hid uuid := my_household(); cols text; n integer := 0; r jsonb; k integer;
begin
  if hid is null then raise exception 'Aucun foyer'; end if;
  if p_table not in ('shopping_lists','shopping_items','events','tasks','vault_items','wishes',
                     'special_dates','love_notes','checklists','checklist_items','schedule_blocks',
                     'shopping_favorites') then
    raise exception 'Table non autorisée : %', p_table;
  end if;
  if jsonb_array_length(p_rows) = 0 then return 0; end if;
  perform set_config('nousdeux.silent', 'on', true);
  for r in select * from jsonb_array_elements(p_rows) loop
    if (r->>'household_id')::uuid is distinct from hid or r->>'id' is null then continue; end if;
    -- seules les colonnes présentes dans la sauvegarde sont reprises (les autres gardent leur valeur par défaut)
    select string_agg(quote_ident(c), ', ') into cols
      from (select jsonb_object_keys(r) c) x
     where c in (select column_name from information_schema.columns where table_schema = 'public' and table_name = p_table);
    execute format('delete from public.%I where id = ($1->>''id'')::uuid and household_id = $2', p_table) using r, hid;
    execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)', p_table, cols, cols, p_table) using r;
    get diagnostics k = row_count;
    n := n + k;
  end loop;
  perform set_config('nousdeux.silent', 'off', true);
  return n;
end $$;
grant execute on function public.nd_restore(text, jsonb) to authenticated;
