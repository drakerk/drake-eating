/* Kitchen — recipes, grocery list, macros, fasting.
   All data lives on this device (localStorage). Optional Anthropic API key
   powers link/screenshot import, restaurant lookups and macro estimates. */
(() => {
'use strict';

// ---------- storage ----------
const KEY = 'kitchen.v1';
const defaults = () => ({
  recipes: [],
  log: {},          // 'YYYY-MM-DD' -> [entry]
  weights: [],      // [{d:'YYYY-MM-DD', lb}]
  plan: {},         // 'YYYY-MM-DD' -> [{id, recipeId}]
  list: [],         // [{id, name, qty, unit, aisle, done, from:[]}]
  fast: { mode: 'eating', since: null },
  settings: {
    apiKey: '', model: 'claude-sonnet-5-5',
    targets: { cal: 1950, p: 165, c: 175, f: 65, fiber: 30 },
    profile: { birthday: '1992-12-06', heightIn: 69, startWeight: 187, goalWeight: 165, activity: 1.375, pace: 1 },
    fastHours: 18, gf: true, showNet: true, usdaKey: '', proxy: '',
  },
});
let db;
try { db = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); }
catch { db = defaults(); }
db.settings = Object.assign(defaults().settings, db.settings || {});
db.settings.targets = Object.assign(defaults().settings.targets, db.settings.targets || {});
db.settings.profile = Object.assign(defaults().settings.profile, db.settings.profile || {});
db.weights ||= [];
if ((db.migr || 0) < 2) { // one-time: swap the original placeholder targets for Drake's plan
  const t = db.settings.targets;
  if (+t.cal === 2000 && +t.p === 150 && +t.c === 150 && +t.f === 70) Object.assign(t, { cal: 1950, p: 165, c: 175, f: 65 });
  if (t.fiber == null) t.fiber = 30;
  db.migr = 2;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {}
}
// Your own recipe photos live under a separate key so the main save stays small.
const PKEY = 'kitchen.photos.v1';
let photos = {};
try { photos = JSON.parse(localStorage.getItem(PKEY) || '{}'); } catch { photos = {}; }
const savePhotos = () => { try { localStorage.setItem(PKEY, JSON.stringify(photos)); return true; } catch { toast('Phone storage is full — remove a photo or two'); return false; } };
// Preview photos for recipes that came from websites (the site's own image, shown by link)
const SOURCE_IMAGES = {
  'graziamagazine.com/articles/gigi-hadid-spicy-vodka-pasta-recipe': 'https://graziamagazine.com/wp-content/uploads/2020/04/Bella-Gigi-Hadid-pasta-z-Cropped.jpg',
  'gimmesomeoven.com/fried-rice-recipe': 'https://www.gimmesomeoven.com/wp-content/uploads/2017/07/How-To-Make-Fried-Rice-Recipe-2-1.jpg',
  'thecookingguy.com/recipes/butter-chicken-baked-potatoes': 'https://cdn.prod.website-files.com/657a7aac36df076237527e36/6b01efa40a261db014e7c662_butter-chicken-potato-landscape.jpg',
  'thecookingguy.com/recipes/san-diego-beer-battered-fish-tacos': 'https://cdn.prod.website-files.com/657a7aac36df076237527e36/6ac515c161737ae9e25eac84_Four%20fish%20tacos%20on%20warm%20wood.png',
  'thecookingguy.com/recipes/slow-cooker-braised-beef-over-creamy-polenta': 'https://cdn.prod.website-files.com/657a7aac36df076237527e36/6ac01ac446cbecfc06f064ef_beefandpolenta_youtube_recipe_4.jpg',
  'thecookingguy.com/recipes/drunken-spaghetti-with-sausage-meatballs': 'https://cdn.prod.website-files.com/657a7aac36df076237527e36/6acc4d0dd5d0de779703d8fb_winepasta_youtube_recipe_2.jpeg',
  'thecookingguy.com/recipes/smoked-pork-belly-tacos': 'https://cdn.prod.website-files.com/657a7aac36df076237527e36/6a91af4be732601f0fa3feeb_Screenshot%202026-08-28%20at%208.52.53%E2%80%AFAM.jpeg',
  'thecookingguy.com/recipes/the-wings-of-summer': 'https://cdn.prod.website-files.com/657a7aac36df076237527e36/6a6cbffc40c5b457125c2902_thewingsofthesummer_youtube_recipe_1%20(1).jpg',
  'thecookingguy.com/recipes/creamy-kewpie-nori-pasta': 'https://cdn.prod.website-files.com/657a7aac36df076237527e36/6a568b964568d33088ab3b21_ChatGPT%20Image%20Jul%2014%2C%202026%2C%2012_18_10%20PM.jpg',
  'thecookingguy.com/recipes/fire-chicken-burrito': 'https://cdn.prod.website-files.com/657a7aac36df076237527e36/6a1f7b488b3d8badf59b574f_firechickenburrito_youtube_1.jpg',
  'thecookingguy.com/recipes/honey-garlic-bacon-wrapped-chicken': 'https://cdn.prod.website-files.com/657a7aac36df076237527e36/6a1199a60eca617cac07b557_Screenshot%202026-05-23%20at%209.10.16%E2%80%AFPM.jpg',
};
const srcKey = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, '');
// Free CC0 stock photos (wordpress.org Photo Directory) for recipes with no photo of their own
const STOCK = {
  hardTaco: 'https://pd.w.org/2026/10/5566aceb7cc96f915.19559972-1536x1152.jpg',
  burrito: 'https://pd.w.org/2026/04/59369ce0a23cb3b04.41824266-1536x2048.jpg',
  wrap: 'https://pd.w.org/2026/01/216967b3639ae326.63206282-1013x1536.jpeg',
  streetTaco: 'https://pd.w.org/2026/11/4156b03d103665094.59593862-1536x1152.jpeg',
  greenSalsa: 'https://pd.w.org/2026/08/5316a6fef1d3a7e63.48737516-1536x2048.jpeg',
  redSalsa: 'https://pd.w.org/2026/05/7976a088a09f3cb58.23143889-1190x1536.jpeg',
  friedRice: 'https://pd.w.org/2026/08/9396a88d92eb105b4.82939892-1536x864.jpeg',
  friedRice2: 'https://pd.w.org/2026/06/9886a2271d158a9f3.97140925-1536x2048.jpeg',
  chickenRice: 'https://pd.w.org/2026/09/8756abd5aa553cda3.92979071-1153x2048.jpg',
  tikka: 'https://pd.w.org/2026/03/8369c4ba635b52f2.33735161-1536x1152.jpg',
  curryRice: 'https://pd.w.org/2026/11/6406ae8d961994903.18091014-1536x864.jpg',
  creamyCurry: 'https://pd.w.org/2026/07/6076a663a9150e002.47036294-1536x1152.jpeg',
  burritoBowl: 'https://pd.w.org/2026/08/7136a7260e1e703b5.43879546-1536x2048.jpg',
  beefRice: 'https://pd.w.org/2026/10/1666ad117aab37555.49338911-1347x1536.jpg',
  roast: 'https://pd.w.org/2026/06/7666a28fb2a8910b6.28085173-1536x1024.jpg',
  steakMash: 'https://pd.w.org/2026/11/4396b04da082721f6.28691128-1536x1152.jpeg',
  mash: 'https://pd.w.org/2025/02/2367b47609c39459.90792577-1536x2048.jpeg',
  chickenPotato: 'https://pd.w.org/2026/11/3776b03cfab2040b8.89225242-1536x864.jpeg',
  chickenRiceBake: 'https://pd.w.org/2026/11/9206aed540ed969b1.10035906-1536x2048.jpg',
  pasta: 'https://pd.w.org/2026/08/8316a6e6ebf765da3.22444344-1536x2048.jpg',
  creamySoup: 'https://pd.w.org/2026/11/6156b0c74cb121679.56808456-1536x2048.jpeg',
  tomatoSoup: 'https://pd.w.org/2026/11/2836aff94866b9b68.23269073-1536x1152.jpeg',
  cabbage: 'https://pd.w.org/2026/05/106a11a73e7ef0f6.06432593-1536x2048.jpeg',
  eggRoll: 'https://pd.w.org/2026/06/1386a2673ccc8cf96.85423670-1536x2048.jpeg',
  beans: 'https://pd.w.org/2026/07/4186a5710aa7f7d88.73646540-1438x1536.jpg',
};
const TITLE_IMAGES = {
  'high-protein air fryer chicken fried rice': STOCK.friedRice,
  'high-protein chicken fried rice bowl': STOCK.friedRice2,
  'air fryer chicken fajita bowls': STOCK.burritoBowl,
  'hot honey garlic chicken & broccoli': STOCK.chickenRice,
  'crockpot chicken tikka masala': STOCK.tikka,
  'dirty cabbage': STOCK.cabbage,
  'braised chuck roast with leeks': STOCK.roast,
  'roasted garlic parmesan chicken & rice bake': STOCK.chickenRiceBake,
  'creamy chipotle steak & potatoes': STOCK.steakMash,
  'brothy beef bowls': STOCK.beefRice,
  'garlic mashed potatoes': STOCK.mash,
  'bang bang egg roll in a bowl': STOCK.eggRoll,
  'creamy garlic cheesy chicken & potatoes': STOCK.chickenPotato,
  'in-n-out style smash tacos': STOCK.hardTaco,
  'salsa taquera': STOCK.redSalsa,
  'texas-style green sauce': STOCK.streetTaco,
  'caramelised onion chicken pasta (one pan)': STOCK.pasta,
  'high-protein beef burritos': STOCK.burrito,
  'cheesy gordita crunch bowls': STOCK.hardTaco,
  'steak & potato freezer burritos': STOCK.burrito,
  'jalapeño popper chicken wraps': STOCK.wrap,
  '20-minute honey garlic chicken': STOCK.chickenRice,
  'lighter thai red curry chicken': STOCK.creamyCurry,
  'chicken al pastor (freezer prep)': STOCK.streetTaco,
  'slow cooker honey teriyaki chicken & rice bowls': STOCK.chickenRice,
  'chipotle chicken bacon rolls': STOCK.wrap,
  'taco bell-style grilled cheese burritos': STOCK.greenSalsa,
  'slow cooker japanese chicken curry': STOCK.curryRice,
  'crockpot lasagna soup': STOCK.tomatoSoup,
  'slow cooker chicken alfredo tortellini soup': STOCK.creamySoup,
  'kind of green salsa': STOCK.greenSalsa,
  'steak & queso street corn bowl': STOCK.burritoBowl,
};
const KEYWORD_IMAGES = [
  [/red beans/i, STOCK.beans],
  [/fried rice/i, STOCK.friedRice],
  [/tikka|masala|butter chicken/i, STOCK.tikka],
  [/curry/i, STOCK.curryRice],
  [/soup|stew|chili/i, STOCK.creamySoup],
  [/salsa verde|green salsa|green sauce/i, STOCK.greenSalsa],
  [/salsa/i, STOCK.redSalsa],
  [/burrito/i, STOCK.burrito],
  [/wrap|roll-up|quesadilla/i, STOCK.wrap],
  [/taco/i, STOCK.hardTaco],
  [/mashed|potato/i, STOCK.mash],
  [/pasta|spaghetti|penne|tortellini|noodle|mac/i, STOCK.pasta],
  [/cabbage|egg roll/i, STOCK.cabbage],
  [/roast|pot roast|brisket/i, STOCK.roast],
  [/steak/i, STOCK.steakMash],
  [/bowl/i, STOCK.burritoBowl],
  [/rice/i, STOCK.chickenRice],
];
const stockImg = (r) => { const t = String(r.title || '').toLowerCase().trim(); if (TITLE_IMAGES[t]) return TITLE_IMAGES[t]; const hit = KEYWORD_IMAGES.find(([re]) => re.test(t)); return hit ? hit[1] : ''; };
const imgOf = (r) => photos[r.id] || r.image || SOURCE_IMAGES[srcKey(r.source)] || stockImg(r);
const safeUrl = (u) => (/^(https:\/\/|data:image\/)/.test(u) ? u.replace(/"/g, '%22') : '');
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('Storage is full — export a backup'); } };

// ---------- utils ----------
const $ = (s, el = document) => el.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r0 = (n) => Math.round(+n || 0);
const r1 = (n) => Math.round((+n || 0) * 10) / 10;
const dkey = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const today = () => dkey(new Date());
const addDays = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return dkey(d); };
const fmtDay = (k, opts = { weekday: 'long', month: 'short', day: 'numeric' }) => new Date(k + 'T12:00:00').toLocaleDateString(undefined, opts);
const hasKey = () => !!db.settings.apiKey;
const ageOf = (bd) => { const b = new Date(bd + 'T12:00:00'), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--; return a; };
const latestWeight = () => { const w = db.weights.slice().sort((a, b) => a.d.localeCompare(b.d)); return w.length ? w[w.length - 1].lb : +db.settings.profile.startWeight; };
const avgWeight = () => { const cut = addDays(today(), -6), w = db.weights.filter((x) => x.d >= cut); return w.length ? w.reduce((a, x) => a + x.lb, 0) / w.length : null; };
const rnd = (n, k) => Math.round(n / k) * k;
function calcTargets(P = db.settings.profile, lb = latestWeight()) {
  const kg = lb * 0.4536, cm = P.heightIn * 2.54, age = ageOf(P.birthday);
  const bmr = 10 * kg + 6.25 * cm - 5 * age + 5; // Mifflin-St Jeor (male)
  const tdee = bmr * +P.activity;
  const cal = rnd(Math.max(1500, tdee - 500 * +P.pace), 50);
  const p = rnd(+P.goalWeight, 5), f = rnd(+P.goalWeight * 0.4, 5);
  const c = Math.max(50, rnd((cal - p * 4 - f * 9) / 4, 5));
  return { cal, p, c, f, fiber: 30, tdee: Math.round(tdee), age };
}

let toastT;
let toastAct = null;
function toast(msg, action) {
  const t = $('#toast'); toastAct = action || null;
  t.innerHTML = esc(msg) + (action ? ` <button class="toast-act" onclick="K.toastAct()">${esc(action.label)}</button>` : '');
  t.classList.toggle('has-act', !!action); t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; toastAct = null; }, action ? 5000 : 2200);
}

