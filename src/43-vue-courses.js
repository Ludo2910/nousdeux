/* ------------------------------------------------------------------ */
/* Vue : Courses                                                       */
/* ------------------------------------------------------------------ */
const FREQ = "nousdeux-frequents";
function bumpFrequent(name) { const f = store.get(FREQ, {}); const k = name.trim(); f[k] = (f[k] || 0) + 1; store.set(FREQ, f); }

function viewShopping() {
  const lists = [...S.shopping_lists].sort((a, b) => a.position - b.position);
  const list = lists.find((l) => l.id === S.listId);
  const items = S.shopping_items.filter((i) => i.list_id === S.listId);
  const todo = items.filter((i) => !i.checked);
  const inCart = items.filter((i) => i.checked);
  const byRayon = {};
  todo.forEach((i) => (byRayon[i.category] ||= []).push(i));
  const order = (r) => { const i = RAYON_NAMES.indexOf(r); return i < 0 ? 99 : i; };
  const current = new Set(items.map((i) => i.name.toLowerCase()));
  const freq = Object.entries(store.get(FREQ, {})).filter(([n]) => !current.has(n.toLowerCase())).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n]) => n);
  const favs = [...(S.shopping_favorites || [])].sort((a, b) => a.position - b.position);
  const itemRow = (i) => `<div class="item ${i.checked ? "checked" : ""}">
      <button class="check ${i.checked ? "on" : ""}" data-it="${i.id}">${i.checked ? "✓" : ""}</button>
      <div class="name" data-it="${i.id}">${esc(i.name)} ${i.qty ? `<span class="qty">· ${esc(i.qty)}</span>` : ""}</div>
      ${i.created_by && i.created_by !== S.me.id ? `<span class="dot" title="Ajouté par ${esc(personName(i.created_by))}" style="background:${esc(personColor(i.created_by))}"></span>` : ""}
      <button class="mini-btn" data-edit-it="${i.id}" aria-label="Modifier">${icon("edit", 17)}</button></div>`;

  const html = `
    <div class="top"><div><h1>Courses</h1><div class="sub">${todo.length} à acheter${inCart.length ? ` · ${inCart.length} dans le caddie` : ""}</div></div>
      <div class="top-btns"><button class="icon-btn" id="new-list2" title="Nouvelle liste de courses" aria-label="Nouvelle liste">${icon("plus", 20)}</button>${list ? `<button class="icon-btn" id="list-menu" title="Gérer la liste">⋯</button>` : ""}</div></div>
    <div class="chips wrap shop-lists">${lists.map((l) => {
      const n = S.shopping_items.filter((i) => i.list_id === l.id && !i.checked).length;
      return `<button data-list="${l.id}" class="${l.id === S.listId ? "on" : ""}">${esc(l.icon)} ${esc(l.name)}${n ? ` · ${n}` : ""}</button>`;
    }).join("")}<button id="new-list" class="add-list">＋ Nouvelle liste</button></div>
    ${list ? `
      <form class="add-bar" id="add-form"><input id="add-item" autocomplete="off" autocorrect="off" placeholder="Ajouter… (ex : 2 baguettes)" enterkeyhint="done"><button aria-label="Ajouter">+</button></form>
      <div class="ac" id="ac" hidden></div>
      <div class="favs-head"><span>Achats fréquents</span><button class="link" id="fav-new">＋ Nouvelle</button></div>
      <div class="favs">${favs.map((f) => `<button data-fav="${f.id}"><span class="fi">${esc(f.icon)}</span><b>${esc(f.name)}</b><small>${f.items.length} article${f.items.length > 1 ? "s" : ""}</small></button>`).join("") || `<button id="fav-new2" class="fav-empty"><span class="fi">⭐</span><b>Crée ta première liste</b><small>Ex : courses de la semaine</small></button>`}</div>
      ${freq.length ? `<div class="suggest">${freq.map((n) => `<button data-sug="${esc(n)}">＋ ${esc(n)}</button>`).join("")}</div>` : ""}
      ${Object.keys(byRayon).sort((a, b) => order(a) - order(b)).map((r) => `<div class="group-title">${esc(r)}</div><div class="card">${byRayon[r].map(itemRow).join("")}</div>`).join("")}
      ${!todo.length ? `<div class="card"><div class="empty">La liste est vide 🎉</div></div>` : ""}
      ${inCart.length ? `<div class="group-title">Dans le caddie · ${inCart.length}</div><div class="card">${inCart.map(itemRow).join("")}</div>
        <button class="btn ghost" id="clear">🧹 Retirer les ${inCart.length} article(s) cochés</button>` : ""}`
    : `<div class="card"><div class="empty">Crée ta première liste avec « ＋ Liste ».</div></div>`}`;

  return {
    html,
    mount(root) {
      $$("[data-list]", root).forEach((b) => (b.onclick = () => { S.listId = b.dataset.list; render(); }));
      $("#new-list", root).onclick = () => listSheet(null);
      $("#new-list2", root).onclick = () => listSheet(null);
      $("#list-menu", root)?.addEventListener("click", () => listSheet(list));
      const form = $("#add-form", root);
      if (form) form.onsubmit = async (e) => {
        e.preventDefault();
        const input = $("#add-item", root);
        const raw = input.value.trim(); if (!raw) return;
        input.value = "";
        $("#ac", root).hidden = true;
        for (const part of raw.split(/\s*[,;]\s*/).filter(Boolean)) {
          let { qty, name } = parseItem(part); name = fixName(name);
          bumpFrequent(name);
          await safe(() => api.insert("shopping_items", { household_id: S.household.id, list_id: S.listId, name, qty, category: guessRayon(name), checked: false }));
        }
        setTimeout(() => $("#add-item")?.focus(), 50);
      };
      // saisie automatique
      const input = $("#add-item", root), ac = $("#ac", root);
      if (input) input.oninput = () => {
        const parts = input.value.split(/\s*[,;]\s*/), last = parts[parts.length - 1];
        const { qty, name } = parseItem(last || "");
        const open = new Set(items.filter((i) => !i.checked).map((i) => singKey(i.name)));
        const sug = prodSuggest(name, open);
        if (!sug.length) { ac.hidden = true; ac.innerHTML = ""; return; }
        ac.hidden = false;
        ac.innerHTML = sug.map((c, i) => `<button type="button" data-ac="${esc(c.n)}" class="${i === 0 && c.sc <= 0 ? "first" : ""}"><span>${esc(c.r.split(" ")[0])}</span>${qty ? `<em>${esc(qty)}</em> ` : ""}${esc(c.n)}${c.f ? `<small>souvent</small>` : ""}</button>`).join("");
        $$("[data-ac]", ac).forEach((b) => (b.onpointerdown = (e) => e.preventDefault(), b.onclick = () => {
          parts[parts.length - 1] = (qty ? qty + " " : "") + b.dataset.ac;
          input.value = parts.join(", "); form.requestSubmit();
        }));
      };
      // achats fréquents
      $("#fav-new", root)?.addEventListener("click", () => favEditSheet(null));
      $("#fav-new2", root)?.addEventListener("click", () => favEditSheet(null));
      $$("[data-fav]", root).forEach((b) => (b.onclick = () => favSheet(S.shopping_favorites.find((f) => f.id === b.dataset.fav))));
      $$("[data-sug]", root).forEach((b) => (b.onclick = () => {
        const name = b.dataset.sug; bumpFrequent(name);
        safe(() => api.insert("shopping_items", { household_id: S.household.id, list_id: S.listId, name, qty: null, category: guessRayon(name), checked: false }));
      }));
      $$("[data-it]", root).forEach((el) => (el.onclick = () => {
        const it = S.shopping_items.find((i) => i.id === el.dataset.it);
        if (it) safe(() => api.update("shopping_items", it.id, { checked: !it.checked }));
      }));
      $$("[data-edit-it]", root).forEach((el) => (el.onclick = () => itemSheet(S.shopping_items.find((i) => i.id === el.dataset.editIt))));
      $("#clear", root)?.addEventListener("click", () => safe(() => api.remove("shopping_items", inCart.map((i) => i.id)), "Caddie vidé 🧹"));
    },
  };
}

