/* ------------------------------------------------------------------ */
/* Version 3.2 : Enfants                                                */
/* ------------------------------------------------------------------ */
const KID_EMOJI = ["👶", "🧒", "👦", "👧", "🐣", "🦁", "🐻", "🐰", "🦊", "🐼"];
const KID_COLORS = ["#F59F00", "#FF6B9D", "#4DABF7", "#51CF66", "#9775FA", "#FF8787", "#20C997"];
const KID_LOG = {
  repas: ["🍽️", "Repas"], sieste: ["😴", "Sieste"], couche: ["🧷", "Couche"], bain: ["🛁", "Bain"],
  medoc: ["💊", "Médicament"], temp: ["🌡️", "Température"], mesure: ["📏", "Mesure"], souvenir: ["✨", "Souvenir"], note: ["📝", "Note"],
};
const KID_NEEDS = ["Couches", "Lingettes bébé", "Lait infantile", "Compotes bébé", "Biscuits bébé", "Crème change", "Sérum phy", "Petits pots"];
const kids = () => [...(S.children || [])].sort((a, b) => a.position - b.position || String(a.created_at).localeCompare(String(b.created_at)));
const curKid = () => { const k = kids(); return k.find((c) => c.id === S.kidId) || k[0] || null; };
const khm = (d) => { d = new Date(d); return `${d.getHours()}h${pad(d.getMinutes())}`; };
function childAge(b) {
  if (!b) return "";
  const d = new Date(b + "T12:00"), n = new Date();
  let m = (n.getFullYear() - d.getFullYear()) * 12 + n.getMonth() - d.getMonth(); if (n.getDate() < d.getDate()) m--;
  if (m < 1) { const w = Math.floor((n - d) / 604800000); return w <= 0 ? "Nouveau-né" : `${w} semaine${w > 1 ? "s" : ""}`; }
  if (m < 24) return `${m} mois`;
  const y = Math.floor(m / 12), r = m % 12; return `${y} ans${r ? ` et ${r} mois` : ""}`;
}
function kidBirthdayIn(b) {
  if (!b) return null;
  const t = startOfDay(new Date()), d = new Date(b + "T00:00"); const nx = new Date(t.getFullYear(), d.getMonth(), d.getDate());
  if (nx < t) nx.setFullYear(nx.getFullYear() + 1);
  return Math.round((nx - t) / 86400000);
}
function ago(d) {
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  if (m < 1) return "à l'instant"; if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60), r = m % 60; return h < 24 ? `il y a ${h} h${r ? pad(r) : ""}` : `il y a ${Math.floor(h / 24)} j`;
}
// Qui dépose / récupère ce jour-là : le ponctuel remplace l'habituel
function careFor(kid, date, kind) {
  const d = ymd(date), dow = date.getDay();
  const rows = (S.child_care || []).filter((c) => c.child_id === kid.id && c.kind === kind);
  const rec = rows.filter((c) => !c.on_date && (c.weekdays || []).map(Number).includes(dow) && weekOk(c.every_weeks, c.anchor_date, date));
  return rows.find((c) => c.on_date === d) || rec.find((c) => (c.every_weeks || 1) > 1) || rec[0] || null;
}
const kidLogs = (kid) => (S.child_log || []).filter((l) => l.child_id === kid.id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
const careLine = (c, kind) => c ? `<b>${minLabel(c.time_min)}</b> · ${c.who === S.me.id ? "moi" : esc(personName(c.who))}${c.place ? ` · ${esc(c.place)}` : ""}` : `<span class="muted">personne de prévu</span>`;

/* Bloc de l'accueil : qui dépose, qui récupère */
function blockKids() {
  const list = kids(); if (!list.length) return "";
  const today = new Date();
  return `<div class="sect"><h2>Enfants</h2><a href="#enfants">Voir</a></div><div class="card kids-home">${list.map((k) => {
    const dep = careFor(k, today, "depose"), rec = careFor(k, today, "recupere");
    const sieste = kidLogs(k).find((l) => l.kind === "sieste" && !l.end_at && sameDay(new Date(l.at), today));
    return `<a class="kh" href="#enfants" data-kid-go="${k.id}">${kidAv(k)}
      <span class="kt"><b>${esc(k.name)}</b>${sieste ? ` <small class="pill">😴 sieste depuis ${khm(sieste.at)}</small>` : ""}
      <small>${dep ? `🎒 ${minLabel(dep.time_min)} ${dep.who === S.me.id ? "moi" : esc(personName(dep.who))}` : ""}${dep && rec ? " · " : ""}${rec ? `🚗 ${minLabel(rec.time_min)} ${rec.who === S.me.id ? "moi" : esc(personName(rec.who))}` : ""}${!dep && !rec ? "Rien de prévu aujourd'hui" : ""}</small></span></a>`;
  }).join("")}</div>`;
}
function bindKidsHome(root) {
  $$("[data-kid-go]", root).forEach((a) => a.addEventListener("click", () => { S.kidId = a.dataset.kidGo; }));
}

/* Page Enfants */
function viewKids() {
  const list = kids(), k = curKid();
  if (!k) return {
    html: `<div class="top"><h1>Enfants</h1></div>
      <div class="card kid-empty"><div class="big">👶</div><h2>Ajoute ton premier enfant</h2>
      <p class="hint">Qui le dépose et qui le récupère, son journal (repas, sieste, médicaments), sa santé, ses tailles, ses souvenirs et les contacts utiles. Tout est partagé, et l'autre est prévenu au bon moment.</p>
      <button class="btn" id="kid-add">Ajouter un enfant</button></div>`,
    mount: (root) => { $("#kid-add", root).onclick = () => kidSheet(null); },
  };
  S.kidDay = S.kidDay || 0;
  const day = startOfDay(new Date()); day.setDate(day.getDate() + S.kidDay);
  const dep = careFor(k, day, "depose"), rec = careFor(k, day, "recupere");
  const logs = kidLogs(k);
  const todayLogs = logs.filter((l) => sameDay(new Date(l.at), new Date()) && !["souvenir", "mesure"].includes(l.kind));
  const lastOf = (kind) => logs.find((l) => l.kind === kind);
  const sieste = logs.find((l) => l.kind === "sieste" && !l.end_at && Date.now() - new Date(l.at) < 8 * 3600000);
  const medoc = logs.find((l) => l.kind === "medoc" && Date.now() - new Date(l.at) < 24 * 3600000);
  const mes = logs.filter((l) => l.kind === "mesure");
  const lastT = mes.find((l) => l.data?.taille), lastP = mes.find((l) => l.data?.poids);
  const souv = logs.filter((l) => l.kind === "souvenir");
  const contacts = (S.child_contacts || []).filter((c) => !c.child_id || c.child_id === k.id).sort((a, b) => a.name.localeCompare(b.name));
  const rdv = S.events.filter((e) => new Date(e.start_at) >= startOfDay(new Date()) && new RegExp(`\\b${k.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(e.title)).sort((a, b) => a.start_at.localeCompare(b.start_at)).slice(0, 3);
  const bd = kidBirthdayIn(k.birth_date);
  const sz = k.sizes || {};
  const JOURS = [1, 2, 3, 4, 5, 6, 0];
  const recur = (dow, kind) => (S.child_care || []).find((c) => c.child_id === k.id && c.kind === kind && !c.on_date && (c.every_weeks || 1) <= 1 && (c.weekdays || []).map(Number).includes(dow));
  const alt = (dow, kind) => (S.child_care || []).filter((c) => c.child_id === k.id && c.kind === kind && !c.on_date && (c.every_weeks || 1) > 1 && (c.weekdays || []).map(Number).includes(dow));
  const wk1 = (c) => c ? `<span class="wl"><b>${minLabel(c.time_min)}</b>${avatar(S.members.find((m) => m.id === c.who), 18)}</span>` : `<span class="muted">—</span>`;
  const wk = (c, dow, kind) => `<span class="wcell">${wk1(c)}${dow != null ? alt(dow, kind).map((x) => `<small class="walt" title="${esc(rythme(x.every_weeks))}">${x.every_weeks === 2 ? "1/2" : "1/" + x.every_weeks}${weekOk(x.every_weeks, x.anchor_date, new Date()) ? " · cette sem." : ""} ${minLabel(x.time_min)} ${avatar(S.members.find((m) => m.id === x.who), 14)}</small>`).join("") : ""}</span>`;
  const summary = [["repas", "Dernier repas"], ["couche", "Dernière couche"]].map(([kd, l]) => { const x = lastOf(kd); return x && Date.now() - new Date(x.at) < 24 * 3600000 ? `${l} ${ago(x.at)}` : ""; }).filter(Boolean).join(" · ");

  const html = `
    <div class="top"><div><h1>Enfants</h1></div><button class="icon-btn" id="kid-new" title="Ajouter un enfant" aria-label="Ajouter un enfant">${icon("plus", 20)}</button></div>
    ${list.length > 1 ? `<div class="chips">${list.map((c) => `<button data-kid="${c.id}" class="${c.id === k.id ? "on" : ""}">${esc(c.emoji)} ${esc(c.name)}</button>`).join("")}</div>` : ""}
    ${nightBar(startOfDay(new Date()))}
    <div class="card kid-hero">${kidAv(k, true)}
      <div class="kt"><h2>${esc(k.name)}</h2><small>${esc(childAge(k.birth_date)) || "Date de naissance à ajouter"}${bd != null && bd <= 45 ? ` · ${bd === 0 ? "🎂 c'est son anniversaire !" : `🎂 anniversaire dans ${bd} j`}` : ""}</small></div>
      <button class="mini-btn" id="kid-edit" aria-label="Modifier">${icon("edit", 17)}</button></div>

    <div class="sect"><h2>Qui s'en occupe ?</h2></div>
    ${segHTML("kday", [[0, "Aujourd'hui"], [1, "Demain"]], S.kidDay)}
    <div class="card care">
      <button class="row" data-care="depose"><span class="ci">🎒</span><span class="main"><span class="title">Dépose</span><span class="meta">${careLine(dep)}</span></span><span class="chev">›</span></button>
      <button class="row" data-care="recupere"><span class="ci">🚗</span><span class="main"><span class="title">Récupère</span><span class="meta">${careLine(rec)}</span></span><span class="chev">›</span></button>
    </div>
    <div class="care-btns"><button class="btn" data-me="depose">Je dépose ${esc(k.name)}</button><button class="btn" data-me="recupere">Je récupère ${esc(k.name)}</button></div>

    <div class="sect"><h2>Journal du jour</h2></div>
    <div class="klog-btns">
      ${["repas", "sieste", "couche", "bain", "medoc", "temp"].map((kd) => `<button data-log="${kd}" class="${kd === "sieste" && sieste ? "on" : ""}"><span>${KID_LOG[kd][0]}</span>${kd === "sieste" && sieste ? `Fin de sieste<small>depuis ${khm(sieste.at)}</small>` : KID_LOG[kd][1]}</button>`).join("")}
    </div>
    ${summary || medoc ? `<p class="hint kid-sum">${summary}${summary && medoc ? "<br>" : ""}${medoc ? `💊 Dernier médicament : <b>${esc(medoc.title || "médicament")}</b> à ${khm(medoc.at)} (${ago(medoc.at)})` : ""}</p>` : ""}
    <div class="card">${todayLogs.length ? todayLogs.map((l) => `<button class="row klog" data-l="${l.id}"><span class="ci">${KID_LOG[l.kind]?.[0] || "📝"}</span><span class="main"><span class="title">${esc(l.title || KID_LOG[l.kind]?.[1] || "Note")}${l.kind === "temp" && l.data?.value ? ` · ${esc(String(l.data.value).replace(".", ","))} °C` : ""}${l.kind === "sieste" ? (l.end_at ? ` · ${khm(l.at)} → ${khm(l.end_at)}` : " · en cours") : ""}</span><span class="meta">${l.note ? esc(l.note) + " · " : ""}${esc(personName(l.created_by))}</span></span><span class="when">${khm(l.at)}</span></button>`).join("") : `<div class="empty">Rien de noté aujourd'hui. Un appui sur un bouton suffit.</div>`}</div>

    <div class="sect"><h2>Garde de la semaine</h2><button class="link" id="week-edit">Modifier</button></div>
    <div class="card week">
      <div class="wrow head"><span></span><span>🎒 Dépose</span><span>🚗 Récupère</span></div>
      ${JOURS.map((d) => { const a = recur(d, "depose"), b = recur(d, "recupere"); if ((d === 6 || d === 0) && !a && !b && !alt(d, "depose").length && !alt(d, "recupere").length) return ""; return `<button class="wrow" data-wd="${d}"><span>${["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."][d]}</span>${wk(a, d, "depose")}${wk(b, d, "recupere")}</button>`; }).join("")}
    </div>
    <p class="hint">Chaque matin, celui qui dépose ou récupère reçoit un rappel. Un changement ponctuel prévient tout de suite l'autre.</p>

    <div class="sect"><h2>Santé</h2></div>
    <div class="card">
      ${[["Allergies", k.allergies], ["Médecin", k.doctor], ["Groupe sanguin", k.blood_type], ["À savoir", k.health_notes]].map(([l, v]) => `<button class="row kf" data-kedit="1"><span class="main"><span class="meta">${l}</span><span class="title">${v ? esc(v) : `<span class="muted">À compléter</span>`}</span></span></button>`).join("")}
      <button class="row" id="mes-add"><span class="main"><span class="meta">Taille et poids</span><span class="title">${lastT || lastP ? `${lastT ? esc(lastT.data.taille) + " cm" : ""}${lastT && lastP ? " · " : ""}${lastP ? esc(String(lastP.data.poids).replace(".", ",")) + " kg" : ""} <small class="muted">· ${new Date((lastT || lastP).at).toLocaleDateString("fr-FR")}</small>` : `<span class="muted">Ajouter une mesure</span>`}</span></span><span class="chev">＋</span></button>
      ${mes.length > 1 ? `<div class="mes-hist">${mes.slice(0, 6).map((m) => `<span>${new Date(m.at).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "2-digit" })} : ${m.data.taille ? esc(m.data.taille) + " cm" : ""}${m.data.taille && m.data.poids ? ", " : ""}${m.data.poids ? esc(String(m.data.poids).replace(".", ",")) + " kg" : ""}</span>`).join("")}</div>` : ""}
    </div>
    ${rdv.length ? `<div class="card">${rdv.map((e) => eventRow(e, true)).join("")}</div>` : ""}
    <div class="care-btns"><button class="btn" id="kid-health">💉 Vaccins & documents</button><button class="btn" id="rdv-add">🩺 Rendez-vous</button></div>

    <div class="sect"><h2>Tailles & besoins</h2></div>
    <div class="card">
      ${[["vetements", "Vêtements"], ["pointure", "Pointure"], ["couches", "Couches"]].map(([key, l]) => `<button class="row kf" data-kedit="1"><span class="main"><span class="meta">${l}</span><span class="title">${sz[key] ? esc(sz[key]) : `<span class="muted">À compléter</span>`}</span></span></button>`).join("")}
    </div>
    <div class="group-title">Il manque… (ajouté aux courses)</div>
    <div class="suggest needs">${KID_NEEDS.map((n) => `<button data-need="${esc(n)}">＋ ${esc(n)}</button>`).join("")}</div>

    <div class="sect"><h2>Souvenirs</h2><button class="link" id="souv-add">＋ Ajouter</button></div>
    <div class="card">${souv.length ? souv.slice(0, S.kidAllSouv ? 99 : 4).map((l) => `<button class="row klog" data-l="${l.id}"><span class="ci">✨</span><span class="main"><span class="title">${esc(l.title || "Souvenir")}</span><span class="meta">${new Date(l.at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}${k.birth_date ? ` · à ${esc(ageAt(k.birth_date, l.at))}` : ""}${l.note ? " · " + esc(l.note) : ""}</span></span></button>`).join("") : `<div class="empty">Premiers pas, premier mot, première dent… Note-les ici pour ne rien oublier.</div>`}
      ${souv.length > 4 && !S.kidAllSouv ? `<button class="row more" id="souv-all">Voir les ${souv.length} souvenirs</button>` : ""}</div>

    <div class="sect"><h2>Contacts utiles</h2><button class="link" id="ct-add">＋ Ajouter</button></div>
    <div class="card">${contacts.length ? contacts.map((c) => `<div class="row ct"><div class="main" data-ct="${c.id}"><span class="title">${esc(c.name)}${c.can_pickup ? ` <small class="pill ok">peut récupérer</small>` : ""}</span><span class="meta">${esc(c.role || "")}${c.role && c.phone ? " · " : ""}${esc(c.phone || "")}</span></div>${c.phone ? `<a class="mini-btn" href="tel:${esc(c.phone.replace(/\s/g, ""))}" aria-label="Appeler">📞</a>` : ""}</div>`).join("") : `<div class="empty">Crèche, nounou, pédiatre, grands-parents…</div>`}</div>`;

  return {
    html,
    fab: () => kidLogSheet(k, "note"),
    mount(root) {
      $$("[data-night]", root).forEach((b) => (b.onclick = () => nightSheet(dateFromYMD(b.dataset.night))));
      bindSegs(root);
      $(`.seg[data-seg="kday"]`, root).addEventListener("change", () => { S.kidDay = +segVal(root, "kday"); render(); });
      $$("[data-kid]", root).forEach((b) => (b.onclick = () => { S.kidId = b.dataset.kid; render(); }));
      $("#kid-new", root).onclick = () => kidSheet(null);
      $("#kid-edit", root).onclick = () => kidSheet(k);
      $$("[data-kedit]", root).forEach((b) => (b.onclick = () => kidSheet(k)));
      $$("[data-care]", root).forEach((b) => (b.onclick = () => careSheet(k, b.dataset.care, day)));
      $$("[data-me]", root).forEach((b) => (b.onclick = () => careSheet(k, b.dataset.me, day, true)));
      $$("[data-log]", root).forEach((b) => (b.onclick = async () => {
        const kd = b.dataset.log;
        if (kd === "sieste" && sieste) return safe(() => api.update("child_log", sieste.id, { end_at: new Date().toISOString() }), `😴 Sieste terminée (${Math.round((Date.now() - new Date(sieste.at)) / 60000)} min)`);
        if (["medoc", "temp"].includes(kd)) return kidLogSheet(k, kd);
        await safe(() => api.insert("child_log", { household_id: S.household.id, child_id: k.id, kind: kd, at: new Date().toISOString(), data: {} }), `${KID_LOG[kd][0]} ${KID_LOG[kd][1]} noté${kd === "sieste" ? "e" : ""} à ${khm(new Date())}`);
      }));
      $$("[data-l]", root).forEach((b) => (b.onclick = () => kidLogSheet(k, null, (S.child_log || []).find((l) => l.id === b.dataset.l))));
      $$("[data-wd]", root).forEach((b) => (b.onclick = () => weekSheet(k, +b.dataset.wd)));
      $("#week-edit", root).onclick = () => weekSheet(k, 1);
      $("#mes-add", root).onclick = () => kidLogSheet(k, "mesure");
      $("#rdv-add", root).onclick = () => eventSheet(null, null, { title: `🩺 ${k.name} — ` });
      $("#kid-health", root).onclick = () => { S.healthWho = "c:" + k.id; location.hash = "sante"; };
      $("#souv-add", root).onclick = () => kidLogSheet(k, "souvenir");
      $("#souv-all", root)?.addEventListener("click", () => { S.kidAllSouv = true; render(); });
      $$("[data-need]", root).forEach((b) => (b.onclick = async () => {
        const lid = S.listId || [...S.shopping_lists].sort((a, c) => a.position - c.position)[0]?.id;
        if (!lid) return toast("Crée d'abord une liste de courses");
        let name = b.dataset.need; if (name === "Couches" && sz.couches) name = `Couches ${/^\d/.test(sz.couches) ? "taille " : ""}${sz.couches}`;
        bumpFrequent(name);
        await safe(() => api.insert("shopping_items", { household_id: S.household.id, list_id: lid, name, qty: null, category: "👶 Bébé & animaux", checked: false }), `🛒 ${name} ajouté aux courses`);
      }));
      $("#ct-add", root).onclick = () => contactSheet(null, k);
      $$("[data-ct]", root).forEach((b) => (b.onclick = () => contactSheet((S.child_contacts || []).find((c) => c.id === b.dataset.ct), k)));
    },
  };
}
function ageAt(birth, at) {
  const d = new Date(birth + "T12:00"), n = new Date(at);
  let m = (n.getFullYear() - d.getFullYear()) * 12 + n.getMonth() - d.getMonth(); if (n.getDate() < d.getDate()) m--;
  if (m < 1) return "quelques semaines"; if (m < 24) return `${m} mois`;
  const y = Math.floor(m / 12), r = m % 12; return `${y} ans${r ? ` et ${r} mois` : ""}`;
}
const timeInput = (min) => (min == null ? "" : `${pad(Math.floor(min / 60))}:${pad(min % 60)}`);
const readTime = (v) => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? +m[1] * 60 + +m[2] : null; };
const whoSeg = (name, val) => segHTML(name, S.members.map((m) => [m.id, m.id === S.me.id ? "Moi" : esc(m.display_name)]), val);

/* Fiche enfant */
function kidSheet(k) {
  let emoji = k?.emoji || "👶", color = k?.color || KID_COLORS[kids().length % KID_COLORS.length], photo = k?.photo || null;
  const sz = k?.sizes || {};
  openSheet(`<h3>${k ? `Fiche de ${esc(k.name)}` : "Nouvel enfant"}</h3>
    <label class="f">Prénom</label><input id="k-name" value="${esc(k?.name || "")}" autocomplete="off">
    <label class="f">Date de naissance</label><input id="k-birth" type="date" value="${esc(k?.birth_date || "")}">
    <label class="f">Photo</label><div class="photo-row"><span id="k-av">${k?.photo ? `<img class="kav big" src="${esc(k.photo)}" alt="">` : `<span class="kav big" style="background:${esc(color)}">${esc(emoji)}</span>`}</span><div><button type="button" class="btn ghost small" id="k-photo">${k?.photo ? "Changer la photo" : "Ajouter une photo"}</button><button type="button" class="link" id="k-photo-del" ${k?.photo ? "" : "hidden"}>Retirer</button></div></div>
    <label class="f">Icône (si pas de photo)</label><div class="emojis">${KID_EMOJI.map((e) => `<button type="button" data-em="${e}" class="${e === emoji ? "on" : ""}">${e}</button>`).join("")}</div>
    <label class="f">Couleur</label><div class="colors">${KID_COLORS.map((c) => `<button type="button" data-co="${c}" class="${c === color ? "on" : ""}" style="background:${c}"></button>`).join("")}</div>
    <div class="group-title">Santé</div>
    <label class="f">Allergies</label><input id="k-all" value="${esc(k?.allergies || "")}" placeholder="Aucune connue">
    <label class="f">Médecin / pédiatre</label><input id="k-doc" value="${esc(k?.doctor || "")}" placeholder="Dr Martin · 02 99 …">
    <label class="f">Groupe sanguin</label><input id="k-blood" value="${esc(k?.blood_type || "")}" placeholder="O+">
    <label class="f">À savoir</label><textarea id="k-notes" rows="2" placeholder="Traitement, doudou, habitudes…">${esc(k?.health_notes || "")}</textarea>
    <div class="group-title">Tailles</div>
    <label class="f">Vêtements</label><input id="k-vet" value="${esc(sz.vetements || "")}" placeholder="24 mois">
    <label class="f">Pointure</label><input id="k-pt" value="${esc(sz.pointure || "")}" placeholder="22">
    <label class="f">Couches</label><input id="k-co" value="${esc(sz.couches || "")}" placeholder="5">
    <button class="btn" id="k-save">${k ? "Enregistrer" : "Ajouter"}</button>
    ${k ? `<button class="btn danger" id="k-del">Supprimer ${esc(k.name)} et tout son suivi</button>` : ""}`, (r) => {
    $$("[data-em]", r).forEach((b) => (b.onclick = () => { emoji = b.dataset.em; $$("[data-em]", r).forEach((x) => x.classList.toggle("on", x === b)); }));
    $$("[data-co]", r).forEach((b) => (b.onclick = () => { color = b.dataset.co; $$("[data-co]", r).forEach((x) => x.classList.toggle("on", x === b)); }));
    if (!k) setTimeout(() => $("#k-name", r)?.focus(), 200);
    const paintAv = () => { $("#k-av", r).innerHTML = photo ? `<img class="kav big" src="${esc(photo)}" alt="">` : `<span class="kav big" style="background:${esc(color)}">${esc(emoji)}</span>`; $("#k-photo", r).textContent = photo ? "Changer la photo" : "Ajouter une photo"; $("#k-photo-del", r).hidden = !photo; };
    $("#k-photo", r).onclick = async () => { const p = await pickPhoto(); if (p) { photo = p; paintAv(); } };
    $("#k-photo-del", r).onclick = () => { photo = null; paintAv(); };
    $$("[data-em], [data-co]", r).forEach((b) => b.addEventListener("click", () => setTimeout(paintAv)));
    $("#k-save", r).onclick = async () => {
      const name = $("#k-name", r).value.trim(); if (!name) return toast("Indique le prénom");
      const v = (id) => $(id, r).value.trim() || null;
      const row = { name, birth_date: v("#k-birth"), emoji, color, photo, allergies: v("#k-all"), doctor: v("#k-doc"), blood_type: v("#k-blood"), health_notes: v("#k-notes"),
        sizes: { ...sz, vetements: v("#k-vet"), pointure: v("#k-pt"), couches: v("#k-co") } };
      closeSheet();
      if (k) await safe(() => api.update("children", k.id, row), "Fiche enregistrée");
      else { const x = await safe(() => api.insert("children", { household_id: S.household.id, position: kids().length, ...row }), `${emoji} ${name} ajouté`); if (x) S.kidId = x.id; location.hash = "enfants"; }
    };
    $("#k-del", r)?.addEventListener("click", async () => {
      if (!confirm(`Supprimer ${k.name} et tout son suivi (journal, garde, souvenirs) ?`)) return;
      closeSheet(); await safe(() => api.remove("children", k.id), "Supprimé");
    });
  });
}

/* « Je récupère Léo à 17h » : ponctuel, prévient l'autre tout de suite */
function careSheet(k, kind, day, meFirst = false) {
  const cur = careFor(k, day, kind);
  const one = (S.child_care || []).find((c) => c.child_id === k.id && c.kind === kind && c.on_date === ymd(day));
  const who = meFirst ? S.me.id : cur?.who || S.me.id;
  const now = new Date(); const nowMin = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 5) * 5;
  const t0 = cur?.time_min ?? (kind === "depose" ? 510 : 1020);
  const quick = [...new Set([sameDay(day, now) && nowMin < 1440 ? nowMin : null, t0, kind === "depose" ? 480 : 990, kind === "depose" ? 540 : 1050, kind === "depose" ? 570 : 1080].filter((x) => x != null))].sort((a, b) => a - b);
  const places = [...new Set((S.child_care || []).filter((c) => c.child_id === k.id && c.place).map((c) => c.place))].slice(0, 4);
  openSheet(`<h3>${kind === "depose" ? "🎒 Qui dépose" : "🚗 Qui récupère"} ${esc(k.name)} ?</h3>
    <p class="hint" style="margin-top:0">${esc(relDay(day))}${!one && cur ? ` · d'habitude : ${minLabel(cur.time_min)}, ${cur.who === S.me.id ? "moi" : esc(personName(cur.who))}` : ""}</p>
    <label class="f">Qui ?</label>${whoSeg("who", who)}
    <label class="f">À quelle heure ?</label>
    <div class="suggest qtimes">${quick.map((m) => `<button type="button" data-t="${m}" class="${m === t0 ? "on" : ""}">${m === nowMin && sameDay(day, now) ? "Maintenant" : minLabel(m)}</button>`).join("")}</div>
    <input id="c-time" type="time" value="${timeInput(t0)}" step="300">
    <label class="f">Où ? (facultatif)</label><input id="c-place" value="${esc(cur?.place || "")}" placeholder="Crèche, école, nounou…" list="c-places">
    <datalist id="c-places">${places.map((p) => `<option value="${esc(p)}">`).join("")}</datalist>
    <button class="btn" id="c-save">Enregistrer et prévenir</button>
    ${one ? `<button class="btn ghost" id="c-del">Annuler ce changement${(S.child_care || []).some((c) => c.child_id === k.id && c.kind === kind && !c.on_date && (c.weekdays || []).map(Number).includes(day.getDay())) ? " (revenir à l'habituel)" : ""}</button>` : ""}`, (r) => {
    bindSegs(r);
    $$("[data-t]", r).forEach((b) => (b.onclick = () => { $("#c-time", r).value = timeInput(+b.dataset.t); $$("[data-t]", r).forEach((x) => x.classList.toggle("on", x === b)); }));
    $("#c-save", r).onclick = async () => {
      const time_min = readTime($("#c-time", r).value); if (time_min == null) return toast("Choisis une heure");
      const row = { who: segVal(r, "who"), time_min, place: $("#c-place", r).value.trim() || null };
      closeSheet();
      const msg = `${row.who === S.me.id ? "C'est noté" : `${personName(row.who)} est prévenu(e)`}`;
      if (one) await safe(() => api.update("child_care", one.id, row), msg);
      else await safe(() => api.insert("child_care", { household_id: S.household.id, child_id: k.id, kind, on_date: ymd(day), weekdays: null, ...row }), row.who === S.me.id && S.partner ? `${S.partner.display_name} est prévenu(e)` : msg);
    };
    $("#c-del", r)?.addEventListener("click", async () => { closeSheet(); await safe(() => api.remove("child_care", one.id), "Changement annulé"); });
  });
}

/* Garde habituelle : un jour de la semaine */
function weekSheet(k, dow, every = 1) {
  const JN = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  // v4.4 : « chaque semaine » = la garde habituelle ; « une semaine sur deux »… = les semaines qui changent
  const rec = (kind) => (S.child_care || []).find((c) => c.child_id === k.id && c.kind === kind && !c.on_date && (c.weekdays || []).map(Number).includes(dow) && ((c.every_weeks || 1) > 1) === (every > 1));
  const anchor0 = (() => { const x = (S.child_care || []).find((c) => c.child_id === k.id && !c.on_date && (c.every_weeks || 1) > 1 && (c.weekdays || []).map(Number).includes(dow)); return x?.anchor_date || ymd(mondayOf(new Date())); })();
  const a = rec("depose"), b = rec("recupere");
  const part = (kind, c, lbl) => `<div class="group-title">${lbl}</div>
    <label class="switch nrow"><span>Quelqu'un ${kind === "depose" ? "le dépose" : "le récupère"} ce jour-là</span><input type="checkbox" id="on-${kind}" ${c || !(a || b) ? "checked" : ""}></label>
    <div class="wpart" id="p-${kind}">${whoSeg("w-" + kind, c?.who || S.me.id)}<input id="t-${kind}" type="time" step="300" value="${timeInput(c?.time_min ?? (kind === "depose" ? 510 : 1020))}"></div>`;
  openSheet(`<h3>Garde du ${JN[dow]}</h3>
    <div class="seg" data-seg="wd">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button type="button" data-v="${d}" class="${d === dow ? "on" : ""}">${["Di", "Lu", "Ma", "Me", "Je", "Ve", "Sa"][d]}</button>`).join("")}</div>
    <div class="two" style="margin-top:10px"><div><label class="f">Rythme</label><select id="w-every">${[[1, "Chaque semaine"], [2, "Une semaine sur deux"], [3, "Toutes les 3 semaines"], [4, "Toutes les 4 semaines"]].map(([v, l]) => `<option value="${v}" ${v === every ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      ${every > 1 ? `<div><label class="f">À partir de la semaine du</label><input type="date" id="w-anchor" value="${esc(anchor0)}"></div>` : ""}</div>
    ${every > 1 ? `<p class="hint" style="margin:4px 0 0">Ces semaines-là, ça remplace la garde habituelle. Les autres semaines, rien ne change. Idéal pour une garde alternée.</p>` : ""}
    ${part("depose", a, "🎒 Dépose")}${part("recupere", b, "🚗 Récupère")}
    <label class="switch nrow"><span>Appliquer à tous les jours de semaine (lun.–ven.)</span><input type="checkbox" id="w-all"></label>
    <button class="btn" id="w-save">Enregistrer</button>`, (r) => {
    bindSegs(r);
    $(`.seg[data-seg="wd"]`, r).addEventListener("change", () => { closeSheet(); setTimeout(() => weekSheet(k, +segVal(r, "wd"), every), 220); });
    $("#w-every", r).onchange = (e) => { closeSheet(); setTimeout(() => weekSheet(k, dow, +e.target.value), 220); };
    const sync = () => ["depose", "recupere"].forEach((kd) => ($(`#p-${kd}`, r).style.display = $(`#on-${kd}`, r).checked ? "" : "none"));
    $$("[type=checkbox][id^=on-]", r).forEach((c) => (c.onchange = sync)); sync();
    $("#w-save", r).onclick = async () => {
      const days = $("#w-all", r).checked ? [1, 2, 3, 4, 5] : [dow];
      closeSheet();
      for (const kind of ["depose", "recupere"]) {
        const on = $(`#on-${kind}`, r).checked, who = segVal(r, "w-" + kind), time_min = readTime($(`#t-${kind}`, r).value);
        for (const d of days) {
          // une ligne par jour, par sens et par rythme : on retire ce jour des lignes du même rythme, puis on recrée
          for (const c of (S.child_care || []).filter((c) => c.child_id === k.id && c.kind === kind && !c.on_date && (c.weekdays || []).map(Number).includes(d) && ((c.every_weeks || 1) > 1) === (every > 1))) {
            const rest = c.weekdays.map(Number).filter((x) => x !== d);
            if (rest.length) await api.update("child_care", c.id, { weekdays: rest }); else await api.remove("child_care", c.id);
          }
        }
        const rythm = every > 1 ? { every_weeks: every, anchor_date: ymd(mondayOf($("#w-anchor", r)?.value ? dateFromYMD($("#w-anchor", r).value) : new Date())) } : {};
        if (on && time_min != null) await safe(() => api.insert("child_care", { household_id: S.household.id, child_id: k.id, kind, who, time_min, on_date: null, weekdays: days, place: null, ...rythm }));
      }
      toast("Garde enregistrée");
    };
  });
}

