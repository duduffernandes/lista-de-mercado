// Receitas prontas (só leitura). O usuário pode usar direto ou copiar para editar.
// Ingredientes usam nomes do catálogo (js/catalog.js); setor e emoji vêm de lá.
import { PRODUCTS } from "./catalog.js?v=12";

const R = (id, name, emoji, servings, items) => ({
  id: "pronta-" + id, starter: true, name, emoji, servings,
  items: items.map(([name, quantity, unit], position) => {
    const p = PRODUCTS.find((x) => x.name === name);
    return { name, quantity, unit, position, category: p?.cat || "Outros", emoji: p?.emoji || null };
  }),
});

export const STARTERS = [
  R("arroz-feijao", "Arroz e feijão da semana", "🍚", 8, [
    ["Arroz tipo 1", 1, "pct"], ["Feijão carioca", 1, "pct"], ["Cebola", 0.2, "kg"], ["Alho", 50, "g"],
    ["Óleo de soja", 1, "un"], ["Sal", 1, "pct"],
  ]),
  R("strogonoff", "Strogonoff de frango", "🍛", 4, [
    ["Peito de frango", 0.8, "kg"], ["Creme de leite", 2, "un"], ["Molho de tomate", 1, "un"],
    ["Cogumelo champignon", 1, "bandeja"], ["Cebola", 0.2, "kg"], ["Ketchup", 1, "un"], ["Mostarda", 1, "un"],
    ["Batata palha", 1, "pct"], ["Arroz tipo 1", 1, "pct"],
  ]),
  R("lasanha", "Lasanha à bolonhesa", "🧀", 6, [
    ["Massa para lasanha", 1, "pct"], ["Carne moída", 0.5, "kg"], ["Molho de tomate", 2, "un"],
    ["Queijo muçarela", 400, "g"], ["Presunto", 300, "g"], ["Cebola", 0.15, "kg"], ["Alho", 30, "g"],
  ]),
  R("macarrao", "Macarrão ao sugo", "🍝", 4, [
    ["Macarrão espaguete", 1, "pct"], ["Tomate italiano", 0.5, "kg"], ["Molho de tomate", 1, "un"],
    ["Alho", 30, "g"], ["Manjericão", 1, "maco"], ["Queijo parmesão", 100, "g"], ["Azeite de oliva", 1, "un"],
  ]),
  R("frango-assado", "Frango assado com batatas", "🍗", 4, [
    ["Coxa e sobrecoxa", 1.2, "kg"], ["Batata", 1, "kg"], ["Cebola", 0.2, "kg"], ["Alho", 30, "g"],
    ["Limão-taiti", 0.2, "kg"], ["Alecrim", 1, "maco"], ["Azeite de oliva", 1, "un"],
  ]),
  R("feijoada", "Feijoada", "🫘", 8, [
    ["Feijão preto", 1, "pct"], ["Linguiça calabresa", 0.5, "kg"], ["Lombo suíno", 0.5, "kg"], ["Bacon", 200, "g"],
    ["Couve-manteiga", 1, "maco"], ["Laranja-pera", 1, "kg"], ["Farinha de mandioca", 1, "pct"],
    ["Cebola", 0.2, "kg"], ["Alho", 50, "g"],
  ]),
  R("escondidinho", "Escondidinho de carne moída", "🥘", 6, [
    ["Mandioca (aipim)", 1, "kg"], ["Carne moída", 0.5, "kg"], ["Queijo muçarela", 200, "g"],
    ["Requeijão", 1, "un"], ["Manteiga", 1, "un"], ["Cebola", 0.15, "kg"],
  ]),
  R("peixe", "Peixe assado com legumes", "🐟", 4, [
    ["Filé de tilápia", 0.8, "kg"], ["Batata", 0.6, "kg"], ["Tomate italiano", 0.3, "kg"], ["Cebola", 0.2, "kg"],
    ["Limão-taiti", 0.2, "kg"], ["Coentro", 1, "maco"], ["Azeite de oliva", 1, "un"],
  ]),
  R("salada", "Salada verde", "🥗", 4, [
    ["Alface crespa", 1, "un"], ["Tomate italiano", 0.3, "kg"], ["Pepino", 0.25, "kg"],
    ["Cebola roxa", 0.1, "kg"], ["Limão-taiti", 0.2, "kg"], ["Azeite de oliva", 1, "un"],
  ]),
  R("omelete", "Omelete", "🍳", 2, [
    ["Ovos brancos", 1, "dz"], ["Tomate italiano", 0.2, "kg"], ["Cebolinha", 1, "maco"],
    ["Queijo muçarela", 100, "g"], ["Presunto", 100, "g"],
  ]),
  R("cafe", "Café da manhã da semana", "☕", 4, [
    ["Pão francês", 16, "un"], ["Leite integral", 2, "l"], ["Café torrado", 1, "pct"], ["Manteiga", 1, "un"],
    ["Queijo muçarela", 300, "g"], ["Presunto", 200, "g"], ["Banana-prata", 1, "kg"], ["Mamão papaia", 2, "un"],
  ]),
  R("bolo-cenoura", "Bolo de cenoura", "🥕", 12, [
    ["Cenoura", 0.4, "kg"], ["Ovos brancos", 1, "dz"], ["Farinha de trigo", 1, "pct"], ["Açúcar", 1, "pct"],
    ["Óleo de soja", 1, "un"], ["Fermento em pó", 1, "un"], ["Achocolatado", 1, "un"],
  ]),
  R("salada-frutas", "Salada de frutas", "🍓", 6, [
    ["Banana-prata", 0.5, "kg"], ["Maçã Fuji", 0.5, "kg"], ["Mamão papaia", 1, "un"], ["Laranja-pera", 0.5, "kg"],
    ["Uva Itália", 0.3, "kg"], ["Morango", 1, "bandeja"], ["Leite condensado", 1, "un"],
  ]),
];
