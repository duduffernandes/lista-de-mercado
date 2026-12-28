// Funções puras (sem DOM, sem rede) — testadas em tests/logic.test.js
import { PRODUCTS, CATEGORY_NAMES } from "./catalog.js?v=11";

const UNIT_WORDS = {
  un: ["un", "un"], kg: ["kg", "kg"], g: ["g", "g"], l: ["L", "L"],
  maco: ["maço", "maços"], dz: ["dúzia", "dúzias"], bandeja: ["bandeja", "bandejas"], pct: ["pacote", "pacotes"],
};

export const fmtNum = (n, max = 3) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: max });
export const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** "1,5" -> 1.5 ; "1.234,56" -> 1234.56 ; inválido, negativo (ou zero sem allowZero) -> null */
export function parseNum(v, { allowZero = false } = {}) {
  if (v == null) return null;
  let s = String(v).trim().replace(/\s|R\$/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)) return null;
  return n;
}

export function fmtQty(q, unit = "un") {
  const [one, many] = UNIT_WORDS[unit] || UNIT_WORDS.un;
  const n = Number(q);
  return `${fmtNum(n)} ${n > 1 && !["un", "kg", "g", "l"].includes(unit) ? many : one}`;
}

export function stepFor(unit) {
  return { kg: 0.1, g: 50, l: 0.5 }[unit] ?? 1;
}

/** Rótulo do preço: por kg (kg e g), por litro, ou por unidade */
export function priceLabel(unit) {
  return unit === "kg" || unit === "g" ? "/kg" : unit === "l" ? "/L" : " cada";
}

export function lineTotal(item) {
  if (item.unit_price == null) return 0;
  const q = Number(item.quantity) * (item.unit === "g" ? 0.001 : 1);
  return Number(item.unit_price) * q;
}

