// @ts-nocheck — fichier volontairement en JavaScript simple (copier-coller dans Supabase)
// =====================================================================
//  NousDeux — connecteur d'agendas (Supabase Edge Function)
//  Nom de la fonction à créer dans Supabase : nousdeux-agenda
//
//  ?feed=JETON   → flux iCal (Google Agenda / Calendrier Apple s'y abonnent)
//  ?sync=all     → relit les agendas Google / iCloud de tout le monde (cron)
//  ?sync=JETON   → relit tout de suite l'agenda d'une personne
//  ?ping=1       → l'appli vérifie que le connecteur est installé
//  ?vapid=1      → clé publique pour activer les notifications de l'appli
//  ?push=1       → (appelé par la base) envoie une notification aux téléphones
// =====================================================================
import ICAL from "npm:ical.js@2.2.1";

const VERSION = "2.4";
const TZ = "Europe/Paris";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

/* ------------------------- Écriture du flux iCal ------------------------- */
export function icsEscape(s) {
  return String(s ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}
function fold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts = [];
  let cur = "", len = 0;
  for (const ch of line) {
    const l = enc.encode(ch).length;
    if (len + l > (parts.length ? 74 : 75)) { parts.push(cur); cur = ""; len = 0; }
    cur += ch; len += l;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}
const utc = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
function parisParts(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(d)).map((x) => [x.type, x.value]));
  return { date: `${p.year}${p.month}${p.day}`, time: `${p.hour}:${p.minute}` };
}
function nextDay(yyyymmdd) {
  const d = new Date(Date.UTC(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8) + 1));
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

export function buildIcs({ events, tasks, members, me, now = new Date() }) {
  const name = (id) => (id == null ? "Nous deux" : members.find((m) => m.id === id)?.display_name || "?");
  const L = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NousDeux//Agenda//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:NousDeux", "X-WR-CALDESC:Notre agenda commun", "X-WR-TIMEZONE:Europe/Paris",
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M", "X-PUBLISHED-TTL:PT15M",
  ];
  const stamp = utc(now);
  for (const e of events) {
    L.push("BEGIN:VEVENT", `UID:${e.id}@nousdeux`, `DTSTAMP:${stamp}`);
    if (e.all_day) {
      const d = parisParts(e.start_at).date;
      L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${nextDay(d)}`);
    } else {
      const end = e.end_at || new Date(new Date(e.start_at).getTime() + 3600e3);
      L.push(`DTSTART:${utc(e.start_at)}`, `DTEND:${utc(end)}`);
    }
    const prefix = e.owner_id == null ? "💞 " : e.owner_id === me ? "" : `[${name(e.owner_id)}] `;
    L.push(`SUMMARY:${icsEscape(prefix + e.title)}`);
    if (e.location) L.push(`LOCATION:${icsEscape(e.location)}`);
    L.push(`DESCRIPTION:${icsEscape([`Pour : ${name(e.owner_id)}`, e.notes].filter(Boolean).join("\n"))}`);
    L.push("END:VEVENT");
  }
  for (const t of tasks) {
    const p = parisParts(t.due_at);
    L.push("BEGIN:VEVENT", `UID:tache-${t.id}@nousdeux`, `DTSTAMP:${stamp}`);
    if (p.time === "23:59") L.push(`DTSTART;VALUE=DATE:${p.date}`, `DTEND;VALUE=DATE:${nextDay(p.date)}`);
    else L.push(`DTSTART:${utc(t.due_at)}`, `DTEND:${utc(new Date(new Date(t.due_at).getTime() + 1800e3))}`);
    L.push(`SUMMARY:${icsEscape("✅ " + t.title)}`, `DESCRIPTION:${icsEscape(`Tâche pour : ${name(t.assignee_id)}`)}`);
    L.push("TRANSP:TRANSPARENT", "END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.map(fold).join("\r\n") + "\r\n";
}

/* ------------------- Lecture d'un agenda Google / iCloud ------------------- */
function toDate(t) {
  // Journée entière : on place l'événement à midi UTC pour ne jamais changer de jour
  if (t.isDate) return new Date(Date.UTC(t.year, t.month - 1, t.day, 11, 0));
  return t.toJSDate();
}
export function parseIcs(text, from, to) {
  const comp = new ICAL.Component(ICAL.parse(text));
  for (const tz of comp.getAllSubcomponents("vtimezone")) {
    try { ICAL.TimezoneService.register(new ICAL.Timezone(tz)); } catch (_) { /* fuseau déjà connu */ }
  }
  const masters = new Map();
  const exceptions = [];
  for (const ve of comp.getAllSubcomponents("vevent")) {
    const ev = new ICAL.Event(ve);
    if (ev.isRecurrenceException()) exceptions.push(ev);
    else masters.set(ev.uid || Math.random().toString(36), ev);
  }
  for (const ex of exceptions) {
    const m = masters.get(ex.uid);
    if (m) { try { m.relateException(ex); } catch (_) { /* ignorée */ } }
    else masters.set(ex.uid + "#" + ex.recurrenceId, ex);
  }
  const out = [];
  const add = (uid, item, s, e) => {
    if ((item.component.getFirstPropertyValue("status") || "").toUpperCase() === "CANCELLED") return;
    const start = toDate(s);
    let end = e ? toDate(e) : null;
    if (s.isDate && end) end = new Date(end.getTime() - 86400e3); // DTEND exclusif → dernier jour inclus
    if ((end || start) < from || start > to) return;
    out.push({
      uid, title: (item.summary || "(Sans titre)").slice(0, 300), start_at: start.toISOString(),
      end_at: end ? end.toISOString() : null, all_day: !!s.isDate, location: item.location ? String(item.location).slice(0, 300) : null,
    });
  };
  for (const ev of masters.values()) {
    if (!ev.startDate) continue;
    if (ev.isRecurring()) {
      const it = ev.iterator();
      let next, n = 0;
      while ((next = it.next()) && n++ < 20000 && out.length < 3000) {
        if (toDate(next) > to) break;
        const det = ev.getOccurrenceDetails(next);
        if (toDate(det.endDate || det.startDate) < from) continue;
        add(`${ev.uid}#${toDate(det.startDate).toISOString()}`, det.item, det.startDate, det.endDate);
      }
    } else {
      add(ev.uid, ev, ev.startDate, ev.endDate);
    }
  }
  return out;
}

