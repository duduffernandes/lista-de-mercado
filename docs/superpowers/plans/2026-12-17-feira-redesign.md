# Feira (compras presenciais) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar o app atual numa lista de feira moderna para compras presenciais, com catálogo, peso/unidade, histórico, compartilhamento e modo offline.
**Architecture:** PWA estática (GitHub Pages) em ES modules sem build; lógica pura em `js/logic.js` testada com `node --test`; dados no Supabase com RLS dono-ou-membro.
**Tech Stack:** HTML/CSS/JS, supabase-js v2 (CDN), Supabase Postgres + Auth + Realtime, Playwright para checagem visual.
**Spec:** `docs/superpowers/specs/2026-12-17-feira-redesign-design.md`

## Global Constraints
- Nada de entrega/pagamento/frete/cupom.
- Migração só aditiva; dados existentes preservados.
- Textos em português do Brasil; moeda BRL; vírgula decimal aceita em entradas.
- Funciona em 360px de largura; alvos de toque ≥ 44px.

## Review Focus
- Peso digitado com vírgula ("1,5") → 1.5; zero/negativo rejeitado.
- Item sem preço não entra no total e não quebra o "último preço".
- Sem internet: marcar item funciona e sincroniza ao voltar (fila não duplica).
- Membro convidado vê/edita itens, mas não pode excluir a lista do dono.
- Convite para e-mail sem conta → mensagem clara, sem expor quais e-mails existem além do necessário.

---

### Task 1: Banco (migração `feira_v2`)
**Files:** `supabase/schema.sql` (anexar), migração aplicada no projeto Pessoal.
- [ ] items: `unit text default 'un'` (check in un,kg,g,maco,dz,bandeja,l,pct), `note text` (≤200), `emoji text` (≤16).
- [ ] lists: `place_type text` (supermercado|hortifruti|feira|outro), `place_name text`, `budget numeric(10,2)`, `status text default 'open'` (open|done), `finished_at timestamptz`, `paid_total numeric(10,2)`.
- [ ] `list_members(list_id, user_id, created_at)` PK composta; função `has_list_access(list_id) security definer`; RLS lists: select/update dono ou membro, insert/delete só dono; items: acesso à lista.
- [ ] RPC `share_list(p_list uuid, p_email text) returns text` (só dono); `leave_list(p_list)`.
- [ ] Realtime: `alter publication supabase_realtime add table items`.
- [ ] Verificar: advisors de segurança sem erros novos.

### Task 2: Lógica pura + catálogo
**Files:** `js/catalog.js`, `js/logic.js`, `tests/logic.test.js`
**Produces:** `CATEGORIES:[{id,name,emoji,tint}]`, `PRODUCTS:[{name,emoji,cat,unit}]`, `UNITS`, `parseNum(str)->number|null`, `fmtQty(q,unit)->string`, `stepFor(unit)->number`, `lineTotal(item)->number`, `searchCatalog(q,limit)->PRODUCTS[]` (sem acento), `groupItems(items)->[{cat,items}]`, `progress(items)->{done,total,pct}`, `monthlySpend(lists)->[{month,total}]`, `lastPrices(items)->Map<nameKey,{price,unit,date}>`.
- [ ] Testes: `parseNum("1,5")===1.5`, `parseNum("-1")===null`; `fmtQty(1.5,'kg')==="1,5 kg"`, `fmtQty(500,'g')==="500 g"`; `lineTotal({quantity:1.5,unit_price:6.99})≈10.485`; sem preço → 0; `searchCatalog("feijao")` acha "Feijão carioca"; `progress` 4/8 → 50.
- [ ] `node --test tests/` passa; commit.

### Task 3: Camada de dados + offline
**Files:** `js/store.js`
- [ ] Cache por lista em localStorage; fila de mutações `{op,table,id,patch}` com ids gerados no cliente (`crypto.randomUUID`); flush no evento `online` e na inicialização; coalescer patches do mesmo id.

### Task 4: UI (frontend-design)
**Files:** `index.html`, `style.css`, `js/app.js`, `sw.js`, `manifest.webmanifest`
- [ ] Telas: login, Início, Categorias, Lista (com busca/adicionar, folha de detalhe peso/unidade/preço/obs), Finalizar feira, Histórico (gasto por mês, compras passadas, repetir), Perfil (compartilhar, sair).
- [ ] Verificar com Playwright em 390×844: screenshots de cada tela sem overflow horizontal.

### Task 5: Publicar
- [ ] README atualizado; push da branch; merge em `main` (GitHub Pages).
