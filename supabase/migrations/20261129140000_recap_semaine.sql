-- =====================================================================
-- VERSION 4.5 : récap de la semaine, le dimanche soir
--   • ce qui n'a pas été fait la semaine passée (tâches, courses, santé, messages, listes)
--   • ce qui sort de l'ordinaire la semaine qui vient (agenda, planning, enfants, santé, dates)
-- =====================================================================
alter table public.profiles add column if not exists weekly_recap boolean not null default true;
alter table public.profiles add column if not exists weekly_time time not null default '19:00';
alter table public.profiles add column if not exists weekly_sent_on date;

-- La notification ouvre la page « Récap » (et Enfants / Santé pour leurs notifications)
create or replace function public.nd_page(p_tags text[])
returns text language sql immutable as $$
  select case when 'bar_chart' = any(p_tags) then 'recap' else
    case nd_kind(p_tags)
    when 'courses' then 'courses' when 'mots' then 'mots' when 'agenda' then 'agenda' when 'rappels' then 'agenda'
    when 'envies' then 'moments' when 'dates' then 'moments' when 'coffre' then 'coffre' when 'planning' then 'planning'
    when 'taches_confiees' then 'taches' when 'taches_faites' then 'taches' when 'relances' then 'taches'
    when 'enfants' then 'enfants' when 'sante' then 'sante'
    else 'accueil' end end
$$;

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
    union all
    select title, start_at from external_events
     where profile_id = p.id and (start_at at time zone 'Europe/Paris')::date between n and n + 6) e;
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

-- Bouton « M'envoyer le récap maintenant » (Réglages)
create or replace function public.recap_now()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  perform nd_weekly_recap(auth.uid());
end $$;

-- Le planificateur (toutes les 5 min) envoie aussi le récap le dimanche, à l'heure choisie
create or replace function public.nd_digests()
returns void language plpgsql security definer set search_path = public as $$
declare p record; l timestamp := now() at time zone 'Europe/Paris'; today date := l::date; t time := l::time;
begin
  for p in select id from profiles
            where morning_digest and household_id is not null and digest_sent_on is distinct from today
              and t >= digest_time and t < digest_time + interval '2 hours' loop
    update profiles set digest_sent_on = today where id = p.id;
    perform nd_morning_digest(p.id);
  end loop;
  for p in select id from profiles
            where evening_time is not null and household_id is not null and evening_sent_on is distinct from today
              and t >= evening_time and t < evening_time + interval '2 hours' loop
    update profiles set evening_sent_on = today where id = p.id;
    perform nd_evening_digest(p.id);
  end loop;
  if extract(dow from today) = 0 then
    for p in select id from profiles
              where weekly_recap and household_id is not null and weekly_sent_on is distinct from today
                and t >= weekly_time and t < weekly_time + interval '2 hours' loop
      update profiles set weekly_sent_on = today where id = p.id;
      perform nd_weekly_recap(p.id);
    end loop;
  end if;
end $$;
