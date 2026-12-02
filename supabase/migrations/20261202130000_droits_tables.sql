-- =====================================================================
-- VERSION 4.15.1 : droits d'accès des nouvelles tables
--   (les règles RLS limitent déjà chaque foyer à ses propres données)
-- =====================================================================
grant select, insert, update, delete on public.task_notes, public.event_colors to authenticated;
grant execute on function public.recap_now() to authenticated;
