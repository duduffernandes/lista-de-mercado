// Catálogo de produtos comuns. unit: un | kg | g | maco | dz | bandeja | l | pct
// g = peso médio de uma unidade (gramas), usado para estimar "≈ 12 bananas".

export const CATEGORIES = [
  { name: "Frutas", emoji: "🍎", tint: "#FCE9E6" },
  { name: "Verduras e legumes", emoji: "🥬", tint: "#E3F1E2" },
  { name: "Padaria", emoji: "🥖", tint: "#FBEBD6" },
  { name: "Açougue e peixaria", emoji: "🥩", tint: "#FBE3E3" },
  { name: "Frios e laticínios", emoji: "🧀", tint: "#FFF4CC" },
  { name: "Mercearia", emoji: "🥫", tint: "#F3ECDD" },
  { name: "Bebidas", emoji: "🧃", tint: "#E3EEFB" },
  { name: "Congelados", emoji: "🧊", tint: "#E4F2F7" },
  { name: "Limpeza", emoji: "🧽", tint: "#DFF3EE" },
  { name: "Higiene", emoji: "🧴", tint: "#EEE7F8" },
  { name: "Pet", emoji: "🐾", tint: "#F2EDE6" },
  { name: "Outros", emoji: "🛒", tint: "#ECEFEC" },
];

export const UNITS = [
  { id: "un", label: "Unidade", short: "un" },
  { id: "kg", label: "Quilo", short: "kg" },
  { id: "g", label: "Gramas", short: "g" },
  { id: "maco", label: "Maço", short: "maço" },
  { id: "dz", label: "Dúzia", short: "dz" },
  { id: "bandeja", label: "Bandeja", short: "bdj" },
  { id: "pct", label: "Pacote", short: "pct" },
  { id: "l", label: "Litro", short: "L" },
];

const FR = "Frutas", H = "Verduras e legumes", P = "Padaria", A = "Açougue e peixaria", F = "Frios e laticínios",
  M = "Mercearia", B = "Bebidas", C = "Congelados", L = "Limpeza", HI = "Higiene", PE = "Pet";