// quantities
const FR = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125, '⅜': .375, '⅝': .625, '⅞': .875 };
function parseQty(s) {
  if (s == null) return null;
  if (typeof s === 'number') return s;
  s = String(s).trim().replace(/(\d)([½¼¾⅓⅔⅛⅜⅝⅞])/g, '$1 $2');
  if (!s) return null;
  s = s.split(/\s*(?:-|–|to)\s*/)[0];
  let total = 0, any = false;
  for (const part of s.split(/\s+/)) {
    if (FR[part] != null) { total += FR[part]; any = true; }
    else if (/^\d+\/\d+$/.test(part)) { const [a, b] = part.split('/'); total += +a / +b; any = true; }
    else if (/^\d*\.?\d+$/.test(part)) { total += parseFloat(part); any = true; }
  }
  return any ? total : null;
}
function fmtQty(n) {
  if (n == null || n === '') return '';
  if (typeof n !== 'number') return String(n);
  const w = Math.floor(n), f = n - w;
  const map = [[0, ''], [.125, '⅛'], [.25, '¼'], [1 / 3, '⅓'], [.375, '⅜'], [.5, '½'], [.625, '⅝'], [2 / 3, '⅔'], [.75, '¾'], [.875, '⅞'], [1, '']];
  let best = map[0], bd = 1;
  for (const m of map) { const d = Math.abs(f - m[0]); if (d < bd) { bd = d; best = m; } }
  if (bd > .04) return String(r1(n));
  const whole = best[0] === 1 ? w + 1 : w;
  return (whole ? whole : '') + (best[1] ? (whole ? ' ' : '') + best[1] : '') || '0';
}
const UNITS = {
  cup: 'cup', cups: 'cup', c: 'cup', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tbs: 'tbsp', T: 'tbsp',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', t: 'tsp', oz: 'oz', ounce: 'oz', ounces: 'oz', lb: 'lb', lbs: 'lb',
  pound: 'lb', pounds: 'lb', g: 'g', gram: 'g', grams: 'g', kg: 'kg', ml: 'ml', l: 'l', liter: 'l', clove: 'clove',
  cloves: 'clove', can: 'can', cans: 'can', pinch: 'pinch', dash: 'dash', slice: 'slice', slices: 'slice',
  gallon: 'gallon', gallons: 'gallon', gal: 'gallon', quart: 'quart', quarts: 'quart', qt: 'quart', dozen: 'dozen', doz: 'dozen', box: 'box', boxes: 'box', bottle: 'bottle', bottles: 'bottle', package: 'pkg', pkg: 'pkg', bunch: 'bunch', head: 'head', stick: 'stick', sticks: 'stick', jar: 'jar', bag: 'bag',
};
// ---------- US units: grams/kilos → oz/lb, ml/liters → tsp/tbsp/cups ----------
const roundTo = (n, step) => Math.max(step, Math.round(n / step) * step);
function usAmount(qty, unit) {
  const u = String(unit || '').toLowerCase();
  if (typeof qty !== 'number' || !isFinite(qty)) return null;
  let g = null, ml = null;
  if (u === 'g' || u === 'gram' || u === 'grams') g = qty;
  else if (u === 'kg') g = qty * 1000;
  else if (u === 'ml') ml = qty;
  else if (u === 'l' || u === 'liter' || u === 'liters' || u === 'litre') ml = qty * 1000;
  else return null;
  if (g != null) {
    if (g < 14) { const tsp = roundTo(g / 5, 0.25); return tsp >= 3 ? { qty: roundTo(tsp / 3, 0.5), unit: 'tbsp' } : { qty: tsp, unit: 'tsp' }; } // tiny amounts read better as spoons (≈5 g per tsp)
    const oz = g / 28.35;
    if (oz >= 15.5) return { qty: roundTo(oz / 16, 0.05), unit: 'lb' };
    return { qty: roundTo(oz, oz < 4 ? 0.25 : 0.5), unit: 'oz' };
  }
  if (ml < 14) return { qty: roundTo(ml / 4.93, 0.25), unit: 'tsp' };
  if (ml < 59) return { qty: roundTo(ml / 14.79, 0.5), unit: 'tbsp' };
  return { qty: roundTo(ml / 236.6, 0.125), unit: 'cup' };
}
// Converts "150 g" / "750 ml" inside text, but leaves nutrition grams ("33g protein") alone.
const METRIC_RX = /(\d+(?:\.\d+)?)\s?(kg|grams?|g|ml|mL|liters?|litres?|L)\b(?!\s*(?:of\s+)?(?:protein|carbs?|net|fat|fiber|fibre|sugars?|sodium))/g;
const usText = (t) => typeof t !== 'string' ? t : t.replace(METRIC_RX, (m, n, u) => { const a = usAmount(+n, u); return a ? `${fmtQty(a.qty)} ${a.unit}` : m; });
function usIng(i) {
  if (!i) return i;
  const a = usAmount(typeof i.qty === 'number' ? i.qty : parseFloat(i.qty), i.unit);
  const out = { ...i, name: usText(i.name || '') };
  if (a) { out.qty = a.qty; out.unit = a.unit; }
  return out;
}
function usRecipe(r) {
  if (!r) return r;
  r.ingredients = (r.ingredients || []).map(usIng);
  r.steps = (r.steps || []).map(usText);
  if (r.notes) r.notes = usText(r.notes);
  if (r.macroNote) r.macroNote = usText(r.macroNote);
  return r;
}
if ((db.migr || 0) < 3) { // one-time: switch saved recipes and the grocery list to US units
  db.recipes = (db.recipes || []).map(usRecipe);
  db.list = (db.list || []).map(usIng);
  db.migr = 3;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {}
}

function parseIngLine(line) {
  line = line.replace(/^[-•*\s]+/, '').trim();
  if (!line) return null;
  const m = line.match(/^([\d½¼¾⅓⅔⅛⅜⅝⅞][\d\s\/.½¼¾⅓⅔⅛⅜⅝⅞\-–]*)?\s*([A-Za-z]+\.?)?\s*(.*)$/);
  let qty = null, unit = '', name = line;
  if (m && m[1]) {
    qty = parseQty(m[1]);
    const u = (m[2] || '').replace('.', '');
    if (u && (UNITS[u] || UNITS[u.toLowerCase()])) { unit = UNITS[u] || UNITS[u.toLowerCase()]; name = m[3]; }
    else name = ((m[2] || '') + ' ' + (m[3] || '')).trim();
  }
  name = name.replace(/^of\s+/i, '').trim();
  return { qty, unit, name, aisle: guessAisle(name), gluten: glutenCheck(name) };
}
const PLURAL = { cup: 'cups', clove: 'cloves', can: 'cans', slice: 'slices', stick: 'sticks', head: 'heads', bunch: 'bunches', jar: 'jars', bag: 'bags' };
const unitLabel = (u, q) => (q != null && q > 1 && PLURAL[u]) ? PLURAL[u] : (u || '');
const ingText = (i, mult = 1) => { const q = i.qty != null ? i.qty * mult : null; return [fmtQty(q), unitLabel(i.unit, q), i.name].filter(Boolean).join(' '); };

// gluten
const GF_SAFE = /(gluten[- ]?free|\bgf\b|almond flour|coconut flour|rice flour|tapioca|cassava|arrowroot|corn ?starch|corn tortilla|tamari|coconut aminos|potato starch|chickpea flour|buckwheat|quinoa|rice noodle|rice paper)/i;
const GF_YES = /(wheat|\bflour\b|bread|breadcrumb|panko|pasta|spaghetti|penne|macaroni|fettuccine|linguine|lasagna|noodle|couscous|barley|\brye\b|bulgur|farro|spelt|semolina|seitan|malt|\bbeer\b|cracker|croissant|bagel|\bbun\b|buns\b|tortilla|pita|naan|biscuit|pie crust|puff pastry|phyllo|orzo|soy sauce|teriyaki|hoisin|cake|cookie|graham|stuffing|croutons?|wonton|dumpling|udon|ramen)/i;
const GF_MAYBE = /(\boats?\b|oatmeal|granola|broth|stock|bouillon|worcestershire|seasoning mix|taco seasoning|gravy|sausage|meatball|imitation crab|soup mix|cream of|salad dressing|bbq sauce|barbecue sauce|marinade|chocolate chips|candy|licorice|cereal)/i;
function glutenCheck(name) {
  if (!name) return 'no';
  if (GF_SAFE.test(name)) return 'no';
  if (GF_YES.test(name)) return 'yes';
  if (GF_MAYBE.test(name)) return 'maybe';
  return 'no';
}
function recipeGF(r) {
  const g = (r.ingredients || []).map((i) => i.gluten || glutenCheck(i.name));
  if (g.includes('yes')) return 'contains';
  if (g.includes('maybe')) return 'check';
  return 'gf';
}
const gfChip = (r) => {
  if (!db.settings.gf) return '';
  const s = recipeGF(r);
  return s === 'gf' ? '<span class="chip gf">Gluten-free</span>' : s === 'check' ? '<span class="chip warn">Check labels</span>' : '<span class="chip warn">Has gluten</span>';
};

