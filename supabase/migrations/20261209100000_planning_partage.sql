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
