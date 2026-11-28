-- =====================================================================
-- VERSION 3.6 : carnet de santé (vaccins, rappels, documents) et
--               rappels de l'agenda à la carte (heure du récap, 2 rappels)
-- =====================================================================
alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists digest_time time not null default '07:30';
alter table public.profiles add column if not exists digest_sent_on date;
alter table public.profiles add column if not exists evening_time time;
alter table public.profiles add column if not exists evening_sent_on date;
alter table public.profiles add column if not exists remind_default integer default 30;
alter table public.profiles add column if not exists remind2_default integer;
alter table public.events add column if not exists remind2_minutes integer;
alter table public.events add column if not exists reminded2 boolean not null default false;

-- Un rappel de santé (vaccin, rendez-vous, traitement…) pour un adulte OU un enfant
create table if not exists public.health_items (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  profile_id    uuid references public.profiles(id) on delete cascade,
  child_id      uuid references public.children(id) on delete cascade,
  kind          text not null default 'rappel',
  code          text,
  title         text not null,
  due_date      date,
  done_date     date,
  every_months  integer,
  remind_days   integer not null default 7,
  notes         text,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);
create index if not exists health_items_due on public.health_items(household_id, due_date);
-- Documents : ordonnances, analyses, carnet de vaccination… (fichier dans le classeur privé)
create table if not exists public.health_docs (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  profile_id    uuid references public.profiles(id) on delete cascade,
  child_id      uuid references public.children(id) on delete cascade,
  title         text not null,
  category      text not null default 'autre',
  path          text not null,
  mime          text,
  size_bytes    integer,
  doc_date      date,
  notes         text,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);
do $$
declare t text;
begin
  foreach t in array array['health_items','health_docs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "foyer: tout" on public.%I', t);
    execute format(
      'create policy "foyer: tout" on public.%I for all
         using (household_id = public.my_household())
         with check (household_id = public.my_household())', t);
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Le classeur accepte aussi les PDF (10 Mo max)
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']
where id = 'nousdeux';

create or replace function public.nd_kind(p_tags text[])
returns text language sql immutable as $$
  select case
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

-- Rappels santé : chaque matin, X jours avant puis le jour J
create or replace function public.nd_health_alerts()
returns void language plpgsql security definer set search_path = public as $$
declare h record; p record; today date := (now() at time zone 'Europe/Paris')::date; titre text; corps text;
begin
  for h in
    select hi.*, coalesce(c.name, (select display_name from profiles where id = hi.profile_id), '') as qui
      from health_items hi left join children c on c.id = hi.child_id
     where hi.done_date is null and hi.due_date is not null
       and (hi.due_date = today or (hi.remind_days > 0 and hi.due_date - hi.remind_days = today))
  loop
    titre := case h.kind when 'vaccin' then '💉 ' when 'rdv' then '🩺 ' when 'traitement' then '💊 ' else '🔔 ' end
             || h.title || case when h.qui <> '' then ' · ' || h.qui else '' end;
    corps := case when h.due_date = today then 'C''est aujourd''hui'
                  else 'Dans ' || h.remind_days || case when h.remind_days = 1 then ' jour' else ' jours' end
                       || ' · le ' || to_char(h.due_date, 'DD/MM/YYYY') end || coalesce(' · ' || nullif(h.notes, ''), '');
    for p in select id from profiles where household_id = h.household_id and (h.child_id is not null or h.profile_id is null or id = h.profile_id) loop
      perform nd_notify(p.id, titre, corps, array['syringe'], 4);
    end loop;
  end loop;
end $$;
select cron.schedule('nousdeux-sante', '0 8 * * *', $$select public.nd_health_alerts()$$);

create or replace function public.nd_send_reminders()
returns void language plpgsql security definer set search_path = public as $$
declare e record; t record; p record; corps text;
begin
  for e in
    select * from events
    where remind_minutes is not null and not reminded
      and start_at - make_interval(mins => remind_minutes) <= now()
      and start_at > now() - interval '2 hours'
  loop
    corps := 'À ' || to_char(e.start_at at time zone 'Europe/Paris', 'FMHH24"h"MI') || coalesce(' · ' || nullif(e.location, ''), '');
    for p in select id from profiles where household_id = e.household_id and (e.owner_id is null or id = e.owner_id) loop
      perform nd_notify(p.id, '⏰ ' || e.title, corps, array['alarm_clock'], 4);
    end loop;
    update events set reminded = true where id = e.id;
  end loop;

  -- v3.6 : second rappel (ex. la veille, ou 2 h avant)
  for e in
    select * from events
    where remind2_minutes is not null and not reminded2
      and start_at - make_interval(mins => remind2_minutes) <= now()
      and start_at > now() - interval '2 hours'
  loop
    corps := initcap(left(nd_quand(e.start_at, e.all_day), 1)) || substr(nd_quand(e.start_at, e.all_day), 2) || coalesce(' · ' || nullif(e.location, ''), '');
    for p in select id from profiles where household_id = e.household_id and (e.owner_id is null or id = e.owner_id) loop
      perform nd_notify(p.id, '⏰ ' || e.title, corps, array['alarm_clock'], 4);
    end loop;
    update events set reminded2 = true where id = e.id;
  end loop;

  for t in
    select * from tasks
    where not done and not remind_sent and due_at is not null and due_at <= now()
      and due_at > now() - interval '1 day'
      and to_char(due_at at time zone 'Europe/Paris', 'HH24:MI') <> '23:59'
  loop
    for p in select id from profiles where household_id = t.household_id and (t.assignee_id is null or id = t.assignee_id) loop
      perform nd_notify(p.id, '⏰ ' || t.title, 'C''est le moment', array['hourglass'], 4);
    end loop;
    update tasks set remind_sent = true where id = t.id;
  end loop;
end $$;

-- Récap du matin : à l'heure choisie par chacun
drop function if exists public.nd_morning_digest();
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
            or (cc.on_date is null and extract(dow from today)::smallint = any(cc.weekdays)
                and not exists (select 1 from child_care o where o.child_id = cc.child_id and o.kind = cc.kind and o.on_date = today)));
    perform nd_notify(p.id, '☀️ Bonjour ' || p.display_name,
      coalesce(ev, 'Rien de prévu aujourd''hui') || coalesce(E'\n👶 ' || kids, '') || coalesce(E'\n' || nullif(array_to_string(l2, ' · '), ''), ''),
      array['sunny'], 3);
  end loop;
end $$;

-- Récap du soir (facultatif) : « Demain : … »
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
          or (cc.on_date is null and extract(dow from tom)::smallint = any(cc.weekdays)
              and not exists (select 1 from child_care o where o.child_id = cc.child_id and o.kind = cc.kind and o.on_date = tom)));
  perform nd_notify(p.id, '🌙 Demain', coalesce(ev, 'Rien de prévu dans l''agenda') || coalesce(E'\n👶 ' || kids, ''), array['sunny'], 3);
end $$;

-- Toutes les 5 min : envoie les récaps dont l'heure est arrivée (une fois par jour)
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
end $$;
select cron.schedule('nousdeux-matin', '*/5 * * * *', $$select public.nd_digests()$$);