// aisles
// Store-walk order. Rules are checked top to bottom; the first match wins.
const AISLES = ['Produce', 'Bakery', 'Meat & Seafood', 'Deli & Refrigerated', 'Dairy & Eggs', 'Frozen', 'Pantry', 'Canned & Jarred', 'Spices', 'Snacks', 'Drinks', 'Health & Beauty', 'Household', 'Other'];
const AISLE_RX = [
  ['Frozen', /\b(frozen|ice cream|popsicles?|frozen fruit|tater tots|hash browns?|pizza rolls?)\b/i],
  ['Household', /\b(paper towels?|toilet paper|trash bags?|garbage bags?|dish soap|dishwasher|detergent|laundry|aluminum foil|tin foil|plastic wrap|parchment|zip ?lock|ziploc|sandwich bags|freezer bags|sponges?|cleaner|bleach|napkins|paper plates|light ?bulbs?|batteries)\b/i],
  ['Health & Beauty', /\b(protein powder|whey|creatine|vitamins?|supplements?|fish oil|electrolytes?|toothpaste|toothbrush|deodorant|shampoo|conditioner|body wash|lotion|razors?|floss|ibuprofen|tylenol|advil|band-?aids?|sunscreen)\b/i],
  ['Spices', /\b(salt|black pepper|peppercorns?|paprika|cumin|chili powder|chilli powder|oregano|cinnamon|nutmeg|turmeric|curry powder|cayenne|garlic powder|onion powder|seasoning|bay lea(f|ves)|spices?|vanilla extract|extract|red pepper flakes|chilli flakes|chili flakes|italian herbs|mixed herbs|dried (basil|thyme|rosemary|parsley|dill|oregano)|garam masala|coriander|ground ginger|bouillon|rub)\b/i],
  ['Snacks', /\b(chips|tortilla chips|tortilla strips|crackers|pretzels|popcorn|jerky|protein bars?|granola bars?|rice cakes|trail mix|nuts|almonds|cashews|pecans|walnuts|pistachios|peanuts|cookies|candy|chocolate bar)\b/i],
  ['Drinks', /\b(juice|soda|pop|coke|diet coke|sprite|pepsi|coffee|cold brew|tea|wine|beer|seltzer|sparkling water|la croix|water bottles?|bottled water|energy drinks?|celsius|gatorade|kombucha)\b/i],
  ['Canned & Jarred', /\b(broth|stock|tomato paste|tomato sauce|crushed tomato(es)?|diced tomato(es)?|canned|can of|rotel|black beans|pinto beans|kidney beans|chickpeas|refried beans|salsa|pickles?|olives|coconut milk|chipotle peppers? in adobo|sun-?dried tomato(es)?|bamboo shoots|roasted red peppers|artichoke)\b/i],
  ['Deli & Refrigerated', /\b(deli|rotisserie|lunch ?meat|sliced turkey|hummus|guacamole|kimchi|tofu|tempeh|fresh pasta|tortellini|refrigerated dough|pizza dough|egg roll wrappers|wonton wrappers)\b/i],
  ['Dairy & Eggs', /\b(milk|fairlife|cream cheese|heavy cream|whipping cream|half and half|half-and-half|sour cream|butter(?! ?milk biscuits)|ghee|cheese|cheddar|parmesan|mozzarella|feta|ricotta|provolone|pepper jack|velveeta|american cheese|string cheese|cottage cheese|yogurt|greek yogurt|kefir|eggs?|egg whites|creamer)\b/i],
  ['Meat & Seafood', /\b(chicken|beef|steak|sirloin|chuck|brisket|ground (beef|turkey|pork|chicken)|pork|bacon|sausages?|turkey|lamb|veal|ham|prosciutto|chorizo|ribs|salmon|shrimp|tuna steak|cod|fish|tilapia|mahi|halibut|scallops?|crab|lobster|meatballs?|hot dogs?|bratwurst)\b/i],
  ['Bakery', /\b(bread|buns?|rolls?|bagels?|tortillas?|wraps?|pitas?|naan|croissants?|english muffins?|muffins?|baguette|sourdough|brioche|flatbread)\b/i],
  ['Produce', /\b(lettuce|romaine|spinach|kale|arugula|spring mix|salad mix|coleslaw mix|slaw|tomato(es)?|onions?|garlic|shallots?|potato(es)?|yukon|russet|carrots?|celery|bell peppers?|peppers?|jalape[nñ]os?|habaneros?|serranos?|poblanos?|cucumbers?|zucchini|squash|broccoli|cauliflower|cabbage|mushrooms?|avocados?|lemons?|limes?|oranges?|apples?|bananas?|berries|strawberries|blueberries|raspberries|grapes|mango(es)?|pineapple|cilantro|parsley|basil|mint|dill|rosemary|thyme|ginger|scallions?|green onions?|leeks?|asparagus|green beans|corn|herbs?|fruit|sweet potato(es)?|radish(es)?|beets?|pears?|peach(es)?|chives|bok choy|brussels sprouts|eggplant|watermelon|melon|kiwi|cherries|plantains?)\b/i],
  ['Pantry', /\b(flour|sugar|brown sugar|oil|olive oil|vinegar|rice|pasta|spaghetti|noodles?|oats|oatmeal|quinoa|couscous|honey|syrup|maple syrup|sauce|soy sauce|tamari|aminos|mustard|ketchup|mayo|mayonnaise|kewpie|sriracha|hot sauce|chili crisp|gochujang|miso|peanut butter|almond butter|jelly|jam|baking|yeast|cornstarch|cocoa|chocolate chips|lentils|beans|stevia|monk fruit|sweetener|breadcrumbs|panko|cereal|granola|tortilla mix|tempura|polenta|cornmeal|dressing|marinade|curry paste|fish sauce|oyster sauce|mirin|achiote|evaporated milk|condensed milk)\b/i],
];
function guessAisle(name) {
  const k = normName(name);
  if (db.aisleMap && db.aisleMap[k]) return db.aisleMap[k];
  if (/\b(evaporated|condensed|powdered) milk\b|\bpeanut butter\b|\balmond butter\b|\bcoconut milk\b/i.test(name)) return /coconut/i.test(name) ? 'Canned & Jarred' : 'Pantry';
  if (/\b(beef|turkey) jerky\b/i.test(name)) return 'Snacks';
  if (/\b(chicken|beef|vegetable|bone) (broth|stock|bouillon)\b/i.test(name)) return /bouillon/i.test(name) ? 'Spices' : 'Canned & Jarred';
  for (const [a, rx] of AISLE_RX) if (rx.test(name)) return a;
  return 'Other';
}
// ---------- Claude ----------
async function claude(content, { tools, system, max = 4000 } = {}) {
  if (!hasKey()) throw new Error('Add your API key in Settings first.');
  let messages = [{ role: 'user', content }];
  for (let turn = 0; turn < 4; turn++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': db.settings.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model: db.settings.model, max_tokens: max, system, messages, ...(tools ? { tools } : {}) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const m = data?.error?.message || res.statusText;
      if (res.status === 401) throw new Error('That API key was rejected. Check it in Settings.');
      if (res.status === 400 && /credit/i.test(m)) throw new Error('Your Anthropic account is out of credit.');
      throw new Error(m || 'Request failed');
    }
    if (data.stop_reason === 'pause_turn') { messages = [...messages, { role: 'assistant', content: data.content }]; continue; }
    return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  }
  throw new Error('That took too long — try again.');
}
function parseJSON(text) {
  const t = text.replace(/```(?:json)?/g, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error("Couldn't read the result — try again.");
  return JSON.parse(t.slice(a, b + 1));
}

const RECIPE_SYS = `You turn recipes into clean structured data for a personal recipe app. The user eats gluten-friendly.
Respond with ONLY a JSON object, no prose, in this shape:
{"title":string,"servings":number,"time":string (e.g. "35 min", or ""),
 "ingredients":[{"qty":number|null,"unit":string,"name":string,"aisle":one of ${JSON.stringify(AISLES)},"gluten":"yes"|"maybe"|"no","swap":string (gluten-free swap if gluten is yes/maybe, else "")}],
 "steps":[string],
 "macros":{"cal":number,"p":number,"c":number,"f":number,"fiber":number} (PER SERVING, estimated from the ingredients using standard USDA-style nutrition values),
 "source":string (URL or book/site name if known, else ""),
 "notes":string (one short line, optional)}
Use decimals for qty (0.5 not "1/2"). Keep ingredient names short (no quantities in the name). Keep steps concise but complete.
If there is no recipe, return {"error":"short reason"}.`;

const ITEMS_SHAPE = `{"items":[{"name":string,"restaurant":string,"serving":string,"cal":number,"p":number,"c":number,"f":number,"fiber":number,"gluten":"contains"|"gluten-free"|"gf option"|"unknown","source":string}]}`;

// ---------- images ----------
function shrinkImage(file, max = 1600) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
      resolve({ url, data: url.split(',')[1] });
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// ---------- sheet ----------
function openSheet(title, html, { wide } = {}) {
  $('#sheet').innerHTML = `<div class="grab"></div><div class="sh"><h2>${esc(title)}</h2><button class="close" data-close>Close</button></div>${html}`;
  $('#sheet-wrap').hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeSheet() { $('#sheet-wrap').hidden = true; document.body.style.overflow = ''; }
document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
const loading = (msg) => `<div class="loading"><span class="spinner"></span>${esc(msg)}</div>`;

// ---------- navigation ----------
// Remember where you were, so a refresh (or iOS reopening the app) lands on the same screen.
const UKEY = 'kitchen.ui';
let tab = 'today';
let state = { day: today(), recipeQ: '', gfOnly: false, weekOff: 0 };
try {
  const u = JSON.parse(localStorage.getItem(UKEY) || '{}');
  const fresh = Date.now() - (u.at || 0) < 6 * 3600e3;
  if (['today', 'recipes', 'plan', 'list', 'settings'].includes(u.tab)) tab = u.tab;
  if (typeof u.cat === 'string') state.cat = u.cat;
  state.lowCarb = !!u.lowCarb; state.gfOnly = !!u.gfOnly;
  if (typeof u.recipeQ === 'string') state.recipeQ = u.recipeQ;
  if (fresh && Number.isInteger(u.weekOff) && Math.abs(u.weekOff) < 60) state.weekOff = u.weekOff;
  if (fresh && u.day && u.day <= today()) state.day = u.day;
  state._scroll = fresh ? +u.scroll || 0 : 0;
} catch {}
let uiReady = false;
function saveUI() {
  if (!uiReady) return;
  try { localStorage.setItem(UKEY, JSON.stringify({ tab, cat: state.cat || '', lowCarb: !!state.lowCarb, gfOnly: !!state.gfOnly, recipeQ: state.recipeQ || '', weekOff: state.weekOff || 0, day: state.day, scroll: Math.round(window.scrollY), at: Date.now() })); } catch {}
}
window.addEventListener('pagehide', saveUI);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveUI(); });
let scrollT; window.addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(saveUI, 250); }, { passive: true });
const TITLES = { today: 'Today', recipes: 'Recipes', plan: 'Plan', list: 'Groceries', settings: 'Settings' };
$('#fab').addEventListener('click', () => {
  if (tab === 'recipes') return addRecipeSheet();
  if (tab === 'plan') return K.planAdd(today());
  if (tab === 'list') { const i = $('#li-new'); if (i) { i.focus(); i.scrollIntoView({ block: 'center' }); } return; }
  addFoodSheet();
});
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]'); if (!b) return;
  go(b.dataset.tab);
});
function go(t) {
  tab = t;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  render(); window.scrollTo(0, 0); saveUI();
}
const GEAR = `<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>`;
function render() {
  $('#title').textContent = TITLES[tab];
  const kick = { today: fmtDay(today(), { weekday: 'long', month: 'short', day: 'numeric' }), recipes: `${db.recipes.length} saved`, plan: 'This week', list: `${db.list.filter((x) => !x.done).length} to buy`, settings: '' }[tab] || '';
  $('#kicker').textContent = kick;
  $('#top-left').innerHTML = tab === 'settings' ? `<button class="icon-btn" onclick="K.go('today')" aria-label="Back">‹</button>` : '';
  const act = $('#top-action'); act.innerHTML = '';
  if (tab === 'today' || tab === 'plan' || tab === 'recipes') act.innerHTML = `<button class="icon-btn" onclick="K.go('settings')" aria-label="Settings">${GEAR}</button>`;
  if (tab === 'list') act.innerHTML = `<button class="icon-btn" onclick="K.listMenu()" aria-label="More">⋯</button>`;
  $('#view').innerHTML = ({ today: vToday, recipes: vRecipes, plan: vPlan, list: vList, settings: vSettings })[tab]();
  if (tab === 'today') tickFast();
  saveUI();
}

// ---------- TODAY ----------
const sum = (arr) => arr.reduce((a, e) => ({ cal: a.cal + (+e.cal || 0), p: a.p + (+e.p || 0), c: a.c + (+e.c || 0), f: a.f + (+e.f || 0), fiber: a.fiber + (+e.fiber || 0) }), { cal: 0, p: 0, c: 0, f: 0, fiber: 0 });
function vToday() {
  const k = state.day, entries = db.log[k] || [], t = sum(entries), T = db.settings.targets;
  const pct = (a, b) => Math.min(100, b ? (a / b) * 100 : 0);
  const left = T.cal - t.cal;
  const isToday = k === today();
  return `
  <div class="date-nav">
    <button onclick="K.day(-1)" aria-label="Previous day">‹</button>
    <span class="d">${isToday ? 'Today · ' : ''}${fmtDay(k)}</span>
    <button onclick="K.day(1)" aria-label="Next day" ${isToday ? 'style="visibility:hidden"' : ''}>›</button>
  </div>
  <div class="hero-cal">
    <div class="hc-top"><span>Calories</span><span>${r0(T.cal)} goal</span></div>
    <div class="cal"><span class="big">${r0(Math.abs(left))}</span><span class="of">${left >= 0 ? 'left today' : 'over today'}</span></div>
    <div class="bar ${t.cal > T.cal ? 'over' : ''}"><i style="width:${pct(t.cal, T.cal)}%"></i></div>
    <div class="hc-bot"><span>${r0(t.cal)} eaten</span><span>${Math.round(pct(t.cal, T.cal))}%</span></div>
  </div>
  <div class="macros">
    ${[['p', 'Protein'], ['c', 'Carbs'], ['f', 'Fat']].map(([m, n]) => `
      <div class="macro ${m}"><div class="t">${n}</div><div class="n">${r0(t[m])}<small> / ${r0(T[m])}g</small></div><div class="bar"><i style="width:${pct(t[m], T[m])}%"></i></div></div>`).join('')}
  </div>
  <div class="netline">${db.settings.showNet ? `Net carbs ${r0(Math.max(0, t.c - t.fiber))}g · ` : ''}Fiber ${r0(t.fiber)} / ${r0(T.fiber || 30)}g</div>
  ${isToday ? fastCard() + weightCard() : ''}
  <div class="label">Logged <button class="link" onclick="K.addFood()">Add food</button></div>
  ${entries.length ? `<ul class="entries">${entries.map((e) => `
    <li class="entry"><div class="grow"><div class="nm">${esc(e.name)}</div><div class="sub">${esc(e.sub || '')}${e.sub ? ' · ' : ''}P ${r0(e.p)} · C ${r0(e.c)} · F ${r0(e.f)}</div></div>
    <span class="kc">${r0(e.cal)}</span><button class="x" onclick="K.unlog('${e.id}')" aria-label="Remove">×</button></li>`).join('')}</ul>`
    : `<p class="muted small">Nothing logged yet. Tap + to search a food, look up a restaurant item, or log one of your recipes.</p>`}
  `;
}
function weightCard() {
  const P = db.settings.profile, now = latestWeight(), avg = avgWeight(), start = +P.startWeight, goal = +P.goalWeight;
  const lost = start - now, togo = Math.max(0, now - goal), span = Math.max(1, start - goal);
  const weeks = Math.ceil(togo / (+P.pace || 1));
  const eta = togo > 0 ? fmtDay(addDays(today(), weeks * 7), { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  return `<div class="wcard">
    <div class="row"><div class="grow"><div class="st">Weight</div>
      <div class="tm">${r1(now)} <small>lb</small></div>
      <div class="small muted">${togo > 0 ? `${r1(togo)} lb to ${goal}${lost > 0 ? ` · down ${r1(lost)}` : ''}` : `Goal reached 🎉`}${avg && db.weights.length > 1 ? ` · 7-day avg ${r1(avg)}` : ''}</div></div>
      <button class="btn sm ghost" onclick="K.weighIn()">Log weight</button></div>
    <div class="bar" style="margin-top:12px"><i style="width:${Math.min(100, Math.max(0, (lost / span) * 100))}%;background:var(--ok)"></i></div>
    <div class="row small muted" style="justify-content:space-between;margin-top:6px"><span>${start}</span><span>${eta ? 'On pace for ' + eta : ''}</span><span>${goal}</span></div>
  </div>`;
}
function fastCard() {
  return `<div class="fast" id="fast">
    <svg class="ring" viewBox="0 0 54 54"><circle class="bg" cx="27" cy="27" r="23"/><circle class="fg" id="fast-ring" cx="27" cy="27" r="23" stroke-dasharray="144.5" stroke-dashoffset="144.5"/></svg>
    <div class="grow"><div class="st" id="fast-st"></div><div class="tm" id="fast-tm"></div><div class="small muted" id="fast-sub"></div></div>
    <button class="btn sm ${db.fast.mode === 'fasting' ? 'ghost' : ''}" onclick="K.toggleFast()">${db.fast.mode === 'fasting' ? 'End fast' : 'Start fast'}</button>
  </div>`;
}
let fastTimer;
function tickFast() {
  clearInterval(fastTimer);
  const upd = () => {
    const st = $('#fast-st'); if (!st) return clearInterval(fastTimer);
    const F = db.fast, H = +db.settings.fastHours || 16, goalMs = (F.mode === 'fasting' ? H : 24 - H) * 3600e3;
    const el = F.since ? Date.now() - F.since : 0;
    const hm = (ms) => { const m = Math.floor(Math.abs(ms) / 60000); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
    if (F.mode === 'fasting') {
      st.textContent = `Fasting · ${H}:${24 - H}`;
      $('#fast-tm').textContent = hm(el);
      $('#fast-sub').textContent = el >= goalMs ? 'Goal reached' : `${hm(goalMs - el)} to go`;
    } else {
      st.textContent = 'Eating window';
      $('#fast-tm').textContent = F.since ? hm(el) : '—';
      $('#fast-sub').textContent = F.since ? (el < goalMs ? `${hm(goalMs - el)} left in window` : 'Window closed') : 'Tap start when your fast begins';
    }
    const frac = F.since ? Math.min(1, el / goalMs) : 0;
    $('#fast-ring').style.strokeDashoffset = 144.5 * (1 - frac);
    $('#fast-ring').style.stroke = F.mode === 'fasting' ? 'var(--ink)' : 'var(--accent)';
  };
  upd(); fastTimer = setInterval(upd, 30000);
}

function logEntry(e, day = state.day) {
  (db.log[day] ||= []).push({ id: uid(), at: Date.now(), ...e });
  save();
}

// add-food sheet
function addFoodSheet(mode = 'search') {
  const modes = [['search', 'Foods'], ['restaurant', 'Restaurant'], ['describe', 'Describe'], ['recipe', 'Recipes'], ['quick', 'Manual'], ['paste', 'Paste']];
  openSheet('Log food', `
    <div class="seg" style="margin-bottom:16px;overflow-x:auto">${modes.map(([m, n]) => `<button class="${m === mode ? 'on' : ''}" onclick="K.addFood('${m}')">${n}</button>`).join('')}</div>
    <div id="af">${afBody(mode)}</div>`);
  const inp = $('#af-q'); if (inp) setTimeout(() => inp.focus(), 250);
}
// Family recipes show a * after the name
const FAMILY_TITLES = new Set(["mom's red beans and rice", "mom’s red beans and rice"]);
const isFamily = (r) => !!(r && (r.family || FAMILY_TITLES.has(String(r.title || '').toLowerCase().trim())));
const rTitle = (r) => esc(r.title) + (isFamily(r) ? ' *' : '');
function logRecipeRows(q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const list = db.recipes.slice().sort((a, b) => a.title.localeCompare(b.title)).filter((r) => {
    const hay = [r.title, r.category, r.source, ...(r.ingredients || []).map((i) => i && i.name)].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  if (!list.length) return `<li><div class="grow muted">No recipes match “${esc(q)}”</div></li>`;
  return list.map((r) => `
      <li><div class="grow"><b>${rTitle(r)}</b><span>${macroLine(r.macros)} per serving</span></div><button class="btn sm ghost" onclick="K.logRecipe('${r.id}')">Log</button></li>`).join('');
}
function afBody(mode) {
  const lock = `<div class="note">This one needs the optional Claude key in <b>Settings</b>. For now, the <b>Foods</b> tab covers packaged items and some chain restaurants.</div>`;
  if (mode === 'search') return `
    <form class="search" onsubmit="K.offSearch(event)"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
    <input id="af-q" class="input" placeholder="Search packaged foods (e.g. Quest bar)" enterkeyhint="search"></form>
    <p class="small muted" style="margin:8px 2px 0">Free search from Open Food Facts. Best for packaged and grocery items.</p>
    <ul class="results" id="af-res"></ul>`;
  if (mode === 'restaurant') return (hasKey() ? '' : lock) + `
    <form onsubmit="K.restSearch(event)"><input id="af-q" class="input" placeholder="e.g. Chick-fil-A grilled nuggets 12 ct" enterkeyhint="search" ${hasKey() ? '' : 'disabled'}></form>
    <p class="small muted" style="margin:8px 2px 0">Looks up the restaurant's published nutrition online.</p>
    <ul class="results" id="af-res"></ul>`;
  if (mode === 'describe') return (hasKey() ? '' : lock) + `
    <form onsubmit="K.describe(event)"><textarea id="af-q" class="input" style="min-height:90px" placeholder="e.g. 3 eggs scrambled in butter, half an avocado, black coffee" ${hasKey() ? '' : 'disabled'}></textarea>
    <button class="btn block" style="margin-top:10px" ${hasKey() ? '' : 'disabled'}>Estimate</button></form>
    <ul class="results" id="af-res"></ul>`;
  if (mode === 'paste') return `
    <form onsubmit="K.pasteLog(event)"><textarea id="af-q" class="input" style="min-height:110px;font-family:ui-monospace,monospace;font-size:13px" placeholder='Paste a meal code from Claude, e.g. {"items":[{"name":"Fried rice","cal":260,"p":5.5,"c":42.5,"f":8}]}'></textarea>
    <button class="btn block" style="margin-top:10px">Preview</button></form>
    <div id="af-res"></div>`;
  if (mode === 'recipe') {
    if (!db.recipes.length) return `<p class="muted">No recipes saved yet.</p>`;
    return `<form class="search" onsubmit="event.preventDefault();this.querySelector('input').blur()"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
    <input id="af-rq" class="input" type="search" placeholder="Search your recipes" enterkeyhint="search" autocomplete="off" oninput="K.logRecipeFilter(this.value)"></form>
    <ul class="results" id="af-rlist" style="margin-top:10px">${logRecipeRows('')}</ul>`;
  }
  return `
    <form onsubmit="K.quickAdd(event)">
      <label class="field"><span>Name</span><input name="name" class="input" placeholder="Protein shake" required></label>
      <div class="grid4">
        <label class="field"><span>Cal</span><input name="cal" class="input" inputmode="decimal"></label>
        <label class="field"><span>Protein</span><input name="p" class="input" inputmode="decimal"></label>
        <label class="field"><span>Carbs</span><input name="c" class="input" inputmode="decimal"></label>
        <label class="field"><span>Fat</span><input name="f" class="input" inputmode="decimal"></label>
      </div>
      <label class="field"><span>Fiber (optional)</span><input name="fiber" class="input" inputmode="decimal"></label>
      <button class="btn block">Log it</button>
    </form>`;
}
const macroLine = (m = {}) => `${r0(m.cal)} cal · P ${r0(m.p)} · C ${r0(m.c)} · F ${r0(m.f)}`;

let lastItems = [];
function renderItems(items, el) {
  lastItems = items;
  el.innerHTML = items.length ? items.map((it, i) => `
    <li><div class="grow"><b>${esc(it.name)}</b><span>${esc([it.restaurant || it.brand, it.serving].filter(Boolean).join(' · '))}${it.restaurant || it.serving ? '<br>' : ''}${macroLine(it)}${db.settings.gf && it.gluten && it.gluten !== 'unknown' ? ' · ' + esc(it.gluten === 'contains' ? 'has gluten' : it.gluten) : ''}</span></div>
    <button class="btn sm ghost" onclick="K.logItem(${i})">Log</button></li>`).join('') : `<li class="muted">No matches.</li>`;
}

// ---------- RECIPES ----------
// ---------- categories ----------
const CATS = ['Chicken', 'Beef', 'Pork', 'Seafood', 'Pasta', 'Tacos & Burritos', 'Rice & Bowls', 'Sides', 'Sauces', 'Desserts', 'Other'];
const RX = {
  Desserts: /\b(crumble|pies?|cobbler|cookies?|cakes?|brownies?|desserts?|ice cream|pudding|cheesecake|muffins?|donuts?|cinnamon rolls?|parfait)\b/i,
  Sauces: /\b(salsas?|sauces?|dressings?|dips?|aioli|pesto|chimichurri|marinade|gravy)\b/i,
  Pasta: /\b(pasta|spaghetti|linguine|penne|fettuccine|rigatoni|lasagna|mac(aroni)? and cheese|orzo|noodles?|ramen|lo mein|gnocchi)\b/i,
  Tacos: /\b(tacos?|burritos?|quesadillas?|enchiladas?|nachos|tostadas?|chimichangas?)\b/i,
  Sides: /\b(mashed|side|slaw|salad|fries|roasted (veg|potatoes|carrots|broccoli)|cornbread|biscuits?)\b/i,
  Chicken: /\b(chicken|wings?|turkey)\b/i,
  Beef: /\b(beef|steak|chuck|brisket|sirloin|ribeye|burgers?|meatloaf|short ribs?|ground beef)\b/i,
  Pork: /\b(pork|bacon|ham|sausage|chorizo|carnitas|prosciutto|ribs?)\b/i,
  Seafood: /\b(fish|shrimp|salmon|tuna|cod|tilapia|mahi|halibut|crab|lobster|scallops?|seafood)\b/i,
  Rice: /\b(rice|bowls?|fried rice|risotto|jambalaya)\b/i,
};
function guessCategory(r) {
  const t = r.title || '';
  if (RX.Sauces.test(t) && !RX.Chicken.test(t) && !RX.Beef.test(t) && !RX.Pasta.test(t)) return 'Sauces';
  if (RX.Desserts.test(t) && !/\b(pot pie|shepherd|chicken|beef)\b/i.test(t)) return 'Desserts';
  if (RX.Pasta.test(t)) return 'Pasta';
  if (RX.Tacos.test(t)) return 'Tacos & Burritos';
  if (RX.Sides.test(t)) return 'Sides';
  for (const c of ['Chicken', 'Seafood', 'Beef', 'Pork']) if (RX[c].test(t)) return c;
  if (RX.Rice.test(t)) return 'Rice & Bowls';
  for (const i of r.ingredients || []) for (const c of ['Chicken', 'Seafood', 'Beef', 'Pork']) if (RX[c].test(i.name || '')) return c;
  return 'Other';
}
const LOW_CARB = 20; // net carbs per serving, under this counts as low carb
const netCarbs = (r) => (r.macros ? Math.max(0, (+r.macros.c || 0) - (+r.macros.fiber || 0)) : null);
const isLowCarb = (r) => { const n = netCarbs(r); return n != null && n < LOW_CARB; };
const catOf = (r) => (CATS.includes(r.category) ? r.category : guessCategory(r));

function vRecipes() {
  const q = state.recipeQ.toLowerCase();
  let rs = db.recipes.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
  if (q) rs = rs.filter((r) => (r.title + ' ' + (r.ingredients || []).map((i) => i.name).join(' ')).toLowerCase().includes(q));
  if (state.gfOnly) rs = rs.filter((r) => recipeGF(r) === 'gf');
  const lcCount = rs.filter(isLowCarb).length;
  if (state.lowCarb) rs = rs.filter(isLowCarb);
  const counts = {}; rs.forEach((r) => { const c = catOf(r); counts[c] = (counts[c] || 0) + 1; });
  if (state.cat && !counts[state.cat]) state.cat = '';
  if (state.cat) rs = rs.filter((r) => catOf(r) === state.cat);
  const chips = `<div class="cats"><button class="lc ${state.lowCarb ? 'on' : ''}" onclick="K.lowCarb()">Low carb <span>${lcCount}</span></button><i class="sep"></i>${[['', 'All', Object.values(counts).reduce((a, b) => a + b, 0)], ...CATS.filter((c) => counts[c]).map((c) => [c, c, counts[c]])]
    .map(([v, n, k]) => `<button class="${state.cat === v ? 'on' : ''}" onclick="K.cat('${v}')">${esc(n)} <span>${k}</span></button>`).join('')}</div>`;
  const list = state.cat || q
    ? `<div class="rgrid">${rs.map(rCard).join('')}</div>`
    : CATS.filter((c) => counts[c]).map((c) => `<div class="sec-h"><h2>${esc(c)}</h2>${counts[c] > 4 ? `<button class="link" onclick="K.cat('${c.replace(/'/g, "\\'")}')">See all</button>` : ''}</div><div class="rgrid">${rs.filter((r) => catOf(r) === c).slice(0, 4).map(rCard).join('')}</div>`).join('');
  if (!db.recipes.length) return `
    <div class="empty"><h3>Your recipe box is empty</h3><p>Paste a link, snap a screenshot or cookbook page, or type one in.</p>
    <button class="btn accent" onclick="K.addRecipe()">Add a recipe</button></div>`;
  return `
  <div class="toolbar">
    <div class="search grow"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
    <input class="input" placeholder="Search recipes or ingredients" value="${esc(state.recipeQ)}" oninput="K.rq(this.value)"></div>
    ${db.settings.gf ? `<button class="btn sm ${state.gfOnly ? '' : 'ghost'}" onclick="K.gfOnly()">GF</button>` : ''}
  </div>
  ${chips}
  <div class="rlist" id="rlist">${list || '<p class="muted">No matches.</p>'}</div>`;
}
const rCard = (r) => `
  <div class="swipe" data-id="${r.id}"><button class="swipe-del" onclick="K.swipeDel('${r.id}')">Delete</button>
  <div class="rcard swipe-row" role="button" tabindex="0" onclick="K.openRecipe('${r.id}')">
    <div class="thumb">${esc((r.title || '?').trim()[0].toUpperCase())}${safeUrl(imgOf(r)) ? `<img src="${safeUrl(imgOf(r))}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>
    <div class="rc-body"><div class="rc-cat">${esc(catOf(r))}${isLowCarb(r) ? ' · Low carb' : ''}${db.settings.gf && recipeGF(r) === 'gf' ? ' · GF' : ''}</div>
      <h3>${rTitle(r)}</h3>
      <div class="rc-meta">${r.macros?.cal ? `<b>${r.macros.cal | 0}</b> cal · ${r0(r.macros.p)}g protein` : 'No macros yet'}</div></div>
    <button class="rc-add" onclick="event.stopPropagation();K.toList('${r.id}')" aria-label="Add to groceries">+</button>
  </div></div>`;
// swipe left on a recipe to reveal Delete
let swOpen = null, swJust = 0;
const OPEN_X = -92;
function closeSwipe(except) { if (swOpen && swOpen !== except) { swOpen.style.transform = ''; swOpen = null; } }
(() => {
  let row = null, x0 = 0, y0 = 0, base = 0, dx = 0, mode = null;
  document.addEventListener('touchstart', (e) => {
    const r = e.target.closest('.swipe-row');
    if (!r) { if (!e.target.closest('.swipe-del')) closeSwipe(); row = null; return; }
    closeSwipe(r);
    row = r; mode = null; dx = 0; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    base = r === swOpen ? OPEN_X : 0; r.style.transition = 'none';
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!row) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (!mode) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; mode = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'; }
    if (mode !== 'x') { row = null; return; }
    dx = mx; row.style.transform = `translateX(${Math.max(-140, Math.min(0, base + dx))}px)`;
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (!row) return; const r = row; row = null;
    r.style.transition = '';
    if (mode !== 'x') return;
    swJust = Date.now();
    const pos = base + dx;
    if (pos < OPEN_X / 2) { r.style.transform = `translateX(${OPEN_X}px)`; swOpen = r; }
    else { r.style.transform = ''; if (swOpen === r) swOpen = null; }
  });
})();

let lastDeleted = null;
function deleteRecipe(id) {
  const i = db.recipes.findIndex((r) => r.id === id); if (i < 0) return;
  const plan = {}; for (const k in db.plan) { const keep = db.plan[k].filter((m) => m.recipeId === id); if (keep.length) plan[k] = keep; }
  lastDeleted = { r: db.recipes[i], i, plan };
  db.recipes.splice(i, 1);
  for (const k in db.plan) db.plan[k] = db.plan[k].filter((m) => m.recipeId !== id);
  save(); swOpen = null; render();
  toast(`Deleted "${lastDeleted.r.title.slice(0, 24)}"`, { label: 'Undo', fn: () => {
    const d = lastDeleted; if (!d) return;
    db.recipes.splice(Math.min(d.i, db.recipes.length), 0, d.r);
    for (const k in d.plan) (db.plan[k] ||= []).push(...d.plan[k]);
    lastDeleted = null; save(); render(); toast('Restored');
  } });
}

function addRecipeSheet() {
  const lockCls = '';
  openSheet('Add a recipe', `
    <div class="add-grid">
      <button class="add-tile ${lockCls}" onclick="K.importLink()"><b>From a link</b><span>Any recipe website</span></button>
      <button class="add-tile ${lockCls}" onclick="K.importShots()"><b>From screenshots</b><span>Photos, cookbook pages, social posts</span></button>
      <button class="add-tile ${lockCls}" onclick="K.importText()"><b>Paste text</b><span>Copied from anywhere</span></button>
      <button class="add-tile" onclick="K.editRecipe()"><b>Type it in</b><span>Write your own</span></button>
      <label class="add-tile" style="grid-column: 1 / -1"><b>Photo pack</b><span>A photos file from Claude — adds pictures to recipes you already have</span><input type="file" accept=".json,application/json" hidden onchange="K.photoPack(this.files)"></label>
    </div>
    <p class="small muted" style="margin-top:14px">${hasKey() ? 'Imports use Claude for the best results.' : 'Free mode: you get a draft to check over before saving.'}</p>`);
}
function needKey() { if (hasKey()) return false; closeSheet(); go('settings'); toast('Add your API key first'); return true; }

async function runImport(content, tools, label) {
  $('#sheet').querySelector('#imp-body').innerHTML = loading(label);
  try {
    const out = parseJSON(await claude(content, { system: RECIPE_SYS, tools, max: 6000 }));
    if (out.error) throw new Error(out.error);
    const r = normalizeRecipe(out);
    editRecipeSheet(r, true);
  } catch (e) {
    $('#sheet').querySelector('#imp-body').innerHTML = `<div class="note">${esc(e.message)}</div>`;
  }
}
function normalizeRecipe(o) {
  return usRecipe({
    id: o.id || uid(), title: o.title || 'Untitled', servings: +o.servings || 1, time: o.time || '',
    ingredients: (o.ingredients || []).map((i) => typeof i === 'string' ? parseIngLine(i) : i).filter(Boolean).map((i) => ({
      qty: parseQty(i.qty), unit: UNITS[i.unit] || i.unit || '', name: i.name || '',
      aisle: AISLES.includes(i.aisle) ? i.aisle : guessAisle(i.name || ''),
      gluten: ['yes', 'maybe', 'no'].includes(i.gluten) ? i.gluten : glutenCheck(i.name), swap: i.swap || '',
    })),
    steps: (o.steps || []).filter(Boolean),
    macros: o.macros ? { cal: r0(o.macros.cal), p: r1(o.macros.p), c: r1(o.macros.c), f: r1(o.macros.f), fiber: r1(o.macros.fiber) } : null,
    source: o.source || '', image: typeof o.image === 'string' ? o.image : (Array.isArray(o.image) ? (typeof o.image[0] === 'string' ? o.image[0] : o.image[0]?.url || '') : o.image?.url || ''), notes: o.notes || '', created: o.created || Date.now(), category: CATS.includes(o.category) ? o.category : '',
    video: typeof o.video === 'string' ? o.video : '',
    family: !!o.family,
  });
}

// ---------- FREE (no API key) importers ----------
const decode = (s) => { const t = document.createElement('textarea'); t.innerHTML = String(s ?? ''); return t.value.replace(/\s+/g, ' ').trim(); };
const isoDur = (s) => {
  const m = String(s || '').match(/P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?/i); if (!m || (!m[1] && !m[2])) return '';
  const h = +m[1] || 0, mi = +m[2] || 0; return h ? `${h} hr${mi ? ' ' + mi + ' min' : ''}` : `${mi} min`;
};
const numOf = (s) => { const m = String(s ?? '').replace(',', '.').match(/[\d.]+/); return m ? parseFloat(m[0]) : null; };

// Turn loose recipe text (OCR or pasted) into a draft recipe.
function parseRecipeText(raw) {
  let lines = String(raw).replace(/\r/g, '').replace(/\b(\d[\d\/ ½¼¾⅓⅔]*\s*)(?:Ib|1b|ib)(s?)\b/g, '$1lb$2').replace(/\b0z\b/g, 'oz').split('\n').map((l) => l.replace(/[|_~]+/g, ' ').replace(/\s+/g, ' ').trim()).filter((l) => l.length > 1);
  const ingH = /^(ingredients?|you(?:'ll)? need|what you need)\b[:\s]*$/i;
  const stepH = /^(instructions?|directions?|method|steps|preparation|how to make( it)?|to make)\b[:\s]*$/i;
  const qtyStart = /^[-•*▢□o]?\s*([\d½¼¾⅓⅔⅛]|one |two |three |a |an |half )/i;
  const unitWord = /\b(cups?|tbsp|tsp|tablespoons?|teaspoons?|oz|ounces?|lbs?|pounds?|grams?|g|kg|ml|cloves?|cans?|pinch|slices?|sticks?|packages?|bunch|heads?)\b/i;
  const looksIng = (l) => l.length < 80 && (qtyStart.test(l) || (unitWord.test(l) && l.split(' ').length < 9)) && !/[.!?]$/.test(l.replace(/\b(oz|lb|tsp|tbsp)\.$/i, ''));
  let servings = null;
  for (const l of lines) { const m = l.match(/(serves|servings?|yield|makes)\D{0,12}(\d+)/i); if (m) { servings = +m[2]; break; } }
  const iI = lines.findIndex((l) => ingH.test(l)), iS = lines.findIndex((l) => stepH.test(l));
  let ings = [], steps = [], title = '';
  const isMeta = (l) => /(serves|servings|yield|prep|cook|total|time|minutes|print|pin|rate|jump to|comments?|calories|nutrition)/i.test(l) || /^\d+$/.test(l);
  if (iI >= 0) {
    const end = iS > iI ? iS : lines.length;
    ings = lines.slice(iI + 1, end);
    steps = iS > iI ? lines.slice(iS + 1) : [];
    if (iS < 0) { const k = ings.findIndex((l, j) => j > 0 && !looksIng(l) && l.length > 40); if (k > 0) { steps = ings.slice(k); ings = ings.slice(0, k); } }
    title = lines.slice(0, iI).find((l) => !isMeta(l) && l.length >= 3 && l.length <= 80) || '';
  } else {
    title = lines.find((l) => !looksIng(l) && !isMeta(l) && l.length <= 80) || '';
    for (const l of lines) { if (l === title) continue; if (looksIng(l)) ings.push(l); else if (l.length > 20 && !isMeta(l)) steps.push(l); }
  }
  // glue OCR-wrapped lines back together
  const glueIng = []; for (const l of ings) { if (isMeta(l) && !qtyStart.test(l)) continue; if (glueIng.length && /^[a-z(]/.test(l) && !qtyStart.test(l)) glueIng[glueIng.length - 1] += ' ' + l; else glueIng.push(l); }
  const glueStep = []; for (let l of steps) {
    l = l.replace(/^(step\s*)?\d+[.):]?\s+/i, '');
    if (stepH.test(l) || /^(notes?|nutrition)\b/i.test(l)) break;
    if (glueStep.length && !/[.!?:]$/.test(glueStep[glueStep.length - 1])) glueStep[glueStep.length - 1] += ' ' + l; else glueStep.push(l);
  }
  return normalizeRecipe({
    title: title.replace(/[:\-–]+$/, '') || 'Untitled', servings: servings || 2, time: '',
    ingredients: glueIng.map(parseIngLine).filter(Boolean), steps: glueStep, macros: null,
  });
}

// schema.org Recipe from a web page (most recipe sites publish this)
function recipeFromHtml(html, url) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const found = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) return o.forEach(walk);
    const t = [].concat(o['@type'] || []);
    if (t.some((x) => /recipe/i.test(x))) found.push(o);
    if (o['@graph']) walk(o['@graph']);
    if (o.mainEntity) walk(o.mainEntity);
  };
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => { try { walk(JSON.parse(s.textContent)); } catch {} });
  const j = found[0];
  if (!j) {
    doc.querySelectorAll('script,style,nav,header,footer,aside').forEach((n) => n.remove());
    const text = (doc.body?.innerText || doc.body?.textContent || '').replace(/\n{2,}/g, '\n');
    const r = parseRecipeText(text); r.source = url;
    if (!r.ingredients.length) throw new Error("Couldn't find a recipe on that page. Try a screenshot instead.");
    r.notes = 'Read from the page text — double-check it.'; return r;
  }
  const steps = [];
  const addSteps = (x) => {
    if (!x) return;
    if (typeof x === 'string') return x.split(/\n+/).forEach((s) => s.trim() && steps.push(decode(s)));
    if (Array.isArray(x)) return x.forEach(addSteps);
    if (x.itemListElement) return addSteps(x.itemListElement);
    if (x.text) steps.push(decode(x.text)); else if (x.name) steps.push(decode(x.name));
  };
  addSteps(j.recipeInstructions);
  const y = [].concat(j.recipeYield || [])[0];
  const n = j.nutrition || {};
  const macros = n.calories ? { cal: numOf(n.calories), p: numOf(n.proteinContent) || 0, c: numOf(n.carbohydrateContent) || 0, f: numOf(n.fatContent) || 0, fiber: numOf(n.fiberContent) || 0 } : null;
  return normalizeRecipe({
    title: decode(j.name), servings: numOf(y) || 2, time: isoDur(j.totalTime || j.cookTime),
    ingredients: [].concat(j.recipeIngredient || j.ingredients || []).map((s) => parseIngLine(decode(s))).filter(Boolean),
    steps, macros, source: url, notes: macros ? "Macros are the site's own numbers." : '',
    image: j.image || doc.querySelector('meta[property="og:image"]')?.content || '',
  });
}
const PROXIES = [
  (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
  (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
  (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
];
async function fetchPage(url) {
  const list = db.settings.proxy ? [(u) => db.settings.proxy + encodeURIComponent(u), ...PROXIES] : PROXIES;
  for (const p of list) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
      const res = await fetch(p(url), { signal: ctl.signal }); clearTimeout(t);
      if (res.ok) { const html = await res.text(); if (html.length > 500) return html; }
    } catch {}
  }
  throw new Error("Couldn't open that page. Some sites block this — try a screenshot instead.");
}

// on-device text recognition (bundled, nothing uploaded)
let ocrLib;
function loadOCR() {
  return ocrLib ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'ocr/tesseract.min.js'; s.onload = () => res(window.Tesseract); s.onerror = () => rej(new Error("Couldn't load the text reader.")); document.head.appendChild(s); });
}
async function ocrImages(urls, onProgress) {
  const T = await loadOCR();
  const base = new URL('ocr/', location.href).href;
  let page = 0;
  const w = await T.createWorker('eng', 1, {
    workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: true,
    logger: (m) => { if (m.status === 'recognizing text') onProgress?.((page + m.progress) / urls.length); },
  });
  const out = [];
  for (; page < urls.length; page++) { const { data } = await w.recognize(urls[page]); out.push(data.text); }
  await w.terminate();
  return out.join('\n');
}