/* Journal : médicament, température, mesure, souvenir, note (et modification) */
function kidLogSheet(k, kind, l = null) {
  kind = l?.kind || kind;
  const [ic, lbl] = KID_LOG[kind] || KID_LOG.note;
  const at = l ? new Date(l.at) : new Date();
  const meds = [...new Set(kidLogs(k).filter((x) => x.kind === "medoc" && x.title).map((x) => x.title))].slice(0, 5);
  const titlePh = { medoc: "Doliprane, Advil…", souvenir: "Premiers pas, premier mot…", note: "Ce que tu veux noter", repas: "Purée, biberon 210 ml…", couche: "", bain: "", sieste: "" }[kind] ?? "";
  openSheet(`<h3>${ic} ${l ? lbl : { medoc: "Médicament donné", temp: "Température", mesure: "Nouvelle mesure", souvenir: "Nouveau souvenir", note: "Noter quelque chose" }[kind] || lbl} · ${esc(k.name)}</h3>
    ${kind === "temp" ? `<label class="f">Température (°C)</label><input id="g-val" inputmode="decimal" value="${esc(l?.data?.value || "")}" placeholder="37,5">` : ""}
    ${kind === "mesure" ? `<label class="f">Taille (cm)</label><input id="g-ta" inputmode="decimal" value="${esc(l?.data?.taille || "")}">
      <label class="f">Poids (kg)</label><input id="g-po" inputmode="decimal" value="${esc(l?.data?.poids || "")}">` : ""}
    ${!["temp", "mesure"].includes(kind) ? `<label class="f">${kind === "medoc" ? "Médicament" : kind === "souvenir" ? "Quoi ?" : "Titre"}</label><input id="g-title" value="${esc(l?.title || "")}" placeholder="${esc(titlePh)}">
      ${kind === "medoc" && meds.length ? `<div class="suggest">${meds.map((m) => `<button type="button" data-med="${esc(m)}">${esc(m)}</button>`).join("")}</div>` : ""}` : ""}
    <label class="f">${kind === "medoc" ? "Dose" : "Détail"} (facultatif)</label><input id="g-note" value="${esc(l?.note || "")}" placeholder="${kind === "medoc" ? "2,5 ml, 1 dose-poids…" : ""}">
    <label class="f">${kind === "souvenir" || kind === "mesure" ? "Date" : "Heure"}</label>
    ${kind === "souvenir" || kind === "mesure" ? `<input id="g-date" type="date" value="${ymd(at)}">` : `<input id="g-time" type="time" value="${timeInput(at.getHours() * 60 + at.getMinutes())}">`}
    ${kind === "sieste" && l ? `<label class="f">Fin</label><input id="g-end" type="time" value="${l.end_at ? timeInput(new Date(l.end_at).getHours() * 60 + new Date(l.end_at).getMinutes()) : ""}">` : ""}
    <button class="btn" id="g-save">${l ? "Enregistrer" : "Noter"}</button>
    ${l ? `<button class="btn danger" id="g-del">Supprimer</button>` : ""}`, (r) => {
    $$("[data-med]", r).forEach((b) => (b.onclick = () => ($("#g-title", r).value = b.dataset.med)));
    $("#g-save", r).onclick = async () => {
      const g = (id) => $(id, r)?.value.trim() || null;
      let when = new Date(at);
      if ($("#g-date", r)) { const d = g("#g-date"); if (d) when = new Date(d + "T12:00"); }
      if ($("#g-time", r)) { const t = readTime(g("#g-time")); if (t != null) when.setHours(Math.floor(t / 60), t % 60, 0, 0); }
      const row = { title: g("#g-title"), note: g("#g-note"), at: when.toISOString(), data: { ...(l?.data || {}) } };
      if (kind === "temp") { const v = parseFloat(String(g("#g-val") || "").replace(",", ".")); if (!v) return toast("Indique la température"); row.data.value = v; }
      if (kind === "mesure") { const ta = g("#g-ta"), po = g("#g-po"); if ((ta && !parseFloat(ta.replace(",", "."))) || (po && !parseFloat(po.replace(",", ".")))) return toast("Nombre non reconnu"); if (!ta && !po) return toast("Indique la taille ou le poids"); row.data = { taille: ta ? parseFloat(ta.replace(",", ".")) : null, poids: po ? parseFloat(po.replace(",", ".")) : null }; }
      if ($("#g-end", r)) { const t = readTime(g("#g-end")); if (t != null) { const e = new Date(when); e.setHours(Math.floor(t / 60), t % 60, 0, 0); row.end_at = e.toISOString(); } }
      if (kind === "souvenir" && !row.title) return toast("Décris le souvenir en quelques mots");
      closeSheet();
      if (l) await safe(() => api.update("child_log", l.id, row), "Enregistré");
      else await safe(() => api.insert("child_log", { household_id: S.household.id, child_id: k.id, kind, ...row }), kind === "medoc" ? "💊 Noté, l'autre est prévenu(e)" : kind === "souvenir" ? "✨ Souvenir ajouté" : "Noté");
    };
    $("#g-del", r)?.addEventListener("click", async () => { closeSheet(); await safe(() => api.remove("child_log", l.id), "Supprimé"); });
  });
}

