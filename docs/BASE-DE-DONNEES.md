# Base de données (Supabase) — à lire AVANT toute migration

Projet Supabase : `kgqjgspxuhsoxrfzylqu`. Vraies données de Ludovic et Cécile : **prudence maximale**.

## Règles qui ne changent jamais
1. **Jamais** de `drop table`, `drop column`, `delete` ou `truncate`. On **ajoute** seulement (`add column`, nouvelle table).
2. Toute table a une colonne `household_id uuid` (le foyer). La sécurité (RLS) : une seule policy nommée `"foyer"` → `household_id = my_household()`.
3. **Chaque nouvelle table exige ces 3 choses** (sinon « permission denied » dans l'appli) :
```sql
create table public.ma_table (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
  -- … tes colonnes
);
alter table public.ma_table enable row level security;
drop policy if exists "foyer" on public.ma_table;
create policy "foyer" on public.ma_table for all using (household_id = public.my_household()) with check (household_id = public.my_household());
grant select, insert, update, delete on public.ma_table to authenticated;   -- ← OUBLI FRÉQUENT
alter publication supabase_realtime add table public.ma_table;             -- mise à jour en direct
```
   Puis ajoute le nom de la table dans la liste `TABLES` de `src/00-debut.js` et dans `schema.sql`.
4. Un nouveau fichier de migration = `supabase/migrations/AAAAMMJJHHMMSS_nom_court.sql` (heure UTC, plus récent que le dernier). Il doit être **rejouable sans erreur** (`if not exists`, `create or replace`, `drop policy if exists` avant `create policy`). Recopie son contenu à la fin de `supabase/schema.sql` (avant `-- Fini ! 🎉`).
5. Types : `every_weeks` est un `smallint` (les fonctions `nd_week_ok(smallint…)` l'attendent). Sur la table `households`, la clé s'appelle `id` (pas `household_id`).

Modèle réel à copier : `supabase/migrations/20261203120000_nuits.sql`.

## Comment appliquer une migration (au choix)
- **A. Robot GitHub (le plus sûr)** : `.github/workflows/deploy-supabase.yml` applique tout nouveau fichier de `supabase/migrations/` à chaque `git push`. Il demande 2 secrets **que Ludovic crée lui-même** dans GitHub → Settings → Secrets → Actions : `SUPABASE_ACCESS_TOKEN` et `SUPABASE_DB_PASSWORD`. Tant qu'ils ne sont pas créés, le robot échoue (c'est normal).
- **B. Éditeur SQL Supabase** : Ludovic ouvre `supabase.com` → projet → SQL Editor, colle le fichier, clique Run (valider l'avertissement « Potential issue »).
- **C. Outil MCP Supabase** (`apply_migration`, `execute_sql`) si ton agent en dispose : il se configure avec un jeton **créé et saisi par Ludovic**, jamais écrit dans un message ni dans un fichier du dépôt.

Après application, **vérifie toujours** (remplace `ma_table`) :
```sql
select (select count(*) from pg_policies where tablename='ma_table') as policies,
       has_table_privilege('authenticated','public.ma_table','select,insert,update,delete') as droits,
       (select count(*) from pg_publication_tables where pubname='supabase_realtime' and tablename='ma_table') as realtime;
-- attendu : 1 | true | 1
```
Puis relance `scripts/release.py … --db-ok`.

## Notifications (ne pas toucher sans accord)
Les notifications partent **depuis la base** : triggers `trg_*_added` → `nd_notify_others` → `pg_net` → service ntfy / Web Push. Le type de notification vient de `nd_kind(tags)` et la page ouverte au clic du tag `pg_<page>`. Tâches planifiées (`pg_cron`) : `nousdeux-agendas` (chaque minute, Google Agenda via la fonction `nousdeux-agenda`), `nousdeux-rappels` (chaque minute), `nousdeux-matin` (toutes les 5 min : récap du matin et du soir), `nousdeux-sante` (8h), `nousdeux-relances` (9h UTC).
**Pour tester, ne crée jamais de vraies lignes** (ça notifie Cécile) : utilise la démo ou supprime aussitôt.

## Tables et colonnes (générées depuis les migrations)
- **activity** : id (uuid), household_id (uuid), actor_id (uuid), icon (text), text (text), created_at (date+heure)
- **app_config** : key (text), value (text)
- **calendar_links** : profile_id (uuid), household_id (uuid), feed_token (text), ics_url (text), busy_only (oui/non), synced_at (date+heure), sync_error (text), event_count (nombre), ics_shared (oui/non)
- **checklist_items** : id (uuid), household_id (uuid), checklist_id (uuid), text (text), checked (oui/non), position (nombre), created_at (date+heure)
- **checklists** : id (uuid), household_id (uuid), name (text), icon (text), position (nombre), created_at (date+heure)
- **child_care** : id (uuid), household_id (uuid), child_id (uuid), kind (text), who (uuid), time_min (nombre), on_date (date), weekdays (liste), place (text), created_by (uuid), created_at (date+heure), every_weeks (nombre), anchor_date (date)
- **child_contacts** : id (uuid), household_id (uuid), child_id (uuid), name (text), role (text), phone (text), can_pickup (oui/non), notes (text), created_at (date+heure)
- **child_log** : id (uuid), household_id (uuid), child_id (uuid), kind (text), at (date+heure), end_at (date+heure), title (text), note (text), data (jsonb), created_by (uuid), created_at (date+heure)
- **children** : id (uuid), household_id (uuid), name (text), birth_date (date), emoji (text), color (text), allergies (text), health_notes (text), doctor (text), blood_type (text), sizes (jsonb), position (nombre), created_at (date+heure), photo (text)
- **event_colors** : id (uuid), household_id (uuid), key (text), label (text), color (text), created_by (uuid), created_at (date+heure), kind (text), who (text)
- **events** : id (uuid), household_id (uuid), title (text), start_at (date+heure), end_at (date+heure), all_day (oui/non), owner_id (uuid), location (text), notes (text), remind_minutes (nombre), reminded (oui/non), created_by (uuid), created_at (date+heure), countdown (oui/non), remind2_minutes (nombre), reminded2 (oui/non)
- **external_events** : id (uuid), household_id (uuid), profile_id (uuid), uid (text), title (text), start_at (date+heure), end_at (date+heure), all_day (oui/non), location (text), shared (oui/non)
- **health_docs** : id (uuid), household_id (uuid), profile_id (uuid), child_id (uuid), title (text), category (text), path (text), mime (text), size_bytes (nombre), doc_date (date), notes (text), created_by (uuid), created_at (date+heure)
- **health_items** : id (uuid), household_id (uuid), profile_id (uuid), child_id (uuid), kind (text), code (text), title (text), due_date (date), done_date (date), every_months (nombre), remind_days (nombre), notes (text), created_by (uuid), created_at (date+heure)
- **households** : id (uuid), name (text), invite_code (text), created_at (date+heure)
- **love_notes** : id (uuid), household_id (uuid), from_id (uuid), body (text), color (text), read_at (date+heure), created_at (date+heure), hidden (oui/non), photo (text)
- **night_duty** : id (uuid), household_id (uuid), mode (text), who (uuid), on_date (date), weekdays (liste), every_weeks (nombre), anchor_date (date), label (text), created_by (uuid), created_at (date+heure)
- **profiles** : id (uuid), household_id (uuid), display_name (text), color (text), ntfy_topic (text), morning_digest (oui/non), created_at (date+heure), ntfy_enabled (oui/non), notif_prefs (jsonb), quiet_night (oui/non), photo (text), birth_date (date), digest_time (time without time zone), digest_sent_on (date), evening_time (time without time zone), evening_sent_on (date), remind_default (nombre), remind2_default (nombre), weekly_recap (oui/non), weekly_time (time without time zone), weekly_sent_on (date)
- **push_subscriptions** : id (uuid), profile_id (uuid), household_id (uuid), endpoint (text), p256dh (text), auth (text), label (text), last_ok_at (date+heure), created_at (date+heure)
- **recipes** : id (uuid), household_id (uuid), title (text), category (text), photos (liste), servings (nombre), prep_min (nombre), cook_min (nombre), ingredients (text), steps (text), notes (text), source_url (text), favorite (oui/non), created_by (uuid), created_at (date+heure), updated_at (date+heure)
- **schedule_blocks** : id (uuid), household_id (uuid), profile_id (uuid), kind (text), label (text), away (oui/non), start_min (nombre), end_min (nombre), weekdays (liste), on_date (date), skip_dates (liste), created_at (date+heure), exception_of (uuid), cancelled (oui/non), note (text), every_weeks (nombre), anchor_date (date)
- **shopping_favorites** : id (uuid), household_id (uuid), name (text), icon (text), items (liste), position (nombre), created_at (date+heure)
- **shopping_items** : id (uuid), household_id (uuid), list_id (uuid), name (text), qty (text), category (text), checked (oui/non), created_by (uuid), created_at (date+heure)
- **shopping_lists** : id (uuid), household_id (uuid), name (text), icon (text), position (nombre), created_at (date+heure)
- **special_dates** : id (uuid), household_id (uuid), kind (text), title (text), month (nombre), day (nombre), year (nombre), remind_days (nombre), only_me (oui/non), created_by (uuid), created_at (date+heure)
- **task_notes** : id (uuid), household_id (uuid), task_id (uuid), text (text), created_by (uuid), created_at (date+heure)
- **tasks** : id (uuid), household_id (uuid), title (text), notes (text), assignee_id (uuid), due_at (date+heure), priority (nombre), recurrence (text), done (oui/non), done_at (date+heure), done_by (uuid), remind_sent (oui/non), created_by (uuid), created_at (date+heure), category (text), rec_interval (nombre), relance_at (date+heure)
- **vault_items** : id (uuid), household_id (uuid), category (text), title (text), content (text), expires_on (date), remind_days (nombre), created_by (uuid), created_at (date+heure)
- **wishes** : id (uuid), household_id (uuid), kind (text), title (text), notes (text), link (text), done (oui/non), private_to (uuid), created_by (uuid), created_at (date+heure)

Fonctions SQL utiles : `my_household()`, `nd_notify`, `nd_notify_others`, `nd_kind`, `nd_is_activity`, `nd_evkey`, `nd_night_who`, `nd_week_ok`, `nd_weekly_recap`, `recap_now`. Fonction web : `supabase/functions/nousdeux-agenda/index.ts` (lit l'iCal secret de Google Agenda).