// [nome, emoji, categoria, unidade, peso médio (g)?, tag?]
const RAW = [
  // Frutas
  ["Banana-prata", "🍌", FR, "kg", 120], ["Banana-nanica", "🍌", FR, "kg", 150], ["Maçã Fuji", "🍎", FR, "kg", 150],
  ["Maçã Gala", "🍎", FR, "kg", 140], ["Maçã verde", "🍏", FR, "kg", 160], ["Pera", "🍐", FR, "kg", 170],
  ["Laranja-pera", "🍊", FR, "kg", 180], ["Laranja-lima", "🍊", FR, "kg", 170], ["Tangerina (mexerica)", "🍊", FR, "kg", 130],
  ["Limão-taiti", "🍋", FR, "kg", 80], ["Limão-siciliano", "🍋", FR, "kg", 120], ["Abacaxi", "🍍", FR, "un"],
  ["Mamão papaia", "🥭", FR, "un"], ["Mamão formosa", "🥭", FR, "kg", 1500], ["Manga Palmer", "🥭", FR, "kg", 450],
  ["Manga Tommy", "🥭", FR, "kg", 400], ["Melancia", "🍉", FR, "un"], ["Melão amarelo", "🍈", FR, "un"],
  ["Uva Itália", "🍇", FR, "kg"], ["Uva Thompson (sem semente)", "🍇", FR, "bandeja"], ["Morango", "🍓", FR, "bandeja"],
  ["Abacate", "🥑", FR, "kg", 500], ["Kiwi", "🥝", FR, "kg", 90], ["Goiaba", "🍈", FR, "kg", 180],
  ["Maracujá", "🟡", FR, "kg", 150], ["Coco verde", "🥥", FR, "un"], ["Coco seco", "🥥", FR, "un"],
  ["Ameixa", "🍑", FR, "kg", 60], ["Pêssego", "🍑", FR, "kg", 150], ["Caqui", "🍅", FR, "kg", 200],
  ["Pitaya", "🐉", FR, "un"], ["Mirtilo", "🫐", FR, "bandeja"], ["Acerola", "🍒", FR, "kg"],
  ["Cereja", "🍒", FR, "bandeja"], ["Figo", "🟣", FR, "bandeja"], ["Caju", "🍎", FR, "bandeja"],
  // Verduras e ervas
  ["Alface crespa", "🥬", H, "un"], ["Alface americana", "🥬", H, "un"], ["Rúcula", "🥬", H, "maco"],
  ["Agrião", "🥬", H, "maco"], ["Couve-manteiga", "🥬", H, "maco"], ["Espinafre", "🥬", H, "maco"],
  ["Repolho", "🥬", H, "un"], ["Repolho roxo", "🥬", H, "un"], ["Acelga", "🥬", H, "un"],
  ["Brócolis", "🥦", H, "maco"], ["Couve-flor", "🥦", H, "un"], ["Cheiro-verde", "🌿", H, "maco"],
  ["Salsinha", "🌿", H, "maco"], ["Cebolinha", "🌿", H, "maco"], ["Coentro", "🌿", H, "maco"],
  ["Hortelã", "🌿", H, "maco"], ["Manjericão", "🌿", H, "maco"], ["Alecrim", "🌿", H, "maco"],
  // Legumes
  ["Tomate italiano", "🍅", H, "kg", 120], ["Tomate carmem", "🍅", H, "kg", 150], ["Tomate-cereja", "🍅", H, "bandeja"],
  ["Cebola", "🧅", H, "kg", 130], ["Cebola roxa", "🧅", H, "kg", 150], ["Alho", "🧄", H, "g"],
  ["Batata", "🥔", H, "kg", 150], ["Batata-doce", "🍠", H, "kg", 250], ["Mandioca (aipim)", "🥔", H, "kg"],
  ["Mandioquinha", "🥕", H, "kg", 80], ["Cenoura", "🥕", H, "kg", 120], ["Beterraba", "🟣", H, "kg", 180],
  ["Abobrinha", "🥒", H, "kg", 250], ["Abóbora cabotiá", "🎃", H, "kg"], ["Pepino", "🥒", H, "kg", 250],
  ["Pimentão verde", "🫑", H, "kg", 150], ["Pimentão vermelho", "🫑", H, "kg", 180], ["Pimentão amarelo", "🫑", H, "kg", 180],
  ["Berinjela", "🍆", H, "kg", 300], ["Chuchu", "🥒", H, "kg", 300], ["Quiabo", "🥒", H, "g"],
  ["Vagem", "🫛", H, "g"], ["Milho verde", "🌽", H, "un"], ["Gengibre", "🫚", H, "g"],
  ["Cogumelo champignon", "🍄", H, "bandeja"], ["Pimenta dedo-de-moça", "🌶️", H, "g"], ["Jiló", "🟢", H, "g"],
  ["Inhame", "🥔", H, "kg", 150], ["Rabanete", "🔴", H, "maco"], ["Ovos brancos", "🥚", F, "dz"],
  ["Ovos vermelhos", "🥚", F, "dz"], ["Ovos de codorna", "🥚", F, "bandeja"],
  // Padaria
  ["Pão francês", "🥖", P, "un", 50], ["Pão de forma", "🍞", P, "pct"], ["Pão integral", "🍞", P, "pct"],
  ["Pão de queijo", "🧀", P, "kg"], ["Bisnaguinha", "🥐", P, "pct"], ["Croissant", "🥐", P, "un"],
  ["Bolo", "🍰", P, "un"], ["Torrada", "🍞", P, "pct"], ["Pão sírio", "🫓", P, "pct"],
  ["Rosca doce", "🥯", P, "un"], ["Sonho", "🍩", P, "un"],
  // Açougue e peixaria
  ["Carne moída", "🥩", A, "kg"], ["Patinho", "🥩", A, "kg"], ["Alcatra", "🥩", A, "kg"],
  ["Contrafilé", "🥩", A, "kg"], ["Picanha", "🥩", A, "kg"], ["Acém", "🥩", A, "kg"],
  ["Músculo", "🥩", A, "kg"], ["Costela bovina", "🍖", A, "kg"], ["Fraldinha", "🥩", A, "kg"],
  ["Peito de frango", "🍗", A, "kg"], ["Coxa e sobrecoxa", "🍗", A, "kg"], ["Frango inteiro", "🐔", A, "un"],
  ["Filé de frango", "🍗", A, "kg"], ["Linguiça toscana", "🌭", A, "kg"], ["Linguiça calabresa", "🌭", A, "kg"],
  ["Bisteca suína", "🍖", A, "kg"], ["Lombo suíno", "🍖", A, "kg"], ["Bacon", "🥓", A, "g"],
  ["Filé de tilápia", "🐟", A, "kg"], ["Salmão", "🐟", A, "kg"], ["Sardinha fresca", "🐟", A, "kg"],
  ["Camarão", "🦐", A, "kg"], ["Merluza", "🐟", A, "kg"],
  // Frios e laticínios
  ["Leite integral", "🥛", F, "l"], ["Leite desnatado", "🥛", F, "l"], ["Leite sem lactose", "🥛", F, "l"],
  ["Iogurte natural", "🥛", F, "un"], ["Iogurte de morango", "🍓", F, "un"], ["Manteiga", "🧈", F, "un"],
  ["Margarina", "🧈", F, "un"], ["Requeijão", "🧀", F, "un"], ["Queijo muçarela", "🧀", F, "g"],
  ["Queijo prato", "🧀", F, "g"], ["Queijo minas frescal", "🧀", F, "un"], ["Queijo parmesão", "🧀", F, "g"],
  ["Presunto", "🍖", F, "g"], ["Peito de peru", "🍖", F, "g"], ["Mortadela", "🍖", F, "g"],
  ["Salame", "🍖", F, "g"], ["Creme de leite", "🥛", F, "un"], ["Leite condensado", "🥫", F, "un"],
  ["Cream cheese", "🧀", F, "un"], ["Ricota", "🧀", F, "un"], ["Coalhada", "🥛", F, "un"],
  // Mercearia
  ["Arroz tipo 1", "🍚", M, "pct"], ["Arroz integral", "🍚", M, "pct"], ["Feijão carioca", "🫘", M, "pct"],
  ["Feijão preto", "🫘", M, "pct"], ["Lentilha", "🫘", M, "pct"], ["Grão-de-bico", "🫘", M, "pct"],
  ["Macarrão espaguete", "🍝", M, "pct"], ["Macarrão parafuso", "🍝", M, "pct"], ["Macarrão instantâneo", "🍜", M, "un"], ["Massa para lasanha", "🍝", M, "pct"],
  ["Farinha de trigo", "🌾", M, "pct"], ["Farinha de mandioca", "🌾", M, "pct"], ["Farofa pronta", "🌾", M, "pct"],
  ["Fubá", "🌽", M, "pct"], ["Tapioca (goma)", "⚪", M, "pct"], ["Aveia", "🌾", M, "pct"],
  ["Açúcar", "🍬", M, "pct"], ["Açúcar mascavo", "🍬", M, "pct"], ["Adoçante", "🍬", M, "un"],
  ["Sal", "🧂", M, "pct"], ["Óleo de soja", "🫗", M, "un"], ["Azeite de oliva", "🫒", M, "un"],
  ["Vinagre", "🫗", M, "un"], ["Café torrado", "☕", M, "pct"], ["Café solúvel", "☕", M, "un"],
  ["Achocolatado", "🍫", M, "un"], ["Chá", "🍵", M, "pct"], ["Molho de tomate", "🥫", M, "un"],
  ["Extrato de tomate", "🥫", M, "un"], ["Milho em conserva", "🌽", M, "un"], ["Ervilha em conserva", "🫛", M, "un"],
  ["Atum em lata", "🐟", M, "un"], ["Sardinha em lata", "🐟", M, "un"], ["Azeitona", "🫒", M, "un"],
  ["Maionese", "🥫", M, "un"], ["Ketchup", "🍅", M, "un"], ["Mostarda", "🟡", M, "un"],
  ["Shoyu", "🫗", M, "un"], ["Caldo de carne/galinha", "🧊", M, "un"], ["Tempero pronto", "🧂", M, "un"],
  ["Orégano", "🌿", M, "un"], ["Colorau", "🌶️", M, "un"], ["Pimenta-do-reino", "🌶️", M, "un"],
  ["Biscoito cream cracker", "🍘", M, "pct"], ["Biscoito recheado", "🍪", M, "pct"], ["Biscoito de maizena", "🍪", M, "pct"],
  ["Cereal matinal", "🥣", M, "un"], ["Granola", "🥣", M, "pct"], ["Mel", "🍯", M, "un"],
  ["Geleia", "🍓", M, "un"], ["Doce de leite", "🍮", M, "un"], ["Chocolate", "🍫", M, "un"],
  ["Pipoca de micro-ondas", "🍿", M, "un"], ["Milho de pipoca", "🍿", M, "pct"], ["Gelatina", "🍮", M, "un"],
  ["Fermento em pó", "🧁", M, "un"], ["Amendoim", "🥜", M, "pct"], ["Castanha-de-caju", "🥜", M, "pct"],
  ["Batata palha", "🍟", M, "pct"], ["Salgadinho", "🍟", M, "pct"],
  // Bebidas
  ["Água mineral", "💧", B, "un"], ["Água com gás", "💧", B, "un"], ["Suco de laranja", "🧃", B, "un"],
  ["Suco de uva integral", "🧃", B, "un"], ["Suco em pó", "🧃", B, "un"], ["Refrigerante", "🥤", B, "un"],
  ["Refrigerante zero", "🥤", B, "un"], ["Cerveja", "🍺", B, "un"], ["Vinho tinto", "🍷", B, "un"],
  ["Água de coco", "🥥", B, "un"], ["Chá gelado", "🧋", B, "un"], ["Energético", "⚡", B, "un"],
  ["Leite de coco", "🥥", B, "un"],
  // Congelados
  ["Pizza congelada", "🍕", C, "un"], ["Lasanha congelada", "🍝", C, "un"], ["Batata frita congelada", "🍟", C, "pct"],
  ["Hambúrguer", "🍔", C, "pct"], ["Nuggets", "🍗", C, "pct"], ["Polpa de fruta", "🧊", C, "pct"],
  ["Sorvete", "🍨", C, "un"], ["Pão de queijo congelado", "🧀", C, "pct"], ["Legumes congelados", "🥦", C, "pct"],
  ["Açaí", "🫐", C, "un"], ["Gelo", "🧊", C, "pct"],
  // Limpeza
  ["Detergente", "🧴", L, "un"], ["Sabão em pó", "🧺", L, "un"], ["Sabão líquido", "🧺", L, "un"],
  ["Amaciante", "🧺", L, "un"], ["Água sanitária", "🧴", L, "un"], ["Desinfetante", "🧴", L, "un"],
  ["Limpador multiuso", "🧴", L, "un"], ["Esponja", "🧽", L, "pct"], ["Palha de aço", "🧽", L, "pct"],
  ["Saco de lixo", "🗑️", L, "pct"], ["Papel toalha", "🧻", L, "pct"], ["Álcool 70%", "🧴", L, "un"],
  ["Sabão em barra", "🧼", L, "pct"], ["Lustra-móveis", "🧴", L, "un"], ["Pano de chão", "🧽", L, "un"],
  ["Inseticida", "🪰", L, "un"], ["Filtro de café", "☕", L, "pct"], ["Papel-alumínio", "📜", L, "un"],
  ["Filme plástico", "📜", L, "un"], ["Fósforo", "🔥", L, "pct"],
  // Higiene
  ["Papel higiênico", "🧻", HI, "pct"], ["Sabonete", "🧼", HI, "un"], ["Sabonete líquido", "🧴", HI, "un"],
  ["Xampu", "🧴", HI, "un"], ["Condicionador", "🧴", HI, "un"], ["Creme dental", "🪥", HI, "un"],
  ["Escova de dentes", "🪥", HI, "un"], ["Fio dental", "🦷", HI, "un"], ["Desodorante", "🧴", HI, "un"],
  ["Absorvente", "🩹", HI, "pct"], ["Fralda", "👶", HI, "pct"], ["Lenço umedecido", "🧻", HI, "pct"],
  ["Algodão", "☁️", HI, "pct"], ["Hastes flexíveis", "🦯", HI, "pct"], ["Aparelho de barbear", "🪒", HI, "un"],
  ["Protetor solar", "🧴", HI, "un"], ["Enxaguante bucal", "🧴", HI, "un"],
  // Pet
  ["Ração para cães", "🐶", PE, "kg"], ["Ração para gatos", "🐱", PE, "kg"], ["Sachê para gatos", "🐱", PE, "un"],
  ["Areia sanitária", "🐱", PE, "pct"], ["Petisco para cães", "🦴", PE, "pct"], ["Tapete higiênico", "🐶", PE, "pct"],
];

