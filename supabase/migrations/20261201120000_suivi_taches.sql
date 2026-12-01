-- =====================================================================
-- VERSION 4.10 : suivi des tâches (notes datées, par l'un ou l'autre)
-- =====================================================================
create table if not exists public.task_notes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  text text not null,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists task_notes_task on public.task_notes(task_id, created_at);
alter table public.task_notes enable row level security;
drop policy if exists "foyer" on public.task_notes;
create policy "foyer" on public.task_notes for all
  using (household_id = public.my_household()) with check (household_id = public.my_household());
do $$ begin
  alter publication supabase_realtime add table public.task_notes;
exception when duplicate_object then null; end $$;

-- L'autre est prévenu de chaque note de suivi (« 💬 Suivi · Appeler le plombier »)
create or replace function public.trg_added_generic() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new); who uuid; quoi text; what text; pg text; ic text; n int; first text; titles text; lst record;
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  who := coalesce((j ->> 'created_by')::uuid, auth.uid());
  if who is null then return new; end if;   -- ajout fait à la main dans Supabase : personne à prévenir
  quoi := coalesce(j ->> 'title', j ->> 'name', j ->> 'text', '');
  case tg_table_name
    when 'recipes'            then ic := '📖'; what := 'Nouvelle recette'; pg := 'recettes';
    when 'health_items'       then ic := '🩺'; what := 'Santé'; pg := 'sante';
    when 'health_docs'        then ic := '📎'; what := 'Document santé'; pg := 'sante';
    when 'checklists'         then ic := coalesce(j ->> 'icon', '📋'); what := 'Nouvelle liste'; pg := 'listes';
    when 'checklist_items'    then
      select name, icon, created_at into lst from checklists where id = (j ->> 'checklist_id')::uuid;
      if lst.created_at > now() - interval '2 minutes' then return new; end if; -- liste toute neuve : déjà annoncée
      ic := coalesce(lst.icon, '📋'); what := coalesce(lst.name, 'Liste'); pg := 'listes';
    when 'special_dates'      then
      if coalesce((j ->> 'only_me')::boolean, false) then return new; end if; -- surprise : on ne dit rien
      ic := '🎂'; what := 'Date importante'; pg := 'moments';
    when 'vault_items'        then ic := '🗂️'; what := 'Coffre'; pg := 'coffre';
    when 'child_contacts'     then ic := '📇'; what := 'Nouveau contact'; pg := 'enfants';
    when 'children'           then ic := coalesce(j ->> 'emoji', '👶'); what := 'Enfant ajouté'; pg := 'enfants';
    when 'shopping_favorites' then ic := '⭐'; what := 'Achats fréquents'; pg := 'courses';
    when 'shopping_lists'     then ic := coalesce(j ->> 'icon', '🛒'); what := 'Nouvelle liste de courses'; pg := 'courses';
    when 'task_notes'         then
      select title into quoi from tasks where id = (j ->> 'task_id')::uuid;
      ic := '💬'; what := 'Suivi · ' || coalesce(quoi, 'tâche'); pg := 'taches';
      quoi := coalesce(j ->> 'text', '');
    when 'tasks'              then
      -- les tâches à deux ou confiées sont déjà notifiées : ici, seulement les tâches perso de l'autre
      if (j ->> 'assignee_id') is distinct from who::text then return new; end if;
      ic := '📝'; what := 'Tâche perso'; pg := 'taches';
    else return new;
  end case;
  -- plusieurs ajouts d'un coup (même instant) : une seule notification
  if tg_table_name not in ('tasks', 'task_notes') then
    execute format('select count(*), min(id::text), string_agg(coalesce(to_jsonb(x) ->> ''title'', to_jsonb(x) ->> ''name'', to_jsonb(x) ->> ''text''), '', '')
                      from %I x where household_id = $1 and created_at = $2', tg_table_name)
      into n, first, titles using new.household_id, (j ->> 'created_at')::timestamptz;
    if n > 1 then
      if new.id::text <> first then return new; end if;
      quoi := n || ' ajouts : ' || titles;
    end if;
  end if;
  perform nd_notify_others(new.household_id, who, ic || ' ' || what,
    quoi || ' · par ' || nd_name(who), array['pg_' || pg, 'sparkles'], 2);
  return new;
end $$;


drop trigger if exists added_generic on public.task_notes;
create trigger added_generic after insert on public.task_notes for each row execute function public.trg_added_generic();
