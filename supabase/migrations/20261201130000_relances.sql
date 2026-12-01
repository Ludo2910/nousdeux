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