export const PRODUCTS = RAW.map(([name, emoji, cat, unit, g]) => ({ name, emoji, cat, unit, g: g || null }));

export const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);

// "Hortifruti" foi dividido em Frutas e Verduras e legumes: converte dados antigos.
export function normCategory(category, itemName) {
  if (category !== "Hortifruti") return category;
  const k = String(itemName).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const p = PRODUCTS.find((x) => x.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() === k);
  return p ? p.cat : "Verduras e legumes";
}

export function categoryOf(name) {
  return CATEGORIES.find((c) => c.name === name) || CATEGORIES[CATEGORIES.length - 1];
}

// Frutas e legumes da estação por mês (referência aproximada do calendário da Ceagesp)
export const SEASON = {
  0: ["Abacaxi", "Ameixa", "Pêssego", "Manga Palmer", "Uva Itália", "Melancia", "Figo", "Maracujá", "Abobrinha", "Pepino", "Milho verde"],
  1: ["Abacaxi", "Ameixa", "Goiaba", "Manga Tommy", "Uva Itália", "Figo", "Maracujá", "Pimentão vermelho", "Quiabo", "Berinjela"],
  2: ["Abacate", "Goiaba", "Caqui", "Maçã Gala", "Uva Itália", "Pera", "Maracujá", "Jiló", "Quiabo", "Chuchu"],
  3: ["Abacate", "Caqui", "Maçã Fuji", "Banana-nanica", "Kiwi", "Pera", "Tangerina (mexerica)", "Mandioquinha", "Inhame", "Batata-doce"],
  4: ["Abacate", "Caqui", "Kiwi", "Laranja-lima", "Tangerina (mexerica)", "Maçã Fuji", "Mandioquinha", "Brócolis", "Couve-flor", "Inhame"],
  5: ["Laranja-pera", "Tangerina (mexerica)", "Morango", "Kiwi", "Abacate", "Brócolis", "Couve-manteiga", "Mandioca (aipim)", "Cenoura", "Rúcula"],
  6: ["Laranja-pera", "Tangerina (mexerica)", "Morango", "Banana-prata", "Kiwi", "Brócolis", "Espinafre", "Agrião", "Cenoura", "Beterraba"],
  7: ["Laranja-pera", "Morango", "Banana-prata", "Abacaxi", "Tangerina (mexerica)", "Alface crespa", "Couve-flor", "Agrião", "Beterraba", "Cenoura"],
  8: ["Morango", "Abacaxi", "Manga Palmer", "Laranja-pera", "Banana-prata", "Alface americana", "Rúcula", "Beterraba", "Cebola", "Repolho"],
  9: ["Abacaxi", "Manga Tommy", "Melão amarelo", "Morango", "Caju", "Tomate italiano", "Pepino", "Abobrinha", "Cebola", "Alface crespa"],
  10: ["Abacaxi", "Manga Palmer", "Melancia", "Melão amarelo", "Pêssego", "Cereja", "Caju", "Tomate italiano", "Pimentão verde", "Vagem"],
  11: ["Abacaxi", "Manga Palmer", "Melancia", "Pêssego", "Ameixa", "Cereja", "Uva Itália", "Mirtilo", "Milho verde", "Pepino"],
};