/* Contacts utiles */
function contactSheet(c, k) {
  openSheet(`<h3>${c ? "Modifier le contact" : "Nouveau contact"}</h3>
    <label class="f">Nom</label><input id="t-name" value="${esc(c?.name || "")}" placeholder="Crèche Les Lutins, Mamie…">
    <label class="f">Rôle</label><input id="t-role" value="${esc(c?.role || "")}" placeholder="Crèche, nounou, pédiatre, grand-mère…">
    <label class="f">Téléphone</label><input id="t-phone" type="tel" value="${esc(c?.phone || "")}">
    <label class="f">Note</label><input id="t-notes" value="${esc(c?.notes || "")}" placeholder="Horaires, adresse, code du portail…">
    <label class="switch nrow"><span>Peut récupérer ${esc(k.name)}</span><input type="checkbox" id="t-pick" ${c?.can_pickup ? "checked" : ""}></label>
    ${kids().length > 1 ? `<label class="switch nrow"><span>Pour tous les enfants</span><input type="checkbox" id="t-all" ${!c || !c.child_id ? "checked" : ""}></label>` : ""}
    ${c?.notes ? `<p class="hint">${esc(c.notes)}</p>` : ""}
    <button class="btn" id="t-save">Enregistrer</button>
    ${c ? `<button class="btn danger" id="t-del">Supprimer</button>` : ""}`, (r) => {
    $("#t-save", r).onclick = async () => {
      const name = $("#t-name", r).value.trim(); if (!name) return toast("Indique un nom");
      const all = $("#t-all", r) ? $("#t-all", r).checked : true;
      const row = { name, role: $("#t-role", r).value.trim() || null, phone: $("#t-phone", r).value.trim() || null, notes: $("#t-notes", r).value.trim() || null, can_pickup: $("#t-pick", r).checked, child_id: all ? null : k.id };
      closeSheet();
      if (c) await safe(() => api.update("child_contacts", c.id, row), "Contact enregistré");
      else await safe(() => api.insert("child_contacts", { household_id: S.household.id, ...row }), "Contact ajouté");
    };
    $("#t-del", r)?.addEventListener("click", async () => { closeSheet(); await safe(() => api.remove("child_contacts", c.id), "Contact supprimé"); });
  });
}

