/* ------------------------------------------------------------------ */
/* Version 3.6 : carnet de santé de toute la famille                    */
/* ------------------------------------------------------------------ */
// Calendrier des vaccinations (France, 2026) : [code, nom, âge en mois, détail]
const VACCINS = [
  ["hexa1", "DTCaP-Hib-Hépatite B (1re dose)", 2, "Diphtérie, tétanos, polio, coqueluche, Hib, hépatite B"], ["pneumo1", "Pneumocoque (1re dose)", 2, ""],
  ["rota", "Rotavirus", 2, "Recommandé, par la bouche (2 ou 3 doses selon le vaccin)"],
  ["menb1", "Méningocoque B (1re dose)", 3, ""],
  ["hexa2", "DTCaP-Hib-Hépatite B (2e dose)", 4, ""], ["pneumo2", "Pneumocoque (2e dose)", 4, ""],
  ["menb2", "Méningocoque B (2e dose)", 5, ""], ["acwy1", "Méningocoques ACWY (1re dose)", 6, ""],
  ["hexa3", "DTCaP-Hib-Hépatite B (rappel)", 11, ""], ["pneumo3", "Pneumocoque (rappel)", 11, ""],
  ["ror1", "ROR (1re dose)", 12, "Rougeole, oreillons, rubéole"], ["acwy2", "Méningocoques ACWY (rappel)", 12, ""], ["menb3", "Méningocoque B (rappel)", 12, ""],
  ["ror2", "ROR (2e dose)", 16, "Entre 16 et 18 mois"],
  ["dtcap6", "DTCaP (rappel 6 ans)", 72, "Diphtérie, tétanos, coqueluche, polio"],
  ["dtcap11", "dTcaP (rappel 11-13 ans)", 132, ""], ["hpv", "Papillomavirus HPV", 132, "2 doses entre 11 et 14 ans"], ["acwy11", "Méningocoques ACWY (ado)", 132, "Entre 11 et 14 ans"],
  ["dtcap25", "dTcaP (rappel 25 ans)", 300, "Avec la coqueluche"], ["dtcap45", "dTcaP (rappel 45 ans)", 540, ""], ["dtcap65", "dTcaP (rappel 65 ans)", 780, "Puis tous les 10 ans"],
  ["zona", "Zona (2 doses à 2 mois d'écart)", 780, "À partir de 65 ans"], ["pneumo65", "Pneumocoque (65 ans et +)", 780, "1 dose"], ["vrs", "VRS (bronchiolite de l'adulte)", 900, "À partir de 75 ans"],
];
const H_KIND = { vaccin: ["💉", "Vaccin"], rappel: ["🔔", "Rappel"], rdv: ["🩺", "Rendez-vous"], traitement: ["💊", "Traitement"] };
const DOC_CAT = { ordonnance: ["📄", "Ordonnance"], analyse: ["🧪", "Analyse / examen"], vaccin: ["💉", "Vaccination"], compte: ["📋", "Compte rendu"], carte: ["🪪", "Carte / mutuelle"], autre: ["📎", "Autre"] };
// Une personne de la famille : « p:<profil> » ou « c:<enfant> »
function healthPeople() {
  const me = S.me, other = S.partner;
  return [
    { key: "p:" + me.id, name: "Moi", full: me.display_name, birth: me.birth_date, av: avatar(me, 40), mine: true, profile_id: me.id },
    ...(other ? [{ key: "p:" + other.id, name: other.display_name, full: other.display_name, birth: other.birth_date, av: avatar(other, 40), profile_id: other.id }] : []),
    ...kids().map((k) => ({ key: "c:" + k.id, name: k.name, full: k.name, birth: k.birth_date, av: kidAv(k), child_id: k.id, kid: k })),
  ];
}
const hOwner = (pp) => (pp.child_id ? { child_id: pp.child_id, profile_id: null } : { profile_id: pp.profile_id, child_id: null });
const hOf = (pp, list) => (list || []).filter((x) => (pp.child_id ? x.child_id === pp.child_id : x.profile_id === pp.profile_id));
const dLong = (d) => new Date(d + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const daysTo = (d) => Math.round((new Date(d + "T12:00") - startOfDay(new Date())) / 86400000 - 0.5);
function addMonths(d, m) { const x = new Date(d + "T12:00"); x.setMonth(x.getMonth() + m); return ymd(x); }
function whenTxt(d) {
  const n = daysTo(d);
  if (n === 0) return "aujourd'hui"; if (n === 1) return "demain"; if (n === -1) return "hier";
  if (n < 0) return `en retard de ${-n} j`; if (n < 60) return `dans ${n} j`;
  const m = Math.round(n / 30.4); return m < 24 ? `dans ${m} mois` : `dans ${Math.round(m / 12)} ans`;
}

function viewHealth() {
  const people = healthPeople();
  const pp = people.find((x) => x.key === S.healthWho) || people[0];
  S.healthWho = pp.key;
  const items = hOf(pp, S.health_items);
  const todo = items.filter((x) => !x.done_date).sort((a, b) => String(a.due_date || "9999").localeCompare(String(b.due_date || "9999")));
  const done = items.filter((x) => x.done_date).sort((a, b) => b.done_date.localeCompare(a.done_date));
  const docs = hOf(pp, S.health_docs).sort((a, b) => String(b.doc_date || b.created_at).localeCompare(String(a.doc_date || a.created_at)));
  const q = normProd(S.healthQ || "");
  const docsF = q ? docs.filter((d) => normProd(d.title + " " + (d.notes || "") + " " + DOC_CAT[d.category]?.[1]).includes(q)) : docs;
  // calendrier vaccinal selon l'âge
  const doneCodes = new Map(items.filter((x) => x.code && x.done_date).map((x) => [x.code, x.done_date]));
  const plannedCodes = new Set(items.filter((x) => x.code && !x.done_date).map((x) => x.code));
  let cal = [];
  if (pp.birth) {
    var ageM = (() => { const b = new Date(pp.birth + "T12:00"), n = new Date(); return (n.getFullYear() - b.getFullYear()) * 12 + n.getMonth() - b.getMonth(); })();
    cal = VACCINS.map(([code, name, m, info]) => ({ code, name, info, due: addMonths(pp.birth, m), m, done: doneCodes.get(code), planned: plannedCodes.has(code) }))
      .filter((v) => (pp.child_id ? v.m <= 216 || v.m <= ageM + 12 : v.m >= 216 && v.m <= ageM + 240 && v.m >= ageM - 120));
  }
  const calOpen = cal.filter((v) => !v.done && !v.planned);
  const calShown = S.healthAllCal ? cal : cal.filter((v) => !v.done && !v.planned && daysTo(v.due) < 400).slice(0, 6);
  const itemRow = (x) => { const [ic] = H_KIND[x.kind] || H_KIND.rappel; const late = x.due_date && daysTo(x.due_date) < 0;
    return `<button class="row" data-hi="${x.id}"><span class="ci">${ic}</span><span class="main"><span class="title">${esc(x.title)}</span><span class="meta">${x.due_date ? `${dLong(x.due_date)}` : "Sans date"}${x.every_months ? ` · tous les ${x.every_months >= 12 && x.every_months % 12 === 0 ? (x.every_months / 12) + " an" + (x.every_months > 12 ? "s" : "") : x.every_months + " mois"}` : ""}${x.notes ? " · " + esc(x.notes) : ""}</span></span>${x.due_date ? `<span class="when ${late ? "late" : ""}">${whenTxt(x.due_date)}</span>` : ""}</button>`; };

  const html = `
    <div class="top"><div><h1>Santé</h1><div class="sub">Vaccins, rappels et documents de la famille</div></div><button class="icon-btn" id="h-add" title="Ajouter un rappel" aria-label="Ajouter un rappel">${icon("plus", 20)}</button></div>
    <div class="hpeople">${people.map((x) => `<button data-hp="${x.key}" class="${x.key === pp.key ? "on" : ""}">${x.av}<span>${esc(x.name)}</span></button>`).join("")}</div>

    <div class="sect"><h2>À venir</h2></div>
    <div class="card">${todo.length ? todo.map(itemRow).join("") : `<div class="empty">Aucun rappel. Ajoute un vaccin, un rendez-vous (dentiste, ophtalmo…) ou un traitement : vous serez prévenus quelques jours avant.</div>`}</div>
    <div class="care-btns"><button class="btn" data-hnew="rdv">🩺 Rendez-vous</button><button class="btn" data-hnew="rappel">🔔 Rappel</button></div>

    <div class="sect"><h2>Calendrier vaccinal</h2>${cal.length ? `<button class="link" id="cal-all">${S.healthAllCal ? "Réduire" : "Tout voir"}</button>` : ""}</div>
    ${!pp.birth ? `<div class="card"><div class="empty">${pp.child_id ? `Ajoute la date de naissance de ${esc(pp.name)} dans sa fiche (page Enfants) pour voir ses vaccins selon son âge.` : pp.mine ? `Indique ta date de naissance pour voir les rappels de vaccins de ton âge.<br><br><input type="date" id="h-birth"> <button class="btn small" id="h-birth-ok">Enregistrer</button>` : `${esc(pp.name)} peut indiquer sa date de naissance dans sa page Santé, depuis son téléphone.`}</div></div>`
      : `<div class="card">${calShown.length ? calShown.map((v) => { const n = daysTo(v.due); const st = v.done ? `<span class="vst ok">✓ fait le ${new Date(v.done + "T12:00").toLocaleDateString("fr-FR")}</span>` : v.planned ? `<span class="vst plan">programmé</span>` : n < -60 ? `<span class="vst late">à vérifier</span>` : n < 0 ? `<span class="vst late">en retard</span>` : `<span class="vst">${n < 60 ? "bientôt" : "à venir"}</span>`;
          return `<div class="row vrow"><span class="main"><span class="title">${esc(v.name)}</span><span class="meta">${v.m < 24 ? `${v.m} mois` : `${Math.round(v.m / 12)} ans`} · ${dLong(v.due)}${v.info ? " · " + esc(v.info) : ""}</span></span>${st}${!v.done ? `<span class="vbtns"><button class="mini-btn" data-vdone="${v.code}" title="Déjà fait">✓</button>${!v.planned ? `<button class="mini-btn" data-vplan="${v.code}" title="Me le rappeler">🔔</button>` : ""}</span>` : ""}</div>`; }).join("")
          : `<div class="empty">${calOpen.length ? "Rien dans les prochains mois." : "Tout est à jour 👍"}</div>`}</div>
        ${(() => { const past = cal.filter((v) => !v.done && !v.planned && daysTo(v.due) < -30); return past.length >= 2 ? `<button class="btn ghost" id="v-allpast">✓ Les ${past.length} vaccins passés sont déjà faits</button>` : ""; })()}
        <p class="hint">Repères du calendrier officiel des vaccinations 2026. « ✓ » note un vaccin déjà fait, « 🔔 » programme un rappel. Le médecin reste la référence, et le carnet de santé fait foi.</p>`}

    <div class="sect"><h2>Documents</h2><button class="link" id="doc-add">＋ Ajouter</button></div>
    ${docs.length > 4 ? `<input id="h-q" type="search" placeholder="Rechercher un document…" value="${esc(S.healthQ || "")}" style="margin-bottom:8px">` : ""}
    <div class="card">${docsF.length ? docsF.map((d) => `<button class="row" data-doc="${d.id}"><span class="ci">${(DOC_CAT[d.category] || DOC_CAT.autre)[0]}</span><span class="main"><span class="title">${esc(d.title)}</span><span class="meta">${(DOC_CAT[d.category] || DOC_CAT.autre)[1]}${d.doc_date ? " · " + new Date(d.doc_date + "T12:00").toLocaleDateString("fr-FR") : ""}${d.mime === "application/pdf" ? " · PDF" : ""}</span></span><span class="chev">›</span></button>`).join("") : `<div class="empty">${q ? "Aucun document trouvé." : "Ordonnances, analyses, carnet de vaccination, carte de mutuelle… Prends-les en photo ou ajoute un PDF : ils seront toujours sous la main."}</div>`}</div>

    ${done.length ? `<div class="sect"><h2>Historique</h2></div><div class="card">${done.slice(0, S.healthAllDone ? 200 : 5).map((x) => `<button class="row" data-hi="${x.id}"><span class="ci">${(H_KIND[x.kind] || H_KIND.rappel)[0]}</span><span class="main"><span class="title">${esc(x.title)}</span><span class="meta">Fait le ${dLong(x.done_date)}${x.notes ? " · " + esc(x.notes) : ""}</span></span></button>`).join("")}${done.length > 5 && !S.healthAllDone ? `<button class="row more" id="done-all">Voir les ${done.length}</button>` : ""}</div>` : ""}`;

  return {
    html,
    fab: () => healthItemSheet(pp, null, { kind: "rdv" }),
    mount(root) {
      $$("[data-hp]", root).forEach((b) => (b.onclick = () => { S.healthWho = b.dataset.hp; S.healthQ = ""; render(); }));
      $("#h-add", root).onclick = () => healthItemSheet(pp, null, { kind: "rdv" });
      $$("[data-hnew]", root).forEach((b) => (b.onclick = () => healthItemSheet(pp, null, { kind: b.dataset.hnew })));
      $$("[data-hi]", root).forEach((b) => (b.onclick = () => healthItemSheet(pp, S.health_items.find((x) => x.id === b.dataset.hi))));
      $("#cal-all", root)?.addEventListener("click", () => { S.healthAllCal = !S.healthAllCal; render(); });
      $("#v-allpast", root)?.addEventListener("click", async () => {
        const past = cal.filter((v) => !v.done && !v.planned && daysTo(v.due) < -30);
        if (!confirm(`Noter ces ${past.length} vaccins comme faits (à la date prévue) ? Tu pourras corriger chaque date ensuite.`)) return;
        for (const v of past) await api.insert("health_items", { household_id: S.household.id, ...hOwner(pp), kind: "vaccin", code: v.code, title: v.name, due_date: v.due, done_date: v.due, remind_days: 7, every_months: null, notes: null });
        toast(`✓ ${past.length} vaccins notés`);
      });
      $("#done-all", root)?.addEventListener("click", () => { S.healthAllDone = true; render(); });
      $$("[data-vdone]", root).forEach((b) => (b.onclick = () => { const v = VACCINS.find((x) => x[0] === b.dataset.vdone); healthItemSheet(pp, null, { kind: "vaccin", code: v[0], title: v[1], done: true, due: addMonths(pp.birth, v[2]) }); }));
      $$("[data-vplan]", root).forEach((b) => (b.onclick = () => { const v = VACCINS.find((x) => x[0] === b.dataset.vplan); const due = addMonths(pp.birth, v[2]); healthItemSheet(pp, null, { kind: "vaccin", code: v[0], title: v[1], due: daysTo(due) < 0 ? ymd(addDays(new Date(), 14)) : due }); }));
      $("#h-birth-ok", root)?.addEventListener("click", async () => {
        const v = $("#h-birth", root).value; if (!v) return toast("Choisis ta date de naissance");
        await safe(() => api.updateProfile({ birth_date: v }), "Enregistré"); S.me = { ...S.me, birth_date: v }; S.members = S.members.map((m) => (m.id === S.me.id ? S.me : m)); render();
      });
      $("#doc-add", root).onclick = () => healthDocSheet(pp, null);
      $$("[data-doc]", root).forEach((b) => (b.onclick = () => healthDocSheet(pp, S.health_docs.find((d) => d.id === b.dataset.doc))));
      const hq = $("#h-q", root); if (hq) { hq.oninput = () => { S.healthQ = hq.value; const pos = hq.selectionStart; render(); const n = $("#h-q"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }; }
    },
  };
}

/* Rappel / vaccin / rendez-vous */
function healthItemSheet(pp, x, preset = {}) {
  const kind = x?.kind || preset.kind || "rappel";
  const EVERY = [[0, "Une seule fois"], [6, "Tous les 6 mois"], [12, "Tous les ans"], [24, "Tous les 2 ans"], [36, "Tous les 3 ans"], [60, "Tous les 5 ans"], [120, "Tous les 10 ans"]];
  const BEFORE = [[0, "Le jour même"], [1, "La veille"], [3, "3 jours avant"], [7, "1 semaine avant"], [14, "2 semaines avant"], [30, "1 mois avant"]];
  const sugg = { rdv: ["Dentiste", "Médecin traitant", "Pédiatre", "Ophtalmologue", "Gynécologue", "Dermatologue", "Kiné", "Bilan sanguin"], rappel: ["Renouveler l'ordonnance", "Lunettes", "Détartrage", "Prise de sang", "Certificat médical sport"], traitement: ["Antibiotique", "Vitamine D", "Fer"], vaccin: ["Grippe", "Covid-19", "Rappel tétanos"] }[kind] || [];
  const done = x?.done_date || (preset.done ? ymd(new Date()) : "");
  openSheet(`<h3>${x ? "Modifier" : `${H_KIND[kind][0]} Nouveau ${H_KIND[kind][1].toLowerCase()}`} · ${esc(pp.full)}</h3>
    ${segHTML("hk", Object.entries(H_KIND).map(([k, [i, l]]) => [k, `${i} ${l}`]), kind)}
    <label class="f">Quoi ?</label><input id="hi-title" value="${esc(x?.title || preset.title || "")}" placeholder="Ex : Dentiste, rappel tétanos…">
    ${!x && !preset.title ? `<div class="suggest" id="hi-sugg">${sugg.map((s) => `<button type="button" data-s="${esc(s)}">${esc(s)}</button>`).join("")}</div>` : ""}
    <label class="f">Date prévue</label><input id="hi-due" type="date" value="${esc(x?.due_date || preset.due || "")}">
    <label class="f">Prévenir</label><select id="hi-before">${BEFORE.map(([v, l]) => `<option value="${v}" ${v === (x?.remind_days ?? 7) ? "selected" : ""}>${l}</option>`).join("")}</select>
    <label class="f">Répéter</label><select id="hi-every">${EVERY.map(([v, l]) => `<option value="${v}" ${v === (x?.every_months || 0) ? "selected" : ""}>${l}</option>`).join("")}</select>
    <label class="f">Note (facultatif)</label><input id="hi-notes" value="${esc(x?.notes || "")}" placeholder="Dr Morel, 02 99 … , à jeun…">
    <label class="switch nrow"><span>Déjà fait${done ? "" : ""}</span><input type="checkbox" id="hi-done" ${done ? "checked" : ""}></label>
    <input id="hi-done-date" type="date" value="${esc(done || ymd(new Date()))}" ${done ? "" : "hidden"}>
    ${!x ? `<label class="switch nrow"><span>Ajouter aussi à l'agenda<br><small class="hint">Avec un rappel la veille</small></span><input type="checkbox" id="hi-cal" ${kind === "rdv" ? "checked" : ""}></label>
      <input id="hi-time" type="time" value="09:00" ${kind === "rdv" ? "" : "hidden"}>` : ""}
    <p class="hint">${pp.child_id ? "Vous serez prévenus tous les deux." : pp.mine ? "Tu seras prévenu(e) sur ton téléphone." : `${esc(pp.full)} sera prévenu(e) sur son téléphone.`}</p>
    <button class="btn" id="hi-save">${x ? "Enregistrer" : "Ajouter"}</button>
    ${x && !x.done_date ? `<button class="btn ghost" id="hi-mark">✓ C'est fait aujourd'hui</button>` : ""}
    ${x ? `<button class="btn danger" id="hi-del">Supprimer</button>` : ""}`, (r) => {
    bindSegs(r);
    $$("#hi-sugg [data-s]", r).forEach((b) => (b.onclick = () => ($("#hi-title", r).value = b.dataset.s)));
    $("#hi-done", r).onchange = (e) => ($("#hi-done-date", r).hidden = !e.target.checked);
    $("#hi-cal", r)?.addEventListener("change", (e) => ($("#hi-time", r).hidden = !e.target.checked));
    const save = async (forceDone) => {
      const title = $("#hi-title", r).value.trim(); if (!title) return toast("Indique ce que c'est");
      const every = +$("#hi-every", r).value || null;
      const isDone = forceDone || $("#hi-done", r).checked;
      const row = { kind: segVal(r, "hk"), title, code: x?.code || preset.code || null, due_date: $("#hi-due", r).value || null, remind_days: +$("#hi-before", r).value, every_months: every,
        notes: $("#hi-notes", r).value.trim() || null, done_date: isDone ? (forceDone ? ymd(new Date()) : $("#hi-done-date", r).value || ymd(new Date())) : null };
      const toCal = $("#hi-cal", r)?.checked && row.due_date && !isDone, time = $("#hi-time", r)?.value || "09:00";
      closeSheet();
      if (x) await safe(() => api.update("health_items", x.id, row), forceDone ? "✓ Noté comme fait" : "Enregistré");
      else await safe(() => api.insert("health_items", { household_id: S.household.id, ...hOwner(pp), ...row }), isDone ? "✓ Noté" : "Rappel ajouté");
      // récurrent et fait → le suivant se programme tout seul
      if (isDone && every && !(x?.done_date)) {
        const next = addMonths(row.done_date, every);
        await safe(() => api.insert("health_items", { household_id: S.household.id, ...hOwner(pp), ...row, code: row.code, due_date: next, done_date: null }), `Prochain : ${dLong(next)}`);
      }
      if (toCal) {
        const ownerId = pp.child_id ? null : pp.profile_id;
        await safe(() => api.insert("events", { household_id: S.household.id, title: `${H_KIND[row.kind][0]} ${title}${pp.child_id || !pp.mine ? " — " + pp.full : ""}`, start_at: fromInputs(row.due_date, time), end_at: null, all_day: false, owner_id: ownerId, location: null, notes: row.notes, remind_minutes: 1440, reminded: false, countdown: false }));
      }
    };
    $("#hi-save", r).onclick = () => save(false);
    $("#hi-mark", r)?.addEventListener("click", () => save(true));
    $("#hi-del", r)?.addEventListener("click", async () => { if (!confirm("Supprimer ce rappel ?")) return; closeSheet(); await safe(() => api.remove("health_items", x.id), "Supprimé"); });
  });
}

/* Documents : photo (allégée) ou PDF */
function fileToUpload(file) {
  return new Promise((resolve) => {
    if (!file.type.startsWith("image/") || file.type === "image/heic" || file.type === "image/heif") return resolve({ blob: file, mime: file.type || "application/octet-stream", ext: (file.name.split(".").pop() || "bin").toLowerCase() });
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob((b) => resolve({ blob: b, mime: "image/jpeg", ext: "jpg" }), "image/jpeg", 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve({ blob: file, mime: file.type, ext: "jpg" }); };
    img.src = url;
  });
}
function healthDocSheet(pp, d) {
  let file = null;
  if (d) {
    openSheet(`<h3>${(DOC_CAT[d.category] || DOC_CAT.autre)[0]} ${esc(d.title)}</h3>
      <p class="hint" style="margin-top:0">${esc(pp.full)} · ${(DOC_CAT[d.category] || DOC_CAT.autre)[1]}${d.doc_date ? " · " + dLong(d.doc_date) : ""}${d.size_bytes ? " · " + Math.max(1, Math.round(d.size_bytes / 1024)) + " Ko" : ""}</p>
      ${d.notes ? `<p>${esc(d.notes)}</p>` : ""}
      ${d.mime?.startsWith("image/") ? `<img class="doc-prev" data-photo="${esc(d.path)}" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">` : ""}
      <button class="btn" id="d-open">Ouvrir${d.mime === "application/pdf" ? " le PDF" : " en grand"}</button>
      <button class="btn ghost" id="d-share">Partager / enregistrer sur le téléphone</button>
      <button class="btn danger" id="d-del">Supprimer le document</button>`, (r) => {
      loadPhotos(r);
      const url = async () => { if (!PHOTO_URL.has(d.path)) Object.entries(await api.photoUrls([d.path])).forEach(([p, u]) => PHOTO_URL.set(p, u)); return PHOTO_URL.get(d.path); };
      $("#d-open", r).onclick = async () => { const w = window.open("", "_blank"); try { const u = await url(); if (w) w.location = u; else location.href = u; } catch { w?.close(); toast("Impossible d'ouvrir le document"); } };
      $("#d-share", r).onclick = async () => {
        try {
          const blob = await (await fetch(await url())).blob();
          const f = new File([blob], `${d.title.replace(/[^\p{L}\p{N} _-]/gu, "")}.${d.mime === "application/pdf" ? "pdf" : "jpg"}`, { type: d.mime || blob.type });
          if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: d.title });
          else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }
        } catch (e) { if (e?.name !== "AbortError") toast("Impossible de partager"); }
      };
      $("#d-del", r).onclick = async () => { if (!confirm("Supprimer ce document ?")) return; closeSheet(); await safe(() => api.remove("health_docs", d.id), "Document supprimé"); api.removePhoto(d.path).catch(() => {}); };
    });
    return;
  }
  openSheet(`<h3>Nouveau document · ${esc(pp.full)}</h3>
    <div class="doc-pick"><button type="button" class="btn ghost" id="d-pick">📷 Photo ou 📄 PDF</button><span id="d-file" class="hint">Aucun fichier choisi</span></div>
    <label class="f">Titre</label><input id="d-title" placeholder="Ex : Ordonnance pédiatre, Prise de sang mars…">
    <label class="f">Catégorie</label><select id="d-cat">${Object.entries(DOC_CAT).map(([k, [i, l]]) => `<option value="${k}">${i} ${l}</option>`).join("")}</select>
    <label class="f">Date du document</label><input id="d-date" type="date" value="${ymd(new Date())}">
    <label class="f">Note (facultatif)</label><input id="d-notes" placeholder="Médecin, posologie…">
    <button class="btn" id="d-save">Enregistrer</button>
    <p class="hint">Rangé dans votre classeur privé : seuls vous deux y avez accès.</p>`, (r) => {
    $("#d-pick", r).onclick = () => {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*,application/pdf"; inp.style.display = "none"; document.body.appendChild(inp);
      inp.onchange = () => { file = inp.files?.[0] || null; inp.remove(); if (!file) return; $("#d-file", r).textContent = `${file.name} · ${Math.max(1, Math.round(file.size / 1024))} Ko`; if (!$("#d-title", r).value) $("#d-title", r).value = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 60); };
      inp.click();
    };
    $("#d-save", r).onclick = async () => {
      if (!file) return toast("Choisis d'abord une photo ou un PDF");
      const title = $("#d-title", r).value.trim() || "Document";
      if (file.size > 25 * 1048576) return toast("Fichier trop lourd (25 Mo maximum)");
      const btn = $("#d-save", r); btn.disabled = true; btn.textContent = "Envoi…";
      try {
        const up = await fileToUpload(file);
        if (up.blob.size > 10 * 1048576) { btn.disabled = false; btn.textContent = "Enregistrer"; return toast("Fichier trop lourd (10 Mo maximum après compression)"); }
        const path = await api.uploadDoc(up.blob, up.mime, up.ext);
        const row = { household_id: S.household.id, ...hOwner(pp), title, category: $("#d-cat", r).value, path, mime: up.mime, size_bytes: up.blob.size, doc_date: $("#d-date", r).value || null, notes: $("#d-notes", r).value.trim() || null };
        closeSheet();
        await safe(() => api.insert("health_docs", row), "📎 Document enregistré");
      } catch (e) { btn.disabled = false; btn.textContent = "Enregistrer"; toast("Le document n'est pas parti : " + (e.message || "erreur"), "err", 4000); }
    };
  });
}

