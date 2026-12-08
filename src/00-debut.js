/* =====================================================================
   NousDeux — application d'organisation à deux
   Agenda commun · Tâches · Courses · Notifications ntfy
   ===================================================================== */
(() => {
"use strict";

const CFG = window.NOUSDEUX_CONFIG || {};
const DEMO = !(CFG.supabaseUrl && CFG.supabaseKey);
const BOTH_COLOR = "#9b6bff";
const COLORS = ["#4f7cff", "#ff5f8f", "#2fb67c", "#ff9f1c", "#9b6bff", "#00b5d8", "#e5484d", "#6b7086"];
const TABLES = ["events", "tasks", "shopping_lists", "shopping_items", "external_events", "vault_items", "wishes", "special_dates", "love_notes", "checklists", "checklist_items", "activity", "schedule_blocks", "shopping_favorites", "children", "child_care", "child_log", "child_contacts", "health_items", "health_docs", "recipes", "event_colors", "task_notes", "night_duty"];
const FN_NAME = "nousdeux-agenda";

