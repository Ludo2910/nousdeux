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
