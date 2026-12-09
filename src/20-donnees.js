/* ------------------------------------------------------------------ */
/* Couche de données : Supabase (réel) ou localStorage (démo)          */
/* ------------------------------------------------------------------ */
const listeners = new Set();
const emit = (table) => listeners.forEach((fn) => fn(table));

function makeDemoBackend() {
  const KEY = "nousdeux-demo-v1";
  const H = "demo-foyer";
  const A = "demo-ludovic", B = "demo-elle";
  const iso = (dayOffset, h, m = 0) => { const d = addDays(new Date(), dayOffset); d.setHours(h, m, 0, 0); return d.toISOString(); };
  function seed() {
    const L1 = uid(), L2 = uid(), L3 = uid();
    const item = (list, name, qty, checked = false, by = B) => ({ id: uid(), household_id: H, list_id: list, name, qty, category: guessRayon(name), checked, created_by: by, created_at: new Date().toISOString() });
    return {
      me: A,
      households: [{ id: H, name: "Chez nous", invite_code: "DEMO42" }],
      profiles: [
        { id: A, household_id: H, display_name: "Ludovic", color: "#4f7cff", ntfy_topic: "nousdeux-demo-ludovic", morning_digest: true },
        { id: B, household_id: H, display_name: "Elle", color: "#ff5f8f", ntfy_topic: "nousdeux-demo-elle", morning_digest: true },
      ],
      events: [
        { id: uid(), household_id: H, title: "Rendez-vous banque (prêt maison)", start_at: iso(0, 17, 30), end_at: iso(0, 18, 30), all_day: false, owner_id: null, location: "Crédit Agricole", notes: "", remind_minutes: 60, created_by: A },
        { id: uid(), household_id: H, title: "Dentiste", start_at: iso(1, 9, 15), end_at: null, all_day: false, owner_id: B, location: "", notes: "", remind_minutes: 30, created_by: B },
        { id: uid(), household_id: H, title: "Repas chez les parents", start_at: iso(2, 12, 0), end_at: null, all_day: false, owner_id: null, location: "", notes: "Apporter le dessert", remind_minutes: null, created_by: B },
        { id: uid(), household_id: H, title: "Conseil de classe 3A", start_at: iso(4, 18, 0), end_at: null, all_day: false, owner_id: A, location: "Collège", notes: "", remind_minutes: 60, created_by: A },
        { id: uid(), household_id: H, title: "Week-end à la mer", start_at: iso(8, 0, 0), end_at: null, all_day: true, owner_id: null, location: "Saint-Hilaire-de-Riez", notes: "", remind_minutes: null, created_by: A },
      ],
      tasks: [
        { id: uid(), household_id: H, title: "Sortir les poubelles", notes: "", assignee_id: A, due_at: iso(0, 20, 0), priority: 1, recurrence: "weekly", done: false, created_by: B },
        { id: uid(), household_id: H, title: "Appeler le notaire", notes: "Pour le compromis", assignee_id: B, due_at: iso(-1, 23, 59), priority: 2, recurrence: "none", done: false, created_by: A },
        { id: uid(), household_id: H, title: "Choisir le carrelage de la salle de bain", notes: "", assignee_id: null, due_at: iso(3, 23, 59), priority: 1, recurrence: "none", done: false, created_by: A },
        { id: uid(), household_id: H, title: "Payer la cantine", notes: "", assignee_id: A, due_at: null, priority: 0, recurrence: "none", done: false, created_by: B },
        { id: uid(), household_id: H, title: "Réserver le restaurant", notes: "", assignee_id: B, due_at: null, priority: 1, recurrence: "none", done: true, done_at: new Date().toISOString(), created_by: A },
      ],
      shopping_lists: [
        { id: L1, household_id: H, name: "Supermarché", icon: "🛒", position: 0 },
        { id: L2, household_id: H, name: "Bricolage", icon: "🔧", position: 1 },
        { id: L3, household_id: H, name: "Pharmacie", icon: "💊", position: 2 },
      ],
      shopping_items: [
        item(L1, "Lait", "2 L"), item(L1, "Baguette", "2", false, A), item(L1, "Tomates", "1 kg"), item(L1, "Yaourts", null),
        item(L1, "Café", null, true, A), item(L1, "Lessive", null), item(L1, "Poulet", null, false, A),
        item(L2, "Vis à bois 4x40", "1 boîte", false, A), item(L2, "Joint silicone", null, false, A),
        item(L3, "Doliprane", null),
      ],
      external_events: demoExternal(),
      calendar_links: {},
      ...demoV12(),
    };
  }
  function demoExternal() {
    const ext = (who, title, d, h, m, dur, loc) => ({ id: uid(), household_id: H, profile_id: who, uid: uid(), title, start_at: iso(d, h, m), end_at: iso(d, h + dur, m), all_day: false, location: loc || null });
    return [
      ext(B, "Yoga", 0, 19, 0, 1, "Salle des fêtes"),
      ext(A, "Entraînement foot", 1, 18, 30, 2, "Stade"),
      ext(B, "Réunion d'équipe", 3, 14, 0, 1),
      ext(A, "Contrôle technique voiture", 5, 10, 0, 1, "Garage"),
    ];
  }
  function demoV12() {
    const today = new Date();
    const inDays = (n) => addDays(today, n);
    const dt = (n) => ymd(inDays(n));
    return {
      vault_items: [
        { id: uid(), household_id: H, category: "wifi", title: "Wifi maison", content: "Réseau : Livebox-NousDeux\nMot de passe : soleil-vendee-2026", expires_on: null, remind_days: 30, created_by: A },
        { id: uid(), household_id: H, category: "contact", title: "Plombier — M. Durand", content: "06 12 34 56 78\nIntervient le samedi matin", expires_on: null, remind_days: 30, created_by: B },
        { id: uid(), household_id: H, category: "document", title: "Carte d'identité de Ludovic", content: "À renouveler en mairie (prendre RDV)", expires_on: dt(25), remind_days: 30, created_by: A },
        { id: uid(), household_id: H, category: "contrat", title: "Assurance habitation", content: "MAIF — échéance annuelle", expires_on: dt(80), remind_days: 30, created_by: B },
        { id: uid(), household_id: H, category: "garantie", title: "Lave-linge (garantie 2 ans)", content: "Acheté chez Boulanger, facture dans le classeur bleu", expires_on: dt(200), remind_days: 30, created_by: A },
      ],
      wishes: [
        { id: uid(), household_id: H, kind: "resto", title: "Le Bistrot du port", notes: "Réserver une table en terrasse", link: null, done: false, private_to: null, created_by: B },
        { id: uid(), household_id: H, kind: "weekend", title: "Week-end à l'île d'Yeu", notes: "", link: null, done: false, private_to: null, created_by: A },
        { id: uid(), household_id: H, kind: "film", title: "Le film dont tout le monde parle", notes: "", link: null, done: false, private_to: null, created_by: B },
        { id: uid(), household_id: H, kind: "sortie", title: "Balade vélo sur la côte", notes: "Sion → Saint-Gilles", link: null, done: true, private_to: null, created_by: A },
        { id: uid(), household_id: H, kind: "cadeau", title: "Bracelet qu'elle a regardé en vitrine", notes: "Bijouterie rue principale", link: null, done: false, private_to: A, created_by: A },
      ],
      special_dates: [
        { id: uid(), household_id: H, kind: "anniv", title: "Anniversaire d'Elle", month: inDays(9).getMonth() + 1, day: inDays(9).getDate(), year: 1995, remind_days: 7, only_me: true, created_by: A },
        { id: uid(), household_id: H, kind: "mariage", title: "Anniversaire de mariage", month: 6, day: 14, year: 2022, remind_days: 14, only_me: false, created_by: B },
        { id: uid(), household_id: H, kind: "fete", title: "Saint-Valentin", month: 2, day: 14, year: null, remind_days: 7, only_me: false, created_by: A },
        { id: uid(), household_id: H, kind: "anniv", title: "Anniversaire de Ludovic", month: 11, day: 3, year: 1996, remind_days: 7, only_me: false, created_by: B },
      ],
      love_notes: [
        { id: uid(), household_id: H, from_id: B, body: "Pense à prendre le pain en rentrant 🥖 Et bonne journée ❤️", color: "#ffe58f", read_at: null, created_at: new Date(Date.now() - 3600e3).toISOString() },
        { id: uid(), household_id: H, from_id: A, body: "Merci pour le repas d'hier soir, c'était top 😋", color: "#b7eb8f", read_at: new Date().toISOString(), created_at: new Date(Date.now() - 26 * 3600e3).toISOString() },
      ],
    };
  }
  let db = store.get(KEY, null) || seed();
  db.external_events ||= demoExternal();
  db.calendar_links ||= {};
  { const v = demoV12(); for (const k of Object.keys(v)) db[k] ||= v[k]; }
  if (!db.activity) {
    const hAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
    db.activity = [
      { id: uid(), household_id: H, actor_id: B, icon: "🛒", text: "a ajouté « Tomates » aux courses", created_at: hAgo(2) },
      { id: uid(), household_id: H, actor_id: B, icon: "💌", text: "a écrit un petit mot", created_at: hAgo(1) },
      { id: uid(), household_id: H, actor_id: A, icon: "✅", text: "a terminé « Réserver le restaurant »", created_at: hAgo(5) },
      { id: uid(), household_id: H, actor_id: B, icon: "🚗", text: "a envoyé : « Je pars, j'arrive vers 18h10 »", created_at: hAgo(20) },
      { id: uid(), household_id: H, actor_id: B, icon: "📅", text: "a ajouté « Dentiste » à l'agenda", created_at: hAgo(26) },
    ];
    const we = db.events.find((e) => e.title === "Week-end à la mer"); if (we) { we.countdown = true; we.title = "🏖️ Week-end à la mer"; }
  }
  if (!db.schedule_blocks) {
    const blk = (who, kind, label, s0, e0, weekdays, away = true) => ({ id: uid(), household_id: H, profile_id: who, kind, label, away, start_min: s0, end_min: e0, weekdays, on_date: null, skip_dates: [], created_at: new Date().toISOString() });
    db.schedule_blocks = [
      blk(A, "trajet", "Trajet", 7 * 60 + 30, 7 * 60 + 45, [1, 2, 3, 4, 5]),
      blk(A, "travail", "Collège", 7 * 60 + 45, 12 * 60, [1, 2, 4, 5]),
      blk(A, "travail", "Collège", 13 * 60 + 30, 17 * 60 + 30, [1, 2, 4, 5]),
      blk(A, "travail", "Collège", 7 * 60 + 45, 12 * 60 + 30, [3]),
      blk(A, "sport", "Foot", 18 * 60 + 30, 20 * 60 + 30, [2]),
      blk(B, "trajet", "Trajet", 8 * 60 + 30, 9 * 60, [1, 2, 4, 5]),
      blk(B, "travail", "Bureau", 9 * 60, 17 * 60, [1, 2, 4, 5]),
      blk(B, "trajet", "Trajet", 17 * 60, 17 * 60 + 30, [1, 2, 4, 5]),
      blk(B, "teletravail", "Télétravail", 9 * 60, 17 * 60, [3], false),
      blk(B, "sport", "Yoga", 19 * 60, 20 * 60, [5]),
      blk(B, "courses", "Marché", 10 * 60, 11 * 60 + 30, [6]),
    ];
  }
  if (!db.children) {
    const K = uid(); db.children = [{ id: K, household_id: H, name: "Léo", birth_date: ymd(new Date(Date.now() - 670 * 86400000)), emoji: "👶", color: "#F59F00", allergies: null, doctor: "Dr Martin · 02 99 00 00 00", blood_type: null, health_notes: null, sizes: { vetements: "24 mois", pointure: "22", couches: "5" }, position: 0 }];
    db.child_care = [
      { id: uid(), household_id: H, child_id: K, kind: "depose", who: A, time_min: 510, on_date: null, weekdays: [1, 2, 4, 5], place: "Crèche" },
      { id: uid(), household_id: H, child_id: K, kind: "depose", who: B, time_min: 540, on_date: null, weekdays: [3], place: "Crèche" },
      { id: uid(), household_id: H, child_id: K, kind: "recupere", who: B, time_min: 1050, on_date: null, weekdays: [1, 2, 3, 4, 5], place: "Crèche" },
    ];
    const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString(); };
    db.child_log = [
      { id: uid(), household_id: H, child_id: K, kind: "repas", at: at(8, 0), title: "Biberon + tartine", data: {}, created_by: A },
      { id: uid(), household_id: H, child_id: K, kind: "couche", at: at(10, 15), data: {}, created_by: B },
      { id: uid(), household_id: H, child_id: K, kind: "souvenir", at: new Date(Date.now() - 40 * 86400000).toISOString(), title: "Premiers pas dans le salon", data: {}, created_by: B },
      { id: uid(), household_id: H, child_id: K, kind: "mesure", at: new Date(Date.now() - 60 * 86400000).toISOString(), data: { taille: 84, poids: 11.6 }, created_by: A },
    ];
    db.child_contacts = [{ id: uid(), household_id: H, child_id: null, name: "Crèche Les Lutins", role: "Crèche", phone: "02 99 11 22 33", can_pickup: false, notes: "Ouverte 7h30–18h30" }, { id: uid(), household_id: H, child_id: null, name: "Mamie Annie", role: "Grand-mère", phone: "06 12 34 56 78", can_pickup: true, notes: null }];
  }
  db.health_items ||= []; db.health_docs ||= [];
  db.recipes ||= [{ id: uid(), household_id: H, title: "Crêpes du dimanche", category: "dessert", photos: [], servings: 4, prep_min: 10, cook_min: 20, ingredients: "250 g de farine\n4 œufs\n50 cl de lait\n1 pincée de sel\n2 c. à soupe de sucre\n50 g de beurre fondu", steps: "Mettre la farine dans un saladier, creuser un puits\nAjouter les œufs, mélanger puis verser le lait petit à petit\nAjouter le sucre, le sel et le beurre fondu\nLaisser reposer 1 h\nCuire dans une poêle bien chaude", notes: "Un peu de fleur d'oranger, c'est encore meilleur", source_url: null, favorite: true, created_by: B }];
  if (!db.shopping_favorites) db.shopping_favorites = [
    { id: uid(), household_id: H, name: "Courses de la semaine", icon: "🛒", items: ["Lait", "Œufs", "2 Baguettes", "Yaourts", "Bananes", "Tomates", "Café", "Papier toilette"], position: 0 },
    { id: uid(), household_id: H, name: "Apéro", icon: "🍷", items: ["Chips", "Olives", "Saucisson", "Bière", "Houmous"], position: 1 },
  ];
  if (!db.checklists) {
    db.checklists = []; db.checklist_items = [];
    const [icon, name, items] = CHECK_PRESETS[0];
    const id = uid();
    db.checklists.push({ id, household_id: H, name, icon, position: 0 });
    items.forEach((text, i) => db.checklist_items.push({ id: uid(), household_id: H, checklist_id: id, text, checked: i < 3, position: i }));
  }
  if (!db.tasks.some((t) => t.category === "maison")) {
    db.tasks.push(
      { id: uid(), household_id: H, title: "Nettoyer les filtres de la VMC", notes: "", assignee_id: A, due_at: iso(12, 23, 59), priority: 1, recurrence: "monthly", rec_interval: 6, category: "maison", done: false, created_by: A },
      { id: uid(), household_id: H, title: "Détartrer la cafetière", notes: "", assignee_id: B, due_at: iso(4, 23, 59), priority: 0, recurrence: "monthly", rec_interval: 1, category: "maison", done: false, created_by: B },
    );
  }
  const save = () => store.set(KEY, db);
  save();
  window.addEventListener("storage", (e) => { if (e.key === KEY) { db = store.get(KEY, db); TABLES.forEach(emit); emit("profiles"); } });
  const name = (id) => db.profiles.find((p) => p.id === id)?.display_name || "Quelqu'un";
  const others = (author) => db.profiles.filter((p) => p.id !== author);
  const log = (icon, text, actor = db.me) => { (db.activity ||= []).push({ id: uid(), household_id: H, actor_id: actor, icon, text, created_at: new Date().toISOString() }); };
  const notify = (to, title, msg, kind) => {
    to = to.filter((p) => !kind || (p.notif_prefs || {})[kind] !== false);
    if (to.length) showBanner({ title, body: msg, kind: kind || "test", to: to.map((p) => p.display_name).join(" & ") });
  };

  return {
    demo: true,
    async session() { return { user: { id: db.me, email: "demo@nousdeux" } }; },
    async signIn() {}, async signUp() {}, async signOut() {},
    async profile() { return db.profiles.find((p) => p.id === db.me); },
    async household() { return db.households[0]; },
    async members() { return db.profiles.filter((p) => p.household_id === H); },
    async list(t) {
      let rows = structuredClone(db[t] || []);
      if (t === "wishes") rows = rows.filter((w) => !w.private_to || w.private_to === db.me);
      return rows;
    },
    async insert(t, row) {
      const r = { id: uid(), created_at: new Date().toISOString(), created_by: db.me, ...row };
      (db[t] ||= []).push(r);
      if (t === "shopping_items") log("🛒", `a ajouté « ${r.name} » aux courses`);
      if (t === "tasks") log("📝", `a créé la tâche « ${r.title} »${r.assignee_id == null ? " pour vous deux" : r.assignee_id !== db.me ? " pour " + name(r.assignee_id) : ""}`);
      if (t === "events") log("📅", `a ajouté « ${r.title} » à l'agenda`);
      if (t === "love_notes") log("💌", "a écrit un petit mot");
      if (t === "child_care") { const kid = db.children.find((c) => c.id === r.child_id)?.name || ""; notify(others(db.me), `${r.kind === "depose" ? "🎒" : "🚗"} ${r.who === db.me ? name(db.me) + (r.kind === "depose" ? " dépose " : " récupère ") : "Tu " + (r.kind === "depose" ? "déposes " : "récupères ")}${kid}`, `${r.on_date ? relDay(new Date(r.on_date + "T12:00")) : "Chaque semaine"} à ${minLabel(r.time_min)}${r.place ? " · " + r.place : ""}`, "enfants"); }
      if (t === "child_log" && r.kind === "medoc") notify(others(db.me), `💊 ${r.title || "Médicament"} donné à ${db.children.find((c) => c.id === r.child_id)?.name || ""}`, `À ${new Date(r.at).getHours()}h${pad(new Date(r.at).getMinutes())} par ${name(db.me)}`, "enfants");
      if (t === "wishes" && !r.private_to) log("💡", `a ajouté l'envie « ${r.title} »`);
      if (t === "vault_items") log("🗂️", `a ajouté « ${r.title} » au coffre`);
      if (t === "schedule_blocks") { const own = r.profile_id === db.me; log("🕒", `a ajouté ${own ? "à son planning" : "au planning de " + name(r.profile_id)} : ${r.label} ${minLabel(r.start_min)}–${minLabel(r.end_min)}`); notify(others(db.me), `🕒 ${r.label}`, `${minLabel(r.start_min)}–${minLabel(r.end_min)} · ${own ? "planning de " + name(db.me) : "ajouté à ton planning par " + name(db.me)}`, "planning"); }
      save(); emit(t); emit("activity");
      if (t === "shopping_items") notify(others(db.me), `🛒 ${r.name}${r.qty ? ` (${r.qty})` : ""}`, `Ajouté par ${name(db.me)}`, "courses");
      if (t === "events") notify(others(db.me), `📅 ${r.title}`, `Ajouté par ${name(db.me)}`, "agenda");
      if (t === "love_notes") notify(others(db.me), r.hidden ? `🔒 Un mot secret de ${name(db.me)}` : `💌 Un mot de ${name(db.me)}`, r.hidden ? "Ouvre NousDeux pour le découvrir 🤫" : r.body, "mots");
      if (t === "wishes" && !r.private_to) notify(others(db.me), `💡 ${r.title}`, `Une envie de ${name(db.me)}`, "envies");
      if (t === "tasks") {
        const to = r.assignee_id ? db.profiles.filter((p) => p.id === r.assignee_id && p.id !== db.me) : others(db.me);
        if (to.length) notify(to, `📝 ${r.title}`, r.assignee_id ? `${name(db.me)} te la confie` : `Tâche à deux, ajoutée par ${name(db.me)}`, "taches_confiees");
      }
      return r;
    },
    async update(t, id, patch) {
      const r = db[t].find((x) => x.id === id); if (!r) return;
      const wasDone = r.done, oldDoneAt = r.done_at;
      Object.assign(r, patch); save(); emit(t);
      if (t === "tasks" && ((r.done && !wasDone) || (!r.done && r.recurrence !== "none" && r.done_at && r.done_at !== oldDoneAt))) { log("✅", `a terminé « ${r.title} »`); save(); emit("activity"); }
      if (t === "tasks" && ((r.done && !wasDone) || (!r.done && r.recurrence !== "none" && r.done_at && r.done_at !== oldDoneAt)))
        notify(others(db.me), `✅ ${r.title}`, `Fait par ${name(db.me)}`, "taches_faites");
      if (t === "profiles") emit("profiles");
    },
    async remove(t, ids) { const set = new Set([].concat(ids)); db[t] = db[t].filter((x) => !set.has(x.id)); save(); emit(t); },
    async uploadPhoto(blob) { return await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }); },
    async photoUrls(paths) { return Object.fromEntries(paths.map((p) => [p, p])); },
    async removePhoto() {},
    async uploadDoc(blob) { return await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }); },
    async rpc(fn, args) {
      if (fn === "nudge_task") {
        const tk = db.tasks.find((x) => x.id === args.p_task);
        const to = tk.assignee_id ? db.profiles.filter((p) => p.id === tk.assignee_id) : others(db.me);
        notify(to, `👋 ${tk.title}`, `${name(db.me)} te le rappelle gentiment`, "relances");
      }
      if (fn === "send_quick") {
        log(args.p_icon, `a envoyé : « ${args.p_text} »`); save(); emit("activity");
        notify(others(db.me), args.p_icon === "🚗" ? `🚗 ${name(db.me)} est en route` : `${args.p_icon} ${name(db.me)}`, args.p_text, "rapides"); return;
      }
      if (fn === "nd_restore") {
        db[args.p_table] ||= [];
        for (const r of args.p_rows) { db[args.p_table] = db[args.p_table].filter((x) => x.id !== r.id); db[args.p_table].push(r); }
        save(); emit(args.p_table); return args.p_rows.length;
      }
      if (fn === "test_notification_partner") { if (!S.partner) throw new Error("Personne d'autre dans le foyer pour l'instant"); notify(others(db.me), `🧪 Test de ${name(db.me)}`, "Si tu lis ceci, les notifications marchent sur ton appareil 👍", "test"); return 1; }
      if (fn === "notif_diagnostic") return db.profiles.map((p) => ({ id: p.id, name: p.display_name, devices: p.id === db.me ? 1 : 0, labels: p.id === db.me ? "Démo" : null, last_ok: p.id === db.me ? new Date().toISOString() : null, ntfy: !!p.ntfy_topic }));
      if (fn === "test_notification") { const x = notifSample(args?.p_kind || "test", name(db.me)); notify(db.profiles.filter((p) => p.id === db.me), x.title, x.body, args?.p_kind || "test"); }
    },
    async updateProfile(patch) { await this.update("profiles", db.me, patch); },
    async updateHousehold(patch) { Object.assign(db.households[0], patch); save(); },
    switchUser() { db.me = db.me === A ? B : A; save(); },
    async upsert(t, rows) { for (const r of rows) { if ((db[t] ||= []).some((x) => x.id === r.id)) await this.update(t, r.id, r); else await this.insert(t, r); } },
    reset() { store.del(KEY); db = seed(); save(); },
    functionUrl: "https://demo.supabase.co/functions/v1/" + FN_NAME,
    async pingConnector() { return true; },
    async calendarLink() {
      db.calendar_links[db.me] ||= { profile_id: db.me, feed_token: "demo-" + db.me, ics_url: null, busy_only: false, ics_shared: false, synced_at: null, sync_error: null, event_count: null };
      save(); return { ...db.calendar_links[db.me] };
    },
    async saveCalendarLink(patch) { Object.assign(db.calendar_links[db.me], patch); save(); },
    async syncNow() {
      const l = db.calendar_links[db.me];
      if (!l.ics_url) { db.external_events = db.external_events.filter((e) => e.profile_id !== db.me); }
      else if (!/^(https?|webcal):\/\//i.test(l.ics_url)) { l.sync_error = "Ce lien ne ressemble pas à une adresse web (il doit commencer par https:// ou webcal://)."; }
      else {
        const mine = db.external_events.filter((e) => e.profile_id === db.me).length;
        db.external_events = db.external_events.filter((e) => e.profile_id !== db.me);
        db.external_events.push({ id: uid(), household_id: H, profile_id: db.me, uid: "demo-ext-" + db.me, shared: !!l.ics_shared, title: l.ics_shared ? "Repas chez mamie (agenda commun)" : l.busy_only ? "Occupé" : "Rendez-vous perso (démo)", start_at: iso(2, 11, 0), end_at: iso(2, 12, 0), all_day: false, location: null });
        l.sync_error = null; l.event_count = db.external_events.filter((e) => e.profile_id === db.me).length;
      }
      l.synced_at = new Date().toISOString(); save(); emit("external_events");
      return { ...l };
    },
    subscribe() {},
  };
}

