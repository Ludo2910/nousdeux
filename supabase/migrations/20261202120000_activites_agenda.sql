-- =====================================================================
-- VERSION 4.13 : les activités de Google Agenda vont dans le Planning
--   « Orchestre » tous les mercredis dans Google Agenda = une activité, pas un rendez-vous.
--   • automatique : même titre, même jour de la semaine, au moins 3 fois sur ±9 semaines
--   • ou choisi à la main dans l'appli (Rendez-vous / Activité, et pour qui)
-- =====================================================================
alter table public.event_colors alter column color drop not null;
alter table public.event_colors add column if not exists kind text check (kind in ('activite', 'rdv'));
alter table public.event_colors add column if not exists who text;   -- 'both' ou l'id d'une personne

-- même simplification du titre que dans l'appli (minuscules, sans accents)
create or replace function public.nd_evkey(t text)
returns text language sql immutable as $$
  select trim(regexp_replace(translate(lower(coalesce(t, '')), 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy'), '[^a-z0-9œæ]+', ' ', 'g'))
$$;

create or replace function public.nd_is_activity(p_household uuid, p_title text, p_start timestamptz)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare k text := nd_evkey(p_title); r text; d date := (p_start at time zone 'Europe/Paris')::date; n int;
begin
  select kind into r from event_colors where household_id = p_household and key = k;
  if r = 'activite' then return true; elsif r = 'rdv' then return false; end if;
  select count(*) into n from (
    select start_at from events where household_id = p_household and nd_evkey(title) = k
    union all
    select start_at from external_events where household_id = p_household and nd_evkey(title) = k) x
   where extract(dow from x.start_at at time zone 'Europe/Paris') = extract(dow from d)
     and abs((x.start_at at time zone 'Europe/Paris')::date - d) <= 63;
  return n >= 3;
end $$;

-- Récap de la semaine : les activités ne comptent plus comme des rendez-vous
create or replace function public.nd_weekly_recap(p_profile uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p record; today date := (now() at time zone 'Europe/Paris')::date;
  n date; pv date; a text[] := '{}'; b text[] := '{}'; x int; y int; t text; msg text;
  pl  constant text := 's';
begin
  select * into p from profiles where id = p_profile;
  if not found or p.household_id is null then return; end if;
  -- le dimanche (ou vendredi, samedi) : semaine passée = celle qui se termine, semaine qui vient = la suivante
  n := date_trunc('week', today + 3)::date; pv := n - 7;

  -- ---------- La semaine passée : pas fait ----------
  select count(*) into x from tasks
   where household_id = p.household_id and not done and (assignee_id is null or assignee_id = p.id)
     and due_at is not null and (due_at at time zone 'Europe/Paris')::date < n;
  if x > 0 then a := a || (x || ' tâche' || case when x > 1 then pl else '' end || ' pas faite' || case when x > 1 then pl else '' end); end if;
  select count(*) into x from shopping_items where household_id = p.household_id and not checked;
  if x > 0 then a := a || (x || ' course' || case when x > 1 then pl else '' end || ' encore sur la liste'); end if;
  select count(*) into x from health_items
   where household_id = p.household_id and done_date is null and due_date < n and (profile_id is null or profile_id = p.id or child_id is not null);
  if x > 0 then a := a || (x || ' rappel' || case when x > 1 then pl else '' end || ' santé en retard'); end if;
  select count(*) into x from love_notes where household_id = p.household_id and from_id is distinct from p.id and read_at is null;
  if x > 0 then a := a || (x || ' message' || case when x > 1 then pl else '' end || ' pas lu' || case when x > 1 then pl else '' end); end if;
  select count(*) into x from checklists l
   where l.household_id = p.household_id
     and exists (select 1 from checklist_items i where i.checklist_id = l.id and i.checked)
     and exists (select 1 from checklist_items i where i.checklist_id = l.id and not i.checked);
  if x > 0 then a := a || (x || ' liste' || case when x > 1 then pl else '' end || ' pas finie' || case when x > 1 then pl else '' end); end if;

  -- ---------- La semaine qui vient : ce qui change ----------
  select count(*), array_to_string((array_agg(title order by start_at))[1:3], ', ') into x, t from (
    select title, start_at from events
     where household_id = p.household_id and (owner_id is null or owner_id = p.id)
       and (start_at at time zone 'Europe/Paris')::date between n and n + 6
       and not nd_is_activity(household_id, title, start_at)
    union all
    select title, start_at from external_events
     where profile_id = p.id and (start_at at time zone 'Europe/Paris')::date between n and n + 6
       and not nd_is_activity(household_id, title, start_at)) e;
  if x > 0 then b := b || ('📅 ' || x || ' rendez-vous (' || t || case when x > 3 then '…' else '' end || ')'); end if;

  -- planning : changements exceptionnels, créneaux ponctuels, et créneaux « une semaine sur deux » qui changent
  select count(*) into x from schedule_blocks
   where household_id = p.household_id and kind <> 'trajet' and on_date between n and n + 6;
  select count(*) into y from schedule_blocks
   where household_id = p.household_id and kind <> 'trajet' and on_date is null and coalesce(every_weeks, 1) > 1
     and nd_week_ok(every_weeks, anchor_date, n) <> nd_week_ok(every_weeks, anchor_date, pv);
  x := x + y;
  if x > 0 then b := b || ('🕒 ' || x || ' changement' || case when x > 1 then pl else '' end || ' dans le planning'); end if;

  -- enfants : garde ponctuelle et garde alternée
  select count(*) into x from child_care where household_id = p.household_id and on_date between n and n + 6;
  select count(*) into y from child_care
   where household_id = p.household_id and on_date is null and coalesce(every_weeks, 1) > 1
     and nd_week_ok(every_weeks, anchor_date, n) <> nd_week_ok(every_weeks, anchor_date, pv);
  x := x + y;
  if x > 0 then b := b || ('👶 garde des enfants : ' || x || ' changement' || case when x > 1 then pl else '' end); end if;

  select count(*) into x from health_items
   where household_id = p.household_id and done_date is null and due_date between n and n + 6
     and (profile_id is null or profile_id = p.id or child_id is not null);
  if x > 0 then b := b || ('🩺 ' || x || ' rappel' || case when x > 1 then pl else '' end || ' santé'); end if;

  select count(*) into x from tasks
   where household_id = p.household_id and not done and (assignee_id is null or assignee_id = p.id)
     and (due_at at time zone 'Europe/Paris')::date between n and n + 6;
  if x > 0 then b := b || ('✅ ' || x || ' tâche' || case when x > 1 then pl else '' end || ' prévue' || case when x > 1 then pl else '' end); end if;

  select string_agg(title, ', ') into t from special_dates
   where household_id = p.household_id and (not only_me or created_by = p.id)
     and nd_next_occurrence(month, day, n) between n and n + 6;
  if t is not null then b := b || ('🎂 ' || t); end if;

  msg := 'Semaine passée : ' || coalesce(nullif(array_to_string(a, ' · '), ''), 'tout est fait 👏')
      || E'\nSemaine qui vient : ' || coalesce(nullif(array_to_string(b, ' · '), ''), 'rien d''inhabituel');
  perform nd_notify(p.id, '📊 Récap de la semaine', msg, array['bar_chart', 'sunny'], 3);
end $$;

