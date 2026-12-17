# Receitas viram lista — design (aprovado)

**Intenção:** transformar receitas em itens da lista da feira, com quantidades ajustadas às porções.

- Aba **Receitas** substitui "Categorias" na barra inferior (catálogo segue no Início e no botão "Catálogo" da lista).
- ~12 **receitas prontas** (no código, só leitura) + **receitas do usuário** (Supabase): nome, emoji, porções, ingredientes do catálogo ou livres com quantidade/unidade.
- **Adicionar à lista:** escolher porções → quantidades escalonadas; desmarcar o que já tem; se o item já está na lista com unidade compatível (mesma, ou kg↔g) a quantidade é **somada** (e o item volta a "faltando"); senão entra como item novo.
- Item da lista mostra "para: Strogonoff".
- Banco: `recipes`, `recipe_items` (RLS só o dono, limites anti-abuso), `items.recipe text`.
- Fora do escopo: modo de preparo, fotos, compartilhar receitas, importar de sites.

## Abordagens
1. **Receitas prontas no código + receitas do usuário no banco** (escolhida): prontas não ocupam o banco de ninguém e podem ser copiadas para editar.
2. Semear receitas prontas no banco de cada usuário: duplica dados e complica atualizações.
