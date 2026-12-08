/* ------------------------------------------------------------------ */
/* Version 1.3 : mode hors ligne (file d'attente)                      */
/* ------------------------------------------------------------------ */
// Principe : chaque modification est d'abord notée dans un « carnet » sur le téléphone,
// affichée tout de suite, puis envoyée au serveur dès que le réseau est là.
const NET = { offline: false, pending: 0, flushing: false };
const isNetErr = (e) => !navigator.onLine || /fetch|network|load failed|timeout|abort|hors ligne/i.test(String(e?.message || e));

function updateNetBar() {
  let bar = document.getElementById("netbar");
  if (!bar) { bar = document.createElement("div"); bar.id = "netbar"; document.body.append(bar); }
  const n = NET.pending;
  let txt = "";
  if (NET.offline) txt = n ? `📴 Hors ligne · ${n} modification${n > 1 ? "s" : ""} en attente d'envoi` : "📴 Hors ligne · tu peux continuer, tout sera envoyé au retour du réseau";
  else if (n) txt = `🔄 Envoi de ${n} modification${n > 1 ? "s" : ""}…`;
  bar.textContent = txt;
  bar.className = txt ? (NET.offline ? "show off" : "show") : "";
}

function withOffline(b) {
  const w = Object.create(b);
  const key = (k) => (b.demo ? "demo-" : "") + k;
  let outbox = store.get(key("nousdeux-outbox"), []);
  const cache = store.get(key("nousdeux-offline-cache"), {});
  const saveBox = () => { store.set(key("nousdeux-outbox"), outbox); NET.pending = outbox.length; updateNetBar(); };
  const saveCache = () => store.set(key("nousdeux-offline-cache"), cache);
  const guard = () => { if (b.simOffline) throw new Error("Failed to fetch (hors ligne simulé)"); };
  let flushing = false;
  function setOnline(on) {
    if (NET.offline === !on) return;
    NET.offline = !on; updateNetBar();
    if (on && outbox.length) flush();
  }
  async function cached(name, fn) {
    try { guard(); const r = await fn(); cache[name] = r; saveCache(); setOnline(true); return r; }
    catch (e) { if (isNetErr(e) && name in cache) { setOnline(false); return structuredClone(cache[name]); } throw e; }
  }
  function applyPending(t, rows) {
    for (const op of outbox) {
      if (op.t !== t) continue;
      if (op.op === "insert") { if (!rows.some((r) => r.id === op.row.id)) rows.push({ ...op.local }); }
      else if (op.op === "update") rows = rows.map((r) => (r.id === op.id ? { ...r, ...op.patch } : r));
      else if (op.op === "remove") rows = rows.filter((r) => !op.ids.includes(r.id));
    }
    return rows;
  }
  async function flush() {
    if (flushing || !outbox.length) return;
    flushing = true; NET.flushing = true; updateNetBar();
    const touched = new Set();
    try {
      while (outbox.length) {
        const op = outbox[0];
        try {
          guard();
          if (op.op === "insert") await b.upsert(op.t, [op.row]);
          else if (op.op === "update") await b.update(op.t, op.id, op.patch);
          else await b.remove(op.t, op.ids);
          setOnline(true);
        } catch (e) {
          if (isNetErr(e)) { setOnline(false); break; }
          console.error(e);
          toast("⚠️ Une modification n'a pas pu être enregistrée :\n" + (e.message || e), "", 4500);
        }
        touched.add(op.t); outbox.shift(); saveBox();
      }
    } finally { flushing = false; NET.flushing = false; updateNetBar(); touched.forEach(emit); }
  }
  w.profile = () => cached("profile", () => b.profile());
  w.household = () => cached("household", () => b.household());
  w.members = () => cached("members", () => b.members());
  w.list = async (t) => {
    let rows;
    try { guard(); rows = await b.list(t); cache["t:" + t] = rows; saveCache(); setOnline(true); }
    catch (e) { if (!isNetErr(e)) throw e; setOnline(false); rows = structuredClone(cache["t:" + t] || []); }
    return applyPending(t, rows);
  };
  w.insert = async (t, row) => {
    row = { id: uid(), ...row };
    const local = { created_at: new Date().toISOString(), created_by: S.me?.id, ...row };
    outbox.push({ op: "insert", t, row, local }); saveBox(); emit(t); flush();
    return local;
  };
  w.update = async (t, id, patch) => {
    if (t === "profiles") return b.update(t, id, patch);
    outbox.push({ op: "update", t, id, patch }); saveBox(); emit(t); flush();
  };
  w.remove = async (t, ids) => { outbox.push({ op: "remove", t, ids: [].concat(ids) }); saveBox(); emit(t); flush(); };
  w.rpc = async (fn, args) => { guard(); return b.rpc(fn, args); };
  w.flush = flush;
  w.pendingCount = () => outbox.length;
  w.isSimOffline = () => !!b.simOffline;
  w.setSimOffline = (v) => { b.simOffline = v; if (!v) { setOnline(true); flush(); TABLES.forEach(emit); } else setOnline(false); };
  w.upsertDirect = (t, rows) => { guard(); return b.upsert(t, rows); };
  NET.pending = outbox.length;
  window.addEventListener("online", () => { setOnline(true); flush(); scheduleReload("all"); });
  window.addEventListener("offline", () => setOnline(false));
  setInterval(() => { if (outbox.length && navigator.onLine) flush(); }, 20000);
  setTimeout(() => { updateNetBar(); flush(); }, 500);
  return w;
}

