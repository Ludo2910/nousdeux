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
