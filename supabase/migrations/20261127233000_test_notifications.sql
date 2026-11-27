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