/* ------------------- Notifications de l'appli (Web Push) ------------------- */
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// Clés VAPID : créées automatiquement la première fois, puis gardées dans la base
export async function makeVapidKeys() {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const raw = await crypto.subtle.exportKey("raw", kp.publicKey);
  return { publicKey: b64url(raw), privateJWK: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d } };
}
async function getVapid(db) {
  const read = async () => {
    const { data } = await db.from("app_config").select("key, value").in("key", ["vapid_public", "vapid_private"]);
    const m = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
    return m.vapid_public && m.vapid_private ? { publicKey: m.vapid_public, privateJWK: JSON.parse(m.vapid_private) } : null;
  };
  let v = await read();
  if (v) return v;
  const k = await makeVapidKeys();
  await db.from("app_config").upsert([
    { key: "vapid_public", value: k.publicKey }, { key: "vapid_private", value: JSON.stringify(k.privateJWK) },
  ], { onConflict: "key", ignoreDuplicates: true });
  return (await read()) || k;
}

// Type de notification (même logique que nd_kind côté base) : sert au style dans le téléphone
export function kindForTags(tags = []) {
  const t = new Set(tags);
  if (t.has("shopping_cart")) return "courses";
  if (t.has("memo")) return "taches_confiees";
  if (t.has("white_check_mark") || t.has("repeat")) return "taches_faites";
  if (t.has("wave")) return "relances";
  if (t.has("calendar")) return "agenda";
  if (t.has("alarm_clock") || t.has("hourglass")) return "rappels";
  if (t.has("love_letter")) return "mots";
  if (t.has("bulb")) return "envies";
  if (t.has("gift")) return "dates";
  if (t.has("file_folder")) return "coffre";
  if (t.has("sunny")) return "matin";
  if (t.has("car") || t.has("zap")) return "rapides";
  if (t.has("clock")) return "planning";
  return "test";
}

// Page à ouvrir quand on touche la notification
export function pageForTags(tags = []) {
  const t = new Set(tags);
  if (t.has("shopping_cart")) return "courses";
  if (t.has("love_letter")) return "mots";
  if (t.has("calendar") || t.has("alarm_clock")) return "agenda";
  if (t.has("bulb") || t.has("gift")) return "moments";
  if (t.has("file_folder")) return "coffre";
  if (t.has("clock")) return "planning";
  if (["memo", "white_check_mark", "repeat", "hourglass", "wave"].some((x) => t.has(x))) return "taches";
  return "accueil";
}

