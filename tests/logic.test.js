import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseNum, fmtQty, stepFor, lineTotal, searchCatalog, groupItems, progress,
  monthlySpend, lastPrices, nameKey, unitHint, frequentItems,
} from "../js/logic.js";

test("parseNum aceita vírgula e rejeita inválidos", () => {
  assert.equal(parseNum("1,5"), 1.5);
  assert.equal(parseNum(" 2.25 "), 2.25);
  assert.equal(parseNum("1.234,56"), 1234.56);
  assert.equal(parseNum(""), null);
  assert.equal(parseNum("abc"), null);
  assert.equal(parseNum("-1"), null);
  assert.equal(parseNum("0", { allowZero: true }), 0);
  assert.equal(parseNum("0"), null);
});

test("fmtQty formata por unidade", () => {
  assert.equal(fmtQty(1.5, "kg"), "1,5 kg");
  assert.equal(fmtQty(500, "g"), "500 g");
  assert.equal(fmtQty(2, "un"), "2 un");
  assert.equal(fmtQty(1, "maco"), "1 maço");
  assert.equal(fmtQty(3, "maco"), "3 maços");
  assert.equal(fmtQty(1, "dz"), "1 dúzia");
  assert.equal(fmtQty(2, "bandeja"), "2 bandejas");
  assert.equal(fmtQty(1.5, "l"), "1,5 L");
});

test("stepFor", () => {
  assert.equal(stepFor("kg"), 0.1);
  assert.equal(stepFor("g"), 50);
  assert.equal(stepFor("l"), 0.5);
  assert.equal(stepFor("un"), 1);
});

test("lineTotal: preço por kg, por unidade, gramas e sem preço", () => {
  assert.ok(Math.abs(lineTotal({ quantity: 1.5, unit: "kg", unit_price: 6.99 }) - 10.485) < 1e-9);
  assert.equal(lineTotal({ quantity: 2, unit: "un", unit_price: 9.9 }), 19.8);
  // gramas: preço é por kg
  assert.equal(lineTotal({ quantity: 500, unit: "g", unit_price: 40 }), 20);
  assert.equal(lineTotal({ quantity: 3, unit: "un", unit_price: null }), 0);
});

test("searchCatalog ignora acentos e prioriza começo do nome", () => {
  const r = searchCatalog("feijao");
  assert.ok(r.length > 0);
  assert.match(r[0].name, /^Feijão/);
  assert.equal(searchCatalog("").length, 0);
  assert.ok(searchCatalog("banana")[0].name.startsWith("Banana"));
});

test("groupItems agrupa por categoria na ordem do mercado e pegos por último", () => {
  const g = groupItems([
    { name: "Arroz", category: "Mercearia", checked: false },
    { name: "Banana", category: "Frutas", checked: true },
    { name: "Maçã", category: "Frutas", checked: false },
    { name: "Alface", category: "Verduras e legumes", checked: false },
    { name: "Coisa", category: "Inexistente", checked: false },
  ]);
  assert.deepEqual(g.map((x) => x.cat), ["Frutas", "Verduras e legumes", "Mercearia", "Inexistente"]);
  assert.deepEqual(g[0].items.map((i) => i.name), ["Maçã", "Banana"]);
});

test("progress", () => {
  const items = Array.from({ length: 8 }, (_, i) => ({ checked: i < 4 }));
  assert.deepEqual(progress(items), { done: 4, total: 8, pct: 50 });
  assert.deepEqual(progress([]), { done: 0, total: 0, pct: 0 });
});

test("monthlySpend soma o valor pago por mês (6 meses, mais antigo primeiro)", () => {
  const now = new Date("2026-12-17T12:00:00");
  const r = monthlySpend([
    { finished_at: "2026-12-02T10:00:00", paid_total: 100 },
    { finished_at: "2026-12-10T10:00:00", paid_total: 50.5 },
    { finished_at: "2026-10-10T10:00:00", paid_total: 20 },
    { finished_at: "2025-01-10T10:00:00", paid_total: 999 },
  ], now);
  assert.equal(r.length, 6);
  assert.equal(r[5].key, "2026-12");
  assert.equal(r[5].total, 150.5);
  assert.equal(r[3].total, 20);
  assert.equal(r[0].key, "2026-07");
});

test("lastPrices pega o preço mais recente por nome, ignorando sem preço", () => {
  const m = lastPrices([
    { finished_at: "2026-11-01", items: [{ name: "Banana-prata", unit: "kg", unit_price: 5.99 }] },
    { finished_at: "2026-12-01", items: [{ name: "banana prata ", unit: "kg", unit_price: 6.99 }, { name: "Sal", unit: "un", unit_price: null }] },
  ]);
  assert.equal(m.get(nameKey("Banana-prata")).price, 6.99);
  assert.equal(m.has(nameKey("Sal")), false);
});

test("unitHint estima unidades a partir do peso", () => {
  assert.equal(unitHint({ name: "Banana-prata", quantity: 1.5, unit: "kg" }), "≈ 13 unidades");
  assert.equal(unitHint({ name: "Arroz", quantity: 1, unit: "kg" }), "");
  assert.equal(unitHint({ name: "Banana-prata", quantity: 6, unit: "un" }), "≈ 0,7 kg");
});

test("frequentItems conta repetições entre compras", () => {
  const r = frequentItems([
    { items: [{ name: "Leite", unit: "un", quantity: 2, category: "Laticínios e frios" }, { name: "Pão", unit: "un", quantity: 1 }] },
    { items: [{ name: "leite", unit: "un", quantity: 3 }] },
  ]);
  assert.equal(r[0].name, "Leite");
  assert.equal(r[0].count, 2);
});

import { normCategory, PRODUCTS, CATEGORY_NAMES } from "../js/catalog.js";
test("Hortifruti antigo vira Frutas ou Verduras e legumes", () => {
  assert.equal(normCategory("Hortifruti", "Maçã Gala"), "Frutas");
  assert.equal(normCategory("Hortifruti", "alface crespa"), "Verduras e legumes");
  assert.equal(normCategory("Hortifruti", "Ovos brancos"), "Frios e laticínios");
  assert.equal(normCategory("Hortifruti", "Algo que não existe"), "Verduras e legumes");
  assert.equal(normCategory("Mercearia", "Maçã Gala"), "Mercearia");
  assert.ok(!CATEGORY_NAMES.includes("Hortifruti"));
  assert.ok(PRODUCTS.every((p) => CATEGORY_NAMES.includes(p.cat)));
  assert.equal(PRODUCTS.find((p) => p.name === "Banana-prata").cat, "Frutas");
  assert.equal(PRODUCTS.find((p) => p.name === "Cenoura").cat, "Verduras e legumes");
});
