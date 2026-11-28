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

