/* ------------------------------------------------------------------ */
/* Écrans de connexion et d'accueil d'un nouveau compte                */
/* ------------------------------------------------------------------ */
function authScreen(mode = "login", info = "") {
  $("#app").innerHTML = `<div class="auth">
    <div class="logo"><img src="${asset("icons/icon-192.png")}" alt="NousDeux" width="88" height="88"></div><h1>Nous<span style="color:#8f5cf6">Deux</span></h1><p class="c">${INVITE ? "Tu as été invité(e) ! Crée ton compte pour rejoindre le foyer." : "Notre organisation à deux"}</p>
    <div class="card">
      <div class="chips"><button data-m="login" class="${mode === "login" ? "on" : ""}">Se connecter</button><button data-m="signup" class="${mode === "signup" ? "on" : ""}">Créer un compte</button></div>
      <form id="f">
        <label class="f">E-mail</label><input type="email" name="email" required autocomplete="email">
        <label class="f">Mot de passe</label><input type="password" name="pw" required minlength="6" autocomplete="${mode === "login" ? "current-password" : "new-password"}">
        <button class="btn" type="submit">${mode === "login" ? "Se connecter" : "Créer mon compte"}</button>
        <div class="err" id="err">${esc(info)}</div>
      </form>
    </div></div>`;
  $$("[data-m]").forEach((b) => (b.onclick = () => authScreen(b.dataset.m)));
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, btn = $("button[type=submit]", f);
    btn.disabled = true; $("#err").textContent = "";
    try {
      if (mode === "login") await api.signIn(f.email.value.trim(), f.pw.value);
      else {
        const r = await api.signUp(f.email.value.trim(), f.pw.value);
        if (r === "confirm") { authScreen("login", "📧 Compte créé ! Clique sur le lien reçu par e-mail, puis connecte-toi."); return; }
      }
      await boot();
    } catch (err) {
      const m = err.message || "";
      $("#err").textContent = /invalid login/i.test(m) ? "E-mail ou mot de passe incorrect." : /not confirmed/i.test(m) ? "Confirme d'abord ton e-mail (lien reçu par mail)." : /already registered/i.test(m) ? "Ce compte existe déjà : connecte-toi." : m;
      btn.disabled = false;
    }
  };
}

function onboardingScreen() {
  let mode = INVITE ? "join" : "create", color = COLORS[0];
  const draw = () => {
    $("#app").innerHTML = `<div class="auth">
      <div class="logo">🏡</div><h1>Bienvenue !</h1><p class="c">Dernière étape : votre foyer</p>
      <div class="card">
        <div class="chips"><button data-m="create" class="${mode === "create" ? "on" : ""}">Je crée le foyer</button><button data-m="join" class="${mode === "join" ? "on" : ""}">J'ai un code</button></div>
        <form id="f">
          <label class="f">Mon prénom</label><input name="name" required placeholder="Ex : Ludovic">
          <label class="f">Ma couleur</label><div class="colors">${COLORS.map((c) => `<button type="button" data-color="${c}" class="${c === color ? "on" : ""}" style="background:${c}"></button>`).join("")}</div>
          ${mode === "create"
            ? `<label class="f">Nom du foyer</label><input name="hh" placeholder="Ex : Chez nous">`
            : `<label class="f">Code d'invitation (6 caractères)</label><input name="code" required maxlength="6" value="${esc(INVITE)}" style="text-transform:uppercase;letter-spacing:.2em" placeholder="ABC123">`}
          <button class="btn" type="submit">${mode === "create" ? "Créer notre foyer" : "Rejoindre le foyer"}</button>
          <div class="err" id="err"></div>
        </form>
        <button class="link" id="out" style="margin-top:10px">Se déconnecter</button>
      </div></div>`;
    $$("[data-m]").forEach((b) => (b.onclick = () => { mode = b.dataset.m; draw(); }));
    $$("[data-color]").forEach((b) => (b.onclick = () => { color = b.dataset.color; $$("[data-color]").forEach((x) => x.classList.toggle("on", x === b)); }));
    $("#out").onclick = async () => { await api.signOut(); boot(); };
    $("#f").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      try {
        if (mode === "create") await api.createHousehold(f.hh.value.trim(), f.name.value.trim(), color);
        else await api.joinHousehold(f.code.value.trim(), f.name.value.trim(), color);
        await boot();
      } catch (err) { $("#err").textContent = err.message; }
    };
  };
  draw();
}