/* v3.1 : listes d'achats fréquents */
function favSheet(f) {
  if (!f) return;
  const list = S.shopping_lists.find((l) => l.id === S.listId);
  const open = new Set(S.shopping_items.filter((i) => i.list_id === S.listId && !i.checked).map((i) => singKey(i.name)));
  const rows = f.items.map((t) => { const p = parseItem(t); const name = fixName(p.name); return { ...p, name, already: open.has(singKey(name)) }; });
  openSheet(`<h3>${esc(f.icon)} ${esc(f.name)}</h3>
    <p class="hint" style="margin-top:0">Décoche ce dont tu n'as pas besoin cette fois-ci.</p>
    <div class="card fav-items">${rows.map((r, i) => `<label class="fav-it ${r.already ? "already" : ""}"><input type="checkbox" data-fi="${i}" ${r.already ? "" : "checked"}><span>${esc(r.name)}${r.qty ? ` <small>· ${esc(r.qty)}</small>` : ""}${r.already ? ` <small>· déjà dans la liste</small>` : ""}</span></label>`).join("") || `<div class="empty">Liste vide : touche « Modifier ».</div>`}</div>
    <button class="btn" id="fav-add"></button>
    <button class="btn ghost" id="fav-edit">Modifier cette liste</button>`, (r) => {
    const btn = $("#fav-add", r);
    const upd = () => { const n = $$("[data-fi]:checked", r).length; btn.disabled = !n; btn.textContent = n ? `Ajouter ${n} article${n > 1 ? "s" : ""} à « ${list?.name || "la liste"} »` : "Rien à ajouter"; };
    $$("[data-fi]", r).forEach((c) => (c.onchange = upd)); upd();
    btn.onclick = async () => {
      if (!S.listId) return toast("Crée d'abord une liste de courses");
      const pick = $$("[data-fi]:checked", r).map((c) => rows[+c.dataset.fi]);
      closeSheet();
      for (const it of pick) { bumpFrequent(it.name); await safe(() => api.insert("shopping_items", { household_id: S.household.id, list_id: S.listId, name: it.name, qty: it.qty, category: guessRayon(it.name), checked: false })); }
      toast(`🛒 ${pick.length} article${pick.length > 1 ? "s" : ""} ajouté${pick.length > 1 ? "s" : ""}`);
    };
    $("#fav-edit", r).onclick = () => { closeSheet(); setTimeout(() => favEditSheet(f), 250); };
  });
}
function favEditSheet(f) {
  const ICONS = ["🛒", "⭐", "🥐", "🍝", "🥗", "🍷", "🧼", "👶", "🐾", "🎉", "🏕️", "🍰"];
  let icon = f?.icon || "🛒";
  const cur = S.shopping_items.filter((i) => i.list_id === S.listId && !i.checked);
  openSheet(`<h3>${f ? "Modifier la liste" : "Nouvelle liste d'achats fréquents"}</h3>
    <label class="f">Nom</label><input id="fv-name" value="${esc(f?.name || "")}" placeholder="Ex : Courses de la semaine">
    <label class="f">Icône</label><div class="emojis">${ICONS.map((e) => `<button type="button" data-ic="${e}" class="${e === icon ? "on" : ""}">${e}</button>`).join("")}</div>
    <label class="f">Articles (un par ligne, avec la quantité si tu veux)</label>
    <textarea id="fv-items" rows="9" placeholder="Lait&#10;6 œufs&#10;2 baguettes">${esc((f?.items || []).join("\n"))}</textarea>
    ${cur.length ? `<button class="btn ghost" id="fv-cur" type="button">Ajouter les ${cur.length} articles de la liste actuelle</button>` : ""}
    <button class="btn" id="fv-save">Enregistrer</button>
    ${f ? `<button class="btn danger" id="fv-del">Supprimer cette liste</button>` : ""}`, (r) => {
    $$("[data-ic]", r).forEach((b) => (b.onclick = () => { icon = b.dataset.ic; $$("[data-ic]", r).forEach((x) => x.classList.toggle("on", x === b)); }));
    $("#fv-cur", r)?.addEventListener("click", () => {
      const ta = $("#fv-items", r), have = new Set(ta.value.split("\n").map((t) => singKey(parseItem(t).name)));
      const add = cur.filter((i) => !have.has(singKey(i.name))).map((i) => (i.qty ? i.qty + " " : "") + i.name);
      ta.value = [ta.value.trim(), ...add].filter(Boolean).join("\n");
    });
    $("#fv-save", r).onclick = async () => {
      const name = $("#fv-name", r).value.trim() || "Achats fréquents";
      const items = $("#fv-items", r).value.split("\n").map((t) => t.trim()).filter(Boolean).map((t) => { const p = parseItem(t); return (p.qty ? p.qty + " " : "") + fixName(p.name); }).slice(0, 80);
      closeSheet();
      if (f) await safe(() => api.update("shopping_favorites", f.id, { name, icon, items }), "Liste enregistrée");
      else await safe(() => api.insert("shopping_favorites", { household_id: S.household.id, name, icon, items, position: (S.shopping_favorites || []).length }), "Liste créée ⭐");
    };
    $("#fv-del", r)?.addEventListener("click", async () => {
      if (!confirm(`Supprimer « ${f.name} » ?`)) return;
      closeSheet(); await safe(() => api.remove("shopping_favorites", f.id), "Liste supprimée");
    });
  });
}

