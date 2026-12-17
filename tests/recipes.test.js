import { test } from "node:test";
import assert from "node:assert/strict";
import { scaleQty, planRecipeAdd, addRecipeTag } from "../js/logic.js";
import { STARTERS } from "../js/recipes.js";
import { PRODUCTS } from "../js/catalog.js";

test("scaleQty arredonda por unidade e nunca zera", () => {
  assert.equal(scaleQty(500, "g", 2), 1000);
  assert.equal(scaleQty(333, "g", 1), 330);
  assert.equal(scaleQty(5, "g", 0.5), 10);
  assert.equal(scaleQty(0.8, "kg", 1.5), 1.2);
  assert.equal(scaleQty(0.3, "kg", 0.25), 0.1);
  assert.equal(scaleQty(3, "un", 0.5), 2);
  assert.equal(scaleQty(1, "un", 0.25), 1);
  assert.equal(scaleQty(2, "maco", 1.5), 3);
  assert.equal(scaleQty(1, "l", 1.5), 1.5);
});

test("addRecipeTag acumula sem repetir e limita tamanho", () => {
  assert.equal(addRecipeTag(null, "Strogonoff"), "Strogonoff");
  assert.equal(addRecipeTag("Strogonoff", "Lasanha"), "Strogonoff, Lasanha");
  assert.equal(addRecipeTag("Strogonoff", "Strogonoff"), "Strogonoff");
  assert.ok(addRecipeTag("x".repeat(78), "Lasanha").length <= 80);
});

test("planRecipeAdd soma unidades compatíveis e insere o resto", () => {
  const list = [
    { id: "1", name: "Peito de frango", unit: "kg", quantity: 1, checked: true, recipe: null },
    { id: "2", name: "Cebola", unit: "kg", quantity: 1, checked: false, recipe: "Salada" },
    { id: "3", name: "Arroz tipo 1", unit: "pct", quantity: 1, checked: false, recipe: null },
  ];
  const ings = [
    { name: "peito de frango", unit: "g", quantity: 500, category: "Açougue e peixaria" },
    { name: "Cebola", unit: "un", quantity: 2, category: "Hortifruti" },
    { name: "Arroz tipo 1", unit: "pct", quantity: 1, category: "Mercearia" },
    { name: "Creme de leite", unit: "un", quantity: 2, category: "Frios e laticínios" },
  ];
  const plan = planRecipeAdd(list, ings, "Strogonoff");
  const byId = Object.fromEntries(plan.updates.map((u) => [u.item.id, u]));
  assert.equal(byId["1"].quantity, 1.5);
  assert.equal(byId["1"].checked, false);
  assert.equal(byId["1"].recipe, "Strogonoff");
  assert.equal(byId["3"].quantity, 2);
  assert.equal(byId["2"], undefined);
  assert.deepEqual(plan.inserts.map((i) => i.name).sort(), ["Cebola", "Creme de leite"]);
});

test("planRecipeAdd junta ingredientes repetidos na própria receita", () => {
  const plan = planRecipeAdd([], [
    { name: "Tomate italiano", unit: "kg", quantity: 0.5 },
    { name: "Tomate italiano", unit: "g", quantity: 300 },
  ], "Molho");
  assert.equal(plan.inserts.length, 1);
  assert.equal(plan.inserts[0].quantity, 0.8);
});

test("receitas prontas usam produtos do catálogo e unidades válidas", () => {
  assert.ok(STARTERS.length >= 10);
  const names = new Set(PRODUCTS.map((p) => p.name));
  for (const r of STARTERS) {
    assert.ok(r.servings > 0 && r.items.length > 0, r.name);
    for (const i of r.items) {
      assert.ok(names.has(i.name), `${r.name}: ${i.name} não está no catálogo`);
      assert.ok(i.quantity > 0);
    }
  }
});
