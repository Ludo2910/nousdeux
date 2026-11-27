-- =====================================================================
-- NousDeux 2.2 : agenda commun (ex. Google Agenda partagé)
-- Les événements d'un agenda marqué « commun » s'affichent en « Nous deux »
-- =====================================================================
alter table public.calendar_links  add column if not exists ics_shared boolean not null default false;
alter table public.external_events add column if not exists shared     boolean not null default false;
