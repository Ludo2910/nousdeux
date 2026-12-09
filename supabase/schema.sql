-- =====================================================================
--  NousDeux — schéma de la base de données (Supabase)
--  À coller en entier dans : Supabase > SQL Editor > New query > Run
--  Le script peut être relancé sans risque (il ne supprime aucune donnée).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Extensions : planificateur (pg_cron) + requêtes HTTP (pg_net)
-- ---------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net  with schema extensions;
grant usage on schema cron to postgres;

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------

-- Le "foyer" : vous deux
create table if not exists public.households (
  id           uuid primary key default gen_random_uuid(),
  name         text not null default 'Notre foyer',
  invite_code  text not null unique default upper(substr(md5(random()::text), 1, 6)),
  created_at   timestamptz not null default now()
);

-- Un profil par personne (lié au compte de connexion)
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete set null,
  display_name  text not null default 'Moi',
  color         text not null default '#4f7cff',
  ntfy_topic    text,
  morning_digest boolean not null default true,
  created_at    timestamptz not null default now()
);

-- Agenda
create table if not exists public.events (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households(id) on delete cascade,
  title          text not null,
  start_at       timestamptz not null,
  end_at         timestamptz,
  all_day        boolean not null default false,
  owner_id       uuid references public.profiles(id) on delete set null, -- null = nous deux
  location       text,
  notes          text,
  remind_minutes integer,             -- null = pas de rappel
  reminded       boolean not null default false,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now()
);

-- Tâches
create table if not exists public.tasks (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  title         text not null,
  notes         text,
  assignee_id   uuid references public.profiles(id) on delete set null, -- null = nous deux
  due_at        timestamptz,
  priority      smallint not null default 1,          -- 0 basse, 1 normale, 2 haute
  recurrence    text not null default 'none',         -- none | daily | weekly | monthly
  done          boolean not null default false,
  done_at       timestamptz,
  done_by       uuid,
  remind_sent   boolean not null default false,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);

