-- =====================================================================
-- VERSION 4.6 : être prévenu de TOUT ce que l'autre ajoute
--   recettes, santé, documents, listes, dates importantes, coffre, contacts,
--   enfants, achats fréquents, listes de courses, tâches perso
--   (courses, agenda, tâches confiées, mots, envies, planning, garde : déjà notifiés)
-- =====================================================================

-- Nouveau type de notification « ajouts » (réglable dans Notifications)
create or replace function public.nd_kind(p_tags text[])
returns text language sql immutable as $$
  select case
    when 'sparkles' = any(p_tags) then 'ajouts'
    when 'shopping_cart' = any(p_tags) then 'courses'
    when 'memo' = any(p_tags) then 'taches_confiees'
    when 'white_check_mark' = any(p_tags) or 'repeat' = any(p_tags) then 'taches_faites'
    when 'wave' = any(p_tags) then 'relances'
    when 'calendar' = any(p_tags) then 'agenda'
    when 'alarm_clock' = any(p_tags) or 'hourglass' = any(p_tags) then 'rappels'
    when 'love_letter' = any(p_tags) then 'mots'
    when 'bulb' = any(p_tags) then 'envies'
    when 'gift' = any(p_tags) then 'dates'
    when 'file_folder' = any(p_tags) then 'coffre'
    when 'sunny' = any(p_tags) then 'matin'
    when 'car' = any(p_tags) or 'zap' = any(p_tags) then 'rapides'
    when 'clock' = any(p_tags) then 'planning'
    when 'baby' = any(p_tags) then 'enfants'
    when 'syringe' = any(p_tags) then 'sante'
    else 'autre' end
$$;

-- La notification ouvre la bonne page (étiquette « pg_<page> »)
create or replace function public.nd_page(p_tags text[])
returns text language sql immutable as $$
  select coalesce(
    (select substr(t, 4) from unnest(p_tags) t where t like 'pg\_%' limit 1),
    case when 'bar_chart' = any(p_tags) then 'recap' else
      case nd_kind(p_tags)
      when 'courses' then 'courses' when 'mots' then 'mots' when 'agenda' then 'agenda' when 'rappels' then 'agenda'
      when 'envies' then 'moments' when 'dates' then 'moments' when 'coffre' then 'coffre' when 'planning' then 'planning'
      when 'taches_confiees' then 'taches' when 'taches_faites' then 'taches' when 'relances' then 'taches'
      when 'enfants' then 'enfants' when 'sante' then 'sante'
      else 'accueil' end end)
$$;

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
    when 'tasks'              then
      -- les tâches à deux ou confiées sont déjà notifiées : ici, seulement les tâches perso de l'autre
      if (j ->> 'assignee_id') is distinct from who::text then return new; end if;
      ic := '📝'; what := 'Tâche perso'; pg := 'taches';
    else return new;
  end case;
  -- plusieurs ajouts d'un coup (même instant) : une seule notification
  if tg_table_name <> 'tasks' then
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

do $$
declare t text;
begin
  foreach t in array array['recipes','health_items','health_docs','checklists','checklist_items','special_dates',
                           'vault_items','child_contacts','children','shopping_favorites','shopping_lists','tasks'] loop
    execute format('drop trigger if exists added_generic on public.%I', t);
    execute format('create trigger added_generic after insert on public.%I for each row execute function public.trg_added_generic()', t);
  end loop;
end $$;
