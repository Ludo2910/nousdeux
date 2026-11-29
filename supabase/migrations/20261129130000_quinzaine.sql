-- =====================================================================
-- VERSION 4.4 : créneaux une semaine sur deux (ou toutes les 3, 4 semaines)
-- =====================================================================
alter table public.schedule_blocks add column if not exists every_weeks smallint not null default 1;
alter table public.schedule_blocks add column if not exists anchor_date date;
alter table public.child_care add column if not exists every_weeks smallint not null default 1;
alter table public.child_care add column if not exists anchor_date date;

-- Vrai si la semaine de p_day fait partie du rythme (« une semaine sur deux » à partir de la semaine de p_anchor)
create or replace function public.nd_week_ok(p_every smallint, p_anchor date, p_day date)
returns boolean language sql immutable as $$
  select coalesce(p_every, 1) <= 1 or p_anchor is null
      or mod(((date_trunc('week', p_day)::date - date_trunc('week', p_anchor)::date) / 7), p_every) = 0
$$;

create or replace function public.trg_schedule_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare quand text; heures text; o record; jour text; corps text;
  h  constant text := 'FMHH24"h"MI';
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  heures := to_char(make_time(new.start_min / 60, new.start_min % 60, 0), h) || '–' ||
            case when new.end_min = 1440 then '24h' else to_char(make_time(new.end_min / 60, new.end_min % 60, 0), h) end;
  -- Changement exceptionnel : on dit ce qui change par rapport à d'habitude
  if new.exception_of is not null then
    if new.kind = 'trajet' then return new; end if; -- les trajets suivent sans notification
    select * into o from schedule_blocks where id = new.exception_of;
    jour := nd_quand(new.on_date::timestamp at time zone 'Europe/Paris', true);
    if new.cancelled then
      corps := initcap(left(jour, 1)) || substr(jour, 2) || ' : pas de ' || lower(coalesce(o.label, new.label));
    elsif o.start_min = new.start_min and o.end_min <> new.end_min then
      corps := initcap(left(jour, 1)) || substr(jour, 2) || ' : finit à ' || to_char(make_time(new.end_min / 60, new.end_min % 60, 0), h)
               || ' au lieu de ' || to_char(make_time(o.end_min / 60, o.end_min % 60, 0), h);
    elsif o.end_min = new.end_min and o.start_min <> new.start_min then
      corps := initcap(left(jour, 1)) || substr(jour, 2) || ' : commence à ' || to_char(make_time(new.start_min / 60, new.start_min % 60, 0), h)
               || ' au lieu de ' || to_char(make_time(o.start_min / 60, o.start_min % 60, 0), h);
    else
      corps := initcap(left(jour, 1)) || substr(jour, 2) || ' : ' || heures || ' au lieu de '
               || to_char(make_time(o.start_min / 60, o.start_min % 60, 0), h) || '–' || to_char(make_time(o.end_min / 60, o.end_min % 60, 0), h);
    end if;
    corps := corps || coalesce(' · ' || nullif(new.note, ''), '');
    insert into activity(household_id, actor_id, icon, text)
    values (new.household_id, new.profile_id, '⚡', 'changement exceptionnel (' || lower(new.label) || ') : ' || corps);
    perform nd_notify_others(new.household_id, new.profile_id, '⚡ ' || nd_name(new.profile_id) || ' · ' || new.label, corps, array['clock'], 4);
    return new;
  end if;
  quand := case when new.on_date is not null then nd_quand(new.on_date::timestamp at time zone 'Europe/Paris', true)
                when new.weekdays @> array[1,2,3,4,5]::smallint[] and array_length(new.weekdays, 1) = 5 and coalesce(new.every_weeks, 1) = 1 then 'du lundi au vendredi'
                else 'chaque ' || (select string_agg((array['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'])[d + 1], ', ' order by (d + 6) % 7)
                                   from unnest(new.weekdays) d) end
           || case when coalesce(new.every_weeks, 1) = 2 then ', une semaine sur deux' when coalesce(new.every_weeks, 1) > 2 then ', toutes les ' || new.every_weeks || ' semaines' else '' end;
  insert into activity(household_id, actor_id, icon, text)
  values (new.household_id, new.profile_id, '🕒', 'a ajouté à son planning : ' || new.label || ' ' || quand || ', ' || heures);
  perform nd_notify_others(new.household_id, new.profile_id, '🕒 ' || new.label,
    initcap(left(quand, 1)) || substr(quand, 2) || ', ' || heures || ' · planning de ' || nd_name(new.profile_id), array['clock'], 2);
  return new;
end $$;

