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