// USDA FoodData Central macro estimate (free)
const SKIP_ING = /^(salt|kosher salt|sea salt|black pepper|pepper|salt and pepper|water|ice|cooking spray|.*to taste)$/i;
const GRAMS = { g: 1, kg: 1000, oz: 28.35, lb: 453.6 };
const VOL = { cup: 1, tbsp: 1 / 16, tsp: 1 / 48, ml: 1 / 240, l: 1000 / 240 };
const cleanQuery = (n) => n.toLowerCase().replace(/\(.*?\)/g, '').replace(/,.*$/, '').replace(/\b(fresh(ly)?|large|small|medium|chopped|diced|minced|sliced|shredded|grated|boneless|skinless|optional|divided|packed|softened|melted|room temperature|to taste|finely|roughly|thinly|ground black)\b/g, '').replace(/\s+/g, ' ').trim();
async function usdaFood(q) {
  const key = db.settings.usdaKey || 'DEMO_KEY';
  for (const dt of ['SR Legacy', 'Foundation', 'Survey (FNDDS)']) {
    const r = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${key}&query=${encodeURIComponent(q)}&dataType=${encodeURIComponent(dt)}&pageSize=1`);
    if (r.status === 429) throw new Error('USDA limit reached — add your free USDA key in Settings.');
    if (!r.ok) continue;
    const f = (await r.json()).foods?.[0]; if (f) return f;
  }
  return null;
}
function gramsFor(ing, food) {
  const q = ing.qty ?? 1, u = ing.unit;
  if (GRAMS[u]) return q * GRAMS[u];
  if (u === 'pinch' || u === 'dash') return 0;
  const ms = (food.foodMeasures || []).map((m) => ({ t: (m.disseminationText || '').toLowerCase(), g: m.gramWeight, n: numOf(m.disseminationText) || 1 })).filter((m) => m.g);
  const per = (rx) => { const m = ms.find((x) => rx.test(x.t)); return m ? m.g / m.n : null; };
  if (VOL[u] != null) {
    const cup = per(/\bcup/) ?? (per(/\btbsp|tablespoon/) != null ? per(/\btbsp|tablespoon/) * 16 : null) ?? (per(/\btsp|teaspoon/) != null ? per(/\btsp|teaspoon/) * 48 : null);
    return q * VOL[u] * (cup ?? 240);
  }
  if (u === 'can') return q * (per(/\bcan\b/) ?? 400);
  if (u) { const g = per(new RegExp('\\b' + u)); if (g) return q * g; }
  const g = per(/\bmedium\b/) ?? per(/\blarge\b/) ?? per(/\bwhole\b|\bitem\b|\beach\b/) ?? ms.find((m) => !/\b(oz|lb|g)\b/.test(m.t))?.g;
  return q * (g ?? 100);
}
async function usdaEstimate(r, onProgress) {
  const tot = { cal: 0, p: 0, c: 0, f: 0, fiber: 0 }, missed = [];
  const ings = r.ingredients.filter((i) => !SKIP_ING.test(cleanQuery(i.name)));
  let done = 0;
  for (const i of ings) {
    const food = await usdaFood(cleanQuery(i.name));
    onProgress?.(++done / ings.length);
    if (!food) { missed.push(i.name); continue; }
    const v = (ids) => (food.foodNutrients || []).find((n) => ids.includes(n.nutrientId))?.value || 0;
    const k = gramsFor(i, food) / 100;
    tot.cal += v([1008, 2047, 2048]) * k; tot.p += v([1003]) * k; tot.c += v([1005]) * k; tot.f += v([1004]) * k; tot.fiber += v([1079]) * k;
  }
  const s = r.servings || 1;
  return { macros: { cal: r0(tot.cal / s), p: r1(tot.p / s), c: r1(tot.c / s), f: r1(tot.f / s), fiber: r1(tot.fiber / s) }, missed };
}

let shotFiles = [];
// ---------- meal codes (from Claude chats or #log= links) ----------
function decodeMeal(raw) {
  raw = String(raw || '').trim();
  let txt = raw;
  if (!/^[\[{]/.test(raw)) { // base64url
    const b = raw.replace(/-/g, '+').replace(/_/g, '/');
    txt = new TextDecoder().decode(Uint8Array.from(atob(b + '='.repeat((4 - b.length % 4) % 4)), (ch) => ch.charCodeAt(0)));
  }
  const o = JSON.parse(txt), arr = Array.isArray(o) ? o : (o.items || []);
  const items = arr.filter((it) => it && it.name).map((it) => ({ name: String(it.name), sub: String(it.sub || [it.restaurant, it.serving].filter(Boolean).join(' · ')), cal: r0(it.cal), p: r1(it.p), c: r1(it.c), f: r1(it.f), fiber: r1(it.fiber) }));
  if (!items.length) throw new Error('No foods found in that code');
  return items;
}
let pendingMeal = [];
function mealPreview(items) {
  pendingMeal = items; const t = sum(items);
  return `<ul class="results">${items.map((it) => `<li><div class="grow"><b>${esc(it.name)}</b><span>${esc(it.sub)}${it.sub ? '<br>' : ''}${macroLine(it)}</span></div></li>`).join('')}</ul>
    <p class="small" style="margin:10px 2px"><b>Total</b> · ${macroLine(t)}</p>
    <button class="btn block" onclick="K.logPending()">Log ${items.length > 1 ? 'all ' + items.length : 'it'} to today</button>`;
}

const K = window.K = {
  // nav
  go,
  day(n) { const k = addDays(state.day, n); if (k > today()) return; state.day = k; render(); },
  // food log
  async playVideo(id) {
    const r = db.recipes.find((x) => x.id === id); const box = $('#vid-box'); if (!r || !box) return;
    const u = vidOf(r), app = /tiktok/i.test(u) ? 'TikTok' : /instagram/i.test(u) ? 'Instagram' : /facebook|fb\.watch/i.test(u) ? 'Facebook' : 'YouTube';
    const open = `<a class="link small" href="${esc(u)}" target="_blank" rel="noopener">Open in ${app}</a>`;
    box.innerHTML = `<div class="vid-load small muted">Loading video…</div>`;
    try {
      const src = await embedSrc(r);
      box.innerHTML = `<div class="vid-frame"><iframe src="${esc(src)}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div><div class="vid-foot">${open}</div>`;
    } catch {
      box.innerHTML = `<div class="note">Couldn't load the player here. ${open}</div>`;
    }
  },
  addFood(mode) { addFoodSheet(mode); },
  logRecipeFilter(q) { const ul = $('#af-rlist'); if (ul) ul.innerHTML = logRecipeRows(q); },
  unlog(id) { const k = state.day; db.log[k] = (db.log[k] || []).filter((e) => e.id !== id); save(); render(); },
  async offSearch(ev) {
    ev.preventDefault(); const q = $('#af-q').value.trim(); if (!q) return;
    const el = $('#af-res'); el.innerHTML = `<li>${loading('Searching…')}</li>`;
    try {
      const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=product_name,brands,serving_size,nutriments,allergens_tags`;
      const d = await (await fetch(url)).json();
      const items = (d.products || []).filter((p) => p.product_name && p.nutriments).map((p) => {
        const n = p.nutriments, srv = n['energy-kcal_serving'] != null;
        const g = (k) => srv ? n[k + '_serving'] : n[k + '_100g'];
        return {
          name: p.product_name, brand: p.brands?.split(',')[0] || '', serving: srv ? (p.serving_size || '1 serving') : '100 g',
          cal: g('energy-kcal'), p: g('proteins'), c: g('carbohydrates'), f: g('fat'), fiber: g('fiber'),
          gluten: (p.allergens_tags || []).some((a) => /gluten|wheat/.test(a)) ? 'contains' : 'unknown',
        };
      }).filter((i) => i.cal != null).slice(0, 12);
      renderItems(items, el);
    } catch { el.innerHTML = `<li class="muted">Search isn't reachable right now.</li>`; }
  },
  async restSearch(ev) {
    ev.preventDefault(); const q = $('#af-q').value.trim(); if (!q || needKey()) return;
    const el = $('#af-res'); el.innerHTML = `<li>${loading('Looking up nutrition…')}</li>`;
    try {
      const txt = await claude(`Find the official published nutrition facts for this restaurant / fast-food order: "${q}". Search the restaurant's own nutrition page or a reliable nutrition database. Return up to 5 best-matching menu items (include common size/variant options). Respond with ONLY JSON: ${ITEMS_SHAPE}`,
        { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }], max: 3000 });
      renderItems(parseJSON(txt).items || [], el);
    } catch (e) { el.innerHTML = `<li class="muted">${esc(e.message)}</li>`; }
  },
  async describe(ev) {
    ev.preventDefault(); const q = $('#af-q').value.trim(); if (!q || needKey()) return;
    const el = $('#af-res'); el.innerHTML = `<li>${loading('Estimating…')}</li>`;
    try {
      const txt = await claude(`Estimate nutrition for what I ate: "${q}". Split it into separate items with realistic portions using standard USDA-style values. Respond with ONLY JSON: ${ITEMS_SHAPE}`, { max: 2000 });
      const items = parseJSON(txt).items || [];
      renderItems(items, el);
      if (items.length > 1) el.insertAdjacentHTML('beforeend', `<li><button class="btn block" onclick="K.logAll()">Log all ${items.length}</button></li>`);
    } catch (e) { el.innerHTML = `<li class="muted">${esc(e.message)}</li>`; }
  },
  logItem(i) {
    const it = lastItems[i]; if (!it) return;
    logEntry({ name: it.name, sub: [it.restaurant || it.brand, it.serving].filter(Boolean).join(' · '), cal: r0(it.cal), p: r1(it.p), c: r1(it.c), f: r1(it.f), fiber: r1(it.fiber) });
    toast('Logged'); render();
  },
  logAll() { lastItems.forEach((_, i) => { const it = lastItems[i]; logEntry({ name: it.name, sub: it.serving || '', cal: r0(it.cal), p: r1(it.p), c: r1(it.c), f: r1(it.f), fiber: r1(it.fiber) }); }); closeSheet(); toast('Logged'); render(); },
  logRecipe(id, servings = 1) {
    const r = db.recipes.find((x) => x.id === id); if (!r) return;
    if (!r.macros) { toast('This recipe has no macros yet'); return; }
    const m = r.macros;
    logEntry({ name: r.title, sub: servings === 1 ? '1 serving' : `${fmtQty(servings)} servings`, cal: r0(m.cal * servings), p: r1(m.p * servings), c: r1(m.c * servings), f: r1(m.f * servings), fiber: r1((m.fiber || 0) * servings) }, today());
    closeSheet(); toast('Logged to today'); render();
  },
  pasteLog(ev) {
    ev.preventDefault(); const el = $('#af-res');
    try { el.innerHTML = mealPreview(decodeMeal($('#af-q').value)); }
    catch (e) { el.innerHTML = `<p class="muted small">That code didn't read right. Copy the whole thing and try again.</p>`; }
  },
  logPending() {
    if (!pendingMeal.length) return;
    pendingMeal.forEach((it) => logEntry(it, today())); pendingMeal = [];
    state.day = today(); closeSheet(); go('today'); toast('Logged to today');
  },
  quickAdd(ev) {
    ev.preventDefault(); const f = new FormData(ev.target);
    logEntry({ name: f.get('name'), sub: 'Quick add', cal: r0(f.get('cal')), p: r1(f.get('p')), c: r1(f.get('c')), f: r1(f.get('f')), fiber: r1(f.get('fiber')) });
    closeSheet(); toast('Logged'); render();
  },
  toggleFast() {
    db.fast = db.fast.mode === 'fasting' ? { mode: 'eating', since: Date.now() } : { mode: 'fasting', since: Date.now() };
    save(); render();
  },

  // recipes
  rq(v) { state.recipeQ = v; saveUI(); const el = $('#rlist'); const html = vRecipes(); const tmp = document.createElement('div'); tmp.innerHTML = html; const nl = tmp.querySelector('#rlist'); if (el && nl) el.innerHTML = nl.innerHTML; },
  gfOnly() { state.gfOnly = !state.gfOnly; render(); },
  cat(c) { state.cat = c; render(); window.scrollTo(0, 0); },
  lowCarb() { state.lowCarb = !state.lowCarb; render(); window.scrollTo(0, 0); },
  addRecipe() { addRecipeSheet(); },
  importLink() {
    openSheet('From a link', `
      <form onsubmit="K.doLink(event)"><input id="imp-url" class="input" type="url" placeholder="https://…" required autofocus>
      <button class="btn block" style="margin-top:10px">Import</button></form><div id="imp-body"></div>`);
  },
  async doLink(ev) {
    ev.preventDefault(); const u = $('#imp-url').value.trim();
    if (!hasKey()) {
      const body = $('#imp-body'); body.innerHTML = loading('Opening the page…');
      try { editRecipeSheet(recipeFromHtml(await fetchPage(u), u), true); }
      catch (e) { body.innerHTML = `<div class="note">${esc(e.message)}</div>`; }
      return;
    }
    runImport(`Fetch this page and extract the recipe from it: ${u}\nUse the page's own ingredient list and steps. Put the URL in "source".`,
      [{ type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 3 }], 'Reading the recipe…');
  },
  importShots() {
    shotFiles = [];
    openSheet('From screenshots', `
      <label class="drop">Tap to choose photos or screenshots<br><span class="small">Several pages of one recipe is fine</span>
      <input type="file" accept="image/*" multiple onchange="K.pickShots(this.files)"></label>
      <div class="previews" id="imp-prev"></div>
      <button class="btn block" style="margin-top:14px" id="imp-go" disabled onclick="K.doShots()">Import</button>
      <div id="imp-body"></div>`);
  },
  async pickShots(files) {
    shotFiles = [];
    for (const f of [...files].slice(0, 6)) shotFiles.push(await shrinkImage(f, hasKey() ? 1600 : 2400));
    $('#imp-prev').innerHTML = shotFiles.map((s) => `<img src="${s.url}" alt="">`).join('');
    $('#imp-go').disabled = !shotFiles.length;
  },
  async doShots() {
    if (!shotFiles.length) return;
    if (!hasKey()) {
      const body = $('#imp-body'); $('#imp-go').disabled = true;
      body.innerHTML = loading('Reading text on your phone…');
      try {
        const text = await ocrImages(shotFiles.map((s) => s.url), (p) => { const el = body.querySelector('.loading'); if (el) el.lastChild.textContent = `Reading text… ${Math.round(p * 100)}%`; });
        const r = parseRecipeText(text);
        if (!r.ingredients.length && !r.steps.length) throw new Error("Couldn't find recipe text in those images.");
        r.notes = 'Read from screenshots — double-check amounts.';
        editRecipeSheet(r, true);
      } catch (e) { body.innerHTML = `<div class="note">${esc(e.message)}</div>`; $('#imp-go').disabled = false; }
      return;
    }
    const content = [...shotFiles.map((s) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: s.data } })),
      { type: 'text', text: 'These images show one recipe (screenshots, photos or cookbook pages, in order). Extract it.' }];
    runImport(content, null, 'Reading your screenshots…');
  },
  importText() {
    openSheet('Paste text', `
      <form onsubmit="K.doText(event)"><textarea id="imp-txt" class="input" style="min-height:200px" placeholder="Paste the recipe here" required></textarea>
      <button class="btn block" style="margin-top:10px">Import</button></form><div id="imp-body"></div>`);
  },
  async doText(ev) {
    ev.preventDefault();
    let raw = $('#imp-txt').value.trim();
    const short = raw.replace(/[\s.,!"'“”‘’]+$/g, '').match(/^import\s*[:;]\s*([\w-]+)$/i);
    if (short) {
      try { raw = await fetchImport(short[1].toLowerCase()); }
      catch { return toast("Couldn't find that import code"); }
    }
    const code = recipeFromCode(raw);
    if (Array.isArray(code)) { closeSheet(); return addRecipesBulk(code); }
    if (code) return editRecipeSheet(code, true);
    if (!hasKey()) { const r = parseRecipeText($('#imp-txt').value); if (!r.ingredients.length && !r.steps.length) return toast("Couldn't find a recipe in that text"); return editRecipeSheet(r, true); }
    runImport(`Extract the recipe from this text:\n\n${$('#imp-txt').value}`, null, 'Reading…'); },

  openRecipe(id, mult) {
    if (Date.now() - swJust < 350) return;
    if (swOpen) { closeSwipe(); return; }
    recipeSheet(id, mult);
  },
  swipeDel(id) { deleteRecipe(id); },
  async pickPhoto(id, files) {
    const f = files && files[0]; if (!f) return;
    try {
      const { url } = await shrinkImage(f, 900);
      const prev = photos[id]; photos[id] = url;
      if (!savePhotos()) { if (prev) photos[id] = prev; else delete photos[id]; return; }
      render(); recipeSheet(id, undefined, true); toast('Photo added');
    } catch { toast("Couldn't read that photo"); }
  },
  async photoPack(files) {
    const f = files && files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); const pk = d.photos || d;
      const byTitle = {}; db.recipes.forEach((r) => (byTitle[r.title.trim().toLowerCase()] = r));
      let n = 0, miss = [];
      for (const [t, url] of Object.entries(pk)) {
        if (typeof url !== 'string' || !/^data:image\//.test(url)) continue;
        const r = byTitle[t.trim().toLowerCase()];
        if (r) { photos[r.id] = url; n++; } else miss.push(t);
      }
      if (!savePhotos()) return;
      closeSheet(); render();
      toast(n ? `Added ${n} photo${n === 1 ? '' : 's'}${miss.length ? ` · ${miss.length} recipe${miss.length === 1 ? '' : 's'} not found` : ''}` : 'No matching recipes — import the recipes first');
    } catch { toast("That isn't a photo pack file"); }
  },
  removePhoto(id) { delete photos[id]; savePhotos(); render(); recipeSheet(id, undefined, true); },
  toastAct() { const a = toastAct; $('#toast').hidden = true; toastAct = null; a?.fn(); },
  scale(id, d) { const r = db.recipes.find((x) => x.id === id); curServ = Math.max(1, curServ + d); recipeSheet(id, curServ / r.servings, true); },
  editRecipe(id) { editRecipeSheet(id ? db.recipes.find((r) => r.id === id) : null); },
  saveRecipe(ev, id, fromImport) {
    ev.preventDefault(); const f = new FormData(ev.target);
    const prev = db.recipes.find((r) => r.id === id) || pending || {};
    const ingredients = String(f.get('ing')).split('\n').map((l) => {
      const p = parseIngLine(l); if (!p) return null;
      const old = (prev.ingredients || []).find((i) => ingText(i) === l.trim() || i.name === p.name);
      return old ? { ...p, aisle: old.aisle || p.aisle, gluten: old.gluten || p.gluten, swap: old.swap || '' } : p;
    }).filter(Boolean);
    const num = (k) => (f.get(k) === '' ? null : +f.get(k));
    const hasM = ['cal', 'p', 'c', 'f'].some((k) => f.get(k) !== '');
    const r = {
      ...prev, id: id || prev.id || uid(), title: f.get('title').trim() || 'Untitled', servings: +f.get('servings') || 1,
      time: f.get('time'), category: CATS.includes(f.get('category')) ? f.get('category') : '', ingredients, steps: String(f.get('steps')).split('\n').map((s) => s.replace(/^\d+[.)]\s*/, '').trim()).filter(Boolean),
      macros: hasM ? { cal: num('cal') || 0, p: num('p') || 0, c: num('c') || 0, f: num('f') || 0, fiber: num('fiber') || 0 } : null,
      source: f.get('source'), created: prev.created || Date.now(),
      video: String(f.get('video') || '').trim(),
    };
    if (r.video !== (prev.video || '')) delete r.videoId;
    if (!hasM) r.macroNote = '';
    else if (prev.macros && ['cal', 'p', 'c', 'f'].some((k) => +prev.macros[k] !== +r.macros[k])) r.macroNote = 'Edited by you';
    usRecipe(r);
    const i = db.recipes.findIndex((x) => x.id === r.id);
    if (i >= 0) db.recipes[i] = r; else db.recipes.push(r);
    pending = null; save(); toast('Saved'); if (tab !== 'recipes') go('recipes'); else render();
    recipeSheet(r.id);
  },
  async estimate(id) {
    const r = db.recipes.find((x) => x.id === id); if (!r) return;
    const btn = $('#est-btn'); if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Estimating'; }
    if (!hasKey()) {
      try {
        if (!r.ingredients.length) throw new Error('Add ingredients first.');
        const { macros, missed } = await usdaEstimate(r, (p) => { if (btn) btn.innerHTML = `<span class="spinner"></span> Looking up ingredients ${Math.round(p * 100)}%`; });
        r.macros = macros; r.macroNote = 'Estimated from USDA data' + (missed.length ? ` · not found: ${missed.join(', ')}` : '') + '. Edit to fine-tune.';
        save(); render(); recipeSheet(id);
      } catch (e) { toast(e.message.includes('fetch') ? "Couldn't reach USDA — try again" : e.message); if (btn) { btn.disabled = false; btn.textContent = 'Estimate macros'; } }
      return;
    }
    try {
      const txt = await claude(`Estimate nutrition PER SERVING for this recipe (${r.servings} servings) using standard USDA-style values.\nIngredients:\n${r.ingredients.map((i) => '- ' + ingText(i)).join('\n')}\nRespond with ONLY JSON: {"cal":number,"p":number,"c":number,"f":number,"fiber":number}`, { max: 500 });
      const m = parseJSON(txt);
      r.macros = { cal: r0(m.cal), p: r1(m.p), c: r1(m.c), f: r1(m.f), fiber: r1(m.fiber) }; r.macroNote = 'Estimated by Claude.'; save(); render(); recipeSheet(id);
    } catch (e) { toast(e.message); if (btn) { btn.disabled = false; btn.textContent = 'Estimate macros'; } }
  },
  delRecipe(id) { closeSheet(); deleteRecipe(id); },
  toList(id, mult = 1) { const r = db.recipes.find((x) => x.id === id); addToList(r, mult); save(); toast(`Added ${r.ingredients.length} items to groceries`); },
  planPick(id) {
    const days = [...Array(7)].map((_, i) => addDays(today(), i));
    openSheet('Plan it for…', `<ul class="results">${days.map((d) => `
      <li><div class="grow"><b>${fmtDay(d, { weekday: 'long' })}</b><span>${fmtDay(d, { month: 'short', day: 'numeric' })}</span></div><button class="btn sm ghost" onclick="K.planAdd('${d}','${id}')">Add</button></li>`).join('')}</ul>`);
  },

  // plan
  week(n) { state.weekOff += n; render(); },
  planAdd(day, recipeId) {
    if (!recipeId) {
      if (!db.recipes.length) { toast('Add a recipe first'); return; }
      openSheet(fmtDay(day), `<ul class="results">${db.recipes.map((r) => `
        <li><div class="grow"><b>${rTitle(r)}</b><span>${r.macros ? macroLine(r.macros) : 'No macros yet'}</span></div><button class="btn sm ghost" onclick="K.planAdd('${day}','${r.id}')">Add</button></li>`).join('')}</ul>`);
      return;
    }
    (db.plan[day] ||= []).push({ id: uid(), recipeId }); save(); closeSheet(); toast(`Planned for ${fmtDay(day, { weekday: 'long' })}`); if (tab === 'plan') render();
  },
  planDel(day, id) { db.plan[day] = (db.plan[day] || []).filter((m) => m.id !== id); save(); render(); },
  weekToList() {
    const days = weekDays(); let n = 0;
    days.forEach((d) => (db.plan[d] || []).forEach((m) => { const r = db.recipes.find((x) => x.id === m.recipeId); if (r) { addToList(r, 1); n++; } }));
    save(); toast(n ? `Added ${n} recipe${n > 1 ? 's' : ''} to groceries` : 'Nothing planned this week');
  },

  // list
  listAdd(ev) {
    ev.preventDefault(); const v = $('#li-new').value.trim(); if (!v) return;
    const p = parseIngLine(v); mergeItem({ ...p, from: [] }); save(); render(); setTimeout(() => $('#li-new')?.focus(), 0);
  },
  moveItem(id) {
    const it = db.list.find((x) => x.id === id); if (!it) return;
    openSheet(it.name, `<p class="small muted" style="margin-top:-8px">Move to a different section. The app will remember it next time.</p>
      <div class="aisle-pick">${AISLES.map((a) => `<button class="${it.aisle === a ? 'on' : ''}" onclick="K.setAisle('${id}', '${a.replace(/'/g, "\\'")}')">${esc(a)}</button>`).join('')}</div>`);
  },
  setAisle(id, a) {
    const it = db.list.find((x) => x.id === id); if (!it) return;
    const k = normName(it.name);
    (db.aisleMap ||= {})[k] = a;
    db.list.forEach((x) => { if (normName(x.name) === k) x.aisle = a; });
    save(); closeSheet(); render(); toast(`Moved to ${a}`);
  },
  check(id) { const it = db.list.find((x) => x.id === id); if (it) it.done = !it.done; save(); render(); },
  listMenu() {
    openSheet('Groceries', `
      <div style="display:grid;gap:10px">
        <button class="btn ghost block" onclick="K.clearDone()">Clear checked items</button>
        <button class="btn ghost block" onclick="K.shareList()">Share or copy list</button>
        <button class="btn ghost block" onclick="K.clearList()">Clear everything</button>
      </div>`);
  },
  clearDone() { db.list = db.list.filter((x) => !x.done); save(); closeSheet(); render(); },
  clearList() { if (!confirm('Clear the whole grocery list?')) return; db.list = []; save(); closeSheet(); render(); },
  async shareList() {
    const by = groupList(db.list.filter((x) => !x.done));
    const text = Object.entries(by).map(([a, items]) => `${a}\n${items.map((i) => `- ${ingText(i)}`).join('\n')}`).join('\n\n');
    try { if (navigator.share) await navigator.share({ title: 'Groceries', text }); else { await navigator.clipboard.writeText(text); toast('Copied'); } } catch {}
    closeSheet();
  },

  // settings
  set(path, v) {
    const s = db.settings, parts = path.split('.');
    let o = s; while (parts.length > 1) o = o[parts.shift()];
    o[parts[0]] = typeof o[parts[0]] === 'number' ? +v : typeof o[parts[0]] === 'boolean' ? !!v : v;
    save();
  },
  saveKey() { db.settings.apiKey = $('#key').value.trim(); save(); render(); toast(db.settings.apiKey ? 'Key saved on this device' : 'Key removed'); },
  async testKey() {
    const b = $('#test-btn'); b.disabled = true; b.innerHTML = '<span class="spinner"></span>';
    try { await claude('Reply with the word ok.', { max: 10 }); toast('Connected ✓'); }
    catch (e) { toast(e.message); }
    b.disabled = false; b.textContent = 'Test';
  },
  async exportData() {
    const blob = new Blob([JSON.stringify({ ...db, settings: { ...db.settings, apiKey: '' }, photos }, null, 1)], { type: 'application/json' });
    const name = `kitchen-backup-${today()}.json`;
    const file = new File([blob], name, { type: 'application/json' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Kitchen backup' }); return; } } catch { return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  },
  importData(files) {
    const f = files[0]; if (!f) return;
    f.text().then((t) => {
      const d = JSON.parse(t); if (!d.recipes) throw 0;
      if (!confirm(`Restore ${d.recipes.length} recipes and your logs? This replaces what's on this device.`)) return;
      const key = db.settings.apiKey; const ph = d.photos; delete d.photos;
      db = Object.assign(defaults(), d); db.settings = Object.assign(defaults().settings, d.settings, { apiKey: key });
      if (ph && typeof ph === 'object') { photos = ph; savePhotos(); }
      save(); render(); toast('Restored');
    }).catch(() => toast("That file isn't a Kitchen backup"));
  },
  setP(k, v) { db.settings.profile[k] = k === 'birthday' ? v : +v; save(); render(); },
  applyPlan() { const c = calcTargets(); Object.assign(db.settings.targets, { cal: c.cal, p: c.p, c: c.c, f: c.f }); save(); render(); toast('Targets updated'); },
  weighIn() {
    openSheet('Log weight', `<form onsubmit="K.saveWeight(event)">
      <div class="grid2"><label class="field"><span>Weight (lb)</span><input id="w-lb" class="input" inputmode="decimal" value="${r1(latestWeight())}" required></label>
      <label class="field"><span>Date</span><input id="w-d" class="input" type="date" value="${today()}" max="${today()}"></label></div>
      <button class="btn block">Save</button></form>
      ${db.weights.length ? `<div class="label">History</div><ul class="entries">${db.weights.slice().sort((a, b) => b.d.localeCompare(a.d)).slice(0, 30).map((w) => `<li class="entry"><div class="grow">${fmtDay(w.d, { weekday: 'short', month: 'short', day: 'numeric' })}</div><span class="kc">${r1(w.lb)} lb</span><button class="x" onclick="K.delWeight('${w.d}')">×</button></li>`).join('')}</ul>` : ''}
      <p class="small muted">Weigh in first thing in the morning. Daily numbers bounce around — watch the 7-day average.</p>`);
  },
  saveWeight(ev) {
    ev.preventDefault(); const lb = parseFloat($('#w-lb').value), d = $('#w-d').value || today(); if (!lb) return;
    db.weights = db.weights.filter((w) => w.d !== d); db.weights.push({ d, lb }); save(); closeSheet(); render(); toast('Weight saved');
  },
  delWeight(d) { db.weights = db.weights.filter((w) => w.d !== d); save(); K.weighIn(); render(); },
  wipe() { if (!confirm('Erase everything on this device?')) return; localStorage.removeItem(KEY); db = defaults(); save(); render(); },
};

let pending = null, curServ = 1;
// ---------- recipe videos (TikTok / Instagram / Facebook / YouTube) ----------
const TITLE_VIDEOS = {
  'easy kalbi (korean short ribs)': 'https://www.tiktok.com/@406bbq/video/7705228479796661535',
  'crispy chicken caesar sandwich': 'https://www.instagram.com/reel/DfpoSTWzbOO/',
  'high-protein bulgogi rice bowl': 'https://www.tiktok.com/@cooklikeimbook/video/7717435180004216094',
  'taco mac & cheese': 'https://www.tiktok.com/@adamwolfefitness/video/7719937228729847053',
  'chicken chalupa supremes': 'https://www.tiktok.com/@thezachrocheleau/video/7720823585421413662',
  'creamy roasted tomato soup': 'https://www.tiktok.com/@foodiligence/video/7700619561606860045',
  'roasted al pastor tacos with homemade corn tortillas': 'https://www.tiktok.com/@foodiligence/video/7702193378762525966',
  'sweet and spicy chicken': 'https://www.tiktok.com/@foodiligence/video/7690228794019302669',
  'honey garlic pork belly': 'https://www.tiktok.com/@foodiligence/video/7660544197455285518',
  'texas-style green sauce': 'https://www.tiktok.com/@foodiligence/video/7642451278290865422',
  'pico de gallo': 'https://www.tiktok.com/@jose.elcook/video/7489187738613255455',
  'salsa taquera': 'https://www.tiktok.com/@jose.elcook/video/7386591451062390059',
  'chicken & andouille gumbo': 'https://www.tiktok.com/@onestopchop/video/7686985921509526815',
  'crispy spicy beef': 'https://www.tiktok.com/@fbfoods1/video/7690900165670079777',
  'pot roast with parmesan mashed potatoes': 'https://www.tiktok.com/@reviskitchenn/video/7684005349203922189',
  'pelato-style radiatori vodka pasta': 'https://www.tiktok.com/@harlzcookz/video/7682969753169693966',
  'dak bulgogi (korean chicken, freezer prep)': 'https://www.tiktok.com/@shreddedandfed/video/7701365943838002452',
  'slow cooker japanese chicken curry': 'https://www.tiktok.com/@kennedychugg/video/7688416120906222878',
  'slow cooker chicken alfredo tortellini soup': 'https://www.tiktok.com/@itsmeghankay/video/7692813001048542495',
  'mongolian style beef udon (dutch oven)': 'https://www.tiktok.com/@superfoodsguy/video/7706660690597088526',
  'cheesy buffalo chicken ranch taquitos': 'https://www.tiktok.com/@aussiefitness/video/7669896447185210632',
  'high-protein air fryer chicken fried rice': 'https://www.tiktok.com/@slowcooking4strength/video/7673664904020102431',
  'air fryer chicken fajita bowls': 'https://www.tiktok.com/@slowcooking4strength/video/7672922440124747039',
  'hot honey garlic chicken & broccoli': 'https://www.tiktok.com/@iricksnacks/video/7686529804455169293',
  'crockpot chicken tikka masala': 'https://www.tiktok.com/@406bbq/video/7696661122325220639',
  'dirty cabbage': 'https://www.tiktok.com/@lowcarblove/video/7680341335475326221',
  'braised chuck roast with leeks': 'https://www.tiktok.com/@yarindanieli/video/7683632920493411615',
  'roasted garlic parmesan chicken & rice bake': 'https://www.tiktok.com/@adamwolfefitness/video/7699872910168624397',
  'creamy chipotle steak & potatoes': 'https://www.tiktok.com/@jalalsamfit/video/7703648211633851670',
  'brothy beef bowls': 'https://www.tiktok.com/@ketorecipes/video/7695580265686600974',
  'garlic mashed potatoes': 'https://www.tiktok.com/@harlzcookz/video/7711547833991580941',
  'high-protein chicken fried rice bowl': 'https://www.tiktok.com/@makayla_thomas_fit/video/7652890711930506526',
  'sheet pan beef tacos with avocado lime crema': 'https://www.tiktok.com/@britacooks/video/7492924442243370270',
  'tajín steak & chicken freezer burritos': 'https://www.tiktok.com/@noahperlofit/video/7710392988135902495',
  'buffalo chicken mac & cheese': 'https://www.tiktok.com/@maxwelllington/video/7713775001379278094',
  'big batch buffalo chicken mac & cheese': 'https://www.tiktok.com/@stealth_health_life/video/7716340268307385630',
  'carne asada tacos': 'https://www.tiktok.com/@alexrioscooks/video/7371533629161360682',
  'crockpot mongolian beef & noodles': 'https://www.facebook.com/reel/1833924062076794/',
  'caramelised onion chicken pasta (one pan)': 'https://www.tiktok.com/@panaceapalm/video/7703998545505914134',
  'high-protein beef burritos': 'https://www.tiktok.com/@louishowardpt/video/7708832343015902497',
  'cheesy gordita crunch bowls': 'https://www.tiktok.com/@austinranard/video/7701741645267569950',
  'steak & potato freezer burritos': 'https://www.tiktok.com/@noahperlofit/video/7697435218717789471',
  'jalapeño popper chicken wraps': 'https://www.tiktok.com/@hunt4shredz/video/7706270283035970830',
  '20-minute honey garlic chicken': 'https://www.tiktok.com/@ice.karimcooks/video/7696671847152176397',
  'lighter thai red curry chicken': 'https://www.tiktok.com/@shreddedandfed/video/7706257777785605396',
  'chicken al pastor (freezer prep)': 'https://www.tiktok.com/@shreddedandfed/video/7677632790044642577',
  'slow cooker honey teriyaki chicken & rice bowls': 'https://www.tiktok.com/@stealth_health_life/video/7433199223354510622',
  'chipotle chicken bacon rolls': 'https://www.tiktok.com/@fairfiteats/video/7708488817073736990',
  'kind of green salsa': 'https://www.tiktok.com/@.faany.l/video/7678853999738588447',
  'steak & queso street corn bowl': 'https://www.tiktok.com/@hunt4shredz/video/7694690164265815310',
};
const isVideoUrl = (u) => /^https:\/\/([\w-]+\.)?(tiktok\.com|instagram\.com|facebook\.com|fb\.watch|youtube\.com|youtu\.be)\//i.test(String(u || ''));
const vidOf = (r) => (isVideoUrl(r.video) && r.video) || TITLE_VIDEOS[String(r.title || '').toLowerCase().trim()] || (isVideoUrl(r.source) ? r.source : '');
async function tiktokId(url) {
  const m = url.match(/\/(?:video|photo|v)\/(\d{8,})/); if (m) return m[1];
  const o = 'https://www.tiktok.com/oembed?url=' + encodeURIComponent(url);
  let j = null;
  try { const res = await fetch(o); if (res.ok) j = await res.json(); } catch {}
  if (!j) { try { j = JSON.parse(await fetchPage(o)); } catch {} }
  const id = j && (j.embed_product_id || (String(j.html || '').match(/data-video-id="(\d+)"/) || [])[1]);
  if (!id) throw new Error('no id');
  return String(id);
}
async function embedSrc(r) {
  const u = vidOf(r);
  if (/tiktok\.com/i.test(u)) {
    if (!r.videoId || r.videoFor !== u) { r.videoId = await tiktokId(u); r.videoFor = u; save(); }
    return `https://www.tiktok.com/player/v1/${r.videoId}?autoplay=1&description=1&music_info=0&rel=0&closed_caption=1`;
  }
  if (/instagram\.com/i.test(u)) { const m = u.match(/\/(reel|p|tv)\/([\w-]+)/); if (m) return `https://www.instagram.com/${m[1]}/${m[2]}/embed/`; }
  if (/facebook\.com|fb\.watch/i.test(u)) return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u)}&show_text=false&autoplay=true`;
  const y = u.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/); if (y) return `https://www.youtube-nocookie.com/embed/${y[1]}?autoplay=1&playsinline=1`;
  throw new Error('unsupported');
}

