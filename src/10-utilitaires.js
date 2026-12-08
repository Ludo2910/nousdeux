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