async function makeSupabaseBackend() {
  const mod = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  const sb = mod.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
  let me = null, hh = null, channel = null;
  const chk = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  return {
    demo: false, sb,
    async session() { const { data } = await sb.auth.getSession(); me = data.session?.user || null; return data.session; },
    async signIn(email, password) { chk(await sb.auth.signInWithPassword({ email, password })); },
    async signUp(email, password) {
      const data = chk(await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split("#")[0] } }));
      return data.session ? "ok" : "confirm";
    },
    async signOut() { await sb.auth.signOut(); },
    async profile() {
      const { data } = await sb.from("profiles").select("*").eq("id", me.id).maybeSingle();
      hh = data?.household_id || null; return data;
    },
    async household() { if (!hh) return null; return chk(await sb.from("households").select("*").eq("id", hh).single()); },
    async members() { return chk(await sb.from("profiles").select("*").eq("household_id", hh)); },
    async createHousehold(name, display, color) { chk(await sb.rpc("create_household", { p_name: name, p_display_name: display, p_color: color })); },
    async joinHousehold(code, display, color) { chk(await sb.rpc("join_household", { p_code: code, p_display_name: display, p_color: color })); },
    async list(t) { return chk(await sb.from(t).select("*").eq("household_id", hh)); },
    async insert(t, row) { return chk(await sb.from(t).insert(row).select().single()); },
    async upsert(t, rows) { chk(await sb.from(t).upsert(rows, { onConflict: "id" })); },
    async update(t, id, patch) { chk(await sb.from(t).update(patch).eq("id", id)); },
    async remove(t, ids) { chk(await sb.from(t).delete().in("id", [].concat(ids))); },
    async rpc(fn, args) { chk(await sb.rpc(fn, args || {})); },
    // v3.5 : photos (classeur privé « nousdeux », un dossier par foyer)
    async uploadPhoto(blob) {
      const path = `${hh}/${crypto.randomUUID()}.jpg`;
      chk(await sb.storage.from("nousdeux").upload(path, blob, { contentType: "image/jpeg", upsert: false }));
      return path;
    },
    async photoUrls(paths) {
      const { data, error } = await sb.storage.from("nousdeux").createSignedUrls(paths, 6 * 3600);
      if (error) throw error;
      return Object.fromEntries((data || []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
    },
    async removePhoto(path) { await sb.storage.from("nousdeux").remove([path]); },
    async uploadDoc(blob, mime, ext) {
      const path = `${hh}/docs/${crypto.randomUUID()}.${ext || "bin"}`;
      chk(await sb.storage.from("nousdeux").upload(path, blob, { contentType: mime, upsert: false }));
      return path;
    },
    functionUrl: CFG.supabaseUrl.replace(/\/+$/, "") + "/functions/v1/" + FN_NAME,
    async pingConnector() {
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
        const r = await fetch(this.functionUrl + "?ping=1", { signal: ctl.signal }); clearTimeout(t);
        return r.ok && (await r.json()).ok === true;
      } catch { return false; }
    },
    async calendarLink() { return chk(await sb.rpc("my_calendar_link")); },
    async saveCalendarLink(patch) { chk(await sb.from("calendar_links").update(patch).eq("profile_id", me.id)); },
    async syncNow(token) {
      const r = await fetch(this.functionUrl + "?sync=" + encodeURIComponent(token));
      if (!r.ok) throw new Error("Le connecteur ne répond pas (" + r.status + ")");
      return this.calendarLink();
    },
    async vapidKey() {
      let r;
      try { r = await fetch(this.functionUrl + "?vapid=1"); } catch { throw new Error("Pas de réseau"); }
      const j = r.ok ? await r.json().catch(() => ({})) : {};
      if (!j.publicKey) throw new Error("Le connecteur doit être mis à jour (version 1.5) : voir le guide, étape « Mise à jour vers la version 1.5 ».");
      return j.publicKey;
    },
    async savePushSub(endpoint, p256dh, auth, label) { chk(await sb.rpc("save_push_subscription", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_label: label })); },
    async deletePushSub(endpoint) { chk(await sb.from("push_subscriptions").delete().eq("endpoint", endpoint)); },
    async registerProject() {
      try { await sb.rpc("nd_register_project", { p_url: CFG.supabaseUrl.replace(/\/+$/, "") }); } catch { /* facultatif */ }
      // v2.1 : adresse de l'appli, pour les icônes et le clic des notifications ntfy
      try { if (location.protocol === "https:") await sb.rpc("nd_register_app", { p_url: location.origin + location.pathname.replace(/[^/]*$/, "") }); } catch { /* facultatif */ }
    },
    async updateProfile(patch) { chk(await sb.from("profiles").update(patch).eq("id", me.id)); },
    async updateHousehold(patch) { chk(await sb.from("households").update(patch).eq("id", hh)); },
    subscribe() {
      if (channel || !hh) return;
      channel = sb.channel("foyer-" + hh);
      for (const t of TABLES) {
        channel.on("postgres_changes", { event: "*", schema: "public", table: t, filter: `household_id=eq.${hh}` }, () => emit(t));
        // les suppressions ne peuvent pas être filtrées côté Supabase : on les écoute à part
        channel.on("postgres_changes", { event: "DELETE", schema: "public", table: t }, () => emit(t));
      }
      channel.on("postgres_changes", { event: "*", schema: "public", table: "profiles", filter: `household_id=eq.${hh}` }, () => emit("profiles"));
      channel.subscribe();
    },
  };
}