function recipeSheet(id, mult = 1, keep) {
  const r = db.recipes.find((x) => x.id === id); if (!r) return;
  if (!keep) curServ = r.servings;
  mult = curServ / r.servings;
  const m = r.macros, gfs = recipeGF(r);
  const flagged = r.ingredients.filter((i) => (i.gluten || glutenCheck(i.name)) !== 'no');
  openSheet('', `
    ${safeUrl(imgOf(r)) ? `<div class="hero"><img src="${safeUrl(imgOf(r))}" alt="" onerror="this.parentNode.remove()"></div>` : ''}
    <div class="photo-row">
      <label class="link small">${imgOf(r) ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" hidden onchange="K.pickPhoto('${r.id}', this.files)"></label>
      ${photos[r.id] ? `<button class="link small" style="color:var(--ink-3)" onclick="K.removePhoto('${r.id}')">Remove my photo</button>` : ''}
    </div>
    <div class="rhead"><div class="chips"><span class="chip">${esc(catOf(r))}</span>${isLowCarb(r) ? `<span class="chip lc">Low carb · ${r0(netCarbs(r))}g net</span>` : ''}${gfChip(r)}${r.time ? `<span class="chip">${esc(r.time)}</span>` : ''}</div>
      <h2>${rTitle(r)}</h2>
      ${r.source ? `<div class="small muted">${/^https?:/.test(r.source) ? `<a href="${esc(r.source)}" target="_blank" rel="noopener" style="color:inherit">${esc(new URL(r.source).hostname.replace('www.', ''))}</a>` : esc(r.source)}</div>` : ''}
    </div>
    ${vidOf(r) ? `<div class="vid" id="vid-box"><button class="vid-btn" onclick="K.playVideo('${r.id}')"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>Watch the video</button></div>` : ''}
    ${m ? `<div class="mstrip"><div><b>${r0(m.cal)}</b><span>cal</span></div><div><b>${r0(m.p)}g</b><span>protein</span></div><div><b>${r0(m.c)}g</b><span>carbs${m.fiber ? ` · ${r0(Math.max(0, m.c - m.fiber))} net` : ''}</span></div><div><b>${r0(m.f)}g</b><span>fat</span></div></div>
      <p class="small muted" style="margin:-8px 0 0">Per serving${r.servings > 1 ? ` · makes ${r.servings}` : ''}${r.macroNote ? ' · ' + esc(r.macroNote) : ''} <button class="link small" id="est-btn" onclick="K.estimate('${r.id}')">Re-estimate</button></p>`
      : `<div class="note" style="margin:16px 0 10px">No macros yet. Estimate them from the ingredients, or type them in with Edit.</div>
         <button class="btn block" id="est-btn" onclick="K.estimate('${r.id}')">Estimate macros</button>`}
    <div class="actions">
      <button class="btn" onclick="K.logRecipe('${r.id}')">Log a serving</button>
      <button class="btn ghost" onclick="K.toList('${r.id}', ${mult})">Add to list</button>
      <button class="btn ghost" onclick="K.planPick('${r.id}')">Plan it</button>
      <button class="btn ghost" onclick="K.editRecipe('${r.id}')">Edit</button>
    </div>
    <div class="label">Ingredients
      <span class="servings"><button onclick="K.scale('${r.id}',-1)">−</button><span class="small">${curServ} serving${curServ > 1 ? 's' : ''}</span><button onclick="K.scale('${r.id}',1)">+</button></span>
    </div>
    <ul class="ing">${r.ingredients.map((i) => {
      const g = db.settings.gf ? (i.gluten || glutenCheck(i.name)) : 'no';
      return `<li class="${g !== 'no' ? 'flag' : ''}"><span class="q">${esc([fmtQty(i.qty != null ? i.qty * mult : null), unitLabel(i.unit, i.qty != null ? i.qty * mult : null)].filter(Boolean).join(' '))}</span>
        <span class="n">${esc(i.name)}${g !== 'no' ? `<span class="swap">${g === 'yes' ? 'Contains gluten' : 'May contain gluten'}${i.swap ? ' — try ' + esc(i.swap) : ''}</span>` : ''}</span></li>`;
    }).join('')}</ul>
    ${db.settings.gf && gfs === 'gf' && r.ingredients.length ? `<div class="note ok">No gluten ingredients spotted. Still check labels on packaged items.</div>` : ''}
    ${r.steps.length ? `<div class="label">Steps</div><ol class="steps">${r.steps.map((s) => `<li><span>${esc(s)}</span></li>`).join('')}</ol>` : ''}
    ${r.notes ? `<p class="small muted">${esc(r.notes)}</p>` : ''}
    <div class="hr"></div>
    <button class="link" style="color:var(--ink-3)" onclick="K.delRecipe('${r.id}')">Delete recipe</button>
  `);
}