function itemSheet(it) {
  if (!it) return;
  openSheet(`
    <h3>Modifier l'article</h3>
    <form id="f">
      <label class="f">Article</label><input name="name" required value="${esc(it.name)}">
      <label class="f">Quantité</label><input name="qty" value="${esc(it.qty || "")}" placeholder="Ex : 2, 1 kg, 1 paquet">
      <label class="f">Rayon</label><select name="cat">${RAYON_NAMES.map((r) => `<option ${r === it.category ? "selected" : ""}>${esc(r)}</option>`).join("")}</select>
      <label class="f">Liste</label><select name="list">${S.shopping_lists.map((l) => `<option value="${l.id}" ${l.id === it.list_id ? "selected" : ""}>${esc(l.icon + " " + l.name)}</option>`).join("")}</select>
      <button class="btn" type="submit">Enregistrer</button>
      <button class="btn danger" type="button" id="del">Supprimer</button>
    </form>`, (root) => {
    const f = $("#f", root);
    f.onsubmit = async (e) => {
      e.preventDefault(); closeSheet();
      await safe(() => api.update("shopping_items", it.id, { name: f.name.value.trim(), qty: f.qty.value.trim() || null, category: f.cat.value, list_id: f.list.value }));
    };
    $("#del", root).onclick = async () => { closeSheet(); await safe(() => api.remove("shopping_items", it.id)); };
  });
}