export function nameKey(name) {
  return String(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}

export function searchCatalog(q, limit = 8, extra = []) {
  const k = nameKey(q);
  if (!k) return [];
  const scored = [];
  for (const p of [...extra, ...PRODUCTS]) {
    const pk = nameKey(p.name);
    const i = pk.indexOf(k);
    if (i === -1) continue;
    scored.push([i === 0 ? 0 : pk.includes(" " + k) ? 1 : 2, pk.length, p]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return scored.slice(0, limit).map((s) => s[2]);
}

export function findProduct(name) {
  const k = nameKey(name);
  return PRODUCTS.find((p) => nameKey(p.name) === k) || null;
}

/** Agrupa na ordem dos setores; dentro do grupo, não pegos primeiro */
export function groupItems(items) {
  const order = new Map(CATEGORY_NAMES.map((c, i) => [c, i]));
  const groups = new Map();
  for (const it of items) {
    if (!groups.has(it.category)) groups.set(it.category, []);
    groups.get(it.category).push(it);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (order.get(a) ?? 99) - (order.get(b) ?? 99))
    .map(([cat, list]) => ({ cat, items: list.sort((a, b) => Number(a.checked) - Number(b.checked)) }));
}

export function progress(items) {
  const total = items.length;
  const done = items.filter((i) => i.checked).length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Gasto (valor pago) dos últimos `n` meses, do mais antigo ao atual */
export function monthlySpend(lists, now = new Date(), n = 6) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: MONTHS[d.getMonth()], total: 0 });
  }
  const idx = new Map(out.map((m, i) => [m.key, i]));
  for (const l of lists) {
    if (!l.finished_at || l.paid_total == null) continue;
    const d = new Date(l.finished_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (idx.has(key)) out[idx.get(key)].total += Number(l.paid_total);
  }
  return out;
}

/** Último preço pago por item (lista de compras finalizadas com items) */
export function lastPrices(doneLists) {
  const m = new Map();
  const sorted = [...doneLists].sort((a, b) => String(a.finished_at).localeCompare(String(b.finished_at)));
  for (const l of sorted) {
    for (const it of l.items || []) {
      if (it.unit_price == null) continue;
      m.set(nameKey(it.name), { price: Number(it.unit_price), unit: it.unit, date: l.finished_at, place: l.place_name || null });
    }
  }
  return m;
}

/** Itens mais comprados no histórico */
export function frequentItems(doneLists, limit = 12) {
  const m = new Map();
  for (const l of doneLists) {
    for (const it of l.items || []) {
      const k = nameKey(it.name);
      const cur = m.get(k);
      if (cur) cur.count++;
      else m.set(k, { name: it.name, unit: it.unit, quantity: it.quantity, category: it.category, emoji: it.emoji, count: 1 });
    }
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
}

/** "≈ 13 unidades" (peso -> unidades) ou "≈ 0,7 kg" (unidades -> peso) para itens com peso médio conhecido */
export function unitHint(item) {
  const p = findProduct(item.name);
  if (!p?.g) return "";
  const q = Number(item.quantity);
  if (item.unit === "kg") return `≈ ${Math.max(1, Math.round((q * 1000) / p.g))} unidades`;
  if (item.unit === "g") return `≈ ${Math.max(1, Math.round(q / p.g))} unidades`;
  if (item.unit === "un") return `≈ ${fmtNum((q * p.g) / 1000, 1)} kg`;
  return "";
}

export function estimate(items) {
  return items.reduce((s, i) => s + lineTotal(i), 0);
}

// ---------- Receitas ----------
const WEIGHT = new Set(["kg", "g"]);
const compatible = (a, b) => a === b || (WEIGHT.has(a) && WEIGHT.has(b));
function convert(q, from, to) {
  if (from === to) return q;
  if (from === "g" && to === "kg") return q / 1000;
  if (from === "kg" && to === "g") return q * 1000;
  return q;
}
const round3 = (n) => Math.round(n * 1000) / 1000;

/** Quantidade ajustada às porções: g de 10 em 10, kg/L de 0,1 em 0,1, contagens para cima. Nunca zero. */
export function scaleQty(q, unit, factor) {
  const x = Number(q) * factor;
  if (unit === "g") return Math.max(10, Math.round(x / 10) * 10);
  if (unit === "kg" || unit === "l") return Math.max(0.1, Math.round(x * 10) / 10);
  return Math.max(1, Math.ceil(x - 1e-9));
}

/** "Strogonoff" + "Lasanha" -> "Strogonoff, Lasanha" (sem repetir, até 80 caracteres) */
export function addRecipeTag(tag, name) {
  const parts = tag ? tag.split(", ").filter(Boolean) : [];
  if (!parts.includes(name)) parts.push(name);
  let out = parts.join(", ");
  while (out.length > 80 && parts.length > 1) { parts.shift(); out = parts.join(", "); }
  return out.slice(0, 80);
}

/** Decide o que somar a itens existentes e o que inserir. Itens somados voltam a "faltando". */
export function planRecipeAdd(listItems, ingredients, recipeName) {
  const merged = [];
  for (const ing of ingredients) {
    const k = nameKey(ing.name);
    const same = merged.find((m) => m.k === k && compatible(m.unit, ing.unit));
    if (same) same.quantity = round3(same.quantity + convert(Number(ing.quantity), ing.unit, same.unit));
    else merged.push({ ...ing, k, quantity: Number(ing.quantity) });
  }
  const updates = [];
  const inserts = [];
  for (const { k, ...ing } of merged) {
    const item = listItems.find((i) => nameKey(i.name) === k && compatible(i.unit, ing.unit));
    if (item) {
      updates.push({
        item,
        quantity: round3(Number(item.quantity) + convert(ing.quantity, ing.unit, item.unit)),
        checked: false,
        recipe: addRecipeTag(item.recipe, recipeName),
      });
    } else {
      inserts.push({ ...ing, recipe: recipeName });
    }
  }
  return { updates, inserts };
}

// ---------- Itens próprios por categoria ----------
export const CUSTOM_LIMIT = 10;

/** Mensagem de erro, ou null se o nome pode ser criado na categoria. */
export function checkCustomName(name, category, customs) {
  const clean = String(name || "").trim();
  if (!clean) return "Digite o nome do item.";
  if (clean.length > 60) return "Use até 60 caracteres.";
  const k = nameKey(clean);
  if (PRODUCTS.some((p) => nameKey(p.name) === k)) return "Esse item já existe no catálogo. Use a busca para encontrá-lo.";
  if (customs.some((c) => nameKey(c.name) === k)) return "Já existe um item seu com esse nome.";
  if (customs.filter((c) => c.cat === category).length >= CUSTOM_LIMIT) return `Você já tem ${CUSTOM_LIMIT} itens próprios em ${category}. Remova um para criar outro.`;
  return null;
}

// ---------- Senha ----------
/** Mensagem de erro, ou null se a nova senha pode ser usada. */
export function checkNewPassword({ current = "", next = "", confirm = "", needCurrent = false }) {
  if (needCurrent && !current) return "Digite sua senha atual.";
  if (next.length < 6) return "A nova senha precisa de pelo menos 6 caracteres.";
  if (next.length > 72) return "Use no máximo 72 caracteres.";
  if (next !== confirm) return "As duas senhas novas não são iguais.";
  if (current && next === current) return "A nova senha precisa ser diferente da atual.";
  return null;
}