// Chiffrement standard des notifications (RFC 8291, « aes128gcm », exigé par Apple)
// et signature VAPID (RFC 8292). Uniquement avec Web Crypto : aucune dépendance.
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const utf8 = (s) => new TextEncoder().encode(s);
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}
export async function encryptPayload(uaPublicB64, authB64, plaintext) {
  const uaPub = unb64url(uaPublicB64), auth = unb64url(authB64);
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const as = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", as.publicKey));
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const ikm = await hkdf(auth, secret, concat(utf8("WebPush: info\0"), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, utf8("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, utf8("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(utf8(plaintext), new Uint8Array([2]))));
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPub.length;
  return concat(header, asPub, ct);
}
async function vapidAuth(vapid, endpoint, contact) {
  const enc = (o) => b64url(utf8(JSON.stringify(o)));
  const unsigned = enc({ typ: "JWT", alg: "ES256" }) + "." + enc({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact });
  const key = await crypto.subtle.importKey("jwk", { ...vapid.privateJWK, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, utf8(unsigned));
  return `vapid t=${unsigned}.${b64url(sig)}, k=${vapid.publicKey}`;
}
export async function buildPush(vapid, sub, msg, contact) {
  const payload = JSON.stringify({ title: msg.title, body: msg.message, page: pageForTags(msg.tags), kind: kindForTags(msg.tags), tag: (msg.tags || [])[0] || "nousdeux", silent: !!msg.silent, ts: Date.now() });
  return {
    endpoint: sub.endpoint,
    body: await encryptPayload(sub.p256dh, sub.auth, payload),
    headers: {
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
      TTL: "86400", Urgency: (msg.priority || 3) >= 4 ? "high" : "normal",
      Authorization: await vapidAuth(vapid, sub.endpoint, contact),
    },
  };
}

async function sendPush(db, msg) {
  const { data: sec } = await db.from("app_config").select("value").eq("key", "push_secret").maybeSingle();
  if (!sec || msg.secret !== sec.value) return json({ ok: false, error: "Refusé" }, 403);
  const { data: subs } = await db.from("push_subscriptions").select("*").eq("profile_id", msg.profile);
  if (!subs?.length) return json({ ok: true, sent: 0 });
  const vapid = await getVapid(db);
  let sent = 0, removed = 0;
  for (const sub of subs) {
    try {
      const { endpoint, headers, body } = await buildPush(vapid, sub, msg, Deno.env.get("SUPABASE_URL") || "mailto:nousdeux@example.org");
      const r = await fetch(endpoint, { method: "POST", headers, body });
      if (r.status === 404 || r.status === 410) { await db.from("push_subscriptions").delete().eq("id", sub.id); removed++; }
      else if (r.ok) { sent++; await db.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).eq("id", sub.id); }
      else console.error("Push refusé", r.status, await r.text());
    } catch (e) { console.error("Push en erreur", e); }
  }
  return json({ ok: true, sent, removed });
}

/* ------------------------------ Serveur ------------------------------ */
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function adminKey() {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    if (k.default) return k.default;
  } catch (_) { /* ancien format */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
}

async function syncOne(db, link) {
  try {
    const url = link.ics_url.trim().replace(/^webcal:\/\//i, "https://");
    const res = await fetch(url, { headers: { "User-Agent": "NousDeux/" + VERSION, Accept: "text/calendar, */*" } });
    if (!res.ok) throw new Error(`Le lien a répondu « ${res.status} » : vérifie qu'il est bien copié en entier.`);
    const text = await res.text();
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error("Ce lien n'est pas un agenda iCal. Copie bien l'« adresse secrète au format iCal ».");
    const now = Date.now();
    const items = parseIcs(text, new Date(now - 14 * 864e5), new Date(now + 180 * 864e5));
    // Agenda commun : tout reste visible et s'affiche en « Nous deux »
    const busy = link.busy_only && !link.ics_shared;
    const rows = items.map((x) => ({
      ...x, household_id: link.household_id, profile_id: link.profile_id, shared: !!link.ics_shared,
      title: busy ? "Occupé" : x.title, location: busy ? null : x.location,
    }));
    // v2.4 : on compare avec ce qui est déjà importé, pour n'ajouter que les nouveautés
    // (c'est ce qui permet de notifier « nouvel événement » dans la minute)
    const { data: old, error: oe } = await db.from("external_events")
      .select("id, uid, start_at, end_at, all_day, title, location, shared").eq("profile_id", link.profile_id);
    if (oe) throw new Error(oe.message);
    const key = (r) => r.uid + "|" + new Date(r.start_at).getTime();
    const oldBy = new Map(old.map((r) => [key(r), r]));
    const t = (v) => (v ? new Date(v).getTime() : null);
    const toInsert = [], toUpdate = [];
    const kept = new Set();
    for (const r of rows) {
      const k = key(r), o = oldBy.get(k);
      if (!o) { toInsert.push(r); continue; }
      kept.add(o.id);
      if (o.title !== r.title || (o.location || null) !== (r.location || null) || o.all_day !== r.all_day || t(o.end_at) !== t(r.end_at) || !!o.shared !== !!r.shared) toUpdate.push({ ...r, id: o.id });
    }
    const toDelete = old.filter((o) => !kept.has(o.id)).map((o) => o.id);
    for (let i = 0; i < toDelete.length; i += 200) {
      const d = await db.from("external_events").delete().in("id", toDelete.slice(i, i + 200));
      if (d.error) throw new Error(d.error.message);
    }
    for (let i = 0; i < toUpdate.length; i += 500) {
      const u = await db.from("external_events").upsert(toUpdate.slice(i, i + 500));
      if (u.error) throw new Error(u.error.message);
    }
    for (let i = 0; i < toInsert.length; i += 500) {
      const ins = await db.from("external_events").insert(toInsert.slice(i, i + 500));
      if (ins.error) throw new Error(ins.error.message);
    }
    await db.from("calendar_links").update({ synced_at: new Date().toISOString(), sync_error: null, event_count: rows.length }).eq("profile_id", link.profile_id);
    return { profile: link.profile_id, ok: true, count: rows.length, added: toInsert.length, updated: toUpdate.length, removed: toDelete.length };
  } catch (e) {
    await db.from("calendar_links").update({ synced_at: new Date().toISOString(), sync_error: String(e.message || e) }).eq("profile_id", link.profile_id);
    return { profile: link.profile_id, ok: false, error: String(e.message || e) };
  }
}

export async function handler(req) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url);
  if (url.searchParams.has("ping")) return json({ ok: true, version: VERSION });

  const { createClient } = await import("npm:@supabase/supabase-js@2.119.2");
  const db = createClient(Deno.env.get("SUPABASE_URL"), adminKey(), { auth: { persistSession: false } });

  if (url.searchParams.has("vapid")) return json({ ok: true, publicKey: (await getVapid(db)).publicKey });
  if (url.searchParams.has("push") && req.method === "POST") return sendPush(db, await req.json());

  const feed = url.searchParams.get("feed");
  if (feed) {
    const { data: link } = await db.from("calendar_links").select("*").eq("feed_token", feed).maybeSingle();
    if (!link) return new Response("Lien d'agenda inconnu", { status: 404, headers: CORS });
    const since = new Date(Date.now() - 60 * 864e5).toISOString();
    const [ev, tk, mb] = await Promise.all([
      db.from("events").select("*").eq("household_id", link.household_id).gte("start_at", since),
      db.from("tasks").select("*").eq("household_id", link.household_id).eq("done", false).not("due_at", "is", null),
      db.from("profiles").select("id, display_name").eq("household_id", link.household_id),
    ]);
    const tasks = (tk.data || []).filter((t) => t.assignee_id == null || t.assignee_id === link.profile_id);
    const body = buildIcs({ events: ev.data || [], tasks, members: mb.data || [], me: link.profile_id });
    return new Response(body, {
      headers: { ...CORS, "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="nousdeux.ics"', "Cache-Control": "no-cache, max-age=0" },
    });
  }

  const sync = url.searchParams.get("sync");
  if (sync) {
    let q = db.from("calendar_links").select("*").not("ics_url", "is", null);
    if (sync !== "all") q = q.eq("feed_token", sync);
    const { data: links, error } = await q;
    if (error) return json({ ok: false, error: error.message }, 500);
    const results = [];
    for (const l of links || []) results.push(await syncOne(db, l));
    return json({ ok: true, results });
  }
  return json({ ok: false, error: "Paramètre manquant" }, 400);
}

if (typeof Deno !== "undefined") Deno.serve(handler);