function listSheet(list) {
  const isNew = !list;
  const icons = ["🛒", "🔧", "💊", "🏠", "🎁", "🐶", "👶", "🌱", "🍷", "📦"];
  openSheet(`
    <h3>${isNew ? "Nouvelle liste" : "Gérer la liste"}</h3>
    <form id="f">
      <label class="f">Nom</label><input name="name" required value="${esc(list?.name || "")}" placeholder="Ex : Leroy Merlin, Cadeaux de Noël…">
      <label class="f">Icône</label>${segHTML("icon", icons.map((i) => [i, i]), list?.icon || "🛒")}
      <button class="btn" type="submit">${isNew ? "Créer" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer la liste et ses articles</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    f.onsubmit = async (e) => {
      e.preventDefault(); closeSheet();
      const row = { name: f.name.value.trim(), icon: segVal(root, "icon") };
      if (isNew) {
        const r = await safe(() => api.insert("shopping_lists", { household_id: S.household.id, position: S.shopping_lists.length, ...row }));
        if (r) S.listId = r.id;
      } else await safe(() => api.update("shopping_lists", list.id, row));
    };
    $("#del", root)?.addEventListener("click", async () => {
      if (!confirm(`Supprimer la liste « ${list.name} » ?`)) return;
      closeSheet();
      const ids = S.shopping_items.filter((i) => i.list_id === list.id).map((i) => i.id);
      if (ids.length) await safe(() => api.remove("shopping_items", ids));
      await safe(() => api.remove("shopping_lists", list.id), "Liste supprimée");
    });
  });
}

