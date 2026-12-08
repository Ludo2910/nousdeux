/* ------------------------------------------------------------------ */
/* Version 3.7 : nos recettes                                          */
/* ------------------------------------------------------------------ */
const REC_CAT = { entree: ["🥗", "Entrée"], plat: ["🍲", "Plat"], dessert: ["🍰", "Dessert"], apero: ["🥂", "Apéro"], petitdej: ["🥐", "Petit-déj"], gouter: ["🧁", "Goûter"], boisson: ["🍹", "Boisson"], bebe: ["👶", "Bébé"], sauce: ["🫙", "Sauce"], pain: ["🥖", "Pain & pâte"] };
const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
const lines = (t) => String(t || "").split("\n").map((x) => x.trim()).filter(Boolean);
const minTxt = (m) => (!m ? "" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? pad(m % 60) : ""}`);
// « 200 g de farine » × 1,5 → « 300 g de farine »
function scaleLine(l, k) {
  if (k === 1) return l;
  return l.replace(/^(\d+(?:[.,]\d+)?)(\s*\/\s*(\d+))?/, (m, a, frac, b) => {
    let v = parseFloat(a.replace(",", ".")); if (b) v = v / +b;
    const r = Math.round(v * k * 10) / 10;
    return String(r).replace(".", ",");
  });
}

function viewRecipes() {
  if (S.recipeOpen) { const rc = (S.recipes || []).find((x) => x.id === S.recipeOpen); if (rc) return viewRecipe(rc); S.recipeOpen = null; }
  const cat = S.recipeCat || "all";
  const q = normProd(S.recipeQ || "");
  const all = [...(S.recipes || [])].sort((a, b) => (b.favorite - a.favorite) || a.title.localeCompare(b.title, "fr"));
  const list = all.filter((r) => (cat === "all" || (cat === "fav" ? r.favorite : r.category === cat)) && (!q || normProd(r.title + " " + (r.ingredients || "") + " " + (r.notes || "")).includes(q)));
  const cats = Object.entries(REC_CAT).filter(([k]) => all.some((r) => r.category === k));
  const html = `
    <div class="top"><div><h1>Recettes</h1><div class="sub">${all.length} recette${all.length > 1 ? "s" : ""}</div></div><button class="icon-btn" id="rc-new" title="Nouvelle recette" aria-label="Nouvelle recette">${icon("plus", 20)}</button></div>
    ${all.length ? `<input id="rc-q" type="search" placeholder="Chercher une recette ou un ingrédient…" value="${esc(S.recipeQ || "")}" style="margin-bottom:8px">
    <div class="chips"><button data-rcat="all" class="${cat === "all" ? "on" : ""}">Tout</button>${all.some((r) => r.favorite) ? `<button data-rcat="fav" class="${cat === "fav" ? "on" : ""}">❤️ Favoris</button>` : ""}${cats.map(([k, [i, l]]) => `<button data-rcat="${k}" class="${cat === k ? "on" : ""}">${i} ${l}</button>`).join("")}</div>` : ""}
    ${list.length ? `<div class="rc-grid">${list.map((r) => `<button class="rc-card" data-rc="${r.id}">
        ${r.photos?.length ? `<img data-photo="${esc(r.photos[0])}" src="${BLANK}" alt="">` : `<span class="rc-ph">${(REC_CAT[r.category] || REC_CAT.plat)[0]}</span>`}
        ${r.favorite ? `<i class="rc-fav">❤️</i>` : ""}
        <span class="rc-t"><b>${esc(r.title)}</b><small>${(REC_CAT[r.category] || REC_CAT.plat)[1]}${r.prep_min || r.cook_min ? " · " + minTxt((r.prep_min || 0) + (r.cook_min || 0)) : ""}</small></span></button>`).join("")}</div>`
      : `<div class="card kid-empty"><div class="big">📖</div><h2>${all.length ? "Aucune recette trouvée" : "Votre carnet de recettes"}</h2>${all.length ? "" : `<p class="hint">Les plats qu'on aime, ceux de mamie, les idées de goûter… avec photos, ingrédients et étapes. Un bouton envoie les ingrédients dans la liste de courses.</p><button class="btn" id="rc-new2">Ajouter une recette</button>`}</div>`}`;
  return {
    html,
    fab: () => recipeSheet(null),
    mount(root) {
      $("#rc-new", root).onclick = () => recipeSheet(null);
      $("#rc-new2", root)?.addEventListener("click", () => recipeSheet(null));
      $$("[data-rcat]", root).forEach((b) => (b.onclick = () => { S.recipeCat = b.dataset.rcat; render(); }));
      $$("[data-rc]", root).forEach((b) => (b.onclick = () => { S.recipeOpen = b.dataset.rc; S.recipeServ = null; render(); window.scrollTo(0, 0); }));
      const qi = $("#rc-q", root); if (qi) qi.oninput = () => { S.recipeQ = qi.value; const p = qi.selectionStart; render(); const n = $("#rc-q"); if (n) { n.focus(); n.setSelectionRange(p, p); } };
      loadPhotos(root);
    },
  };
}