function editRecipeSheet(r, fromImport) {
  const isNew = !r || fromImport;
  if (fromImport) pending = r;
  r = r || { title: '', servings: 2, time: '', ingredients: [], steps: [], macros: null, source: '' };
  const m = r.macros || {};
  const id = fromImport ? '' : r.id || '';
  openSheet(fromImport ? 'Check it over' : isNew ? 'New recipe' : 'Edit recipe', `
    ${fromImport ? `<p class="small muted" style="margin-top:-6px">Imported. Fix anything that looks off, then save.</p>` : ''}
    <form onsubmit="K.saveRecipe(event,'${id}',${!!fromImport})">
      <label class="field"><span>Title</span><input name="title" class="input" value="${esc(r.title)}" required></label>
      <div class="grid2">
        <label class="field"><span>Servings</span><input name="servings" class="input" inputmode="numeric" value="${esc(r.servings)}"></label>
        <label class="field"><span>Time</span><input name="time" class="input" value="${esc(r.time)}" placeholder="30 min"></label>
      </div>
      <label class="field"><span>Category</span><select name="category" class="input">
        <option value="">Automatic${r.title ? ` (${esc(guessCategory(r))})` : ''}</option>
        ${CATS.map((c) => `<option ${r.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <label class="field"><span>Ingredients — one per line</span><textarea name="ing" class="input" style="min-height:170px" placeholder="1 lb chicken thighs&#10;2 tbsp olive oil&#10;3 cloves garlic">${esc(r.ingredients.map((i) => ingText(i)).join('\n'))}</textarea></label>
      <label class="field"><span>Steps — one per line</span><textarea name="steps" class="input" placeholder="Season the chicken…">${esc(r.steps.join('\n'))}</textarea></label>
      <span class="small muted">Macros per serving — leave blank and tap Estimate after saving</span>
      <div class="grid4" style="margin-top:6px">
        <label class="field"><span>Cal</span><input name="cal" class="input" inputmode="decimal" value="${m.cal ?? ''}"></label>
        <label class="field"><span>Protein</span><input name="p" class="input" inputmode="decimal" value="${m.p ?? ''}"></label>
        <label class="field"><span>Carbs</span><input name="c" class="input" inputmode="decimal" value="${m.c ?? ''}"></label>
        <label class="field"><span>Fat</span><input name="f" class="input" inputmode="decimal" value="${m.f ?? ''}"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Fiber</span><input name="fiber" class="input" inputmode="decimal" value="${m.fiber ?? ''}"></label>
        <label class="field"><span>Source</span><input name="source" class="input" value="${esc(r.source)}" placeholder="Link or cookbook"></label>
      </div>
      <label class="field"><span>Video link (TikTok, Instagram, Facebook, YouTube)</span><input name="video" class="input" type="url" inputmode="url" value="${esc(vidOf(r))}" placeholder="https://www.tiktok.com/t/…"></label>
      <button class="btn accent block">Save recipe</button>
    </form>`);
}

// ---------- PLAN ----------
function weekDays() {
  const d = new Date(today() + 'T12:00:00'); const dow = (d.getDay() + 6) % 7;
  const mon = addDays(today(), -dow + state.weekOff * 7);
  return [...Array(7)].map((_, i) => addDays(mon, i));
}
function vPlan() {
  const days = weekDays(), t = today();
  let tot = { cal: 0, n: 0 };
  const html = days.map((d) => {
    const meals = (db.plan[d] || []).map((m) => ({ ...m, r: db.recipes.find((x) => x.id === m.recipeId) })).filter((m) => m.r);
    meals.forEach((m) => { tot.n++; });
    return `<div class="day"><div class="dh"><span class="dn ${d === t ? 'today' : ''}">${fmtDay(d, { weekday: 'long' })}</span>
      <button class="link" onclick="K.planAdd('${d}')">+ Add</button></div>
      ${meals.length ? `<div class="meals">${meals.map((m) => `<div class="meal"><span class="grow" onclick="K.openRecipe('${m.r.id}')">${rTitle(m.r)}${m.r.macros ? `<span class="small muted"> · ${r0(m.r.macros.cal)} cal</span>` : ''}</span><button class="x" onclick="K.planDel('${d}','${m.id}')" aria-label="Remove">×</button></div>`).join('')}</div>` : ''}
    </div>`;
  }).join('');
  return `
  <div class="date-nav"><button onclick="K.week(-1)">‹</button><span class="d">${fmtDay(days[0], { month: 'short', day: 'numeric' })} – ${fmtDay(days[6], { month: 'short', day: 'numeric' })}</span><button onclick="K.week(1)">›</button></div>
  ${html}
  <button class="btn block" style="margin-top:22px" onclick="K.weekToList()" ${tot.n ? '' : 'disabled'}>Add this week to groceries</button>`;
}

// ---------- LIST ----------
const normName = (n) => String(n).toLowerCase().replace(/\(.*?\)/g, '').replace(/,.*$/, '').replace(/\b(fresh|large|small|medium|chopped|diced|minced|sliced|optional|boneless|skinless|organic)\b/g, '').replace(/\s+/g, ' ').trim().replace(/(es|s)$/, '');
const WT = { g: 1, kg: 1000, oz: 28.35, lb: 453.6 };
function mergeItem(it) {
  it = usIng(it);
  const n = normName(it.name);
  const same = db.list.filter((x) => !x.done && normName(x.name) === n);
  const ex = same.find((x) => (x.unit || '') === (it.unit || ''))
    || same.find((x) => WT[x.unit] && WT[it.unit])
    || same.find((x) => it.qty == null || x.qty == null);
  if (ex) {
    if (it.qty != null && ex.qty != null) {
      ex.qty += (ex.unit || '') === (it.unit || '') ? it.qty : (it.qty * WT[it.unit]) / WT[ex.unit];
      if (ex.unit === 'g' && ex.qty >= 900) { ex.qty = ex.qty / 453.6; ex.unit = 'lb'; }
      if (ex.unit === 'oz' && ex.qty >= 16) { ex.qty = ex.qty / 16; ex.unit = 'lb'; }
    } else if (it.qty != null && ex.qty == null) { ex.qty = it.qty; ex.unit = it.unit || ''; }
    if (ex.unit && WT[ex.unit] && ex.unit !== 'g') ex.qty = Math.round(ex.qty * 100) / 100;
    ex.from = [...new Set([...(ex.from || []), ...(it.from || [])])];
  } else {
    const mine = db.aisleMap?.[normName(it.name)];
    const aisle = mine || (it.aisle && it.aisle !== 'Other' && AISLES.includes(it.aisle) ? it.aisle : guessAisle(it.name));
    db.list.push({ id: uid(), name: it.name, qty: it.qty ?? null, unit: it.unit || '', aisle, done: false, from: it.from || [] });
  }
}
const NOT_GROCERY = /^\s*((cold|warm|hot|boiling|ice) )?water\b|^\s*ice( cubes)?\b|^\s*water \(/i;
function addToList(r, mult = 1) {
  r.ingredients.filter((i) => !NOT_GROCERY.test(i.name || '')).forEach((i) => mergeItem({ ...i, qty: i.qty != null ? i.qty * mult : null, from: [r.title] }));
}
function groupList(items) {
  const by = {}; items.forEach((i) => (by[i.aisle || 'Other'] ||= []).push(i));
  return Object.fromEntries(AISLES.filter((a) => by[a]).map((a) => [a, by[a].sort((x, y) => x.name.localeCompare(y.name))]));
}
function vList() {
  db.list.forEach((x) => { if (!x.aisle || x.aisle === 'Other' || !AISLES.includes(x.aisle)) x.aisle = guessAisle(x.name); });
  const open = db.list.filter((x) => !x.done), done = db.list.filter((x) => x.done);
  const row = (i) => `<div class="li ${i.done ? 'done' : ''}"><button class="ck" onclick="K.check('${i.id}')" aria-label="Check"></button>
    <div class="tx" onclick="K.moveItem('${i.id}')">${esc(i.name)}${i.from?.length ? `<span class="from">${esc(i.from.join(', '))}</span>` : ''}</div>
    <span class="q">${esc([fmtQty(i.qty), unitLabel(i.unit, i.qty)].filter(Boolean).join(' '))}</span></div>`;
  return `
  <form class="addrow" onsubmit="K.listAdd(event)"><input id="li-new" class="input" placeholder="Add an item (e.g. 2 lb ground turkey)" enterkeyhint="done"><button class="btn">Add</button></form>
  ${!db.list.length ? `<div class="empty"><h3>Nothing to buy</h3><p>Open a recipe and tap <b>Add to list</b>, or plan your week and add it all at once.</p></div>` : ''}
  ${Object.entries(groupList(open)).map(([a, items]) => `<div class="label">${esc(a)}</div>${items.map(row).join('')}`).join('')}
  ${done.length ? `<div class="label">In the cart · ${done.length} <button class="link" onclick="K.clearDone()">Clear</button></div>${done.map(row).join('')}` : ''}`;
}

// ---------- SETTINGS ----------
function goalSettings() {
  const P = db.settings.profile, c = calcTargets();
  const ft = Math.floor(P.heightIn / 12), inch = P.heightIn % 12;
  return `
  <div class="grid2">
    <label class="field"><span>Start weight (lb)</span><input class="input" inputmode="decimal" value="${P.startWeight}" onchange="K.setP('startWeight', this.value)"></label>
    <label class="field"><span>Goal weight (lb)</span><input class="input" inputmode="decimal" value="${P.goalWeight}" onchange="K.setP('goalWeight', this.value)"></label>
    <label class="field"><span>Height</span><select class="input" onchange="K.setP('heightIn', this.value)">${[...Array(25)].map((_, i) => 60 + i).map((h) => `<option value="${h}" ${+P.heightIn === h ? 'selected' : ''}>${Math.floor(h / 12)}'${h % 12}"</option>`).join('')}</select></label>
    <label class="field"><span>Birthday</span><input class="input" type="date" value="${P.birthday}" onchange="K.setP('birthday', this.value)"></label>
  </div>
  <label class="field"><span>Activity</span><select class="input" onchange="K.setP('activity', this.value)">
    ${[[1.2, 'Mostly sitting'], [1.375, 'Light — walks most days'], [1.55, 'Moderate — workouts 3–5x/week'], [1.725, 'Very active']].map(([v, n]) => `<option value="${v}" ${+P.activity === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="field"><span>Pace</span><select class="input" onchange="K.setP('pace', this.value)">
    ${[[0.5, '½ lb a week'], [1, '1 lb a week'], [1.5, '1½ lb a week']].map(([v, n]) => `<option value="${v}" ${+P.pace === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <div class="note ok" style="margin-top:0">At ${r1(latestWeight())} lb, age ${c.age}, you burn about <b>${c.tdee.toLocaleString()}</b> cal/day. Plan: <b>${c.cal.toLocaleString()} cal · ${c.p}P · ${c.c}C · ${c.f}F</b>.
    <button class="link" style="display:block;margin-top:6px" onclick="K.applyPlan()">Use these as my targets</button></div>`;
}
function vSettings() {
  const s = db.settings, T = s.targets;
  const masked = s.apiKey ? s.apiKey.slice(0, 10) + '…' + s.apiKey.slice(-4) : '';
  return `
  <div class="label" style="margin-top:6px">Your goal</div>
  ${goalSettings()}
  <div class="label">Daily targets</div>
  <div class="grid4">
    ${[['cal', 'Calories'], ['p', 'Protein g'], ['c', 'Carbs g'], ['f', 'Fat g']].map(([k, n]) => `<label class="field"><span>${n}</span><input class="input" inputmode="numeric" value="${T[k]}" onchange="K.set('targets.${k}', this.value)"></label>`).join('')}
  </div>
  <label class="field" style="max-width:25%"><span>Fiber g</span><input class="input" inputmode="numeric" value="${T.fiber ?? 30}" onchange="K.set('targets.fiber', this.value)"></label>
  <label class="row" style="justify-content:space-between;padding:6px 0"><span>Show net carbs</span><input type="checkbox" ${s.showNet ? 'checked' : ''} onchange="K.set('showNet', this.checked)"></label>

  <div class="label">Eating style</div>
  <label class="row" style="justify-content:space-between;padding:6px 0"><span>Gluten-friendly flags<br><span class="small muted">Mark gluten in recipes and suggest swaps</span></span><input type="checkbox" ${s.gf ? 'checked' : ''} onchange="K.set('gf', this.checked)"></label>
  <label class="field" style="margin-top:10px"><span>Fasting schedule</span>
    <select class="input" onchange="K.set('fastHours', this.value)">${[12, 14, 16, 18, 20].map((h) => `<option value="${h}" ${+s.fastHours === h ? 'selected' : ''}>${h}:${24 - h}</option>`).join('')}</select></label>

  <div class="label">Claude (optional upgrade)</div>
  <p class="small muted" style="margin-top:0">Not required. Adds restaurant lookups and "describe what I ate", and makes link, screenshot and macro results more accurate. Get a key at console.anthropic.com → API Keys. It's stored only on this device.</p>
  ${s.apiKey ? `<div class="row"><span class="grow" style="font-family:ui-monospace,monospace;font-size:14px">${esc(masked)}</span><button class="btn sm ghost" id="test-btn" onclick="K.testKey()">Test</button><button class="btn sm ghost" onclick="document.getElementById('key').value='';K.saveKey()">Remove</button></div><input id="key" type="hidden" value="">`
    : `<div class="row"><input id="key" class="input grow" type="password" placeholder="sk-ant-…" autocomplete="off"><button class="btn" onclick="K.saveKey()">Save</button></div>`}
  <label class="field" style="margin-top:12px"><span>Model</span>
    <select class="input" onchange="K.set('model', this.value)">
      ${[['claude-sonnet-5-5', 'Sonnet 5.5 — recommended'], ['claude-haiku-5-5', 'Haiku 5.5 — cheapest'], ['claude-opus-5-5', 'Opus 5.5 — most accurate']].map(([v, n]) => `<option value="${v}" ${s.model === v ? 'selected' : ''}>${n}</option>`).join('')}
    </select></label>

  <div class="label">Free lookups</div>
  <p class="small muted" style="margin-top:0">Macro estimates without Claude use USDA's free food database. It works out of the box with a shared demo key (limited lookups per hour). For more, get your own free key at api.data.gov/signup and paste it here.</p>
  <label class="field"><span>USDA key (optional)</span><input class="input" value="${esc(s.usdaKey || '')}" placeholder="DEMO_KEY" autocomplete="off" onchange="K.set('usdaKey', this.value.trim())"></label>

  <div class="label">Your data</div>
  <p class="small muted" style="margin-top:0">Everything is saved on this phone. Export a backup now and then, or to move to a new device.</p>
  <div class="grid2">
    <button class="btn ghost" onclick="K.exportData()">Export backup</button>
    <label class="btn ghost">Restore<input type="file" accept="application/json,.json" hidden onchange="K.importData(this.files)"></label>
  </div>
  <button class="link" style="color:var(--ink-3);margin-top:22px" onclick="K.wipe()">Erase all data</button>
  <p class="small muted" style="margin-top:28px">${db.recipes.length} recipes · ${Object.values(db.log).reduce((a, l) => a + l.length, 0)} log entries</p>`;
}


// ---------- pull to refresh ----------
(() => {
  const el = $('#ptr'), MAX = 110, TRIG = 70;
  let y0 = null, d = 0, busy = false;
  const set = (px, op) => { el.style.transform = `translateY(${px}px) rotate(${px * 3}deg)`; el.style.opacity = op; };
  window.addEventListener('touchstart', (e) => {
    if (busy || window.scrollY > 0 || !$('#sheet-wrap').hidden || e.touches.length > 1) { y0 = null; return; }
    y0 = e.touches[0].clientY; d = 0; el.classList.remove('anim');
  }, { passive: true });
  window.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    d = Math.max(0, e.touches[0].clientY - y0);
    if (window.scrollY > 0) { y0 = null; return; }
    const pull = Math.min(MAX, d * 0.5);
    set(pull - 60, Math.min(1, pull / TRIG));
    el.classList.toggle('ready', pull >= TRIG);
  }, { passive: true });
  window.addEventListener('touchend', async () => {
    if (y0 == null) return; y0 = null;
    el.classList.add('anim');
    if (Math.min(MAX, d * 0.5) < TRIG) { set(-70, 0); return; }
    busy = true; el.classList.add('spin'); set(10, 1);
    try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
    saveUI(); setTimeout(() => location.reload(), 350);
  });
})();

// recipe codes from Claude chats: plain JSON (or base64url JSON) with title + ingredients
// ---------- shared imports (imports/*.json in the repo) ----------
async function fetchImport(name) {
  if (name.toLowerCase() !== 'all') {
    const r = await fetch(`imports/${name}.json`, { cache: 'no-store' }); if (!r.ok) throw new Error('missing'); return r.text();
  }
  const ix = await fetch('imports/index.json', { cache: 'no-store' }); if (!ix.ok) throw new Error('missing');
  const files = await ix.json();
  const parts = await Promise.all(files.map((f) => fetch(`imports/${f}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])).catch(() => [])));
  return JSON.stringify(parts.flatMap((x) => (Array.isArray(x) ? x : [x])));
}
function addRecipesBulk(code) {
  const have = new Set(db.recipes.map((r) => r.title.trim().toLowerCase()));
  const seen = new Set();
  const add = code.filter((r) => { const t = r.title.trim().toLowerCase(); if (have.has(t) || seen.has(t)) return false; seen.add(t); return true; });
  add.forEach((r, i) => { r.created = Date.now() + i; db.recipes.push(r); });
  save(); state.recipeQ = ''; state.cat = ''; go('recipes');
  const skipped = code.length - add.length;
  toast(add.length ? `Added ${add.length} recipe${add.length === 1 ? '' : 's'}${skipped ? ` · ${skipped} already saved` : ''}` : `You already have all ${code.length}`);
}

