/* =====================================================================
   NousDeux — application d'organisation à deux
   Agenda commun · Tâches · Courses · Notifications ntfy
   ===================================================================== */
(() => {
"use strict";

const CFG = window.NOUSDEUX_CONFIG || {};
const DEMO = !(CFG.supabaseUrl && CFG.supabaseKey);
const BOTH_COLOR = "#9b6bff";
const COLORS = ["#4f7cff", "#ff5f8f", "#2fb67c", "#ff9f1c", "#9b6bff", "#00b5d8", "#e5484d", "#6b7086"];
const TABLES = ["events", "tasks", "shopping_lists", "shopping_items", "external_events", "vault_items", "wishes", "special_dates", "love_notes", "checklists", "checklist_items", "activity", "schedule_blocks", "shopping_favorites", "children", "child_care", "child_log", "child_contacts", "health_items", "health_docs", "recipes", "event_colors", "task_notes", "night_duty"];
const FN_NAME = "nousdeux-agenda";

/* ------------------------------------------------------------------ */
/* Utilitaires                                                         */
/* ------------------------------------------------------------------ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Math.random().toString(36).slice(2) + Date.now());
const pad = (n) => String(n).padStart(2, "0");
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* rien */ } },
};

const fmtDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const fmtShort = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const fmtMonth = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fromInputs = (date, time) => { if (!date) return null; const [y, m, d] = date.split("-").map(Number); const [h, mi] = (time || "23:59").split(":").map(Number); return new Date(y, m - 1, d, h, mi).toISOString(); };
const hasTime = (iso) => iso && hm(new Date(iso)) !== "23:59";

function relDay(d) {
  const diff = Math.round((startOfDay(d) - startOfDay(new Date())) / 86400000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Demain";
  if (diff === -1) return "Hier";
  if (diff > 1 && diff < 7) return fmtShort.format(d).split(" ")[0].replace(".", "");
  return fmtShort.format(d);
}
// Jour sur deux lignes dans les listes : « dim. » puis « 29 nov. » (ou « Demain » puis « 28 nov. »)
const fmtDayMonth = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const fmtWeekday = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
function dayStamp(d) {
  const diff = Math.round((startOfDay(d) - startOfDay(new Date())) / 86400000);
  const top = diff === 0 ? "Auj." : diff === 1 ? "Demain" : diff === -1 ? "Hier" : fmtWeekday.format(d);
  return `<span class="stamp"><b>${esc(top)}</b><small>${esc(fmtDayMonth.format(d))}</small></span>`;
}
function dueLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return relDay(d) + (hasTime(iso) ? " " + hm(d) : "");
}
function nextDue(iso, rec, every = 1) {
  const base = iso ? new Date(iso) : new Date();
  const now = new Date();
  let d = new Date(base);
  const n = Math.max(1, Number(every) || 1);
  const step = () => {
    if (rec === "daily") d.setDate(d.getDate() + n);
    else if (rec === "weekly") d.setDate(d.getDate() + 7 * n);
    else if (rec === "monthly") d.setMonth(d.getMonth() + n);
    else if (rec === "yearly") d.setFullYear(d.getFullYear() + n);
  };
  step();
  while (d < startOfDay(now)) step();
  return d.toISOString();
}
const REC_LABEL = { none: "Jamais", daily: "Chaque jour", weekly: "Chaque semaine", monthly: "Chaque mois", yearly: "Chaque année" };
const REC_UNIT = { daily: ["jour", "jours"], weekly: ["semaine", "semaines"], monthly: ["mois", "mois"], yearly: ["an", "ans"] };
function recLabel(rec, n) {
  n = Number(n) || 1;
  if (!rec || rec === "none") return "";
  if (n === 1) return REC_LABEL[rec];
  return `Tous les ${n} ${REC_UNIT[rec][1]}`;
}

/* Rayons et détection automatique */
const RAYONS = [
  ["🥦 Fruits & légumes", "pomme poire banane orange citron fraise raisin tomate salade carotte courgette poivron oignon ail pomme de terre patate champignon concombre avocat légume fruit kiwi melon brocoli chou épinard haricot poireau herbe persil basilic"],
  ["🥖 Boulangerie", "pain baguette croissant brioche viennoiserie pain de mie biscotte"],
  ["🥩 Viande & poisson", "poulet boeuf bœuf porc jambon steak viande poisson saumon thon crevette lardon saucisse dinde veau agneau cabillaud"],
  ["🧀 Frais & crèmerie", "lait beurre yaourt yogourt fromage crème oeuf œuf oeufs œufs emmental mozzarella comté chèvre skyr margarine"],
  ["🍝 Épicerie", "pâte pates pâtes riz farine sucre sel poivre huile vinaigre café thé chocolat biscuit céréale confiture miel conserve sauce épice moutarde ketchup mayonnaise semoule lentille"],
  ["❄️ Surgelés", "surgelé glace pizza frites"],
  ["🥤 Boissons", "eau jus soda coca bière vin sirop"],
  ["🧴 Hygiène & beauté", "shampoing gel douche savon dentifrice brosse déodorant coton rasoir mouchoir papier toilette"],
  ["🧽 Entretien", "lessive liquide vaisselle éponge sac poubelle javel nettoyant essuie-tout adoucissant"],
  ["👶 Bébé & animaux", "couche lingette croquette pâtée litière"],
  ["📦 Autre", ""],
];
const RAYON_NAMES = RAYONS.map((r) => r[0]);
/* v3.1 : base de produits pour la saisie automatique (« oeu » → Œufs) */
const PRODUITS = [
  ["🥦 Fruits & légumes", "Pommes|Poires|Bananes|Oranges|Clémentines|Mandarines|Citrons|Citrons verts|Pamplemousse|Fraises|Framboises|Myrtilles|Mûres|Cerises|Raisin|Kiwis|Ananas|Mangue|Melon|Pastèque|Pêches|Nectarines|Abricots|Prunes|Figues|Grenade|Fruits de la passion|Litchis|Noix de coco|Avocats|Tomates|Tomates cerises|Salade|Laitue|Mâche|Roquette|Jeunes pousses|Endives|Concombre|Carottes|Courgettes|Aubergines|Poivrons|Poivron rouge|Poivron vert|Oignons|Oignons rouges|Échalotes|Ail|Pommes de terre|Patates douces|Champignons|Champignons de Paris|Brocolis|Chou-fleur|Chou|Chou rouge|Choux de Bruxelles|Épinards|Haricots verts|Petits pois|Poireaux|Céleri|Céleri-rave|Fenouil|Navets|Radis|Betteraves|Potiron|Butternut|Courge|Artichauts|Asperges|Maïs|Gingembre|Persil|Ciboulette|Coriandre|Basilic|Menthe|Thym|Romarin|Aneth|Herbes de Provence|Fruits secs|Dattes|Pruneaux|Raisins secs|Noix|Amandes|Noisettes|Noix de cajou|Pistaches|Cacahuètes|Compote|Salade composée|Soupe fraîche"],
  ["🥖 Boulangerie", "Pain|Baguette|Baguettes|Pain complet|Pain aux céréales|Pain de campagne|Pain de mie|Pain burger|Pains à hot-dog|Croissants|Pains au chocolat|Brioche|Pains au lait|Biscottes|Pain grillé|Wraps|Tortillas|Pain pita|Pain naan|Gâteau|Tarte|Galette des rois|Crêpes|Gaufres|Madeleines|Cookies frais"],
  ["🥩 Viande & poisson", "Poulet|Blancs de poulet|Cuisses de poulet|Escalopes de dinde|Dinde|Bœuf|Steaks hachés|Viande hachée|Rôti de bœuf|Bavette|Entrecôte|Bourguignon|Porc|Côtes de porc|Rôti de porc|Filet mignon|Veau|Escalopes de veau|Agneau|Gigot|Côtelettes d'agneau|Canard|Magret de canard|Lapin|Saucisses|Chipolatas|Merguez|Saucisses de Strasbourg|Knacks|Lardons|Jambon|Jambon blanc|Jambon cru|Bacon|Chorizo|Saucisson|Salami|Pâté|Rillettes|Terrine|Blanc de poulet tranché|Cordons bleus|Nuggets|Boudin|Andouillette|Poisson|Saumon|Saumon fumé|Thon|Cabillaud|Colin|Merlu|Lieu|Dorade|Bar|Truite|Sardines|Maquereau|Crevettes|Moules|Huîtres|Noix de Saint-Jacques|Calamars|Surimi|Poisson pané|Œufs de lump|Tofu|Steaks végétaux"],
  ["🧀 Frais & crèmerie", "Œufs|Lait|Lait demi-écrémé|Lait entier|Lait écrémé|Lait d'avoine|Lait d'amande|Lait de soja|Beurre|Beurre doux|Beurre demi-sel|Margarine|Crème fraîche|Crème liquide|Crème épaisse|Yaourts|Yaourts nature|Yaourts aux fruits|Yaourt grec|Skyr|Fromage blanc|Petits-suisses|Faisselle|Crème dessert|Mousse au chocolat|Riz au lait|Flan|Compotes à boire|Fromage|Fromage râpé|Emmental|Gruyère|Comté|Cheddar|Mozzarella|Burrata|Parmesan|Camembert|Brie|Coulommiers|Roquefort|Bleu|Chèvre|Bûche de chèvre|Raclette|Reblochon|Feta|Ricotta|Mascarpone|Boursin|Kiri|Vache qui rit|Babybel|Tomme|Morbier|Mimolette|Saint-Nectar|Pâte feuilletée|Pâte brisée|Pâte sablée|Pâte à pizza|Pâtes fraîches|Raviolis frais|Gnocchis|Quenelles|Houmous|Tzatziki|Guacamole|Taboulé|Salade de pâtes|Plat préparé|Jus d'orange frais|Levure fraîche"],
  ["🍝 Épicerie", "Pâtes|Spaghettis|Penne|Coquillettes|Tagliatelles|Lasagnes|Riz|Riz basmati|Riz complet|Risotto|Semoule|Boulgour|Quinoa|Lentilles|Pois chiches|Haricots rouges|Flageolets|Purée en flocons|Farine|Maïzena|Levure chimique|Sucre|Sucre en poudre|Sucre roux|Sucre glace|Cassonade|Sucre vanillé|Miel|Confiture|Pâte à tartiner|Nutella|Beurre de cacahuète|Sirop d'érable|Chocolat|Chocolat noir|Chocolat au lait|Chocolat pâtissier|Cacao en poudre|Pépites de chocolat|Céréales|Muesli|Flocons d'avoine|Granola|Biscuits|Gâteaux secs|Petits beurre|Barres de céréales|Chips|Crackers|Biscuits apéro|Olives|Cornichons|Câpres|Huile|Huile d'olive|Huile de tournesol|Huile de colza|Vinaigre|Vinaigre balsamique|Vinaigrette|Sel|Poivre|Épices|Paprika|Curry|Cumin|Cannelle|Muscade|Curcuma|Piment|Bouillon cube|Fond de veau|Moutarde|Ketchup|Mayonnaise|Sauce barbecue|Sauce soja|Sauce tomate|Coulis de tomate|Concentré de tomate|Tomates pelées|Pesto|Sauce bolognaise|Conserves|Thon en boîte|Sardines en boîte|Maïs en boîte|Petits pois en boîte|Haricots verts en boîte|Ratatouille|Cassoulet|Raviolis en boîte|Soupe|Soupe en brique|Lait concentré|Lait en poudre|Café|Café moulu|Café en grains|Capsules de café|Dosettes de café|Café soluble|Thé|Infusion|Tisane|Chocolat en poudre|Chicorée|Gélatine|Arôme vanille|Gousses de vanille|Noix de coco râpée|Poudre d'amande|Graines|Graines de chia|Graines de courge|Nouilles|Nouilles chinoises|Vermicelles|Galettes de riz|Fécule|Chapelure|Croûtons|Purée|Compote en gourde|Bonbons|Chewing-gums|Pain d'épices|Fruits au sirop|Lait de coco|Sauce curry|Mélange apéritif"],
  ["❄️ Surgelés", "Surgelés|Glaces|Glace vanille|Bâtonnets glacés|Sorbet|Pizza surgelée|Frites|Frites surgelées|Potatoes|Légumes surgelés|Épinards surgelés|Haricots verts surgelés|Petits pois surgelés|Poêlée de légumes|Poisson surgelé|Crevettes surgelées|Steaks hachés surgelés|Lasagnes surgelées|Fruits rouges surgelés|Galettes surgelées|Croissants surgelés|Glaçons|Bûche glacée|Nems|Samoussas"],
  ["🥤 Boissons", "Eau|Eau plate|Eau gazeuse|Bouteilles d'eau|Jus d'orange|Jus de pomme|Jus de raisin|Jus multifruits|Sirop|Sirop de grenadine|Sirop de menthe|Soda|Coca|Coca Zéro|Limonade|Ice Tea|Orangina|Schweppes|Perrier|Badoit|Boisson énergisante|Bière|Bière sans alcool|Cidre|Vin|Vin rouge|Vin blanc|Vin rosé|Champagne|Prosecco|Crémant|Apéritif|Pastis|Whisky|Rhum|Vodka|Gin|Porto|Kombucha|Lait chocolaté"],
  ["🧴 Hygiène & beauté", "Shampoing|Après-shampoing|Gel douche|Savon|Savon liquide|Dentifrice|Brosses à dents|Fil dentaire|Bain de bouche|Déodorant|Rasoirs|Lames de rasoir|Mousse à raser|Crème hydratante|Crème solaire|Coton|Disques de coton|Cotons-tiges|Mouchoirs|Papier toilette|Serviettes hygiéniques|Tampons|Protège-slips|Démaquillant|Lingettes démaquillantes|Gel hydroalcoolique|Pansements|Paracétamol|Sérum physiologique|Laque|Gel coiffant|Élastiques à cheveux|Vernis|Dissolvant|Parfum|Baume à lèvres"],
  ["🧽 Entretien", "Lessive|Lessive liquide|Capsules de lessive|Adoucissant|Détachant|Liquide vaisselle|Pastilles lave-vaisselle|Sel lave-vaisselle|Liquide de rinçage|Éponges|Lavettes|Essuie-tout|Sopalin|Sacs poubelle|Sacs congélation|Papier aluminium|Film alimentaire|Papier cuisson|Javel|Nettoyant multi-usage|Nettoyant vitres|Nettoyant WC|Gel WC|Désinfectant|Vinaigre blanc|Bicarbonate|Savon noir|Serpillière|Balai|Gants de ménage|Désodorisant|Bougies|Allumettes|Piles|Ampoules|Sacs de congélation|Pinces à linge|Anti-calcaire|Recharge aspirateur"],
  ["👶 Bébé & animaux", "Couches|Lingettes bébé|Lait bébé|Lait infantile|Petits pots|Compotes bébé|Céréales bébé|Biscuits bébé|Liniment|Crème change|Sérum phy|Gel lavant bébé|Coton bébé|Croquettes|Croquettes chat|Croquettes chien|Pâtée|Pâtée chat|Pâtée chien|Litière|Friandises chien|Friandises chat|Sacs à crottes"],
];
const normProd = (x) => String(x || "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9']/g, " ").replace(/\s+/g, " ").trim();
const singKey = (x) => normProd(x).replace(/([a-z])[sx]\b/g, "$1"); // « Baguettes » = « Baguette »
const PROD = PRODUITS.flatMap(([r, list]) => list.split("|").map((n) => ({ n, r, k: normProd(n) })));
const PROD_MAP = new Map(PROD.map((p) => [p.k, p]));
// abréviations courantes
const PROD_ALIAS = { pq: "Papier toilette", pdt: "Pommes de terre", "pomme de terre": "Pommes de terre", sopalin: "Sopalin", coca: "Coca", oeuf: "Œufs", oeufs: "Œufs", yop: "Yaourts", yogourt: "Yaourts", lardon: "Lardons", steak: "Steaks hachés", sel: "Sel", ble: "Boulgour", pates: "Pâtes", pate: "Pâtes", essuie: "Essuie-tout", mouchoir: "Mouchoirs", cafe: "Café", the: "Thé", eau: "Eau", pain: "Pain", jus: "Jus d'orange", pizza: "Pizza surgelée", glace: "Glaces", fromage: "Fromage", creme: "Crème fraîche", vin: "Vin", biere: "Bière" };
// Suggestions pour un début de mot : exact > commence par > un mot commence par > contient ; puis ce qu'on achète souvent
function prodSuggest(q, exclude = new Set(), max = 6) {
  const k = normProd(q); if (k.length < 2) return [];
  const freq = store.get(FREQ, {});
  const cands = PROD.map((p) => ({ ...p, f: freq[p.n] || 0 }));
  for (const [n, f] of Object.entries(freq)) if (!PROD_MAP.has(normProd(n))) cands.push({ n, r: guessRayon(n), k: normProd(n), f });
  const out = [], seen = new Set();
  const al = PROD_ALIAS[k] && PROD_MAP.get(normProd(PROD_ALIAS[k]));
  if (al && !exclude.has(singKey(al.k))) out.push({ ...al, f: freq[al.n] || 0, sc: -2 });
  for (const c of cands) {
    const sc = c.k === k ? -1 : c.k.startsWith(k) ? 0 : c.k.split(/[ '-]/).some((w) => w.startsWith(k)) ? 1 : k.length >= 3 && c.k.includes(k) ? 2 : 9;
    if (sc > 2 || exclude.has(singKey(c.k))) continue;
    out.push({ ...c, sc });
  }
  out.sort((a, b) => a.sc - b.sc || b.f - a.f || a.n.length - b.n.length);
  return out.filter((c) => !seen.has(c.k) && seen.add(c.k)).slice(0, max);
}
// « oeu » → « Œufs » quand un produit commence exactement par ce qu'on a tapé
function fixName(name) {
  const best = prodSuggest(name, new Set(), 1)[0];
  return best && best.sc <= 0 ? best.n : name;
}
function guessRayon(name) {
  const key = normProd(name);
  const hit = PROD_MAP.get(key) || PROD.filter((p) => key.startsWith(p.k + " ")).sort((a, b) => b.k.length - a.k.length)[0];
  if (hit) return hit.r;
  const n = " " + name.toLowerCase() + " ";
  for (const [ray, words] of RAYONS) {
    for (const w of words.split(" ").filter(Boolean)) {
      if (n.includes(" " + w) || n.includes(w + " ")) return ray;
    }
  }
  return "📦 Autre";
}
function parseItem(text) {
  const t = text.trim();
  const m = t.match(/^(\d+(?:[.,]\d+)?\s*(?:kg|g|l|cl|ml|x|paquets?|boîtes?|bouteilles?|pots?|sachets?)?)\s+(?:de\s+|d')?(.+)$/i);
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  if (m) return { qty: m[1].trim(), name: cap(m[2].trim()) };
  return { qty: null, name: cap(t) };
}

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

/* ------------------------------------------------------------------ */
/* Rendu principal                                                     */
/* ------------------------------------------------------------------ */
/* ---------- v3 : icônes au trait (plus d'emoji dans l'interface) ---------- */
const SVG = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  cart: '<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  check: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 12.5l3 3 5-6"/>',
  dots: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  mug: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8.5 3.5v2.5M12.5 3.5v2.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M2.5 12H5M19 12h2.5M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/>',
  book: '<path d="M5 4.5h9a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h9"/><path d="M9 8h5"/>',
  health: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M8.5 11.5h2l1-2 1.5 4 1-2h1.5"/>',
  kid: '<circle cx="12" cy="8" r="3.2"/><path d="M6.5 20c.6-3.6 2.8-5.6 5.5-5.6s4.9 2 5.5 5.6"/><path d="M10.4 6.2c.6-.9 1.6-1.4 2.6-1.1"/>',
  note: '<path d="M4 5h16v11H9l-5 4z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  house: '<path d="M4 10.5L12 4l8 6.5V20H4z"/><path d="M10 20v-5h4v5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  car: '<path d="M5 16v-5l2-5h10l2 5v5M5 16h14M6 16v2.5M18 16v2.5"/><circle cx="8.5" cy="13.2" r=".9"/><circle cx="15.5" cy="13.2" r=".9"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8 8"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  chart: '<path d="M4 20h16"/><path d="M7 16v-5M12 16V6M17 16v-8"/>',
};
const icon = (n, size = 22, w = 1.9) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[n] || ""}</svg>`;
const ROUTE_ICON = { recap: "chart", jour: "sun", recettes: "book", sante: "health", enfants: "kid", accueil: "home", agenda: "cal", taches: "check", courses: "cart", plus: "dots", mots: "note", moments: "heart", maison: "house", coffre: "folder", raccourcis: "phone", listes: "list", notifications: "bell", activite: "pulse", recherche: "search", sauvegarde: "save", reglages: "gear", agendas: "cal", planning: "clock" };
// v3.4 : photo choisie → petite image carrée (160 px, JPEG ≈ 10 Ko), recadrée au centre
function pickPhoto() {
  return new Promise((resolve) => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
    inp.onchange = () => {
      const f = inp.files?.[0]; if (!f) return resolve(null);
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        const N = 160, c = document.createElement("canvas"); c.width = c.height = N;
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        c.getContext("2d").drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, N, N);
        URL.revokeObjectURL(url); resolve(c.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast("Cette image n'a pas pu être lue"); resolve(null); };
      img.src = url;
    };
    inp.click();
  });
}
// v3.5 : image pour le chat (1600 px max, JPEG) → Blob
function pickImage(max = 1600) {
  return new Promise((resolve) => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
    inp.style.display = "none"; document.body.appendChild(inp);
    inp.onchange = () => {
      const f = inp.files?.[0]; inp.remove(); if (!f) return resolve(null);
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob((b) => resolve(b ? { blob: b, preview: c.toDataURL("image/jpeg", 0.5) } : null), "image/jpeg", 0.82);
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast("Cette image n'a pas pu être lue"); resolve(null); };
      img.src = url;
    };
    inp.click();
  });
}
// adresses temporaires des photos (valables 6 h)
const PHOTO_URL = new Map();
async function loadPhotos(root) {
  const imgs = $$("img[data-photo]", root);
  const need = [...new Set(imgs.map((i) => i.dataset.photo).filter((p) => !PHOTO_URL.has(p)))];
  if (need.length) { try { Object.entries(await api.photoUrls(need)).forEach(([p, u]) => PHOTO_URL.set(p, u)); } catch (e) { console.warn(e); } }
  imgs.forEach((i) => { const u = PHOTO_URL.get(i.dataset.photo); if (u && i.src !== u) i.src = u; });
}
function photoViewer(path) {
  const url = PHOTO_URL.get(path); if (!url) return;
  const v = document.createElement("div"); v.className = "pviewer";
  v.innerHTML = `<img src="${esc(url)}" alt=""><div class="pv-bar"><button class="pv-btn" id="pv-save">${icon("down", 18, 2.2)} Enregistrer sur le téléphone</button><button class="pv-btn" id="pv-close">Fermer</button></div>`;
  document.body.appendChild(v);
  const close = () => v.remove();
  v.onclick = (e) => { if (e.target === v) close(); };
  $("#pv-close", v).onclick = close;
  $("#pv-save", v).onclick = async () => {
    try {
      const blob = await (await fetch(url)).blob();
      const name = `NousDeux-${new Date().toISOString().slice(0, 10)}-${path.split("/").pop().slice(0, 8)}.jpg`;
      const file = new File([blob], name, { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) { await navigator.share({ files: [file] }); return; }
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      toast("Photo enregistrée dans tes téléchargements");
    } catch (e) { if (e?.name !== "AbortError") toast("Impossible d'enregistrer la photo"); }
  };
}
const kidAv = (k, big = false) => k.photo ? `<img class="kav${big ? " big" : ""}" src="${esc(k.photo)}" alt="${esc(k.name)}">` : `<span class="kav${big ? " big" : ""}" style="background:${esc(k.color)}">${esc(k.emoji)}</span>`;
const initial = (p) => esc((p?.display_name || "?").trim().charAt(0).toUpperCase());
const avatar = (p, size = 32) => p?.photo ? `<img class="avatar photo" src="${esc(p.photo)}" alt="${esc(p.display_name || "")}" style="width:${size}px;height:${size}px">` : `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px;background:${esc(p?.color || "#8e8e93")}">${initial(p)}</span>`;

const ROUTES = {
  accueil: { icon: "🏠", label: "Accueil", view: viewSpring },
  jour: { icon: "☀️", label: "Ma journée", view: viewHome, hidden: true, parent: "accueil" },
  agenda: { icon: "📅", label: "Agenda", view: viewAgenda },
  courses: { icon: "🛒", label: "Courses", view: viewShopping },
  taches: { icon: "✅", label: "Tâches", view: viewTasks },
  mots: { icon: "💌", label: "Messages", view: viewNotes },
  plus: { icon: "☰", label: "Plus", view: viewPlus },
  moments: { icon: "💞", label: "Moments", view: viewMoments, hidden: true, parent: "accueil" },
  maison: { icon: "🏠", label: "Maison", view: viewHouse, hidden: true, parent: "accueil" },
  coffre: { icon: "🗂️", label: "Coffre", view: viewVault, hidden: true, parent: "accueil" },
  raccourcis: { icon: "📲", label: "Raccourcis", view: viewShortcuts, hidden: true, parent: "accueil" },
  listes: { icon: "📋", label: "Listes", view: viewChecklists, hidden: true, parent: "accueil" },
  notifications: { icon: "🔔", label: "Notifications", view: viewNotifications, hidden: true, parent: "accueil" },
  activite: { icon: "📰", label: "Activité", view: viewActivity, hidden: true, parent: "accueil" },
  recherche: { icon: "🔎", label: "Recherche", view: viewSearch, hidden: true, parent: "accueil" },
  sauvegarde: { icon: "💾", label: "Sauvegarde", view: viewBackup, hidden: true, parent: "accueil" },
  reglages: { icon: "⚙️", label: "Réglages", view: viewSettings, hidden: true, parent: "accueil" },
  agendas: { icon: "📅", label: "Agendas", view: viewCalendars, hidden: true, parent: "accueil" },
  planning: { icon: "🕒", label: "Planning", view: viewPlanning, hidden: true, parent: "agenda" },
  enfants: { icon: "👶", label: "Enfants", view: viewKids, hidden: true, parent: "accueil" },
  sante: { icon: "🩺", label: "Santé", view: viewHealth, hidden: true, parent: "accueil" },
  recettes: { icon: "📖", label: "Recettes", view: viewRecipes, hidden: true, parent: "accueil" },
  recap: { icon: "📊", label: "Récap de la semaine", view: viewRecap, hidden: true, parent: "accueil" },
};
const route = () => (ROUTES[location.hash.slice(1)] ? location.hash.slice(1) : "accueil");
// Pages affichées en plus dans la barre latérale sur ordinateur
const SIDE_EXTRA = ["jour", "recap", "planning", "enfants", "sante", "recettes", "moments", "maison", "listes", "coffre", "notifications", "reglages"];

// v3 : retire l'emoji placé au début des titres (h1, h2, h3, intertitres)
const EMOJI_LEAD = /^(?:\s|\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|[\u{1F1E6}-\u{1F1FF}])+/u;
function sober(html) {
  return html.replace(/(<(h1|h2|h3)\b[^>]*>|<div class="group-title[^"]*"[^>]*>)([^<]*)/g, (m, open, _t, txt) => open + txt.replace(EMOJI_LEAD, ""));
}
function render() {
  ACT = null;
  const r = route();
  const y = window.scrollY;
  const keepScroll = render.last === r;
  if (r !== "mots" && S.revealedNotes?.size) S.revealedNotes.clear();
  render.last = r;
  document.body.classList.toggle("on-spring", r === "accueil");
  let { html, fab, mount } = ROUTES[r].view();
  html = sober(html);
  // v4.0 : chaque page porte l'icône colorée de son « appli »
  if (r !== "accueil" && APP_COLORS[r] && ROUTE_ICON[r]) html = html.replace("<h1>", `<h1 class="with-ic"><span class="h-ic" style="background:${APP_COLORS[r]}">${icon(ROUTE_ICON[r], 20, 2.2)}</span>`);
  $("#app").innerHTML = `
    ${api.demo ? `<div class="demo-banner">Mode démo — vous êtes <b>${esc(S.me.display_name)}</b> · <a href="#reglages" style="color:inherit">changer</a></div>` : ""}
    <main class="screen">${html}</main>
    ${fab ? `<button class="fab" id="fab" aria-label="Ajouter">+</button>` : ""}
    <nav class="bottom"><div class="side-brand"><span class="avatars">${avatar(S.me, 26)}${S.partner ? avatar(S.partner, 26) : ""}</span><b>NousDeux</b></div>${Object.entries(ROUTES).filter(([, v]) => !v.hidden).map(([k, v]) => `<a href="#${k}" data-k="${k}" class="${k === r || (ROUTES[r].parent === k && !SIDE_EXTRA.includes(r)) ? "on" : ""} ${(store.get(DOCK_KEY, null) || DOCK_DEFAULT).includes(k) ? "" : "dock-off"}" style="${(() => { const d = store.get(DOCK_KEY, null) || DOCK_DEFAULT; return d.includes(k) ? `--o:${d.indexOf(k)}` : ""; })()}"><span style="--app:${APP_COLORS[k] || (k === "accueil" ? "#5B4FE0" : "#8E8E93")}">${icon(ROUTE_ICON[k], 24)}</span>${v.label}${k === "mots" && unreadNotes() ? `<i class="badge">${unreadNotes()}</i>` : k === "plus" && backupLate() ? `<i class="badge">!</i>` : ""}</a>`).join("")}
      ${(() => { const dock = store.get(DOCK_KEY, null) || DOCK_DEFAULT; return dock.filter((k) => ROUTES[k] && ROUTES[k].hidden).map((k) => `<a href="#${k}" data-k="${k}" class="dock-only ${k === r ? "on" : ""}" style="--o:${dock.indexOf(k)}"><span style="--app:${APP_COLORS[k] || "#8E8E93"}">${icon(ROUTE_ICON[k], 24)}</span>${ROUTES[k].label}</a>`).join(""); })()}
      <div class="side-sep">Raccourcis</div>${SIDE_EXTRA.map((k) => `<a href="#${k}" class="side-only ${k === r ? "on" : ""}"><span>${icon(ROUTE_ICON[k], 20)}</span>${ROUTES[k].label}${k === "mots" && unreadNotes() ? `<i class="badge">${unreadNotes()}</i>` : ""}</a>`).join("")}
      <div class="side-me">${esc(S.me.display_name)}${S.partner ? ` &amp; ${esc(S.partner.display_name)}` : ""}</div></nav>`;
  if (fab) $("#fab").onclick = fab;
  mount?.($("#app"));
  window.scrollTo(0, keepScroll ? y : 0);
}

/* ------------------------------------------------------------------ */
/* v4.7 : balayer du doigt pour changer d'onglet, puis de page du dock */
/* ------------------------------------------------------------------ */
S.swipeDir = 0;
const dockOrder = () => (store.get(DOCK_KEY, null) || DOCK_DEFAULT).filter((k) => ROUTES[k]);
// Onglets de la page : « Calendrier | Planning », « Aujourd'hui | Demain »… (pas ceux d'un formulaire)
const pageTabs = () => [...$$("main.screen .segbar, main.screen .seg")].find((t) => !t.closest("form, .sheet") && t.offsetParent);
// Où mène un balayage : une page (on peut la dessiner à côté) ou un onglet sur place
function swipeTarget(dir) {
  const tabs = pageTabs();
  if (tabs) {
    const items = $$("a, button", tabs), i = items.findIndex((x) => x.classList.contains("on"));
    const n = i >= 0 ? items[i + dir] : null;
    if (n) { const h = n.getAttribute("href"); return h && h.startsWith("#") && ROUTES[h.slice(1)] ? { route: h.slice(1) } : { click: n }; }
  }
  const d = dockOrder(), r = route();
  let i = d.indexOf(r);
  if (i < 0) { // page hors du dock (Planning, Santé…) : on se repère sur sa page « parent »
    const pi = d.indexOf(ROUTES[r]?.parent);
    if (pi < 0) return null;
    if (dir < 0) return { route: d[pi] };
    i = pi;
  }
  return d[i + dir] ? { route: d[i + dir] } : null;
}
// Le contenu d'une page, sans l'afficher (pour la faire glisser à côté de l'actuelle)
function pageHTML(r) {
  let { html } = ROUTES[r].view();
  html = sober(html);
  if (r !== "accueil" && APP_COLORS[r] && ROUTE_ICON[r]) html = html.replace("<h1>", `<h1 class="with-ic"><span class="h-ic" style="background:${APP_COLORS[r]}">${icon(ROUTE_ICON[r], 20, 2.2)}</span>`);
  return html;
}
function swipeDots() {
  const d = dockOrder(), r = route(), cur = d.includes(r) ? r : ROUTES[r]?.parent;
  let el = $("#swipe-dots");
  if (!el) { el = document.createElement("div"); el.id = "swipe-dots"; document.body.append(el); }
  el.innerHTML = d.map((k) => `<i class="${k === cur ? "on" : ""}" style="--app:${APP_COLORS[k] || (k === "accueil" ? "#5B4FE0" : "#8E8E93")}"></i>`).join("");
  el.classList.add("show"); clearTimeout(swipeDots.t); swipeDots.t = setTimeout(() => el.classList.remove("show"), 1100);
}
(function bindSwipe() {
  // Comme un carrousel : la page actuelle suit le doigt et la suivante arrive collée à elle, d'un seul tenant
  let x0, y0, t0, mode, main, ghost, rect, tgt = {}, lastX, lastT, vx = 0;
  const W = () => innerWidth;
  const scrollsX = (el) => { for (; el && el !== document.body; el = el.parentElement) { const o = getComputedStyle(el).overflowX; if ((o === "auto" || o === "scroll") && el.scrollWidth > el.clientWidth + 2) return true; } return false; };
  const ghostFor = (dir) => {
    if (dir in tgt) return tgt[dir];
    const t = swipeTarget(dir); let g = null;
    if (t?.route) {
      try {
        g = document.createElement("div"); g.className = "sw-ghost" + (t.route === "accueil" ? " on-spring" : "");
        g.innerHTML = `<main class="screen">${pageHTML(t.route)}</main>`;
        Object.assign(g.style, { top: Math.max(0, rect.top) + "px", left: rect.left + "px", width: rect.width + "px", transform: `translateX(${dir * W()}px)` });
        document.body.append(g);
      } catch { g?.remove(); g = null; }
    }
    return (tgt[dir] = t ? { ...t, g } : null);
  };
  const clean = () => { for (const k in tgt) tgt[k]?.g?.remove(); tgt = {}; ghost = null; };
  const place = (dx, anim) => {
    const tr = anim ? `transform ${anim}ms cubic-bezier(.25,.8,.25,1)` : "none";
    main.style.transition = tr; main.style.transform = dx ? `translateX(${dx}px)` : "";
    for (const k in tgt) { const g = tgt[k]?.g; if (g) { g.style.transition = tr; g.style.transform = `translateX(${dx + k * W()}px)`; } }
  };
  document.addEventListener("touchstart", (e) => {
    mode = null; main = null;
    if (e.touches.length !== 1 || S.springEdit || $("#sheet-root")?.children.length || $(".sw-ghost")) return;
    const t = e.target, tc = e.touches[0];
    if (!t.closest("main.screen") || t.closest("input, select, textarea, [contenteditable], .no-swipe, .apps.editing") || scrollsX(t)) return;
    if (tc.clientX < 24 || tc.clientX > innerWidth - 24) return; // le bord de l'écran : geste « retour » du téléphone
    x0 = lastX = tc.clientX; y0 = tc.clientY; t0 = lastT = Date.now(); vx = 0; mode = "?"; main = $("main.screen"); tgt = {};
  }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (!mode || mode === "v") return;
    const x = e.touches[0].clientX, dx = x - x0, dy = e.touches[0].clientY - y0, now = Date.now();
    if (mode === "?") { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; mode = Math.abs(dx) > Math.abs(dy) * 1.3 ? "h" : "v"; if (mode === "v") return; rect = main.getBoundingClientRect(); }
    vx = (x - lastX) / Math.max(1, now - lastT); lastX = x; lastT = now;
    const dir = dx < 0 ? 1 : -1, t = ghostFor(dir);
    place(t ? dx : dx * 0.25); // rien de ce côté : petit effet élastique
  }, { passive: true });
  document.addEventListener("touchend", () => {
    if (mode !== "h") { mode = null; return; }
    mode = null;
    const dx = lastX - x0, dir = dx < 0 ? 1 : -1, t = tgt[dir];
    const go = t && (Math.abs(dx) > W() * 0.3 || (Math.abs(vx) > 0.35 && Math.sign(-vx) === dir));
    if (!go) { place(0, 220); setTimeout(() => { main.style.transition = ""; clean(); }, 230); return; }
    const left = W() - Math.abs(dx), ms = Math.max(120, Math.min(260, left / Math.max(Math.abs(vx), 1.4)));
    if (t.g) {
      place(-dir * W(), ms);
      setTimeout(() => {
        const keep = t.g; delete tgt[dir]; clean();
        S.swipeDir = 0; S.swipeQuiet = true; location.hash = t.route; navigator.vibrate?.(6);
        // la vraie page remplace l'image glissée, sans aucun saut
        requestAnimationFrame(() => requestAnimationFrame(() => keep.remove()));
        swipeDots();
      }, ms);
    } else { // onglet sur place (ex. Aujourd'hui / Demain) : glisse et revient de l'autre côté
      place(-dir * W(), ms);
      setTimeout(() => { clean(); t.click.click(); const m = $("main.screen"); m.style.transition = "none"; m.style.transform = `translateX(${dir * W() * 0.5}px)`; requestAnimationFrame(() => { m.style.transition = "transform 180ms cubic-bezier(.25,.8,.25,1)"; m.style.transform = ""; }); }, ms);
    }
  }, { passive: true });
})();

/* ---------- Lignes réutilisables ---------- */
// Événements NousDeux + événements importés de Google / iCloud
const allEvents = () => {
  const years = new Set([new Date().getFullYear(), S.calMonth.getFullYear()]);
  const sd = [];
  for (const d of S.special_dates || []) for (const y of years) {
    const dt = new Date(y, d.month - 1, Math.min(d.day, new Date(y, d.month, 0).getDate()), 8, 0);
    sd.push({ id: "sd-" + d.id + y, sd: true, title: `${SD_ICON[d.kind] || "⭐"} ${d.title}${d.year && d.kind !== "fete" ? ` (${y - d.year} ans)` : ""}`, start_at: dt.toISOString(), all_day: true, owner_id: null });
  }
  // Agenda commun (ex. un Google Agenda partagé) : affiché en « Nous deux », une seule fois même si vous l'avez branché tous les deux
  const seen = new Set();
  const ext = (S.external_events || []).filter((x) => !x.shared || (!seen.has(x.uid + x.start_at) && seen.add(x.uid + x.start_at)))
    .map((x) => ({ ...x, ext: true, owner_id: x.shared ? null : x.profile_id }));
  return S.events.concat(ext, sd);
};
function eventRow(ev, showDate = false) {
  const d = new Date(ev.start_at);
  const time = ev.all_day ? "Journée" : hm(d);
  const right = showDate ? `<div class="when"><b>${esc(shortDay(d))}</b><small>${esc(time)}</small></div>` : `<div class="when"><b>${esc(time)}</b></div>`;
  if (ev.sd) {
    return `<a class="row ev" href="#moments" style="color:inherit;text-decoration:none">
    <div class="bar" style="background:#E08A00"></div><div class="main"><div class="title">${esc(ev.title)}</div><div class="meta">Date importante</div></div>${right}</a>`;
  }
  if (ev.ext) {
    const from = ev.shared ? "Agenda commun" : `Agenda perso de ${esc(personName(ev.owner_id))}`;
    return `<div class="row ev ext" data-extid="${esc(ev.id)}">
    <div class="bar" style="background:${esc(evColor(ev))}"></div>
    <div class="main"><div class="title">${esc(ev.title)}</div><div class="meta">${from}${ev.location ? " · " + esc(ev.location) : ""}</div></div>${right}
  </div>`;
  }
  return `<div class="row ev" data-ev="${ev.id}">
    <div class="bar" style="background:${esc(evColor(ev))}"></div>
    <div class="main"><div class="title">${esc(ev.title)}</div>
      <div class="meta">${esc(personName(ev.owner_id))}${ev.location ? " · " + esc(ev.location) : ""}${ev.remind_minutes != null ? " · rappel" : ""}</div></div>${right}
  </div>`;
}
// « Demain », « Lun. 30 », « Mar. 1 déc. »
function shortDay(d) {
  const diff = Math.round((startOfDay(d) - startOfDay(new Date())) / 86400000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Demain";
  const w = fmtWeekday.format(d).replace(/^./, (c) => c.toUpperCase());
  return `${w} ${d.getDate()}${d.getMonth() !== new Date().getMonth() ? " " + new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(d) : ""}`;
}
// v4.15 : notes et suivi visibles directement sur la tâche (sans ouvrir la fiche)
S.taskOpen = new Set();
function taskBody(t) {
  const ns = taskNotes(t.id), open = S.taskOpen.has(t.id);
  if (!open && !ns.length && !t.notes) return "";
  const l = ns[ns.length - 1], wait = l && !t.done && /^(⏳|🔁)/.test(l.text) && Date.now() - new Date(l.created_at) > 3 * 864e5;
  const who = (n) => (n.created_by === S.me.id ? "Moi" : esc(personName(n.created_by)));
  const shown = open ? ns : ns.slice(-2);
  return `<div class="t-body ${open ? "open" : ""}" data-tbody="${t.id}">
    ${wait ? `<div class="tn-relance">🔁 À relancer : pas de nouvelles depuis ${Math.floor((Date.now() - new Date(l.created_at)) / 864e5)} jours</div>` : ""}
    ${t.notes ? `<div class="t-notes">📝 ${esc(t.notes).replace(/\n/g, "<br>")}</div>` : ""}
    ${shown.length ? `<div class="t-suivi">${!open && ns.length > 2 ? `<div class="t-more">… ${ns.length - 2} plus ancienne${ns.length - 2 > 1 ? "s" : ""}</div>` : ""}${shown.map((n) => `<div class="t-sv"><span class="t-sv-d" style="background:${esc(S.members.find((m) => m.id === n.created_by)?.color || "#888")}"></span><div><small>${esc(noteWhen(n.created_at))} · ${who(n)}</small><div>${esc(n.text)}</div></div></div>`).join("")}</div>` : ""}
    ${open ? `<div class="t-quick">${TN_QUICK.slice(0, 4).map((q) => `<button type="button" data-tq="${t.id}" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>
      <div class="t-add"><input data-tnin="${t.id}" placeholder="Ajouter au suivi…" enterkeyhint="send"><button type="button" data-tnadd="${t.id}" aria-label="Ajouter">➤</button></div>` : ""}
  </div>`;
}
async function addTaskNote(t, text) {
  text = text.trim(); if (!text) return;
  const r = await safe(() => api.insert("task_notes", { household_id: S.household.id, task_id: t.id, text }));
  const row = r && r.id ? r : { id: "tmp" + Date.now(), task_id: t.id, text };
  if (!(S.task_notes ||= []).some((n) => n.id === row.id)) S.task_notes.push({ created_by: S.me.id, created_at: new Date().toISOString(), ...row });
  render();
}
function taskRow(t) {
  const late = t.due_at && !t.done && new Date(t.due_at) < (hasTime(t.due_at) ? new Date() : startOfDay(new Date()));
  const canNudge = !t.done && t.assignee_id !== S.me.id && S.partner;
  return `<div class="row ${t.done ? "done" : ""}" data-task="${t.id}">
    <button class="check ${t.done ? "on" : ""}" data-toggle="${t.id}" aria-label="Terminer">${t.done ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>' : ""}</button>
    <div class="main" data-edit="${t.id}"><div class="title">${t.priority === 2 ? '<span class="prio" aria-label="Important"></span>' : ""}${esc(t.title)}</div>
      <div class="meta">${t.due_at ? `<span class="${late ? "late" : ""}">${esc(dueLabel(t.due_at))}</span> · ` : ""}${esc(personName(t.assignee_id))}${t.recurrence !== "none" ? ` · ${esc(recLabel(t.recurrence, t.rec_interval))}` : ""}${t.category === "maison" ? " · Maison" : ""}</div></div>
    <button class="mini-btn tx-btn ${S.taskOpen?.has(t.id) ? "on" : ""}" data-tx="${t.id}" title="Notes et suivi" aria-label="Notes et suivi">${icon("note", 18)}${taskNotes(t.id).length ? `<i>${taskNotes(t.id).length}</i>` : ""}</button>
    ${canNudge ? `<button class="mini-btn" data-nudge="${t.id}" title="Lui rappeler gentiment" aria-label="Lui rappeler">${icon("bell", 18)}</button>` : ""}
    ${taskBody(t)}
  </div>`;
}
function bindRows(root) {
  $$("[data-ev]", root).forEach((el) => (el.onclick = () => eventSheet(S.events.find((e) => e.id === el.dataset.ev))));
  $$("[data-extid]", root).forEach((el) => (el.onclick = () => { const ev = allEvents().find((e) => e.ext && String(e.id) === el.dataset.extid); if (ev) extSheet(ev); }));
  $$("[data-edit]", root).forEach((el) => (el.onclick = () => taskSheet(S.tasks.find((t) => t.id === el.dataset.edit))));
  $$("[data-toggle]", root).forEach((el) => (el.onclick = () => toggleTask(S.tasks.find((t) => t.id === el.dataset.toggle))));
  $$("[data-nudge]", root).forEach((el) => (el.onclick = () => safe(() => api.rpc("nudge_task", { p_task: el.dataset.nudge }), api.demo ? null : "👋 Rappel envoyé !")));
  // notes et suivi sur la tâche elle-même
  const tk = (id) => S.tasks.find((t) => t.id === id);
  $$("[data-tx]", root).forEach((el) => (el.onclick = (e) => { e.stopPropagation(); const id = el.dataset.tx; S.taskOpen.has(id) ? S.taskOpen.delete(id) : S.taskOpen.add(id); render(); if (S.taskOpen.has(id)) setTimeout(() => $(`[data-tnin="${id}"]`)?.focus(), 50); }));
  $$("[data-tbody]", root).forEach((el) => (el.onclick = (e) => { if (e.target.closest("input, button")) return; const id = el.dataset.tbody; if (!S.taskOpen.has(id)) { S.taskOpen.add(id); render(); } }));
  $$("[data-tq]", root).forEach((b) => (b.onclick = () => { const i = $(`[data-tnin="${b.dataset.tq}"]`, root); i.value = (i.value ? i.value.trim() + " · " : "") + b.dataset.q + " "; i.focus(); }));
  $$("[data-tnadd]", root).forEach((b) => (b.onclick = () => { const i = $(`[data-tnin="${b.dataset.tnadd}"]`, root); addTaskNote(tk(b.dataset.tnadd), i.value); }));
  $$("[data-tnin]", root).forEach((i) => i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addTaskNote(tk(i.dataset.tnin), i.value); } }));
}

/* ------------------------------------------------------------------ */
/* Vue : Accueil                                                       */
/* ------------------------------------------------------------------ */
// Chaque bloc : [identifiant, icône, nom, visible par défaut, description]
const HOME_BLOCKS = [
  ["ouest", "📍", "Qui est où ?", true, "Présence à la maison selon le planning, heure de retour"],
  ["boutons", "➕", "Boutons d'ajout rapide", true, "Événement, tâche, course"],
  ["enfants", "👶", "Enfants", true, "Qui dépose, qui récupère, sieste en cours"],
  ["aujourdhui", "📅", "Agenda d'aujourd'hui", true, ""],
  ["semaine", "🗓️", "Cette semaine", true, "Les prochains jours de l'agenda"],
  ["compteurs", "🔢", "Compteurs", true, "Courses à acheter, tâches de l'autre"],
  ["mot", "💌", "Petit mot non lu", true, "S'affiche seulement s'il y a un mot à lire"],
  ["taches", "✅", "Mes tâches du jour", true, ""],
  ["compte", "⏳", "Comptes à rebours", true, "Les événements marqués « compte à rebours »"],
  ["rappels", "🔔", "À ne pas oublier", true, "Anniversaires et échéances du coffre à venir"],
  ["messages", "🚗", "Messages rapides", false, "« Je rentre », « Je suis au supermarché »…"],
  ["ajout", "✨", "Ajout rapide en texte", false, "« dentiste mardi 14h pour elle », dictée au micro"],
  ["activite", "📰", "Ce qu'a fait l'autre", false, "Ses dernières actions (48 h)"],
  ["courses", "🛒", "Aperçu des courses", false, "Les articles à acheter, à cocher directement"],
  ["maison", "🏠", "Prochains rappels maison", false, "VMC, chaudière, entretien…"],
  ["envie", "💡", "Idée du moment", false, "Une envie tirée au hasard"],
  ["listes", "📋", "Listes en cours", false, "Les listes modèles commencées"],
];
const HOME_KEY = "nousdeux-accueil-v3";
function homeLayout() {
  const saved = store.get(HOME_KEY, null);
  const known = new Set(HOME_BLOCKS.map((b) => b[0]));
  let order = (saved?.order || []).filter((k) => known.has(k));
  if (saved && !order.includes("enfants")) order.splice(Math.max(0, order.indexOf("boutons") + 1), 0, "enfants"); // v3.2 : juste sous les boutons
  for (const b of HOME_BLOCKS) if (!order.includes(b[0])) order.push(b[0]); // nouveaux blocs ajoutés à la fin
  const hidden = new Set(saved?.hidden || HOME_BLOCKS.filter((b) => !b[3]).map((b) => b[0]));
  if (saved && !saved.hidden) for (const b of HOME_BLOCKS) if (!b[3]) hidden.add(b[0]);
  return { order, hidden };
}

function viewHome() {
  const now = new Date();
  const h = now.getHours();
  const hello = h < 6 ? "Bonne nuit" : h < 18 ? "Bonjour" : "Bonsoir";
  const endToday = addDays(startOfDay(now), 1);
  const open = S.tasks.filter((t) => !t.done);
  const L = homeLayout();

  const blocks = {
    enfants: blockKids,
    mot: blockNote,
    compte: blockCountdowns,
    ouest: blockWhereIs,
    ajout: quickAddHTML,
    messages: blockQuickMsgs,
    activite: blockActivity,
    rappels: blockReminders,
    boutons: () => `<div class="quick5">${[["ev", "cal", "Événement", "#5B4FE0"], ["task", "check", "Tâche", "#2E9E62"], ["shop", "cart", "Course", "#E08A00"], ["mot", "note", "Mot", "#D9542F"], ["rentre", "car", "Je rentre", "#1E7BE6"]]
      .map(([k, i, l, c]) => `<button data-q="${k}"><span style="color:${c}">${icon(i, 24, 2)}</span>${l}</button>`).join("")}</div>`,
    aujourdhui: () => {
      const today = allEvents().filter((e) => sameDay(e.start_at, now)).sort((a, b) => a.start_at.localeCompare(b.start_at));
      return `<div class="sect"><h2>Aujourd'hui</h2><a href="#agenda">Agenda</a></div><div class="card list">${today.length ? today.map((e) => eventRow(e)).join("") : `<div class="empty">Rien de prévu aujourd'hui.</div>`}</div>`;
    },
    taches: () => {
      const mine = open.filter((t) => isMine(t.assignee_id) && (!t.due_at || new Date(t.due_at) < endToday))
        .sort((a, b) => (a.due_at || "9").localeCompare(b.due_at || "9") || b.priority - a.priority).slice(0, 6);
      return mine.length ? `<div class="sect"><h2>À faire aujourd'hui</h2><a href="#taches">Tout voir</a></div><div class="card list">${mine.map(taskRow).join("")}</div>` : "";
    },
    compteurs: () => {
      const toBuy = S.shopping_items.filter((i) => !i.checked).length;
      const partnerCount = S.partner ? open.filter((t) => t.assignee_id === S.partner.id).length : 0;
      const names = S.shopping_items.filter((i) => !i.checked).slice(0, 3).map((i) => i.name).join(", ");
      const mineOpen = open.filter((t) => t.assignee_id === S.me.id);
      return `<div class="tiles2"><a class="tile2" href="#courses"><span class="tt"><span style="color:#E08A00">${icon("cart", 22, 2)}</span><b>${toBuy}</b></span><span class="tl">Courses</span><small>${esc(names || "Rien à acheter")}</small></a>
        <a class="tile2" href="#taches"><span class="tt"><span style="color:#2E9E62">${icon("check", 22, 2)}</span><b>${mineOpen.length}</b></span><span class="tl">Pour toi</span><small>${esc(mineOpen[0]?.title || (partnerCount ? partnerCount + " pour " + (S.partner?.display_name || "l'autre") : "Rien en attente"))}</small></a></div>`;
    },
    semaine: () => {
      const up = allEvents().filter((e) => new Date(e.start_at) > endToday && new Date(e.start_at) < addDays(startOfDay(now), 8) && !isActivity(e)).sort((a, b) => a.start_at.localeCompare(b.start_at)).slice(0, 5);
      return up.length ? `<div class="sect"><h2>À venir</h2><a href="#agenda">Agenda</a></div><div class="card list">${up.map((e) => eventRow(e, true)).join("")}</div>` : "";
    },
    courses: () => {
      const items = S.shopping_items.filter((i) => !i.checked).slice(0, 8);
      const n = S.shopping_items.filter((i) => !i.checked).length;
      return `<div class="card"><h2>🛒 Courses <a href="#courses">${n > items.length ? `+${n - items.length} › ` : "Ouvrir ›"}</a></h2>${items.length ? items.map((i) => `<div class="item"><button class="check" data-hcheck="${i.id}"></button><div class="name" data-hcheck="${i.id}">${esc(i.name)} ${i.qty ? `<span class="qty">· ${esc(i.qty)}</span>` : ""}</div></div>`).join("") : `<div class="empty">La liste est vide 🎉</div>`}</div>`;
    },
    maison: () => {
      const list = S.tasks.filter((t) => t.category === "maison" && !t.done && t.due_at).sort((a, b) => a.due_at.localeCompare(b.due_at)).slice(0, 3);
      return list.length ? `<div class="card"><h2>🏠 Rappels maison <a href="#maison">Tout voir ›</a></h2>${list.map(taskRow).join("")}</div>` : "";
    },
    envie: () => {
      const pool = (S.wishes || []).filter((w) => !w.done && w.kind !== "cadeau");
      if (!pool.length) return "";
      const w = pool[(new Date().getDate() + pool.length) % pool.length]; // change chaque jour
      return `<a class="card idea" href="#moments"><span>${WISH_KIND[w.kind]?.[0] || "✨"}</span><div><small>Idée du moment</small><b>${esc(w.title)}</b>${w.notes ? `<div class="hint">${esc(w.notes)}</div>` : ""}</div></a>`;
    },
    listes: () => {
      const cl = (S.checklists || []).map((l) => { const it = (S.checklist_items || []).filter((i) => i.checklist_id === l.id); return { l, d: it.filter((i) => i.checked).length, n: it.length }; }).filter((x) => x.d > 0 && x.d < x.n);
      return cl.length ? `<div class="card"><h2>📋 Listes en cours <a href="#listes">Ouvrir ›</a></h2>${cl.map(({ l, d, n }) => `<a class="row" href="#listes" data-openlist="${l.id}" style="color:inherit;text-decoration:none"><div class="time" style="font-size:22px">${esc(l.icon)}</div><div class="main"><div class="title">${esc(l.name)}</div><div class="progress"><i style="width:${Math.round((d / n) * 100)}%"></i></div></div><span class="chip">${d}/${n}</span></a>`).join("")}</div>` : "";
    },
  };

  const body = L.order.filter((k) => !L.hidden.has(k)).map((k) => { const h = blocks[k](); return h ? `<div class="blk blk-${k}">${h}</div>` : ""; }).join("");
  const html = `
    <div class="top home-top"><div><div class="over">${esc(fmtDay.format(now))}</div><h1>${hello} ${esc(S.me.display_name)}</h1></div>
      <div class="top-actions"><a class="icon-btn" href="#recherche" title="Rechercher" aria-label="Rechercher">${icon("search", 20)}</a><button class="icon-btn" id="customize" title="Personnaliser l'accueil" aria-label="Personnaliser l'accueil">${icon("edit", 20)}</button></div></div>
    ${blockPushInvite()}
    ${(now.getDay() === 0 && h >= 12) || (now.getDay() === 1 && h < 12) ? `<a class="card rc-banner" href="#recap"><span class="app-ic" style="background:#5856D6">${icon("chart", 22, 2)}</span><span><b>Récap de la semaine</b><small>Ce qui n'est pas fait, et ce qui change la semaine qui vient</small></span><i>›</i></a>` : ""}
    <div class="home-grid">${body || `<div class="card"><div class="empty">Ton accueil est vide. Touche le crayon pour choisir ce que tu veux voir.</div></div>`}</div>
    ${!S.partner ? `<div class="card"><h2>💌 Invite ton/ta partenaire</h2><div class="hint">Envoie-lui le lien : il contient tout pour installer l'appli et rejoindre votre foyer.</div><div class="code" style="margin-top:8px">${esc(S.household?.invite_code || "")}</div><button class="btn" id="home-share" style="margin-top:10px">Envoyer le lien d'installation</button></div>` : ""}`;
  return {
    html, mount(root) {
      bindRows(root);
      bindPushCard(root);
      $("#customize", root).onclick = homeSheet;
      $("#home-share", root)?.addEventListener("click", shareInvite);
      bindQuickAdd(root);
      bindQuickMsgs(root);
      bindKidsHome(root);
      $$("[data-cd]", root).forEach((b) => (b.onclick = () => eventSheet(S.events.find((e) => e.id === b.dataset.cd))));
      $("#push-later", root)?.addEventListener("click", () => { store.set("nousdeux-push-later", true); render(); toast("D'accord ! Tu pourras les activer dans Plus → Notifications"); });
      $('[data-q="ev"]', root)?.addEventListener("click", () => eventSheet(null));
      $('[data-q="task"]', root)?.addEventListener("click", () => taskSheet(null));
      $('[data-q="shop"]', root)?.addEventListener("click", () => { location.hash = "courses"; setTimeout(() => $("#add-item")?.focus(), 60); });
      $('[data-q="mot"]', root)?.addEventListener("click", () => { location.hash = "mots"; setTimeout(() => $("#note")?.focus(), 80); });
      $('[data-q="rentre"]', root)?.addEventListener("click", homeSheetEta);
      $$("[data-hcheck]", root).forEach((b) => (b.onclick = () => safe(() => api.update("shopping_items", b.dataset.hcheck, { checked: true }), "🛒 Dans le caddie")));
      $$("[data-openlist]", root).forEach((a) => a.addEventListener("click", () => { S.checklistId = a.dataset.openlist; }));
    },
  };
}

// Feuille « Personnaliser l'accueil » : afficher / masquer et réordonner les blocs
function homeSheet() {
  const info = Object.fromEntries(HOME_BLOCKS.map((b) => [b[0], b]));
  const rows = () => {
    const L = homeLayout();
    return L.order.map((k, i) => { const [, ic, name, , desc] = info[k]; const on = !L.hidden.has(k); return `
      <div class="he-row ${on ? "" : "off"}">
        <label><input type="checkbox" data-hv="${k}" ${on ? "checked" : ""}><span>${ic} ${esc(name)}${desc ? `<small>${esc(desc)}</small>` : ""}</span></label>
        <button class="mini-btn" data-up="${k}" ${i === 0 ? "disabled" : ""} aria-label="Monter">↑</button>
        <button class="mini-btn" data-down="${k}" ${i === L.order.length - 1 ? "disabled" : ""} aria-label="Descendre">↓</button>
      </div>`; }).join("");
  };
  openSheet(`<h3>Personnaliser l'accueil</h3>
    <p class="hint" style="margin-top:0">Coche ce que tu veux voir et range les blocs avec les flèches. C'est propre à ce téléphone.</p>
    <div class="home-edit"></div>
    <button class="btn" id="he-ok">Terminé</button>
    <button class="btn ghost" id="he-reset">Revenir à l'accueil d'origine</button>`, (root) => {
    const box = $(".home-edit", root);
    // On redessine seulement la liste (la fenêtre reste ouverte, sans clignoter)
    const paint = () => {
      box.innerHTML = rows();
      $$("[data-hv]", box).forEach((c) => (c.onchange = () => { const L = homeLayout(); c.checked ? L.hidden.delete(c.dataset.hv) : L.hidden.add(c.dataset.hv); save(L); }));
      $$("[data-up]", box).forEach((b) => (b.onclick = () => move(b.dataset.up, -1)));
      $$("[data-down]", box).forEach((b) => (b.onclick = () => move(b.dataset.down, 1)));
    };
    const save = (L) => { store.set(HOME_KEY, { order: L.order, hidden: [...L.hidden] }); render(); paint(); };
    const move = (k, d) => { const L = homeLayout(); const i = L.order.indexOf(k), j = i + d; if (j < 0 || j >= L.order.length) return; [L.order[i], L.order[j]] = [L.order[j], L.order[i]]; save(L); };
    paint();
    $("#he-ok", root).onclick = closeSheet;
    $("#he-reset", root).onclick = () => { store.del(HOME_KEY); render(); paint(); toast("Accueil d'origine rétabli"); };
  });
}

/* ------------------------------------------------------------------ */
/* Vue : Agenda                                                        */
/* ------------------------------------------------------------------ */
/* v4.8 : vue mois façon Google Agenda (les événements écrits dans les cases, les séjours en bandeau) */
const isoWeek = (d) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7); };
function evSpan(e) {
  const s0 = startOfDay(new Date(e.start_at));
  let en = e.end_at ? new Date(e.end_at) : null, last = s0;
  if (en) {
    if (e.all_day || (en.getHours() === 0 && en.getMinutes() === 0)) en = new Date(en.getTime() - 1); // fin « exclusive » à minuit
    const l = startOfDay(en); if (l > s0) last = l;
  }
  return [s0, last];
}
function monthGrid(m, sel, today) {
  const first = new Date(m.getFullYear(), m.getMonth(), 1), off = (first.getDay() + 6) % 7;
  const start = addDays(first, -off);
  const weeks = Math.ceil((off + new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()) / 7);
  const end = addDays(start, weeks * 7);
  const desk = innerWidth >= 900;
  const rowH = Math.max(86, Math.min(desk ? 160 : 132, Math.floor((innerHeight - (desk ? 220 : 300)) / weeks)));
  const N = Math.max(2, Math.floor((rowH - 26) / 18)); // lignes d'événements visibles par case
  const items = [];
  allEvents().forEach((e) => { const [a, b] = evSpan(e); if (b < start || a >= end) return; items.push({ a, b, t: e.title, c: evColor(e), ad: !!e.all_day || b > a, k: e.start_at }); });
  S.tasks.filter((t) => t.due_at && !t.done).forEach((t) => { const a = startOfDay(new Date(t.due_at)); if (a < start || a >= end) return; items.push({ a, b: a, t: t.title, c: personColor(t.assignee_id), task: true, k: t.due_at }); });
  const dn = (x, y) => Math.round((startOfDay(x) - startOfDay(y)) / 864e5);
  let rows = "";
  for (let w = 0; w < weeks; w++) {
    const ws = addDays(start, w * 7), we = addDays(ws, 6);
    const segs = items.filter((it) => it.b >= ws && it.a <= we).map((it) => ({ ...it, c1: Math.max(0, dn(it.a, ws)), c2: Math.min(6, dn(it.b, ws)), cl: it.a < ws, cr: it.b > we }))
      .sort((x, y) => (y.c2 - y.c1) - (x.c2 - x.c1) || (y.ad - x.ad) || (!!x.task - !!y.task) || String(x.k).localeCompare(String(y.k)));
    const lanes = [];
    for (const sg of segs) {
      let l = 0; while (lanes[l] && lanes[l].slice(sg.c1, sg.c2 + 1).some(Boolean)) l++;
      (lanes[l] ||= Array(7).fill(false)).fill(true, sg.c1, sg.c2 + 1); sg.l = l;
    }
    const used = [...Array(7)].map((_, c) => segs.filter((sg) => sg.c1 <= c && c <= sg.c2).reduce((mx, sg) => Math.max(mx, sg.l + 1), 0));
    const vis = (sg, c) => sg.l < N - 1 || used[c] <= N;
    let chips = "";
    for (const sg of segs) {
      // une barre peut être coupée là où une case déborde (« +2 »)
      for (let c = sg.c1; c <= sg.c2; ) {
        if (!vis(sg, c)) { c++; continue; }
        let c2 = c; while (c2 + 1 <= sg.c2 && vis(sg, c2 + 1)) c2++;
        chips += `<i class="mw-ev ${sg.task ? "task" : ""} ${sg.ad ? "" : "timed"} ${c === sg.c1 && sg.cl ? "cl" : ""} ${c2 === sg.c2 && sg.cr ? "cr" : ""}" style="grid-column:${c + 2}/${c2 + 3};grid-row:${sg.l + 2};--c:${esc(sg.c)}">${sg.task ? "✓ " : ""}${esc(sg.t)}</i>`;
        c = c2 + 1;
      }
    }
    for (let c = 0; c < 7; c++) if (used[c] > N) chips += `<i class="mw-more" style="grid-column:${c + 2};grid-row:${N + 1}">+${segs.filter((sg) => sg.c1 <= c && c <= sg.c2 && sg.l >= N - 1).length}</i>`;
    rows += `<div class="mw-row" style="height:${rowH}px;grid-template-rows:24px repeat(${N}, 16px)">
      <div class="mw-wk">${isoWeek(ws)}</div>
      ${[...Array(7)].map((_, c) => { const d = addDays(ws, c); return `<button class="mw-day ${d.getMonth() !== m.getMonth() ? "out" : ""} ${sameDay(d, today) ? "today" : ""} ${sameDay(d, sel) ? "sel" : ""}" data-day="${ymd(d)}" style="grid-column:${c + 2}"><span class="mw-n">${d.getDate()}</span></button>`; }).join("")}
      ${chips}</div>`;
  }
  return `<div class="mw"><div class="mw-dow"><span></span>${["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."].map((d, i) => `<span class="${i === (today.getDay() + 6) % 7 && sameDay(startOfDay(today), today) && today >= start && today < end ? "on" : ""}">${d}</span>`).join("")}</div>${rows}</div>`;
}
function viewAgenda() {
  const m = S.calMonth;
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const start = addDays(first, -((first.getDay() + 6) % 7));
  const today = new Date();
  const days = [];
  for (let i = 0; i < 42; i++) days.push(addDays(start, i));
  const evByDay = {};
  allEvents().forEach((e) => { const k = ymd(new Date(e.start_at)); (evByDay[k] ||= []).push(e); });
  const tasksByDay = {};
  S.tasks.filter((t) => t.due_at && !t.done).forEach((t) => { const k = ymd(new Date(t.due_at)); (tasksByDay[k] ||= []).push(t); });

  const sel = S.calSel;
  const selEvents = (evByDay[ymd(sel)] || []).sort((a, b) => (b.all_day - a.all_day) || a.start_at.localeCompare(b.start_at));
  const selTasks = tasksByDay[ymd(sel)] || [];
  const html = `
    <div class="top"><h1>Agenda</h1><button class="icon-btn today-btn" id="today" title="Revenir à aujourd'hui">Auj.</button></div>
    <div class="segbar"><a class="on" href="#agenda">Calendrier</a><a href="#planning">Planning</a></div>
    <div class="agenda-split"><div class="agenda-month">
    <div class="card">
      <div class="cal-head"><button class="icon-btn" id="prev">‹</button><h2>${esc(fmtMonth.format(m))}</h2><button class="icon-btn" id="next">›</button></div>
      ${monthGrid(m, sel, today)}
    </div>
    </div><div class="agenda-day">
    <div class="group-title">${esc(fmtDay.format(sel))}</div>
    <div class="card">
      ${selEvents.length ? selEvents.map((e) => eventRow(e)).join("") : `<div class="empty">Aucun événement ce jour-là.</div>`}
      ${selTasks.length ? `<div class="group-title" style="margin-top:10px">Tâches à faire</div>${selTasks.map(taskRow).join("")}` : ""}
    </div></div></div>
    <div class="hint" style="text-align:center">
      <span class="dot" style="background:${esc(S.me.color)}"></span> ${esc(S.me.display_name)}
      ${S.partner ? `&nbsp; <span class="dot" style="background:${esc(S.partner.color)}"></span> ${esc(S.partner.display_name)}` : ""}
      &nbsp; <span class="dot" style="background:${BOTH_COLOR}"></span> Nous deux
    </div>`;
  return {
    html, fab: () => eventSheet(null, S.calSel),
    mount(root) {
      bindRows(root);
      $("#prev", root).onclick = () => { S.calMonth = new Date(m.getFullYear(), m.getMonth() - 1, 1); render(); };
      $("#next", root).onclick = () => { S.calMonth = new Date(m.getFullYear(), m.getMonth() + 1, 1); render(); };
      $("#today", root).onclick = () => { S.calMonth = startOfDay(new Date()); S.calSel = startOfDay(new Date()); render(); };
      $$("[data-day]", root).forEach((b) => (b.onclick = () => {
        const [y, mo, d] = b.dataset.day.split("-").map(Number);
        S.calSel = new Date(y, mo - 1, d);
        if (mo - 1 !== m.getMonth()) S.calMonth = new Date(y, mo - 1, 1);
        render();
      }));
    },
  };
}

/* v4.9 : couleur des événements par nom (« Violon » → tous les « Violon ») */
const EV_COLORS = [["#D50000", "Tomate"], ["#E67C73", "Flamant"], ["#F4511E", "Mandarine"], ["#F6BF26", "Banane"], ["#33B679", "Sauge"], ["#0B8043", "Basilic"], ["#039BE5", "Paon"], ["#3F51B5", "Myrtille"], ["#7986CB", "Lavande"], ["#8E24AA", "Raisin"], ["#795548", "Cacao"], ["#616161", "Graphite"]];
const evKey = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
const colorRule = (title) => { const k = evKey(title); return k ? (S.event_colors || []).find((r) => r.key === k) : null; };
const evColor = (e) => colorRule(e.title)?.color || personColor(e.owner_id);
// Rendez-vous ou activité (et pour qui), retenu pour tous les événements du même nom
async function setKindRule(title, patch, msg) {
  const k = evKey(title); if (!k) return;
  const ex = colorRule(title);
  if (ex) await safe(() => api.update("event_colors", ex.id, patch), msg);
  else await safe(() => api.insert("event_colors", { household_id: S.household.id, key: k, label: title.trim(), color: null, ...patch }), msg);
}
function kindHTML(ev) {
  const r = colorRule(ev.title), act = isActivity(ev), auto = !r?.kind, w = r?.who || (ev.owner_id ? ev.owner_id : "both");
  return `<label class="f">C'est…</label>
    <div class="seg" id="ev-kind"><button type="button" data-kind="rdv" class="${!act ? "on" : ""}">📅 Rendez-vous</button><button type="button" data-kind="activite" class="${act ? "on" : ""}">🎨 Activité du planning</button></div>
    <p class="hint">${auto ? (act ? "Reconnu tout seul : il revient chaque semaine le même jour." : "Ponctuel : affiché comme un rendez-vous.") : "Choisi à la main pour tous les « " + esc(ev.title) + " »."} Une activité s'affiche dans le Planning et ne compte pas comme un rendez-vous dans les récaps.</p>
    <div id="ev-who" ${act ? "" : "hidden"}><label class="f">Pour qui, dans le planning ?</label>
    <div class="seg">${[[S.me.id, "Moi"], ...(S.partner ? [[S.partner.id, S.partner.display_name]] : []), ["both", "Nous deux"]].map(([v, l]) => `<button type="button" data-who="${v}" class="${w === v ? "on" : ""}">${esc(l)}</button>`).join("")}</div></div>`;
}
function bindKind(root, ev) {
  $$("[data-kind]", root).forEach((b) => (b.onclick = async () => {
    $$("[data-kind]", root).forEach((x) => x.classList.toggle("on", x === b));
    $("#ev-who", root).hidden = b.dataset.kind !== "activite";
    await setKindRule(ev.title, { kind: b.dataset.kind }, b.dataset.kind === "activite" ? `🎨 « ${ev.title} » va dans le Planning` : `📅 « ${ev.title} » est un rendez-vous`);
  }));
  $$("[data-who]", root).forEach((b) => (b.onclick = async () => {
    $$("[data-who]", root).forEach((x) => x.classList.toggle("on", x === b));
    await setKindRule(ev.title, { who: b.dataset.who, kind: "activite" }, `🎨 « ${ev.title} » : ${b.textContent}`);
  }));
}
const sameName = (title) => { const k = evKey(title); return allEvents().filter((e) => evKey(e.title) === k).length; };
function paletteHTML(title, cur) {
  return `<div class="ev-pal">${EV_COLORS.map(([c, n]) => `<button type="button" data-col="${c}" title="${n}" class="${cur === c ? "on" : ""}" style="--c:${c}"></button>`).join("")}<button type="button" data-col="" title="Couleur de la personne" class="none ${cur ? "" : "on"}">✕</button></div>`;
}
async function setColorRule(title, color) {
  const k = evKey(title); if (!k) return toast("✏️ Écris d'abord le titre");
  const ex = colorRule(title), n = sameName(title), lab = `« ${title.trim()} »`;
  if (!color) { if (ex) await safe(() => ex.kind || ex.who ? api.update("event_colors", ex.id, { color: null }) : api.remove("event_colors", ex.id), `Couleur retirée : ${lab} reprend la couleur de la personne`); return; }
  if (ex) await safe(() => api.update("event_colors", ex.id, { color, label: title.trim() }), `🎨 ${n > 1 ? `Les ${n} ${lab}` : lab} changent de couleur`);
  else await safe(() => api.insert("event_colors", { household_id: S.household.id, key: k, label: title.trim(), color }), `🎨 ${n > 1 ? `Les ${n} ${lab}` : `${lab} et les prochains du même nom`} en couleur`);
}
function bindPalette(root, getTitle) {
  $$("[data-col]", root).forEach((b) => (b.onclick = async () => {
    $$("[data-col]", b.parentElement).forEach((x) => x.classList.toggle("on", x === b));
    await setColorRule(getTitle(), b.dataset.col);
  }));
}
// Événement venu de Google / iCloud : on le montre, et on peut choisir sa couleur
function extSheet(ev) {
  const d = new Date(ev.start_at), n = sameName(ev.title);
  openSheet(`<h3>${esc(ev.title)}</h3>
    <p class="hint">${esc(fmtDay.format(d))}${ev.all_day ? "" : " · " + hm(d)}${ev.end_at && !ev.all_day ? " → " + hm(new Date(ev.end_at)) : ""}${ev.location ? `<br>📍 ${esc(ev.location)}` : ""}<br>${ev.shared ? "💞 Agenda commun (Google)" : `🔒 Agenda perso de ${esc(personName(ev.owner_id))}`}</p>
    <label class="f">Couleur${n > 1 ? ` · s'applique aux ${n} « ${esc(ev.title)} »` : ""}</label>${paletteHTML(ev.title, colorRule(ev.title)?.color)}
    <p class="hint">Les prochains « ${esc(ev.title)} » prendront aussi cette couleur, pour vous deux. Pour modifier l'événement lui-même, passe par ${ev.shared || ev.owner_id === S.me.id ? "Google Agenda" : "son agenda"}.</p>
    ${ev.all_day ? "" : kindHTML(ev)}
    <button class="btn ghost" type="button" id="close">Fermer</button>`, (root) => {
    bindPalette(root, () => ev.title);
    if (!ev.all_day) bindKind(root, ev);
    $("#close", root).onclick = closeSheet;
  });
}
function eventSheet(ev, defaultDay, preset = {}) {
  const isNew = !ev;
  const d = ev ? new Date(ev.start_at) : preset.start ? new Date(preset.start) : (() => { const x = new Date(defaultDay || new Date()); const n = new Date(); x.setHours(n.getHours() + 1, 0, 0, 0); return x; })();
  const end = ev?.end_at ? new Date(ev.end_at) : null;
  const who = ev ? (ev.owner_id ?? "both") : (preset.who ?? "both");
  ev = ev || (preset.title || preset.all_day ? { title: preset.title, all_day: preset.all_day, _p: true } : null);
  const rem = !isNew ? (ev.remind_minutes ?? "none") : (S.me.remind_default === undefined ? 30 : (S.me.remind_default ?? "none"));
  const rem2 = !isNew ? (ev.remind2_minutes ?? "none") : (S.me.remind2_default ?? "none");
  openSheet(`
    <h3>${isNew ? "Nouvel événement" : "Modifier l'événement"}</h3>
    <form id="f">
      <label class="f">Titre</label><input name="title" required value="${esc(ev?.title || "")}" placeholder="Ex : Rendez-vous chez le notaire">
      <label class="f">Couleur <small class="hint" style="font-weight:400">· pour tous les événements du même nom</small></label>${paletteHTML(ev?.title || "", colorRule(ev?.title)?.color)}${ev && !ev.all_day ? kindHTML(ev) : ""}
      <label class="f">Pour qui ?</label>${segHTML("who", whoOptions(), who)}
      <label class="f">Date</label><input type="date" name="date" required value="${ymd(d)}">
      <div class="switch"><span>Toute la journée</span><input type="checkbox" name="all_day" ${ev?.all_day ? "checked" : ""}></div>
      <div class="two" id="times" ${ev?.all_day ? 'style="display:none"' : ""}>
        <div><label class="f">Début</label><input type="time" name="start" value="${hm(d)}"></div>
        <div><label class="f">Fin (facultatif)</label><input type="time" name="end" value="${end ? hm(end) : ""}"></div>
      </div>
      <div class="two"><div><label class="f">1er rappel</label>
      <select name="remind">${remindOpts(rem)}</select></div><div><label class="f">2e rappel</label><select name="remind2">${remindOpts(rem2)}</select></div></div>
      <div class="switch"><span>⏳ Compte à rebours sur l'accueil<br><small class="hint">Ex. « Vacances dans 12 jours »</small></span><input type="checkbox" name="countdown" ${ev?.countdown ? "checked" : ""}></div>
      <label class="f">Lieu</label><input name="location" value="${esc(ev?.location || "")}" placeholder="Facultatif">
      <label class="f">Notes</label><textarea name="notes" placeholder="Facultatif">${esc(ev?.notes || "")}</textarea>
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    f.all_day.onchange = () => ($("#times", root).style.display = f.all_day.checked ? "none" : "");
    if (isNew) setTimeout(() => f.title.focus(), 150);
    bindPalette(root, () => f.title.value);
    if (ev && !ev.all_day && $("#ev-kind", root)) bindKind(root, ev);
    f.title.addEventListener("change", () => { const c = colorRule(f.title.value)?.color || ""; $$("[data-col]", root).forEach((x) => x.classList.toggle("on", x.dataset.col === c)); });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const allDay = f.all_day.checked;
      const whoV = segVal(root, "who");
      const startIso = fromInputs(f.date.value, allDay ? "08:00" : f.start.value || "09:00");
      let endIso = !allDay && f.end.value ? fromInputs(f.date.value, f.end.value) : null;
      if (endIso && endIso < startIso) endIso = null;
      const row = {
        title: f.title.value.trim(), start_at: startIso, end_at: endIso, all_day: allDay,
        owner_id: whoV === "both" ? null : whoV, location: f.location.value.trim() || null, notes: f.notes.value.trim() || null,
        remind_minutes: f.remind.value === "none" ? null : Number(f.remind.value), reminded: false, countdown: f.countdown.checked,
      };
      const r2 = remindVal(f.remind2.value);
      if (r2 != null || (ev && ev.remind2_minutes != null)) Object.assign(row, { remind2_minutes: r2, reminded2: false });
      closeSheet();
      if (isNew) await safe(() => api.insert("events", { household_id: S.household.id, ...row }), "📅 Événement ajouté");
      else await safe(() => api.update("events", ev.id, row), "Enregistré");
      S.calSel = startOfDay(new Date(row.start_at));
      S.calMonth = new Date(S.calSel.getFullYear(), S.calSel.getMonth(), 1);
    };
    $("#del", root)?.addEventListener("click", async () => { if (confirm("Supprimer cet événement ?")) { closeSheet(); await safe(() => api.remove("events", ev.id), "Supprimé"); } });
  });
}

/* ------------------------------------------------------------------ */
/* Vue : Tâches                                                        */
/* ------------------------------------------------------------------ */
function viewTasks() {
  const f = S.taskFilter;
  const keep = (t) => f === "all" || (f === "both" ? t.assignee_id == null : t.assignee_id === f);
  const list = S.tasks.filter(keep);
  const open = list.filter((t) => !t.done);
  const now = new Date(), sod = startOfDay(now), eod = addDays(sod, 1);
  const isLate = (t) => t.due_at && new Date(t.due_at) < (hasTime(t.due_at) ? now : sod);
  const sortDue = (a, b) => a.due_at.localeCompare(b.due_at) || b.priority - a.priority;
  const groups = [
    ["En retard", open.filter(isLate).sort(sortDue), "late"],
    ["Aujourd'hui", open.filter((t) => t.due_at && !isLate(t) && new Date(t.due_at) < eod).sort(sortDue)],
    ["À venir", open.filter((t) => t.due_at && new Date(t.due_at) >= eod).sort(sortDue)],
    ["Sans date", open.filter((t) => !t.due_at).sort((a, b) => b.priority - a.priority || (a.created_at || "").localeCompare(b.created_at || ""))],
  ];
  const done = list.filter((t) => t.done).sort((a, b) => (b.done_at || "").localeCompare(a.done_at || ""));
  const chips = [["all", "Tout"], ...S.members.map((m) => [m.id, `<span class="dot" style="background:${esc(m.color)}"></span>${esc(m.display_name)}`]), ["both", `<span class="dot" style="background:${BOTH_COLOR}"></span>Nous deux`]];
  const html = `
    <div class="top"><div><h1>Tâches</h1><div class="sub">${open.length} à faire</div></div></div>
    <div class="chips">${chips.map(([v, l]) => `<button data-f="${esc(v)}" class="${f === v ? "on" : ""}">${l}</button>`).join("")}</div>
    ${groups.filter((g) => g[1].length).map(([title, items, cls]) => `<div class="group-title ${cls || ""}">${title} · ${items.length}</div><div class="card">${items.map(taskRow).join("")}</div>`).join("")}
    ${!open.length ? `<div class="card"><div class="empty">Aucune tâche ici. Appuie sur + pour en ajouter une.</div></div>` : ""}
    ${done.length ? `<button class="link" id="show-done" style="margin:14px 4px">${S.showDone ? "▾" : "▸"} Terminées (${done.length})</button>
      ${S.showDone ? `<div class="card">${done.slice(0, 30).map(taskRow).join("")}</div>${done.length ? `<button class="btn ghost" id="purge">🧹 Effacer les tâches terminées</button>` : ""}` : ""}` : ""}`;
  return {
    html, fab: () => taskSheet(null),
    mount(root) {
      bindRows(root);
      $$("[data-f]", root).forEach((b) => (b.onclick = () => { S.taskFilter = b.dataset.f; render(); }));
      $("#show-done", root)?.addEventListener("click", () => { S.showDone = !S.showDone; render(); });
      $("#purge", root)?.addEventListener("click", async () => { if (confirm(`Effacer ${done.length} tâche(s) terminée(s) ?`)) await safe(() => api.remove("tasks", done.map((t) => t.id)), "Nettoyé 🧹"); });
    },
  };
}

async function toggleTask(t) {
  if (!t) return;
  if (!t.done && t.recurrence !== "none") {
    const next = nextDue(t.due_at, t.recurrence, t.rec_interval);
    await safe(() => api.update("tasks", t.id, { done_at: new Date().toISOString(), done_by: S.me.id, due_at: next, remind_sent: false }), `🔁 Fait ! Prochaine fois : ${dueLabel(next)}`);
    return;
  }
  const done = !t.done;
  await safe(() => api.update("tasks", t.id, { done, done_at: done ? new Date().toISOString() : null, done_by: done ? S.me.id : null }), done ? "✅ Bien joué !" : null);
}

/* v4.10 : suivi des tâches (notes datées) */
const TN_QUICK = ["📞 Appelé", "✉️ Envoyé", "⏳ En attente de réponse", "📅 Rendez-vous pris", "💶 Devis reçu", "🔁 À relancer"];
const taskNotes = (id) => (S.task_notes || []).filter((n) => n.task_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at));
const fmtNoteDay = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
function noteWhen(iso) {
  const d = new Date(iso), diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 864e5);
  const day = diff === 0 ? "Aujourd'hui" : diff === 1 ? "Hier" : fmtNoteDay.format(d) + (d.getFullYear() !== new Date().getFullYear() ? " " + d.getFullYear() : "");
  return `${day} · ${hm(d)}`;
}
function notesHTML(id) {
  const ns = taskNotes(id);
  return ns.length ? ns.map((n) => {
    const p = S.members.find((m) => m.id === n.created_by);
    return `<div class="tn"><span class="tn-dot" style="background:${esc(p?.color || "#888")}"></span><div class="tn-b"><div class="tn-h"><b>${n.created_by === S.me.id ? "Moi" : esc(p?.display_name || "?")}</b><small>${esc(noteWhen(n.created_at))}</small>${n.created_by === S.me.id ? `<button type="button" class="tn-del" data-tndel="${n.id}" aria-label="Effacer">✕</button>` : ""}</div><div class="tn-t">${esc(n.text).replace(/\n/g, "<br>")}</div></div></div>`;
  }).join("") : `<p class="hint" style="margin:4px 0 8px">Rien pour l'instant. Note ici chaque étape : appel passé, devis reçu, réponse attendue…</p>`;
}
function bindNotes(root, t) {
  const box = $("#tn-list", root), ta = $("#tn-text", root);
  const refresh = () => { box.innerHTML = notesHTML(t.id); bindDel(); };
  const bindDel = () => $$("[data-tndel]", box).forEach((b) => (b.onclick = async () => {
    S.task_notes = (S.task_notes || []).filter((n) => n.id !== b.dataset.tndel); refresh();
    await safe(() => api.remove("task_notes", b.dataset.tndel));
  }));
  bindDel();
  $$("[data-tnq]", root).forEach((b) => (b.onclick = () => { ta.value = (ta.value ? ta.value.trim() + " · " : "") + b.dataset.tnq + " "; ta.focus(); }));
  $("#tn-add", root).onclick = async () => {
    const text = ta.value.trim(); if (!text) return ta.focus();
    ta.value = "";
    const r = await safe(() => api.insert("task_notes", { household_id: S.household.id, task_id: t.id, text }));
    const row = r && r.id ? r : { id: "tmp" + Date.now(), task_id: t.id, text, created_by: S.me.id, created_at: new Date().toISOString() };
    if (!(S.task_notes ||= []).some((n) => n.id === row.id)) S.task_notes.push({ created_by: S.me.id, created_at: new Date().toISOString(), ...row });
    refresh(); box.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
}
function taskSheet(t, preset = {}) {
  const isNew = !t;
  t = t || (Object.keys(preset).length ? { ...preset, _preset: true } : null);
  const who = t ? (t.assignee_id ?? "both") : (S.taskFilter !== "all" ? S.taskFilter : S.me.id);
  const due = t?.due_at ? new Date(t.due_at) : null;
  openSheet(`
    <h3>${isNew ? "Nouvelle tâche" : "Modifier la tâche"}</h3>
    <form id="f">
      <label class="f">Quoi ?</label><input name="title" required value="${esc(t?.title || "")}" placeholder="Ex : Appeler le plombier">
      <label class="f">Qui s'en occupe ?</label>${segHTML("who", whoOptions(), who)}
      <label class="f">Échéance</label>
      <div class="chips" id="quick-due">
        <button type="button" data-d="0">Aujourd'hui</button><button type="button" data-d="1">Demain</button>
        <button type="button" data-d="7">Dans 1 semaine</button><button type="button" data-d="x">Pas de date</button>
      </div>
      <div class="two">
        <div><input type="date" name="date" value="${due ? ymd(due) : ""}"></div>
        <div><input type="time" name="time" value="${due && hasTime(t.due_at) ? hm(due) : ""}" placeholder="Heure"></div>
      </div>
      <div class="hint">Avec une heure, vous recevez une notification à ce moment-là.</div>
      <label class="f">Priorité</label>${segHTML("prio", [[0, "Basse"], [1, "Normale"], [2, "🔴 Haute"]], t?.priority ?? 1)}
      <label class="f">Répéter</label>
      <div class="two">
        <select name="rec">${Object.entries(REC_LABEL).map(([v, l]) => `<option value="${v}" ${v === (t?.recurrence || "none") ? "selected" : ""}>${l}</option>`).join("")}</select>
        <label class="every" id="every" ${!t?.recurrence || t.recurrence === "none" ? 'style="visibility:hidden"' : ""}>tous les <input type="number" name="every" min="1" max="60" value="${t?.rec_interval || 1}"></label>
      </div>
      <label class="f">Notes</label><textarea name="notes" placeholder="Facultatif">${esc(t?.notes || "")}</textarea>
      ${isNew ? "" : `<div class="tn-box">
        <label class="f">💬 Suivi <small class="hint" style="font-weight:400">· daté, visible par vous deux</small></label>
        <div id="tn-list">${notesHTML(t.id)}</div>
        <div class="chips tn-quick">${TN_QUICK.map((q) => `<button type="button" data-tnq="${esc(q)}">${esc(q)}</button>`).join("")}</div>
        <div class="tn-new"><textarea id="tn-text" rows="2" placeholder="Ex : Appelé, il passe jeudi à 14h"></textarea><button type="button" class="btn small" id="tn-add">Ajouter</button></div>
      </div>`}
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    if (!isNew) bindNotes(root, t);
    bindSegs(root);
    const f = $("#f", root);
    if (isNew && !t?._preset) setTimeout(() => f.title.focus(), 150);
    f.rec.onchange = () => ($("#every", root).style.visibility = f.rec.value === "none" ? "hidden" : "visible");
    $$("#quick-due button", root).forEach((b) => (b.onclick = () => {
      if (b.dataset.d === "x") { f.date.value = ""; f.time.value = ""; } else f.date.value = ymd(addDays(new Date(), Number(b.dataset.d)));
    }));
    f.onsubmit = async (e) => {
      e.preventDefault();
      const whoV = segVal(root, "who");
      const row = {
        title: f.title.value.trim(), assignee_id: whoV === "both" ? null : whoV,
        due_at: fromInputs(f.date.value, f.time.value), priority: Number(segVal(root, "prio")),
        recurrence: f.rec.value, rec_interval: Math.max(1, Number(f.every.value) || 1), notes: f.notes.value.trim() || null, remind_sent: false,
        category: t?.category || null,
      };
      if (row.recurrence !== "none" && !row.due_at) row.due_at = fromInputs(ymd(new Date()), null);
      closeSheet();
      if (isNew) await safe(() => api.insert("tasks", { household_id: S.household.id, done: false, ...row }), "📝 Tâche ajoutée");
      else await safe(() => api.update("tasks", t.id, row), "Enregistré");
    };
    $("#del", root)?.addEventListener("click", async () => { if (confirm("Supprimer cette tâche ?")) { closeSheet(); await safe(() => api.remove("tasks", t.id), "Supprimée"); } });
  });
}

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

/* ------------------------------------------------------------------ */
/* Version 1.2 : Plus · Petits mots · Moments · Maison · Coffre        */
/* ------------------------------------------------------------------ */
const SD_ICON = { anniv: "🎂", mariage: "💍", fete: "🎉", autre: "⭐" };
const SD_LABEL = { anniv: "Anniversaire", mariage: "Mariage", fete: "Fête", autre: "Autre" };
const WISH_KIND = { resto: ["🍽️", "Restos"], sortie: ["🎟️", "Sorties"], weekend: ["🧳", "Week-ends"], film: ["🎬", "Films & séries"], cadeau: ["🎁", "Idées cadeaux"], autre: ["✨", "Autres"] };
const VAULT_CAT = { wifi: ["📶", "Wifi"], contact: ["📞", "Contacts"], contrat: ["📄", "Contrats"], document: ["🪪", "Papiers"], garantie: ["🧾", "Garanties"], autre: ["📌", "Autre"] };
const NOTE_COLORS = ["#ffe58f", "#ffc9de", "#b7eb8f", "#bae0ff", "#d3adf7"];
const fmtDM = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const fmtDMY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const back = (title, sub = "") => `<div class="top"><div class="back-title"><a class="icon-btn" href="#accueil" aria-label="Retour">‹</a><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ""}</div></div></div>`;
S.momentsTab = "envies"; S.wishKind = "all"; S.vaultCat = "all";

const unreadNotes = () => (S.love_notes || []).filter((n) => n.from_id !== S.me?.id && !n.read_at).length;
function nextOcc(d) {
  const t = startOfDay(new Date());
  for (const y of [t.getFullYear(), t.getFullYear() + 1]) {
    const x = new Date(y, d.month - 1, Math.min(d.day, new Date(y, d.month, 0).getDate()));
    if (x >= t) return x;
  }
}
const daysUntil = (date) => Math.round((startOfDay(date) - startOfDay(new Date())) / 86400000);
const inLabel = (n) => (n === 0 ? "Aujourd'hui !" : n === 1 ? "Demain" : `Dans ${n} j`);
const visibleDates = () => (S.special_dates || []).filter((d) => !d.only_me || d.created_by === S.me.id);
const dateFromYMD = (v) => { const [y, m, d] = v.split("-").map(Number); return new Date(y, m - 1, d); };

/* Blocs de la page d'accueil (v1.8 : personnalisable) */
function blockPushInvite() {
  if (api.demo || !PUSH_OK || !S.push.checked || S.push.subscribed || Notification.permission !== "default" || store.get("nousdeux-push-later", false)) return "";
  return `<div class="card push-invite"><h2>🔔 Active les notifications</h2><p class="hint" style="margin:0 0 10px">Sois prévenu quand ${esc(S.partner?.display_name || "l'autre")} ajoute une course, t'écrit un petit mot ou te confie une tâche.</p>
      <div class="two"><button class="btn ghost" id="push-later" style="margin:0">Plus tard</button><button class="btn" id="push-on" style="margin:0">Activer</button></div></div>`;
}
function blockNote() {
  const note = (S.love_notes || []).filter((n) => n.from_id !== S.me.id && !n.read_at).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (!note) return "";
  const who = S.members.find((m) => m.id === note.from_id);
  const t = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(new Date(note.created_at));
  return `<a class="card noterow" href="#mots">${avatar(who, 36)}<div class="tx"><small>${note.hidden ? "Mot secret" : "Mot"} de ${esc(personName(note.from_id))} · ${t}</small><b>${note.hidden ? "Touche pour le découvrir" : esc(note.body)}</b></div><span class="unread"></span></a>`;
}
function blockReminders() {
  const soon = visibleDates().map((d) => ({ d, n: daysUntil(nextOcc(d)) })).filter((x) => x.n <= 14).sort((a, b) => a.n - b.n);
  const exp = (S.vault_items || []).filter((v) => v.expires_on).map((v) => ({ v, n: daysUntil(dateFromYMD(v.expires_on)) })).filter((x) => x.n <= 30).sort((a, b) => a.n - b.n);
  if (!soon.length && !exp.length) return "";
  return `<div class="card"><h2>🔔 À ne pas oublier</h2>
      ${soon.map(({ d, n }) => `<a class="row" href="#moments" style="color:inherit;text-decoration:none"><div class="time">${SD_ICON[d.kind] || "⭐"}</div><div class="main"><div class="title">${esc(d.title)}</div><div class="meta">${esc(fmtDM.format(nextOcc(d)))}${d.only_me ? " · 🤫 surprise" : ""}</div></div><span class="chip ${n <= 2 ? "late" : ""}">${inLabel(n)}</span></a>`).join("")}
      ${exp.map(({ v, n }) => `<a class="row" href="#coffre" style="color:inherit;text-decoration:none"><div class="time">${VAULT_CAT[v.category]?.[0] || "📌"}</div><div class="main"><div class="title">${esc(v.title)}</div><div class="meta">Expire le ${esc(fmtDMY.format(dateFromYMD(v.expires_on)))}</div></div><span class="chip ${n <= 7 ? "late" : ""}">${n < 0 ? "Expiré" : inLabel(n)}</span></a>`).join("")}
    </div>`;
}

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

/* ------------------------------------------------------------------ */
/* v4.5 : récap de la semaine (le dimanche soir)                       */
/* ------------------------------------------------------------------ */
S.recapShift = 0;
// Du vendredi au dimanche : la semaine passée = celle qui se termine. Du lundi au jeudi : la précédente.
const recapMonday = () => addDays(mondayOf(addDays(startOfDay(new Date()), 3)), 7 * S.recapShift);
const fmtRDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric" });
const fmtRShort = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const habituel = (b) => b.weekdays && (b.every_weeks || 1) <= 1 && !b.exception_of;
const hh = (b) => `${minLabel(b.start_min)}–${minLabel(b.end_min)}`;
// Ce qui change dans le planning d'une personne, ce jour-là, par rapport au même jour de la semaine passée
function planDiff(pid, d) {
  const all = dayBlocks(pid, d);
  const list = (x) => dayBlocks(pid, x).filter((b) => b.kind !== "trajet" && !b.cancelled);
  const sig = (b) => `${b.label}|${b.start_min}|${b.end_min}`;
  const A = list(d), B = list(addDays(d, -7));
  const add = A.filter((a) => !B.some((b) => sig(b) === sig(a)));
  const rem = B.filter((b) => !A.some((a) => sig(a) === sig(b)) && !(b.on_date && !b.exception_of)); // un ponctuel passé n'est pas un manque
  const out = [];
  for (const a of add) {
    const note = a.note ? ` · ${esc(a.note)}` : "";
    const i = rem.findIndex((b) => b.label === a.label);
    if (i >= 0) { const b = rem.splice(i, 1)[0]; out.push(habituel(a) ? ["↩️", `${esc(a.label)} : ${hh(a)} au lieu de ${hh(b)}`, "retour à l'habituel"] : ["⚡", `${esc(a.label)} : <b>${hh(a)}</b> au lieu de ${hh(b)}${note}`]); }
    else out.push(["➕", `${esc(a.label)} <b>${hh(a)}</b>${note}`, a.on_date ? "seulement ce jour-là" : (a.every_weeks || 1) > 1 ? rythme(a.every_weeks) : habituel(a) ? "retour à l'habituel" : ""]);
  }
  for (const b of rem) { const c = all.find((x) => x.cancelled && x.label === b.label); out.push(["🚫", `Pas de ${esc(b.label.toLowerCase())} (${hh(b)})${c?.note ? ` · ${esc(c.note)}` : ""}`, (b.every_weeks || 1) > 1 ? rythme(b.every_weeks) : ""]); }
  return out;
}
const whoTxt = (c) => (c.who === S.me.id ? "toi" : esc(personName(c.who)));
function kidsDiff(d) {
  const out = [];
  const na = nightWho(d), nb = nightWho(addDays(d, -7));
  if (na !== nb && (na || nb)) out.push(["🌙", na ? `${na === S.me.id ? "Tu te lèves" : esc(personName(na)) + " se lève"} cette nuit-là` : "Personne de prévu pour la nuit", nb ? `la semaine passée : ${nb === S.me.id ? "toi" : esc(personName(nb))}` : "rien de prévu la semaine passée"]);
  for (const k of kids()) for (const kind of ["depose", "recupere"]) {
    const a = careFor(k, d, kind), b = careFor(k, addDays(d, -7), kind);
    if ((!a && !b) || (a && b && a.who === b.who && a.time_min === b.time_min)) continue;
    const v = kind === "depose" ? "dépose" : "récupère";
    out.push(a ? [kind === "depose" ? "🎒" : "🚗", `${a.who === S.me.id ? "Tu" : esc(personName(a.who))} ${a.who === S.me.id ? (kind === "depose" ? "déposes" : "récupères") : v} <b>${esc(k.name)}</b> à <b>${minLabel(a.time_min)}</b>`, b ? `la semaine passée : ${whoTxt(b)} à ${minLabel(b.time_min)}` : "pas prévu la semaine passée"]
      : ["❓", `Personne de prévu pour ${kind === "depose" ? "déposer" : "récupérer"} <b>${esc(k.name)}</b>`, `la semaine passée : ${whoTxt(b)} à ${minLabel(b.time_min)}`]);
  }
  return out;
}
const healthWho = (x) => (x.child_id ? kids().find((k) => k.id === x.child_id)?.name || "" : x.profile_id ? (x.profile_id === S.me.id ? "toi" : personName(x.profile_id)) : "");
const rcRow = ([ic, t, meta], right = "") => `<div class="row rc"><div class="rc-ic">${ic}</div><div class="main"><div class="title">${t}</div>${meta ? `<div class="meta">${meta}</div>` : ""}</div>${right}</div>`;
const rcSect = (title, href, rows, extra = "") => rows.length ? `<div class="sect"><h2>${title}</h2>${href ? `<a href="#${href}">Ouvrir</a>` : ""}</div><div class="card list">${rows.join("")}</div>${extra}` : "";

function recapData() {
  const N = recapMonday(), P = addDays(N, -7), E = addDays(N, 7);
  const inR = (d, a, b) => d >= a && d < b;
  // ---- semaine passée : pas fait
  const tasksLate = S.tasks.filter((t) => !t.done && t.due_at && new Date(t.due_at) < N).sort((a, b) => a.due_at.localeCompare(b.due_at));
  const shop = S.shopping_items.filter((i) => !i.checked && new Date(i.created_at || Date.now()) < N);
  const shopOld = shop.filter((i) => new Date(i.created_at || Date.now()) < P);
  const healthLate = (S.health_items || []).filter((x) => !x.done_date && x.due_date && dateFromYMD(x.due_date) < N).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const notes = (S.love_notes || []).filter((n) => n.from_id !== S.me.id && !n.read_at);
  const lists = (S.checklists || []).map((l) => { const it = (S.checklist_items || []).filter((i) => i.checklist_id === l.id); return { l, d: it.filter((i) => i.checked).length, n: it.length }; }).filter((x) => x.d > 0 && x.d < x.n);
  // ---- semaine qui vient
  const evs = (from, to) => allEvents().filter((e) => inR(new Date(e.start_at), from, to) && !isActivity(e)).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const evNext = evs(N, E), evPrev = evs(P, N);
  const days = [...Array(7)].map((_, i) => addDays(N, i));
  const people = [S.me, S.partner].filter(Boolean);
  const plan = days.map((d) => ({ d, rows: people.flatMap((m) => planDiff(m.id, d).map((r) => [r[0], `${people.length > 1 ? `<span class="rc-who" style="background:${esc(m.color || "#888")}">${m.id === S.me.id ? "Moi" : esc(m.display_name)}</span> ` : ""}${r[1]}`, r[2]])) })).filter((x) => x.rows.length);
  const kid = days.map((d) => ({ d, rows: kidsDiff(d) })).filter((x) => x.rows.length);
  const healthNext = (S.health_items || []).filter((x) => !x.done_date && x.due_date && inR(dateFromYMD(x.due_date), N, E)).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const tasksNext = S.tasks.filter((t) => !t.done && t.due_at && inR(new Date(t.due_at), N, E)).sort((a, b) => a.due_at.localeCompare(b.due_at));
  return { N, P, E, tasksLate, shop, shopOld, healthLate, notes, lists, evNext, evPrev, plan, kid, healthNext, tasksNext };
}

function viewRecap() {
  const r = recapData();
  const late = r.tasksLate.length + (r.shop.length ? 1 : 0) + r.healthLate.length + (r.notes.length ? 1 : 0) + r.lists.length;
  const news = r.plan.reduce((s, x) => s + x.rows.length, 0) + r.kid.reduce((s, x) => s + x.rows.length, 0) + r.evNext.length + r.healthNext.length;
  const dayBlock = (arr) => arr.map(({ d, rows }) => `<div class="rc-day">${esc(fmtRDay.format(d))}</div>${rows.map((x) => rcRow(x)).join("")}`);
  const past = [
    rcSect(`Tâches pas faites (${r.tasksLate.length})`, "taches", r.tasksLate.map(taskRow)),
    rcSect("Courses", "courses", r.shop.length ? [rcRow(["🛒", `<b>${r.shop.length}</b> article${r.shop.length > 1 ? "s" : ""} encore sur la liste`, esc(r.shop.slice(0, 8).map((i) => i.name).join(", ")) + (r.shop.length > 8 ? "…" : "") + (r.shopOld.length ? ` · dont ${r.shopOld.length} depuis plus d'une semaine` : "")])] : []),
    rcSect("Santé en retard", "sante", r.healthLate.map((x) => rcRow(["🩺", esc(x.title) + (healthWho(x) ? ` · ${esc(healthWho(x))}` : ""), `prévu le ${esc(fmtDM.format(dateFromYMD(x.due_date)))}`]))),
    rcSect("Messages", "mots", r.notes.length ? [rcRow(["💌", `<b>${r.notes.length}</b> message${r.notes.length > 1 ? "s" : ""} pas lu${r.notes.length > 1 ? "s" : ""}`])] : []),
    rcSect("Listes pas finies", "listes", r.lists.map(({ l, d, n }) => rcRow([esc(l.icon), esc(l.name), `${d}/${n} cochés`]))),
  ].join("");
  const next = [
    rcSect(`Agenda : ${r.evNext.length} rendez-vous`, "agenda", r.evNext.map((e) => eventRow(e, true)), `<p class="hint rc-cmp">La semaine passée : ${r.evPrev.length} rendez-vous.</p>`),
    rcSect("Planning : ce qui change", "planning", dayBlock(r.plan)),
    rcSect("Enfants : qui dépose, qui récupère", "enfants", dayBlock(r.kid)),
    rcSect("Santé", "sante", r.healthNext.map((x) => rcRow(["🩺", esc(x.title) + (healthWho(x) ? ` · ${esc(healthWho(x))}` : ""), esc(fmtRDay.format(dateFromYMD(x.due_date)))]))),
    rcSect(`Tâches prévues (${r.tasksNext.length})`, "taches", r.tasksNext.map(taskRow)),
  ].join("");
  const range = (a) => `${fmtRShort.format(a)} → ${fmtRShort.format(addDays(a, 6))}`;
  const html = `${back("Récap de la semaine", "Ce qui n'est pas fait, et ce qui change")}
    <div class="rc-nav"><button class="icon-btn" id="rc-prev" aria-label="Semaine d'avant">‹</button><span>${S.recapShift ? "Autre semaine" : "Cette fois-ci"}</span><button class="icon-btn" id="rc-next" aria-label="Semaine d'après">›</button></div>
    <div class="rc-sum"><div><b>${late}</b><small>pas fait</small></div><div><b>${news}</b><small>inhabituel${news > 1 ? "s" : ""}</small></div></div>
    <div class="rc-h"><span>La semaine passée</span><small>${range(r.P)}</small></div>
    ${past || `<div class="card"><div class="empty">Tout est fait 👏</div></div>`}
    <div class="rc-h"><span>La semaine qui vient</span><small>${range(r.N)}</small></div>
    ${next || `<div class="card"><div class="empty">Rien d'inhabituel : une semaine comme la précédente.</div></div>`}`;
  return { html, mount(root) {
    bindRows(root);
    $("#rc-prev", root).onclick = () => { S.recapShift--; render(); };
    $("#rc-next", root).onclick = () => { S.recapShift++; render(); };
  } };
}

/* Réglages des rappels de l'agenda */
const REMIND_OPTS = [["none", "Aucun"], [0, "À l'heure"], [10, "10 min avant"], [15, "15 min avant"], [30, "30 min avant"], [60, "1 h avant"], [120, "2 h avant"], [180, "3 h avant"], [1440, "La veille (même heure)"], [2880, "2 jours avant"]];
const remindOpts = (val) => REMIND_OPTS.map(([v, l]) => `<option value="${v}" ${String(v) === String(val ?? "none") ? "selected" : ""}>${l}</option>`).join("");
const remindVal = (v) => (v === "none" || v === "" ? null : Number(v));
function remindCard() {
  const me = S.me;
  const t = (x) => (x ? String(x).slice(0, 5) : "");
  return `<div class="group-title">Rappels de l'agenda</div>
    <div class="card remind-card">
      <label class="switch nrow"><span>☀️ Récap du matin<br><small class="hint">Ta journée, tes tâches, les enfants et les courses</small></span><input type="checkbox" id="r-morning" ${me.morning_digest !== false ? "checked" : ""}></label>
      <div class="rline" ${me.morning_digest !== false ? "" : "hidden"}><span>À quelle heure ?</span><input type="time" id="r-mtime" value="${t(me.digest_time) || "07:30"}" step="300"></div>
      <label class="switch nrow"><span>🌙 Récap du soir<br><small class="hint">Ce qui t'attend demain</small></span><input type="checkbox" id="r-evening" ${me.evening_time ? "checked" : ""}></label>
      <div class="rline" ${me.evening_time ? "" : "hidden"}><span>À quelle heure ?</span><input type="time" id="r-etime" value="${t(me.evening_time) || "20:30"}" step="300"></div>
      <label class="switch nrow"><span>📊 Récap de la semaine<br><small class="hint">Le dimanche soir : ce qui n'est pas fait, ce qui change la semaine qui vient</small></span><input type="checkbox" id="r-week" ${me.weekly_recap !== false ? "checked" : ""}></label>
      <div class="rline" ${me.weekly_recap !== false ? "" : "hidden"}><span>Le dimanche à</span><input type="time" id="r-wtime" value="${t(me.weekly_time) || "19:00"}" step="300"></div>
      <div class="rline" ${me.weekly_recap !== false ? "" : "hidden"}><a href="#recap">Voir le récap</a><button type="button" class="chip" id="r-wnow">M'envoyer le récap maintenant</button></div>
      <div class="rline"><span>⏰ 1er rappel des nouveaux événements</span><select id="r-r1">${remindOpts(me.remind_default === undefined ? 30 : me.remind_default)}</select></div>
      <div class="rline"><span>⏰ 2e rappel</span><select id="r-r2">${remindOpts(me.remind2_default)}</select></div>
      <p class="hint">Ces réglages s'appliquent aux nouveaux événements. Chaque événement peut ensuite avoir ses propres rappels (deux maximum), dans sa fiche.</p>
    </div>`;
}
function bindRemindCard(root) {
  const save = async (patch, msg = "Enregistré") => { await safe(() => api.updateProfile(patch), msg); S.me = { ...S.me, ...patch }; S.members = S.members.map((m) => (m.id === S.me.id ? S.me : m)); };
  $("#r-morning", root)?.addEventListener("change", async (e) => { await save({ morning_digest: e.target.checked }); render(); });
  $("#r-mtime", root)?.addEventListener("change", (e) => e.target.value && save({ digest_time: e.target.value }, `☀️ Récap à ${e.target.value.replace(":", "h")}`));
  $("#r-evening", root)?.addEventListener("change", async (e) => { await save({ evening_time: e.target.checked ? "20:30" : null }, e.target.checked ? "🌙 Récap du soir à 20h30" : "Récap du soir coupé"); render(); });
  $("#r-etime", root)?.addEventListener("change", (e) => e.target.value && save({ evening_time: e.target.value }, `🌙 Récap à ${e.target.value.replace(":", "h")}`));
  $("#r-week", root)?.addEventListener("change", async (e) => { await save({ weekly_recap: e.target.checked }, e.target.checked ? "📊 Récap le dimanche soir" : "Récap de la semaine coupé"); render(); });
  $("#r-wtime", root)?.addEventListener("change", (e) => e.target.value && save({ weekly_time: e.target.value }, `📊 Récap le dimanche à ${e.target.value.replace(":", "h")}`));
  $("#r-wnow", root)?.addEventListener("click", () => api.demo ? (location.hash = "recap") : safe(() => api.rpc("recap_now", {}), "📊 Récap envoyé : regarde tes notifications"));
  $("#r-r1", root)?.addEventListener("change", (e) => save({ remind_default: remindVal(e.target.value) }));
  $("#r-r2", root)?.addEventListener("change", (e) => save({ remind2_default: remindVal(e.target.value) }));
}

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

/* ------------------------------------------------------------------ */
/* Version 4.0 : l'accueil devient un écran d'applis                    */
/* ------------------------------------------------------------------ */
const WALLS = {
  aurore: "linear-gradient(160deg,#7C3AED 0%,#2563EB 55%,#06B6D4 100%)",
  coucher: "linear-gradient(160deg,#F97316 0%,#EC4899 55%,#8B5CF6 100%)",
  foret: "linear-gradient(160deg,#065F46 0%,#0D9488 50%,#84CC16 100%)",
  ocean: "linear-gradient(160deg,#0F172A 0%,#1E3A8A 50%,#0EA5E9 100%)",
  sable: "linear-gradient(160deg,#B45309 0%,#D97706 45%,#FCD34D 100%)",
  nuit: "linear-gradient(160deg,#020617 0%,#1E1B4B 55%,#312E81 100%)",
};
const WALL_KEY = "nousdeux-fond";
const wall = () => { const w = store.get(WALL_KEY, "aurore"); return w.startsWith("data:") ? `center / cover no-repeat url("${w}")` : WALLS[w] || WALLS.aurore; };
// [route ou action, nom, icône, couleur]
const APP_COLORS = { resume: "#FFB000", recap: "#5856D6", jour: "#FF9500", agenda: "#FF3B30", courses: "#34C759", taches: "#0A84FF", mots: "#30B0C7", planning: "#AF52DE", enfants: "#F59F00", sante: "#FF2D55", recettes: "#FF9500", moments: "#5856D6", maison: "#2E9E62", listes: "#34C759", coffre: "#8E8E93", recherche: "#636366", reglages: "#8E8E93", notifications: "#FF3B30", agendas: "#1E7BE6", raccourcis: "#0A84FF", sauvegarde: "#5856D6", activite: "#FF9500" };
const FOLDERS = {
  famille: ["Famille", ["enfants", "sante", "recettes", "moments"]],
  reglages_f: ["Réglages", ["reglages", "notifications", "agendas", "raccourcis", "sauvegarde", "activite"]],
};
// v4.11 : le contenu des dossiers se règle (sortir une icône sur l'accueil, en remettre une)
const FOLDERS_KEY = "nousdeux-dossiers";
function folderApps(k) {
  const saved = store.get(FOLDERS_KEY, {}) || {}, home = appLayout().order;
  return (saved[k] || FOLDERS[k][1]).filter((x) => APP_LIST[x] && !home.includes(x));
}
function saveFolder(k, list) { const saved = store.get(FOLDERS_KEY, {}) || {}; saved[k] = list; store.set(FOLDERS_KEY, saved); }
function appOutOfFolder(k, x) {
  saveFolder(k, folderApps(k).filter((y) => y !== x));
  const l = appLayout(); l.order = l.order.filter((y) => y !== x); l.hidden = l.hidden.filter((y) => y !== x);
  const fi = l.order.indexOf(k); l.order.splice(fi >= 0 ? fi + 1 : l.order.length, 0, x); // juste après le dossier
  saveLayout(l);
}
function appIntoFolder(k, x) {
  const l = appLayout(); l.order = l.order.filter((y) => y !== x); saveLayout(l);
  saveFolder(k, [...folderApps(k).filter((y) => y !== x), x]);
}
function appBadge(k) {
  if (k === "courses") return S.shopping_items.filter((i) => !i.checked).length;
  if (k === "taches") return S.tasks.filter((t) => !t.done && t.assignee_id === S.me.id).length;
  if (k === "mots") return unreadNotes();
  if (k === "sante") return (S.health_items || []).filter((x) => !x.done_date && x.due_date && daysTo(x.due_date) <= 7).length;
  if (k === "sauvegarde") return backupLate() ? "!" : 0;
  if (k === "recap") return new Date().getDay() === 0 && new Date().getHours() >= 12 ? "!" : 0;
  if (FOLDERS[k]) { const n = folderApps(k).reduce((s, x) => s + (Number(appBadge(x)) || 0), 0); return n || (folderApps(k).some((x) => appBadge(x) === "!") ? "!" : 0); }
  return 0;
}
const appIcon = (k) => ({ jour: "sun", rentre: "car", ajouter: "plus", resume: "mug" }[k] || ROUTE_ICON[k] || "dots");
function appTile(k, label, color, extra = "") {
  const b = appBadge(k);
  const inner = FOLDERS[k]
    ? `<span class="app-ic folder">${folderApps(k).slice(0, 4).map((x) => `<i style="background:${APP_COLORS[x] || "#8E8E93"}">${icon(appIcon(x), 11, 2.4)}</i>`).join("")}</span>`
    : `<span class="app-ic" style="background:${color}">${icon(appIcon(k), 28, 2)}</span>`;
  return `<button class="app" data-app="${k}" ${extra}>${inner}${b ? `<b class="app-badge">${b}</b>` : ""}<span class="app-l">${esc(label)}</span></button>`;
}
const APP_LIST = { recap: "Récap", jour: "Ma journée", resume: "Résumé", agenda: "Agenda", courses: "Courses", taches: "Tâches", mots: "Messages", planning: "Planning", famille: "Famille", rentre: "Je rentre",
  maison: "Maison", listes: "Listes", coffre: "Coffre", recherche: "Recherche", ajouter: "Ajouter", reglages_f: "Réglages",
  enfants: "Enfants", sante: "Santé", recettes: "Recettes", moments: "Moments", notifications: "Notifications", agendas: "Agendas", raccourcis: "Raccourcis", sauvegarde: "Sauvegarde", activite: "Activité", reglages: "Réglages", plus: "Plus" };
const APP_DEFAULT = ["jour", "resume", "agenda", "courses", "taches", "mots", "planning", "famille", "rentre", "maison", "listes", "coffre", "recherche", "ajouter", "reglages_f", "recap"];
const APPS_KEY = "nousdeux-icones", DOCK_KEY = "nousdeux-dock", DOCK_DEFAULT = ["accueil", "agenda", "courses", "taches", "mots"];
function appLayout() {
  const saved = store.get(APPS_KEY, null);
  let order = (saved?.order || APP_DEFAULT).filter((k) => APP_LIST[k]);
  const hidden = (saved?.hidden || []).filter((k) => APP_LIST[k]);
  for (const k of APP_DEFAULT) if (!order.includes(k) && !hidden.includes(k)) { const at = order.indexOf(APP_DEFAULT[APP_DEFAULT.indexOf(k) - 1]); order.splice(at >= 0 ? at + 1 : order.length, 0, k); }
  return { order, hidden };
}
const saveLayout = (l) => store.set(APPS_KEY, l);
// Mode « modifier » : appui long sur une icône, glisser pour déplacer, « − » pour retirer
function bindSpringEdit(root) {
  const grid = $("#apps", root); if (!grid) return;
  if (!S.springEdit) {
    let t = null, sx = 0, sy = 0;
    grid.addEventListener("pointerdown", (e) => { if (!e.target.closest(".app")) return; sx = e.clientX; sy = e.clientY; t = setTimeout(() => { bindSpringEdit.justLong = true; navigator.vibrate?.(15); S.springEdit = true; render(); }, 480); });
    const cancel = (e) => { if (t && (!e || e.type !== "pointermove" || Math.hypot(e.clientX - sx, e.clientY - sy) > 8)) { clearTimeout(t); t = null; } };
    grid.addEventListener("pointermove", cancel); grid.addEventListener("pointerup", () => cancel()); grid.addEventListener("pointercancel", () => cancel());
    grid.addEventListener("contextmenu", (e) => e.preventDefault());
    const nav = $("nav.bottom", root);
    if (nav && innerWidth < 900) {
      let t2 = null;
      nav.addEventListener("pointerdown", (e) => { if (!e.target.closest("a[data-k]")) return; t2 = setTimeout(() => { bindSpringEdit.dockLong = true; navigator.vibrate?.(15); S.springEdit = true; render(); }, 480); });
      ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => nav.addEventListener(ev, () => { clearTimeout(t2); t2 = null; }));
      nav.addEventListener("click", (e) => { if (bindSpringEdit.dockLong) { e.preventDefault(); bindSpringEdit.dockLong = false; } }, true);
      nav.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    return;
  }
  const L = appLayout();
  const persist = () => { L.order = [...$$(".app[data-key]", grid).map((b) => b.dataset.key), ...L.order.filter((k) => L.hidden.includes(k))].filter((k, i, a) => a.indexOf(k) === i && !L.hidden.includes(k)); saveLayout(L); };
  $$(".app[data-key]", grid).forEach((b) => {
    const rm = document.createElement("span"); rm.className = "app-rm"; rm.textContent = "−"; rm.setAttribute("aria-label", "Retirer"); b.appendChild(rm);
    rm.addEventListener("pointerdown", (e) => e.stopPropagation());
    rm.addEventListener("click", (e) => { e.stopPropagation(); L.hidden.push(b.dataset.key); L.order = L.order.filter((k) => k !== b.dataset.key); saveLayout(L); render(); });
  });
  let drag = null;
  const navEl = $("nav.bottom", root);
  grid.addEventListener("pointerdown", (e) => {
    const b = e.target.closest(".app[data-key]"); if (!b || e.target.closest(".app-rm")) return;
    e.preventDefault(); b.setPointerCapture(e.pointerId);
    const r = b.getBoundingClientRect();
    drag = { b, dx: e.clientX - r.left, dy: e.clientY - r.top, ghost: b.cloneNode(true) };
    Object.assign(drag.ghost.style, { position: "fixed", left: r.left + "px", top: r.top + "px", width: r.width + "px", zIndex: 999, pointerEvents: "none", transform: "scale(1.12)" });
    drag.ghost.classList.add("ghost"); document.body.appendChild(drag.ghost); b.classList.add("placeholder");
  });
  const onMove = (e) => {
    if (!drag) return;
    drag.ghost.style.left = e.clientX - drag.dx + "px"; drag.ghost.style.top = e.clientY - drag.dy + "px";
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest(".app[data-key]");
    if (over && over !== drag.b && grid.contains(over)) {
      const items = $$(".app[data-key]", grid);
      grid.insertBefore(drag.b, items.indexOf(over) > items.indexOf(drag.b) ? over.nextSibling : over);
    }
    navEl?.classList.toggle("drop", overDock(e.clientX, e.clientY));
  };
  const overDock = (x, y) => { const r = navEl?.getBoundingClientRect(); return r && innerWidth < 900 && x >= r.left && x <= r.right && y >= r.top - 10 && y <= r.bottom; };
  const end = (e) => {
    if (!drag) return;
    const k = drag.b.dataset.key, onDock = e && overDock(e.clientX, e.clientY);
    drag.ghost.remove(); drag.b.classList.remove("placeholder"); drag = null; navEl?.classList.remove("drop"); persist();
    if (onDock) {
      const dock = store.get(DOCK_KEY, null) || DOCK_DEFAULT.slice();
      if (!ROUTES[k]) return toast("Cette icône ne peut pas aller dans le dock");
      if (dock.includes(k)) return toast("Elle est déjà dans le dock");
      if (dock.length >= 5) return toast("Le dock est plein (5 icônes) : retire d'abord une icône avec « − »");
      const items = $$("a[data-k]", navEl).filter((a) => getComputedStyle(a).display !== "none").sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      let at = items.findIndex((a) => e.clientX < a.getBoundingClientRect().left + a.offsetWidth / 2); if (at < 0) at = dock.length;
      dock.splice(at, 0, k); store.set(DOCK_KEY, dock); render();
    }
  };
  // suivi au niveau du document : la capture du doigt se perd quand l'icône change de place
  document.addEventListener("pointermove", onMove); document.addEventListener("pointerup", end); document.addEventListener("pointercancel", () => end());
  const off = () => { document.removeEventListener("pointermove", onMove); document.removeEventListener("pointerup", end); };
  window.addEventListener("hashchange", off, { once: true }); bindSpringEdit.off?.(); bindSpringEdit.off = off;
  bindDockEdit(navEl);
  $("#ed-done", root).onclick = () => { S.springEdit = false; render(); };
  $("#ed-reset", root).onclick = () => { if (!confirm("Remettre les icônes, les dossiers et le dock comme au départ ?")) return; store.set(APPS_KEY, null); store.set(DOCK_KEY, null); store.set(FOLDERS_KEY, null); render(); };
  $("#ed-add", root).onclick = () => {
    const off = Object.keys(APP_LIST).filter((k) => !L.order.includes(k) || L.hidden.includes(k));
    openSheet(`<h3>Ajouter une icône à l'écran</h3>${off.length ? `<div class="apps in sheet-apps">${off.map((k) => `<button class="app" data-put="${k}"><span class="app-ic${FOLDERS[k] ? " folder" : ""}" style="background:${FOLDERS[k] ? "var(--muted)" : APP_COLORS[k] || ({ rentre: "#0EA5E9", ajouter: "#1C1C1E" }[k]) || "#8E8E93"}">${FOLDERS[k] ? "" : icon(appIcon(k), 28, 2)}</span><span class="app-l dark">${esc(APP_LIST[k])}</span></button>`).join("")}</div>` : `<p class="hint">Toutes les icônes sont déjà sur l'écran.</p>`}`, (r) => {
      $$("[data-put]", r).forEach((b) => (b.onclick = () => { const k = b.dataset.put; L.hidden = L.hidden.filter((x) => x !== k); if (!L.order.includes(k)) L.order.push(k); saveLayout(L); closeSheet(); render(); }));
    });
  };
  $("#ed-dock", root).onclick = dockSheet;
}
// Dock en mode modifier : glisser pour réordonner, « − » pour retirer
function bindDockEdit(nav) {
  if (!nav || innerWidth >= 900) return;
  nav.classList.add("editing");
  const dock = store.get(DOCK_KEY, null) || DOCK_DEFAULT.slice();
  const save = () => { store.set(DOCK_KEY, dock); $$("a[data-k]", nav).forEach((a) => { const i = dock.indexOf(a.dataset.k); if (i >= 0) a.style.setProperty("--o", i); }); };
  const items = () => $$("a[data-k]", nav).filter((a) => dock.includes(a.dataset.k));
  items().forEach((a) => {
    a.addEventListener("click", (e) => e.preventDefault());
    if (a.dataset.k === "accueil") return;
    const rm = document.createElement("i"); rm.className = "app-rm dock-rm"; rm.textContent = "−"; a.appendChild(rm);
    rm.addEventListener("pointerdown", (e) => e.stopPropagation());
    rm.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); dock.splice(dock.indexOf(a.dataset.k), 1); store.set(DOCK_KEY, dock); render(); });
  });
  let d = null;
  nav.addEventListener("pointerdown", (e) => { const a = e.target.closest("a[data-k]"); if (!a || e.target.closest(".dock-rm") || !dock.includes(a.dataset.k)) return; e.preventDefault(); a.setPointerCapture(e.pointerId); d = a; a.classList.add("lift"); });
  nav.addEventListener("pointermove", (e) => {
    if (!d) return;
    const sorted = items().sort((x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left);
    const target = sorted.find((a) => a !== d && Math.abs(e.clientX - (a.getBoundingClientRect().left + a.offsetWidth / 2)) < a.offsetWidth / 2);
    if (target) { const from = dock.indexOf(d.dataset.k), to = dock.indexOf(target.dataset.k); dock.splice(from, 1); dock.splice(to, 0, d.dataset.k); save(); }
  });
  const up = () => { if (d) { d.classList.remove("lift"); d = null; save(); } };
  nav.addEventListener("pointerup", up); nav.addEventListener("pointercancel", up);
}
function dockSheet() {
  let dock = store.get(DOCK_KEY, null) || DOCK_DEFAULT.slice();
  const choices = ["accueil", "agenda", "courses", "taches", "mots", "planning", "enfants", "sante", "recettes", "jour", "maison", "listes", "coffre", "moments", "recherche"];
  const paint = (r) => {
    $("#dk-list", r).innerHTML = choices.map((k) => `<label class="dk-row"><input type="checkbox" data-dk="${k}" ${dock.includes(k) ? "checked" : ""} ${k === "accueil" ? "disabled" : ""}><span class="h-ic" style="background:${APP_COLORS[k] || "#5B4FE0"}">${icon(ROUTE_ICON[k] || "home", 18, 2.2)}</span><span>${esc(ROUTES[k]?.label || k)}</span>${dock.includes(k) ? `<b class="dk-n">${dock.indexOf(k) + 1}</b>` : ""}</label>`).join("");
    $$("[data-dk]", r).forEach((c) => (c.onchange = () => {
      const k = c.dataset.dk;
      if (c.checked) { if (dock.length >= 5) { c.checked = false; return toast("5 icônes maximum : retire d'abord une icône"); } dock.push(k); } else dock = dock.filter((x) => x !== k);
      store.set(DOCK_KEY, dock); paint(r); render();
    }));
  };
  openSheet(`<h3>Le dock (en bas de l'écran)</h3><p class="hint" style="margin-top:0">Choisis jusqu'à 5 icônes, dans l'ordre où tu les coches. Il reste sur cet appareil.</p><div class="card" id="dk-list"></div>`, paint);
}
function viewSpring() {
  const now = new Date();
  const nextEv = allEvents().filter((e) => new Date(e.start_at) >= (e.all_day ? startOfDay(now) : now) && !isActivity(e)).sort((a, b) => a.start_at.localeCompare(b.start_at))[0];
  const todayEv = allEvents().filter((e) => sameDay(e.start_at, now) && (e.all_day || new Date(e.start_at) >= now) && !isActivity(e)).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const other = S.partner;
  const otherP = other && (S.schedule_blocks || []).length ? statusParts(other.id) : null;
  const k0 = kids()[0];
  const care = k0 ? ["depose", "recupere"].map((kd) => careFor(k0, now, kd)).filter(Boolean) : [];
  const unread = (S.love_notes || []).filter((n) => n.from_id !== S.me.id && !n.read_at).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const lay = appLayout();
  const apps = lay.order.filter((k) => !lay.hidden.includes(k)).map((k) => [k, APP_LIST[k]]);
  const col = (k) => ({ rentre: "#0EA5E9", ajouter: "#1C1C1E" }[k] || APP_COLORS[k] || "#8E8E93");
  const html = `<div class="spring">
    <div class="widgets">
      <a class="wdg big" href="#jour"><span class="clock" id="sp-clock">${pad(now.getHours())}:${pad(now.getMinutes())}</span><span class="wtxt"><span>${esc(fmtDay.format(now).replace(/^./, (c) => c.toUpperCase()))}</span>${other ? `<b>${esc(other.display_name)} · ${otherP ? otherP.main : "pas de planning"}</b>${otherP ? otherP.sub.map((x) => `<small>${x}</small>`).join("") : ""}` : `<b>Bonjour ${esc(S.me.display_name)}</b>`}</span></a>
      <a class="wdg" href="#agenda"><small>${nextEv ? esc(shortDay(new Date(nextEv.start_at))) : "Agenda"}</small><b>${nextEv ? esc(nextEv.title) : "Rien de prévu"}</b>${nextEv && !nextEv.all_day ? `<small>${hm(new Date(nextEv.start_at))}${todayEv.length > 1 ? ` · +${todayEv.length - 1} aujourd'hui` : ""}</small>` : ""}</a>
      ${k0 ? `<a class="wdg" href="#enfants"><small>${esc(k0.name)}</small>${care.length ? care.map((c) => `<b>${c.kind === "depose" ? "Dépose" : "Récupère"} ${minLabel(c.time_min)}</b><small>${c.who === S.me.id ? "toi" : esc(personName(c.who))}</small>`).join("") : `<b>Rien de prévu</b><small>aujourd'hui</small>`}</a>`
        : `<a class="wdg" href="#courses"><small>Courses</small><b>${appBadge("courses")} article${appBadge("courses") > 1 ? "s" : ""}</b><small>à acheter</small></a>`}
      ${unread ? `<a class="wdg wide" href="#mots"><small>Message de ${esc(personName(unread.from_id))}</small><b>${unread.hidden ? "🔒 Un mot secret" : esc(unread.body || "📷 Une photo")}</b></a>` : ""}
    </div>
    ${S.springEdit ? `<div class="edit-bar"><button id="ed-add">+ Icône</button><button id="ed-dock">Dock</button><button id="ed-reset">Par défaut</button><button id="ed-done" class="on">Terminé</button></div>` : ""}
    <div class="apps ${S.springEdit ? "editing" : ""}" id="apps">${apps.map(([k, l]) => appTile(k, l, col(k), S.springEdit ? `data-key="${k}"` : "")).join("")}</div>
    ${S.springEdit ? `<p class="edit-hint">Fais glisser une icône pour la déplacer, ou jusque dans le dock · « − » pour la retirer</p>` : `<div class="spring-foot"><button class="wall-btn" id="wall">Fond d'écran</button><button class="wall-btn" id="edit">Modifier l'écran</button></div>`}
  </div>`;
  return {
    html,
    mount(root) {
      document.body.classList.add("on-spring");
      $(".screen", root).style.background = wall();
      $$("[data-app]", root).forEach((b) => (b.onclick = (e) => { if (S.springEdit || bindSpringEdit.justLong) { e.preventDefault(); bindSpringEdit.justLong = false; return; } openApp(b.dataset.app); }));
      $("#wall", root)?.addEventListener("click", wallSheet);
      $("#edit", root)?.addEventListener("click", () => { S.springEdit = true; render(); });
      bindSpringEdit(root);
      clearInterval(render.clock);
      render.clock = setInterval(() => { const c = $("#sp-clock"); if (!c) return clearInterval(render.clock); const d = new Date(); c.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`; }, 15000);
    },
  };
}
function openApp(k) {
  if (FOLDERS[k]) return folderSheet(k);
  if (k === "rentre") return homeSheetEta();
  if (k === "ajouter") return addSheet();
  if (k === "resume") return dayRecapSheet();
  location.hash = k;
}
function folderSheet(k, editing = false) {
  const name = FOLDERS[k][0], list = folderApps(k);
  $(".folder-ov")?.remove();
  const ov = document.createElement("div"); ov.className = "folder-ov";
  ov.innerHTML = `<div class="folder-box" role="dialog" aria-label="${esc(name)}"><b class="folder-t">${esc(name)}</b>
    <div class="apps in ${editing ? "editing" : ""}">${list.map((x) => appTile(x, APP_LIST[x] || ROUTES[x]?.label || x, APP_COLORS[x] || "#8E8E93", editing ? "" : "")).join("")}${editing ? `<button class="app f-add" data-fadd><span class="app-ic">+</span><span class="app-l">Ajouter</span></button>` : ""}${!list.length && !editing ? `<p class="f-empty">Dossier vide</p>` : ""}</div>
    <p class="f-hint">${editing ? "Glisse une icône hors du cadre (ou touche ↗) pour la mettre sur l'accueil." : "Appui long sur une icône pour la sortir du dossier."}</p>
    ${editing ? `<button class="f-done">OK</button>` : ""}</div>`;
  ov.style.background = "rgba(0,0,0,.35)";
  document.body.appendChild(ov);
  const box = $(".folder-box", ov), grid = $(".apps", ov);
  const close = () => { ov.remove(); render(); };
  ov.onclick = (e) => { if (e.target === ov) editing ? close() : ov.remove(); };
  $(".f-done", ov)?.addEventListener("click", close);
  if (editing) {
    $$(".app[data-app]", grid).forEach((b) => b.insertAdjacentHTML("beforeend", `<i class="f-out" data-out="${b.dataset.app}" aria-label="Mettre sur l'accueil">↗</i>`));
    $$("[data-out]", grid).forEach((o) => o.addEventListener("click", (e) => { e.stopPropagation(); appOutOfFolder(k, o.dataset.out); toast(`↗ ${APP_LIST[o.dataset.out]} est sur l'accueil`); folderSheet(k, true); render(); }));
    $("[data-fadd]", grid).onclick = () => {
      const home = appLayout().order.filter((x) => !FOLDERS[x] && !["ajouter", "recherche", "rentre", "resume"].includes(x));
      openSheet(`<h3>Mettre dans « ${esc(name)} »</h3><div class="apps in sheet-apps">${home.map((x) => `<button class="app" data-in="${x}"><span class="app-ic" style="background:${APP_COLORS[x] || "#8E8E93"}">${icon(appIcon(x), 28, 2)}</span><span class="app-l dark">${esc(APP_LIST[x])}</span></button>`).join("")}</div>`, (r) => {
        $$("[data-in]", r).forEach((b) => (b.onclick = () => { appIntoFolder(k, b.dataset.in); closeSheet(); folderSheet(k, true); render(); }));
      });
    };
  }
  // appui long → mode modification ; puis glisser une icône hors du cadre → sur l'accueil
  let t = null, drag = null, sx = 0, sy = 0;
  grid.addEventListener("pointerdown", (e) => {
    const a = e.target.closest(".app[data-app]"); if (!a || e.target.closest("[data-out]")) return;
    sx = e.clientX; sy = e.clientY;
    const startDrag = () => {
      const r = a.getBoundingClientRect(), g = a.cloneNode(true); g.className = "app f-ghost";
      Object.assign(g.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px" });
      document.body.append(g); a.style.opacity = ".25";
      drag = { a, g, x: e.clientX, y: e.clientY, r, k: a.dataset.app };
    };
    t = setTimeout(() => { t = null; navigator.vibrate?.(15); if (!editing) { editing = true; folderSheet(k, true); return; } startDrag(); }, editing ? 180 : 450);
  });
  const move = (e) => {
    if (t && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) { clearTimeout(t); t = null; }
    if (!drag) return;
    e.preventDefault();
    drag.g.style.transform = `translate(${e.clientX - drag.x}px, ${e.clientY - drag.y}px) scale(1.12)`;
    const br = box.getBoundingClientRect(), out = e.clientX < br.left || e.clientX > br.right || e.clientY < br.top - 30 || e.clientY > br.bottom;
    ov.classList.toggle("f-leaving", out);
  };
  const up = (e) => {
    if (t) { clearTimeout(t); t = null; }
    if (!drag) return;
    const d = drag; drag = null; d.g.remove(); d.a.style.opacity = "";
    if (ov.classList.contains("f-leaving")) {
      appOutOfFolder(k, d.k); ov.remove();
      S.springEdit = true; render(); // l'icône arrive sur l'accueil, en mode modification pour la placer
      toast(`↗ ${APP_LIST[d.k]} est sur l'accueil : glisse-la où tu veux`);
    }
    ov.classList.remove("f-leaving");
  };
  // à l'écoute de toute la page : le doigt peut sortir du dossier, et même de l'écran
  document.addEventListener("pointermove", move, { passive: false });
  document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  new MutationObserver((_, o) => { if (!ov.isConnected) { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up); o.disconnect(); } }).observe(document.body, { childList: true });
  $$("[data-app]", ov).forEach((b) => (b.onclick = (e) => { if (editing) return e.preventDefault(); ov.remove(); openApp(b.dataset.app); }));
}
/* ------------------------------------------------------------------ */
/* v4.12 : ajout « en une phrase » — l'appli devine événement, tâche ou courses */
/* ------------------------------------------------------------------ */
const QA_JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const QA_MOIS = ["janv", "fevr", "mars", "avr", "mai", "juin", "juil", "aout", "sept", "oct", "nov", "dec"];
const QA_VERBES = /^(appeler|rappeler|acheter|payer|envoyer|prendre|reserver|faire|nettoyer|ranger|reparer|remplir|chercher|aller chercher|deposer|recuperer|penser a|ne pas oublier|contacter|ecrire|commander|preparer|laver|changer|verifier|inscrire|resilier|renouveler|imprimer|sortir|trier|vider|passer|regler|demander|repondre|signer|scanner|poster|rendre|ramener|emmener|planter|tondre|arroser|organiser|telephoner|relancer|finir|terminer|installer|monter|demonter|jeter|donner|vendre|rembourser|declarer|mettre)\b/;
function qaProducts(text) {
  // « pain lait œufs » → 3 produits connus ; « pain, jambon de pays » → liste séparée par des virgules
  const t = text.replace(/^(courses?|a acheter|acheter)\s*:?\s*/i, "");
  if (/[,;\n+]| et /.test(t)) return t.split(/\s*(?:[,;\n+]| et )\s*/).map((x) => x.trim()).filter(Boolean).map(fixName);
  const w = normProd(t).split(" ").filter((x) => x && !["du", "de", "des", "le", "la", "les", "un", "une", "d"].includes(x));
  const out = [];
  for (let i = 0; i < w.length; ) {
    let hit = null;
    for (let n = Math.min(4, w.length - i); n >= 1 && !hit; n--) {
      const k = w.slice(i, i + n).join(" ");
      const p = PROD_MAP.get(k) || PROD.find((q) => singKey(q.k) === singKey(k)) || (PROD_ALIAS[k] && { n: PROD_ALIAS[k] });
      if (p) hit = { n: p.n, len: n };
    }
    if (!hit) return null;
    out.push(hit.n); i += hit.len;
  }
  return out.length ? out : null;
}
function qaParse(raw) {
  const text = raw.trim(); if (!text) return null;
  // « 15/12 » ou « 15.12.2026 » : on protège la date avant de simplifier le texte
  const t2 = text.replace(/[’']/g, " ").replace(/(^|\s)(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?(?=\s|$|,)/g, (_, sp, a, b, c) => `${sp}dt${a}x${b}${c ? "x" + c : ""}`);
  let n = " " + normProd(t2) + " ", date = null, time = null;
  const today = startOfDay(new Date());
  const cut = (re) => { n = n.replace(re, " "); };
  // l'heure : 14h, 14h30, 14:30, midi
  let m = n.match(/ (?:a |vers )?(\d{1,2})\s*(?:h|:)\s*(\d{2})? /);
  if (m && +m[1] < 24) { time = `${String(+m[1]).padStart(2, "0")}:${m[2] || "00"}`; cut(m[0]); }
  else if (/ (a )?midi /.test(n)) { time = "12:00"; cut(/ (a )?midi /); }
  if (/ ce soir /.test(n)) { date = today; if (!time) time = "19:00"; cut(/ ce soir /); }
  if (/ ce matin /.test(n)) { date = today; if (!time) time = "09:00"; cut(/ ce matin /); }
  // le jour
  if (/ apres demain /.test(n)) { date = addDays(today, 2); cut(/ apres demain /); }
  else if (/ demain /.test(n)) { date = addDays(today, 1); cut(/ demain /); }
  else if (/ aujourd ?hui /.test(n)) { date = today; cut(/ aujourd ?hui /); }
  if (!date && (m = n.match(/ dans (\d+) (jours?|semaines?) /))) { date = addDays(today, +m[1] * (m[2].startsWith("semaine") ? 7 : 1)); cut(m[0]); }
  if (!date && / (la )?semaine prochaine /.test(n)) { date = addDays(mondayOf(today), 7); cut(/ (la )?semaine prochaine /); }
  if (!date && (m = n.match(/ (?:le )?dt(\d{1,2})x(\d{1,2})(?:x(\d{2,4}))? /))) {
    let y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : today.getFullYear();
    let d = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && d < today) d = new Date(y + 1, +m[2] - 1, +m[1]);
    date = d; cut(m[0]);
  }
  if (!date && (m = n.match(/ (?:le )?(\d{1,2}) (janv\w*|fevr\w*|mars|avr\w*|mai|juin|juil\w*|aout|sept\w*|oct\w*|nov\w*|dec\w*)(?: (\d{4}))? /))) {
    const mo = QA_MOIS.findIndex((x) => m[2].startsWith(x)); let y = m[3] ? +m[3] : today.getFullYear();
    let d = new Date(y, mo, +m[1]); if (!m[3] && d < today) d = new Date(y + 1, mo, +m[1]);
    date = d; cut(m[0]);
  }
  if (!date && (m = n.match(/ (?:ce |le )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)( prochain)? /))) {
    const dow = QA_JOURS.indexOf(m[1]); let k = (dow - today.getDay() + 7) % 7; if (k === 0) k = 7;
    date = addDays(today, k); cut(m[0]);
  }
  if (!date && (m = n.match(/ le (\d{1,2}) /)) && +m[1] >= 1 && +m[1] <= 31) {
    let d = new Date(today.getFullYear(), today.getMonth(), +m[1]); if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, +m[1]);
    date = d; cut(m[0]);
  }
  // « samedi soir », « jeudi matin », « mardi aprem » (sans heure précise)
  if (/ soir /.test(n)) { if (!time) time = "19:00"; cut(/ soir /); }
  if (/ matin /.test(n)) { if (!time) time = "09:00"; cut(/ matin /); }
  if (/ (aprem|apres midi) /.test(n)) { if (!time) time = "14:00"; cut(/ (aprem|apres midi) /); }
  if (time && !date) date = today; // « 18h piscine » = aujourd'hui
  // pour qui
  let owner = "auto";
  const pn = S.partner ? normProd(S.partner.display_name) : null;
  if (pn && new RegExp(` pour ${pn} `).test(n)) { owner = S.partner.id; cut(new RegExp(` pour ${pn} `)); }
  else if (/ pour moi /.test(n)) { owner = S.me.id; cut(/ pour moi /); }
  else if (/ (pour )?(nous( deux)?|ensemble) /.test(n)) { owner = null; cut(/ (pour )?(nous( deux)?|ensemble) /); }
  // le titre : on retire du texte d'origine les mots consommés, en gardant majuscules et accents
  const keep = new Set(n.trim().split(" ").filter(Boolean));
  let title = text.split(/\s+/).filter((w) => keep.has(normProd(w.replace(/[’']/g, " ")).split(" ")[0]) || /[^\p{L}\p{N}]/u.test(w) && keep.has(normProd(w))).join(" ").replace(/\s+(a|à|le|pour)$/i, "").trim();
  if (!title) title = text;
  title = title.charAt(0).toUpperCase() + title.slice(1);
  const nt = normProd(text);
  let type;
  if (/^(courses?|a acheter|acheter)\b/.test(nt) && !date) type = "shop";
  else if (/^(tache|todo|a faire)\b/.test(nt)) { type = "task"; title = title.replace(/^(tâche|tache|todo|à faire|a faire)\s*:?\s*/i, ""); }
  else if (QA_VERBES.test(nt)) type = "task";
  else if (date) type = "event";
  else type = qaProducts(text) ? "shop" : "task";
  const items = qaProducts(text) || text.replace(/^(courses?|à acheter|a acheter|acheter)\s*:?\s*/i, "").split(/\s*[,;\n]\s*/).filter(Boolean).map(fixName);
  return { type, title: title.charAt(0).toUpperCase() + title.slice(1), date, time, owner, items };
}
const fmtQA = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const qaH = (t) => { const [h, m] = t.split(":"); return `${+h}h${m === "00" ? "" : m}`; };
function qaPreview(q) {
  if (!q) return "";
  const who = (o, def) => { const v = o === "auto" ? def : o; return v === null ? "Nous deux" : v === S.me.id ? "Moi" : personName(v); };
  if (q.type === "shop") return `<b>🛒 ${q.items.length} course${q.items.length > 1 ? "s" : ""}</b><span>${esc(q.items.join(" · "))}</span>`;
  const when = q.date ? `${fmtQA.format(q.date)}${q.time ? " · " + qaH(q.time) : q.type === "event" ? " · toute la journée" : ""}` : q.type === "event" ? "aujourd'hui · toute la journée" : "sans date";
  return q.type === "event" ? `<b>📅 Événement</b><span>${esc(q.title)} · ${esc(when)} · ${esc(who(q.owner, null))}</span>`
    : `<b>📝 Tâche</b><span>${esc(q.title)} · ${esc(when)} · ${esc(who(q.owner, S.me.id))}</span>`;
}
async function qaSave(q) {
  if (q.type === "shop") {
    const lid = S.listId || [...S.shopping_lists].sort((a, c) => a.position - c.position)[0]?.id;
    if (!lid) return toast("Crée d'abord une liste de courses");
    for (const name of q.items) { bumpFrequent(name); await safe(() => api.insert("shopping_items", { household_id: S.household.id, list_id: lid, name, qty: null, category: guessRayon(name), checked: false })); }
    return toast(`🛒 ${q.items.length > 1 ? q.items.length + " courses ajoutées" : q.items[0] + " ajouté aux courses"}`);
  }
  const d = q.date || startOfDay(new Date());
  if (q.type === "event") {
    const allDay = !q.time;
    const row = { household_id: S.household.id, title: q.title, start_at: fromInputs(ymd(d), q.time || "08:00"), end_at: null, all_day: allDay, owner_id: q.owner === "auto" ? null : q.owner, location: null, notes: null, reminded: false, countdown: false,
      remind_minutes: allDay ? null : (S.me.remind_default ?? null) };
    return safe(() => api.insert("events", row), `📅 ${q.title} · ${fmtQA.format(d)}${q.time ? " " + qaH(q.time) : ""}`);
  }
  const row = { household_id: S.household.id, title: q.title, assignee_id: q.owner === "auto" ? S.me.id : q.owner, due_at: q.date ? fromInputs(ymd(q.date), q.time) : null, priority: 1, recurrence: "none", rec_interval: 1, notes: null, remind_sent: false, category: null, done: false };
  return safe(() => api.insert("tasks", row), `📝 Tâche ajoutée${q.date ? " · " + fmtQA.format(q.date) : ""}`);
}
function quickHTML() {
  return `<div class="qa"><div class="qa-in"><span>✨</span><input id="qa-text" autocomplete="off" enterkeyhint="done" placeholder="Ex : dentiste Côme jeudi 14h · pain lait œufs · appeler le garage demain"></div>
    <div class="qa-prev" id="qa-prev" hidden></div>
    <div class="qa-types" id="qa-types" hidden><button type="button" data-qt="event">📅 Événement</button><button type="button" data-qt="task">📝 Tâche</button><button type="button" data-qt="shop">🛒 Courses</button><button type="button" class="qa-go" id="qa-go">Ajouter</button></div></div>`;
}
function bindQuick(root, done) {
  const inp = $("#qa-text", root), prev = $("#qa-prev", root), types = $("#qa-types", root);
  let q = null, forced = null;
  const upd = () => {
    q = qaParse(inp.value); if (q && forced) q.type = forced;
    prev.hidden = types.hidden = !q; prev.innerHTML = qaPreview(q);
    $$("[data-qt]", root).forEach((b) => b.classList.toggle("on", q && b.dataset.qt === q.type));
  };
  inp.addEventListener("input", () => { forced = null; upd(); });
  $$("[data-qt]", root).forEach((b) => (b.onclick = () => { forced = b.dataset.qt; upd(); inp.focus(); }));
  const go = async () => { if (!q) return; const x = q; inp.value = ""; forced = null; upd(); done?.(); await qaSave(x); };
  $("#qa-go", root).onclick = go;
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } });
}
function addSheet() {
  const opts = [["ev", "cal", "Événement", "#FF3B30"], ["task", "check", "Tâche", "#0A84FF"], ["shop", "cart", "Course", "#34C759"], ["mot", "note", "Message", "#30B0C7"], ["sante", "health", "Rappel santé", "#FF2D55"], ["recette", "book", "Recette", "#FF9500"]];
  openSheet(`<h3>Ajouter</h3>${quickHTML()}<p class="hint qa-or">ou choisis :</p><div class="apps in sheet-apps">${opts.map(([k, i, l, c]) => `<button class="app" data-add="${k}"><span class="app-ic" style="background:${c}">${icon(i, 28, 2)}</span><span class="app-l dark">${l}</span></button>`).join("")}</div>`, (r) => {
    bindQuick(r, closeSheet); setTimeout(() => $("#qa-text", r)?.focus(), 200);
    $$("[data-add]", r).forEach((b) => (b.onclick = () => {
      const k = b.dataset.add; closeSheet();
      setTimeout(() => {
        if (k === "ev") eventSheet(null);
        else if (k === "task") taskSheet(null);
        else if (k === "shop") { location.hash = "courses"; setTimeout(() => $("#add-item")?.focus(), 80); }
        else if (k === "mot") { location.hash = "mots"; setTimeout(() => $("#note")?.focus(), 100); }
        else if (k === "sante") { location.hash = "sante"; setTimeout(() => $("#h-add")?.click(), 150); }
        else if (k === "recette") { location.hash = "recettes"; setTimeout(() => $("#rc-new")?.click(), 150); }
      }, 220);
    }));
  });
}
function wallSheet() {
  const cur = store.get(WALL_KEY, "aurore");
  openSheet(`<h3>Fond d'écran</h3>
    <div class="walls">${Object.entries(WALLS).map(([k, g]) => `<button data-w="${k}" class="${cur === k ? "on" : ""}" style="background:${g}" aria-label="${k}"></button>`).join("")}
    <button data-w="photo" class="photo ${cur.startsWith("data:") ? "on" : ""}">${icon("image", 26, 2)}<small>Ma photo</small></button></div>
    <p class="hint">Le fond d'écran reste sur cet appareil : chacun choisit le sien.</p>`, (r) => {
    $$("[data-w]", r).forEach((b) => (b.onclick = async () => {
      if (b.dataset.w === "photo") {
        const p = await pickImage(1400); if (!p) return;
        try { store.set(WALL_KEY, p.preview.replace("image/jpeg;base64", "image/jpeg;base64")); } catch { return toast("Photo trop lourde pour être gardée"); }
      } else store.set(WALL_KEY, b.dataset.w);
      closeSheet(); render();
    }));
  });
}

/* ---------- Plus ---------- */
function viewPlus() {
  const unread = unreadNotes();
  const wishes = (S.wishes || []).filter((w) => !w.done).length;
  const house = S.tasks.filter((t) => t.category === "maison" && !t.done).length;
  const vault = (S.vault_items || []).length;
  const soon = visibleDates().filter((d) => daysUntil(nextOcc(d)) <= 14).length;
  const TILE_COLOR = { mots: "#D9542F", moments: "#5B4FE0", maison: "#2E9E62", coffre: "#8E8E93", agendas: "#1E7BE6", raccourcis: "#0A84FF", recherche: "#636366", activite: "#FF9500", listes: "#34C759", sauvegarde: "#5856D6", notifications: "#FF3B30", reglages: "#8E8E93", planning: "#1E7BE6", enfants: "#F59F00", sante: "#FF2D55", recettes: "#FF9500" };
  const tile = (href, _e, title, sub, badge) => `<a class="tile" href="#${href}"><span class="ic" style="background:${TILE_COLOR[href] || "#8E8E93"}">${icon(ROUTE_ICON[href] || "dots", 18, 2.1)}</span><span class="tx"><b>${title}</b><small>${sub}</small></span>${badge ? `<i class="badge">${badge}</i>` : ""}<span class="chev">${icon("chev", 16, 2.2)}</span></a>`;
  return {
    html: `<div class="top"><h1>Plus</h1></div>
      <div class="tiles">
        ${tile("planning", "", "Planning", "Qui est où, départs et retours")}
        ${tile("enfants", "👶", "Enfants", kids().length ? kids().map((k) => k.name).join(", ") : "Garde, journal, santé, souvenirs")}
        ${tile("sante", "🩺", "Santé", (() => { const n = (S.health_items || []).filter((x) => !x.done_date && x.due_date && daysTo(x.due_date) <= 30).length; return n ? `${n} rappel${n > 1 ? "s" : ""} dans les 30 jours` : "Vaccins, rappels, documents"; })())}
        ${tile("recettes", "📖", "Recettes", (S.recipes || []).length ? `${S.recipes.length} recette${S.recipes.length > 1 ? "s" : ""}` : "Nos plats, avec photos")}
        ${tile("mots", "💌", "Petits mots", unread ? `${unread} non lu${unread > 1 ? "s" : ""}` : "Le tableau du frigo", unread)}
        ${tile("moments", "💞", "Moments à deux", `${wishes} envie${wishes > 1 ? "s" : ""}${soon ? ` · ${soon} date${soon > 1 ? "s" : ""} proche${soon > 1 ? "s" : ""}` : ""}`)}
        ${tile("maison", "🏠", "Rappels maison", `${house} rappel${house > 1 ? "s" : ""}`)}
        ${tile("coffre", "🗂️", "Coffre à infos", `${vault} fiche${vault > 1 ? "s" : ""}`)}
        ${tile("agendas", "📅", "Google & Apple", "Connecter vos agendas")}
        ${tile("raccourcis", "📲", "Raccourcis", "Écran d'accueil")}
        ${tile("recherche", "🔎", "Rechercher", "Dans toute l'appli")}
        ${tile("activite", "📰", "Fil d'activité", "Qui a fait quoi")}
        ${tile("listes", "📋", "Listes modèles", "Valise, vacances…")}
        ${tile("sauvegarde", "💾", "Sauvegarde", backupLabel(), backupLate() ? "!" : 0)}
        ${tile("notifications", "🔔", "Notifications", notifSummary())}
        ${tile("reglages", "⚙️", "Réglages", "Profil, apparence")}
      </div>`,
  };
}

/* ---------- Petits mots ---------- */
S.revealedNotes = new Set();
function viewNotes() {
  const notes = [...(S.love_notes || [])].sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-60);
  const quick = ["Je t'aime", "Bonne journée", "Pense au pain", "Je rentre tard", "Merci", "Tu me manques"];
  const other = S.partner?.display_name || "l'autre";
  const photos = [...(S.love_notes || [])].filter((n) => n.photo && !(n.hidden && n.from_id !== S.me.id && !S.revealedNotes.has(n.id))).sort((a, b) => b.created_at.localeCompare(a.created_at));
  let lastDay = "";
  const fmtT = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const bubbles = notes.map((n) => {
    const mine = n.from_id === S.me.id;
    const d = new Date(n.created_at);
    const dayLbl = sameDay(n.created_at, new Date()) ? "Aujourd'hui" : sameDay(n.created_at, addDays(new Date(), -1)) ? "Hier" : fmtDay.format(d);
    const stamp = dayLbl !== lastDay ? `<div class="stamp-day">${esc(dayLbl)}</div>` : "";
    lastDay = dayLbl;
    const locked = n.hidden && !mine && !S.revealedNotes.has(n.id);
    const body = locked
      ? `<div class="bubble them secret"><div class="sl">${icon("lock", 17, 2)} Mot secret</div><div class="blur"></div><button class="reveal" data-reveal="${n.id}">Découvrir</button></div>`
      : `${n.photo ? `<button class="chat-ph ${mine ? "me" : "them"}" data-view="${esc(n.photo)}"><img data-photo="${esc(n.photo)}" alt="Photo" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></button>` : ""}${n.body ? `<div class="bubble ${mine ? "me" : "them"} ${!mine && !n.read_at ? "new" : ""}">${esc(n.body)}</div>` : ""}`;
    return `${stamp}<div class="msg ${mine ? "me" : "them"}" data-note="${n.id}">${body}
      <div class="msg-meta">${esc(fmtT.format(d))}${n.hidden ? ` · ${icon("lock", 12, 2.2)} secret` : ""}${mine && n.read_at ? " · Lu" : ""}${n.hidden && !mine && !locked ? ` · <button class="rehide" data-hide="${n.id}">recacher</button>` : ""}
      <button class="x" data-del="${n.id}" aria-label="Effacer ce mot">Effacer</button></div></div>`;
  }).join("");
  return {
    html: `<div class="chat-head"><a class="back-btn" href="#accueil" aria-label="Retour">${icon("chev", 22, 2.2)}</a>${S.partner ? avatar(S.partner, 36) : ""}<div><b>${esc(other)}</b><small>Petits mots · une notification part à chaque mot</small></div>${photos.length ? `<button class="icon-btn ph-tab ${S.notesPhotos ? "on" : ""}" id="ph-tab" aria-label="Nos photos" title="Nos photos">${icon("image", 20, 2)}</button>` : ""}</div>
      ${S.notesPhotos ? `<div class="ph-grid-head"><b>Nos photos</b> · ${photos.length}<button class="link" id="ph-back">Retour au fil</button></div><div class="ph-grid">${photos.map((n) => `<button data-view="${esc(n.photo)}"><img data-photo="${esc(n.photo)}" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></button>`).join("")}</div>` : `<div class="chat">${bubbles || `<div class="empty">Aucun petit mot pour l'instant. Lance-toi !</div>`}</div>`}
      <div class="chat-compose" ${S.notesPhotos ? "hidden" : ""}>
        <div class="suggest">${quick.map((q) => `<button data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>
        ${S.notePhoto ? `<div class="ph-pending"><img src="${S.notePhoto.preview}" alt=""><span>Photo prête à partir</span><button id="ph-x" aria-label="Retirer la photo">✕</button></div>` : ""}
        <div class="bar2">
          <button class="round" id="ph-add" aria-label="Ajouter une photo" title="Ajouter une photo">${icon("image", 18, 2)}</button>
          <button class="round ${S.noteSecret ? "on" : ""}" id="secret" aria-pressed="${!!S.noteSecret}" aria-label="Mot secret" title="Mot secret : la notification ne montrera pas le texte">${icon("lock", 18, 2)}</button>
          <textarea id="note" rows="1" maxlength="500" placeholder="${S.noteSecret ? "Mot secret pour " : "Petit mot pour "}${esc(other)}…"></textarea>
          <button class="round send" id="send" aria-label="Envoyer">${icon("send", 18, 2.6)}</button>
        </div>
        <div class="secret-hint" ${S.noteSecret ? "" : "hidden"}>Mot secret : la notification ne montrera pas le texte.</div>
      </div>`,
    mount(root) {
      const ta = $("#note", root);
      if (S.noteDraft) ta.value = S.noteDraft;
      const grow = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 120) + "px"; };
      ta.addEventListener("input", () => { S.noteDraft = ta.value; grow(); }); grow();
      const chat = $(".chat", root); if (chat) { chat.scrollTop = chat.scrollHeight; requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight)); }
      $$("[data-q]", root).forEach((b) => (b.onclick = () => { ta.value = (ta.value ? ta.value + " " : "") + b.dataset.q; S.noteDraft = ta.value; grow(); ta.focus(); }));
      $("#send", root).onclick = async () => {
        const body = ta.value.trim(), ph = S.notePhoto;
        if (!body && !ph) return toast("Écris d'abord ton petit mot");
        const hidden = !!S.noteSecret;
        const color = NOTE_COLORS[0];
        let photo = null;
        if (ph) {
          if (!navigator.onLine && !api.demo) return toast("Il faut du réseau pour envoyer une photo");
          const btn = $("#send", root); btn.disabled = true; toast("📷 Envoi de la photo…", "", 4000);
          try { photo = await api.uploadPhoto(ph.blob); } catch (e) { btn.disabled = false; return toast("La photo n'est pas partie : " + (e.message || "erreur"), "err", 4000); }
          PHOTO_URL.set(photo, ph.preview); S.notePhoto = null;
        }
        ta.value = ""; S.noteDraft = "";
        await safe(() => api.insert("love_notes", { household_id: S.household.id, from_id: S.me.id, body, color, hidden, ...(photo ? { photo } : {}) }), api.demo ? null : photo ? "📷 Photo envoyée" : hidden ? "Mot secret envoyé" : "Envoyé");
        if (photo) render();
      };
      $("#ph-add", root).onclick = async () => { const p = await pickImage(); if (p) { S.notePhoto = p; render(); } };
      $("#ph-x", root)?.addEventListener("click", () => { S.notePhoto = null; render(); });
      $("#ph-tab", root)?.addEventListener("click", () => { S.notesPhotos = !S.notesPhotos; render(); });
      $("#ph-back", root)?.addEventListener("click", () => { S.notesPhotos = false; render(); });
      $$("[data-view]", root).forEach((b) => (b.onclick = () => photoViewer(b.dataset.view)));
      loadPhotos(root).then(() => { if (!S.notesPhotos) { const c = $(".chat", root); if (c) c.scrollTop = c.scrollHeight; window.scrollTo(0, document.body.scrollHeight); } });
      $("#secret", root).onclick = (e) => {
        S.noteSecret = !S.noteSecret;
        const b = e.currentTarget; b.classList.toggle("on", S.noteSecret); b.setAttribute("aria-pressed", S.noteSecret);
        $(".secret-hint", root).hidden = !S.noteSecret;
        ta.placeholder = (S.noteSecret ? "Mot secret pour " : "Petit mot pour ") + other + "…";
      };
      $$("[data-reveal]", root).forEach((b) => (b.onclick = () => {
        const n = S.love_notes.find((x) => x.id === b.dataset.reveal);
        S.revealedNotes.add(n.id);
        if (!n.read_at) api.update("love_notes", n.id, { read_at: new Date().toISOString() }).catch(() => {});
        render();
        setTimeout(() => { if (S.revealedNotes.delete(n.id) && route() === "mots") render(); }, 120000);
      }));
      $$("[data-hide]", root).forEach((b) => (b.onclick = () => { S.revealedNotes.delete(b.dataset.hide); render(); }));
      $$("[data-del]", root).forEach((b) => (b.onclick = async () => {
        const n = S.love_notes.find((x) => x.id === b.dataset.del);
        if (!confirm(n?.photo ? "Effacer ce message et sa photo ?" : "Effacer ce petit mot ?")) return;
        await safe(() => api.remove("love_notes", b.dataset.del));
        if (n?.photo && n.from_id === S.me.id) api.removePhoto(n.photo).catch(() => {});
      }));
      const unread = (S.love_notes || []).filter((n) => n.from_id !== S.me.id && !n.read_at && !n.hidden);
      if (unread.length) setTimeout(() => unread.forEach((n) => api.update("love_notes", n.id, { read_at: new Date().toISOString() }).catch(() => {})), 1500);
    },
  };
}

/* ---------- Moments à deux ---------- */
function viewMoments() {
  const tab = S.momentsTab;
  let html = back("Moments à deux") + `<div class="chips"><button data-tab="envies" class="${tab === "envies" ? "on" : ""}">💡 Nos envies</button><button data-tab="dates" class="${tab === "dates" ? "on" : ""}">🎂 Dates importantes</button></div>`;
  if (tab === "envies") {
    const k = S.wishKind;
    const all = (S.wishes || []).filter((w) => k === "all" || w.kind === k);
    const todo = all.filter((w) => !w.done), done = all.filter((w) => w.done);
    const row = (w) => `<div class="row ${w.done ? "done" : ""}">
        <button class="check ${w.done ? "on" : ""}" data-wdone="${w.id}">${w.done ? "✓" : ""}</button>
        <div class="main" data-wedit="${w.id}"><div class="title">${WISH_KIND[w.kind]?.[0] || "✨"} ${esc(w.title)}</div>
          <div class="meta">${w.private_to ? "🔒 Secret · " : ""}${esc(w.notes || "")}${w.created_by !== S.me.id ? ` · idée de ${esc(personName(w.created_by))}` : ""}</div></div>
        ${w.link && /^https?:\/\//i.test(w.link) ? `<a class="mini-btn" href="${esc(w.link)}" target="_blank" rel="noopener">↗</a>` : ""}</div>`;
    html += `<div class="chips">${[["all", "Tout"], ...Object.entries(WISH_KIND).map(([v, [i, l]]) => [v, `${i} ${l}`])].map(([v, l]) => `<button data-wk="${v}" class="${k === v ? "on" : ""}">${l}</button>`).join("")}</div>
      <button class="btn ghost" id="random">🎲 On fait quoi ? (au hasard)</button>
      <div class="card" style="margin-top:14px">${todo.length ? todo.map(row).join("") : `<div class="empty">Aucune envie ici. Ajoute un resto, une sortie, un week-end…</div>`}</div>
      ${done.length ? `<div class="group-title">Déjà fait · ${done.length}</div><div class="card">${done.map(row).join("")}</div>` : ""}
      <p class="hint">🎁 Les <b>idées cadeaux</b> sont secrètes : seule la personne qui les écrit peut les voir.</p>`;
  } else {
    const list = visibleDates().map((d) => ({ d, next: nextOcc(d) })).sort((a, b) => a.next - b.next);
    html += `<div class="card">${list.length ? list.map(({ d, next }) => {
      const n = daysUntil(next);
      return `<div class="row" data-dedit="${d.id}"><div class="time" style="font-size:22px">${SD_ICON[d.kind] || "⭐"}</div>
        <div class="main"><div class="title">${esc(d.title)}</div>
          <div class="meta">${esc(fmtDM.format(next))}${d.year ? ` · ${next.getFullYear() - d.year} ans` : ""} · rappel ${d.remind_days} j avant${d.only_me ? " · 🤫 pour moi seul" : ""}</div></div>
        <span class="chip ${n <= 7 ? "late" : ""}">${inLabel(n)}</span></div>`;
    }).join("") : `<div class="empty">Ajoute vos anniversaires, votre anniversaire de mariage, les fêtes…</div>`}</div>
      <p class="hint">🔔 Vous recevez une notification <b>quelques jours avant</b> (pour prévoir un cadeau), la veille, puis le jour J. Avec « 🤫 pour moi seul », seule la personne qui a créé la date est prévenue : pratique pour l'anniversaire de l'autre !</p>`;
  }
  return {
    html, fab: () => (S.momentsTab === "envies" ? wishSheet(null) : dateSheet(null)),
    mount(root) {
      $$("[data-tab]", root).forEach((b) => (b.onclick = () => { S.momentsTab = b.dataset.tab; render(); }));
      $$("[data-wk]", root).forEach((b) => (b.onclick = () => { S.wishKind = b.dataset.wk; render(); }));
      $$("[data-wdone]", root).forEach((b) => (b.onclick = () => { const w = S.wishes.find((x) => x.id === b.dataset.wdone); safe(() => api.update("wishes", w.id, { done: !w.done }), !w.done ? "✅ Super, c'est fait !" : null); }));
      $$("[data-wedit]", root).forEach((b) => (b.onclick = () => wishSheet(S.wishes.find((x) => x.id === b.dataset.wedit))));
      $$("[data-dedit]", root).forEach((b) => (b.onclick = () => dateSheet(S.special_dates.find((x) => x.id === b.dataset.dedit))));
      $("#random", root)?.addEventListener("click", function pick() {
        const pool = (S.wishes || []).filter((w) => !w.done && w.kind !== "cadeau" && (S.wishKind === "all" || w.kind === S.wishKind));
        if (!pool.length) return toast("Ajoute d'abord quelques envies 😉");
        const w = pool[Math.floor(Math.random() * pool.length)];
        openSheet(`<div class="random"><div class="big">${WISH_KIND[w.kind]?.[0] || "✨"}</div><h3>${esc(w.title)}</h3><p class="hint">${esc(w.notes || "")}</p>
          <button class="btn" id="again">🎲 Une autre idée</button><button class="btn ghost" id="ok">C'est parti !</button></div>`, (r) => {
          $("#again", r).onclick = pick; $("#ok", r).onclick = closeSheet;
        });
      });
    },
  };
}

function wishSheet(w) {
  const isNew = !w;
  openSheet(`<h3>${isNew ? "Nouvelle envie" : "Modifier"}</h3>
    <form id="f">
      <label class="f">Type</label>${segHTML("kind", Object.entries(WISH_KIND).map(([v, [i, l]]) => [v, `${i} ${l.split(" ")[0]}`]), w?.kind || (S.wishKind !== "all" ? S.wishKind : "resto"))}
      <label class="f">Quoi ?</label><input name="title" required value="${esc(w?.title || "")}" placeholder="Ex : Le restaurant italien du centre">
      <label class="f">Détails</label><input name="notes" value="${esc(w?.notes || "")}" placeholder="Facultatif">
      <label class="f">Lien (site, réservation…)</label><input name="link" type="url" value="${esc(w?.link || "")}" placeholder="https://…">
      <div class="switch"><span>🔒 Secret (visible seulement par moi)<br><small class="hint">Idéal pour les idées cadeaux</small></span><input type="checkbox" name="secret" ${w?.private_to ? "checked" : ""}></div>
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    $('.seg[data-seg="kind"]', root).addEventListener("change", () => { if (isNew) f.secret.checked = segVal(root, "kind") === "cadeau"; });
    if (isNew) { f.secret.checked = segVal(root, "kind") === "cadeau"; setTimeout(() => f.title.focus(), 150); }
    f.onsubmit = async (e) => {
      e.preventDefault(); closeSheet();
      const row = { kind: segVal(root, "kind"), title: f.title.value.trim(), notes: f.notes.value.trim() || null, link: f.link.value.trim() || null, private_to: f.secret.checked ? S.me.id : null };
      if (isNew) await safe(() => api.insert("wishes", { household_id: S.household.id, done: false, ...row }), row.private_to ? "🔒 Ajouté (secret)" : "💡 Ajouté");
      else await safe(() => api.update("wishes", w.id, row), "Enregistré");
    };
    $("#del", root)?.addEventListener("click", () => { if (confirm("Supprimer ?")) { closeSheet(); safe(() => api.remove("wishes", w.id)); } });
  });
}

function dateSheet(d) {
  const isNew = !d;
  const y0 = d?.year || new Date().getFullYear();
  const val = d ? `${y0}-${pad(d.month)}-${pad(d.day)}` : "";
  const presets = [["anniv", "🎂 Anniversaire", ""], ["mariage", "💍 Anniv. de mariage", ""], ["fete", "💘 Saint-Valentin", "02-14"], ["fete", "🎄 Noël", "12-25"]];
  openSheet(`<h3>${isNew ? "Nouvelle date importante" : "Modifier la date"}</h3>
    ${isNew ? `<div class="chips">${presets.map(([k, l, md], i) => `<button type="button" data-p="${i}">${l}</button>`).join("")}</div>` : ""}
    <form id="f">
      <label class="f">Quoi ?</label><input name="title" required value="${esc(d?.title || "")}" placeholder="Ex : Anniversaire de maman">
      <label class="f">Type</label>${segHTML("kind", Object.entries(SD_LABEL).map(([v, l]) => [v, `${SD_ICON[v]} ${l}`]), d?.kind || "anniv")}
      <label class="f">Date</label><input type="date" name="date" required value="${val}">
      <div class="switch"><span>Afficher l'âge / le nombre d'années<br><small class="hint">Utilise l'année de la date ci-dessus</small></span><input type="checkbox" name="withyear" ${d ? (d.year ? "checked" : "") : "checked"}></div>
      <label class="f">Me prévenir</label>
      <select name="remind">${[[1, "1 jour avant"], [3, "3 jours avant"], [7, "1 semaine avant"], [14, "2 semaines avant"], [30, "1 mois avant"]].map(([v, l]) => `<option value="${v}" ${v === (d?.remind_days ?? 7) ? "selected" : ""}>${l}</option>`).join("")}</select>
      <div class="switch"><span>🤫 Rappel seulement pour moi<br><small class="hint">Surprise : l'autre ne reçoit pas la notification</small></span><input type="checkbox" name="onlyme" ${d?.only_me ? "checked" : ""}></div>
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    $$("[data-p]", root).forEach((b) => (b.onclick = () => {
      const [k, l, md] = presets[b.dataset.p];
      f.title.value = l.replace(/^\S+\s/, "") + (k === "anniv" ? " de " : "");
      $$(`.seg[data-seg="kind"] button`, root).forEach((x) => x.classList.toggle("on", x.dataset.v === k));
      if (md) { f.date.value = `${new Date().getFullYear()}-${md}`; f.withyear.checked = false; }
      f.title.focus();
    }));
    f.onsubmit = async (e) => {
      e.preventDefault();
      const [yy, mm, dd] = f.date.value.split("-").map(Number);
      const row = { title: f.title.value.trim(), kind: segVal(root, "kind"), month: mm, day: dd, year: f.withyear.checked ? yy : null, remind_days: Number(f.remind.value), only_me: f.onlyme.checked };
      closeSheet();
      if (isNew) await safe(() => api.insert("special_dates", { household_id: S.household.id, ...row }), "🎂 Date ajoutée");
      else await safe(() => api.update("special_dates", d.id, row), "Enregistré");
    };
    $("#del", root)?.addEventListener("click", () => { if (confirm("Supprimer cette date ?")) { closeSheet(); safe(() => api.remove("special_dates", d.id)); } });
  });
}

/* ---------- Rappels maison ---------- */
const HOUSE_PRESETS = [
  ["🌬️", "Nettoyer les filtres de la VMC", "monthly", 6], ["🔥", "Entretien de la chaudière / pompe à chaleur", "yearly", 1],
  ["☕", "Détartrer la cafetière et la bouilloire", "monthly", 1], ["🍽️", "Nettoyer le filtre du lave-vaisselle", "monthly", 1],
  ["🧺", "Nettoyer le filtre du lave-linge", "monthly", 3], ["🚨", "Tester les détecteurs de fumée", "monthly", 6],
  ["❄️", "Nettoyer le frigo et le congélateur", "monthly", 6], ["♨️", "Purger les radiateurs", "yearly", 1],
  ["🍂", "Nettoyer les gouttières", "yearly", 1], ["🌿", "Tailler la haie", "monthly", 6],
  ["🚗", "Révision de la voiture", "yearly", 1], ["🛏️", "Retourner le matelas", "monthly", 6],
];
function viewHouse() {
  const list = S.tasks.filter((t) => t.category === "maison" && !t.done).sort((a, b) => (a.due_at || "9").localeCompare(b.due_at || "9"));
  const have = new Set(list.map((t) => t.title.toLowerCase()));
  const presets = HOUSE_PRESETS.filter((p) => !have.has(p[1].toLowerCase()));
  return {
    html: `${back("Rappels maison", "L'entretien qui revient, sans y penser")}
      <div class="card">${list.length ? list.map(taskRow).join("") : `<div class="empty">Aucun rappel. Choisis-en dans la liste ci-dessous 👇</div>`}</div>
      <p class="hint">Quand tu coches un rappel, il repart automatiquement pour la fois suivante (ex. dans 6 mois). Une notification arrive le jour venu.</p>
      ${presets.length ? `<div class="group-title">Ajouter en 1 clic</div><div class="presets">${presets.map((p, i) => `<button data-hp="${HOUSE_PRESETS.indexOf(p)}"><span>${p[0]}</span><b>${esc(p[1])}</b><small>${esc(recLabel(p[2], p[3]))}</small></button>`).join("")}</div>` : ""}`,
    fab: () => taskSheet(null, { category: "maison", recurrence: "monthly", rec_interval: 1 }),
    mount(root) {
      bindRows(root);
      $$("[data-hp]", root).forEach((b) => (b.onclick = () => {
        const [, title, rec, n] = HOUSE_PRESETS[b.dataset.hp];
        taskSheet(null, { title, recurrence: rec, rec_interval: n, category: "maison", due_at: fromInputs(ymd(addDays(new Date(), 7)), null) });
      }));
    },
  };
}

/* ---------- Coffre à infos ---------- */
function viewVault() {
  const c = S.vaultCat;
  const items = (S.vault_items || []).filter((v) => c === "all" || v.category === c).sort((a, b) => a.title.localeCompare(b.title, "fr"));
  const card = (v) => {
    const n = v.expires_on ? daysUntil(dateFromYMD(v.expires_on)) : null;
    return `<div class="card vault" data-search="${esc((v.title + " " + (v.content || "")).toLowerCase())}">
      <div class="vault-head" data-vedit="${v.id}"><span class="ic">${VAULT_CAT[v.category]?.[0] || "📌"}</span><b>${esc(v.title)}</b><span class="mini-btn">✏️</span></div>
      ${v.content ? `<div class="vault-body">${esc(v.content)}</div>` : ""}
      <div class="vault-foot">${v.expires_on ? `<span class="chip ${n <= 30 ? "late" : ""}">⏳ ${n < 0 ? "Expiré le" : "Expire le"} ${esc(fmtDMY.format(dateFromYMD(v.expires_on)))}</span>` : "<span></span>"}
        ${v.content ? `<button class="mini-btn" data-vcopy="${v.id}">📋 Copier</button>` : ""}</div></div>`;
  };
  return {
    html: `${back("Coffre à infos", "Tout ce qu'on cherche toujours au mauvais moment")}
      <input id="vq" type="search" placeholder="🔎 Rechercher (wifi, plombier, assurance…)" style="margin-bottom:10px">
      <div class="chips">${[["all", "Tout"], ...Object.entries(VAULT_CAT).map(([v, [i, l]]) => [v, `${i} ${l}`])].map(([v, l]) => `<button data-vc="${v}" class="${c === v ? "on" : ""}">${l}</button>`).join("")}</div>
      ${items.length ? items.map(card).join("") : `<div class="card"><div class="empty">Rien ici pour l'instant. Appuie sur + pour ajouter une fiche.</div></div>`}
      <p class="hint">⚠️ N'enregistre pas ici de <b>codes de carte bancaire</b>, de numéros de compte ni de mots de passe importants : un vrai gestionnaire de mots de passe est fait pour ça.</p>`,
    fab: () => vaultSheet(null),
    mount(root) {
      $$("[data-vc]", root).forEach((b) => (b.onclick = () => { S.vaultCat = b.dataset.vc; render(); }));
      $("#vq", root).oninput = (e) => { const q = e.target.value.trim().toLowerCase(); $$(".vault", root).forEach((el) => (el.style.display = !q || el.dataset.search.includes(q) ? "" : "none")); };
      $$("[data-vedit]", root).forEach((b) => (b.onclick = () => vaultSheet(S.vault_items.find((v) => v.id === b.dataset.vedit))));
      $$("[data-vcopy]", root).forEach((b) => (b.onclick = () => { const v = S.vault_items.find((x) => x.id === b.dataset.vcopy); navigator.clipboard?.writeText(v.content).then(() => toast("Copié ✅"), () => toast("Copie impossible")); }));
    },
  };
}
function vaultSheet(v) {
  const isNew = !v;
  openSheet(`<h3>${isNew ? "Nouvelle fiche" : "Modifier la fiche"}</h3>
    <form id="f">
      <label class="f">Catégorie</label>${segHTML("cat", Object.entries(VAULT_CAT).map(([k, [i, l]]) => [k, `${i} ${l}`]), v?.category || (S.vaultCat !== "all" ? S.vaultCat : "autre"))}
      <label class="f">Titre</label><input name="title" required value="${esc(v?.title || "")}" placeholder="Ex : Wifi maison, Électricien, Passeport d'Elle…">
      <label class="f">Contenu</label><textarea name="content" rows="4" placeholder="Numéro, code, adresse, référence de contrat…">${esc(v?.content || "")}</textarea>
      <label class="f">Date d'expiration / d'échéance (facultatif)</label><input type="date" name="exp" value="${esc(v?.expires_on || "")}">
      <label class="f">Prévenir</label>
      <select name="remind">${[[7, "1 semaine avant"], [15, "15 jours avant"], [30, "1 mois avant"], [60, "2 mois avant"], [90, "3 mois avant"]].map(([d, l]) => `<option value="${d}" ${d === (v?.remind_days ?? 30) ? "selected" : ""}>${l}</option>`).join("")}</select>
      <div class="hint">Pour une carte d'identité ou un passeport, mets 3 mois : les délais de rendez-vous en mairie sont souvent longs.</div>
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    if (isNew) setTimeout(() => f.title.focus(), 150);
    f.onsubmit = async (e) => {
      e.preventDefault(); closeSheet();
      const row = { category: segVal(root, "cat"), title: f.title.value.trim(), content: f.content.value.trim() || null, expires_on: f.exp.value || null, remind_days: Number(f.remind.value) };
      if (isNew) await safe(() => api.insert("vault_items", { household_id: S.household.id, ...row }), "🗂️ Fiche ajoutée");
      else await safe(() => api.update("vault_items", v.id, row), "Enregistré");
    };
    $("#del", root)?.addEventListener("click", () => { if (confirm("Supprimer cette fiche ?")) { closeSheet(); safe(() => api.remove("vault_items", v.id)); } });
  });
}

/* ---------- Raccourcis écran d'accueil ---------- */
function viewShortcuts() {
  const ios = S.cal.platform === "ios";
  const base = location.origin + location.pathname;
  const ETA = [0, 5, 10, 15, 20, 25, 30];
  const copyBtn = (url, label) => `<button class="btn ghost small" data-copy="${esc(url)}">${label}</button>`;
  const html = `${back("Raccourcis", "Aller encore plus vite")}
    <div class="chips"><button data-pf="android" class="${!ios ? "on" : ""}">🤖 Android</button><button data-pf="ios" class="${ios ? "on" : ""}">🍏 iPhone</button></div>
    ${ios ? `
      <div class="card"><h2>« Je rentre » avec le menu des minutes</h2>
        <p class="hint" style="margin-top:0">Sur iPhone, l'appui long sur l'icône d'une appli web n'affiche pas de menu (Apple le réserve aux applis de l'App Store). Mais l'appli <b>Raccourcis</b>, déjà installée sur l'iPhone, fait encore mieux : un bouton sur l'écran d'accueil qui demande <b>dans combien de minutes</b>, puis envoie la notification.</p>
        <ol class="steps">
          <li>Une seule fois : ouvre <b>NousDeux dans Safari</b> (${copyBtn(base, "copier le lien")}) et connecte-toi. Les raccourcis passent par Safari.</li>
          <li>Ouvre l'appli <b>Raccourcis</b> → <b>＋</b> → <b>Ajouter une action</b> → cherche <b>« Choisir dans le menu »</b>.</li>
          <li>Mets comme titre « Je rentre » et crée ces choix : <b>Maintenant, 5 min, 10 min, 15 min, 20 min, 25 min, 30 min</b>.</li>
          <li>Sous chaque choix, ajoute l'action <b>« Ouvrir les URL »</b> avec le lien correspondant :
            <div class="links">${ETA.map((n) => copyBtn(`${base}?a=rentre&m=${n}#accueil`, n ? n + " min" : "Maintenant")).join("")}</div></li>
          <li>Renomme le raccourci « Je rentre », puis touche <b>Partager ⬆︎ → « Sur l'écran d'accueil »</b>. Tu peux aussi le mettre dans un <b>widget Raccourcis</b> avec les autres.</li>
        </ol></div>
      <div class="card"><h2>Les autres raccourcis</h2>
        <p class="hint" style="margin-top:0">Même principe, avec une seule action <b>« Ouvrir les URL »</b> :</p>
        <div class="links">${copyBtn(`${base}?a=course#courses`, "🛒 Ajouter une course")}${copyBtn(`${base}?a=event#agenda`, "📅 Nouvel événement")}${copyBtn(`${base}?a=mot#mots`, "💌 Petit mot")}${copyBtn(`${base}?a=recupere#enfants`, "🚗 Je récupère l'enfant")}${copyBtn(`${base}?a=depose#enfants`, "🎒 Je dépose l'enfant")}${copyBtn(`${base}?a=rentre#accueil`, "🚗 Je rentre (choix dans l'appli)")}</div>
        <p class="hint">Astuce : un <b>widget Raccourcis</b> sur l'écran d'accueil regroupe tous ces boutons au même endroit.</p></div>`
    : `
      <div class="card"><h2>Appui long sur l'icône</h2>
        <ol class="steps">
          <li>Sur l'écran d'accueil, <b>reste appuyé</b> sur l'icône <b>NousDeux</b>.</li>
          <li>Un menu s'ouvre : <b>🚗 Je rentre</b>, <b>🛒 Ajouter une course</b>, <b>📅 Nouvel événement</b>, <b>💌 Écrire un petit mot</b>.</li>
          <li><b>Je rentre</b> ouvre directement le choix « Maintenant, 5, 10… 30 min ». <b>Ajouter une course</b> ouvre le clavier, prêt à taper.</li>
          <li>Astuce : <b>reste appuyé sur un raccourci du menu et fais-le glisser</b> sur l'écran d'accueil : il devient une icône à part entière.</li>
        </ol>
        <p class="hint">Android met à jour ce menu tout seul, en général dans la journée. S'il montre encore les anciens raccourcis, désinstalle puis réinstalle NousDeux depuis Chrome.</p></div>`}
    <div class="card"><h2>Et les widgets ?</h2>
      <p class="hint" style="margin:0">Les vrais widgets qui affichent la liste de courses en direct sont réservés aux applis des stores. Ce qui les remplace très bien : les <b>notifications</b>, le <b>résumé du matin</b> et ces <b>raccourcis</b>.</p></div>`;
  return {
    html, mount(root) {
      $$("[data-pf]", root).forEach((b) => (b.onclick = () => { S.cal.platform = b.dataset.pf; render(); }));
      $$("[data-copy]", root).forEach((b) => (b.onclick = () => navigator.clipboard?.writeText(b.dataset.copy).then(() => toast("Lien copié ✅"), () => toast(b.dataset.copy, "", 5000))));
    },
  };
}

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

/* ------------------------------------------------------------------ */
/* Version 1.3 : listes modèles réutilisables                          */
/* ------------------------------------------------------------------ */
const CHECK_PRESETS = [
  ["🧳", "Valise du week-end", ["Vêtements pour 2 jours", "Pyjamas", "Trousses de toilette", "Brosses à dents", "Chargeurs de téléphone", "Médicaments", "Lunettes de soleil", "Maillots de bain", "Papiers et cartes", "Clés de la maison"]],
  ["🏝️", "Avant de partir en vacances", ["Fermer l'arrivée d'eau", "Débrancher les appareils en veille", "Vider le frigo", "Sortir les poubelles", "Fermer fenêtres et volets", "Faire arroser les plantes", "Prévenir les voisins", "Mettre le chauffage en hors-gel", "Prendre les papiers d'identité", "Activer la réponse d'absence"]],
  ["🏖️", "Sac plage / piscine", ["Maillots de bain", "Serviettes", "Crème solaire", "Casquettes / chapeaux", "Gourdes d'eau", "Goûter", "Lunettes de natation", "Sac pour les affaires mouillées"]],
  ["🧺", "Pique-nique", ["Nappe ou plaid", "Couverts", "Gobelets", "Sac poubelle", "Glacière", "Pain", "Boissons", "Ouvre-bouteille", "Serviettes en papier"]],
  ["🎄", "Repas de fête à la maison", ["Faire le plan de table", "Sortir les rallonges et les chaises", "Commander le pain / la bûche", "Mettre les boissons au frais", "Préparer l'apéritif", "Vider le lave-vaisselle avant", "Prévoir des boîtes pour les restes"]],
];
S.checklistId = null;

function viewChecklists() {
  const lists = [...(S.checklists || [])].sort((a, b) => a.position - b.position);
  const items = (S.checklist_items || []);
  const cur = lists.find((l) => l.id === S.checklistId);
  if (!cur) {
    const prog = (l) => { const it = items.filter((i) => i.checklist_id === l.id); return [it.filter((i) => i.checked).length, it.length]; };
    const have = new Set(lists.map((l) => l.name));
    return {
      html: `${back("Listes modèles", "Des check-lists qu'on réutilise à chaque fois")}
        ${lists.length ? `<div class="card">${lists.map((l) => { const [d, n] = prog(l); return `<div class="row" data-open="${l.id}"><div class="time" style="font-size:24px">${esc(l.icon)}</div><div class="main"><div class="title">${esc(l.name)}</div><div class="progress"><i style="width:${n ? Math.round((d / n) * 100) : 0}%"></i></div></div><span class="chip">${d}/${n}</span></div>`; }).join("")}</div>`
          : `<div class="card"><div class="empty">Aucune liste pour l'instant. Pars d'un modèle ci-dessous ou crée la tienne avec +.</div></div>`}
        <p class="hint">Principe : on coche au fur et à mesure, puis <b>« Tout décocher »</b> remet la liste à zéro pour la prochaine fois.</p>
        ${CHECK_PRESETS.some((p) => !have.has(p[1])) ? `<div class="group-title">Créer depuis un modèle</div><div class="presets">${CHECK_PRESETS.map((p, i) => have.has(p[1]) ? "" : `<button data-cp="${i}"><span>${p[0]}</span><b>${esc(p[1])}</b><small>${p[2].length} éléments</small></button>`).join("")}</div>` : ""}`,
      fab: () => checklistSheet(null),
      mount(root) {
        $$("[data-open]", root).forEach((b) => (b.onclick = () => { S.checklistId = b.dataset.open; render(); }));
        $$("[data-cp]", root).forEach((b) => (b.onclick = async () => {
          const [icon, name, its] = CHECK_PRESETS[b.dataset.cp];
          const l = await safe(() => api.insert("checklists", { household_id: S.household.id, name, icon, position: lists.length }));
          if (!l) return;
          for (const [i, text] of its.entries()) await api.insert("checklist_items", { household_id: S.household.id, checklist_id: l.id, text, checked: false, position: i });
          S.checklistId = l.id; toast(`${icon} Liste créée : modifie-la comme tu veux`);
        }));
      },
    };
  }
  const its = items.filter((i) => i.checklist_id === cur.id).sort((a, b) => a.position - b.position);
  const done = its.filter((i) => i.checked).length;
  return {
    html: `<div class="top"><div class="back-title"><button class="icon-btn" id="cl-back" aria-label="Retour">‹</button><div><h1>${esc(cur.icon)} ${esc(cur.name)}</h1><div class="sub">${done} / ${its.length} fait${done > 1 ? "s" : ""}</div></div></div><button class="icon-btn" id="cl-menu">⋯</button></div>
      <div class="progress big"><i style="width:${its.length ? Math.round((done / its.length) * 100) : 0}%"></i></div>
      <form class="add-bar" id="cl-add" style="margin-top:14px"><input id="cl-text" autocomplete="off" placeholder="Ajouter un élément…" enterkeyhint="done"><button aria-label="Ajouter">+</button></form>
      <div class="card">${its.length ? its.map((i) => `<div class="item ${i.checked ? "checked" : ""}">
          <button class="check ${i.checked ? "on" : ""}" data-ci="${i.id}">${i.checked ? "✓" : ""}</button>
          <div class="name" data-ci="${i.id}">${esc(i.text)}</div>
          <button class="mini-btn" data-cedit="${i.id}" aria-label="Modifier">${icon("edit", 16)}</button>
          <button class="mini-btn" data-cdel="${i.id}" aria-label="Retirer">✕</button></div>`).join("") : `<div class="empty">Liste vide : ajoute des éléments ci-dessus.</div>`}</div>
      ${done ? `<button class="btn ghost" id="cl-reset">↺ Tout décocher (réutiliser la liste)</button>` : ""}`,
    mount(root) {
      $("#cl-back", root).onclick = () => { S.checklistId = null; render(); };
      $("#cl-menu", root).onclick = () => checklistSheet(cur);
      $("#cl-add", root).onsubmit = async (e) => {
        e.preventDefault();
        const v = $("#cl-text", root).value.trim(); if (!v) return;
        $("#cl-text", root).value = "";
        await safe(() => api.insert("checklist_items", { household_id: S.household.id, checklist_id: cur.id, text: v, checked: false, position: its.length }));
        setTimeout(() => $("#cl-text")?.focus(), 60);
      };
      $$("[data-ci]", root).forEach((b) => (b.onclick = async () => {
        const it = its.find((x) => x.id === b.dataset.ci);
        await safe(() => api.update("checklist_items", it.id, { checked: !it.checked }));
        if (!it.checked && done + 1 === its.length) toast("🎉 Liste terminée !");
      }));
      $$("[data-cdel]", root).forEach((b) => (b.onclick = () => safe(() => api.remove("checklist_items", b.dataset.cdel))));
      $$("[data-cedit]", root).forEach((b) => (b.onclick = () => {
        const it = its.find((x) => x.id === b.dataset.cedit); if (!it) return;
        openSheet(`<h3>Modifier</h3><form id="ce"><textarea name="t" rows="2" required>${esc(it.text)}</textarea><button class="btn" type="submit">Enregistrer</button></form>`, (r) => {
          const ta = $("textarea", r); setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 150);
          ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#ce", r).requestSubmit(); } });
          $("#ce", r).onsubmit = async (e) => { e.preventDefault(); const v = ta.value.trim(); closeSheet(); if (v && v !== it.text) await safe(() => api.update("checklist_items", it.id, { text: v }), "✏️ Modifié"); };
        });
      }));
      $("#cl-reset", root)?.addEventListener("click", async () => {
        for (const it of its.filter((x) => x.checked)) await api.update("checklist_items", it.id, { checked: false });
        toast("↺ Liste remise à zéro");
      });
    },
  };
}
function checklistSheet(l) {
  const isNew = !l;
  const icons = ["📋", "🧳", "🏝️", "🏖️", "🧺", "🎄", "🏕️", "👶", "🐶", "🚗", "🏠", "🎒"];
  openSheet(`<h3>${isNew ? "Nouvelle liste" : "Gérer la liste"}</h3>
    <form id="f">
      <label class="f">Nom</label><input name="name" required value="${esc(l?.name || "")}" placeholder="Ex : Sac de sport, Départ au ski…">
      <label class="f">Icône</label>${segHTML("icon", icons.map((i) => [i, i]), l?.icon || "📋")}
      <button class="btn" type="submit">${isNew ? "Créer" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer la liste</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    f.onsubmit = async (e) => {
      e.preventDefault(); closeSheet();
      const row = { name: f.name.value.trim(), icon: segVal(root, "icon") };
      if (isNew) { const r = await safe(() => api.insert("checklists", { household_id: S.household.id, position: (S.checklists || []).length, ...row })); if (r) S.checklistId = r.id; }
      else await safe(() => api.update("checklists", l.id, row));
    };
    $("#del", root)?.addEventListener("click", async () => {
      if (!confirm(`Supprimer « ${l.name} » ?`)) return;
      closeSheet();
      const ids = (S.checklist_items || []).filter((i) => i.checklist_id === l.id).map((i) => i.id);
      if (ids.length) await safe(() => api.remove("checklist_items", ids));
      await safe(() => api.remove("checklists", l.id), "Liste supprimée");
      S.checklistId = null;
    });
  });
}

/* ------------------------------------------------------------------ */
/* Version 1.3 : sauvegarde, export, restauration                      */
/* ------------------------------------------------------------------ */
const LAST_BACKUP = "nousdeux-derniere-sauvegarde";
const BACKUP_TABLES = ["shopping_lists", "shopping_items", "events", "tasks", "vault_items", "wishes", "special_dates", "love_notes", "checklists", "checklist_items", "schedule_blocks", "shopping_favorites", "children", "child_care", "child_log", "child_contacts", "health_items", "health_docs", "recipes", "task_notes", "night_duty"];
const backupOld = () => { const d = store.get(LAST_BACKUP, null); return !d || Date.now() - new Date(d) > 30 * 864e5; };
const backupLate = () => !api?.demo && backupOld();
function backupLabel() { const d = store.get(LAST_BACKUP, null); return d ? `Dernière : ${ago(d)}` : "Jamais faite"; }
const today = () => ymd(new Date());

async function deliverFile(name, mime, text) {
  const blob = new Blob([text], { type: mime });
  try {
    const file = new File([blob], name, { type: mime });
    if (navigator.canShare?.({ files: [file] }) && /iphone|ipad|android/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file], title: name });
      return true;
    }
  } catch (e) { if (e?.name === "AbortError") return false; }
  try {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return true;
  } catch { toast("Téléchargement impossible sur cet appareil"); return false; }
}
function csvOf(rows, cols) {
  const cell = (v) => { v = v == null ? "" : String(v); return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  return "\ufeff" + [cols.map((c) => cell(c[0])).join(";"), ...rows.map((r) => cols.map((c) => cell(c[1](r))).join(";"))].join("\r\n");
}
const frDate = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "");
const CSV_EXPORTS = {
  courses: ["🛒 Courses", () => csvOf(S.shopping_items, [["Liste", (r) => S.shopping_lists.find((l) => l.id === r.list_id)?.name], ["Article", (r) => r.name], ["Quantité", (r) => r.qty], ["Rayon", (r) => r.category], ["Coché", (r) => (r.checked ? "oui" : "non")]])],
  taches: ["✅ Tâches", () => csvOf(S.tasks, [["Tâche", (r) => r.title], ["Pour", (r) => personName(r.assignee_id)], ["Échéance", (r) => frDate(r.due_at)], ["Répétition", (r) => recLabel(r.recurrence, r.rec_interval)], ["Faite", (r) => (r.done ? "oui" : "non")], ["Notes", (r) => r.notes]])],
  agenda: ["📅 Agenda", () => csvOf([...S.events].sort((a, b) => a.start_at.localeCompare(b.start_at)), [["Événement", (r) => r.title], ["Début", (r) => frDate(r.start_at)], ["Fin", (r) => frDate(r.end_at)], ["Journée entière", (r) => (r.all_day ? "oui" : "non")], ["Pour", (r) => personName(r.owner_id)], ["Lieu", (r) => r.location], ["Notes", (r) => r.notes]])],
  coffre: ["🗂️ Coffre", () => csvOf(S.vault_items, [["Catégorie", (r) => VAULT_CAT[r.category]?.[1]], ["Titre", (r) => r.title], ["Contenu", (r) => r.content], ["Expire le", (r) => r.expires_on]])],
  dates: ["🎂 Dates importantes", () => csvOf(S.special_dates, [["Quoi", (r) => r.title], ["Jour", (r) => r.day], ["Mois", (r) => r.month], ["Année", (r) => r.year], ["Rappel (jours avant)", (r) => r.remind_days]])],
  envies: ["💡 Envies", () => csvOf(S.wishes, [["Type", (r) => WISH_KIND[r.kind]?.[1]], ["Quoi", (r) => r.title], ["Détails", (r) => r.notes], ["Lien", (r) => r.link], ["Fait", (r) => (r.done ? "oui" : "non")]])],
};
function icsOfAgenda() {
  const e = (x) => String(x ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
  const u = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NousDeux//Export//FR", "X-WR-CALNAME:NousDeux (export)"];
  for (const ev of S.events) {
    const d = new Date(ev.start_at);
    L.push("BEGIN:VEVENT", `UID:${ev.id}@nousdeux`, `DTSTAMP:${u(new Date())}`);
    if (ev.all_day) { const n = addDays(d, 1); L.push(`DTSTART;VALUE=DATE:${ymd(d).replace(/-/g, "")}`, `DTEND;VALUE=DATE:${ymd(n).replace(/-/g, "")}`); }
    else L.push(`DTSTART:${u(ev.start_at)}`, `DTEND:${u(ev.end_at || d.getTime() + 3600e3)}`);
    L.push(`SUMMARY:${e(ev.title)}`);
    if (ev.location) L.push(`LOCATION:${e(ev.location)}`);
    if (ev.notes) L.push(`DESCRIPTION:${e(ev.notes)}`);
    L.push("END:VEVENT");
  }
  for (const sd of S.special_dates || []) {
    const start = `${sd.year || 2000}${pad(sd.month)}${pad(sd.day)}`;
    const n = addDays(new Date(sd.year || 2000, sd.month - 1, sd.day), 1);
    L.push("BEGIN:VEVENT", `UID:date-${sd.id}@nousdeux`, `DTSTAMP:${u(new Date())}`, `DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${ymd(n).replace(/-/g, "")}`, "RRULE:FREQ=YEARLY", `SUMMARY:${e((SD_ICON[sd.kind] || "") + " " + sd.title)}`, "END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.join("\r\n") + "\r\n";
}

function viewBackup() {
  const counts = BACKUP_TABLES.reduce((n, t) => n + (S[t] || []).length, 0);
  const html = `${back("Sauvegarde", "L'assurance-vie de vos données")}
    <div class="card">
      <p style="margin:0 0 8px">C'est comme <b>photocopier vos papiers importants</b> et ranger la copie dans un tiroir : si un jour il arrive quelque chose au serveur, vous avez tout chez vous.</p>
      <p class="hint" style="margin:0">L'offre gratuite de Supabase ne fait pas de sauvegarde automatique : une sauvegarde par mois est une bonne habitude. NousDeux te le rappelle avec un <b>!</b> sur l'onglet Plus.</p>
      <div class="status ${backupOld() ? "bad" : "good"}">${store.get(LAST_BACKUP, null) ? `💾 Dernière sauvegarde ${esc(ago(store.get(LAST_BACKUP)))} sur cet appareil` : "⚠️ Aucune sauvegarde faite sur cet appareil pour l'instant"}</div>
      <button class="btn big" id="bk-full">💾 Télécharger la sauvegarde complète</button>
      <p class="hint">${counts} éléments : agenda, tâches, courses, coffre, envies, dates, petits mots, listes. Range le fichier dans ton Google Drive, iCloud Drive ou sur ton PC.</p>
    </div>
    <div class="group-title">Exporter pour l'ouvrir ailleurs</div>
    <div class="card">
      <button class="btn ghost" id="bk-ics">📅 Agenda complet (.ics, pour Google / Apple / Outlook)</button>
      <label class="f">Tableau Excel / LibreOffice (.csv)</label>
      <div class="links">${Object.entries(CSV_EXPORTS).map(([k, [l]]) => `<button class="btn ghost small" data-csv="${k}">${l}</button>`).join("")}</div>
    </div>
    <div class="group-title">Restaurer une sauvegarde</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Choisis un fichier <code>nousdeux-sauvegarde-….json</code>. Les éléments sont <b>ajoutés ou remis à jour</b> : rien de ce qui existe déjà n'est effacé. Ça marche aussi pour tout recopier dans un nouveau projet Supabase.</p>
      <label class="btn ghost" style="cursor:pointer">📂 Choisir un fichier de sauvegarde<input type="file" id="bk-file" accept=".json,application/json" hidden></label>
    </div>`;
  return {
    html, mount(root) {
      $("#bk-full", root).onclick = async () => {
        await loadAll().catch(() => {});
        const data = {
          app: "NousDeux", version: "1.3", exported_at: new Date().toISOString(),
          household: { name: S.household?.name }, members: S.members.map((m) => ({ id: m.id, display_name: m.display_name, color: m.color })),
          tables: Object.fromEntries(BACKUP_TABLES.map((t) => [t, S[t] || []])),
        };
        const ok = await deliverFile(`nousdeux-sauvegarde-${today()}.json`, "application/json", JSON.stringify(data, null, 1));
        if (ok) { store.set(LAST_BACKUP, new Date().toISOString()); toast("💾 Sauvegarde prête !"); render(); }
      };
      $("#bk-ics", root).onclick = () => deliverFile(`nousdeux-agenda-${today()}.ics`, "text/calendar", icsOfAgenda());
      $$("[data-csv]", root).forEach((b) => (b.onclick = () => deliverFile(`nousdeux-${b.dataset.csv}-${today()}.csv`, "text/csv", CSV_EXPORTS[b.dataset.csv][1]())));
      $("#bk-file", root).onchange = async (e) => {
        const file = e.target.files[0]; e.target.value = "";
        if (!file) return;
        let data;
        try { data = JSON.parse(await file.text()); } catch { return toast("⚠️ Ce fichier n'est pas une sauvegarde NousDeux"); }
        if (data?.app !== "NousDeux" || !data.tables) return toast("⚠️ Ce fichier n'est pas une sauvegarde NousDeux");
        restoreSheet(data);
      };
    },
  };
}

function restoreSheet(data) {
  const labels = { shopping_lists: "Listes de courses", shopping_items: "Articles", events: "Événements", tasks: "Tâches", vault_items: "Fiches du coffre", wishes: "Envies", special_dates: "Dates importantes", love_notes: "Petits mots", checklists: "Listes modèles", checklist_items: "Éléments de listes", shopping_favorites: "Achats fréquents", children: "Enfants", child_care: "Garde des enfants", child_log: "Journal des enfants", child_contacts: "Contacts utiles", health_items: "Rappels santé", health_docs: "Documents santé", recipes: "Recettes", task_notes: "Suivi des tâches", night_duty: "Nuits" };
  openSheet(`<h3>Restaurer cette sauvegarde ?</h3>
    <p class="hint">Faite le ${esc(fmtDMY.format(new Date(data.exported_at)))} · foyer « ${esc(data.household?.name || "?")} »</p>
    <div class="card" style="box-shadow:none;background:var(--bg)">${BACKUP_TABLES.map((t) => `<div class="switch"><span>${labels[t]}</span><b>${(data.tables[t] || []).length}</b></div>`).join("")}</div>
    <p class="hint">Les personnes sont reconnues par leur prénom (${esc((data.members || []).map((m) => m.display_name).join(", "))}).</p>
    <button class="btn" id="go">Restaurer</button><button class="btn ghost" id="no">Annuler</button>`, (root) => {
    $("#no", root).onclick = closeSheet;
    $("#go", root).onclick = async (ev) => {
      ev.target.disabled = true; ev.target.textContent = "Restauration en cours…";
      const map = {};
      for (const m of data.members || []) {
        const found = S.members.find((x) => x.display_name.trim().toLowerCase() === String(m.display_name).trim().toLowerCase());
        map[m.id] = found ? found.id : null;
      }
      const P = (id, fallback = null) => (id == null ? null : id in map ? map[id] ?? fallback : S.members.some((m) => m.id === id) ? id : fallback);
      const fix = (t, r) => {
        const x = { ...r, household_id: S.household.id };
        if ("owner_id" in x) x.owner_id = P(x.owner_id);
        if ("assignee_id" in x) x.assignee_id = P(x.assignee_id);
        if ("done_by" in x) x.done_by = P(x.done_by);
        if ("created_by" in x) x.created_by = P(x.created_by, S.me.id);
        if ("from_id" in x) x.from_id = P(x.from_id, S.me.id);
        if ("private_to" in x && x.private_to) x.private_to = P(x.private_to, S.me.id);
        if (t === "events") x.reminded = true;
        if (t === "tasks") x.remind_sent = true;
        return x;
      };
      let n = 0;
      try {
        for (const t of BACKUP_TABLES) {
          const rows = (data.tables[t] || []).map((r) => fix(t, r));
          for (let i = 0; i < rows.length; i += 200) { await api.rpc("nd_restore", { p_table: t, p_rows: rows.slice(i, i + 200) }); n += Math.min(200, rows.length - i); }
        }
        closeSheet(); toast(`✅ ${n} élément(s) restauré(s)`); scheduleReload("all");
      } catch (e) {
        ev.target.disabled = false; ev.target.textContent = "Réessayer";
        toast("⚠️ Restauration interrompue : " + (isNetErr(e) ? "pas de réseau" : e.message), "", 5000);
      }
    };
  });
}

/* ------------------------------------------------------------------ */
/* Version 1.9 : ajout en langage courant                              */
/* ------------------------------------------------------------------ */
// « dentiste mardi 14h pour elle » → 📅 Dentiste · mardi à 14:00 · Elle
const normTxt = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const EVENT_WORDS = /\b(rdv|rendez-vous|rendez vous|dentiste|medecin|docteur|kine|osteo|ophtalmo|gyneco|pediatre|veterinaire|reunion|anniversaire|repas|diner|dejeuner|apero|soiree|cinema|cine|resto|restaurant|entretien|vaccin|coiffeur|match|concert|spectacle|vacances|week-end|weekend|mariage|bapteme|conseil de classe|visite|cours|seance|notaire|banque|garage|controle technique)\b/;

// Une phrase qui commence par un verbe d'action est une tâche (« appeler le notaire demain »)
const TASK_VERBS = /^(appeler|rappeler|telephoner|faire|payer|envoyer|prendre rdv|prendre rendez-vous|reserver|nettoyer|ranger|changer|verifier|remplir|deposer|recuperer|aller chercher|commander|reparer|laver|sortir|ramener|rendre|ecrire|imprimer|signer|trier|vider|passer|preparer|planifier|organiser|inscrire|renouveler|resilier|declarer|contacter|demander|chercher|arroser|tondre|tailler|poster|scanner|trouver|acheter|offrir|emmener|amener|repasser|plier|monter|demonter|installer|brancher|degivrer|detartrer)\b/;
function parseQuick(raw) {
  let t = " " + raw.replace(/\s+/g, " ").trim() + " ";
  let n = normTxt(t);
  const R = { type: null, title: "", date: null, time: null, who: null, rec: "none", prio: 1, items: [] };
  const cut = (re) => {
    const m = n.match(re); if (!m) return null;
    t = t.slice(0, m.index) + " " + t.slice(m.index + m[0].length);
    n = n.slice(0, m.index) + " " + n.slice(m.index + m[0].length);
    return m;
  };
  const today = startOfDay(new Date());
  // Type explicite
  if (cut(/^\s*(acheter|achete|courses?|il faut acheter|il manque|prendre|ajoute aux courses)\s*:?\s/)) R.type = "course";
  else if (cut(/^\s*(rdv|rendez-vous)\s*:?\s/)) { R.type = "event"; t = " Rendez-vous " + t; n = " rendez-vous " + n; }
  else if (cut(/^\s*(tache|a faire|todo|penser a)\s*:?\s/)) R.type = "task";
  // Pour qui ?
  const pn = S.partner ? normTxt(S.partner.display_name) : "§";
  const mn = normTxt(S.me.display_name);
  if (cut(/\s(pour |avec )?(nous deux|nous 2|nous)\s/)) R.who = "both";
  else if (cut(new RegExp(`\\s(pour |@)(elle|lui|toi|${pn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})\\s`))) R.who = "partner";
  else if (cut(new RegExp(`\\s(pour |@)(moi|${mn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})\\s`))) R.who = "me";
  // Répétition
  let m;
  if ((m = cut(/\s(chaque|tous les|toutes les)\s(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?\s/))) {
    R.rec = "weekly"; const wd = JOURS.indexOf(m[2]); let d = new Date(today); while (d.getDay() !== wd) d = addDays(d, 1); R.date = d;
  } else if (cut(/\s(chaque|tous les)\s(jours?)\s/)) R.rec = "daily";
  else if (cut(/\s(chaque|toutes les)\s(semaines?)\s/)) R.rec = "weekly";
  else if (cut(/\s(chaque|tous les)\s(mois)\s/)) R.rec = "monthly";
  else if (cut(/\s(chaque|tous les)\s(ans?|annees?)\s/)) R.rec = "yearly";
  // Priorité
  if (cut(/\s(urgent|important|tres important|!+)\s/)) R.prio = 2;
  // Heure
  let partOfDay = null;
  if ((m = cut(/\s(a |vers |des |pour )?(\d{1,2})\s?(?:h|:)\s?(\d{2})?\s/))) R.time = [Math.min(23, +m[2]), +(m[3] || 0)];
  else if (cut(/\s(a |vers )?midi\s/)) R.time = [12, 0];
  else if (cut(/\s(a |vers )?minuit\s/)) R.time = [0, 0];
  // Date
  if (!R.date) {
    if ((m = cut(/\s(aujourd'?hui|ce matin|cet apres-midi|cet aprem|ce soir)\s/))) { R.date = today; partOfDay = m[1]; }
    else if ((m = cut(/\sapres-?demain( matin| soir| apres-midi)?\s/))) { R.date = addDays(today, 2); partOfDay = m[1]; }
    else if ((m = cut(/\sdemain( matin| soir| apres-midi| midi)?\s/))) { R.date = addDays(today, 1); partOfDay = m[1]; }
    else if ((m = cut(/\sdans (\d+|un|une|deux|trois) (jours?|semaines?|mois)\s/))) {
      const k = { un: 1, une: 1, deux: 2, trois: 3 }[m[1]] || +m[1];
      R.date = m[2].startsWith("jour") ? addDays(today, k) : m[2].startsWith("sem") ? addDays(today, 7 * k) : new Date(today.getFullYear(), today.getMonth() + k, today.getDate());
    }
    else if (cut(/\s(la )?semaine prochaine\s/)) R.date = addDays(today, 7);
    else if ((m = cut(/\s(ce |le )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)( prochain)?( matin| soir| apres-midi)?\s/))) {
      const wd = JOURS.indexOf(m[2]); let d = new Date(today);
      if (m[3]) d = addDays(d, 1);
      while (d.getDay() !== wd) d = addDays(d, 1);
      R.date = d; partOfDay = m[4];
    }
    else if ((m = cut(/\s(le )?(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?\s/))) {
      let y = m[4] ? +m[4] : today.getFullYear(); if (y < 100) y += 2000;
      R.date = new Date(y, +m[3] - 1, +m[2]); if (!m[4] && R.date < today) R.date.setFullYear(y + 1);
    }
    else if ((m = cut(new RegExp(`\\s(le )?(1er|\\d{1,2}) (${MOIS.join("|")})( \\d{4})?\\s`)))) {
      let y = m[4] ? +m[4] : today.getFullYear();
      R.date = new Date(y, MOIS.indexOf(m[3]), parseInt(m[2])); if (!m[4] && R.date < today) R.date.setFullYear(y + 1);
    }
    else if ((m = cut(/\sle (\d{1,2}|1er)\s/))) {
      const dd = parseInt(m[1]); let d = new Date(today.getFullYear(), today.getMonth(), dd); if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, dd); R.date = d;
    }
  }
  if (!R.time && partOfDay) { const p = partOfDay.trim(); R.time = p === "ce matin" || p === "matin" ? [9, 0] : p.includes("apres") || p.includes("aprem") ? [14, 0] : p === "midi" ? [12, 0] : p.includes("soir") ? [20, 0] : null; }
  if (R.time && !R.date) { R.date = new Date(today); const x = new Date(); if (R.time[0] * 60 + R.time[1] < x.getHours() * 60 + x.getMinutes()) R.date = addDays(R.date, 1); }
  // Titre nettoyé
  let title = t.replace(/\s+/g, " ").replace(/\s([,.;:!?])/g, "$1").trim().replace(/^(de |d'|le |la |les |un |une |a |à )/i, "").replace(/[\s,;:.-]+$/, "").trim();
  title = title.charAt(0).toUpperCase() + title.slice(1);
  R.title = title;
  // Type deviné
  if (!R.type) {
    if (TASK_VERBS.test(normTxt(title))) R.type = "task";
    else if (R.time || EVENT_WORDS.test(normTxt(title))) R.type = "event";
    else if (!R.date && !R.who && R.rec === "none" && title.split(/\s+/).length <= 4 && (guessRayon(title) !== "📦 Autre" || /,/.test(title))) R.type = "course";
    else R.type = "task";
  }
  if (R.type === "course") R.items = title.split(/\s*(?:,|;| et )\s*/i).filter(Boolean).map(parseItem);
  return R;
}
function quickWhoId(who) { return who === "both" ? null : who === "partner" ? S.partner?.id ?? null : who === "me" ? S.me.id : undefined; }
function describeQuick(R) {
  const chips = [];
  const typeL = { event: "📅 Événement", task: "📝 Tâche", course: "🛒 Course" }[R.type];
  if (R.type === "course") chips.push(...R.items.map((i) => `${esc(i.name)}${i.qty ? ` · ${esc(i.qty)}` : ""}`));
  else {
    chips.push(`<b>${esc(R.title || "(sans titre)")}</b>`);
    if (R.date) chips.push("🗓 " + esc(relDay(R.date)) + (R.time ? ` à ${pad(R.time[0])}:${pad(R.time[1])}` : ""));
    const w = quickWhoId(R.who);
    chips.push(w === undefined ? (R.type === "event" ? "💞 Nous deux" : `👤 ${esc(S.me.display_name)}`) : `👤 ${esc(personName(w))}`);
    if (R.rec !== "none") chips.push("🔁 " + esc(REC_LABEL[R.rec]));
    if (R.prio === 2) chips.push("🔴 Urgent");
  }
  return { typeL, chips };
}
async function commitQuick(R) {
  const hid = S.household.id;
  if (R.type === "course") {
    const list = S.listId || [...S.shopping_lists].sort((a, b) => a.position - b.position)[0]?.id;
    if (!list) return toast("Crée d'abord une liste de courses");
    for (const it of R.items) { bumpFrequent(it.name); await api.insert("shopping_items", { household_id: hid, list_id: list, name: it.name, qty: it.qty, category: guessRayon(it.name), checked: false }); }
    toast(`🛒 ${R.items.length} article${R.items.length > 1 ? "s" : ""} ajouté${R.items.length > 1 ? "s" : ""}`);
  } else if (R.type === "event") {
    const d = R.date || startOfDay(new Date());
    const w = quickWhoId(R.who);
    const start = R.time ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), R.time[0], R.time[1]) : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 0);
    await safe(() => api.insert("events", { household_id: hid, title: R.title, start_at: start.toISOString(), end_at: null, all_day: !R.time, owner_id: w === undefined ? null : w, location: null, notes: null, remind_minutes: R.time ? (S.me.remind_default === undefined ? 30 : S.me.remind_default) : null, reminded: false, countdown: false }), "📅 Événement ajouté");
  } else {
    const w = quickWhoId(R.who);
    const due = R.date ? fromInputs(ymd(R.date), R.time ? `${pad(R.time[0])}:${pad(R.time[1])}` : null) : R.rec !== "none" ? fromInputs(ymd(new Date()), null) : null;
    await safe(() => api.insert("tasks", { household_id: hid, title: R.title, assignee_id: w === undefined ? S.me.id : w, due_at: due, priority: R.prio, recurrence: R.rec, rec_interval: 1, notes: null, done: false, remind_sent: false, category: null }), "📝 Tâche ajoutée");
  }
}
function openQuickDetails(R) {
  const w = quickWhoId(R.who);
  if (R.type === "event") {
    const d = R.date || startOfDay(new Date());
    const start = R.time ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), R.time[0], R.time[1]) : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 0);
    eventSheet(null, null, { title: R.title, start, all_day: !R.time, who: w === undefined ? "both" : w ?? "both" });
  } else if (R.type === "task") {
    taskSheet(null, { title: R.title, assignee_id: w === undefined ? S.me.id : w, due_at: R.date ? fromInputs(ymd(R.date), R.time ? `${pad(R.time[0])}:${pad(R.time[1])}` : null) : null, recurrence: R.rec, rec_interval: 1, priority: R.prio });
  } else { location.hash = "courses"; }
}
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
function quickAddHTML() {
  return `<div class="card quickadd">
    <form id="qa-form" class="qa-bar"><input id="qa" autocomplete="off" enterkeyhint="go" placeholder="Ex : dentiste mardi 14h pour elle">${SpeechRec ? `<button type="button" id="qa-mic" class="mini-btn" aria-label="Dicter">🎤</button>` : ""}</form>
    <div id="qa-preview"></div></div>`;
}
function bindQuickAdd(root) {
  const input = $("#qa", root); if (!input) return;
  const prev = $("#qa-preview", root);
  let R = null, forced = null;
  const paint = () => {
    const v = input.value.trim();
    if (!v) { prev.innerHTML = `<div class="hint qa-help">Écris comme tu parles : « acheter lait, pain », « appeler le notaire demain », « resto samedi 20h pour nous deux », « sortir les poubelles chaque mardi »…</div>`; R = null; return; }
    R = parseQuick(v); if (forced) { R.type = forced; if (forced === "course") R.items = R.title.split(/\s*(?:,|;| et )\s*/i).filter(Boolean).map(parseItem); }
    const { chips } = describeQuick(R);
    prev.innerHTML = `<div class="qa-types">${[["event", "📅 Événement"], ["task", "📝 Tâche"], ["course", "🛒 Course"]].map(([k, l]) => `<button type="button" data-qt="${k}" class="${R.type === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="qa-chips">${chips.map((c) => `<span class="chip">${c}</span>`).join("")}</div>
      <div class="two"><button type="button" class="btn ghost small" id="qa-more">Plus de détails…</button><button type="button" class="btn small" id="qa-go">Ajouter</button></div>`;
    $$("[data-qt]", prev).forEach((b) => (b.onclick = () => { forced = b.dataset.qt; paint(); }));
    $("#qa-go", prev).onclick = go;
    $("#qa-more", prev).onclick = () => { const r = R; input.value = ""; forced = null; paint(); openQuickDetails(r); };
  };
  const go = async () => { if (!R || !R.title) return; const r = R; input.value = ""; forced = null; paint(); await commitQuick(r); };
  input.oninput = () => { if (!input.value.trim()) forced = null; paint(); };
  $("#qa-form", root).onsubmit = (e) => { e.preventDefault(); go(); };
  $("#qa-mic", root)?.addEventListener("click", () => {
    try {
      const rec = new SpeechRec(); rec.lang = "fr-FR"; rec.interimResults = false; rec.maxAlternatives = 1;
      toast("🎤 Je t'écoute…", "", 2500);
      rec.onresult = (e) => { input.value = e.results[0][0].transcript; paint(); };
      rec.onerror = (e) => toast(e.error === "not-allowed" ? "🎤 Micro refusé : autorise-le dans les réglages du téléphone" : "🎤 Je n'ai pas compris, réessaie");
      rec.start();
    } catch { toast("🎤 Dictée indisponible : utilise le micro du clavier"); }
  });
  paint();
}

/* ------------------------------------------------------------------ */
/* Version 1.9 : messages rapides (« Je rentre »)                     */
/* ------------------------------------------------------------------ */
const QUICK_KEY = "nousdeux-messages-rapides";
const QUICK_DEFAULT = ["🛒 Je suis au supermarché, il te faut quelque chose ?", "⏰ J'ai du retard, je te tiens au courant", "📞 Tu peux m'appeler quand tu peux ?", "🍽️ Le repas est prêt !", "❤️ Je pense à toi"];
const quickMsgs = () => store.get(QUICK_KEY, QUICK_DEFAULT);
async function sendQuick(text, icon) {
  if (!S.partner) return toast("Ton/ta partenaire n'a pas encore rejoint le foyer");
  const m = text.match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
  const ic = icon || (m ? m[1] : "⚡"), body = m && !icon ? m[2] : text;
  await safe(() => api.rpc("send_quick", { p_text: body, p_icon: ic }), `Envoyé à ${S.partner.display_name} ✅`);
}
function blockQuickMsgs() {
  return `<div class="card"><h2>🚗 Messages rapides <button class="link" id="qm-edit">Modifier</button></h2>
    <button class="btn big" id="qm-home" style="margin-top:0">🚗 Je rentre</button>
    <div class="suggest qm">${quickMsgs().map((t, i) => `<button data-qm="${i}">${esc(t)}</button>`).join("")}</div></div>`;
}
function bindQuickMsgs(root) {
  $("#qm-home", root)?.addEventListener("click", homeSheetEta);
  $$("[data-qm]", root).forEach((b) => (b.onclick = () => sendQuick(quickMsgs()[b.dataset.qm])));
  $("#qm-edit", root)?.addEventListener("click", () => openSheet(`<h3>Mes messages rapides</h3>
    <p class="hint">Un message par ligne. Commence par un emoji si tu veux (🛒, ⏰, ❤️…).</p>
    <textarea id="qm-text" rows="8">${esc(quickMsgs().join("\n"))}</textarea>
    <button class="btn" id="qm-save">Enregistrer</button><button class="btn ghost" id="qm-reset">Messages d'origine</button>`, (r) => {
    $("#qm-save", r).onclick = () => { store.set(QUICK_KEY, $("#qm-text", r).value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 12)); closeSheet(); render(); };
    $("#qm-reset", r).onclick = () => { store.del(QUICK_KEY); closeSheet(); render(); };
  }));
}
function homeSheetEta() {
  const at = (min) => { const d = new Date(Date.now() + min * 60000); return `${d.getHours()}h${pad(d.getMinutes())}`; };
  const opts = [0, 5, 10, 15, 20, 25, 30];
  openSheet(`<h3>Je rentre</h3><p class="hint" style="margin-top:0">${esc(S.partner?.display_name || "L'autre")} reçoit tout de suite une notification.</p>
    <div class="eta">${opts.map((m) => `<button data-eta="${m}" class="${m ? "" : "now"}"><b>${m ? "Dans " + m + " min" : "Maintenant"}</b><small>${m ? "vers " + at(m) : "je pars"}</small></button>`).join("")}</div>`, (r) => {
    $$("[data-eta]", r).forEach((b) => (b.onclick = () => {
      const m = +b.dataset.eta; closeSheet();
      sendQuick(m ? `Je rentre dans ${m} min, vers ${at(m)}` : "Je rentre maintenant", "🚗");
    }));
  });
}

/* ------------------------------------------------------------------ */
/* Version 1.9 : comptes à rebours                                     */
/* ------------------------------------------------------------------ */
function blockCountdowns() {
  const today = startOfDay(new Date());
  const list = S.events.filter((e) => e.countdown && startOfDay(new Date(e.start_at)) >= today).sort((a, b) => a.start_at.localeCompare(b.start_at));
  if (!list.length) return "";
  return `<div class="countdowns">${list.map((e) => {
    const n = daysUntil(new Date(e.start_at));
    const m = e.title.match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
    const ic = m ? m[1] : "⏳", title = m ? m[2] : e.title;
    return `<button class="cd" data-cd="${e.id}"><span class="ic">${ic}</span><b>${n === 0 ? "Aujourd'hui !" : n === 1 ? "Demain !" : `J-${n}`}</b><span class="t">${esc(title)}</span><small>${esc(fmtShort.format(new Date(e.start_at)))}</small></button>`;
  }).join("")}</div>`;
}

/* ------------------------------------------------------------------ */
/* Version 1.9 : fil d'activité                                        */
/* ------------------------------------------------------------------ */
S.actFilter = "all";
function actRow(a) {
  const d = new Date(a.created_at);
  return `<div class="row act"><span class="dot" style="background:${esc(personColor(a.actor_id))}"></span><div class="time" style="width:auto;font-size:20px">${esc(a.icon)}</div>
    <div class="main"><div class="title"><b>${esc(a.actor_id === S.me.id ? "Tu" : personName(a.actor_id))}</b> ${esc(a.actor_id === S.me.id ? a.text.replace(/^a /, "as ") : a.text)}</div><div class="meta">${hm(d)}</div></div></div>`;
}
function blockActivity() {
  if (!S.partner) return "";
  const since = Date.now() - 48 * 3600e3;
  const list = (S.activity || []).filter((a) => a.actor_id === S.partner.id && new Date(a.created_at) > since).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4);
  return `<div class="card"><h2>📰 Ce qu'a fait ${esc(S.partner.display_name)} <a href="#activite">Tout voir ›</a></h2>${list.length ? list.map(actRow).join("") : `<div class="empty">Rien de nouveau depuis hier.</div>`}</div>`;
}
function viewActivity() {
  const f = S.actFilter;
  const list = (S.activity || []).filter((a) => f === "all" || a.actor_id === f).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 200);
  const groups = [];
  for (const a of list) { const k = ymd(new Date(a.created_at)); const g = groups.find((x) => x.k === k); g ? g.items.push(a) : groups.push({ k, d: new Date(a.created_at), items: [a] }); }
  const chips = [["all", "Tout"], ...S.members.map((m) => [m.id, `<span class="dot" style="background:${esc(m.color)}"></span>${esc(m.id === S.me.id ? "Moi" : m.display_name)}`])];
  return {
    html: `${back("Fil d'activité", "Qui a fait quoi, ces 60 derniers jours")}
      <div class="chips">${chips.map(([v, l]) => `<button data-af="${v}" class="${f === v ? "on" : ""}">${l}</button>`).join("")}</div>
      ${groups.length ? groups.map((g) => `<div class="group-title">${esc(relDay(g.d) === "Aujourd'hui" || relDay(g.d) === "Hier" ? relDay(g.d) : fmtDay.format(g.d))}</div><div class="card">${g.items.map(actRow).join("")}</div>`).join("") : `<div class="card"><div class="empty">Rien pour l'instant : le fil se remplit au fur et à mesure.</div></div>`}`,
    mount(root) { $$("[data-af]", root).forEach((b) => (b.onclick = () => { S.actFilter = b.dataset.af; render(); })); },
  };
}

/* ------------------------------------------------------------------ */
/* Version 1.9 : recherche globale                                     */
/* ------------------------------------------------------------------ */
S.searchQ = "";
function searchAll(q) {
  const nq = normTxt(q.trim()); if (nq.length < 2) return [];
  const hit = (...f) => f.some((x) => x && normTxt(String(x)).includes(nq));
  const out = [];
  const add = (type, icon, label, items, sub, open) => { const r = items.slice(0, 8); if (r.length) out.push({ type, icon, label, rows: r.map((x) => ({ x, sub: sub(x), open })) }); };
  add("ev", "📅", "Agenda", S.events.filter((e) => hit(e.title, e.location, e.notes)).sort((a, b) => b.start_at.localeCompare(a.start_at)), (e) => fmtShort.format(new Date(e.start_at)) + (e.all_day ? "" : " · " + hm(new Date(e.start_at))), (e) => eventSheet(e));
  add("t", "✅", "Tâches", S.tasks.filter((t) => hit(t.title, t.notes)), (t) => (t.done ? "Terminée" : personName(t.assignee_id)) + (t.due_at ? " · " + dueLabel(t.due_at) : ""), (t) => taskSheet(t));
  add("c", "🛒", "Courses", S.shopping_items.filter((i) => hit(i.name)), (i) => (S.shopping_lists.find((l) => l.id === i.list_id)?.name || "") + (i.checked ? " · dans le caddie" : ""), (i) => { S.listId = i.list_id; location.hash = "courses"; });
  add("v", "🗂️", "Coffre", (S.vault_items || []).filter((v) => hit(v.title, v.content)), (v) => VAULT_CAT[v.category]?.[1] || "", (v) => vaultSheet(v));
  add("w", "💡", "Envies", (S.wishes || []).filter((w) => hit(w.title, w.notes)), (w) => WISH_KIND[w.kind]?.[1] || "", (w) => wishSheet(w));
  add("d", "🎂", "Dates importantes", visibleDates().filter((d) => hit(d.title)), (d) => fmtDM.format(nextOcc(d)), (d) => dateSheet(d));
  add("l", "📋", "Listes", (S.checklist_items || []).filter((i) => hit(i.text)).concat((S.checklists || []).filter((l) => hit(l.name))), (i) => i.checklist_id ? (S.checklists.find((l) => l.id === i.checklist_id)?.name || "") : "Liste", (i) => { S.checklistId = i.checklist_id || i.id; location.hash = "listes"; });
  add("s", "🩺", "Santé", (S.health_items || []).filter((x) => hit(x.title, x.notes)).concat((S.health_docs || []).filter((d) => hit(d.title, d.notes))), (x) => (x.path ? "Document" : x.done_date ? "Fait" : x.due_date ? whenTxt(x.due_date) : "") + " · " + (x.child_id ? kids().find((k) => k.id === x.child_id)?.name || "" : personName(x.profile_id)), (x) => { S.healthWho = x.child_id ? "c:" + x.child_id : "p:" + x.profile_id; location.hash = "sante"; });
  add("r", "📖", "Recettes", (S.recipes || []).filter((r) => hit(r.title, r.ingredients, r.notes)), (r) => (REC_CAT[r.category] || REC_CAT.plat)[1], (r) => { S.recipeOpen = r.id; location.hash = "recettes"; render(); });
  add("m", "💌", "Petits mots", (S.love_notes || []).filter((n) => !(n.hidden && n.from_id !== S.me.id) && hit(n.body)), (n) => "De " + personName(n.from_id), () => { location.hash = "mots"; });
  return out;
}
function viewSearch() {
  const draw = (root) => {
    const q = S.searchQ, res = searchAll(q), box = $("#s-res", root);
    const mark = (txt) => { const s0 = String(txt || ""); const i = normTxt(s0).indexOf(normTxt(q.trim())); return i < 0 ? esc(s0) : esc(s0.slice(0, i)) + "<mark>" + esc(s0.slice(i, i + q.trim().length)) + "</mark>" + esc(s0.slice(i + q.trim().length)); };
    const label = (x) => x.title || x.name || x.body || x.text || "";
    box.innerHTML = q.trim().length < 2 ? `<p class="hint" style="text-align:center;margin-top:30px">Cherche dans l'agenda, les tâches, les courses, le coffre, les envies, les dates, les listes et les petits mots.</p>`
      : res.length ? res.map((g, gi) => `<div class="group-title">${g.icon} ${g.label} · ${g.rows.length}</div><div class="card">${g.rows.map((r, ri) => `<div class="row" data-res="${gi}-${ri}" style="cursor:pointer"><div class="main"><div class="title">${mark(label(r.x))}</div><div class="meta">${esc(r.sub)}</div></div><span style="color:var(--muted)">›</span></div>`).join("")}</div>`).join("")
      : `<p class="hint" style="text-align:center;margin-top:30px">Aucun résultat pour « ${esc(q)} ».</p>`;
    $$("[data-res]", box).forEach((el) => (el.onclick = () => { const [gi, ri] = el.dataset.res.split("-").map(Number); const r = res[gi].rows[ri]; r.open(r.x); }));
  };
  return {
    html: `<div class="top"><div class="back-title" style="flex:1"><a class="icon-btn" href="#accueil" aria-label="Retour">‹</a><input id="s-q" type="search" placeholder="Rechercher partout…" value="${esc(S.searchQ)}" style="flex:1"></div></div><div id="s-res"></div>`,
    mount(root) { const i = $("#s-q", root); i.oninput = () => { S.searchQ = i.value; draw(root); }; draw(root); setTimeout(() => i.focus(), 80); },
  };
}

/* ------------------------------------------------------------------ */
/* Version 2.0 : planning de la semaine (créneaux de 15 minutes)       */
/* ------------------------------------------------------------------ */
// [icône, nom, absent de la maison par défaut, couleur]
const PLAN_KINDS = {
  travail: ["💼", "Travail", true, "#4f7cff"], teletravail: ["💻", "Télétravail", false, "#00a3c4"],
  trajet: ["🚗", "Trajet", true, "#f08c00"], sport: ["🏃", "Sport", true, "#2fb67c"],
  activite: ["🎨", "Activité", true, "#9b6bff"], sortie: ["🥂", "Sortie", true, "#e64980"],
  rdv: ["🩺", "Rendez-vous", true, "#e5484d"], courses: ["🛒", "Courses", true, "#a77d00"],
  maison: ["🏠", "À la maison (occupé)", false, "#6c7a96"], autre: ["⭐", "Autre", true, "#6b7086"],
};
const JOURS_COURTS = ["D", "L", "M", "M", "J", "V", "S"];
const JOURS_ORDRE = [1, 2, 3, 4, 5, 6, 0];
let PX = 1.2; // pixels par minute : calculé pour que la journée tienne dans l'écran (zoom : 1,2)
S.planZoom = false;
// Échelle « toute la journée d'un coup d'œil » : la grille remplit la place libre sous l'en-tête
function fitPX(h0, h1) {
  if (S.planZoom) return 1.2;
  const desk = window.innerWidth >= 900;
  const free = window.innerHeight - (desk ? 350 : 330) - (desk ? 0 : 84);
  return Math.max(0.4, Math.min(1.2, free / ((h1 - h0) * 60)));
}
S.planDay = startOfDay(new Date()); S.planMode = "jour";
const planRange = () => store.get("nousdeux-plan-plage", "jour") === "tout" ? [0, 24] : [6, 24];
const minLabel = (m) => (m >= 1440 ? "minuit" : `${Math.floor(m / 60)}h${pad(m % 60)}`);
const minTime = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const mondayOf = (d) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));

// v4.4 : « une semaine sur deux » — compte les semaines depuis la semaine de départ
function weekOk(every, anchor, date) {
  const e = Number(every) || 1; if (e <= 1 || !anchor) return true;
  const w = Math.round((mondayOf(date) - mondayOf(dateFromYMD(anchor))) / 604800000);
  return ((w % e) + e) % e === 0;
}
const rythme = (e) => (!e || e <= 1 ? "chaque semaine" : e === 2 ? "1 sem. sur 2" : `toutes les ${e} sem.`);
function occurs(b, date) {
  const k = ymd(date);
  if (b.on_date) return b.on_date === k;
  return (b.weekdays || []).map(Number).includes(date.getDay()) && weekOk(b.every_weeks, b.anchor_date, date) && !(b.skip_dates || []).includes(k);
}
/* v4.13 : les activités de l'agenda (Orchestre le mercredi…) vont dans le Planning, pas dans les rendez-vous */
let ACT = null; // calculé une fois par affichage
function actIndex() {
  if (ACT) return ACT;
  const byKey = new Map();
  for (const e of allEvents()) { if (e.all_day || e.sd) continue; const k = evKey(e.title); if (!k) continue; (byKey.get(k) || byKey.set(k, []).get(k)).push(e); }
  ACT = { byKey, cache: new Map() };
  return ACT;
}
function isActivity(e) {
  if (!e || e.all_day || e.sd) return false;
  const rule = colorRule(e.title);
  if (rule?.kind === "activite") return true;
  if (rule?.kind === "rdv") return false;
  const k = evKey(e.title), d = new Date(e.start_at), A = actIndex(), ck = k + "|" + d.getDay() + "|" + ymd(d);
  if (A.cache.has(ck)) return A.cache.get(ck);
  // même titre, même jour de la semaine, au moins 3 fois sur ± 9 semaines → c'est une activité régulière
  const n = (A.byKey.get(k) || []).filter((x) => { const xd = new Date(x.start_at); return xd.getDay() === d.getDay() && Math.abs(xd - d) <= 63 * 864e5; }).length;
  A.cache.set(ck, n >= 3); return n >= 3;
}
function actWho(e) {
  const w = colorRule(e.title)?.who;
  if (w === "both") return null; if (w) return w;
  return e.owner_id ?? null; // agenda commun : pour les deux
}
function agendaBlocks(pid, date) {
  return allEvents().filter((e) => sameDay(e.start_at, date) && isActivity(e) && (actWho(e) === null || actWho(e) === pid)).map((e) => {
    const d0 = new Date(e.start_at), st = d0.getHours() * 60 + d0.getMinutes();
    const en = e.end_at ? Math.max(st + 15, new Date(e.end_at).getHours() * 60 + new Date(e.end_at).getMinutes() || 1440) : st + 60;
    return { id: "ev:" + (e.ext ? "x" : "") + e.id, profile_id: pid, kind: "activite", label: e.title, start_min: st, end_min: Math.min(1440, en), away: true,
      weekdays: [d0.getDay()], every_weeks: 1, on_date: null, exception_of: null, cancelled: false, fromAgenda: true, ev: e };
  });
}
function dayBlocks(pid, date) {
  return [...(S.schedule_blocks || []).filter((b) => b.profile_id === pid && occurs(b, date)), ...agendaBlocks(pid, date)].sort((a, b) => a.start_min - b.start_min || b.end_min - a.end_min);
}
function mergeIntervals(list) {
  const out = [];
  for (const [s0, e0] of list.sort((a, b) => a[0] - b[0])) { const l = out[out.length - 1]; if (l && s0 <= l[1]) l[1] = Math.max(l[1], e0); else out.push([s0, e0]); }
  return out;
}
const awayIntervals = (pid, date) => mergeIntervals(dayBlocks(pid, date).filter((b) => b.away && !b.cancelled).map((b) => [b.start_min, b.end_min]));
function daySummary(pid, date) {
  const aw = awayIntervals(pid, date);
  if (!aw.length) return { home: true, text: dayBlocks(pid, date).length ? "🏠 À la maison toute la journée" : "🏠 Rien de prévu : à la maison" };
  const part = aw[0][0], rentre = aw[aw.length - 1][1];
  const pauses = aw.slice(0, -1).map((x, i) => [x[1], aw[i + 1][0]]).filter(([a, b]) => b - a >= 30); // pauses d'au moins 30 min
  const gaps = pauses.length ? ` (repasse à la maison ${pauses.map(([a, b]) => `${minLabel(a)}–${minLabel(b)}`).join(", ")})` : "";
  return { home: false, part, rentre, text: `🚪 Part à <b>${minLabel(part)}</b> · 🏠 rentre à <b>${minLabel(rentre)}</b>${gaps}` };
}
function togetherIntervals(date) {
  if (!S.partner) return [];
  const busy = mergeIntervals([...awayIntervals(S.me.id, date), ...awayIntervals(S.partner.id, date)]);
  const out = []; let cur = 7 * 60;
  for (const [a, b] of busy) { if (a > cur) out.push([cur, a]); cur = Math.max(cur, b); }
  if (cur < 1440) out.push([cur, 1440]);
  return out.filter(([a, b]) => b - a >= 30);
}
function statusParts(pid) {
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  const bl = dayBlocks(pid, now);
  const cur = bl.filter((b) => b.start_min <= m && m < b.end_min).sort((a, b) => Number(b.away) - Number(a.away))[0];
  const aw = awayIntervals(pid, now);
  const inAway = aw.find(([a, b]) => a <= m && m < b);
  if (cur) {
    const [ic] = PLAN_KINDS[cur.kind] || PLAN_KINDS.autre;
    return { main: `${ic} ${esc(cur.label)}`, sub: [`jusqu'à ${minLabel(cur.end_min)}`, ...(inAway ? [`rentre à ${minLabel(inAway[1])}`] : [])] };
  }
  if (inAway) return { main: "🚪 Absent·e", sub: [`rentre à ${minLabel(inAway[1])}`] };
  const next = aw.find(([a]) => a > m);
  const nb = next && bl.find((b) => b.away && b.start_min === next[0]);
  return { main: "🏠 À la maison", sub: next ? [`repart à ${minLabel(next[0])}${nb ? ` · ${esc(nb.label)}` : ""}`] : [] };
}
const statusHTML = (p) => `<b>${p.main}</b>${p.sub.map((x) => `<small>${x}</small>`).join("")}`;
const nowStatus = (pid) => { const p = statusParts(pid); return [p.main, ...p.sub].join(" · "); };
function blockWhereIs() {
  if (!S.partner && !(S.schedule_blocks || []).length) return "";
  const t = (S.schedule_blocks || []).length ? togetherIntervals(new Date()).filter(([, b]) => b > new Date().getHours() * 60 + new Date().getMinutes()) : [];
  const status = (m) => (S.schedule_blocks || []).length ? statusHTML(statusParts(m.id)) : "<b>Pas de planning</b>";
  return `<a class="card status2" href="#planning">${S.members.map((m) => `<div><div class="who">${avatar(m, 22)}<span>${esc(m.id === S.me.id ? "Toi" : m.display_name)}</span></div><div class="st">${status(m)}</div></div>`).join("")}</a>
    ${t.length ? `<div class="hint" style="margin:-6px 4px 14px">Ensemble à la maison : ${t.map(([a, b]) => `${minLabel(a)} → ${minLabel(b)}`).join(", ")}</div>` : ""}`;
}

/* ------------------------------------------------------------------ */
/* v4.16 : les nuits — qui se lève pour les enfants                    */
/* ------------------------------------------------------------------ */
// La nuit du jeudi = du jeudi soir au vendredi matin
const otherOf = (id) => (id === S.me.id ? S.partner?.id : S.me.id) || id;
function nightRule(date) {
  const nd = S.night_duty || [], d = ymd(date), latest = (a, b) => String(b.created_at).localeCompare(String(a.created_at));
  const j = nd.filter((r) => r.mode === "jour" && r.on_date === d).sort(latest)[0];
  if (j) return { r: j, who: j.who };
  const w = nd.filter((r) => r.mode === "semaine" && (r.weekdays || []).map(Number).includes(date.getDay()) && weekOk(r.every_weeks || 1, r.anchor_date, date))
    .sort((a, b) => ((b.every_weeks || 1) > 1) - ((a.every_weeks || 1) > 1) || latest(a, b))[0];
  if (w) return { r: w, who: w.who };
  const a = nd.filter((r) => r.mode === "alterne" && r.anchor_date && dateFromYMD(r.anchor_date) <= startOfDay(date)).sort(latest)[0];
  if (!a) return null;
  const k = Math.round((startOfDay(date) - dateFromYMD(a.anchor_date)) / 864e5);
  return { r: a, who: k % 2 === 0 ? a.who : otherOf(a.who) };
}
const nightWho = (date) => nightRule(date)?.who || null;
const whoName = (id) => (id === S.me.id ? "Moi" : personName(id));
const fmtNight = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "short" });
function nightBar(day) {
  if (!S.partner && !(S.night_duty || []).length) return "";
  const w = nightWho(day), p = S.members.find((m) => m.id === w);
  return `<button class="night-bar ${w ? "" : "empty"}" data-night="${ymd(day)}" style="--c:${esc(p?.color || "#8E8E93")}">
    <span class="nb-moon">🌙</span><span class="nb-t">${w ? `<b>${w === S.me.id ? "C'est moi" : esc(p?.display_name || "?")}</b> qui me lève cette nuit` : "Qui se lève cette nuit ?"}</span><small>${w ? esc(nightRuleLabel(nightRule(day).r)) : "Toucher pour choisir"}</small></button>`.replace("qui me lève", w === S.me.id ? "qui me lève" : "se lève");
}
function nightRuleLabel(r) {
  if (!r) return "";
  if (r.mode === "jour") return "seulement cette nuit";
  if (r.mode === "alterne") return "une nuit sur deux";
  const days = (r.weekdays || []).map(Number);
  return (days.length === 7 ? "toutes les nuits" : "chaque " + JOURS_ORDRE.filter((d) => days.includes(d)).map((d) => QA_JOURS[d]).join(", ")) + ((r.every_weeks || 1) > 1 ? ` · ${rythme(r.every_weeks)}` : "");
}
function nightSheet(date) {
  const cur = nightRule(date), people = [S.me, ...(S.partner ? [S.partner] : [])];
  const who0 = cur?.who || S.me.id;
  const mode0 = cur?.r.mode === "jour" || !cur ? "jour" : cur.r.mode;
  const days0 = new Set(cur?.r.mode === "semaine" ? cur.r.weekdays.map(Number) : [date.getDay()]);
  const ev0 = cur?.r.mode === "semaine" ? cur.r.every_weeks || 1 : 1;
  const next = addDays(date, 1);
  openSheet(`<h3>🌙 Les nuits</h3>
    <p class="hint">Nuit du ${esc(fmtNight.format(date))} au ${esc(new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric" }).format(next))} matin</p>
    <form id="f">
      <label class="f">Qui se lève ?</label>
      <div class="seg" id="nw">${people.map((p) => `<button type="button" data-w="${p.id}" class="${p.id === who0 ? "on" : ""}"><span class="dot" style="background:${esc(p.color)}"></span>${esc(p.id === S.me.id ? "Moi" : p.display_name)}</button>`).join("")}</div>
      <label class="f">Quand ?</label>
      <div class="seg" id="nm">${[["jour", "Cette nuit"], ["semaine", "Certains jours"], ["alterne", "Une nuit sur deux"]].map(([v, l]) => `<button type="button" data-m="${v}" class="${v === mode0 ? "on" : ""}">${l}</button>`).join("")}</div>
      <div id="n-sem" ${mode0 === "semaine" ? "" : "hidden"}>
        <div class="wdays" style="margin-top:10px">${JOURS_ORDRE.map((d) => `<button type="button" data-d="${d}" class="${days0.has(d) ? "on" : ""}">${JOURS_COURTS[d]}</button>`).join("")}</div>
        <label class="f">Rythme</label><select name="every">${[[1, "Chaque semaine"], [2, "Une semaine sur deux"], [3, "Toutes les 3 semaines"], [4, "Toutes les 4 semaines"]].map(([v, l]) => `<option value="${v}" ${v === ev0 ? "selected" : ""}>${l}</option>`).join("")}</select>
        <p class="hint">Exemple : toi les nuits du dimanche au mercredi, ${S.partner ? esc(S.partner.display_name) : "l'autre"} du jeudi au samedi.</p>
      </div>
      <p class="hint" id="n-alt" ${mode0 === "alterne" ? "" : "hidden"}>À partir de cette nuit, puis chacun son tour, une nuit sur deux.</p>
      <button class="btn" type="submit">Enregistrer</button>
      ${cur ? `<button class="btn danger" type="button" id="n-del">Retirer ${cur.r.mode === "jour" ? "cette nuit" : `la règle « ${esc(nightRuleLabel(cur.r))} »`}</button>` : ""}
    </form>`, (root) => {
    const f = $("#f", root);
    let who = who0, mode = mode0;
    $$("[data-w]", root).forEach((b) => (b.onclick = () => { who = b.dataset.w; $$("[data-w]", root).forEach((x) => x.classList.toggle("on", x === b)); }));
    $$("[data-m]", root).forEach((b) => (b.onclick = () => { mode = b.dataset.m; $$("[data-m]", root).forEach((x) => x.classList.toggle("on", x === b)); $("#n-sem", root).hidden = mode !== "semaine"; $("#n-alt", root).hidden = mode !== "alterne"; }));
    $$("[data-d]", root).forEach((b) => (b.onclick = () => b.classList.toggle("on")));
    $("#n-del", root)?.addEventListener("click", async () => { closeSheet(); await safe(() => api.remove("night_duty", cur.r.id), "🌙 Retiré"); });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const nm = whoName(who), base = { household_id: S.household.id, who, mode };
      let row;
      if (mode === "jour") row = { ...base, on_date: ymd(date), label: `${nm === "Moi" ? personName(S.me.id) : nm} se lève la nuit du ${fmtNight.format(date)}` };
      else if (mode === "alterne") row = { ...base, anchor_date: ymd(date), label: `Une nuit sur deux à partir du ${fmtNight.format(date)} (${nm === "Moi" ? personName(S.me.id) : nm} commence)` };
      else {
        const days = $$("[data-d].on", root).map((b) => +b.dataset.d); if (!days.length) return toast("⚠️ Choisis au moins un jour");
        const every = +f.every.value;
        row = { ...base, weekdays: days, every_weeks: every, anchor_date: every > 1 ? ymd(mondayOf(date)) : null };
        row.label = `${nm === "Moi" ? personName(S.me.id) : nm} se lève ${nightRuleLabel(row)}`;
      }
      closeSheet();
      // une nuit précise déjà réglée : on la remplace au lieu d'en empiler une autre
      if (mode === "jour" && cur?.r.mode === "jour") await safe(() => api.update("night_duty", cur.r.id, { who, label: row.label }), "🌙 C'est noté");
      else await safe(() => api.insert("night_duty", row), "🌙 C'est noté");
    };
  });
}
function viewPlanning() {
  const day = S.planDay, mon = mondayOf(day);
  const week = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const people = [S.me, ...(S.partner ? [S.partner] : [])];
  const [h0, h1] = planRange();
  PX = fitPX(h0, h1);
  const H = (h1 - h0) * 60 * PX;
  const fmtW = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
  const toggle = `<div class="segbar"><a href="#agenda">Calendrier</a><a class="on" href="#planning">Planning</a></div>`;
  const head = `<div class="top"><div><h1>Planning</h1><div class="sub">Semaine du ${esc(fmtW.format(mon))} au ${esc(fmtW.format(addDays(mon, 6)))}</div></div>
    <div class="top-actions"><button class="icon-btn" id="pw-prev" aria-label="Semaine précédente">‹</button><button class="icon-btn" id="pw-next" aria-label="Semaine suivante">›</button></div></div>
    ${toggle}
    <div class="seg" data-seg="pmode" style="margin-bottom:12px">${[["jour", "Jour"], ["semaine", "Semaine"]].map(([v, l]) => `<button type="button" data-pm="${v}" class="${S.planMode === v ? "on" : ""}">${l}</button>`).join("")}</div>`;

  if (S.planMode === "semaine") {
    const html = head + `<div class="card pweek">
      <div class="pw-row pw-head"><span></span>${people.map((p) => `<b><span class="dot" style="background:${esc(p.color)}"></span> ${esc(p.id === S.me.id ? "Moi" : p.display_name)}</b>`).join("")}</div>
      ${week.map((d) => `<button class="pw-row ${sameDay(d, new Date()) ? "today" : ""}" data-pday="${ymd(d)}"><span class="pw-day">${esc(new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric" }).format(d))}${(() => { const w = nightWho(d); return w ? `<small class="pw-moon" style="color:${esc(S.members.find((m) => m.id === w)?.color || "#888")}">🌙 ${esc(w === S.me.id ? "Moi" : personName(w))}</small>` : ""; })()}</span>
        ${people.map((p) => { const sm = daySummary(p.id, d); const extras = dayBlocks(p.id, d).filter((b) => !["travail", "trajet"].includes(b.kind)).slice(0, 3);
          return `<span class="pw-cell">${dayBlocks(p.id, d).some((b) => b.exception_of) ? '<i class="exc-ic">⚡</i>' : ""}${sm.home ? "🏠" : `${minLabel(sm.part)} → ${minLabel(sm.rentre)}`}${extras.length ? `<small>${extras.map((b) => `${(PLAN_KINDS[b.kind] || PLAN_KINDS.autre)[0]} ${minLabel(b.start_min)}`).join(" · ")}</small>` : ""}</span>`; }).join("")}
      </button>`).join("")}</div>
      <p class="hint">« 8h00 → 17h30 » : heure de départ et de retour à la maison. 🏠 = à la maison toute la journée. Touche un jour pour voir le détail.</p>`;
    return { html, fab: () => blockSheet(null, { date: day }), mount: (root) => bindPlanCommon(root) };
  }

  const nowM = new Date().getHours() * 60 + new Date().getMinutes();
  const together = togetherIntervals(day);
  const col = (p) => {
    const bl = dayBlocks(p.id, day);
    const evs = S.events.filter((e) => !e.all_day && sameDay(e.start_at, day) && (e.owner_id == null || e.owner_id === p.id) && !isActivity(e));
    // créneaux qui se chevauchent : affichés côte à côte
    // les rendez-vous de l'agenda prennent aussi leur place : plus rien ne se superpose
    const evSpanM = (e) => { const d0 = new Date(e.start_at), st = d0.getHours() * 60 + d0.getMinutes(); return [st, e.end_at ? Math.max(st + 30, new Date(e.end_at).getHours() * 60 + new Date(e.end_at).getMinutes()) : st + 60]; };
    const items = [...bl.map((b) => [b.id, b.start_min, b.end_min]), ...evs.map((e) => ["e:" + e.id, ...evSpanM(e)])].sort((a, b) => a[1] - b[1] || b[2] - a[2]);
    // côte à côte seulement entre créneaux qui se chevauchent vraiment (le reste garde toute la largeur)
    const pos = new Map(), nOf = new Map();
    for (let k = 0; k < items.length; ) {
      let end = items[k][2], j = k; while (j + 1 < items.length && items[j + 1][1] < end) { j++; end = Math.max(end, items[j][2]); }
      const lanes = [];
      for (const [id, st, en] of items.slice(k, j + 1)) { let i = lanes.findIndex((e2) => e2 <= st); if (i < 0) { i = lanes.length; lanes.push(0); } lanes[i] = en; pos.set(id, i); }
      for (const [id] of items.slice(k, j + 1)) nOf.set(id, lanes.length);
      k = j + 1;
    }
    const kidY = kids().flatMap((kd) => ["depose", "recupere"].map((kind) => careFor(kd, day, kind))).filter((c) => c && c.who === p.id).map((c) => (c.time_min - h0 * 60) * PX);
    const laneBottom = []; // un créneau très court reste lisible : le suivant se décale juste en dessous
    return `<div class="pcol ${p.id === S.me.id ? "mine" : "theirs"}" data-col="${p.id}" style="height:${H}px">
      ${evs.map((e) => { const d0 = new Date(e.start_at), st = d0.getHours() * 60 + d0.getMinutes(), en = e.end_at ? new Date(e.end_at).getHours() * 60 + new Date(e.end_at).getMinutes() : st + 60;
        const top = (Math.max(st, h0 * 60) - h0 * 60) * PX, hh = Math.max(18, (Math.min(en, h1 * 60) - Math.max(st, h0 * 60)) * PX);
        const li = pos.get("e:" + e.id) || 0, n = nOf.get("e:" + e.id) || 1;
        return en <= h0 * 60 || st >= h1 * 60 ? "" : `<div class="pevent ${e.title.length > 13 ? "long" : ""}" style="top:${top}px;min-height:${Math.max(16, (Math.min(en, h1 * 60) - Math.max(st, h0 * 60)) * PX)}px;left:calc(${(li / n) * 100}% + 2px);right:auto;width:calc(${100 / n}% - 5px)"><time>${minLabel(st)}</time> ${esc(e.title)}</div>`; }).join("")}
      ${kids().flatMap((kd) => ["depose", "recupere"].map((kind) => { const c = careFor(kd, day, kind); if (!c || c.who !== p.id || c.time_min < h0 * 60 || c.time_min >= h1 * 60) return "";
        return `<div class="pkid" style="top:${(c.time_min - h0 * 60) * PX - 8}px;--c:${esc(kd.color)}" title="${kind === "depose" ? "Dépose" : "Récupère"} ${esc(kd.name)} à ${minLabel(c.time_min)}">${kind === "depose" ? "🎒" : "🚗"}${kids().length > 1 ? `<b>${esc(kd.name.charAt(0))}</b>` : ""}</div>`; })).join("")}
      ${bl.map((b) => { const [ic] = PLAN_KINDS[b.kind] || PLAN_KINDS.autre; const color = colorRule(b.label)?.color || p.color; // couleur choisie pour ce nom, sinon celle de la personne
        const st = Math.max(b.start_min, h0 * 60), en = Math.min(b.end_min, h1 * 60); if (en <= st) return "";
        const i = pos.get(b.id), n = nOf.get(b.id) || 1, top = Math.max((st - h0 * 60) * PX, laneBottom[i] || 0);
        const hh = Math.max(17, (en - h0 * 60) * PX - top); laneBottom[i] = top + hh;
        return `<div class="pblock k-${esc(b.kind)} ${b.fromAgenda ? "from-ag" : ""} ${b.away ? "" : "home"} ${hh < 30 ? "thin" : ""} ${b.label.length > 13 ? "long" : ""} ${kidY.some((y) => y > top - 10 && y < top + hh + 10) ? "haskid" : ""} ${b.exception_of ? "exc" : ""} ${b.cancelled ? "cancel" : ""}" data-blk="${b.id}" title="${b.exception_of ? "Changement exceptionnel" : ""}" style="top:${top}px;${b.label.length > 13 ? "min-" : ""}height:${hh - 2}px;left:${(i / n) * 100}%;width:calc(${100 / n}% - 3px);--c:${color}">
          <b>${b.exception_of ? '<i class="exc-ic">⚡</i>' : ""}${b.cancelled ? "Annulé · " : `<time>${minLabel(b.start_min)}</time> `}<span class="kic">${ic}</span>${esc(b.label)}${hh < 30 && !b.cancelled ? ` <small>→ ${minLabel(b.end_min)}</small>` : ""}</b>${hh >= 30 && !b.cancelled ? `<small>→ ${minLabel(b.end_min)}${b.weekdays ? " · " + rythme(b.every_weeks) : b.exception_of ? " · exceptionnel" : ""}</small>` : ""}${hh >= 44 && b.note ? `<small>${esc(b.note)}</small>` : ""}</div>`; }).join("")}
    </div>`;
  };
  const html = head + `
    <button class="btn exc-btn" id="p-exc">⚡ Changement exceptionnel</button>
    <div class="pdays">${week.map((d) => `<button data-pday="${ymd(d)}" class="${sameDay(d, day) ? "on" : ""} ${sameDay(d, new Date()) ? "today" : ""}"><small>${JOURS_COURTS[d.getDay()]}</small>${d.getDate()}${(() => { const w = nightWho(d); return w ? `<i class="pd-moon" style="background:${esc(S.members.find((m) => m.id === w)?.color || "#888")}"></i>` : ""; })()}</button>`).join("")}</div>
    ${nightBar(day)}
    <div class="pgrid-head"><button class="pzoom" id="p-zoom" aria-pressed="${S.planZoom}" title="${S.planZoom ? "Voir toute la journée" : "Agrandir"}">${S.planZoom ? "−" : "+"}</button>${people.map((p) => `<b style="color:${esc(p.color)}">${esc(p.id === S.me.id ? "Moi" : p.display_name)}</b>`).join("")}</div>
    <div class="pgrid" style="height:${H}px">
      ${(() => {
        const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i).filter((h) => !(60 * PX < 22 && h % 2));
        return `<div class="paxis">${hours.map((h) => `<span style="top:${(h - h0) * 60 * PX}px">${h}h</span>`).join("")}</div>`;
      })()}
      ${people.map(col).join("")}
      ${sameDay(day, new Date()) && nowM >= h0 * 60 && nowM < h1 * 60 ? `<div class="pnow" style="top:${(nowM - h0 * 60) * PX}px"></div>` : ""}
    </div>
    <div class="card psum">
      <div class="group-title">${esc(fmtDay.format(day))}</div>
      ${people.map((p) => `<div class="psum-row"><span class="dot" style="background:${esc(p.color)}"></span><b>${esc(p.id === S.me.id ? "Moi" : p.display_name)}</b><span>${daySummary(p.id, day).text}</span></div>`).join("")}
      ${S.partner ? `<div class="psum-row together"><i class="psum-sep"></i><span class="tg-l">💞 <b>Ensemble à la maison</b></span><span class="tg-v">${together.length ? together.map(([a, b]) => `${minLabel(a)} → ${minLabel(b)}`).join(" · ") : "pas de créneau commun ce jour-là"}</span></div>` : ""}
    </div>
    <div class="plegend">${people.map((p) => `<span><i style="background:${esc(p.color)}"></i><b>${esc(p.id === S.me.id ? "Moi" : p.display_name)}</b></span>`).join("")}<span><i class="ev"></i>📅 Agenda</span></div>
    <div class="plegend kinds">${Object.values(PLAN_KINDS).map(([ic, l]) => `<span>${ic} ${l.split(" (")[0]}</span>`).join("")}<p class="plegend-note">Plus clair = trajet ou à la maison · fond pâle + barre = activité de l'agenda · ⚡ = changement</p></div>
    <div class="switch"><span>Afficher aussi la nuit (0h – 6h)</span><input type="checkbox" id="p-night" ${h0 === 0 ? "checked" : ""}></div>
    <p class="hint">Touche une colonne à l'heure voulue pour ajouter un créneau (par 15 min). Tu peux aussi modifier le planning de ${S.partner ? esc(S.partner.display_name) : "l'autre"} : elle ou il est prévenu(e). Les créneaux « absent » comptent pour les heures de départ et de retour.</p>`;
  return {
    html, fab: () => blockSheet(null, { date: day }),
    mount(root) {
      bindPlanCommon(root);
      $("#p-zoom", root).onclick = () => { S.planZoom = !S.planZoom; render.planScrolled = false; render(); };
      $("#p-exc", root).onclick = () => excSheet(day);
      $("#p-night", root).onchange = (e) => { store.set("nousdeux-plan-plage", e.target.checked ? "tout" : "jour"); render(); };
      $$(".pcol", root).forEach((c) => (c.onclick = (e) => {
        const blk = e.target.closest("[data-blk]");
        const who = c.dataset.col;
        if (blk && blk.dataset.blk.startsWith("ev:")) { const ab = [...dayBlocks(S.me.id, day), ...(S.partner ? dayBlocks(S.partner.id, day) : [])].find((b) => b.id === blk.dataset.blk); if (ab) return ab.ev.ext ? extSheet(ab.ev) : eventSheet(ab.ev); }
        if (blk) { const bb = S.schedule_blocks.find((b) => b.id === blk.dataset.blk); return bb?.exception_of ? excSheet(day, bb) : blockSheet(bb, { date: day, who }); }
        const y = e.clientY - c.getBoundingClientRect().top;
        const start = Math.min(1425, h0 * 60 + Math.floor(y / PX / 15) * 15);
        blockSheet(null, { date: day, start, who });
      }));
      // se placer sur l'heure actuelle (ou 7h)
      if (S.planZoom && !render.planScrolled) { render.planScrolled = true; const target = $(".pnow", root) || null; const y = target ? target.getBoundingClientRect().top + window.scrollY - 220 : 0; if (y > 0) setTimeout(() => window.scrollTo(0, y), 30); }
    },
  };
}
function bindPlanCommon(root) {
  $$("[data-pm]", root).forEach((b) => (b.onclick = () => { S.planMode = b.dataset.pm; render(); }));
  $$("[data-pday]", root).forEach((b) => (b.onclick = () => { S.planDay = dateFromYMD(b.dataset.pday); S.planMode = "jour"; render(); }));
  $$("[data-night]", root).forEach((b) => (b.onclick = () => nightSheet(dateFromYMD(b.dataset.night))));
  $("#pw-prev", root).onclick = () => { S.planDay = addDays(S.planDay, -7); render(); };
  $("#pw-next", root).onclick = () => { S.planDay = addDays(S.planDay, 7); render(); };
}

/* v4.20 : chacun peut modifier le planning de l'autre → « owner() » = la personne dont on modifie le planning */
let planOwner = null;
const owner = () => planOwner || S.me.id;
const ownerIsMe = () => owner() === S.me.id;
function blockSheet(b, ctx = {}) {
  planOwner = b?.profile_id || ctx.who || S.me.id;
  const isNew = !b;
  const date = ctx.date || S.planDay;
  const start = b ? b.start_min : ctx.start ?? 8 * 60;
  const end = b ? b.end_min : Math.min(1440, start + 60);
  const kind = b?.kind || "travail";
  const rep = b ? (b.weekdays ? "semaine" : "jour") : "jour";
  const wd = new Set(b?.weekdays || [date.getDay()]);
  const opts = (sel, from, to) => { let h = ""; for (let m = from; m <= to; m += 15) h += `<option value="${m}" ${m === sel ? "selected" : ""}>${m === 1440 ? "24:00 (minuit)" : minTime(m)}</option>`; return h; };
  openSheet(`<h3>${isNew ? "Nouveau créneau" : "Modifier le créneau"}</h3>
    <form id="f">
      <label class="f">Quoi ?</label>
      <div class="kinds">${Object.entries(PLAN_KINDS).map(([k, [ic, l, , c]]) => `<button type="button" data-k="${k}" class="${k === kind ? "on" : ""}" style="--c:${c}">${ic}<small>${l.split(" (")[0]}</small></button>`).join("")}${isNew && kids().length ? `<button type="button" data-k="__kids" class="k-kids" style="--c:#ff6b9a">👶<small>Enfants seulement</small></button>` : ""}</div>
      <p class="hint kids-only-hint" hidden>Juste déposer ou récupérer, sans créneau de travail ou autre autour.</p>
      <div class="blk-fields">
      <label class="f">Nom affiché</label><input name="label" required maxlength="40" value="${esc(b?.label || PLAN_KINDS[kind][1].split(" (")[0])}">
      <label class="f">Couleur <small class="hint">· tous les créneaux du même nom la prennent</small></label>${paletteHTML("", colorRule(b?.label || PLAN_KINDS[kind][1].split(" (")[0])?.color)}
      <div class="two"><div><label class="f">De</label><select name="start">${opts(start, 0, 1425)}</select></div><div><label class="f">À</label><select name="end">${opts(end, 15, 1440)}</select></div></div>
      <div class="switch"><span>🚪 Absent·e de la maison<br><small class="hint">Compte pour les heures de départ et de retour</small></span><input type="checkbox" name="away" ${(b ? b.away : PLAN_KINDS[kind][2]) ? "checked" : ""}></div>
      </div>
      <label class="f">Quand ?</label>
      ${segHTML("rep", [["jour", `Seulement le ${new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "short" }).format(b?.on_date ? dateFromYMD(b.on_date) : date)}`], ["semaine", "🔁 Chaque semaine"]], rep)}
      <div id="wdbox" ${rep === "semaine" ? "" : 'style="display:none"'}>
        <div class="wdays">${JOURS_ORDRE.map((d) => `<button type="button" data-wd="${d}" class="${wd.has(d) ? "on" : ""}">${JOURS_COURTS[d]}</button>`).join("")}</div>
        <div class="chips" style="margin-top:8px"><button type="button" id="wd-lv">Lun → Ven</button><button type="button" id="wd-we">Week-end</button><button type="button" id="wd-all">Tous les jours</button></div>
        <div class="two" style="margin-top:6px"><div><label class="f">Rythme</label><select name="every">${[[1, "Chaque semaine"], [2, "Une semaine sur deux"], [3, "Toutes les 3 semaines"], [4, "Toutes les 4 semaines"]].map(([v, l]) => `<option value="${v}" ${v === (b?.every_weeks || 1) ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div id="anchorbox" ${(b?.every_weeks || 1) > 1 ? "" : 'style="display:none"'}><label class="f">À partir de la semaine du</label><input type="date" name="anchor" value="${esc(b?.anchor_date || ymd(mondayOf(date)))}"></div></div>
        <p class="hint" id="every-hint" ${(b?.every_weeks || 1) > 1 ? "" : 'style="display:none"'}>Ex. : garde alternée, piscine une semaine sur deux, astreinte… Choisis une semaine où le créneau a lieu.</p>
      </div>
      ${kids().length ? `<label class="f">Les enfants</label><div class="card kidcare">${kids().map((kd) => ["depose", "recupere"].map((kind) => {
        const ex = blockCare(kd, kind, b, date);
        const t = ex?.time_min ?? (kind === "depose" ? start : end);
        const key = `${kd.id}:${kind}`;
        const r0 = ex ? (ex.on_date ? 0 : ex.every_weeks || 1) : (b?.weekdays ? b.every_weeks || 1 : 0);
        const d0 = new Set((ex?.weekdays || b?.weekdays || [date.getDay()]).map(Number));
        const a0 = ex?.anchor_date || b?.anchor_date || ymd(mondayOf(date));
        return `<div class="kc-item"><div class="kc-row"><label class="kc-l"><input type="checkbox" data-kc="${key}" ${ex ? "checked" : ""}><span>${(ownerIsMe() ? (kind === "depose" ? "🎒 Je dépose" : "🚗 Je récupère") : `${kind === "depose" ? "🎒" : "🚗"} ${esc(personName(owner()))} ${kind === "depose" ? "dépose" : "récupère"}`)} <b>${esc(kd.name)}</b></span></label><select data-kt="${key}" ${ex ? "" : "disabled"}>${opts(Math.round(t / 15) * 15, 0, 1425)}</select></div>
          <div class="kc-more" data-km="${key}" ${ex ? "" : "hidden"}>
            <select data-kr="${key}">${KC_RYTHMES.map(([v, l]) => `<option value="${v}" ${v === r0 ? "selected" : ""}>${v ? l : `Seulement le ${esc(new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "short" }).format(b?.on_date ? dateFromYMD(b.on_date) : date))}`}</option>`).join("")}</select>
            <div class="wdays sm" data-kw="${key}" ${r0 ? "" : "hidden"}>${JOURS_ORDRE.map((d) => `<button type="button" data-d="${d}" class="${d0.has(d) ? "on" : ""}">${JOURS_COURTS[d]}</button>`).join("")}</div>
            <div class="kc-anchor" data-kab="${key}" ${r0 > 1 ? "" : "hidden"}><small>À partir de la semaine du</small><input type="date" data-ka="${key}" value="${esc(a0)}"></div>
          </div></div>`;
      }).join("")).join("")}</div><p class="hint" style="margin-top:4px">${S.partner ? `${esc(S.partner.display_name)} est prévenu(e) et le voit dans son planning.` : "Visible dans le planning et sur la page Enfants."}</p>` : ""}
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : b.weekdays ? `<button class="btn ghost" type="button" id="del-one">Retirer seulement le ${esc(new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric" }).format(date))}</button><button class="btn danger" type="button" id="del">Supprimer pour toutes les semaines</button>` : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    let k = kind, labelTouched = !!b;
    const syncPal = () => { const cur = colorRule(f.label.value)?.color || ""; $$(".ev-pal [data-col]", root).forEach((x) => x.classList.toggle("on", x.dataset.col === cur)); };
    f.label.oninput = () => { labelTouched = true; syncPal(); };
    bindPalette(root, () => f.label.value);
    $$("[data-k]", root).forEach((x) => (x.onclick = () => {
      k = x.dataset.k; $$("[data-k]", root).forEach((y) => y.classList.toggle("on", y === x));
      // « Enfants seulement » : pas de créneau, juste dépose / récupère
      const ko = k === "__kids";
      $(".blk-fields", root).hidden = ko; $(".kids-only-hint", root).hidden = !ko;
      f.label.required = !ko;
      if (ko) return;
      if (!labelTouched) { f.label.value = PLAN_KINDS[k][1].split(" (")[0]; syncPal(); }
      f.away.checked = PLAN_KINDS[k][2];
    }));
    $('.seg[data-seg="rep"]', root).addEventListener("change", () => ($("#wdbox", root).style.display = segVal(root, "rep") === "semaine" ? "" : "none"));
    const setWd = (arr) => $$("[data-wd]", root).forEach((x) => x.classList.toggle("on", arr.includes(+x.dataset.wd)));
    $$("[data-wd]", root).forEach((x) => (x.onclick = () => x.classList.toggle("on")));
    f.every.onchange = () => { const on = +f.every.value > 1; $("#anchorbox", root).style.display = on ? "" : "none"; $("#every-hint", root).style.display = on ? "" : "none"; };
    $("#wd-lv", root).onclick = () => setWd([1, 2, 3, 4, 5]);
    $("#wd-we", root).onclick = () => setWd([6, 0]);
    $("#wd-all", root).onclick = () => setWd([0, 1, 2, 3, 4, 5, 6]);
    f.start.onchange = () => { if (+f.end.value <= +f.start.value) f.end.value = String(Math.min(1440, +f.start.value + 60)); };
    // rythme propre à chaque enfant : suit le créneau tant qu'on n'y a pas touché
    const kcTouched = new Set();
    const kcShow = (key) => { const r = +$(`[data-kr="${key}"]`, root).value; $(`[data-kw="${key}"]`, root).hidden = !r; $(`[data-kab="${key}"]`, root).hidden = r < 2; };
    const kcFollow = () => $$("[data-kr]", root).forEach((sel) => {
      const key = sel.dataset.kr; if (kcTouched.has(key)) return;
      const weekly = segVal(root, "rep") === "semaine";
      sel.value = String(weekly ? +f.every.value || 1 : 0);
      const days = weekly ? $$("[data-wd].on", root).map((x) => +x.dataset.wd) : [date.getDay()];
      $$(`[data-kw="${key}"] [data-d]`, root).forEach((x) => x.classList.toggle("on", days.includes(+x.dataset.d)));
      if (weekly && f.anchor.value) $(`[data-ka="${key}"]`, root).value = f.anchor.value;
      kcShow(key);
    });
    $$("[data-kr]", root).forEach((sel) => (sel.onchange = () => { kcTouched.add(sel.dataset.kr); kcShow(sel.dataset.kr); }));
    $$("[data-kw] [data-d]", root).forEach((x) => (x.onclick = () => { x.classList.toggle("on"); kcTouched.add(x.parentElement.dataset.kw); }));
    $$("[data-ka]", root).forEach((x) => x.addEventListener("change", () => kcTouched.add(x.dataset.ka)));
    $('.seg[data-seg="rep"]', root).addEventListener("change", kcFollow);
    f.every.addEventListener("change", kcFollow);
    f.anchor.addEventListener("change", kcFollow);
    $$("[data-wd]", root).forEach((x) => x.addEventListener("click", kcFollow));
    ["wd-lv", "wd-we", "wd-all"].forEach((id) => $("#" + id, root).addEventListener("click", kcFollow));
    $$("[data-kc]", root).forEach((c) => (c.onchange = () => {
      $(`[data-km="${c.dataset.kc}"]`, root).hidden = !c.checked;
      const sel = $(`[data-kt="${c.dataset.kc}"]`, root); sel.disabled = !c.checked;
      // heure proposée : début du créneau pour déposer, fin pour récupérer
      if (c.checked && !blockCare.touched?.[c.dataset.kc]) sel.value = String(c.dataset.kc.endsWith("depose") ? +f.start.value : Math.min(1425, +f.end.value));
    }));
    $$("[data-kt]", root).forEach((x) => x.addEventListener("change", () => ((blockCare.touched ||= {})[x.dataset.kt] = true)));
    f.onsubmit = async (e) => {
      e.preventDefault();
      const st = +f.start.value, en = +f.end.value, kidsOnly = k === "__kids";
      if (!kidsOnly && en <= st) return toast("⚠️ L'heure de fin doit être après l'heure de début");
      const weekly = segVal(root, "rep") === "semaine";
      const days = $$("[data-wd].on", root).map((x) => +x.dataset.wd);
      if (weekly && !days.length) return toast("⚠️ Choisis au moins un jour");
      const row = { kind: k, label: f.label.value.trim() || PLAN_KINDS[k][1], away: f.away.checked, start_min: st, end_min: en,
        weekdays: weekly ? days : null, on_date: weekly ? null : (b?.on_date || ymd(date)) };
      const every = weekly ? +f.every.value || 1 : 1;
      if (every > 1 || (b?.every_weeks || 1) > 1) Object.assign(row, { every_weeks: every, anchor_date: every > 1 ? ymd(mondayOf(f.anchor.value ? dateFromYMD(f.anchor.value) : date)) : null });
      const care = $$("[data-kc]", root).map((c) => { const key = c.dataset.kc, [kid, kind] = key.split(":");
        const rr = +$(`[data-kr="${key}"]`, root).value, av = $(`[data-ka="${key}"]`, root).value;
        return { kid, kind, on: c.checked, time: +$(`[data-kt="${key}"]`, root).value, every: rr,
          days: rr ? $$(`[data-kw="${key}"] [data-d].on`, root).map((x) => +x.dataset.d) : null,
          anchor: rr > 1 ? ymd(mondayOf(av ? dateFromYMD(av) : date)) : null }; });
      const nod = care.find((c) => c.on && c.every && !c.days.length);
      if (nod) return toast("⚠️ Choisis au moins un jour pour les enfants");
      if (kidsOnly && !care.some((c) => c.on)) return toast("⚠️ Coche « Je dépose » ou « Je récupère »");
      closeSheet();
      blockCare.touched = {};
      if (kidsOnly) ;
      else if (isNew) await safe(() => api.insert("schedule_blocks", { household_id: S.household.id, profile_id: owner(), skip_dates: [], ...row }), ownerIsMe() ? "🕒 Créneau ajouté" : `🕒 Ajouté au planning de ${personName(owner())}`);
      else await safe(() => api.update("schedule_blocks", b.id, row), "Enregistré");
      // dépose / récupère les enfants : enregistré dans la garde (et l'autre est prévenu)
      for (const c of care) {
        const kd = kids().find((x) => x.id === c.kid); if (!kd) continue;
        const had = blockCare(kd, c.kind, b, date);
        if (!c.on && !had) continue;
        const same = had && c.on && had.time_min === c.time && (c.every
          ? !had.on_date && (had.every_weeks || 1) === c.every && sameSet(had.weekdays, c.days) && (c.every < 2 || had.anchor_date === c.anchor)
          : had.on_date === row.on_date);
        if (same) continue;
        if (had) await dropCareRow(had, c.on && c.every ? c.days : null);
        if (c.on) await setCare(kd, c.kind, c.time, c.every ? c.days : null, c.every ? null : row.on_date, c.every || 1, c.anchor);
      }
      if (care.some((c) => c.on)) toast("👶 Garde des enfants mise à jour");
    };
    $("#del-one", root)?.addEventListener("click", async () => { closeSheet(); await safe(() => api.update("schedule_blocks", b.id, { skip_dates: [...(b.skip_dates || []), ymd(date)] }), "Retiré pour ce jour"); });
    $("#del", root)?.addEventListener("click", async () => { if (confirm("Supprimer ce créneau ?")) { closeSheet(); await safe(() => api.remove("schedule_blocks", b.id), "Supprimé"); } });
  });
}

/* v4.3 : changement exceptionnel (« mardi je finis à 15h au lieu de 17h30 ») */
function excSheet(date, ex = null, who = null) {
  planOwner = ex?.profile_id || who || S.me.id;
  let day = ex ? dateFromYMD(ex.on_date) : date;
  const opts = (sel, from, to) => { let h = ""; for (let m = from; m <= to; m += 15) h += `<option value="${m}" ${m === sel ? "selected" : ""}>${m === 1440 ? "24:00 (minuit)" : minTime(m)}</option>`; return h; };
  const habit = (d) => (S.schedule_blocks || []).filter((b) => b.profile_id === owner() && b.weekdays && !b.exception_of && b.weekdays.map(Number).includes(d.getDay())).sort((a, b) => a.start_min - b.start_min);
  const paint = (r) => {
    const list = ex ? [S.schedule_blocks.find((b) => b.id === ex.exception_of)].filter(Boolean) : habit(day);
    // par défaut : le créneau principal du jour (le plus long, hors trajets)
    const main = [...list].sort((a, b) => (a.kind === "trajet") - (b.kind === "trajet") || (b.end_min - b.start_min) - (a.end_min - a.start_min))[0];
    const orig = list.find((b) => b.id === r.dataset.pick) || main;
    if (orig) r.dataset.pick = orig.id;
    const cur = ex || orig;
    $("#ex-body", r).innerHTML = !orig ? `<div class="card"><div class="empty">Aucun créneau habituel le ${esc(fmtDay.format(day))}.<br>Pour un événement qui n'a lieu qu'une fois, ajoute plutôt un créneau ponctuel.</div></div><button class="btn" type="button" id="ex-new">＋ Créneau ponctuel ce jour-là</button>` : `
      ${list.length > 1 && !ex ? `<label class="f">Quel créneau change ?</label><div class="chips">${list.map((b) => `<button type="button" data-pk="${b.id}" class="${b.id === orig.id ? "on" : ""}">${esc(b.label)} ${minLabel(b.start_min)}–${minLabel(b.end_min)}</button>`).join("")}</div>` : `<p class="hint" style="margin:0">D'habitude : <b>${esc(orig.label)} ${minLabel(orig.start_min)} → ${minLabel(orig.end_min)}</b></p>`}
      <div class="seg" data-seg="exk" style="margin-top:10px"><button type="button" data-v="heures" class="${ex?.cancelled ? "" : "on"}">Autres horaires</button><button type="button" data-v="annule" class="${ex?.cancelled ? "on" : ""}">Pas ce jour-là</button></div>
      <div id="ex-hours" ${ex?.cancelled ? 'style="display:none"' : ""}>
        <div class="chips" style="margin-top:10px">${[-120, -60, -30, 30, 60].filter((d) => orig.end_min + d > orig.start_min && orig.end_min + d <= 1440).map((d) => `<button type="button" data-end="${orig.end_min + d}">Fin ${minLabel(orig.end_min + d)}</button>`).join("")}</div>
        <div class="two"><div><label class="f">De</label><select id="ex-st">${opts(cur.start_min, 0, 1425)}</select></div><div><label class="f">À</label><select id="ex-en">${opts(cur.end_min, 15, 1440)}</select></div></div>
      </div>
      <label class="f">Pourquoi ? (facultatif)</label><input id="ex-note" maxlength="60" value="${esc(ex?.note || "")}" placeholder="Réunion annulée, conseil de classe, RTT…">
      <p class="hint">${S.partner ? `${esc(S.partner.display_name)} est prévenu(e) tout de suite. ` : ""}Ça ne change que ce jour-là : la semaine suivante, tout redevient comme d'habitude.</p>
      <button class="btn" type="button" id="ex-save">${ex ? "Enregistrer" : "Valider le changement"}</button>
      ${ex ? `<button class="btn ghost" type="button" id="ex-undo">Annuler ce changement (revenir à l'habituel)</button>` : ""}`;
    bindSegs(r);
    $$("[data-pk]", r).forEach((b) => (b.onclick = () => { r.dataset.pick = b.dataset.pk; paint(r); }));
    $('.seg[data-seg="exk"]', r)?.addEventListener("change", () => ($("#ex-hours", r).style.display = segVal(r, "exk") === "annule" ? "none" : ""));
    $$("[data-end]", r).forEach((b) => (b.onclick = () => { $("#ex-en", r).value = String(Math.max(15, Math.min(1440, +b.dataset.end))); $$("[data-end]", r).forEach((x) => x.classList.toggle("on", x === b)); }));
    $("#ex-new", r)?.addEventListener("click", () => { closeSheet(); setTimeout(() => blockSheet(null, { date: day, who: owner() }), 220); });
    $("#ex-save", r)?.addEventListener("click", async () => {
      const cancelled = segVal(r, "exk") === "annule";
      const st = cancelled ? orig.start_min : +$("#ex-st", r).value, en = cancelled ? orig.end_min : +$("#ex-en", r).value;
      if (en <= st) return toast("⚠️ L'heure de fin doit être après l'heure de début");
      if (!cancelled && st === orig.start_min && en === orig.end_min) return toast("Ce sont les horaires habituels : change une heure, ou choisis « Pas ce jour-là »");
      const note = $("#ex-note", r).value.trim() || null, d = ymd(day);
      closeSheet();
      if (ex) await api.remove("schedule_blocks", ex.id);
      if (!(orig.skip_dates || []).includes(d)) await api.update("schedule_blocks", orig.id, { skip_dates: [...(orig.skip_dates || []), d] });
      // les trajets collés au créneau suivent le changement (retour plus tôt, départ plus tard…)
      if (!ex) for (const t of habit(day).filter((b) => b.id !== orig.id && b.kind === "trajet" && (b.start_min === orig.end_min || b.end_min === orig.start_min))) {
        const shift = t.start_min === orig.end_min ? en - orig.end_min : st - orig.start_min;
        if (!cancelled && !shift) continue;
        await api.update("schedule_blocks", t.id, { skip_dates: [...(t.skip_dates || []), d] });
        await api.insert("schedule_blocks", { household_id: S.household.id, profile_id: owner(), kind: t.kind, label: t.label, away: cancelled ? false : t.away,
          start_min: Math.max(0, t.start_min + (cancelled ? 0 : shift)), end_min: Math.min(1440, t.end_min + (cancelled ? 0 : shift)), weekdays: null, on_date: d, skip_dates: [], exception_of: t.id, cancelled, note: null });
      }
      await safe(() => api.insert("schedule_blocks", { household_id: S.household.id, profile_id: owner(), kind: orig.kind, label: orig.label, away: cancelled ? false : orig.away,
        start_min: st, end_min: en, weekdays: null, on_date: d, skip_dates: [], exception_of: orig.id, cancelled, note }), S.partner ? `⚡ Changement enregistré · ${S.partner.display_name} est prévenu(e)` : "⚡ Changement enregistré");
    });
    $("#ex-undo", r)?.addEventListener("click", async () => {
      const d = ymd(day); closeSheet();
      const linked = (S.schedule_blocks || []).filter((b) => b.on_date === d && b.exception_of && b.kind === "trajet" && b.profile_id === owner());
      for (const x of [ex, ...linked]) {
        await api.remove("schedule_blocks", x.id);
        const o = S.schedule_blocks.find((b) => b.id === x.exception_of);
        if (o) await api.update("schedule_blocks", o.id, { skip_dates: (o.skip_dates || []).filter((y) => y !== d) });
      }
      toast("Retour à l'habituel");
    });
  };
  const whoChips = () => S.partner && !ex ? `<label class="f">Pour qui ?</label><div class="chips" id="ex-who">${[S.me, S.partner].map((m) => `<button type="button" data-xw="${m.id}" class="${m.id === owner() ? "on" : ""}">${esc(m.id === S.me.id ? "Moi" : m.display_name)}</button>`).join("")}</div>` : "";
  openSheet(`<h3>⚡ Changement exceptionnel</h3>
    ${whoChips()}
    <label class="f">Quel jour ?</label><input type="date" id="ex-day" value="${ymd(day)}" ${ex ? "disabled" : ""}>
    <div id="ex-body"></div>`, (r) => {
    $("#ex-day", r).onchange = (e) => { if (!e.target.value) return; day = dateFromYMD(e.target.value); delete r.dataset.pick; paint(r); };
    paint(r);
    $$("[data-xw]", r).forEach((b) => (b.onclick = () => { planOwner = b.dataset.xw; $$("[data-xw]", r).forEach((x) => x.classList.toggle("on", x === b)); delete r.dataset.pick; paint(r); }));
  });
}

// La garde « à moi » qui correspond à un créneau (mêmes jours, ou même date)
const KC_RYTHMES = [[0, "Ce jour seulement"], [1, "🔁 Chaque semaine"], [2, "Une semaine sur deux"], [3, "Toutes les 3 semaines"], [4, "Toutes les 4 semaines"]];
const sameSet = (a, b) => { const x = (a || []).map(Number).sort().join(), y = (b || []).map(Number).sort().join(); return x === y; };
function blockCare(kd, kind, b, date) {
  const mine = (S.child_care || []).filter((c) => c.child_id === kd.id && c.kind === kind && c.who === owner());
  const d = b?.on_date || ymd(date), dow = (b?.on_date ? dateFromYMD(b.on_date) : date).getDay();
  const days = b?.weekdays ? b.weekdays.map(Number) : [dow];
  // d'abord la garde ponctuelle de ce jour, puis une garde régulière qui tombe sur un des jours du créneau
  return (!b?.weekdays && mine.find((c) => c.on_date === d))
    || mine.find((c) => !c.on_date && (c.every_weeks || 1) === (b?.every_weeks || 1) && (c.weekdays || []).some((x) => days.includes(Number(x))))
    || mine.find((c) => !c.on_date && (c.weekdays || []).some((x) => days.includes(Number(x)))) || null;
}
// retire une ligne de garde (ou seulement certains jours si on la remplace en partie)
async function dropCareRow(c, keepOut) {
  if (c.on_date || !keepOut) return api.remove("child_care", c.id);
  const rest = c.weekdays.map(Number).filter((d) => !keepOut.includes(d));
  return rest.length ? api.update("child_care", c.id, { weekdays: rest }) : api.remove("child_care", c.id);
}
async function setCare(kd, kind, time, days, onDate, every = 1, anchor = null) {
  if (days && every > 1) {
    // une semaine sur deux : on ne touche pas à la garde habituelle de l'autre, elle reprend les autres semaines
    return api.insert("child_care", { household_id: S.household.id, child_id: kd.id, kind, who: owner(), time_min: time, on_date: null, weekdays: days, place: null, every_weeks: every, anchor_date: anchor });
  }
  if (days) {
    // ces jours-là, c'est moi : on retire ces jours des autres lignes habituelles
    for (const c of (S.child_care || []).filter((c) => c.child_id === kd.id && c.kind === kind && !c.on_date && (c.every_weeks || 1) === 1 && (c.weekdays || []).some((d) => days.includes(Number(d))))) {
      const rest = c.weekdays.map(Number).filter((d) => !days.includes(d));
      if (rest.length) await api.update("child_care", c.id, { weekdays: rest }); else await api.remove("child_care", c.id);
    }
    await api.insert("child_care", { household_id: S.household.id, child_id: kd.id, kind, who: owner(), time_min: time, on_date: null, weekdays: days, place: null });
  } else {
    const one = (S.child_care || []).find((c) => c.child_id === kd.id && c.kind === kind && c.on_date === onDate);
    if (one) await api.update("child_care", one.id, { who: owner(), time_min: time });
    else await api.insert("child_care", { household_id: S.household.id, child_id: kd.id, kind, who: owner(), time_min: time, on_date: onDate, weekdays: null, place: null });
  }
}
async function dropCare(kd, kind, days, onDate) {
  const mine = (S.child_care || []).filter((c) => c.child_id === kd.id && c.kind === kind && c.who === owner());
  if (days) {
    for (const c of mine.filter((c) => !c.on_date && (c.weekdays || []).some((d) => days.includes(Number(d))))) {
      const rest = c.weekdays.map(Number).filter((d) => !days.includes(d));
      if (rest.length) await api.update("child_care", c.id, { weekdays: rest }); else await api.remove("child_care", c.id);
    }
  } else for (const c of mine.filter((c) => c.on_date === onDate)) await api.remove("child_care", c.id);
}

/* ------------------------------------------------------------------ */
/* Vue : Connecter Google Agenda / Calendrier Apple (tuto)             */
/* ------------------------------------------------------------------ */
const IS_IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const IS_MAC = /Macintosh/.test(navigator.userAgent) && !IS_IOS;
S.cal = { loaded: false, loading: false, link: null, connector: null, platform: IS_IOS || IS_MAC ? "ios" : "android" };

function ago(iso) {
  if (!iso) return "";
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 1440) return `il y a ${Math.round(min / 60)} h`;
  return "le " + fmtShort.format(new Date(iso));
}
function loadCal(force) {
  const C = S.cal;
  if (C.loading || (C.loaded && !force)) return;
  C.loading = true;
  Promise.all([api.calendarLink(), api.pingConnector()])
    .then(([link, ok]) => { C.link = link; C.connector = ok; })
    .catch((e) => { C.error = e.message; C.connector = false; })
    .finally(() => { C.loaded = true; C.loading = false; if (route() === "agendas") render(); });
}
const copyBtn = (text, label = "📋 Copier") => `<button class="btn ghost small" data-copy="${esc(text)}">${label}</button>`;

function viewCalendars() {
  const C = S.cal;
  loadCal(false);
  const ios = C.platform === "ios";
  const other = S.partner?.display_name || "l'autre";
  const link = C.link;
  const feed = link ? `${api.functionUrl}?feed=${link.feed_token}` : "";
  const webcal = feed.replace(/^https:/, "webcal:");
  const gcal = "https://calendar.google.com/calendar/r?cid=" + encodeURIComponent(webcal);
  const ready = C.loaded && link && C.connector;

  let status = "";
  if (link?.ics_url) {
    status = !link.synced_at ? `<div class="status wait">⏳ Lien enregistré, import en cours…</div>`
      : link.sync_error ? `<div class="status bad">⚠️ ${esc(link.sync_error)}<br><small>Dernier essai ${esc(ago(link.synced_at))}</small></div>`
      : `<div class="status good">✅ ${link.event_count ?? 0} événement(s) importé(s) · ${esc(ago(link.synced_at))}<br><small>Relu automatiquement chaque minute : tu reçois une notification quand un nouvel événement arrive.</small></div>`;
  }

  const install = `
    <div class="card warn">
      <h2>⚙️ Une dernière installation (une seule fois)</h2>
      <p class="hint">Le « connecteur d'agendas » n'est pas encore installé dans Supabase. C'est lui qui fait le lien entre NousDeux et Google / Apple. À faire <b>une seule fois</b>, depuis un ordinateur, par la personne qui a créé le projet Supabase.</p>
      <ol class="steps">
        <li>Dans Supabase, ouvre <b>SQL Editor</b>, colle à nouveau le fichier <code>supabase/schema.sql</code> (version 1.1) et clique sur <b>Run</b>.</li>
        <li>Dans le menu de gauche, ouvre <b>Edge Functions</b> → <b>Deploy a new function</b> → <b>Via Editor</b>.</li>
        <li>Nomme la fonction exactement : <span class="mono inline">${FN_NAME}</span> ${copyBtn(FN_NAME, "📋")}</li>
        <li>Efface le code d'exemple, colle tout le fichier <code>supabase/functions/nousdeux-agenda/index.ts</code>, puis clique sur <b>Deploy</b>.</li>
        <li>Dans la fonction, onglet <b>Details</b> : <b>désactive « Verify JWT »</b> puis <b>Save</b>. Sans ça, Google et Apple seront refusés. (Si tu redéploies la fonction plus tard, vérifie que l'interrupteur est resté désactivé.)</li>
        <li>Reviens ici et appuie sur « Vérifier ».</li>
      </ol>
      <button class="btn" id="recheck">🔄 Vérifier l'installation</button>
    </div>`;

  const partA = ios ? `
      <ol class="steps">
        <li><b>Touche le bouton ci-dessous.</b> L'iPhone propose de s'abonner : touche <b>« S'abonner »</b>, puis <b>« Ajouter »</b> (choisis le compte <b>iCloud</b> si on te le demande).
          <a class="btn big" ${ready ? `href="${esc(webcal)}"` : ""} data-need>➕ S'abonner dans Calendrier</a></li>
        <li>C'est tout ! Ouvre l'app <b>Calendrier</b> : un calendrier <b>« NousDeux »</b> apparaît.</li>
      </ol>
      <details><summary>Le bouton ne fait rien ? Méthode manuelle</summary>
        <ol class="steps">
          <li>Copie ton lien personnel : ${copyBtn(webcal)}</li>
          <li>Ouvre l'app <b>Calendrier</b> → <b>Calendriers</b> (en bas de l'écran) → <b>Ajouter un calendrier</b> → <b>Ajouter un calendrier avec abonnement</b>.</li>
          <li>Colle le lien → <b>Rechercher</b> → <b>Ajouter</b>.</li>
        </ol></details>
      <details><summary>💻 Sur un Mac</summary>
        <ol class="steps">
          <li>Copie ton lien personnel : ${copyBtn(webcal)}</li>
          <li>Ouvre l'app <b>Calendrier</b> du Mac → menu <b>Fichier</b> → <b>Nouvel abonnement à un calendrier…</b></li>
          <li>Colle le lien → <b>S'abonner</b>. Choisis <b>iCloud</b> comme emplacement : il apparaîtra aussi sur l'iPhone.</li>
        </ol></details>
      <p class="hint">🔄 L'iPhone actualise lui-même ce calendrier régulièrement. Pour forcer : dans Calendrier → <b>Calendriers</b>, tire la liste vers le bas.</p>`
    : `
      <ol class="steps">
        <li><b>Touche le bouton ci-dessous.</b> Google Agenda s'ouvre (version web) et demande « Ajouter l'agenda ? » : touche <b>Ajouter</b>. Vérifie en haut que c'est bien ton compte Google.
          <a class="btn big" ${ready ? `href="${esc(gcal)}" target="_blank" rel="noopener"` : ""} data-need>➕ Ajouter à Google Agenda</a></li>
        <li>📱 Astuce : si tu es sur téléphone et que rien ne se passe, fais l'étape 1 <b>depuis un ordinateur</b> (même compte Google), c'est plus fiable. Puis, sur ton téléphone, ouvre l'appli <b>Google Agenda</b> → menu <b>☰</b> → <b>⚙️ Paramètres</b> → touche <b>« NousDeux »</b> → active <b>« Synchroniser »</b>.</li>
        <li>Un agenda <b>« NousDeux »</b> apparaît dans ton Google Agenda. 🎉</li>
      </ol>
      <details><summary>Le bouton ne marche pas ? Méthode manuelle (sur ordinateur)</summary>
        <ol class="steps">
          <li>Copie ton lien personnel : ${copyBtn(feed)}</li>
          <li>Sur un ordinateur, ouvre <b>calendar.google.com</b>.</li>
          <li>À gauche, à côté de <b>« Autres agendas »</b>, clique sur <b>+</b> → <b>« À partir de l'URL »</b>.</li>
          <li>Colle le lien → <b>« Ajouter l'agenda »</b>. Puis fais l'étape 2 ci-dessus sur ton téléphone.</li>
        </ol></details>
      <p class="hint">⏱️ Google relit ce type d'agenda <b>à son rythme</b> : un changement peut mettre plusieurs heures (parfois jusqu'à 24 h) à apparaître. Pour le temps réel, ce sont NousDeux et ses notifications qui prennent le relais.</p>`;

  const partB = ios ? `
      <ol class="steps">
        <li>Ouvre l'app <b>Calendrier</b> → <b>Calendriers</b> (en bas).</li>
        <li>Touche le <b>ⓘ</b> à côté du calendrier <b>iCloud</b> que tu veux afficher.</li>
        <li>Active <b>« Calendrier public »</b>, puis touche <b>« Partager le lien »</b> → <b>« Copier »</b>.</li>
        <li>Colle le lien dans la case ci-dessous et appuie sur <b>Enregistrer</b>.</li>
      </ol>
      <p class="hint">🔐 « Public » veut dire : toute personne qui possède ce lien peut lire ce calendrier. Le lien est long et introuvable tant que tu ne le diffuses pas. Astuce : crée un calendrier iCloud à part (ex. « Perso ») et ne rends public que celui-là.</p>`
    : `
      <ol class="steps">
        <li>Sur un <b>ordinateur</b>, ouvre <b>calendar.google.com</b>. (Sur le téléphone : Chrome → menu ⋮ → coche <b>« Version pour ordinateur »</b>.)</li>
        <li>Clique sur la roue <b>⚙️</b> en haut à droite → <b>Paramètres</b>.</li>
        <li>À gauche, sous <b>« Paramètres de mes agendas »</b>, clique sur <b>ton nom</b>.</li>
        <li>Descends jusqu'à <b>« Intégrer l'agenda »</b>, puis <b>« Adresse secrète au format iCal »</b> → icône <b>copier</b>.</li>
        <li>Colle le lien dans la case ci-dessous et appuie sur <b>Enregistrer</b>.</li>
      </ol>
      <p class="hint">🔐 Prends bien l'adresse <b>secrète</b> (pas l'« adresse publique »). Ne la donne à personne d'autre : elle permet de lire ton agenda.</p>`;

  const html = `
    <div class="top"><div class="back-title"><a class="icon-btn" href="#accueil" aria-label="Retour">‹</a><h1>Connecter mes agendas</h1></div></div>
    <div class="card intro">
      <p>Imagine <b>deux tuyaux</b> entre NousDeux et l'agenda de ton téléphone :</p>
      <div class="pipes"><div><b>①</b> NousDeux <span>→</span> ton agenda</div><div><b>②</b> Ton agenda <span>→</span> NousDeux</div></div>
      <p class="hint">Tu peux brancher l'un, l'autre ou les deux. Chacun le fait sur son propre téléphone.</p>
    </div>
    <div class="chips">
      <button data-pf="android" class="${!ios ? "on" : ""}">🤖 Android</button>
      <button data-pf="ios" class="${ios ? "on" : ""}">🍏 iPhone</button>
    </div>
    ${!C.loaded ? `<div class="card"><div class="empty">Vérification du connecteur…</div></div>`
      : !C.connector && !api.demo ? install
      : `<div class="ok-line">✅ Connecteur d'agendas installé</div>`}

    <div class="group-title">① Voir NousDeux dans ${ios ? "le Calendrier de l'iPhone" : "Google Agenda"}</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Ce que tu verras : <b>💞</b> les événements « nous deux », <b>[${esc(other)}]</b> ceux de ${esc(other)}, tes événements à toi, et <b>✅</b> tes tâches qui ont une échéance. C'est en <b>lecture seule</b> : pour modifier, passe par NousDeux.</p>
      ${partA}
    </div>

    <div class="group-title">② Voir ${ios ? "ton calendrier iPhone (iCloud)" : "ton Google Agenda"} dans NousDeux</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Tes rendez-vous perso apparaîtront en <b>pointillés 🔒</b> dans l'agenda de NousDeux, pour que ${esc(other)} voie quand tu es pris.</p>
      ${partB}
      <label class="f">Lien de mon agenda</label>
      <input id="ics" type="url" inputmode="url" autocomplete="off" placeholder="${ios ? "webcal://p00-caldav.icloud.com/…" : "https://calendar.google.com/calendar/ical/…/basic.ics"}" value="${esc(link?.ics_url || "")}">
      <div class="switch"><span>💞 C'est un agenda commun à nous deux<br><small class="hint">Par exemple un Google Agenda que vous remplissez tous les deux : ses événements apparaissent en « Nous deux », visibles en entier par vous deux, et pas comme les tiens. Si vous le branchez chacun, il ne s'affiche qu'une fois.</small></span><input type="checkbox" id="shared" ${link?.ics_shared ? "checked" : ""}></div>
      <div class="switch" id="busy-row" ${link?.ics_shared ? 'style="opacity:.45"' : ""}><span>Ne montrer que « Occupé » à ${esc(other)}<br><small class="hint">Les titres de tes rendez-vous restent privés.</small></span><input type="checkbox" id="busy" ${link?.busy_only ? "checked" : ""} ${link?.ics_shared ? "disabled" : ""}></div>
      ${status}
      <button class="btn" id="save-ics" ${!ready ? "disabled" : ""}>Enregistrer et importer</button>
      ${link?.ics_url ? `<button class="btn ghost" id="resync">🔄 Réimporter maintenant</button><button class="btn danger" id="unlink">Déconnecter mon agenda</button>` : ""}
    </div>

    <div class="group-title">Questions fréquentes</div>
    <div class="card faq">
      <details><summary>Est-ce que ${esc(other)} voit mon agenda perso en entier ?</summary><p>Seulement les événements des 2 dernières semaines et des 6 prochains mois. Et si tu actives « Ne montrer que Occupé », juste des créneaux « Occupé » sans titre ni lieu.</p></details>
      <details><summary>Je modifie un rendez-vous dans Google / iPhone, quand le voit-on dans NousDeux ?</summary><p>En général dans la minute : NousDeux relit ton agenda chaque minute et t'envoie une notification pour chaque nouvel événement. Google peut parfois mettre quelques minutes de plus à publier le changement.</p></details>
      <details><summary>Je modifie un événement dans NousDeux, quand le voit-on dans mon agenda ?</summary><p>${ios ? "L'iPhone actualise régulièrement de lui-même ; tu peux forcer en tirant la liste des calendriers vers le bas." : "Google décide seul du moment : en général quelques heures, parfois jusqu'à 24 h."} Les notifications NousDeux, elles, sont instantanées.</p></details>
      <details><summary>Comment arrêter ?</summary><p>① ${ios ? "Calendrier → Calendriers → ⓘ à côté de « NousDeux » → Supprimer le calendrier." : "Google Agenda (web) → ⚙️ Paramètres → « NousDeux » → Se désabonner."} ② Bouton « Déconnecter mon agenda » ci-dessus.</p></details>
      <details><summary>Mon lien a fuité, que faire ?</summary><p>${ios ? "Désactive puis réactive « Calendrier public » : l'iPhone crée un nouveau lien." : "Dans Google Agenda → Paramètres → ton agenda → « Réinitialiser » l'adresse secrète."} Colle ensuite le nouveau lien ici.</p></details>
    </div>`;

  return {
    html, mount(root) {
      $$("[data-pf]", root).forEach((b) => (b.onclick = () => { C.platform = b.dataset.pf; render(); }));
      $$("[data-copy]", root).forEach((b) => (b.onclick = () => {
        if (!ready && !b.dataset.copy.startsWith(FN_NAME)) return toast("Installe d'abord le connecteur (encadré ci-dessus).");
        navigator.clipboard?.writeText(b.dataset.copy).then(() => toast("Copié ✅"), () => toast("Copie impossible : appuie longuement pour sélectionner."));
      }));
      $$("[data-need]", root).forEach((a) => a.addEventListener("click", (e) => {
        if (!ready) { e.preventDefault(); toast("Installe d'abord le connecteur (encadré ci-dessus)."); }
        else if (api.demo) { e.preventDefault(); toast("🧪 En mode démo, ce bouton ouvrirait " + (ios ? "le Calendrier de l'iPhone" : "Google Agenda") + " pour s'abonner."); }
      }));
      $("#recheck", root)?.addEventListener("click", () => { C.loaded = false; render(); loadCal(true); });
      const doSync = async (msg) => {
        const l = await safe(() => api.syncNow(C.link.feed_token));
        if (l) { C.link = l; scheduleReload("external_events"); render(); toast(l.sync_error ? "⚠️ Import impossible : voir le message" : msg || `✅ ${l.event_count ?? 0} événement(s) importé(s)`); }
      };
      $("#save-ics", root)?.addEventListener("click", async (e) => {
        const v = $("#ics", root).value.trim();
        if (!/^(https?|webcal):\/\//i.test(v)) return toast("⚠️ Colle un lien qui commence par https:// ou webcal://");
        e.target.disabled = true; e.target.textContent = "Import en cours…";
        const sh = $("#shared", root).checked, busy = !sh && $("#busy", root).checked;
        await safe(() => api.saveCalendarLink({ ics_url: v, busy_only: busy, ics_shared: sh, synced_at: null, sync_error: null }));
        C.link = { ...C.link, ics_url: v, busy_only: busy, ics_shared: sh, synced_at: null };
        await doSync();
      });
      $("#shared", root).onchange = async (e) => {
        const sh = e.target.checked;
        $("#busy", root).disabled = sh; $("#busy-row", root).style.opacity = sh ? ".45" : "";
        if (C.link?.ics_url) { await safe(() => api.saveCalendarLink({ ics_shared: sh, busy_only: sh ? false : C.link.busy_only })); C.link.ics_shared = sh; if (sh) C.link.busy_only = false; await doSync(sh ? "💞 Agenda commun : affiché en « Nous deux »" : "Réglage enregistré ✅"); }
      };
      $("#busy", root).onchange = async (e) => { if (C.link?.ics_url) { await safe(() => api.saveCalendarLink({ busy_only: e.target.checked })); C.link.busy_only = e.target.checked; await doSync("Réglage enregistré ✅"); } };
      $("#resync", root)?.addEventListener("click", () => doSync());
      $("#unlink", root)?.addEventListener("click", async () => {
        if (!confirm("Ne plus afficher ton agenda perso dans NousDeux ?")) return;
        await safe(() => api.saveCalendarLink({ ics_url: null, synced_at: null, sync_error: null, event_count: null }));
        const mine = (S.external_events || []).filter((x) => x.profile_id === S.me.id).map((x) => x.id);
        if (mine.length) await safe(() => api.remove("external_events", mine));
        C.link = { ...C.link, ics_url: null, synced_at: null, sync_error: null };
        render(); toast("Agenda déconnecté");
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* Notifications de l'appli elle-même (Web Push)                       */
/* ------------------------------------------------------------------ */
const PUSH_OK = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const STANDALONE = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
S.push = { checked: false, subscribed: false, endpoint: null, busy: false };
const b64ToBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function swReady(ms = 6000) {
  return Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error("Service worker indisponible")), ms))]);
}
async function checkPush() {
  if (!PUSH_OK || api.demo) { S.push.checked = true; return; }
  try { const reg = await swReady(); const sub = await reg.pushManager.getSubscription(); S.push.subscribed = !!sub; S.push.endpoint = sub?.endpoint || null; }
  catch { /* pas encore prêt */ }
  S.push.checked = true;
}
async function enablePush() {
  // 1) l'autorisation doit être demandée tout de suite après l'appui (obligatoire sur iPhone)
  const perm = await Notification.requestPermission();
  if (perm !== "granted") { toast(perm === "denied" ? "🔕 Notifications refusées : voir l'explication ci-dessous" : "Autorisation non donnée"); render(); return; }
  S.push.busy = true; render();
  try {
    const key = await api.vapidKey();
    const reg = await swReady();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    const j = sub.toJSON();
    const label = IS_IOS ? "iPhone" : /android/i.test(navigator.userAgent) ? "Android" : "Ordinateur";
    await api.savePushSub(j.endpoint, j.keys.p256dh, j.keys.auth, label);
    S.push.subscribed = true; S.push.endpoint = j.endpoint;
    toast("🔔 Notifications activées sur ce téléphone !");
    api.rpc("test_notification", { p_kind: "test" }).catch(() => {});
  } catch (e) { console.error(e); toast("⚠️ " + (e.message || e), "", 5000); }
  S.push.busy = false; render();
}
async function disablePush() {
  try {
    const reg = await swReady(); const sub = await reg.pushManager.getSubscription();
    if (sub) { await api.deletePushSub(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
    S.push.subscribed = false; S.push.endpoint = null; toast("🔕 Notifications désactivées sur ce téléphone");
  } catch (e) { toast("⚠️ " + e.message); }
  render();
}
function pushCard() {
  if (!S.push.checked) { checkPush().then(() => route() === "notifications" && render()); }
  const head = `<div class="card push-card"><h2>📱 Notifications de NousDeux</h2>`;
  if (api.demo) return head + `<p class="hint" style="margin-top:0">Dans la vraie appli, un bouton active les notifications <b>directement par NousDeux</b> sur ce téléphone, sans passer par ntfy : elles portent l'icône de l'appli et ouvrent la bonne page quand on les touche.</p><button class="btn" disabled>🔔 Activer sur ce téléphone</button></div>`;
  if (!PUSH_OK && IS_IOS && !STANDALONE) return head + `<p class="hint" style="margin-top:0">Sur iPhone, les notifications ne fonctionnent que si NousDeux est <b>installée sur l'écran d'accueil</b> :</p>
      <ol class="steps"><li>Ouvre NousDeux dans <b>Safari</b>.</li><li>Touche <b>Partager ⬆︎</b> → <b>« Sur l'écran d'accueil »</b> → <b>Ajouter</b>.</li><li>Ouvre NousDeux <b>depuis cette icône</b>, puis reviens ici : le bouton d'activation apparaîtra.</li></ol></div>`;
  if (!PUSH_OK) return head + `<p class="hint" style="margin-top:0">Ce navigateur ne permet pas les notifications. Utilise <b>Chrome</b> sur Android ou <b>Safari</b> sur iPhone, avec l'appli installée sur l'écran d'accueil. En attendant, ntfy (ci-dessous) fait le travail.</p></div>`;
  if (Notification.permission === "denied") return head + `<div class="status bad">🔕 Les notifications ont été refusées pour NousDeux sur ce téléphone.</div>
      <p class="hint">Pour les réautoriser : ${IS_IOS ? "<b>Réglages</b> de l'iPhone → <b>Notifications</b> → <b>NousDeux</b> → active <b>« Autoriser les notifications »</b>." : "reste appuyé sur l'icône <b>NousDeux</b> → <b>Infos sur l'appli</b> (ⓘ) → <b>Notifications</b> → active-les."} Puis reviens ici.</p>
      <button class="btn ghost" id="push-recheck">🔄 Vérifier à nouveau</button></div>`;
  if (S.push.subscribed) return head + `<div class="status good">✅ Activées sur ce téléphone. Touche une notification pour ouvrir directement la bonne page.</div>
      <div class="two"><button class="btn ghost" id="push-off">Désactiver</button><button class="btn" id="push-test">Tester</button></div>
      <p class="hint">Chaque téléphone s'active séparément : ${esc(S.partner?.display_name || "l'autre")} doit aussi le faire sur le sien.</p></div>`;
  return head + `<p class="hint" style="margin-top:0">Reçois les notifications <b>directement par NousDeux</b> (courses ajoutées, petits mots, rappels…), avec l'icône de l'appli. Plus besoin de ntfy !</p>
      <button class="btn big" id="push-on" ${S.push.busy ? "disabled" : ""}>${S.push.busy ? "Activation…" : "🔔 Activer sur ce téléphone"}</button>
      <p class="hint">Le téléphone va demander l'autorisation : réponds <b>« Autoriser »</b>.</p></div>`;
}
function bindPushCard(root) {
  $("#push-on", root)?.addEventListener("click", enablePush);
  $("#push-off", root)?.addEventListener("click", disablePush);
  $("#push-test", root)?.addEventListener("click", () => safe(() => api.rpc("test_notification", { p_kind: "test" }), "Notification envoyée 📱"));
  $("#push-recheck", root)?.addEventListener("click", () => { S.push.checked = false; render(); });
}
// Une notification touchée → aller à la bonne page ; appli ouverte → bannière dans l'appli
navigator.serviceWorker?.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.banner) return showBanner(d.banner);
  if (d.page && ROUTES[d.page]) location.hash = d.page;
});
// À l'ouverture de l'appli : on range les notifications déjà vues et on efface la pastille
const clearBadge = () => {
  try { navigator.clearAppBadge?.(); } catch { /* rien */ }
  try { navigator.serviceWorker?.controller?.postMessage({ clearAll: true }); } catch { /* rien */ }
};
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && clearBadge());
clearBadge();

/* ---------- v2.1 : bannière de notification dans l'appli ---------- */
// (la démo en un seul fichier fournit ses images dans window.ND_ASSETS)
const asset = (p) => (window.ND_ASSETS || {})[p] || p;
const NOTIF_LOOK = {
  courses: ["#ffb547", "#ff7a45"], mots: ["#ff8fb1", "#e64980"], taches_confiees: ["#6e9bff", "#3b5bdb"],
  taches_faites: ["#69db7c", "#2b8a3e"], relances: ["#ffd43b", "#f08c00"], agenda: ["#6e9bff", "#8f5cf6"],
  rappels: ["#ff8787", "#c92a2a"], envies: ["#ffe066", "#f59f00"], dates: ["#f783ac", "#ae3ec9"],
  coffre: ["#a9b4c2", "#5c6b7a"], matin: ["#ffd43b", "#ff922b"], rapides: ["#4dabf7", "#1971c2"],
  planning: ["#63e6be", "#0ca678"], enfants: ["#ffd43b", "#f59f00"], sante: ["#ff8fa3", "#e03131"], test: ["#ff6b9d", "#7c5cff"],
};
const NOTIF_PAGE = { courses: "courses", mots: "mots", taches_confiees: "taches", taches_faites: "taches", relances: "taches",
  agenda: "agenda", rappels: "agenda", envies: "moments", dates: "moments", coffre: "coffre", planning: "planning", enfants: "enfants", sante: "sante" };
function showBanner({ title, body, kind = "test", page, to }) {
  if (!NOTIF_LOOK[kind]) kind = "test";
  const root = $("#banner-root") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "banner-root" }));
  const [c1, c2] = NOTIF_LOOK[kind];
  const el = document.createElement("div");
  el.className = "nbanner";
  el.style.setProperty("--c1", c1); el.style.setProperty("--c2", c2);
  el.innerHTML = `<img src="${asset(`icons/notif/${kind}.png`)}" alt="">
    <div class="nb-txt"><div class="nb-app">NousDeux · maintenant${to ? ` · pour ${esc(to)}` : ""}</div>
    <b>${esc(title)}</b><span>${esc(body).replace(/\n/g, "<br>")}</span></div>`;
  const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 260); };
  el.onclick = () => { close(); const pg = page || NOTIF_PAGE[kind]; if (pg && ROUTES[pg]) location.hash = pg; };
  let y0 = null;
  el.addEventListener("touchstart", (e) => (y0 = e.touches[0].clientY), { passive: true });
  el.addEventListener("touchmove", (e) => { if (y0 !== null && e.touches[0].clientY - y0 < -25) { y0 = null; close(); } }, { passive: true });
  root.prepend(el);
  while (root.children.length > 3) root.lastElementChild.remove();
  setTimeout(close, 5200);
}

/* ---------- v2.1 : exemples de chaque notification (aperçu) ---------- */
function notifSample(kind, qui = S.partner?.display_name || "Camille") {
  const X = {
    courses: ["🛒 Lait (2 L)", `Ajouté par ${qui} · Supermarché`],
    mots: [`💌 Un mot de ${qui}`, "Pizza devant un film ce soir ?"],
    taches_confiees: ["📝 Appeler le plombier", `${qui} te la confie · pour demain`],
    taches_faites: ["✅ Sortir les poubelles", `Fait par ${qui}`],
    relances: ["👋 Réserver le restaurant", `${qui} te le rappelle gentiment`],
    agenda: ["📅 Dîner chez les parents", `Dim. 6 déc. à 19h30 · ajouté par ${qui}`],
    rappels: ["⏰ Dentiste", "À 14h00 · Cabinet du centre"],
    envies: ["💡 Resto japonais", `Une envie de ${qui}`],
    dates: ["🎁 Anniversaire de mariage", "Dans 7 jours · lun. 14 juin · 5 ans"],
    coffre: ["📂 Contrôle technique", "Expire dans 30 jours · le 15/01/2027"],
    matin: [`☀️ Bonjour ${S.me?.display_name || qui}`, "17h30 Rendez-vous banque\n1 tâche · 8 articles à acheter"],
    rapides: [`🚗 ${qui} est en route`, "J'arrive vers 18h20"],
    planning: ["🕒 Yoga", `Chaque vendredi, 19h00–20h00 · planning de ${qui}`],
    sante: ["💉 ROR (2e dose) · " + (kids()[0]?.name || "Léo"), "Dans 7 jours · le 5 décembre"],
    enfants: [`🚗 ${qui} récupère ${kids()[0]?.name || "Léo"}`, "Aujourd'hui à 17h00 · Crèche"],
    test: ["🔔 Notifications activées", "Tout fonctionne sur ce téléphone"],
  }[kind] || ["🔔 Notifications activées", "Tout fonctionne sur ce téléphone"];
  return { title: X[0], body: X[1] };
}
const NOTIF_LABEL = { courses: "Courses", mots: "Petit mot", taches_confiees: "Tâche confiée", taches_faites: "Tâche faite", relances: "Relance",
  agenda: "Agenda", rappels: "Rappel", envies: "Envie", dates: "Date", coffre: "Coffre", matin: "Matin", rapides: "En route", planning: "Planning", enfants: "Enfants", sante: "Santé", test: "Essai" };
function previewHTML(kind, os) {
  const x = notifSample(kind);
  const body = esc(x.body).replace(/\n/g, "<br>");
  if (os === "ios") return `<div class="mock ios"><img class="mi" src="${asset("icons/icon-192.png")}" alt=""><div class="mt">
      <div class="mh"><b>NousDeux</b><small>maintenant</small></div><b>${esc(x.title)}</b><span>${body}</span></div></div>`;
  return `<div class="mock android">
      <div class="mh"><small>NousDeux · maintenant</small></div>
      <div class="mrow"><div class="mt"><b>${esc(x.title)}</b><span>${body}</span></div><img class="mi" src="${asset(`icons/notif/${kind}.png`)}" alt=""></div></div>`;
}
S.notifPreview ||= { kind: "mots", os: IS_IOS ? "ios" : "android" };
function previewCard() {
  const P = S.notifPreview;
  return `<div class="group-title">Aperçu des notifications</div>
    <div class="card npreview">
      <div class="seg small" id="np-os"><button data-os="android" class="${P.os === "android" ? "on" : ""}">🤖 Android</button><button data-os="ios" class="${P.os === "ios" ? "on" : ""}">📱 iPhone</button></div>
      <div class="np-kinds">${Object.keys(NOTIF_LOOK).map((k) => `<button data-k="${k}" class="${k === P.kind ? "on" : ""}" style="--c1:${NOTIF_LOOK[k][0]};--c2:${NOTIF_LOOK[k][1]}"><img src="${asset(`icons/notif/${k}.png`)}" alt="">${NOTIF_LABEL[k]}</button>`).join("")}</div>
      <div id="np-view">${previewHTML(P.kind, P.os)}</div>
      <button class="btn" id="np-try">📲 Essayer sur ce téléphone</button>
    </div>`;
}
function bindPreview(root) {
  const P = S.notifPreview;
  const repaint = () => { $("#np-view", root).innerHTML = previewHTML(P.kind, P.os);
    $$("#np-os [data-os]", root).forEach((b) => b.classList.toggle("on", b.dataset.os === P.os));
    $$(".np-kinds [data-k]", root).forEach((b) => b.classList.toggle("on", b.dataset.k === P.kind)); };
  $$("#np-os [data-os]", root).forEach((b) => (b.onclick = () => { P.os = b.dataset.os; repaint(); }));
  $$(".np-kinds [data-k]", root).forEach((b) => (b.onclick = () => { P.kind = b.dataset.k; repaint(); }));
  $("#np-try", root).onclick = async () => {
    const x = notifSample(P.kind);
    if (api.demo) return showBanner({ ...x, kind: P.kind, page: "notifications" });
    // Notifications autorisées ici : on affiche l'exemple tout de suite, sans passer par internet
    if (PUSH_OK && Notification.permission === "granted") {
      try { const reg = await swReady(2500); reg.active?.postMessage({ preview: { title: x.title, body: x.body, kind: P.kind, page: NOTIF_PAGE[P.kind] || "accueil" } }); return toast("📲 Regarde en haut de l'écran"); } catch { /* on passe par le serveur */ }
    }
    safe(() => api.rpc("test_notification", { p_kind: P.kind }), "Notification envoyée 📱");
  };
}

/* ------------------------------------------------------------------ */
/* Section Notifications : je choisis ce que je reçois                 */
/* ------------------------------------------------------------------ */
const NOTIF_OTHER = [
  ["enfants", "👶", "dépose ou récupère un enfant, donne un médicament, note un souvenir"],
  ["courses", "🛒", "ajoute une course"],
  ["agenda", "📅", "ajoute un événement à l'agenda"],
  ["taches_confiees", "📝", "me confie une tâche (ou une tâche pour nous deux)"],
  ["taches_faites", "✅", "termine une tâche"],
  ["mots", "💌", "m'écrit un petit mot"],
  ["envies", "💡", "ajoute une envie (resto, sortie…)"],
  ["relances", "👋", "m'envoie un petit rappel sur une tâche"],
  ["rapides", "🚗", "m'envoie un message rapide (« Je rentre »…)"],
  ["planning", "🕒", "ajoute un créneau à son planning"],
  ["ajouts", "✨", "ajoute autre chose : recette, santé, document, liste, date importante, papier du coffre, contact, tâche perso…"],
];
const NOTIF_MINE = [
  ["sante", "💉", "Rappels santé (vaccins, rendez-vous, traitements)"],
  ["rappels", "⏰", "Rappels de mes événements et tâches à l'heure prévue"],
  ["dates", "🎂", "Dates importantes (anniversaires, fêtes…)"],
  ["coffre", "📂", "Échéances du coffre (papiers, contrats, garanties)"],
];
const prefOn = (k) => (S.me?.notif_prefs || {})[k] !== false;
function notifSummary() {
  const all = [...NOTIF_OTHER, ...NOTIF_MINE].map((x) => x[0]);
  const off = all.filter((k) => !prefOn(k)).length + (S.me?.morning_digest === false ? 1 : 0);
  return off ? `${all.length + 1 - off} sur ${all.length + 1} activées` : "Toutes activées";
}
async function savePrefs(patch, msg) {
  const prefs = { ...(S.me.notif_prefs || {}), ...patch };
  await safe(() => api.updateProfile({ notif_prefs: prefs }), msg);
  S.me = { ...S.me, notif_prefs: prefs }; S.members = S.members.map((m) => (m.id === S.me.id ? S.me : m));
  render();
}
function viewNotifications() {
  const me = S.me, other = S.partner?.display_name || "l'autre";
  const isIOS = IS_IOS;
  const sw = (id, on, label, sub = "") => `<label class="switch nrow"><span>${label}${sub ? `<br><small class="hint">${sub}</small>` : ""}</span><input type="checkbox" data-pref="${id}" ${on ? "checked" : ""}></label>`;
  const html = `${back("Notifications", "Ce que tu reçois, sur tous tes appareils")}
    ${pushCard()}
    ${previewCard()}
    <div class="group-title">Quand ${esc(other)}…</div>
    <div class="card">
      <label class="switch nrow all-adds"><span><b>🔔 Tout ce que ${esc(other)} ajoute</b><br><small class="hint">Une notification à chaque ajout, quelle que soit la rubrique. ${S.partner ? `${esc(other)} a le même réglage de son côté.` : ""}</small></span><input type="checkbox" id="all-adds" ${NOTIF_OTHER.every(([k]) => prefOn(k)) ? "checked" : ""}></label>
      ${NOTIF_OTHER.map(([k, i, l]) => sw(k, prefOn(k), `${i} …${esc(l)}`)).join("")}
      <p class="hint">Tu n'es jamais prévenu de ce que <b>tu</b> fais toi-même : seulement de ce que fait ${esc(other)}.</p>
    </div>
    <div class="group-title">Mes rappels</div>
    <div class="card">
      ${NOTIF_MINE.map(([k, i, l]) => sw(k, prefOn(k), `${i} ${esc(l)}`)).join("")}
    </div>
    ${remindCard()}
    <div class="group-title">Confort</div>
    <div class="card">
      ${sw("quiet", !!me.quiet_night, "🌙 Nuit silencieuse (22h – 7h)", "Les notifications arrivent quand même, mais sans son ni vibration")}
      <div class="two" style="margin-top:6px"><button class="btn ghost small" id="all-on">Tout activer</button><button class="btn ghost small" id="all-off">Tout couper</button></div>
    </div>
    <div class="group-title">ntfy (facultatif)</div>
    <div class="card">
      ${sw("ntfy", me.ntfy_enabled !== false, "Recevoir aussi via l'appli ntfy")}
      ${S.push.subscribed && me.ntfy_enabled !== false ? `<div class="hint">💡 Les notifications de NousDeux sont actives sur ce téléphone : tu peux couper ntfy pour éviter les doublons.</div>` : ""}
      <details ${S.push.subscribed ? "" : "open"}><summary>Configurer ntfy</summary>
        <div class="hint">1. Installe l'appli <b>ntfy</b> (${isIOS ? "App Store" : "Play Store"}).<br>2. Appuie sur <b>+</b>, colle ce nom de canal, laisse le serveur <b>ntfy.sh</b>.<br>3. Appuie sur « Tester ».</div>
        <label class="f">Mon canal personnel (garde-le secret)</label>
        <div class="mono">${esc(me.ntfy_topic || "")}</div>
        <div class="two"><button class="btn ghost" id="copy">📋 Copier</button><button class="btn" id="test">Tester</button></div>
      </details>
    </div>
    <p class="hint">Ces choix sont enregistrés sur ton compte : ils s'appliquent à ton téléphone comme à ntfy. ${esc(other)} règle les siens de son côté.</p>`;
  return {
    html, mount(root) {
      bindPushCard(root);
      bindPreview(root);
      bindRemindCard(root);
      $$("[data-pref]", root).forEach((el) => (el.onchange = async () => {
        const k = el.dataset.pref, on = el.checked;
        if (k === "matin") { await safe(() => api.updateProfile({ morning_digest: on })); S.me = { ...S.me, morning_digest: on }; render(); }
        else if (k === "quiet") { await safe(() => api.updateProfile({ quiet_night: on }), on ? "🌙 Nuit silencieuse activée" : "Nuit silencieuse coupée"); S.me = { ...S.me, quiet_night: on }; render(); }
        else if (k === "ntfy") { await safe(() => api.updateProfile({ ntfy_enabled: on }), on ? "ntfy activé" : "ntfy coupé"); S.me = { ...S.me, ntfy_enabled: on }; render(); }
        else await savePrefs({ [k]: on });
      }));
      const setAll = async (on) => {
        const patch = Object.fromEntries([...NOTIF_OTHER, ...NOTIF_MINE].map(([k]) => [k, on]));
        await safe(() => api.updateProfile({ morning_digest: on })); S.me = { ...S.me, morning_digest: on };
        await savePrefs(patch, on ? "🔔 Toutes les notifications sont activées" : "🔕 Toutes les notifications sont coupées");
      };
      $("#all-adds", root).onchange = (e) => savePrefs(Object.fromEntries(NOTIF_OTHER.map(([k]) => [k, e.target.checked])), e.target.checked ? `🔔 Tu seras prévenu de tout ce que ${other} ajoute` : `Plus de notification pour ce que ${other} ajoute`);
      $("#all-on", root).onclick = () => setAll(true);
      $("#all-off", root).onclick = () => { if (confirm("Couper toutes les notifications ?")) setAll(false); };
      $("#copy", root)?.addEventListener("click", () => navigator.clipboard?.writeText(me.ntfy_topic || "").then(() => toast("Copié ✅"), () => toast("Sélectionne le texte pour le copier")));
      $("#test", root)?.addEventListener("click", () => safe(() => api.rpc("test_notification", { p_kind: "test" }), api.demo ? null : "Notification envoyée — regarde ton téléphone 📱"));
    },
  };
}

/* ------------------------------------------------------------------ */
/* Thème : automatique / clair / sombre                                */
/* ------------------------------------------------------------------ */
const THEME_KEY = "nousdeux-theme";
function applyTheme(t = store.get(THEME_KEY, "auto")) {
  const root = document.documentElement;
  if (t === "light" || t === "dark") root.setAttribute("data-nd-theme", t); else root.removeAttribute("data-nd-theme");
  const dark = t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#12131a" : "#4f7cff");
}
applyTheme();
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => applyTheme());

/* ------------------------------------------------------------------ */
/* Vue : Réglages                                                      */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* Réglages : tester les notifications                                 */
/* ------------------------------------------------------------------ */
S.ntest = { kind: "test", diag: null, loading: false, log: [] };
async function loadNotifDiag() {
  if (S.ntest.loading) return;
  S.ntest.loading = true;
  try { S.ntest.diag = await api.rpc("notif_diagnostic"); } catch (e) { S.ntest.diag = { error: e.message || String(e) }; }
  S.ntest.loading = false;
  if (route() === "reglages") render();
}
function testNotifCard() {
  const T = S.ntest;
  if (!T.diag && !T.loading) loadNotifDiag();
  if (!S.push.checked) checkPush().then(() => route() === "reglages" && render());
  const perm = !PUSH_OK ? "absent" : Notification.permission;
  const here = api.demo ? `<div class="status good">🧪 Mode démo : les notifications s'affichent en bannière dans l'appli.</div>`
    : perm === "absent" ? `<div class="status bad">⚠️ Ce navigateur ne gère pas les notifications${IS_IOS && !STANDALONE ? " : installe d'abord NousDeux sur l'écran d'accueil (Safari → Partager → Sur l'écran d'accueil)" : ""}.</div>`
    : perm === "denied" ? `<div class="status bad">🔕 Notifications refusées sur cet appareil. Voir <a href="#notifications">Notifications</a> pour les réautoriser.</div>`
    : S.push.subscribed ? `<div class="status good">✅ Cet appareil est inscrit : il peut recevoir les notifications.</div>`
    : `<div class="status wait">⏳ Cet appareil n'est pas encore inscrit. <a href="#notifications">Activer les notifications</a></div>`;
  const people = Array.isArray(T.diag) ? T.diag.map((p) => `<div class="row"><span class="dot" style="background:${esc(personColor(p.id))}"></span>
      <div class="main"><div class="title">${esc(p.name)}${p.id === S.me.id ? " (moi)" : ""}</div>
      <div class="meta">${p.devices ? `📱 ${p.devices} appareil${p.devices > 1 ? "s" : ""} inscrit${p.devices > 1 ? "s" : ""}${p.labels ? ` (${esc(p.labels)})` : ""}` : "📵 Aucun appareil inscrit"}
      · ntfy ${p.ntfy ? "✅" : "—"}${p.last_ok ? ` · dernière réussie ${esc(ago(p.last_ok))}` : ""}</div></div></div>`).join("")
    : T.diag?.error ? `<div class="hint">⚠️ ${esc(T.diag.error)}</div>` : `<div class="hint">Chargement…</div>`;
  const opts = Object.keys(NOTIF_LOOK).map((k) => `<option value="${k}" ${k === T.kind ? "selected" : ""}>${NOTIF_LABEL[k]}</option>`).join("");
  return `<div class="card ntest"><h2>🧪 Tester les notifications</h2>
      <div class="group-title" style="margin-top:4px">Cet appareil</div>${here}
      <div class="group-title">Le foyer</div>${people}
      <button class="btn ghost small" id="nt-refresh">🔄 Actualiser l'état</button>
      <div class="group-title">Lancer un test</div>
      <label class="f">Type de notification</label><select id="nt-kind">${opts}</select>
      <div class="nt-buttons">
        <button class="btn" id="nt-local">📲 Afficher ici<small>Sans internet : vérifie l'affichage sur cet appareil</small></button>
        <button class="btn" id="nt-server">☁️ Envoyer à mes appareils<small>Passe par le serveur, comme une vraie notification</small></button>
        ${S.partner ? `<button class="btn" id="nt-partner">💞 Envoyer un test à ${esc(S.partner.display_name)}<small>Pour vérifier que son appareil reçoit bien</small></button>` : ""}
      </div>
      ${T.log.length ? `<div class="nt-log">${T.log.map((l) => `<div>${l}</div>`).join("")}</div>` : ""}
      <p class="hint">Rien n'arrive ? Vérifie le mode « Ne pas déranger », la <a href="#notifications">nuit silencieuse</a>, et que le type choisi est activé. Sur iPhone, NousDeux doit être ouverte depuis l'écran d'accueil.</p>
    </div>`;
}
function bindTestNotif(root) {
  const T = S.ntest;
  const log = (txt) => { T.log = [`<b>${hm(new Date())}</b> ${txt}`, ...T.log].slice(0, 5); render(); };
  $("#nt-kind", root)?.addEventListener("change", (e) => (T.kind = e.target.value));
  $("#nt-refresh", root)?.addEventListener("click", () => { T.diag = null; S.push.checked = false; render(); });
  $("#nt-local", root)?.addEventListener("click", async () => {
    const x = notifSample(T.kind);
    if (api.demo) { showBanner({ ...x, kind: T.kind }); return log("📲 Bannière affichée (mode démo)."); }
    if (!PUSH_OK || Notification.permission !== "granted") return log("⚠️ Autorise d'abord les notifications sur cet appareil (Notifications → Activer).");
    try { const reg = await swReady(2500); reg.active?.postMessage({ preview: { title: x.title, body: x.body, kind: T.kind, page: NOTIF_PAGE[T.kind] || "accueil" } }); log("📲 Notification affichée sur cet appareil : regarde en haut de l'écran."); }
    catch (e) { log("⚠️ " + esc(e.message || e)); }
  });
  $("#nt-server", root)?.addEventListener("click", async (e) => {
    e.target.disabled = true;
    try { await api.rpc("test_notification", { p_kind: T.kind }); log(`☁️ Envoyé par le serveur (« ${esc(NOTIF_LABEL[T.kind])} ») à tes appareils inscrits${S.push.subscribed || api.demo ? "" : " — attention, celui-ci n'est pas inscrit"}.`); setTimeout(() => { T.diag = null; render(); }, 4000); }
    catch (err) { log("⚠️ " + esc(err.message || err)); }
  });
  $("#nt-partner", root)?.addEventListener("click", async (e) => {
    e.target.disabled = true;
    try { await api.rpc("test_notification_partner"); log(`💞 Test envoyé à ${esc(S.partner.display_name)}. Demande-lui si elle l'a bien reçu !`); setTimeout(() => { T.diag = null; render(); }, 4000); }
    catch (err) { log("⚠️ " + esc(err.message || err)); }
  });
}

function viewSettings() {
  const me = S.me;
  const topic = me.ntfy_topic || "";
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const html = `
    <div class="top"><div class="back-title"><a class="icon-btn" href="#accueil" aria-label="Retour">‹</a><h1>Réglages</h1></div></div>
    ${api.demo ? `<div class="card"><h2>🧪 Mode démo</h2>
      <div class="hint">Les données sont stockées uniquement sur cet appareil. Change de personne pour voir l'appli « côté » de l'autre.</div>
      <button class="btn" id="switch">Devenir ${esc(S.partner?.display_name || "l'autre")}</button>
      <button class="btn ghost" id="reset">Remettre la démo à zéro</button>
      <div class="switch" style="margin-top:12px"><span>📴 Simuler une coupure de réseau<br><small class="hint">Pour essayer le mode hors ligne</small></span><input type="checkbox" id="simoff" ${api.isSimOffline() ? "checked" : ""}></div></div>` : ""}
    <div class="card"><h2>🎨 Apparence</h2>
      <div class="theme-pick">${[["auto", "Automatique"], ["light", "Clair"], ["dark", "Sombre"]].map(([v, l]) => `<button data-theme="${v}" class="${store.get(THEME_KEY, "auto") === v ? "on" : ""}"><span class="mock ${v}"><i></i><i></i></span>${l}</button>`).join("")}</div>
      <div class="hint">« Automatique » suit le réglage de ton téléphone (clair le jour, sombre le soir si tu l'as activé). Ce choix est propre à chaque téléphone.</div></div>
    <div class="card"><h2>👤 Mon profil</h2>
      <div class="photo-row">${avatar(me, 64)}<div><button class="btn ghost small" id="photo-pick">${me.photo ? "Changer la photo" : "Ajouter une photo"}</button>${me.photo ? `<button class="link" id="photo-del">Retirer</button>` : ""}</div></div>
      <label class="f">Prénom affiché</label><input id="name" value="${esc(me.display_name)}">
      <label class="f">Ma couleur</label>
      <div class="colors">${COLORS.map((c) => `<button data-color="${c}" class="${c === me.color ? "on" : ""}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div>
      <button class="btn" id="save-profile">Enregistrer</button></div>
    <div class="card"><h2>💞 Notre foyer</h2>
      ${S.members.map((m) => `<div class="row">${avatar(m, 30)}<div class="main"><div class="title">${esc(m.display_name)}${m.id === me.id ? " (moi)" : ""}</div></div></div>`).join("")}
      ${!S.partner ? `<div class="hint" style="margin-top:8px">Code d'invitation à donner à ton/ta partenaire :</div>` : `<div class="hint" style="margin-top:8px">Code du foyer :</div>`}
      <div class="code" style="margin-top:6px">${esc(S.household?.invite_code || "")}</div>
      <button class="btn ${S.partner ? "ghost" : ""}" id="share" style="margin-top:10px">${S.partner ? "Partager le lien de l'appli" : "Envoyer le lien d'installation"}</button></div>
    <div class="card"><h2>📅 Google Agenda & Calendrier Apple</h2>
      <div class="hint">Retrouve NousDeux dans l'agenda de ton téléphone, et affiche ton agenda perso dans NousDeux. Tuto pas à pas, Android et iPhone.</div>
      <a class="btn" href="#agendas">Connecter mes agendas</a></div>
    <div class="card"><h2>🔔 Notifications</h2>
      <div class="hint">Choisis ce que tu veux recevoir (courses, petits mots, rappels…), active les notifications sur ce téléphone, nuit silencieuse.</div>
      <a class="btn" href="#notifications">Gérer mes notifications</a></div>
    ${testNotifCard()}
    <div class="card"><h2>📲 Installer l'appli</h2>
      <div class="hint">${isIOS
        ? "Dans <b>Safari</b> : bouton Partager <b>⬆︎</b> → « Sur l'écran d'accueil »."
        : "Dans <b>Chrome</b> : menu <b>⋮</b> → « Ajouter à l'écran d'accueil » / « Installer l'application »."}</div>
      ${deferredInstall ? `<button class="btn" id="install">Installer maintenant</button>` : ""}</div>
    ${api.demo ? "" : `<button class="btn danger" id="logout">Se déconnecter</button>`}
    <div class="hint" style="text-align:center;margin-top:20px"><a href="#" id="wn-open">✨ Quoi de neuf ?</a> · NousDeux · version ${APP_VERSION} · mise à jour automatique</div>`;
  return {
    html, mount(root) {
      $("#wn-open", root)?.addEventListener("click", (e) => { e.preventDefault(); whatsNewSheet(); });
      bindTestNotif(root);
      $$("[data-theme]", root).forEach((b) => (b.onclick = () => { store.set(THEME_KEY, b.dataset.theme); applyTheme(b.dataset.theme); render(); toast(b.dataset.theme === "light" ? "☀️ Mode clair" : b.dataset.theme === "dark" ? "🌙 Mode sombre" : "🌗 Automatique"); }));
      let color = me.color;
      $$("[data-color]", root).forEach((b) => (b.onclick = () => { color = b.dataset.color; $$("[data-color]", root).forEach((x) => x.classList.toggle("on", x === b)); }));
      $("#save-profile", root).onclick = async () => {
        const display_name = $("#name", root).value.trim() || me.display_name;
        await safe(() => api.updateProfile({ display_name, color }), "Profil enregistré");
        S.me = { ...S.me, display_name, color }; S.members = S.members.map((m) => (m.id === me.id ? S.me : m)); render();
      };
      $("#share", root)?.addEventListener("click", shareInvite);
      const setPhoto = async (photo) => { await safe(() => api.updateProfile({ photo }), photo ? "Photo enregistrée" : "Photo retirée"); S.me = { ...S.me, photo }; S.members = S.members.map((m) => (m.id === me.id ? S.me : m)); render(); };
      $("#photo-pick", root)?.addEventListener("click", async () => { const p = await pickPhoto(); if (p) setPhoto(p); });
      $("#photo-del", root)?.addEventListener("click", () => setPhoto(null));
      $("#install", root)?.addEventListener("click", async () => { deferredInstall.prompt(); deferredInstall = null; });
      $("#logout", root)?.addEventListener("click", async () => { if (confirm("Se déconnecter ?")) { await api.signOut(); store.del(CACHE); location.hash = ""; boot(); } });
      $("#switch", root)?.addEventListener("click", async () => { api.switchUser(); await start(); toast(`Tu es maintenant ${S.me.display_name}`); });
      $("#simoff", root)?.addEventListener("change", (e) => { api.setSimOffline(e.target.checked); toast(e.target.checked ? "📴 Réseau coupé (simulation) : continue à utiliser l'appli !" : "📶 Réseau revenu : envoi des modifications…"); });
      $("#reset", root)?.addEventListener("click", async () => { if (confirm("Remettre la démo à zéro ?")) { api.reset(); await start(); } });
    },
  };
}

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

/* ------------------------------------------------------------------ */
/* Démarrage                                                           */
/* ------------------------------------------------------------------ */
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstall = e; });

async function start() {
  S.cal.loaded = false; S.cal.link = null;
  S.me = await api.profile();
  S.household = await api.household();
  await loadAll();
  S.ready = true; // les données sont chargées : la fenêtre « Ma journée » peut s'ouvrir
  api.subscribe();
  api.registerProject?.();
  render();
  checkPush().then(() => route() === "accueil" && render());
  runAction();
}

/* v3.3 : actions directes (appui long sur l'icône, raccourcis iPhone) — ?a=rentre&m=10 */
function runAction() {
  const q = new URLSearchParams(location.search), a = q.get("a"); if (!a) return;
  const m = q.get("m");
  q.delete("a"); q.delete("m");
  history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
  const focus = (sel) => setTimeout(() => $(sel)?.focus(), 350);
  const today = startOfDay(new Date());
  if (a === "rentre") {
    if (m == null) return homeSheetEta();
    const n = Math.max(0, Math.min(180, parseInt(m, 10) || 0));
    const d = new Date(Date.now() + n * 60000);
    return sendQuick(n ? `Je rentre dans ${n} min, vers ${d.getHours()}h${pad(d.getMinutes())}` : "Je rentre maintenant", "🚗");
  }
  if (a === "course") { if (location.hash !== "#courses") location.hash = "courses"; return focus("#add-item"); }
  if (a === "event") return eventSheet(null);
  if (a === "ajout") return addSheet();
  if (a === "recap") { location.hash = "recap"; return; }
  if (a === "mot") { if (location.hash !== "#mots") location.hash = "mots"; return focus("#note"); }
  if ((a === "recupere" || a === "depose") && curKid()) return careSheet(curKid(), a, today, true);
  if (a === "recupere" || a === "depose") location.hash = "enfants";
}

async function boot() {
  try {
    if (!api) {
      api = withOffline(DEMO ? makeDemoBackend() : await makeSupabaseBackend());
      listeners.add(scheduleReload);
      window.addEventListener("hashchange", () => { closeSheet(); if (route() !== "recettes") S.recipeOpen = null; if (S.me && S.household) render(); });
      if (!api.demo) api.sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") authScreen(); });
    }
    const session = await api.session();
    if (!session) return authScreen(INVITE ? "signup" : "login");
    const prof = await api.profile();
    if (!prof || !prof.household_id) return onboardingScreen();
    await start();
  } catch (e) {
    console.error(e);
    const cache = store.get(CACHE, null);
    if (cache && api && !api.demo && cache.me) {
      Object.assign(S, cache); render(); toast("📴 Hors ligne : affichage des dernières données");
    } else {
      $("#app").innerHTML = `<div class="auth"><div class="logo">😕</div><h1>Oups</h1><div class="card"><p>${esc(navigator.onLine ? e.message : "Pas de connexion internet.")}</p><button class="btn" onclick="location.reload()">Réessayer</button></div></div>`;
    }
  }
}

// Rafraîchir quand on revient sur l'appli (au cas où le temps réel a décroché)
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.household) scheduleReload("all"); });
// Re-dessiner à minuit et chaque minute (tâches "en retard", heure du jour)
setInterval(() => { if (S.household && !$("#sheet-root").children.length && document.activeElement?.tagName !== "INPUT") render(); }, 60000);

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
window.NousDeux = { S, get api() { return api; }, dayRecapSheet }; // pratique pour déboguer
/* ------------------------------------------------------------------ */
/* v4.14 : « Quoi de neuf ? » après chaque mise à jour                  */
/* ------------------------------------------------------------------ */
// À chaque nouvelle version : ajouter une entrée EN HAUT de cette liste.
const CHANGELOG = [
  ["4.20.1", "12 déc.", ["☀️ Ma journée : la fenêtre attend maintenant que tes rendez-vous, tâches et courses soient chargés avant de s'ouvrir (avant, elle pouvait afficher « rien de prévu » à tort)."]],
  ["4.20.0", "9 déc.", ["🕒 Planning : tu peux maintenant modifier le planning de l'autre (ajouter, changer, supprimer un créneau, ou un changement exceptionnel). La personne concernée est prévenue."]],
  ["4.19.1", "8 déc.", ["Petite vérification technique, rien ne change pour vous."]],
  ["4.19.0", "7 déc.", ["Plus aucune phrase coupée : accueil, cartes Toi / Cécile, planning, récap, listes — les textes passent à la ligne au lieu de finir par « … »"]],
  ["4.18.2", "7 déc.", ["☀️ Fenêtre « Ma journée » refaite : en-tête, barre « qui est où » pour chacun, rendez-vous en frise, tâches et compteurs"]],
  ["4.18.1", "7 déc.", ["☀️ Nouvelle icône « Résumé du jour » sur l'accueil : rouvre la fenêtre de la journée quand tu veux"]],
  ["4.18.0", "7 déc.", ["☀️ Ma journée : à la première ouverture du jour, une petite fenêtre résume l'essentiel (planning, enfants, rendez-vous, tâches, courses, nuit)"]],
  ["4.17.0", "7 déc.", ["Planning : heures, résumé du jour et légende réalignés et espacés, plus rien ne se chevauche", "Planning : tu choisis la couleur d'un créneau (tous les créneaux du même nom la prennent)"]],
  ["4.16.2", "5 déc.", ["🛒 Courses : le bouton « ＋ » en haut crée une nouvelle liste (Supermarché, Pharmacie, Bricolage…) et toutes les listes restent visibles"]],
  ["4.16.1", "4 déc.", ["✏️ Listes : chaque élément se modifie avec le petit crayon", "🕒 Planning : les rendez-vous de l'agenda se placent à côté des créneaux, plus rien ne se superpose", "🎨 Les activités venues de l'agenda ont leur propre couleur (plus de rayures)"]],
  ["4.16.0", "3 déc.", ["🌙 Les nuits : qui se lève pour les enfants, dans le Planning (une nuit, certains jours, ou une nuit sur deux)", "Le récap du soir dit qui se lève cette nuit"]],
  ["4.15.2", "2 déc.", ["📱 iPhone : les fenêtres (nouvelle tâche, événement…) défilent correctement, même clavier ouvert", "👇 Glisse une fenêtre vers le bas pour la fermer"]],
  ["4.15.0", "2 déc.", ["📝 Les notes et le suivi s'affichent directement sous chaque tâche", "💬 Le bouton bulle sur une tâche ouvre tout le suivi et permet d'en ajouter sans ouvrir la fiche"]],
  ["4.14.0", "2 déc.", ["🆕 Cette fenêtre « Quoi de neuf ? » s'affiche après chaque mise à jour", "Elle reste disponible dans Réglages, tout en bas"]],
  ["4.13.0", "2 déc.", ["🎨 Les activités de Google Agenda (Orchestre le mercredi…) vont dans le Planning, plus dans les rendez-vous", "Touche l'événement pour choisir : Rendez-vous ou Activité, et pour qui"]],
  ["4.12.0", "1 déc.", ["✨ Ajout en une phrase : « dentiste jeudi 14h », « pain lait œufs », « appeler le garage demain »", "🔁 Relances automatiques des tâches « En attente » depuis 3 jours"]],
  ["4.11.0", "1 déc.", ["📂 Sortir une icône d'un dossier pour la mettre sur l'accueil (appui long, puis glisser)"]],
  ["4.10.0", "1 déc.", ["💬 Suivi des tâches : notes datées par l'un ou l'autre"]],
  ["4.9.0", "30 nov.", ["🎨 Couleur par nom d'événement : un « Violon » en orange = tous les « Violon » en orange"]],
  ["4.8.0", "30 nov.", ["📅 Calendrier façon Google Agenda : les événements écrits dans les cases"]],
  ["4.7.0", "30 nov.", ["👆 Balayer l'écran pour passer d'un onglet ou d'une page à l'autre"]],
  ["4.6.1", "30 nov.", ["👶 Planning : « Enfants seulement » pour déposer ou récupérer sans créer de créneau"]],
  ["4.6.0", "29 nov.", ["🔔 Être prévenu de tout ce que l'autre ajoute (réglable dans Notifications)"]],
  ["4.5.0", "29 nov.", ["📊 Récap de la semaine le dimanche soir"]],
];
const SEEN_KEY = "nousdeux-vu";
const verNum = (v) => String(v || "0").split(".").map(Number).reduce((a, x) => a * 1000 + (x || 0), 0);
function whatsNewSheet(since = null) {
  const list = since ? CHANGELOG.filter(([v]) => verNum(v) > verNum(since)).slice(0, 6) : CHANGELOG.slice(0, 10);
  if (!list.length) return;
  openSheet(`<h3>${since ? "✨ Quoi de neuf ?" : "📜 Les dernières nouveautés"}</h3>
    <p class="hint">${since ? `NousDeux vient de passer en version ${esc(APP_VERSION)}.` : `Version actuelle : ${esc(APP_VERSION)}`}</p>
    <div class="wn">${list.map(([v, d, items]) => `<div class="wn-v"><div class="wn-h"><b>Version ${esc(v)}</b><small>${esc(d)}</small></div><ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}</div>
    <button class="btn" type="button" id="wn-ok">${since ? "Super !" : "Fermer"}</button>`, (r) => { $("#wn-ok", r).onclick = closeSheet; });
}
function whatsNew(tries = 0) {
  if (DEMO) return;
  const seen = store.get(SEEN_KEY, null);
  if (seen === APP_VERSION) return;
  // pas pendant le chargement, ni par-dessus une fenêtre déjà ouverte
  if (!S.me || $("#sheet-root")?.children.length || document.visibilityState !== "visible") { if (tries < 40) setTimeout(() => whatsNew(tries + 1), 1500); return; }
  store.set(SEEN_KEY, APP_VERSION);
  whatsNewSheet(seen || "4.12.0");
}
setTimeout(whatsNew, 2500);

/* ------------------------------------------------------------------ */
/* v4.18 : « Ma journée » — récap à la première ouverture du jour      */
/* ------------------------------------------------------------------ */
const DAY_KEY = "nousdeux-jour";
function dayRecapSheet() {
  const now = new Date(), today = startOfDay(now), h = now.getHours(), nowM = h * 60 + now.getMinutes();
  const people = [S.me, ...(S.partner ? [S.partner] : [])];
  const who = (id) => (id === S.me.id ? "moi" : esc(personName(id)));
  const card = (key, title, body, href, right = "") => `<section class="dr-c"><header><span class="dr-i" style="background:${APP_COLORS[key] || "#8E8E93"}">${icon(ROUTE_ICON[key] || "dots", 16, 2.2)}</span><h4>${title}</h4>${right}${href ? `<a class="dr-go" href="#${href}" aria-label="Ouvrir">›</a>` : ""}</header>${body}</section>`;
  // ---- données
  const evs = allEvents().filter((e) => sameDay(e.start_at, today) && !isActivity(e)).sort((a, b) => Number(!!b.all_day) - Number(!!a.all_day) || a.start_at.localeCompare(b.start_at));
  const eod = new Date(today.getTime() + 864e5);
  const tk = S.tasks.filter((t) => !t.done && t.due_at && new Date(t.due_at) < eod && (!t.assignee_id || t.assignee_id === S.me.id)).sort((a, b) => a.due_at.localeCompare(b.due_at));
  const hl = (S.health_items || []).filter((x) => !x.done_date && x.due_date && dateFromYMD(x.due_date) <= today);
  const shop = (S.shopping_items || []).filter((i) => !i.checked).length;
  const msg = (S.love_notes || []).filter((n) => n.from_id !== S.me.id && !n.read_at).length;
  const next = evs.find((e) => !e.all_day && new Date(e.start_at) > now);
  const nw = nightWho(today);
  const out = [];
  // ---- qui est où : une barre de 6h à minuit par personne
  const hasPlan = (S.schedule_blocks || []).length || allEvents().some((e) => sameDay(e.start_at, today) && isActivity(e));
  if (hasPlan) {
    const A = 360, Z = 1440, pct = (m) => Math.max(0, Math.min(100, ((m - A) / (Z - A)) * 100));
    const rows = people.map((p) => {
      const aw = awayIntervals(p.id, today), sm = daySummary(p.id, today);
      const segs = aw.filter(([a, z]) => z > A).map(([a, z]) => `<i style="left:${pct(a)}%;width:${pct(z) - pct(a)}%;background:${esc(p.color)}"></i>`).join("");
      const pauses = aw.slice(0, -1).map((x, i) => [x[1], aw[i + 1][0]]).filter(([a, z]) => z - a >= 30);
      const line = sm.home ? "À la maison toute la journée" : `Part à <b>${minLabel(sm.part)}</b> · rentre à <b>${minLabel(sm.rentre)}</b>`;
      return `<div class="dr-p"><div class="dr-ph">${avatar(p, 24)}<b>${p.id === S.me.id ? "Moi" : esc(p.display_name)}</b><span class="dr-pt">${line}</span></div>
        <div class="dr-bar">${segs}${nowM >= A ? `<u style="left:${pct(nowM)}%"></u>` : ""}</div>${pauses.length ? `<small class="dr-pause">Repasse à la maison ${pauses.map(([a, z]) => `${minLabel(a)}–${minLabel(z)}`).join(", ")}</small>` : ""}</div>`;
    }).join("");
    out.push(card("planning", "Qui est où", `${rows}<div class="dr-ax"><span>6h</span><span>12h</span><span>18h</span><span>24h</span></div>`, "planning"));
  }
  // ---- enfants
  const kd = kids().map((k) => { const dep = careFor(k, today, "depose"), rec = careFor(k, today, "recupere");
    if (!dep && !rec) return "";
    const pill = (c, ic, lab) => c ? `<span class="dr-k"><em>${ic} ${lab}</em><b>${minLabel(c.time_min)}</b><span>${who(c.who)}</span></span>` : "";
    return `<div class="dr-kid">${kidAv(k)}<b>${esc(k.name)}</b><div class="dr-kp">${pill(dep, "🎒", "Dépose")}${pill(rec, "🚗", "Récupère")}</div></div>`; }).filter(Boolean);
  if (kd.length) out.push(card("enfants", "Enfants", kd.join(""), "enfants"));
  // ---- rendez-vous : frise avec l'heure à gauche
  if (evs.length) out.push(card("agenda", "Rendez-vous", `<ul class="dr-tl">${evs.slice(0, 5).map((e) => {
    const d = new Date(e.start_at), past = !e.all_day && (e.end_at ? new Date(e.end_at) : new Date(d.getTime() + 36e5)) < now, isNext = e === next;
    return `<li class="${past ? "past" : ""} ${isNext ? "next" : ""}"><time>${e.all_day ? "Journée" : hm(d)}</time><span style="--c:${esc(evColor(e))}"></span><div><b>${esc(e.title)}</b>${e.owner_id && e.owner_id !== S.me.id ? `<small>${esc(personName(e.owner_id))}</small>` : ""}${e.location ? `<small>📍 ${esc(e.location)}</small>` : ""}</div>${isNext ? '<em>Prochain</em>' : ""}</li>`; }).join("")}</ul>${evs.length > 5 ? `<p class="dr-more">+ ${evs.length - 5} autre${evs.length > 6 ? "s" : ""}</p>` : ""}`, "agenda"));
  // ---- tâches
  if (tk.length) out.push(card("taches", "Tâches", `<ul class="dr-tasks">${tk.slice(0, 4).map((t) => `<li><i></i><span>${esc(t.title)}</span>${new Date(t.due_at) < today ? "<em>en retard</em>" : ""}</li>`).join("")}</ul>${tk.length > 4 ? `<p class="dr-more">+ ${tk.length - 4} autre${tk.length > 5 ? "s" : ""}</p>` : ""}`, "taches", `<span class="dr-n">${tk.length}</span>`));
  // ---- compteurs : courses, messages, santé
  const tiles = [shop && ["courses", "courses", shop, "à acheter"], msg && ["mots", "mots", msg, msg > 1 ? "messages à lire" : "message à lire"], hl.length && ["sante", "sante", hl.length, "santé à faire"]].filter(Boolean);
  if (tiles.length) out.push(`<div class="dr-tiles t${tiles.length}">${tiles.map(([k, href, n, l]) => `<a href="#${href}" style="--c:${APP_COLORS[k]}"><span class="dr-i" style="background:${APP_COLORS[k]}">${icon(ROUTE_ICON[k], 16, 2.2)}</span><b>${n}</b><small>${l}</small></a>`).join("")}</div>`);
  if (nw) out.push(`<a class="dr-night" href="#planning"><span>🌙</span><div><small>Cette nuit</small><b>${nw === S.me.id ? "C'est toi qui te lèves" : esc(personName(nw)) + " se lève"}</b></div></a>`);
  // ---- en-tête
  const hello = h < 6 ? "Bonne nuit" : h < 18 ? "Bonjour" : "Bonsoir";
  const chips = [evs.length && `${evs.length} rendez-vous`, tk.length && `${tk.length} tâche${tk.length > 1 ? "s" : ""}`, shop && `${shop} course${shop > 1 ? "s" : ""}`].filter(Boolean);
  openSheet(`<div class="dr-hero"><div class="dr-hi"><small>${esc(fmtDay.format(today).replace(/^./, (c) => c.toUpperCase()))}</small><h3>${hello} ${esc(S.me.display_name || "")}</h3>
      ${next ? `<p>Prochain rendez-vous à <b>${hm(new Date(next.start_at))}</b> · ${esc(next.title)}</p>` : `<p>${chips.length ? "Voilà ta journée" : "Journée tranquille 🌿"}</p>`}</div>
      <div class="dr-av">${people.map((p) => avatar(p, 34)).join("")}</div>
      ${chips.length ? `<div class="dr-chips">${chips.map((c) => `<span>${c}</span>`).join("")}</div>` : ""}</div>
    <div class="dr">${out.join("") || `<div class="empty">Rien de prévu aujourd'hui.</div>`}</div>
    <button class="btn" type="button" id="dr-ok">C'est parti</button>`, (r) => {
    $("#dr-ok", r).onclick = closeSheet;
    $$("a[href^='#']", r).forEach((a) => (a.onclick = () => closeSheet()));
  });
}
function dayRecap(tries = 0) {
  if (DEMO) return;
  const k = ymd(new Date());
  if (store.get(DAY_KEY, null) === k) return;
  if (!S.me || !S.ready || $("#sheet-root")?.children.length || document.visibilityState !== "visible") { if (tries < 40) setTimeout(() => dayRecap(tries + 1), 1500); return; }
  store.set(DAY_KEY, k);
  dayRecapSheet();
}
setTimeout(dayRecap, 1800);
// la fenêtre se rouvre aussi au retour dans l'appli le lendemain (appli restée en mémoire)
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") setTimeout(dayRecap, 600); });
/* ------------------------------------------------------------------ */
/* Mise à jour automatique sur les deux téléphones                     */
/* ------------------------------------------------------------------ */
// Quand une nouvelle version est envoyée sur GitHub, chaque téléphone la
// détecte (à l'ouverture, au retour dans l'appli, et toutes les 30 min)
// et se recharge tout seul, au bon moment.
const APP_VERSION = "4.20.1";
let updateReady = false;
async function checkUpdate() {
  if (DEMO || !location.protocol.startsWith("http")) return;
  try {
    const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return;
    const { version } = await r.json();
    if (version && version !== APP_VERSION) { updateReady = version; applyUpdate(); }
  } catch { /* pas de réseau : on réessaiera */ }
}
function applyUpdate() {
  if (!updateReady) return;
  // jamais pendant qu'on écrit ou qu'une fenêtre est ouverte
  const busy = $("#sheet-root")?.children.length || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
  if (busy || document.visibilityState !== "visible") return;
  const tried = sessionStorage.getItem("nd-update-tried");
  if (tried === updateReady) return; // une seule tentative par version
  sessionStorage.setItem("nd-update-tried", updateReady);
  toast("✨ NousDeux se met à jour…", "", 1500);
  setTimeout(async () => {
    try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch { /* rien */ }
    location.reload();
  }, 1200);
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { applyUpdate(); checkUpdate(); } });
document.addEventListener("focusout", () => setTimeout(applyUpdate, 300));
setInterval(checkUpdate, 30 * 60 * 1000);
setTimeout(checkUpdate, 3000);

boot();
})();