function viewRecipe(r) {
  const base = r.servings || 0, serv = S.recipeServ || base, k = base ? serv / base : 1;
  const ing = lines(r.ingredients), steps = lines(r.steps);
  const html = `
    <div class="top"><div class="back-title"><button class="icon-btn" id="rc-back" aria-label="Retour">‹</button><div><h1 class="rc-h1">${esc(r.title)}</h1><div class="sub">${(REC_CAT[r.category] || REC_CAT.plat).join(" ")}${r.created_by ? " · de " + esc(personName(r.created_by)) : ""}</div></div></div>
      <button class="icon-btn" id="rc-fav" aria-label="Favori">${r.favorite ? "❤️" : "🤍"}</button></div>
    ${r.photos?.length ? `<div class="rc-photos">${r.photos.map((p) => `<button data-view="${esc(p)}"><img data-photo="${esc(p)}" src="${BLANK}" alt=""></button>`).join("")}</div>` : ""}
    <div class="rc-meta">
      ${r.prep_min ? `<span><b>${minTxt(r.prep_min)}</b><small>préparation</small></span>` : ""}
      ${r.cook_min ? `<span><b>${minTxt(r.cook_min)}</b><small>cuisson</small></span>` : ""}
      ${base ? `<span class="serv"><button id="sv-m" aria-label="Moins">−</button><b>${serv}</b><button id="sv-p" aria-label="Plus">＋</button><small>portion${serv > 1 ? "s" : ""}</small></span>` : ""}
    </div>
    ${ing.length ? `<div class="sect"><h2>Ingrédients</h2><button class="link" id="rc-shop">🛒 Aux courses</button></div>
      <div class="card rc-ing">${ing.map((l) => `<div class="row"><span class="dot2"></span><span>${esc(scaleLine(l, k))}</span></div>`).join("")}</div>` : ""}
    ${steps.length ? `<div class="sect"><h2>Préparation</h2>${"wakeLock" in navigator ? `<button class="link" id="rc-wake">${S.wakeOn ? "☀️ Écran allumé" : "Garder l'écran allumé"}</button>` : ""}</div>
      <div class="card rc-steps">${steps.map((l, i) => `<button class="rc-step ${S.stepDone?.[r.id + i] ? "done" : ""}" data-step="${i}"><i>${i + 1}</i><span>${esc(l)}</span></button>`).join("")}</div>
      <p class="hint">Touche une étape pour la barrer quand elle est faite.</p>` : ""}
    ${r.notes ? `<div class="sect"><h2>Astuces</h2></div><div class="card"><p style="margin:0;white-space:pre-wrap">${esc(r.notes)}</p></div>` : ""}
    ${r.source_url && /^https?:\/\//i.test(r.source_url) ? `<a class="btn ghost" href="${esc(r.source_url)}" target="_blank" rel="noopener">Voir la recette d'origine ↗</a>` : ""}
    <button class="btn ghost" id="rc-edit">Modifier la recette</button>`;
  return {
    html,
    mount(root) {
      $("#rc-back", root).onclick = () => { S.recipeOpen = null; render(); };
      $("#rc-fav", root).onclick = () => safe(() => api.update("recipes", r.id, { favorite: !r.favorite }), !r.favorite ? "❤️ Ajoutée aux favoris" : null);
      $("#rc-edit", root).onclick = () => recipeSheet(r);
      $("#sv-m", root)?.addEventListener("click", () => { S.recipeServ = Math.max(1, serv - 1); render(); });
      $("#sv-p", root)?.addEventListener("click", () => { S.recipeServ = serv + 1; render(); });
      $$("[data-step]", root).forEach((b) => (b.onclick = () => { S.stepDone ||= {}; const key = r.id + b.dataset.step; S.stepDone[key] = !S.stepDone[key]; b.classList.toggle("done", S.stepDone[key]); }));
      $$("[data-view]", root).forEach((b) => (b.onclick = () => photoViewer(b.dataset.view)));
      $("#rc-wake", root)?.addEventListener("click", async () => {
        try { if (S.wakeLock) { await S.wakeLock.release(); S.wakeLock = null; S.wakeOn = false; } else { S.wakeLock = await navigator.wakeLock.request("screen"); S.wakeOn = true; S.wakeLock.addEventListener("release", () => { S.wakeOn = false; S.wakeLock = null; }); } render(); } catch { toast("Impossible de garder l'écran allumé"); }
      });
      $("#rc-shop", root)?.addEventListener("click", () => recipeToShop(r, k));
      loadPhotos(root);
    },
  };
}

/* Ingrédients → liste de courses (on décoche ce qu'on a déjà) */
function recipeToShop(r, k) {
  const lid = S.listId || [...S.shopping_lists].sort((a, b) => a.position - b.position)[0]?.id;
  if (!lid) return toast("Crée d'abord une liste de courses");
  const list = S.shopping_lists.find((l) => l.id === lid);
  const open = new Set(S.shopping_items.filter((i) => i.list_id === lid && !i.checked).map((i) => singKey(i.name)));
  const PANTRY = /^(sel|poivre|eau|huile|sucre|farine)$/i;
  const rows = lines(r.ingredients).map((l) => {
    const t = scaleLine(l, k);
    const m = t.match(/^([\d.,/]+\s*(?:kg|g|l|cl|ml|dl|c\.?\s*à\s*(?:soupe|café)|cuill[eè]res?\s*à\s*(?:soupe|café)|cs|cc|pincées?|sachets?|boîtes?|bottes?|tranches?|gousses?|brins?|feuilles?|verres?|tasses?|pots?)?)\s*(?:de\s+|d['’]\s*)?(.+)$/i);
    let qty = m ? m[1].trim() : null, name = (m ? m[2] : t).replace(/\s*\(.*?\)\s*/g, " ").replace(/,.*$/, "").trim();
    name = fixName(name.charAt(0).toUpperCase() + name.slice(1));
    return { qty, name, already: open.has(singKey(name)), pantry: PANTRY.test(normProd(name)) };
  });
  openSheet(`<h3>🛒 ${esc(r.title)}</h3>
    <p class="hint" style="margin-top:0">Décoche ce que tu as déjà à la maison.</p>
    <div class="card fav-items">${rows.map((x, i) => `<label class="fav-it ${x.already ? "already" : ""}"><input type="checkbox" data-ri="${i}" ${x.already || x.pantry ? "" : "checked"}><span>${esc(x.name)}${x.qty ? ` <small>· ${esc(x.qty)}</small>` : ""}${x.already ? ` <small>· déjà dans la liste</small>` : ""}</span></label>`).join("")}</div>
    <button class="btn" id="ri-add"></button>`, (sh) => {
    const btn = $("#ri-add", sh);
    const upd = () => { const n = $$("[data-ri]:checked", sh).length; btn.disabled = !n; btn.textContent = n ? `Ajouter ${n} article${n > 1 ? "s" : ""} à « ${list?.name || "la liste"} »` : "Rien à ajouter"; };
    $$("[data-ri]", sh).forEach((c) => (c.onchange = upd)); upd();
    btn.onclick = async () => {
      const pick = $$("[data-ri]:checked", sh).map((c) => rows[+c.dataset.ri]);
      closeSheet();
      for (const it of pick) { bumpFrequent(it.name); await safe(() => api.insert("shopping_items", { household_id: S.household.id, list_id: lid, name: it.name, qty: it.qty, category: guessRayon(it.name), checked: false })); }
      toast(`🛒 ${pick.length} article${pick.length > 1 ? "s" : ""} ajouté${pick.length > 1 ? "s" : ""}`);
    };
  });
}

/* Créer / modifier une recette */
function recipeSheet(r) {
  let photos = [...(r?.photos || [])];
  const pending = []; // nouvelles photos pas encore envoyées : { blob, preview, key }
  openSheet(`<h3>${r ? "Modifier la recette" : "Nouvelle recette"}</h3>
    <label class="f">Nom</label><input id="r-title" value="${esc(r?.title || "")}" placeholder="Ex : Lasagnes de mamie">
    <label class="f">Photos</label><div class="r-photos" id="r-photos"></div>
    <label class="f">Catégorie</label><select id="r-cat">${Object.entries(REC_CAT).map(([k2, [i, l]]) => `<option value="${k2}" ${k2 === (r?.category || "plat") ? "selected" : ""}>${i} ${l}</option>`).join("")}</select>
    <div class="three"><div><label class="f">Portions</label><input id="r-serv" inputmode="numeric" value="${esc(r?.servings || "")}" placeholder="4"></div><div><label class="f">Prépa (min)</label><input id="r-prep" inputmode="numeric" value="${esc(r?.prep_min || "")}" placeholder="20"></div><div><label class="f">Cuisson (min)</label><input id="r-cook" inputmode="numeric" value="${esc(r?.cook_min || "")}" placeholder="45"></div></div>
    <label class="f">Ingrédients (un par ligne)</label><textarea id="r-ing" rows="7" placeholder="200 g de farine&#10;3 œufs&#10;50 cl de lait">${esc(r?.ingredients || "")}</textarea>
    <label class="f">Étapes (une par ligne)</label><textarea id="r-steps" rows="7" placeholder="Préchauffer le four à 180 °C&#10;Mélanger la farine et les œufs…">${esc(r?.steps || "")}</textarea>
    <label class="f">Astuces (facultatif)</label><textarea id="r-notes" rows="2" placeholder="Encore meilleur réchauffé…">${esc(r?.notes || "")}</textarea>
    <label class="f">Lien vers la recette d'origine (facultatif)</label><input id="r-url" type="url" value="${esc(r?.source_url || "")}" placeholder="https://…">
    <button class="btn" id="r-save">${r ? "Enregistrer" : "Ajouter la recette"}</button>
    ${r ? `<button class="btn danger" id="r-del">Supprimer la recette</button>` : ""}`, (sh) => {
    const paint = () => {
      $("#r-photos", sh).innerHTML = photos.map((p, i) => `<span class="r-ph"><img data-photo="${esc(p)}" src="${BLANK}" alt=""><button type="button" data-rmp="${i}" aria-label="Retirer">✕</button></span>`).join("")
        + pending.map((p, i) => `<span class="r-ph"><img src="${p.preview}" alt=""><button type="button" data-rmn="${i}" aria-label="Retirer">✕</button></span>`).join("")
        + (photos.length + pending.length < 6 ? `<button type="button" class="r-add" id="r-add">${icon("image", 22, 2)}<small>Ajouter</small></button>` : "");
      loadPhotos(sh);
      $$("[data-rmp]", sh).forEach((b) => (b.onclick = () => { photos.splice(+b.dataset.rmp, 1); paint(); }));
      $$("[data-rmn]", sh).forEach((b) => (b.onclick = () => { pending.splice(+b.dataset.rmn, 1); paint(); }));
      $("#r-add", sh)?.addEventListener("click", async () => { const p = await pickImage(1400); if (p) { pending.push(p); paint(); } });
    };
    paint();
    if (!r) setTimeout(() => $("#r-title", sh)?.focus(), 200);
    $("#r-save", sh).onclick = async () => {
      const title = $("#r-title", sh).value.trim(); if (!title) return toast("Donne un nom à la recette");
      const btn = $("#r-save", sh); btn.disabled = true; btn.textContent = pending.length ? "Envoi des photos…" : "Enregistrement…";
      try {
        for (const p of pending) { const path = await api.uploadPhoto(p.blob); PHOTO_URL.set(path, p.preview); photos.push(path); }
      } catch (e) { btn.disabled = false; btn.textContent = "Enregistrer"; return toast("Une photo n'est pas partie : " + (e.message || "erreur"), "err", 4000); }
      const num = (id) => { const v = parseInt($(id, sh).value, 10); return Number.isFinite(v) && v > 0 ? v : null; };
      const row = { title, category: $("#r-cat", sh).value, photos, servings: num("#r-serv"), prep_min: num("#r-prep"), cook_min: num("#r-cook"),
        ingredients: $("#r-ing", sh).value.trim() || null, steps: $("#r-steps", sh).value.trim() || null, notes: $("#r-notes", sh).value.trim() || null,
        source_url: $("#r-url", sh).value.trim() || null, updated_at: new Date().toISOString() };
      const removed = (r?.photos || []).filter((p) => !photos.includes(p));
      closeSheet();
      if (r) await safe(() => api.update("recipes", r.id, row), "Recette enregistrée");
      else { const x = await safe(() => api.insert("recipes", { household_id: S.household.id, ...row }), "📖 Recette ajoutée"); if (x) { if (!(S.recipes || []).some((y) => y.id === x.id)) S.recipes = [...(S.recipes || []), x]; S.recipeOpen = x.id; S.recipeServ = null; render(); } }
      removed.forEach((p) => api.removePhoto(p).catch(() => {}));
    };
    $("#r-del", sh)?.addEventListener("click", async () => {
      if (!confirm(`Supprimer « ${r.title} » ?`)) return;
      closeSheet(); S.recipeOpen = null;
      await safe(() => api.remove("recipes", r.id), "Recette supprimée");
      (r.photos || []).forEach((p) => api.removePhoto(p).catch(() => {}));
    });
  });
}