-- Listes de courses
create table if not exists public.shopping_lists (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  name          text not null,
  icon          text not null default '🛒',
  position      integer not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.shopping_items (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  list_id       uuid not null references public.shopping_lists(id) on delete cascade,
  name          text not null,
  qty           text,
  category      text not null default 'Autre',
  checked       boolean not null default false,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);

create index if not exists events_household_start on public.events(household_id, start_at);
create index if not exists tasks_household_due    on public.tasks(household_id, due_at);
create index if not exists items_list             on public.shopping_items(list_id);

-- ---------------------------------------------------------------------
-- 2. Fonction utilitaire : "quel est mon foyer ?"
-- ---------------------------------------------------------------------
create or replace function public.my_household()
returns uuid language sql stable security definer set search_path = public as $$
  select household_id from public.profiles where id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- 3. Sécurité : chacun ne voit QUE les données de son foyer (RLS)
-- ---------------------------------------------------------------------
alter table public.households     enable row level security;
alter table public.profiles       enable row level security;
alter table public.events         enable row level security;
alter table public.tasks          enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.shopping_items enable row level security;

drop policy if exists "foyer: lecture" on public.households;
create policy "foyer: lecture" on public.households
  for select using (id = public.my_household());
drop policy if exists "foyer: modif" on public.households;
create policy "foyer: modif" on public.households
  for update using (id = public.my_household());

drop policy if exists "profils: lecture" on public.profiles;
create policy "profils: lecture" on public.profiles
  for select using (id = auth.uid() or household_id = public.my_household());
drop policy if exists "profils: creation" on public.profiles;
create policy "profils: creation" on public.profiles
  for insert with check (id = auth.uid());
drop policy if exists "profils: modif" on public.profiles;
create policy "profils: modif" on public.profiles
  for update using (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['events','tasks','shopping_lists','shopping_items'] loop
    execute format('drop policy if exists "foyer: tout" on public.%I', t);
    execute format(
      'create policy "foyer: tout" on public.%I for all
         using (household_id = public.my_household())
         with check (household_id = public.my_household())', t);
  end loop;
end $$;

-- Depuis 2026, Supabase n'expose plus automatiquement les nouvelles tables :
-- on donne explicitement l'accès aux utilisateurs connectés.
grant usage on schema public to authenticated;
grant select, update on public.households to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.events, public.tasks,
  public.shopping_lists, public.shopping_items to authenticated;

-- ---------------------------------------------------------------------
-- 4. Créer / rejoindre un foyer
-- ---------------------------------------------------------------------
create or replace function public.create_household(p_name text, p_display_name text, p_color text)
returns uuid language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  insert into households(name) values (coalesce(nullif(p_name,''), 'Notre foyer')) returning id into hid;
  insert into profiles(id, household_id, display_name, color, ntfy_topic)
  values (auth.uid(), hid, p_display_name, p_color, 'nousdeux-' || replace(gen_random_uuid()::text, '-', ''))
  on conflict (id) do update set household_id = hid, display_name = excluded.display_name, color = excluded.color;
  insert into shopping_lists(household_id, name, icon, position) values
    (hid, 'Supermarché', '🛒', 0), (hid, 'Bricolage', '🔧', 1), (hid, 'Pharmacie', '💊', 2);
  return hid;
end $$;

create or replace function public.join_household(p_code text, p_display_name text, p_color text)
returns uuid language plpgsql security definer set search_path = public as $$
declare hid uuid; nb int;
begin
  select id into hid from households where invite_code = upper(trim(p_code));
  if hid is null then raise exception 'Code d''invitation inconnu'; end if;
  select count(*) into nb from profiles where household_id = hid and id <> auth.uid();
  if nb >= 2 then raise exception 'Ce foyer est déjà complet'; end if;
  insert into profiles(id, household_id, display_name, color, ntfy_topic)
  values (auth.uid(), hid, p_display_name, p_color, 'nousdeux-' || replace(gen_random_uuid()::text, '-', ''))
  on conflict (id) do update set household_id = hid, display_name = excluded.display_name, color = excluded.color;
  return hid;
end $$;

grant execute on function public.create_household(text,text,text) to authenticated;
grant execute on function public.join_household(text,text,text)   to authenticated;

-- ---------------------------------------------------------------------
-- 5. Notifications ntfy (envoyées par la base elle-même)
-- ---------------------------------------------------------------------
create or replace function public.nd_notify(p_profile uuid, p_title text, p_message text,
                                            p_tags text[] default '{}', p_priority int default 3)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare topic text;
begin
  select ntfy_topic into topic from profiles where id = p_profile;
  if topic is null or topic = '' then return; end if;
  perform net.http_post(
    url     := 'https://ntfy.sh',
    body    := jsonb_build_object('topic', topic, 'title', p_title, 'message', p_message,
                                  'tags', to_jsonb(p_tags), 'priority', p_priority),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
end $$;

-- Prévenir "l'autre" (tous les membres du foyer sauf l'auteur)
create or replace function public.nd_notify_others(p_household uuid, p_author uuid, p_title text,
                                                   p_message text, p_tags text[] default '{}', p_priority int default 3)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from profiles where household_id = p_household and id is distinct from p_author loop
    perform nd_notify(r.id, p_title, p_message, p_tags, p_priority);
  end loop;
end $$;

create or replace function public.nd_name(p uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select display_name from profiles where id = p), 'Quelqu''un')
$$;

-- Déclencheur : nouvel article de courses
create or replace function public.trg_item_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare lname text;
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  select name into lname from shopping_lists where id = new.list_id;
  perform nd_notify_others(new.household_id, new.created_by,
    '🛒 ' || lname,
    nd_name(new.created_by) || ' a ajouté : ' || new.name || coalesce(' (' || new.qty || ')', ''),
    array['shopping_cart'], 2);
  return new;
end $$;
drop trigger if exists item_added on public.shopping_items;
create trigger item_added after insert on public.shopping_items
  for each row execute function public.trg_item_added();

-- Déclencheur : nouvelle tâche / tâche terminée
create or replace function public.trg_task_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    if new.assignee_id is null then
      perform nd_notify_others(new.household_id, new.created_by, '📝 Nouvelle tâche pour nous deux',
        nd_name(new.created_by) || ' : ' || new.title, array['memo'], 3);
    elsif new.assignee_id is distinct from new.created_by then
      perform nd_notify(new.assignee_id, '📝 Nouvelle tâche pour toi',
        nd_name(new.created_by) || ' : ' || new.title, array['memo'], 3);
    end if;
  elsif tg_op = 'UPDATE' and new.done and not old.done then
    who := coalesce(new.done_by, auth.uid());
    perform nd_notify_others(new.household_id, who, '✅ Tâche terminée',
      nd_name(who) || ' a terminé : ' || new.title, array['white_check_mark'], 2);
  elsif tg_op = 'UPDATE' and not new.done and new.recurrence <> 'none'
        and new.done_at is distinct from old.done_at and new.done_at is not null then
    -- tâche récurrente faite : elle repart automatiquement à la prochaine date
    who := coalesce(new.done_by, auth.uid());
    perform nd_notify_others(new.household_id, who, '✅ Tâche faite',
      nd_name(who) || ' a fait : ' || new.title || ' (prochaine fois le ' ||
      to_char(new.due_at at time zone 'Europe/Paris', 'DD/MM') || ')', array['repeat'], 2);
  end if;
  return new;
end $$;
drop trigger if exists task_changed on public.tasks;
create trigger task_changed after insert or update on public.tasks
  for each row execute function public.trg_task_changed();

-- Déclencheur : nouvel événement dans l'agenda
create or replace function public.trg_event_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  perform nd_notify_others(new.household_id, new.created_by, '📅 Nouvel événement',
    nd_name(new.created_by) || ' a ajouté : ' || new.title || ' — ' ||
    to_char(new.start_at at time zone 'Europe/Paris',
            case when new.all_day then 'DD/MM' else 'DD/MM à HH24:MI' end),
    array['calendar'], 3);
  return new;
end $$;
drop trigger if exists event_added on public.events;
create trigger event_added after insert on public.events
  for each row execute function public.trg_event_added();

-- "Petit rappel" : relancer gentiment l'autre sur une tâche
create or replace function public.nudge_task(p_task uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from tasks where id = p_task and household_id = my_household();
  if t is null then raise exception 'Tâche introuvable'; end if;
  if t.assignee_id is null then
    perform nd_notify_others(t.household_id, auth.uid(), '👋 Petit rappel',
      nd_name(auth.uid()) || ' te rappelle : ' || t.title, array['wave'], 4);
  else
    perform nd_notify(t.assignee_id, '👋 Petit rappel',
      nd_name(auth.uid()) || ' te rappelle : ' || t.title, array['wave'], 4);
  end if;
end $$;
grant execute on function public.nudge_task(uuid) to authenticated;

-- Notification de test depuis les réglages
create or replace function public.test_notification()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform nd_notify(auth.uid(), '🎉 NousDeux', 'Les notifications fonctionnent !', array['tada'], 3);
end $$;
grant execute on function public.test_notification() to authenticated;

-- ---------------------------------------------------------------------
-- 6. Rappels automatiques (toutes les minutes) + résumé du matin
-- ---------------------------------------------------------------------
create or replace function public.nd_send_reminders()
returns void language plpgsql security definer set search_path = public as $$
declare e record; t record; p record;
begin
  -- Rappels d'événements
  for e in
    select * from events
    where remind_minutes is not null and not reminded
      and start_at - make_interval(mins => remind_minutes) <= now()
      and start_at > now() - interval '2 hours'
  loop
    if e.owner_id is null then
      for p in select id from profiles where household_id = e.household_id loop
        perform nd_notify(p.id, '⏰ ' || e.title,
          'À ' || to_char(e.start_at at time zone 'Europe/Paris', 'HH24:MI') || coalesce(' — ' || e.location, ''),
          array['alarm_clock'], 4);
      end loop;
    else
      perform nd_notify(e.owner_id, '⏰ ' || e.title,
        'À ' || to_char(e.start_at at time zone 'Europe/Paris', 'HH24:MI') || coalesce(' — ' || e.location, ''),
        array['alarm_clock'], 4);
    end if;
    update events set reminded = true where id = e.id;
  end loop;

  -- Tâches arrivées à échéance (seulement celles avec une heure précise)
  for t in
    select * from tasks
    where not done and not remind_sent and due_at is not null and due_at <= now()
      and due_at > now() - interval '1 day'
      and to_char(due_at at time zone 'Europe/Paris', 'HH24:MI') <> '23:59'
  loop
    if t.assignee_id is null then
      for p in select id from profiles where household_id = t.household_id loop
        perform nd_notify(p.id, '⏰ À faire maintenant', t.title, array['hourglass'], 4);
      end loop;
    else
      perform nd_notify(t.assignee_id, '⏰ À faire maintenant', t.title, array['hourglass'], 4);
    end if;
    update tasks set remind_sent = true where id = t.id;
  end loop;
end $$;

create or replace function public.nd_morning_digest()
returns void language plpgsql security definer set search_path = public as $$
declare p record; ev text; tk text; nb int; msg text;
begin
  for p in select * from profiles where morning_digest and household_id is not null loop
    select string_agg(
             case when all_day then '• ' || title
                  else '• ' || to_char(start_at at time zone 'Europe/Paris', 'HH24:MI') || ' ' || title end,
             E'\n' order by start_at)
      into ev
      from events
     where household_id = p.household_id
       and (owner_id is null or owner_id = p.id)
       and (start_at at time zone 'Europe/Paris')::date = (now() at time zone 'Europe/Paris')::date;

    select string_agg('• ' || title, E'\n' order by due_at)
      into tk
      from tasks
     where household_id = p.household_id and not done
       and (assignee_id is null or assignee_id = p.id)
       and due_at is not null
       and (due_at at time zone 'Europe/Paris')::date <= (now() at time zone 'Europe/Paris')::date;

    select count(*) into nb from shopping_items where household_id = p.household_id and not checked;

    msg := '📅 Aujourd''hui :' || E'\n' || coalesce(ev, 'Rien de prévu') || E'\n\n' ||
           '📝 À faire :' || E'\n' || coalesce(tk, 'Rien d''urgent') || E'\n\n' ||
           '🛒 ' || nb || ' article(s) dans les courses';
    perform nd_notify(p.id, '☀️ Bonjour ' || p.display_name || ' !', msg, array['sunny'], 3);
  end loop;
end $$;

-- Planification (heures en UTC : 6h30 UTC = 7h30 en hiver / 8h30 en été en France)
select cron.schedule('nousdeux-rappels', '* * * * *',  $$select public.nd_send_reminders()$$);
select cron.schedule('nousdeux-matin',   '30 6 * * *', $$select public.nd_morning_digest()$$);

-- ---------------------------------------------------------------------
-- 7. Temps réel : diffuser les changements aux deux téléphones
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['events','tasks','shopping_lists','shopping_items','profiles'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- 8. AGENDAS : Google Agenda / Calendrier Apple  (version 1.1)
-- =====================================================================

-- Lien secret de chacun (visible uniquement par son propriétaire)
create table if not exists public.calendar_links (
  profile_id    uuid primary key references public.profiles(id) on delete cascade,
  household_id  uuid not null references public.households(id) on delete cascade,
  feed_token    text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  ics_url       text,                       -- lien iCal de l'agenda perso (Google / iCloud)
  busy_only     boolean not null default false, -- l'autre ne voit que "Occupé"
  synced_at     timestamptz,
  sync_error    text,
  event_count   integer
);

-- Événements importés depuis Google / iCloud (lecture seule dans NousDeux)
create table if not exists public.external_events (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  uid           text not null,
  title         text not null,
  start_at      timestamptz not null,
  end_at        timestamptz,
  all_day       boolean not null default false,
  location      text
);
create index if not exists ext_household_start on public.external_events(household_id, start_at);

-- Réglages techniques (adresse du projet, pour la synchro automatique)
create table if not exists public.app_config (
  key   text primary key,
  value text not null
);

alter table public.calendar_links  enable row level security;
alter table public.external_events enable row level security;
alter table public.app_config      enable row level security;

drop policy if exists "liens: les miens" on public.calendar_links;
create policy "liens: les miens" on public.calendar_links
  for all using (profile_id = auth.uid())
  with check (profile_id = auth.uid() and household_id = public.my_household());

drop policy if exists "externes: lecture foyer" on public.external_events;
create policy "externes: lecture foyer" on public.external_events
  for select using (household_id = public.my_household());

grant select, insert, update on public.calendar_links to authenticated;
drop policy if exists "externes: supprimer les miens" on public.external_events;
create policy "externes: supprimer les miens" on public.external_events
  for delete using (profile_id = auth.uid());
grant select, delete on public.external_events to authenticated;
grant select, insert, update, delete on public.calendar_links, public.external_events, public.app_config to service_role;
grant select on public.events, public.tasks, public.profiles to service_role;

-- Créer automatiquement la ligne "liens" de chacun
create or replace function public.my_calendar_link()
returns public.calendar_links language plpgsql security definer set search_path = public as $$
declare r calendar_links;
begin
  select * into r from calendar_links where profile_id = auth.uid();
  if r is null then
    insert into calendar_links(profile_id, household_id) values (auth.uid(), my_household()) returning * into r;
  end if;
  return r;
end $$;
grant execute on function public.my_calendar_link() to authenticated;

-- L'appli enregistre l'adresse du projet (une seule fois) pour la synchro automatique
create or replace function public.nd_register_project(p_url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_url !~ '^https://[a-z0-9]+\.supabase\.co$' then return; end if;
  insert into app_config(key, value) values ('project_url', p_url) on conflict (key) do nothing;
end $$;
grant execute on function public.nd_register_project(text) to authenticated;

-- Toutes les 15 min : relire les agendas Google / iCloud
create or replace function public.nd_sync_calendars()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare u text;
begin
  select value into u from app_config where key = 'project_url';
  if u is null or not exists (select 1 from calendar_links where ics_url is not null) then return; end if;
  perform net.http_get(url := u || '/functions/v1/nousdeux-agenda?sync=all', timeout_milliseconds := 30000);
end $$;
select cron.schedule('nousdeux-agendas', '* * * * *', $$select public.nd_sync_calendars()$$);

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'external_events') then
    alter publication supabase_realtime add table public.external_events;
  end if;
end $$;

-- =====================================================================
-- 9. VERSION 1.2 : coffre, rappels maison, moments à deux, petits mots
-- =====================================================================

-- Tâches : catégorie (ex. "maison") + répétition tous les N jours/semaines/mois/ans
alter table public.tasks add column if not exists category text;
alter table public.tasks add column if not exists rec_interval integer not null default 1;

-- Coffre à infos
create table if not exists public.vault_items (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  category      text not null default 'autre',   -- wifi | contact | contrat | document | garantie | autre
  title         text not null,
  content       text,
  expires_on    date,
  remind_days   integer not null default 30,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);

-- Envies (restos, sorties, week-ends...) et idées cadeaux secrètes
create table if not exists public.wishes (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  kind          text not null default 'sortie',  -- resto | sortie | weekend | film | cadeau | autre
  title         text not null,
  notes         text,
  link          text,
  done          boolean not null default false,
  private_to    uuid,                            -- rempli = visible seulement par son auteur (idée cadeau)
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);

-- Dates importantes (anniversaires, fêtes...) : rappel X jours avant
create table if not exists public.special_dates (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  kind          text not null default 'anniv',   -- anniv | mariage | fete | autre
  title         text not null,
  month         smallint not null check (month between 1 and 12),
  day           smallint not null check (day between 1 and 31),
  year          integer,                         -- année de naissance / mariage (pour l'âge)
  remind_days   integer not null default 7,
  only_me       boolean not null default false,  -- rappel seulement pour l'auteur (surprise !)
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);
alter table public.special_dates add column if not exists only_me boolean not null default false;

-- Petits mots
create table if not exists public.love_notes (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  from_id       uuid default auth.uid(),
  body          text not null,
  color         text not null default '#ffe58f',
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);

alter table public.vault_items   enable row level security;
alter table public.wishes        enable row level security;
alter table public.special_dates enable row level security;
alter table public.love_notes    enable row level security;

do $$
declare t text;
begin
  foreach t in array array['vault_items','special_dates','love_notes'] loop
    execute format('drop policy if exists "foyer: tout" on public.%I', t);
    execute format(
      'create policy "foyer: tout" on public.%I for all
         using (household_id = public.my_household())
         with check (household_id = public.my_household())', t);
  end loop;
end $$;

drop policy if exists "envies: foyer (sauf cadeaux secrets)" on public.wishes;
create policy "envies: foyer (sauf cadeaux secrets)" on public.wishes
  for all using (household_id = public.my_household() and (private_to is null or private_to = auth.uid()))
  with check (household_id = public.my_household() and (private_to is null or private_to = auth.uid()));

grant select, insert, update, delete on public.vault_items, public.wishes, public.special_dates, public.love_notes to authenticated;

-- Petit mot → notification à l'autre
create or replace function public.trg_note_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  perform nd_notify_others(new.household_id, new.from_id, '💌 Petit mot de ' || nd_name(new.from_id),
    left(new.body, 200), array['love_letter'], 4);
  return new;
end $$;
drop trigger if exists note_added on public.love_notes;
create trigger note_added after insert on public.love_notes
  for each row execute function public.trg_note_added();

-- Nouvelle envie partagée → l'autre est prévenu (pas pour les cadeaux secrets)
create or replace function public.trg_wish_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  if new.private_to is null then
    perform nd_notify_others(new.household_id, new.created_by, '💡 Nouvelle envie',
      nd_name(new.created_by) || ' a ajouté : ' || new.title, array['bulb'], 2);
  end if;
  return new;
end $$;
drop trigger if exists wish_added on public.wishes;
create trigger wish_added after insert on public.wishes
  for each row execute function public.trg_wish_added();

-- Prochaine occurrence d'une date annuelle (29 février → 28 février les autres années)
create or replace function public.nd_next_occurrence(p_month int, p_day int, p_from date)
returns date language plpgsql immutable as $$
declare y int := extract(year from p_from); d date;
begin
  for i in 0..1 loop
    begin
      d := make_date(y + i, p_month, p_day);
    exception when others then
      d := make_date(y + i, p_month, 28);
    end;
    if d >= p_from then return d; end if;
  end loop;
  return d;
end $$;

-- Alertes du jour : dates importantes + échéances du coffre
create or replace function public.nd_daily_alerts()
returns void language plpgsql security definer set search_path = public as $$
declare r record; p record; today date := (now() at time zone 'Europe/Paris')::date; nxt date; n int; lbl text;
begin
  for r in select * from special_dates loop
    nxt := nd_next_occurrence(r.month, r.day, today);
    n := nxt - today;
    if n = r.remind_days or n = 0 or (n = 1 and r.remind_days > 1) then
      lbl := r.title || case when r.year is not null and r.kind in ('anniv','mariage')
                             then ' (' || (extract(year from nxt)::int - r.year) || ' ans)' else '' end;
      for p in select id from profiles where household_id = r.household_id and (not r.only_me or id = r.created_by) loop
        perform nd_notify(p.id,
          case when n = 0 then '🎉 C''est aujourd''hui !' when n = 1 then '⏰ C''est demain !' else '🎁 Dans ' || n || ' jours' end,
          lbl || case when n > 0 then ' — le ' || to_char(nxt, 'DD/MM') else '' end,
          array['gift'], case when n = 0 then 4 else 3 end);
      end loop;
    end if;
  end loop;

  for r in select * from vault_items where expires_on is not null loop
    n := r.expires_on - today;
    if n = r.remind_days or n = 7 or n = 0 then
      perform nd_notify_others(r.household_id, null,
        case when n = 0 then '⚠️ Expire aujourd''hui' else '📂 Échéance dans ' || n || ' jours' end,
        r.title || ' — ' || to_char(r.expires_on, 'DD/MM/YYYY'), array['file_folder'], 3);
    end if;
  end loop;
end $$;
select cron.schedule('nousdeux-alertes', '0 7 * * *', $$select public.nd_daily_alerts()$$);

do $$
declare t text;
begin
  foreach t in array array['vault_items','wishes','special_dates','love_notes'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- 10. VERSION 1.3 : listes modèles réutilisables
-- =====================================================================
create table if not exists public.checklists (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  name          text not null,
  icon          text not null default '📋',
  position      integer not null default 0,
  created_at    timestamptz not null default now()
);
create table if not exists public.checklist_items (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  checklist_id  uuid not null references public.checklists(id) on delete cascade,
  text          text not null,
  checked       boolean not null default false,
  position      integer not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists checklist_items_list on public.checklist_items(checklist_id);

alter table public.checklists      enable row level security;
alter table public.checklist_items enable row level security;
do $$
declare t text;
begin
  foreach t in array array['checklists','checklist_items'] loop
    execute format('drop policy if exists "foyer: tout" on public.%I', t);
    execute format(
      'create policy "foyer: tout" on public.%I for all
         using (household_id = public.my_household())
         with check (household_id = public.my_household())', t);
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
grant select, insert, update, delete on public.checklists, public.checklist_items to authenticated;

-- Restauration d'une sauvegarde (sans envoyer de notifications)
create or replace function public.nd_restore(p_table text, p_rows jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare hid uuid := my_household(); cols text; n integer := 0; r jsonb; k integer;
begin
  if hid is null then raise exception 'Aucun foyer'; end if;
  if p_table not in ('shopping_lists','shopping_items','events','tasks','vault_items','wishes',
                     'special_dates','love_notes','checklists','checklist_items','schedule_blocks') then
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

-- =====================================================================
-- 11. VERSION 1.5 : notifications de l'appli elle-même (Web Push)
-- =====================================================================
-- Un abonnement = un téléphone (ou navigateur) qui a accepté les notifications
create table if not exists public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  household_id  uuid not null references public.households(id) on delete cascade,
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  label         text,
  last_ok_at    timestamptz,
  created_at    timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push: les miens" on public.push_subscriptions;
create policy "push: les miens" on public.push_subscriptions
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());
grant select, delete on public.push_subscriptions to authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;

-- ntfy devient facultatif
alter table public.profiles add column if not exists ntfy_enabled boolean not null default true;

-- Secret partagé entre la base et le connecteur (créé automatiquement)
insert into public.app_config(key, value)
values ('push_secret', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- Enregistrer l'abonnement de ce téléphone (remplace un ancien abonnement du même téléphone)
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_label text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if my_household() is null then raise exception 'Aucun foyer'; end if;
  delete from push_subscriptions where endpoint = p_endpoint;
  insert into push_subscriptions(profile_id, household_id, endpoint, p256dh, auth, label)
  values (auth.uid(), my_household(), p_endpoint, p_p256dh, p_auth, left(p_label, 80));
end $$;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- Envoi d'une notification : ntfy (si activé) + notifications de l'appli (si abonné)
-- v1.6 : chacun choisit les types de notifications qu'il veut recevoir + nuit silencieuse
alter table public.profiles add column if not exists notif_prefs jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists quiet_night boolean not null default false;

-- Type de notification, déduit de son étiquette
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
    else 'autre' end
$$;

create or replace function public.nd_notify(p_profile uuid, p_title text, p_message text,
                                            p_tags text[] default '{}', p_priority int default 3)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare pr record; u text; sec text; kind text := nd_kind(p_tags); silent boolean; h int; app text; nt jsonb;
begin
  select ntfy_topic, ntfy_enabled, notif_prefs, quiet_night into pr from profiles where id = p_profile;
  if not found then return; end if;
  -- Cette personne a désactivé ce type de notification ?
  if kind <> 'autre' and coalesce((pr.notif_prefs ->> kind)::boolean, true) = false then return; end if;
  -- Nuit silencieuse : de 22h à 7h (heure de Paris), la notification arrive sans son
  h := extract(hour from now() at time zone 'Europe/Paris');
  silent := pr.quiet_night and (h >= 22 or h < 7);

  if coalesce(pr.ntfy_enabled, true) and coalesce(pr.ntfy_topic, '') <> '' then
    nt := jsonb_build_object('topic', pr.ntfy_topic, 'title', p_title, 'message', p_message,
                             'priority', case when silent then 1 else p_priority end);
    -- v2.1 : icône du type de notification + ouverture de la bonne page de l'appli
    select value into app from app_config where key = 'app_url';
    if app is not null then
      nt := nt || jsonb_build_object(
        'icon',    app || 'icons/notif/' || case when kind = 'autre' then 'test' else kind end || '.png',
        'click',   app || '#' || nd_page(p_tags));
    else
      nt := nt || jsonb_build_object('tags', to_jsonb(p_tags));
    end if;
    perform net.http_post(url := 'https://ntfy.sh', body := nt, headers := '{"Content-Type": "application/json"}'::jsonb);
  end if;
  if exists (select 1 from push_subscriptions where profile_id = p_profile) then
    select value into u from app_config where key = 'project_url';
    select value into sec from app_config where key = 'push_secret';
    if u is not null then
      perform net.http_post(
        url     := u || '/functions/v1/nousdeux-agenda?push=1',
        body    := jsonb_build_object('secret', sec, 'profile', p_profile, 'title', p_title, 'message', p_message,
                                      'tags', to_jsonb(p_tags), 'priority', case when silent then 1 else p_priority end,
                                      'silent', silent),
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 15000
      );
    end if;
  end if;
end $$;

-- =====================================================================
-- 12. VERSION 1.9 : fil d'activité, messages rapides, comptes à rebours
-- =====================================================================
alter table public.events add column if not exists countdown boolean not null default false;

create table if not exists public.activity (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  actor_id      uuid,
  icon          text not null default '•',
  text          text not null,
  created_at    timestamptz not null default now()
);
create index if not exists activity_household_date on public.activity(household_id, created_at desc);
alter table public.activity enable row level security;
drop policy if exists "activite: lecture foyer" on public.activity;
create policy "activite: lecture foyer" on public.activity for select using (household_id = public.my_household());
grant select on public.activity to authenticated;
grant select, insert, delete on public.activity to service_role;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'activity') then
    alter publication supabase_realtime add table public.activity;
  end if;
end $$;

-- Journal automatique : chaque action d'une personne est notée dans le fil
create or replace function public.trg_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare actor uuid := auth.uid(); ic text; txt text;
begin
  if current_setting('nousdeux.silent', true) = 'on' or actor is null then return new; end if;
  -- (un « if » par table : PostgreSQL ne connaît que les colonnes de la table concernée)
  if tg_table_name = 'shopping_items' then
    if tg_op = 'INSERT' then ic := '🛒'; txt := 'a ajouté « ' || new.name || ' » aux courses'; end if;
  elsif tg_table_name = 'tasks' then
    if tg_op = 'INSERT' then
      ic := '📝'; txt := 'a créé la tâche « ' || new.title || ' »' ||
        case when new.assignee_id is null then ' pour vous deux'
             when new.assignee_id <> actor then ' pour ' || nd_name(new.assignee_id) else '' end;
    elsif new.done and not old.done then
      ic := '✅'; txt := 'a terminé « ' || new.title || ' »';
    elsif new.recurrence <> 'none' and not new.done and new.done_at is distinct from old.done_at and new.done_at is not null then
      ic := '✅'; txt := 'a fait « ' || new.title || ' »';
    end if;
  elsif tg_table_name = 'events' then
    if tg_op = 'INSERT' then
      ic := '📅'; txt := 'a ajouté « ' || new.title || ' » à l''agenda (' ||
        to_char(new.start_at at time zone 'Europe/Paris', case when new.all_day then 'DD/MM' else 'DD/MM à HH24:MI' end) || ')';
    end if;
  elsif tg_table_name = 'love_notes' then
    if tg_op = 'INSERT' then ic := '💌'; txt := 'a écrit un petit mot'; end if;
  elsif tg_table_name = 'wishes' then
    if new.private_to is null then
      if tg_op = 'INSERT' then ic := '💡'; txt := 'a ajouté l''envie « ' || new.title || ' »';
      elsif new.done and not old.done then ic := '🎉'; txt := 'a coché l''envie « ' || new.title || ' »'; end if;
    end if;
  elsif tg_table_name = 'vault_items' then
    if tg_op = 'INSERT' then ic := '🗂️'; txt := 'a ajouté « ' || new.title || ' » au coffre'; end if;
  end if;
  if txt is null then return new; end if;
  insert into activity(household_id, actor_id, icon, text) values (new.household_id, actor, ic, txt);
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['shopping_items','tasks','events','love_notes','wishes','vault_items'] loop
    execute format('drop trigger if exists activity_log on public.%I', t);
    execute format('create trigger activity_log after insert or update on public.%I for each row execute function public.trg_activity()', t);
  end loop;
end $$;

-- Messages rapides (« Je rentre »…) : notification à l'autre + trace dans le fil
create or replace function public.send_quick(p_text text, p_icon text default '⚡')
returns void language plpgsql security definer set search_path = public as $$
declare hid uuid := my_household();
begin
  if hid is null then raise exception 'Aucun foyer'; end if;
  insert into activity(household_id, actor_id, icon, text) values (hid, auth.uid(), p_icon, 'a envoyé : « ' || left(p_text, 200) || ' »');
  perform nd_notify_others(hid, auth.uid(), p_icon || ' ' || nd_name(auth.uid()), left(p_text, 200),
                           array[case when p_icon = '🚗' then 'car' else 'zap' end], 4);
end $$;
grant execute on function public.send_quick(text, text) to authenticated;

-- Le fil garde 60 jours d'historique
select cron.schedule('nousdeux-menage', '15 3 * * *', $$delete from public.activity where created_at < now() - interval '60 days'$$);

-- =====================================================================
-- 13. VERSION 2.0 : planning de la semaine (créneaux de 15 minutes)
-- =====================================================================
-- Un créneau = une personne, une activité, une heure de début et de fin (en minutes depuis minuit).
-- Soit un jour précis (on_date), soit chaque semaine certains jours (weekdays : 0 = dimanche … 6 = samedi).
create table if not exists public.schedule_blocks (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  kind          text not null default 'autre',
  label         text not null,
  away          boolean not null default true,       -- absent de la maison pendant ce créneau ?
  start_min     smallint not null check (start_min between 0 and 1425 and start_min % 15 = 0),
  end_min       smallint not null check (end_min between 15 and 1440 and end_min % 15 = 0),
  weekdays      smallint[],                          -- répétition chaque semaine
  on_date       date,                                -- ou un jour précis
  skip_dates    date[] not null default '{}',        -- jours où la répétition est annulée
  created_at    timestamptz not null default now(),
  check (end_min > start_min),
  check (on_date is not null or coalesce(array_length(weekdays, 1), 0) > 0)
);
create index if not exists schedule_household on public.schedule_blocks(household_id);
alter table public.schedule_blocks enable row level security;
-- Tout le foyer voit le planning de chacun, mais chacun ne modifie que le sien
drop policy if exists "planning: lecture foyer" on public.schedule_blocks;
create policy "planning: lecture foyer" on public.schedule_blocks for select using (household_id = public.my_household());
drop policy if exists "planning: le mien" on public.schedule_blocks;
create policy "planning: le mien" on public.schedule_blocks for all
  using (profile_id = auth.uid()) with check (profile_id = auth.uid() and household_id = public.my_household());
grant select, insert, update, delete on public.schedule_blocks to authenticated;
grant select, insert, update, delete on public.schedule_blocks to service_role;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'schedule_blocks') then
    alter publication supabase_realtime add table public.schedule_blocks;
  end if;
end $$;

-- Nouveau créneau → l'autre est prévenu + trace dans le fil d'activité
create or replace function public.trg_schedule_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare quand text; heures text;
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  heures := to_char(make_time(new.start_min / 60, new.start_min % 60, 0), 'HH24"h"MI') || '–' ||
            case when new.end_min = 1440 then '24h00' else to_char(make_time(new.end_min / 60, new.end_min % 60, 0), 'HH24"h"MI') end;
  quand := case when new.on_date is not null then 'le ' || to_char(new.on_date, 'DD/MM')
                when new.weekdays @> array[1,2,3,4,5]::smallint[] and array_length(new.weekdays, 1) = 5 then 'du lundi au vendredi'
                else 'chaque ' || (select string_agg((array['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'])[d + 1], ', ' order by (d + 6) % 7)
                                   from unnest(new.weekdays) d) end;
  insert into activity(household_id, actor_id, icon, text)
  values (new.household_id, new.profile_id, '🕒', 'a ajouté à son planning : ' || new.label || ' ' || quand || ', ' || heures);
  perform nd_notify_others(new.household_id, new.profile_id, '🕒 Planning de ' || nd_name(new.profile_id),
                           new.label || ' ' || quand || ', ' || heures, array['clock'], 2);
  return new;
end $$;
drop trigger if exists schedule_added on public.schedule_blocks;
create trigger schedule_added after insert on public.schedule_blocks
  for each row execute function public.trg_schedule_added();

-- =====================================================================
-- 14. VERSION 2.1 : notifications soignées
-- =====================================================================
-- Page de l'appli à ouvrir selon le type de notification
create or replace function public.nd_page(p_tags text[])
returns text language sql immutable as $$
  select case nd_kind(p_tags)
    when 'courses' then 'courses' when 'mots' then 'mots' when 'agenda' then 'agenda' when 'rappels' then 'agenda'
    when 'envies' then 'moments' when 'dates' then 'moments' when 'coffre' then 'coffre' when 'planning' then 'planning'
    when 'taches_confiees' then 'taches' when 'taches_faites' then 'taches' when 'relances' then 'taches'
    else 'accueil' end
$$;

-- Adresse de l'appli (GitHub Pages), enregistrée automatiquement par l'appli : sert aux icônes ntfy
create or replace function public.nd_register_app(p_url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_url !~ '^https://[^ ]+/$' then return; end if;
  insert into app_config(key, value) values ('app_url', p_url) on conflict (key) do update set value = excluded.value;
end $$;
grant execute on function public.nd_register_app(text) to authenticated;

-- =====================================================================
-- 15. VERSION 2.1 : des notifications courtes et bien dites
--     Règle : en titre, la chose ; en dessous, qui et quand.
-- =====================================================================
-- « aujourd'hui à 19h30 », « demain », « sam. 6 déc. à 19h30 »
create or replace function public.nd_quand(p_at timestamptz, p_all_day boolean default false)
returns text language plpgsql stable as $$
declare l timestamp := p_at at time zone 'Europe/Paris'; d date := l::date;
        today date := (now() at time zone 'Europe/Paris')::date; j text; h text;
begin
  h := case when p_all_day then '' else ' à ' || to_char(l, 'FMHH24"h"MI') end;
  j := case when d = today then 'aujourd''hui' when d = today + 1 then 'demain'
            else (array['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'])[extract(dow from d)::int + 1] || ' ' ||
                 extract(day from d)::int || ' ' ||
                 (array['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'])[extract(month from d)::int] end;
  return j || h;
end $$;

create or replace function public.trg_item_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare lname text;
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  select name into lname from shopping_lists where id = new.list_id;
  perform nd_notify_others(new.household_id, new.created_by,
    '🛒 ' || new.name || coalesce(' (' || nullif(new.qty, '') || ')', ''),
    'Ajouté par ' || nd_name(new.created_by) || coalesce(' · ' || lname, ''),
    array['shopping_cart'], 2);
  return new;
end $$;

create or replace function public.trg_task_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    if new.assignee_id is null then
      perform nd_notify_others(new.household_id, new.created_by, '📝 ' || new.title,
        'Tâche à deux, ajoutée par ' || nd_name(new.created_by)
        || coalesce(' · pour ' || nd_quand(new.due_at, true), ''), array['memo'], 3);
    elsif new.assignee_id is distinct from new.created_by then
      perform nd_notify(new.assignee_id, '📝 ' || new.title,
        nd_name(new.created_by) || ' te la confie' || coalesce(' · pour ' || nd_quand(new.due_at, true), ''), array['memo'], 3);
    end if;
  elsif tg_op = 'UPDATE' and new.done and not old.done then
    who := coalesce(new.done_by, auth.uid());
    perform nd_notify_others(new.household_id, who, '✅ ' || new.title,
      'Fait par ' || nd_name(who), array['white_check_mark'], 2);
  elsif tg_op = 'UPDATE' and not new.done and new.recurrence <> 'none'
        and new.done_at is distinct from old.done_at and new.done_at is not null then
    who := coalesce(new.done_by, auth.uid());
    perform nd_notify_others(new.household_id, who, '✅ ' || new.title,
      'Fait par ' || nd_name(who) || ' · prochaine fois ' || nd_quand(new.due_at, true), array['repeat'], 2);
  end if;
  return new;
end $$;

create or replace function public.trg_event_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  perform nd_notify_others(new.household_id, new.created_by, '📅 ' || new.title,
    initcap(left(nd_quand(new.start_at, new.all_day), 1)) || substr(nd_quand(new.start_at, new.all_day), 2)
    || ' · ajouté par ' || nd_name(new.created_by), array['calendar'], 3);
  return new;
end $$;

create or replace function public.nudge_task(p_task uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from tasks where id = p_task and household_id = my_household();
  if t is null then raise exception 'Tâche introuvable'; end if;
  if t.assignee_id is null then
    perform nd_notify_others(t.household_id, auth.uid(), '👋 ' || t.title,
      nd_name(auth.uid()) || ' te le rappelle gentiment', array['wave'], 4);
  else
    perform nd_notify(t.assignee_id, '👋 ' || t.title,
      nd_name(auth.uid()) || ' te le rappelle gentiment', array['wave'], 4);
  end if;
end $$;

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

-- Résumé du matin : deux lignes, pas plus
create or replace function public.nd_morning_digest()
returns void language plpgsql security definer set search_path = public as $$
declare p record; ev text; nt int; nb int; l2 text[];
begin
  for p in select * from profiles where morning_digest and household_id is not null loop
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
    perform nd_notify(p.id, '☀️ Bonjour ' || p.display_name,
      coalesce(ev, 'Rien de prévu aujourd''hui') || coalesce(E'\n' || nullif(array_to_string(l2, ' · '), ''), ''),
      array['sunny'], 3);
  end loop;
end $$;

create or replace function public.trg_note_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  perform nd_notify_others(new.household_id, new.from_id, '💌 Un mot de ' || nd_name(new.from_id),
    left(new.body, 200), array['love_letter'], 4);
  return new;
end $$;

create or replace function public.trg_wish_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  if new.private_to is null then
    perform nd_notify_others(new.household_id, new.created_by, '💡 ' || new.title,
      'Une envie de ' || nd_name(new.created_by), array['bulb'], 2);
  end if;
  return new;
end $$;

create or replace function public.nd_daily_alerts()
returns void language plpgsql security definer set search_path = public as $$
declare r record; p record; today date := (now() at time zone 'Europe/Paris')::date; nxt date; n int; age text;
begin
  for r in select * from special_dates loop
    nxt := nd_next_occurrence(r.month, r.day, today);
    n := nxt - today;
    if n = r.remind_days or n = 0 or (n = 1 and r.remind_days > 1) then
      age := case when r.year is not null and r.kind in ('anniv','mariage')
                  then ' · ' || (extract(year from nxt)::int - r.year) || ' ans' else '' end;
      for p in select id from profiles where household_id = r.household_id and (not r.only_me or id = r.created_by) loop
        perform nd_notify(p.id, case when n = 0 then '🎉 ' else '🎁 ' end || r.title,
          case when n = 0 then 'C''est aujourd''hui' when n = 1 then 'C''est demain'
               else 'Dans ' || n || ' jours · ' || nd_quand(nxt::timestamp at time zone 'Europe/Paris', true) end || age,
          array['gift'], case when n = 0 then 4 else 3 end);
      end loop;
    end if;
  end loop;

  for r in select * from vault_items where expires_on is not null loop
    n := r.expires_on - today;
    if n = r.remind_days or n = 7 or n = 0 then
      perform nd_notify_others(r.household_id, null, '📂 ' || r.title,
        case when n = 0 then 'Expire aujourd''hui' else 'Expire dans ' || n || ' jours · le ' || to_char(r.expires_on, 'DD/MM/YYYY') end,
        array['file_folder'], 3);
    end if;
  end loop;
end $$;

create or replace function public.send_quick(p_text text, p_icon text default '⚡')
returns void language plpgsql security definer set search_path = public as $$
declare hid uuid := my_household(); qui text := nd_name(auth.uid());
begin
  if hid is null then raise exception 'Aucun foyer'; end if;
  insert into activity(household_id, actor_id, icon, text) values (hid, auth.uid(), p_icon, 'a envoyé : « ' || left(p_text, 200) || ' »');
  perform nd_notify_others(hid, auth.uid(),
    case when p_icon = '🚗' then '🚗 ' || qui || ' est en route' else p_icon || ' ' || qui end,
    left(p_text, 200), array[case when p_icon = '🚗' then 'car' else 'zap' end], 4);
end $$;

create or replace function public.trg_schedule_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare quand text; heures text;
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  heures := to_char(make_time(new.start_min / 60, new.start_min % 60, 0), 'FMHH24"h"MI') || '–' ||
            case when new.end_min = 1440 then '24h' else to_char(make_time(new.end_min / 60, new.end_min % 60, 0), 'FMHH24"h"MI') end;
  quand := case when new.on_date is not null then nd_quand(new.on_date::timestamp at time zone 'Europe/Paris', true)
                when new.weekdays @> array[1,2,3,4,5]::smallint[] and array_length(new.weekdays, 1) = 5 then 'du lundi au vendredi'
                else 'chaque ' || (select string_agg((array['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'])[d + 1], ', ' order by (d + 6) % 7)
                                   from unnest(new.weekdays) d) end;
  insert into activity(household_id, actor_id, icon, text)
  values (new.household_id, new.profile_id, '🕒', 'a ajouté à son planning : ' || new.label || ' ' || quand || ', ' || heures);
  perform nd_notify_others(new.household_id, new.profile_id, '🕒 ' || new.label,
    initcap(left(quand, 1)) || substr(quand, 2) || ', ' || heures || ' · planning de ' || nd_name(new.profile_id), array['clock'], 2);
  return new;
end $$;

-- Notification d'essai, pour chaque type (Plus → Notifications → Aperçu)
drop function if exists public.test_notification();
create or replace function public.test_notification(p_kind text default 'test')
returns void language plpgsql security definer set search_path = public as $$
declare q text := nd_name(auth.uid());
begin
  perform case p_kind
    when 'courses'  then nd_notify(auth.uid(), '🛒 Lait (2 L)', 'Ajouté par ' || q || ' · Supermarché', array['shopping_cart'], 2)
    when 'mots'     then nd_notify(auth.uid(), '💌 Un mot de ' || q, 'Pizza devant un film ce soir ?', array['love_letter'], 4)
    when 'taches_confiees' then nd_notify(auth.uid(), '📝 Appeler le plombier', q || ' te la confie · pour demain', array['memo'], 3)
    when 'taches_faites'   then nd_notify(auth.uid(), '✅ Sortir les poubelles', 'Fait par ' || q, array['white_check_mark'], 2)
    when 'relances' then nd_notify(auth.uid(), '👋 Réserver le restaurant', q || ' te le rappelle gentiment', array['wave'], 4)
    when 'agenda'   then nd_notify(auth.uid(), '📅 Dîner chez les parents', 'Dim. 6 déc. à 19h30 · ajouté par ' || q, array['calendar'], 3)
    when 'rappels'  then nd_notify(auth.uid(), '⏰ Dentiste', 'À 14h00 · Cabinet du centre', array['alarm_clock'], 4)
    when 'envies'   then nd_notify(auth.uid(), '💡 Resto japonais', 'Une envie de ' || q, array['bulb'], 2)
    when 'dates'    then nd_notify(auth.uid(), '🎁 Anniversaire de mariage', 'Dans 7 jours · lun. 14 juin · 5 ans', array['gift'], 3)
    when 'coffre'   then nd_notify(auth.uid(), '📂 Contrôle technique', 'Expire dans 30 jours · le 15/01/2027', array['file_folder'], 3)
    when 'matin'    then nd_notify(auth.uid(), '☀️ Bonjour ' || q, '17h30 Rendez-vous banque' || E'\n' || '1 tâche · 8 articles à acheter', array['sunny'], 3)
    when 'rapides'  then nd_notify(auth.uid(), '🚗 ' || q || ' est en route', 'J''arrive vers 18h20', array['car'], 4)
    when 'planning' then nd_notify(auth.uid(), '🕒 Yoga', 'Chaque vendredi, 19h00–20h00 · planning de ' || q, array['clock'], 2)
    else nd_notify(auth.uid(), '🔔 Notifications activées', 'Tout fonctionne sur ce téléphone', array['tada'], 3)
  end;
end $$;
grant execute on function public.test_notification(text) to authenticated;

-- =====================================================================
-- NousDeux 2.2 : agenda commun (ex. Google Agenda partagé)
-- Les événements d'un agenda marqué « commun » s'affichent en « Nous deux »
-- =====================================================================
alter table public.calendar_links  add column if not exists ics_shared boolean not null default false;
alter table public.external_events add column if not exists shared     boolean not null default false;

-- =====================================================================
-- NousDeux 2.3 : section « Tester les notifications » (Réglages)
-- =====================================================================
-- État des notifications de chacun dans le foyer (sans rien de secret)
create or replace function public.notif_diagnostic()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'name', p.display_name,
    'devices', (select count(*) from push_subscriptions s where s.profile_id = p.id),
    'labels', (select string_agg(distinct coalesce(s.label, 'appareil'), ', ') from push_subscriptions s where s.profile_id = p.id),
    'last_ok', (select max(s.last_ok_at) from push_subscriptions s where s.profile_id = p.id),
    'ntfy', coalesce(p.ntfy_enabled, true) and coalesce(p.ntfy_topic, '') <> ''
  ) order by p.id = auth.uid() desc), '[]'::jsonb)
  from profiles p where p.household_id = public.my_household()
$$;
grant execute on function public.notif_diagnostic() to authenticated;

-- Envoyer une notification d'essai à l'autre
create or replace function public.test_notification_partner()
returns integer language plpgsql security definer set search_path = public as $$
declare hid uuid := my_household(); n integer;
begin
  if hid is null then raise exception 'Aucun foyer'; end if;
  select count(*) into n from profiles where household_id = hid and id <> auth.uid();
  if n = 0 then raise exception 'Personne d''autre dans le foyer pour l''instant'; end if;
  perform nd_notify_others(hid, auth.uid(), '🧪 Test de ' || nd_name(auth.uid()),
    'Si tu lis ceci, les notifications marchent sur ton appareil 👍', array['tada'], 3);
  return n;
end $$;
grant execute on function public.test_notification_partner() to authenticated;

-- =====================================================================
-- NousDeux 2.4 : agendas relus chaque minute + notification
--                quand un nouvel événement arrive de Google / iCloud
-- =====================================================================
select cron.schedule('nousdeux-agendas', '* * * * *', $$select public.nd_sync_calendars()$$);

create or replace function public.trg_external_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare l record; quand text;
begin
  select synced_at into l from calendar_links where profile_id = new.profile_id;
  -- Premier import (des dizaines d'événements d'un coup) : pas de notification
  if l.synced_at is null then return new; end if;
  -- Événements déjà passés : inutile de prévenir
  if coalesce(new.end_at, new.start_at) < now() then return new; end if;
  quand := nd_quand(new.start_at, new.all_day);
  quand := upper(left(quand, 1)) || substr(quand, 2);
  if new.shared then
    -- Agenda commun : on ne sait pas qui l'a ajouté, on prévient vous deux
    perform nd_notify_others(new.household_id, null, '📅 ' || new.title,
      quand || ' · ajouté dans l''agenda commun', array['calendar'], 3);
  else
    perform nd_notify_others(new.household_id, new.profile_id, '📅 ' || new.title,
      quand || ' · ajouté par ' || nd_name(new.profile_id) || ' dans son agenda', array['calendar'], 3);
  end if;
  return new;
end $$;

drop trigger if exists external_added on public.external_events;
create trigger external_added after insert on public.external_events
  for each row execute function public.trg_external_added();

-- =====================================================================
-- NousDeux 2.5 : petits mots secrets
-- La notification ne dévoile rien : il faut ouvrir l'appli et toucher
-- « Découvrir le message » pour le lire.
-- =====================================================================
alter table public.love_notes add column if not exists hidden boolean not null default false;

create or replace function public.trg_note_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  perform nd_notify_others(new.household_id, new.from_id,
    case when new.hidden then '🔒 Un mot secret de ' else '💌 Un mot de ' end || nd_name(new.from_id),
    case when new.hidden then 'Ouvre NousDeux pour le découvrir 🤫' else left(new.body, 200) end,
    array['love_letter'], 4);
  return new;
end $$;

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

-- =====================================================================
-- VERSION 3.2 : section Enfants
-- =====================================================================
create table if not exists public.children (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  name          text not null,
  birth_date    date,
  emoji         text not null default '👶',
  color         text not null default '#F59F00',
  allergies     text,
  health_notes  text,
  doctor        text,
  blood_type    text,
  sizes         jsonb not null default '{}'::jsonb,
  position      integer not null default 0,
  created_at    timestamptz not null default now()
);
-- Qui dépose / récupère : ponctuel (on_date) ou chaque semaine (weekdays, 0 = dimanche)
create table if not exists public.child_care (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  child_id      uuid not null references public.children(id) on delete cascade,
  kind          text not null check (kind in ('depose','recupere')),
  who           uuid references public.profiles(id) on delete set null,
  time_min      integer not null check (time_min between 0 and 1439),
  on_date       date,
  weekdays      smallint[],
  place         text,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);
create index if not exists child_care_child on public.child_care(child_id);
-- Journal : repas, sieste, couche, bain, médicament, température, mesure, souvenir…
create table if not exists public.child_log (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  child_id      uuid not null references public.children(id) on delete cascade,
  kind          text not null,
  at            timestamptz not null default now(),
  end_at        timestamptz,
  title         text,
  note          text,
  data          jsonb not null default '{}'::jsonb,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);
create index if not exists child_log_child_at on public.child_log(child_id, at desc);
create table if not exists public.child_contacts (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  child_id      uuid references public.children(id) on delete cascade,
  name          text not null,
  role          text,
  phone         text,
  can_pickup    boolean not null default false,
  notes         text,
  created_at    timestamptz not null default now()
);
do $$
declare t text;
begin
  foreach t in array array['children','child_care','child_log','child_contacts'] loop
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
    else 'autre' end
$$;

-- Garde : « Ludovic récupère Léo à 17h » → notification immédiate à l'autre
create or replace function public.trg_child_care() returns trigger
language plpgsql security definer set search_path = public as $$
declare kid text; verbe text; heure text; quand text; pr record; titre text; corps text; author uuid := coalesce(auth.uid(), new.created_by);
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  if tg_op = 'UPDATE' and new.who is not distinct from old.who and new.time_min = old.time_min
     and new.on_date is not distinct from old.on_date and new.weekdays is not distinct from old.weekdays then return new; end if;
  select name into kid from children where id = new.child_id;
  heure := to_char(make_time(new.time_min / 60, new.time_min % 60, 0), 'FMHH24"h"MI');
  quand := case when new.on_date is not null then nd_quand(new.on_date::timestamp at time zone 'Europe/Paris', true) || ' à ' || heure
                when new.weekdays @> array[1,2,3,4,5]::smallint[] and array_length(new.weekdays, 1) = 5 then 'du lundi au vendredi à ' || heure
                else 'chaque ' || (select string_agg((array['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'])[d + 1], ', ' order by (d + 6) % 7)
                                   from unnest(new.weekdays) d) || ' à ' || heure end;
  for pr in select id from profiles where household_id = new.household_id and id is distinct from author loop
    if new.who = pr.id then
      verbe := case new.kind when 'depose' then 'Tu déposes ' else 'Tu récupères ' end;
      corps := initcap(left(quand, 1)) || substr(quand, 2) || coalesce(' · ' || new.place, '') || ' · demandé par ' || nd_name(author);
    else
      verbe := coalesce(nd_name(new.who), 'Quelqu''un') || case new.kind when 'depose' then ' dépose ' else ' récupère ' end;
      corps := initcap(left(quand, 1)) || substr(quand, 2) || coalesce(' · ' || new.place, '');
    end if;
    perform nd_notify(pr.id, case new.kind when 'depose' then '🎒 ' else '🚗 ' end || verbe || kid, corps, array['baby'], 4);
  end loop;
  return new;
end $$;
drop trigger if exists child_care_changed on public.child_care;
create trigger child_care_changed after insert or update on public.child_care
  for each row execute function public.trg_child_care();

-- Journal : on ne prévient que pour ce qui compte (médicament, fièvre, souvenir)
create or replace function public.trg_child_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare kid text; heure text; author uuid := coalesce(auth.uid(), new.created_by); t numeric;
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  select name into kid from children where id = new.child_id;
  heure := to_char(new.at at time zone 'Europe/Paris', 'FMHH24"h"MI');
  if new.kind = 'medoc' then
    perform nd_notify_others(new.household_id, author, '💊 ' || coalesce(nullif(new.title, ''), 'Médicament') || ' donné à ' || kid,
      'À ' || heure || ' par ' || nd_name(author) || coalesce(' · ' || nullif(new.note, ''), ''), array['baby'], 4);
  elsif new.kind = 'temp' then
    t := nullif(new.data->>'value', '')::numeric;
    if t >= 38 then
      perform nd_notify_others(new.household_id, author, '🌡️ ' || kid || ' : ' || replace(t::text, '.', ',') || ' °C',
        'Pris à ' || heure || ' par ' || nd_name(author), array['baby'], 4);
    end if;
  elsif new.kind = 'souvenir' then
    perform nd_notify_others(new.household_id, author, '✨ ' || coalesce(nullif(new.title, ''), 'Nouveau souvenir'),
      'Un souvenir de ' || kid || ' · ajouté par ' || nd_name(author), array['baby'], 3);
  end if;
  return new;
end $$;
drop trigger if exists child_log_added on public.child_log;
create trigger child_log_added after insert on public.child_log
  for each row execute function public.trg_child_log();

create or replace function public.nd_morning_digest()
returns void language plpgsql security definer set search_path = public as $$
declare p record; ev text; nt int; nb int; l2 text[]; kids text; today date := (now() at time zone 'Europe/Paris')::date;
begin
  for p in select * from profiles where morning_digest and household_id is not null loop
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

-- Restauration d'une sauvegarde (sans envoyer de notifications)
create or replace function public.nd_restore(p_table text, p_rows jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare hid uuid := my_household(); cols text; n integer := 0; r jsonb; k integer;
begin
  if hid is null then raise exception 'Aucun foyer'; end if;
  if p_table not in ('shopping_lists','shopping_items','events','tasks','vault_items','wishes',
                     'special_dates','love_notes','checklists','checklist_items','schedule_blocks',
                     'shopping_favorites','children','child_care','child_log','child_contacts') then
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

-- =====================================================================
-- VERSION 3.5 : photos dans les petits mots (rangées dans Supabase Storage)
-- =====================================================================
alter table public.love_notes add column if not exists photo text;

-- Un « classeur » privé : chaque foyer n'accède qu'à son propre dossier
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nousdeux', 'nousdeux', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "nousdeux: lire son foyer" on storage.objects;
create policy "nousdeux: lire son foyer" on storage.objects for select to authenticated
  using (bucket_id = 'nousdeux' and (storage.foldername(name))[1] = public.my_household()::text);
drop policy if exists "nousdeux: ajouter dans son foyer" on storage.objects;
create policy "nousdeux: ajouter dans son foyer" on storage.objects for insert to authenticated
  with check (bucket_id = 'nousdeux' and (storage.foldername(name))[1] = public.my_household()::text);
drop policy if exists "nousdeux: effacer dans son foyer" on storage.objects;
create policy "nousdeux: effacer dans son foyer" on storage.objects for delete to authenticated
  using (bucket_id = 'nousdeux' and (storage.foldername(name))[1] = public.my_household()::text);

-- Notification : « 📷 Une photo de Ludovic »
create or replace function public.trg_note_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  perform nd_notify_others(new.household_id, new.from_id,
    case when new.hidden then '🔒 Un mot secret de '
         when new.photo is not null then '📷 Une photo de '
         else '💌 Un mot de ' end || nd_name(new.from_id),
    case when new.hidden then 'Ouvre NousDeux pour le découvrir 🤫'
         else coalesce(nullif(left(new.body, 200), ''), 'Ouvre NousDeux pour la voir') end,
    array['love_letter'], 4);
  return new;
end $$;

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

-- =====================================================================
-- VERSION 4.3 : changements exceptionnels du planning
-- (ex. « mardi je finis à 15h au lieu de 17h30 »)
-- =====================================================================
alter table public.schedule_blocks add column if not exists exception_of uuid references public.schedule_blocks(id) on delete cascade;
alter table public.schedule_blocks add column if not exists cancelled boolean not null default false;
alter table public.schedule_blocks add column if not exists note text;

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
                when new.weekdays @> array[1,2,3,4,5]::smallint[] and array_length(new.weekdays, 1) = 5 then 'du lundi au vendredi'
                else 'chaque ' || (select string_agg((array['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'])[d + 1], ', ' order by (d + 6) % 7)
                                   from unnest(new.weekdays) d) end;
  insert into activity(household_id, actor_id, icon, text)
  values (new.household_id, new.profile_id, '🕒', 'a ajouté à son planning : ' || new.label || ' ' || quand || ', ' || heures);
  perform nd_notify_others(new.household_id, new.profile_id, '🕒 ' || new.label,
    initcap(left(quand, 1)) || substr(quand, 2) || ', ' || heures || ' · planning de ' || nd_name(new.profile_id), array['clock'], 2);
  return new;
end $$;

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

-- =====================================================================
-- VERSION 4.12 : relances automatiques
--   Une tâche dont le dernier suivi est « ⏳ En attente… » ou « 🔁 À relancer »
--   et qui n'a plus bougé depuis 3 jours → « 🔁 Relancer ? » à celui qui attend,
--   puis de nouveau tous les 3 jours tant que rien ne bouge.
-- =====================================================================
alter table public.tasks add column if not exists relance_at timestamptz;

create or replace function public.nd_task_relances()
returns void language plpgsql security definer set search_path = public as $$
declare r record; j int;
begin
  for r in
    select t.id, t.title, t.assignee_id, t.relance_at, n.text, n.created_at, n.created_by
      from tasks t
      join lateral (select * from task_notes x where x.task_id = t.id order by x.created_at desc limit 1) n on true
     where not t.done
       and (n.text like '⏳%' or n.text like '🔁%')
       and n.created_at < now() - interval '3 days'
       and (t.relance_at is null or t.relance_at < now() - interval '3 days')
  loop
    j := (now()::date - r.created_at::date);
    update tasks set relance_at = now() where id = r.id;
    perform nd_notify(coalesce(r.created_by, r.assignee_id), '🔁 Relancer ? ' || r.title,
      'Pas de nouvelles depuis ' || j || ' jours · ' || r.text, array['wave'], 3);
  end loop;
end $$;

select cron.schedule('nousdeux-relances', '0 9 * * *', $$select public.nd_task_relances()$$);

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


-- =====================================================================
-- VERSION 4.15.1 : droits d'accès des nouvelles tables
--   (les règles RLS limitent déjà chaque foyer à ses propres données)
-- =====================================================================
grant select, insert, update, delete on public.task_notes, public.event_colors to authenticated;
grant execute on function public.recap_now() to authenticated;

-- =====================================================================
-- VERSION 4.16 : les nuits — qui se lève pour les enfants
--   • une nuit précise, chaque semaine certains jours (avec rythme), ou une nuit sur deux
--   • la nuit du jeudi = du jeudi soir au vendredi matin
-- =====================================================================
create table if not exists public.night_duty (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  mode text not null check (mode in ('jour', 'semaine', 'alterne')),
  who uuid references public.profiles(id) on delete cascade,
  on_date date,
  weekdays smallint[],
  every_weeks smallint not null default 1,
  anchor_date date,
  label text,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.night_duty enable row level security;
drop policy if exists "foyer" on public.night_duty;
create policy "foyer" on public.night_duty for all
  using (household_id = public.my_household()) with check (household_id = public.my_household());
grant select, insert, update, delete on public.night_duty to authenticated;
do $$ begin
  alter publication supabase_realtime add table public.night_duty;
exception when duplicate_object then null; end $$;

-- Qui se lève la nuit du jour d ? (nuit précise > jours de la semaine > une nuit sur deux)
create or replace function public.nd_night_who(p_household uuid, d date)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare w uuid; a record; other uuid;
begin
  select who into w from night_duty where household_id = p_household and mode = 'jour' and on_date = d order by created_at desc limit 1;
  if found then return w; end if;
  select who into w from night_duty
   where household_id = p_household and mode = 'semaine' and extract(dow from d)::smallint = any(weekdays)
     and nd_week_ok(every_weeks, anchor_date, d)
   order by (every_weeks > 1) desc, created_at desc limit 1;
  if found then return w; end if;
  select * into a from night_duty where household_id = p_household and mode = 'alterne' and anchor_date <= d order by created_at desc limit 1;
  if not found then return null; end if;
  if (d - a.anchor_date) % 2 = 0 then return a.who; end if;
  select id into other from profiles where household_id = p_household and id <> a.who limit 1;
  return coalesce(other, a.who);
end $$;

-- L'autre est prévenu (« 🌙 Nuits · Ludovic se lève la nuit de jeudi »)
create or replace function public.trg_night_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid := coalesce(new.created_by, auth.uid());
begin
  if who is null or current_setting('nousdeux.silent', true) = 'on' then return new; end if;
  perform nd_notify_others(new.household_id, who, '🌙 Nuits', coalesce(new.label, 'Nouveau tour de nuit') || ' · par ' || nd_name(who), array['pg_planning', 'baby'], 2);
  return new;
end $$;
drop trigger if exists night_added on public.night_duty;
create trigger night_added after insert or update on public.night_duty for each row execute function public.trg_night_added();

-- Récap du soir : « 🌙 Cette nuit, c'est toi qui te lèves »
create or replace function public.nd_evening_digest(p_profile uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p record; ev text; kids text; tom date := (now() at time zone 'Europe/Paris')::date + 1; nw uuid; night text;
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
  nw := nd_night_who(p.household_id, tom - 1);
  if nw is not null then night := case when nw = p.id then '🌙 Cette nuit, c''est toi qui te lèves' else '🌙 Cette nuit, c''est ' || nd_name(nw) || ' qui se lève' end; end if;
  perform nd_notify(p.id, '🌙 Demain', coalesce(ev, 'Rien de prévu dans l''agenda') || coalesce(E'\n👶 ' || kids, '') || coalesce(E'\n' || night, ''), array['sunny'], 3);
end $$;

-- =====================================================================
-- VERSION 4.20 : chacun peut modifier le planning de l'autre
-- =====================================================================
-- =====================================================================
--  v4.20 : chacun peut modifier le planning de l'autre
--  Avant : un créneau ne pouvait être créé/modifié que par son propriétaire (RLS « le mien »).
--  Maintenant : tout le foyer peut tout faire sur le planning du foyer, comme pour l'agenda.
--  Les notifications préviennent la personne dont le planning a été modifié.
-- =====================================================================
drop policy if exists "planning: le mien" on public.schedule_blocks;
drop policy if exists "planning: foyer" on public.schedule_blocks;
create policy "planning: foyer" on public.schedule_blocks for all
  using (household_id = public.my_household()) with check (household_id = public.my_household());

create or replace function public.trg_schedule_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare quand text; heures text; o record; jour text; corps text;
  au uuid := coalesce(auth.uid(), new.profile_id);  -- qui a fait la modification (peut être l'autre personne du foyer)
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
    values (new.household_id, au, '⚡', 'changement exceptionnel (' || lower(new.label) || ')' || case when au <> new.profile_id then ' du planning de ' || nd_name(new.profile_id) else '' end || ' : ' || corps);
    perform nd_notify_others(new.household_id, au, '⚡ ' || case when au <> new.profile_id then 'Ton planning' else nd_name(new.profile_id) end || ' · ' || new.label,
      corps || case when au <> new.profile_id then ' · modifié par ' || nd_name(au) else '' end, array['clock'], 4);
    return new;
  end if;
  quand := case when new.on_date is not null then nd_quand(new.on_date::timestamp at time zone 'Europe/Paris', true)
                when new.weekdays @> array[1,2,3,4,5]::smallint[] and array_length(new.weekdays, 1) = 5 and coalesce(new.every_weeks, 1) = 1 then 'du lundi au vendredi'
                else 'chaque ' || (select string_agg((array['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'])[d + 1], ', ' order by (d + 6) % 7)
                                   from unnest(new.weekdays) d) end
           || case when coalesce(new.every_weeks, 1) = 2 then ', une semaine sur deux' when coalesce(new.every_weeks, 1) > 2 then ', toutes les ' || new.every_weeks || ' semaines' else '' end;
  insert into activity(household_id, actor_id, icon, text)
  values (new.household_id, au, '🕒', 'a ajouté ' || case when au = new.profile_id then 'à son planning' else 'au planning de ' || nd_name(new.profile_id) end || ' : ' || new.label || ' ' || quand || ', ' || heures);
  perform nd_notify_others(new.household_id, au, '🕒 ' || new.label,
    initcap(left(quand, 1)) || substr(quand, 2) || ', ' || heures
      || case when au = new.profile_id then ' · planning de ' || nd_name(new.profile_id) else ' · ajouté à ton planning par ' || nd_name(au) end, array['clock'], 2);
  return new;
end $$;

-- Fini ! 🎉
