/* ------------------------------------------------------------------ */
/* Toasts & feuilles                                                   */
/* ------------------------------------------------------------------ */
// Invitation : le lien partagé contient ?code=ABC123 → pré-rempli à l'inscription
const INVITE = (() => {
  try {
    const c = (new URLSearchParams(location.search).get("code") || "").trim().toUpperCase().slice(0, 6);
    if (c) localStorage.setItem("nd-invite", c);
    return c || localStorage.getItem("nd-invite") || "";
  } catch { return ""; }
})();
async function shareInvite() {
  const code = S.household?.invite_code || "";
  const url = location.origin + location.pathname + (code ? `?code=${encodeURIComponent(code)}` : "");
  const moi = S.me?.display_name || "";
  const text = `${moi ? moi + " t'invite sur" : "Rejoins-moi sur"} NousDeux, notre appli pour s'organiser à deux 💞

Pour l'installer :
• iPhone : ouvre le lien dans Safari, touche Partager (le carré avec la flèche) puis « Sur l'écran d'accueil ».
• Android : ouvre le lien dans Chrome, puis « Installer l'application ».

Ensuite ouvre NousDeux, crée ton compte et choisis « J'ai un code »${code ? ` : le code ${code} sera déjà rempli` : ""}.`;
  if (navigator.share) {
    try { await navigator.share({ title: "NousDeux", text, url }); return; } catch (e) { if (e && e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(text + "\n\n" + url); toast("Lien et explications copiés : colle-les dans un message"); }
  catch { prompt("Copie ce lien et envoie-le :", url); }
}

function toast(msg, kind = "", ms = 2400) {
  const el = document.createElement("div");
  el.className = "toast " + kind; el.textContent = msg;
  const root = $("#toast-root");
  root.append(el);
  while (root.children.length > 2) root.firstElementChild.remove();
  setTimeout(() => el.remove(), ms);
}
async function safe(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { console.error(e); toast("⚠️ " + (navigator.onLine ? e.message || "Erreur" : "Pas de connexion internet")); }
}
function openSheet(html, onMount) {
  closeSheet();
  const ov = document.createElement("div");
  ov.className = "overlay";
  ov.innerHTML = `<div class="sheet" role="dialog"><div class="grab"></div>${html}</div>`;
  ov.addEventListener("click", (e) => { if (e.target === ov) closeSheet(); });
  $("#sheet-root").append(ov);
  lockScroll(true);
  fitViewport(ov);
  bindSheetDrag(ov, ov.querySelector(".sheet"));
  onMount?.(ov.querySelector(".sheet"));
}
function closeSheet() { $("#sheet-root").innerHTML = ""; lockScroll(false); }
/* v4.15.2 : fenêtres qui défilent et se ferment en glissant vers le bas, y compris sur iPhone */
// iPhone : sans ça, le doigt fait défiler la page derrière au lieu de la fenêtre
function lockScroll(on) {
  const b = document.body;
  if (on && !b.classList.contains("sheet-open")) {
    b.dataset.sy = String(window.scrollY); b.classList.add("sheet-open"); b.style.top = `-${window.scrollY}px`;
  } else if (!on && b.classList.contains("sheet-open")) {
    const y = +b.dataset.sy || 0; b.classList.remove("sheet-open"); b.style.top = ""; window.scrollTo(0, y);
  }
}
// iPhone : quand le clavier s'ouvre, la fenêtre reste dans la partie visible de l'écran
function fitViewport(ov) {
  const vv = window.visualViewport; if (!vv) return;
  const f = () => { if (!ov.isConnected) { vv.removeEventListener("resize", f); vv.removeEventListener("scroll", f); return; } ov.style.height = vv.height + "px"; ov.style.top = vv.offsetTop + "px"; };
  vv.addEventListener("resize", f); vv.addEventListener("scroll", f); f();
}
// Glisser la fenêtre vers le bas pour la fermer (depuis la poignée, ou quand elle est déjà tout en haut)
function bindSheetDrag(ov, sh) {
  if (!sh || innerWidth >= 900) return;
  let y0 = 0, x0 = 0, dy = 0, t0 = 0, on = false, maybe = false;
  sh.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1 || e.target.closest("input, textarea, select, .ev-pal, .apps.editing")) { maybe = false; return; }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = Date.now(); dy = 0; on = false;
    maybe = sh.scrollTop <= 0 || !!e.target.closest(".grab");
  }, { passive: true });
  sh.addEventListener("touchmove", (e) => {
    if (!maybe) return;
    const d = e.touches[0].clientY - y0;
    if (!on) {
      if (d < 0 || Math.abs(e.touches[0].clientX - x0) > Math.abs(d)) { maybe = false; return; } // on monte ou on glisse de côté : défilement normal
      if (d < 8) return;
      on = true; sh.style.transition = "none";
    }
    dy = Math.max(0, d);
    if (e.cancelable) e.preventDefault();
    sh.style.transform = `translateY(${dy}px)`;
    ov.style.background = `rgba(10, 12, 25, ${0.45 * Math.max(0, 1 - dy / 400)})`;
  }, { passive: false });
  const end = () => {
    if (!on) { maybe = false; return; }
    on = maybe = false;
    const fast = dy > 50 && Date.now() - t0 < 250;
    sh.style.transition = "transform .2s ease";
    if (dy > 120 || fast) { sh.style.transform = "translateY(100%)"; setTimeout(() => { if (ov.isConnected) closeSheet(); }, 180); }
    else { sh.style.transform = ""; ov.style.background = ""; }
  };
  sh.addEventListener("touchend", end); sh.addEventListener("touchcancel", end);
}
function segHTML(name, options, value) {
  return `<div class="seg" data-seg="${name}">${options.map(([v, label]) => `<button type="button" data-v="${esc(v)}" class="${String(v) === String(value) ? "on" : ""}">${label}</button>`).join("")}</div>`;
}
function bindSegs(root) {
  $$(".seg", root).forEach((seg) => seg.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $$("button", seg).forEach((x) => x.classList.toggle("on", x === b));
    seg.dispatchEvent(new CustomEvent("change"));
  }));
}
const segVal = (root, name) => $(`.seg[data-seg="${name}"] .on`, root)?.dataset.v;
function whoOptions() {
  const o = S.members.map((m) => [m.id, `<span class="dot" style="background:${esc(m.color)}"></span>${esc(m.id === S.me.id ? m.display_name + " (moi)" : m.display_name)}`]);
  o.push(["both", `<span class="dot" style="background:${BOTH_COLOR}"></span>Nous deux`]);
  return o;
}