function recipeFromCode(raw) {
  raw = String(raw || '').trim();
  if (!raw) return null;
  let txt = raw.replace(/^```(?:json)?|```$/g, '').trim();
  if (!/^[\[{]/.test(txt)) {
    if (!/^[A-Za-z0-9_\-]+=*$/.test(txt) || txt.length < 40) return null;
    try { const b = txt.replace(/-/g, '+').replace(/_/g, '/'); txt = new TextDecoder().decode(Uint8Array.from(atob(b + '='.repeat((4 - b.length % 4) % 4)), (c) => c.charCodeAt(0))); } catch { return null; }
  }
  try {
    const o = JSON.parse(txt);
    if (Array.isArray(o)) { const rs = o.filter((x) => x && x.title && Array.isArray(x.ingredients)).map((x) => { const r = normalizeRecipe(x); r.id = uid(); return r; }); return rs.length ? rs : null; }
    if (!o || !o.title || !Array.isArray(o.ingredients)) return null; const r = normalizeRecipe(o); r.id = uid(); return r;
  } catch { return null; }
}

// ---------- boot ----------
(() => { const ids = new Set(db.recipes.map((r) => r.id)); let ch = false; for (const k in photos) if (!ids.has(k)) { delete photos[k]; ch = true; } if (ch) savePhotos(); })();
document.querySelectorAll('#tabs button[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
render();
requestAnimationFrame(() => { if (state._scroll) window.scrollTo(0, state._scroll); uiReady = true; saveUI(); });
(() => { // #log=<code> link: preview first, never auto-log (avoids double logs on reload)
  const m = location.hash.match(/^#log=(.+)$/); if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  try { openSheet('Log food', mealPreview(decodeMeal(decodeURIComponent(m[1])))); }
  catch { toast("That meal link didn't work"); }
})();

// Auto-sync: new shared recipes (imports/*.json) show up on their own. Each title is offered once,
// so anything you delete stays deleted. On the very first sync only the family recipes are added.
async function autoSync() {
  try {
    const ix = await fetch('imports/index.json', { cache: 'no-store' }); if (!ix.ok) return;
    const files = await ix.json();
    const lists = await Promise.all(files.map((f) => fetch(`imports/${f}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])).then((x) => ({ f, x: Array.isArray(x) ? x : [x] })).catch(() => ({ f, x: [] }))));
    const key = (t) => String(t || '').trim().toLowerCase();
    const first = !Array.isArray(db.seenImports);
    const seen = new Set(first ? [] : db.seenImports);
    if (first) lists.forEach(({ f, x }) => { if (f !== 'family.json') x.forEach((o) => seen.add(key(o.title))); });
    const have = new Set(db.recipes.map((r) => key(r.title)));
    const add = [];
    lists.forEach(({ x }) => x.forEach((o) => {
      const k = key(o.title); if (!k || seen.has(k)) return; seen.add(k);
      if (have.has(k) || !Array.isArray(o.ingredients)) return;
      const r = normalizeRecipe(o); r.id = uid(); r.created = Date.now() + add.length; add.push(r); have.add(k);
    }));
    db.seenImports = [...seen];
    if (add.length) db.recipes.push(...add);
    save();
    if (add.length) { render(); toast(`Added ${add.length} new recipe${add.length === 1 ? '' : 's'}`); }
  } catch {}
}
setTimeout(autoSync, 800);
function hashImport() { // #import=<name> link (e.g. #import=all): adds any shared recipes you don't have yet; titles you already have are skipped
  const m = location.hash.match(/^#import=([\w-]+)$/i); if (!m) return; m[1] = m[1].toLowerCase();
  history.replaceState(null, '', location.pathname + location.search);
  toast('Adding recipes…');
  fetchImport(m[1]).then((raw) => { const code = recipeFromCode(raw); if (Array.isArray(code)) addRecipesBulk(code); else if (code) addRecipesBulk([code]); else toast("That import link didn't work"); })
    .catch(() => toast("That import link didn't work"));
}
hashImport(); window.addEventListener('hashchange', hashImport);
(() => { // #recipe=<code> link: opens the review screen, nothing saved until you tap Save
  const m = location.hash.match(/^#recipe=(.+)$/); if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  const r = recipeFromCode(decodeURIComponent(m[1]));
  if (r) { go('recipes'); editRecipeSheet(r, true); } else toast("That recipe link didn't work");
})();
document.addEventListener('visibilitychange', () => { if (!document.hidden && tab === 'today') { if (state.day > today()) state.day = today(); render(); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
