# 🧺 Feira — lista de compras

App para fazer a feira **pessoalmente** (supermercado, hortifruti ou feira livre): escolha os itens, informe
quantidade ou peso, marque o que já pegou e acompanhe quanto está gastando. Cada pessoa tem a própria conta e o
próprio histórico. Funciona no celular (instalável) e no computador.

Usa **Supabase** (login + banco de dados) e é hospedado de graça no **GitHub Pages**. Sem etapa de build:
HTML, CSS e JavaScript puros.

## O que o app faz
- **Catálogo** com ~300 produtos comuns, por setor, com ícone e unidade padrão — ou digite qualquer item.
- **Itens próprios**: em cada categoria você pode criar até 10 itens que não estão no catálogo.
- **Quantidade ou peso**: un, kg, g, maço, dúzia, bandeja, pacote, litro. Estima "≈ 13 bananas" a partir do peso.
- **Preço opcional** por kg/unidade → total do item, total no carrinho e estimativa da lista.
- **Orçamento** com aviso quando a estimativa passa do limite (etiqueta amarela no rodapé).
- **Finalizar feira**: onde comprou, quanto pagou; o que faltou vai para uma nova lista.
- **Histórico**: gasto por mês, compras anteriores, **último preço pago** de cada item, **repetir lista**.
- **Receitas viram lista**: 13 receitas prontas + as suas. Escolha as porções (quantidades se ajustam),
  desmarque o que já tem em casa e os ingredientes vão para a lista — somando com o que já estiver lá.
- **Comprar de novo** (itens mais frequentes) e **frutas/legumes da estação**.
- **Compartilhar** a lista com outra conta (família) — atualiza em tempo real.
- **Sem internet no mercado**: a lista continua funcionando e as marcações são enviadas quando o sinal volta.
- **Senha**: mudar no Perfil (pede a atual) e "Esqueci minha senha" na entrada (link por e-mail).
- Modo escuro automático.

## Configuração
### Supabase ✅ (já feito)
O projeto **Pessoal** (São Paulo) já tem tabelas, regras de segurança (RLS), compartilhamento e tempo real de
[`supabase/schema.sql`](supabase/schema.sql). O [`config.js`](config.js) aponta para ele com a chave *publishable*
(pública por natureza; quem protege os dados são as regras RLS). **Nunca** use a chave `service_role`/`secret` no app.

### GitHub Pages
**Settings → Pages → Source: Deploy from a branch**, branch `main`, pasta `/ (root)`.
O app fica em `https://duduffernandes.github.io/lista-de-mercado/`.

### Ligar o login ao endereço do app
Supabase → **Authentication → URL Configuration**: em **Site URL** e **Redirect URLs** coloque o endereço acima.

## Instalar no celular
- **Android (Chrome):** menu ⋮ → *Instalar app*.
- **iPhone (Safari):** Compartilhar → *Adicionar à Tela de Início*.

## Desenvolvimento
```bash
python3 -m http.server 8000   # abre em http://localhost:8000
npm test                      # testes da lógica e da fila offline (Node 20+)
```
**Ao publicar mudanças**, aumente o número de versão (`?v=`) em `index.html`, nos `import` de `js/*.js` e em
`VERSION` no `sw.js` — assim o celular nunca mistura arquivos novos com antigos. O `npm test` avisa se esquecer algum.

| Arquivo | O que é |
|---|---|
| `index.html`, `style.css` | Estrutura e visual |
| `js/app.js` | Telas, navegação e ações |
| `js/catalog.js` | Setores, produtos e calendário da estação |
| `js/recipes.js` | Receitas prontas |
| `js/logic.js` | Cálculos puros (quantidades, totais, histórico) — testados |
| `js/store.js` | Supabase + cache local + fila offline — testado |
| `supabase/schema.sql` | Tabelas e regras de segurança |
| `sw.js`, `manifest.webmanifest`, `icon*` | App instalável / offline |