create or replace function public.nd_morning_digest(p_profile uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare p record; ev text; nt int; nb int; l2 text[]; kids text; today date := (now() at time zone 'Europe/Paris')::date;
begin
  for p in select * from profiles where morning_digest and household_id is not null and (p_profile is null or id = p_profile) loop
    select string_agg(case when all_day then title else to_char(start_at at time zone 'Europe/Paris', 'FMHH24"h"MI') || ' ' || title end,
                      ' · ' order by start_at)
      into ev from events
     where household_id = p.household_id and (owner_id is null or owner_id = p.id)
       and (start_at at time zone 'Europe/Paris')::date = (now() at time zone 'Europe/Paris')::date;
    select count(*) into nt from tasks
     where household_id = p.household_id and not done and (assignee_id is null or assignee_id = p.id)
       and due_at is not null and (due_at at time zone 'Europe/Paris')::date <= (now() at time zone 'Europe/Paris')::date;
    select count(*) into nb from shopping_items where household_id = p.household_id and not checked;
    l2 := array[]::text[];
    if nt > 0 then l2 := l2 || (nt || case when nt = 1 then ' tâche' else ' tâches' end); end if;
    if nb > 0 then l2 := l2 || (nb || case when nb = 1 then ' article' else ' articles' end || ' à acheter'); end if;
    -- v3.2 : qui dépose / récupère les enfants aujourd'hui
    select string_agg(case cc.kind when 'depose' then 'Tu déposes ' else 'Tu récupères ' end || c.name || ' à '
                      || to_char(make_time(cc.time_min / 60, cc.time_min % 60, 0), 'FMHH24"h"MI'), ' · ' order by cc.time_min)
      into kids from child_care cc join children c on c.id = cc.child_id
     where cc.household_id = p.household_id and cc.who = p.id
       and (cc.on_date = today
            or (cc.on_date is null and extract(dow from today)::smallint = any(cc.weekdays) and nd_week_ok(cc.every_weeks, cc.anchor_date, today)
                and (coalesce(cc.every_weeks, 1) > 1 or not exists (select 1 from child_care o2 where o2.child_id = cc.child_id and o2.kind = cc.kind and o2.on_date is null and coalesce(o2.every_weeks, 1) > 1 and extract(dow from today)::smallint = any(o2.weekdays) and nd_week_ok(o2.every_weeks, o2.anchor_date, today)))
                and not exists (select 1 from child_care o where o.child_id = cc.child_id and o.kind = cc.kind and o.on_date = today)));
    perform nd_notify(p.id, '☀️ Bonjour ' || p.display_name,
      coalesce(ev, 'Rien de prévu aujourd''hui') || coalesce(E'\n👶 ' || kids, '') || coalesce(E'\n' || nullif(array_to_string(l2, ' · '), ''), ''),
      array['sunny'], 3);
  end loop;
end $$;

create or replace function public.nd_evening_digest(p_profile uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p record; ev text; kids text; tom date := (now() at time zone 'Europe/Paris')::date + 1;
begin
  select * into p from profiles where id = p_profile; if not found then return; end if;
  select string_agg(case when all_day then title else to_char(start_at at time zone 'Europe/Paris', 'FMHH24"h"MI') || ' ' || title end,
                    ' · ' order by start_at)
    into ev from events
   where household_id = p.household_id and (owner_id is null or owner_id = p.id)
     and (start_at at time zone 'Europe/Paris')::date = tom;
  select string_agg(case cc.kind when 'depose' then 'Tu déposes ' else 'Tu récupères ' end || c.name || ' à '
                    || to_char(make_time(cc.time_min / 60, cc.time_min % 60, 0), 'FMHH24"h"MI'), ' · ' order by cc.time_min)
    into kids from child_care cc join children c on c.id = cc.child_id
   where cc.household_id = p.household_id and cc.who = p.id
     and (cc.on_date = tom
          or (cc.on_date is null and extract(dow from tom)::smallint = any(cc.weekdays) and nd_week_ok(cc.every_weeks, cc.anchor_date, tom)
                and (coalesce(cc.every_weeks, 1) > 1 or not exists (select 1 from child_care o2 where o2.child_id = cc.child_id and o2.kind = cc.kind and o2.on_date is null and coalesce(o2.every_weeks, 1) > 1 and extract(dow from tom)::smallint = any(o2.weekdays) and nd_week_ok(o2.every_weeks, o2.anchor_date, tom)))
              and not exists (select 1 from child_care o where o.child_id = cc.child_id and o.kind = cc.kind and o.on_date = tom)));
  perform nd_notify(p.id, '🌙 Demain', coalesce(ev, 'Rien de prévu dans l''agenda') || coalesce(E'\n👶 ' || kids, ''), array['sunny'], 3);
end $$;
