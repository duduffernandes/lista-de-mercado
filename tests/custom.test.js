import { test } from "node:test";
import assert from "node:assert/strict";
import { searchCatalog, checkCustomName, CUSTOM_LIMIT } from "../js/logic.js";

const mine = (n, cat = "Padaria") => Array.from({ length: n }, (_, i) => ({ name: `Pão especial ${i + 1}`, cat }));

test("limite é 10 por categoria", () => {
  assert.equal(CUSTOM_LIMIT, 10);
  assert.equal(checkCustomName("Broa de milho", "Padaria", mine(9)), null);
  assert.match(checkCustomName("Broa de milho", "Padaria", mine(10)), /10 itens/);
  assert.equal(checkCustomName("Broa de milho", "Bebidas", mine(10)), null);
});

test("recusa nome vazio, repetido no catálogo ou nos seus itens", () => {
  assert.match(checkCustomName("   ", "Padaria", []), /nome/i);
  assert.match(checkCustomName("pao frances", "Padaria", []), /já existe/i);
  assert.match(checkCustomName("Pão especial 2", "Bebidas", mine(3)), /já existe/i);
  assert.match(checkCustomName("x".repeat(61), "Padaria", []), /60/);
});

test("busca inclui itens próprios", () => {
  const extra = [{ name: "Requeijão de corte", cat: "Frios e laticínios", unit: "g", emoji: "🧀", custom: true }];
  const r = searchCatalog("requeijao de", 5, extra);
  assert.equal(r[0].name, "Requeijão de corte");
  assert.equal(searchCatalog("requeijao de", 5).some((p) => p.custom), false);
});
