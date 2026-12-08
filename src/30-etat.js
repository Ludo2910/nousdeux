/* ------------------------------------------------------------------ */
/* État de l'application                                               */
/* ------------------------------------------------------------------ */
let api;
const S = {
  me: null, partner: null, household: null, members: [],
  events: [], tasks: [], shopping_lists: [], shopping_items: [],
  taskFilter: "all", showDone: false,
  calMonth: startOfDay(new Date()), calSel: startOfDay(new Date()),
  listId: null,
};
const CACHE = "nousdeux-cache";

const personName = (id) => (id == null ? "Nous deux" : S.members.find((m) => m.id === id)?.display_name || "?");
const personColor = (id) => (id == null ? BOTH_COLOR : S.members.find((m) => m.id === id)?.color || "#999");
const isMine = (id) => id == null || id === S.me?.id;

async function loadAll() {
  const [members, ...rows] = await Promise.all([api.members(), ...TABLES.map((t) => api.list(t).catch((e) => (["shopping_favorites", "children", "child_care", "child_log", "child_contacts", "health_items", "health_docs", "recipes", "event_colors", "task_notes", "night_duty"].includes(t) ? [] : Promise.reject(e))))]);
  S.members = members;
  S.me = members.find((m) => m.id === S.me.id) || S.me;
  S.partner = members.find((m) => m.id !== S.me.id) || null;
  TABLES.forEach((t, i) => (S[t] = rows[i]));
  if (!S.shopping_lists.find((l) => l.id === S.listId)) S.listId = [...S.shopping_lists].sort((a, b) => a.position - b.position)[0]?.id || null;
  if (!api.demo) store.set(CACHE, { me: S.me, household: S.household, members: S.members, partner: S.partner, ...Object.fromEntries(TABLES.map((t) => [t, S[t]])) });
}
let reloadTimer = null;
function scheduleReload(table) {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(async () => {
    try {
      if (table === "profiles") { S.members = await api.members(); S.me = S.members.find((m) => m.id === S.me.id) || S.me; S.partner = S.members.find((m) => m.id !== S.me.id) || null; }
      else await loadAll();
      render();
    } catch (e) { console.warn(e); }
  }, 120);
}

