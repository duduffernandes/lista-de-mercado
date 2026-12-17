import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../config.js?v=9";
import { CATEGORIES, CATEGORY_NAMES, PRODUCTS, UNITS, categoryOf, normCategory } from "./catalog.js?v=9";
import {
  brl, fmtNum, parseNum, fmtQty, stepFor, priceLabel, lineTotal, nameKey, searchCatalog, findProduct,
  groupItems, progress, monthlySpend, lastPrices, frequentItems, unitHint, estimate, scaleQty, planRecipeAdd,
  checkCustomName, CUSTOM_LIMIT, checkNewPassword,
} from "./logic.js?v=9";
import { STARTERS } from "./recipes.js?v=9";
import { initStore, read, write, flush, cacheGet, cacheSet, pendingCount, onQueueChange } from "./store.js?v=9";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (s, root = document) => root.querySelector(s);
const view = $("#view");
const sheet = $("#sheet");

const state = {
  user: null,
  ready: false,
  lists: [], // listas abertas (com items: id, checked)
  done: [], // compras finalizadas (com items completos)
  prices: new Map(),
  frequent: [],
  list: null, // lista aberta na tela
  items: [],
  filter: "all",
  catIdx: 0,
  signUp: false,
  offline: false,
  recipes: [], // receitas do usuário (com items)
  customs: [], // itens próprios por categoria: { id, name, cat, unit, emoji, custom: true }
  rx: null, // estado da tela de receita: { id, servings, off: Set }
  draft: null, // receita em edição
};

const PLACES = [
  { id: "supermercado", label: "Supermercado", emoji: "🛒" },
  { id: "hortifruti", label: "Hortifruti", emoji: "🥬" },
  { id: "feira", label: "Feira livre", emoji: "🧺" },
  { id: "outro", label: "Outro lugar", emoji: "🏪" },
];

// ---------- Utilidades ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const icon = (id) => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
const uuid = () => crypto.randomUUID();
const firstName = () => {
  const n = state.user?.user_metadata?.name?.trim();
  if (n) return n.split(/\s+/)[0];
  const e = state.user?.email?.split("@")[0] || "";
  return e ? e[0].toUpperCase() + e.slice(1).replace(/[._\d]+.*/, "") : "";
};
const tint = (cat) => `<i class="tint" style="background:${categoryOf(cat).tint}"></i>`;
const dateLong = (d) => new Date(d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const dateShort = (d) => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).replace(".", "");
const weekdayName = () => new Date().toLocaleDateString("pt-BR", { weekday: "long" }).split("-")[0];
const unitShort = (u) => UNITS.find((x) => x.id === u)?.short || u;
const placeOf = (id) => PLACES.find((p) => p.id === id) || PLACES[3];
const isOwner = (list) => list && list.user_id === state.user?.id;

let toastTimer;
function toast(msg, action) {
  const t = $("#toast");
  t.replaceChildren(Object.assign(document.createElement("span"), { textContent: msg }));
  if (action) {
    const b = Object.assign(document.createElement("button"), { textContent: action.label });
    b.onclick = () => { t.hidden = true; action.run(); };
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), action ? 5000 : 3200);
}

function fail(err) {
  console.error(err);
  toast(err?.message?.includes("Limite") ? err.message : "Não deu para salvar. Tente de novo.");
}

function updateOfflineBar() {
  const n = pendingCount();
  const bar = $("#offline-bar");
  const off = !navigator.onLine || state.offline;
  bar.hidden = !off && !n;
  bar.innerHTML = off
    ? `${icon("wifi-off")} Sem internet — suas marcações ficam salvas${n ? ` (${n} para enviar)` : ""}`
    : `Enviando ${n} alteraç${n > 1 ? "ões" : "ão"}…`;
}
onQueueChange(updateOfflineBar);
addEventListener("online", async () => {
  state.offline = false;
  updateOfflineBar();
  await flush();
  updateOfflineBar();
  route();
});
addEventListener("offline", updateOfflineBar);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

// ---------- Dados ----------
/** Converte a categoria antiga "Hortifruti" (dividida em Frutas / Verduras e legumes). */
function fixCats(rows) {
  for (const r of rows || []) if (r.category === "Hortifruti") r.category = normCategory(r.category, r.name);
  return rows || [];
}

const activeId = () => cacheGet("active");
const setActive = (id) => cacheSet("active", id);

async function loadLists() {
  if (pendingCount()) {
    state.lists = cacheGet("lists", []);
  } else {
    const r = await read("lists", () =>
      sb.from("lists").select("id, name, user_id, budget, created_at, items(id, checked)")
        .eq("status", "open").order("created_at", { ascending: false }));
    state.offline = r.offline;
    state.lists = r.data || [];
  }
  updateTabCount();
  return state.lists;
}

function saveListsCache() {
  cacheSet("lists", state.lists);
  updateTabCount();
}

async function loadDone() {
  const r = await read("done", () =>
    sb.from("lists").select("id, name, user_id, place_type, place_name, paid_total, finished_at, budget, items(*)")
      .eq("status", "done").order("finished_at", { ascending: false }).limit(200));
  state.done = r.data || [];
  for (const d of state.done) fixCats(d.items);
  state.prices = lastPrices(state.done);
  state.frequent = frequentItems(state.done);
  return state.done;
}

async function loadItems(listId) {
  if (pendingCount()) {
    state.items = fixCats(cacheGet("items:" + listId, []));
    return;
  }
  const r = await read("items:" + listId, () =>
    sb.from("items").select("*").eq("list_id", listId).order("created_at"));
  state.offline = r.offline;
  state.items = fixCats(r.data);
}

function syncLocal() {
  // mantém cópia local e o resumo da lista coerentes depois de uma mudança
  if (!state.list) return;
  cacheSet("items:" + state.list.id, state.items);
  const l = state.lists.find((x) => x.id === state.list.id);
  if (l) l.items = state.items.map(({ id, checked }) => ({ id, checked }));
  saveListsCache();
}

async function ensureActiveList() {
  if (!state.lists.length) await loadLists();
  let l = state.lists.find((x) => x.id === activeId()) || state.lists[0];
  if (!l) l = await createList(`Feira de ${weekdayName()}`);
  setActive(l.id);
  return l;
}

async function createList(name, extra = {}) {
  const row = { id: uuid(), name, ...extra };
  await write("lists", "insert", row.id, row);
  const l = { ...row, user_id: state.user.id, created_at: new Date().toISOString(), items: [] };
  state.lists.unshift(l);
  saveListsCache();
  return l;
}

async function getItemsOf(listId) {
  if (state.list?.id === listId) return state.items;
  const cached = cacheGet("items:" + listId);
  if (pendingCount() && cached) return fixCats(cached);
  const r = await read("items:" + listId, () => sb.from("items").select("*").eq("list_id", listId));
  return fixCats(r.data);
}

async function loadCustoms() {
  const fromRow = (r) => ({ id: r.id, name: r.name, cat: normCategory(r.category, r.name), unit: r.unit, emoji: r.emoji, custom: true });
  if (pendingCount()) {
    state.customs = cacheGet("customs", []).map(fromRow);
    return;
  }
  const r = await read("customs", () => sb.from("custom_products").select("*").order("created_at"));
  state.customs = (r.data || []).map(fromRow);
}
function saveCustomsCache() {
  cacheSet("customs", state.customs.map((c) => ({ id: c.id, name: c.name, category: c.cat, unit: c.unit, emoji: c.emoji })));
}
const findAnyProduct = (name) => state.customs.find((x) => x.name === name) || PRODUCTS.find((x) => x.name === name);

async function loadActiveItems() {
  const l = state.lists.find((x) => x.id === activeId()) || state.lists[0];
  state.activeItems = l ? await getItemsOf(l.id) : [];
}

function defaultQty(unit) {
  return unit === "g" ? 250 : 1;
}

/** Adiciona um produto (do catálogo ou do histórico) à lista ativa; se já estiver lá, abre para ajustar. */
async function addProduct(p, opts = {}) {
  const list = state.list && state.list.status !== "done" && !opts.toActive ? state.list : await ensureActiveList();
  const items = await getItemsOf(list.id);
  const existing = items.find((i) => nameKey(i.name) === nameKey(p.name));
  if (existing) {
    if (state.list?.id === list.id) return openItemSheet(existing);
    toast(`${p.name} já está na lista`);
    return;
  }
  const unit = p.unit || "un";
  const last = state.prices.get(nameKey(p.name));
  const row = {
    id: uuid(), list_id: list.id, name: p.name, category: p.cat || p.category || "Outros", unit,
    quantity: p.quantity && opts.keepQty ? Number(p.quantity) : defaultQty(unit),
    unit_price: last && last.unit === unit ? last.price : null,
    emoji: p.emoji || findProduct(p.name)?.emoji || null, note: null, checked: false,
  };
  const local = { ...row, created_at: new Date().toISOString() };
  if (state.list?.id === list.id) {
    state.items.push(local);
    syncLocal();
  } else {
    const cached = cacheGet("items:" + list.id, []);
    cacheSet("items:" + list.id, [...cached, local]);
    const l = state.lists.find((x) => x.id === list.id);
    if (l) { l.items = [...(l.items || []), { id: row.id, checked: false }]; saveListsCache(); }
  }
  try {
    await write("items", "insert", row.id, row);
  } catch (e) {
    fail(e);
  }
  if (!opts.silent) {
    toast(`${p.name} · ${fmtQty(row.quantity, unit)} na lista`, {
      label: "Ajustar",
      run: async () => {
        if (state.list?.id !== list.id) { location.hash = `#/lista/${list.id}`; await waitRoute(); }
        const it = state.items.find((i) => i.id === row.id);
        if (it) openItemSheet(it);
      },
    });
  }
  rerender();
}

function waitRoute() {
  return new Promise((r) => setTimeout(r, 350));
}

async function patchItem(item, patch) {
  Object.assign(item, patch);
  syncLocal();
  rerender();
  try {
    await write("items", "update", item.id, patch);
  } catch (e) {
    fail(e);
    await loadItems(state.list.id);
    rerender();
  }
}

async function deleteItem(item) {
  state.items = state.items.filter((i) => i.id !== item.id);
  syncLocal();
  rerender();
  try {
    await write("items", "delete", item.id);
  } catch (e) {
    fail(e);
  }
  toast(`${item.name} removido`, {
    label: "Desfazer",
    run: async () => {
      const { created_at, user_id, ...row } = item;
      state.items.push(item);
      syncLocal();
      rerender();
      await write("items", "insert", row.id, row).catch(fail);
    },
  });
}

async function patchList(list, patch) {
  Object.assign(list, patch);
  const l = state.lists.find((x) => x.id === list.id);
  if (l && l !== list) Object.assign(l, patch);
  saveListsCache();
  await write("lists", "update", list.id, patch).catch(fail);
}

// ---------- Tempo real (listas compartilhadas) ----------
let channel = null;
let rtTimer = null;
function subscribe(listId) {
  if (channel?.topic === "realtime:list-" + listId) return;
  if (channel) sb.removeChannel(channel);
  channel = sb.channel("list-" + listId)
    .on("postgres_changes", { event: "*", schema: "public", table: "items", filter: `list_id=eq.${listId}` }, () => {
      clearTimeout(rtTimer);
      rtTimer = setTimeout(async () => {
        if (pendingCount() || sheet.open || state.list?.id !== listId) return;
        await loadItems(listId);
        syncLocal();
        rerender();
      }, 500);
    })
    .subscribe();
}
function unsubscribe() {
  if (channel) sb.removeChannel(channel);
  channel = null;
}

// ---------- Roteamento ----------
let current = () => {};
function rerender() {
  current();
}

function setTab(tab) {
  $("#tabbar").hidden = !tab;
  for (const a of document.querySelectorAll("#tabbar a")) {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}

function updateTabCount() {
  const l = state.lists.find((x) => x.id === activeId()) || state.lists[0];
  const left = l ? (l.items || []).filter((i) => !i.checked).length : 0;
  const b = $("#tab-count");
  b.hidden = !left;
  b.textContent = left;
}

let routeSeq = 0;
async function route() {
  const seq = ++routeSeq;
  if (sheet.open) sheet.close();
  view.classList.remove("has-dock");
  $(".dock")?.remove();
  if (!state.user) {
    unsubscribe();
    setTab(null);
    current = renderAuth;
    return renderAuth();
  }
  const path = location.hash.replace(/^#/, "") || "/";
  const [, a, b] = path.split("/");
  try {
    if (a !== "lista" || !b) unsubscribe();
    if (a !== "lista" && a !== "finalizar") state.list = null;
    if (!a) { setTab("home"); current = renderHome; await Promise.all([loadLists(), loadDone(), loadCustoms()]); await loadActiveItems(); }
    else if (a === "categorias") { setTab("none"); current = renderCats; await Promise.all([loadLists(), loadDone(), loadCustoms()]); await loadActiveItems(); }
    else if (a === "listas") { setTab("list"); current = renderLists; await loadLists(); }
    else if (a === "lista" && !b) {
      const l = await ensureActiveList();
      if (seq === routeSeq) location.replace(`#/lista/${l.id}`);
      return;
    }
    else if (a === "lista") { setTab("list"); await Promise.all([openList(b), loadCustoms()]); current = renderList; }
    else if (a === "finalizar") { setTab(null); await openList(b); current = renderFinish; }
    else if (a === "historico" && b) { setTab("history"); await loadDone(); current = () => renderTrip(b); }
    else if (a === "historico") { setTab("history"); current = renderHistory; await loadDone(); }
    else if (a === "receitas" && b === "nova-copia" && state.draft) { setTab("recipes"); await loadRecipes(); current = renderRecipeEditor; }
    else if (a === "receitas" && b === "nova") { setTab("recipes"); await loadRecipes(); startDraft(null); current = renderRecipeEditor; }
    else if (a === "receitas" && b && path.endsWith("/editar")) { setTab("recipes"); await loadRecipes(); if (state.draft?.id !== b) startDraft(findRecipe(b)); current = renderRecipeEditor; }
    else if (a === "receitas" && b) { setTab("recipes"); await Promise.all([loadRecipes(), loadDone()]); current = () => renderRecipe(b); }
    else if (a === "receitas") { setTab("recipes"); state.draft = null; current = renderRecipes; await loadRecipes(); }
    else if (a === "perfil") { setTab("profile"); current = renderProfile; await loadDone(); }
    else { location.replace("#/"); return; }
  } catch (e) {
    console.error(e);
    toast("Não foi possível carregar. Verifique a internet.");
  }
  if (seq !== routeSeq) return;
  updateOfflineBar();
  current();
  view.focus({ preventScroll: true });
  if (state.recovery) {
    state.recovery = false;
    openPasswordSheet({ recovery: true });
  }
}
addEventListener("hashchange", () => { scrollTo(0, 0); route(); });

async function openList(id) {
  if (!state.lists.length) await loadLists();
  let l = state.lists.find((x) => x.id === id);
  if (!l) {
    const r = await read("list:" + id, () => sb.from("lists").select("*").eq("id", id).maybeSingle());
    l = r.data;
  }
  if (!l) {
    toast("Essa lista não existe mais.");
    location.replace("#/listas");
    throw new Error("lista não encontrada");
  }
  if (state.list?.id !== id) state.filter = "all";
  state.list = l;
  if (l.status !== "done") setActive(l.id);
  await loadItems(id);
  if (!state.offline) subscribe(id);
}

// ---------- Login ----------
function renderAuth() {
  const up = state.signUp;
  view.innerHTML = `
    <section class="auth">
      <div class="auth-art" aria-hidden="true">🥬🍅🧺</div>
      <div>
        <h1>${up ? "Crie sua conta" : "A feira da semana,<br>na palma da mão"}</h1>
        <p style="margin-top:10px">Monte a lista, marque o que já pegou e veja quanto está gastando — no mercado, no hortifruti ou na feira livre.</p>
      </div>
      <form id="auth-form" novalidate>
        <label class="lbl">E-mail <input class="input" type="email" name="email" required autocomplete="email" inputmode="email"></label>
        <label class="lbl">Senha <input class="input" type="password" name="password" required minlength="6" autocomplete="${up ? "new-password" : "current-password"}"></label>
        <button class="btn primary block" type="submit">${up ? "Criar conta" : "Entrar"}</button>
        <p id="auth-msg" class="msg" role="status"></p>
      </form>
      ${up ? "" : `<p style="text-align:center;margin:-8px 0 0"><button class="link-btn" data-act="forgot">Esqueci minha senha</button></p>`}
      <p class="muted" style="text-align:center">${up ? "Já tem conta?" : "Primeira vez aqui?"}
        <button class="link-btn" data-act="auth-switch">${up ? "Entrar" : "Criar conta"}</button></p>
    </section>`;
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const msg = $("#auth-msg");
    const btn = e.target.querySelector("button");
    const creds = { email: String(f.get("email")).trim(), password: String(f.get("password")) };
    msg.className = "msg err";
    if (!/^\S+@\S+\.\S+$/.test(creds.email)) return (msg.textContent = "Digite um e-mail válido.");
    if (creds.password.length < 6) return (msg.textContent = "A senha precisa de pelo menos 6 caracteres.");
    btn.disabled = true;
    msg.textContent = "";
    try {
      if (state.signUp) {
        const { data, error } = await sb.auth.signUp({ ...creds, options: { emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (!data.session) {
          msg.className = "msg";
          msg.textContent = "Conta criada. Abra o link que enviamos para o seu e-mail e depois entre.";
        }
      } else {
        const { error } = await sb.auth.signInWithPassword(creds);
        if (error) throw error;
      }
    } catch (err) {
      msg.textContent =
        err.message === "Invalid login credentials" ? "E-mail ou senha incorretos." :
        err.message === "Email not confirmed" ? "Confirme seu e-mail pelo link que enviamos antes de entrar." :
        err.message?.includes("already registered") ? "Esse e-mail já tem conta. Use Entrar." :
        /fetch/i.test(err.message) ? "Sem internet. Conecte-se para entrar." : err.message;
    } finally {
      btn.disabled = false;
    }
  };
}

// ---------- Início ----------
function productCard(p, { inList } = {}) {
  const last = state.prices.get(nameKey(p.name));
  const priceHtml = last
    ? `<span class="prod-price num">${brl.format(last.price)}<small>${priceLabel(last.unit)}</small></span>`
    : `<span class="prod-meta">Por ${unitShort(p.unit)}</span>`;
  return `
    <article class="prod">
      <div class="prod-art">${tint(p.cat || p.category)}<span aria-hidden="true">${p.emoji || categoryOf(p.cat || p.category).emoji}</span></div>
      ${p.custom ? `<button class="prod-rm" data-act="custom-rm" data-id="${p.id}" aria-label="Remover ${esc(p.name)} dos seus itens">${icon("x")}</button>` : ""}
      ${inList ? `<span class="in-list">${icon("check")}${esc(fmtQty(inList.quantity, inList.unit))}</span>` : ""}
      <div class="prod-name">${esc(p.name)}</div>
      <div class="prod-foot">${priceHtml}
        <button class="fab" data-act="add" data-name="${esc(p.name)}" aria-label="${inList ? "Ajustar" : "Adicionar"} ${esc(p.name)}">${icon(inList ? "check" : "plus")}</button>
      </div>
    </article>`;
}

function searchBox(placeholder) {
  return `
    <div class="add-row">
      <label class="field">${icon("search")}<span class="sr-only">${placeholder}</span>
        <input id="search" type="search" placeholder="${placeholder}" autocomplete="off" enterkeyhint="done">
      </label>
      <ul id="suggest" class="suggest" hidden></ul>
    </div>`;
}

function bindSearch({ allowCustom = false, onPick = addProduct } = {}) {
  const input = $("#search");
  const box = $("#suggest");
  if (!input) return;
  const show = () => {
    const q = input.value.trim();
    if (!q) return (box.hidden = true);
    const res = searchCatalog(q, 7, state.customs);
    const exact = res.some((p) => nameKey(p.name) === nameKey(q));
    const rows = res.map((p) => `<li><button data-act="pick" data-name="${esc(p.name)}"><span class="e">${p.emoji || categoryOf(p.cat).emoji}</span><span class="n">${esc(p.name)}</span><span class="u">${p.custom ? "Seu item" : esc(p.cat)}</span></button></li>`);
    if (allowCustom && !exact) rows.push(`<li><button data-act="pick-custom" data-name="${esc(q)}"><span class="e">✏️</span><span class="n">Adicionar “${esc(q)}”</span></button></li>`);
    box.innerHTML = rows.join("") || `<li class="muted" style="padding:12px">Nada encontrado. Use a aba Lista para criar um item próprio.</li>`;
    box.hidden = false;
  };
  input.oninput = show;
  input.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const first = box.querySelector("button");
      if (first) first.click();
    } else if (e.key === "Escape") box.hidden = true;
  };
  box.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const name = b.dataset.name;
    const p = b.dataset.act === "pick" ? findAnyProduct(name) : guessProduct(name);
    input.value = "";
    box.hidden = true;
    await onPick(p);
    $("#search")?.focus();
  };
}

function guessProduct(name) {
  const clean = name.trim().slice(0, 120);
  const near = searchCatalog(clean, 1)[0];
  return { name: clean[0].toUpperCase() + clean.slice(1), cat: near?.cat || "Outros", unit: "un", emoji: null };
}

function renderHome() {
  const l = state.lists.find((x) => x.id === activeId()) || state.lists[0];
  const pr = l ? progress(l.items || []) : null;
  const again = state.frequent.slice(0, 10);
  const name = firstName();
  view.innerHTML = `
    <header class="head">
      <div class="head-text">
        <h1 class="title">Olá${name ? `, ${esc(name)}` : ""}</h1>
        <p class="sub">${esc(dateLong(Date.now()))}</p>
      </div>
      <a class="round" href="#/perfil" aria-label="Perfil"><strong>${esc((name || "?")[0])}</strong></a>
    </header>
    ${searchBox("Buscar frutas, arroz, café…")}
    ${l ? `
      <a class="hero" href="#/lista/${l.id}">
        <span class="hero-art" aria-hidden="true">🍊🍎</span>
        <div class="hero-kicker">Sua próxima feira</div>
        <h2>${esc(l.name)}</h2>
        <div class="bar"><i style="width:${pr.pct}%"></i></div>
        <div class="hero-foot"><span class="num">${pr.total ? `${pr.done} de ${pr.total} itens no carrinho` : "Lista vazia"}</span><span class="hero-cta">Abrir lista</span></div>
      </a>` : `
      <button class="hero" data-act="new-list" style="width:100%;text-align:left;border:0">
        <span class="hero-art" aria-hidden="true">🧺</span>
        <div class="hero-kicker">Nenhuma lista aberta</div>
        <h2>Comece a lista da próxima feira</h2>
        <div class="hero-foot"><span></span><span class="hero-cta">Criar lista</span></div>
      </button>`}

    <div class="section-h"><h2>Categorias</h2><a href="#/categorias">Ver todas</a></div>
    <div class="cat-grid">
      ${CATEGORIES.slice(0, 9).map((c, i) => `
        <a class="cat" href="#/categorias" data-act="cat" data-idx="${i}">
          <span class="cat-ic">${tint(c.name)}<span aria-hidden="true">${c.emoji}</span></span>${esc(c.name.split(" e ")[0])}
        </a>`).join("")}
    </div>

    ${again.length ? `
      <div class="section-h"><h2>Comprar de novo</h2><a href="#/historico">Histórico</a></div>
      <div class="rail">${again.map((p) => productCard({ ...p, cat: p.category, emoji: p.emoji || findProduct(p.name)?.emoji, unit: p.unit })).join("")}</div>` : ""}
  `;
  bindSearch({ allowCustom: true });
}

// ---------- Categorias ----------
function renderCats() {
  const cat = CATEGORIES[state.catIdx] || CATEGORIES[0];
  const prods = PRODUCTS.filter((p) => p.cat === cat.name);
  const mine = state.customs.filter((p) => p.cat === cat.name);
  const inList = new Map((state.activeItems || []).map((i) => [nameKey(i.name), i]));
  view.innerHTML = `
    <header class="head"><div class="head-text"><h1 class="title">Categorias</h1></div></header>
    ${searchBox("Buscar em todas as categorias")}
    <div class="cats-layout">
      <nav class="cats-side" aria-label="Setores">
        ${CATEGORIES.map((c, i) => `<button data-act="cat" data-idx="${i}" ${i === state.catIdx ? 'aria-current="true"' : ""}><span aria-hidden="true">${c.emoji}</span><span>${esc(c.name)}</span></button>`).join("")}
      </nav>
      <section class="cats-main" aria-live="polite">
        <div class="row between" style="margin-bottom:12px"><h2 style="margin:0;font-size:1.35rem;font-weight:800">${esc(cat.name)}</h2><span class="muted num">${prods.length + mine.length} itens</span></div>
        <div class="row between" style="margin:4px 0 10px"><strong>Seus itens</strong><span class="muted num">${mine.length} de ${CUSTOM_LIMIT}</span></div>
        <div class="prod-grid" style="margin-bottom:22px">
          ${mine.map((p) => productCard(p, { inList: inList.get(nameKey(p.name)) })).join("")}
          ${mine.length < CUSTOM_LIMIT
            ? `<button class="prod prod-new" data-act="custom-new">${icon("plus")}<span>Adicionar item que não está aqui</span></button>`
            : `<p class="hint" style="grid-column:1/-1;margin:0">Você chegou ao limite de ${CUSTOM_LIMIT} itens próprios nesta categoria. Toque no × de um item para liberar espaço.</p>`}
        </div>
        ${prods.length ? `<div class="row between" style="margin-bottom:10px"><strong>Catálogo</strong></div>` : ""}
        ${prods.length ? `<div class="prod-grid">${prods.map((p) => productCard(p, { inList: inList.get(nameKey(p.name)) })).join("")}</div>`
          : ""}
      </section>
    </div>`;
  bindSearch({ allowCustom: true });
}

// ---------- Minhas listas ----------
function renderLists() {
  view.innerHTML = `
    <header class="head">
      <a class="round" href="#/lista" aria-label="Voltar">${icon("back")}</a>
      <div class="head-text"><h1 class="title sm">Minhas listas</h1><p class="sub">Toque em uma lista para usar</p></div>
    </header>
    <form id="new-list" class="field" style="margin-bottom:16px">
      <input name="name" maxlength="80" placeholder="Nova lista (ex.: Feira de sábado)" aria-label="Nome da nova lista" required>
      <button class="fab" aria-label="Criar lista">${icon("plus")}</button>
    </form>
    <div class="stack">
      ${state.lists.map((l) => {
        const pr = progress(l.items || []);
        return `<a class="list-card" href="#/lista/${l.id}" data-act="use-list" data-id="${l.id}">
          <div class="t"><strong>${esc(l.name)}</strong>
            <span class="muted num" style="font-size:.88rem">${pr.total ? `${pr.done} de ${pr.total} itens` : "Vazia"}</span>
            <div class="bar"><i style="width:${pr.pct}%"></i></div></div>
          ${l.id === activeId() ? '<span class="badge">Em uso</span>' : ""}
          ${!isOwner(l) ? '<span class="badge">Compartilhada</span>' : ""}
          ${icon("chev")}
        </a>`;
      }).join("") || `<div class="empty"><span class="big">📝</span><h3>Nenhuma lista aberta</h3>Crie uma acima ou repita uma compra do histórico.</div>`}
    </div>`;
  $("#new-list").onsubmit = async (e) => {
    e.preventDefault();
    const name = new FormData(e.target).get("name").trim();
    if (!name) return;
    const l = await createList(name).catch(fail);
    if (l) { setActive(l.id); location.hash = `#/lista/${l.id}`; }
  };
}

// ---------- Lista ----------
function itemRow(i) {
  const sub = [];
  if (i.recipe) sub.push(`para: ${esc(i.recipe)}`);
  if (i.note) sub.push(esc(i.note));
  if (i.unit_price != null) sub.push(`<span class="num">${brl.format(lineTotal(i))}</span>`);
  return `
    <li class="item ${i.checked ? "done" : ""}" data-id="${i.id}">
      <button class="tick" data-act="tick" role="checkbox" aria-checked="${i.checked}" aria-label="${esc(i.name)}">${icon("check")}</button>
      <span class="item-emoji" aria-hidden="true">${i.emoji || categoryOf(i.category).emoji}</span>
      <button class="item-body" data-act="edit" aria-label="Editar ${esc(i.name)}">
        <span class="item-name">${esc(i.name)}</span>
        ${sub.length ? `<span class="item-sub">${sub.join(" · ")}</span>` : ""}
      </button>
      <button class="item-qty num" data-act="edit" aria-label="Quantidade de ${esc(i.name)}: ${esc(fmtQty(i.quantity, i.unit))}">${esc(fmtQty(i.quantity, i.unit))}</button>
    </li>`;
}

function renderList() {
  document.querySelector(".dock")?.remove();
  view.classList.remove("has-dock");
  const l = state.list;
  if (l.status === "done") return (location.hash = `#/historico/${l.id}`);
  const pr = progress(state.items);
  const shown = state.filter === "left" ? state.items.filter((i) => !i.checked) : state.items;
  const groups = groupItems(shown);
  view.innerHTML = `
    <header class="head">
      <div class="head-text">
        <h1 class="title">${esc(l.name)}</h1>
        <p class="sub num">${pr.total ? `${pr.done} de ${pr.total} no carrinho` : "Comece adicionando itens"}${!isOwner(l) ? " · compartilhada com você" : ""}</p>
      </div>
      <button class="round" data-act="list-menu" aria-label="Opções da lista">${icon("more")}</button>
    </header>
    <div class="bar" role="progressbar" aria-valuenow="${pr.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso"><i style="width:${pr.pct}%"></i></div>
    ${searchBox("Adicionar item à lista")}
    ${state.items.length ? `
      <div class="chips" role="group" aria-label="Mostrar" style="margin-top:12px">
        <button class="chip" data-act="filter" data-f="all" aria-pressed="${state.filter === "all"}">Todos · ${pr.total}</button>
        <button class="chip" data-act="filter" data-f="left" aria-pressed="${state.filter === "left"}">Faltam · ${pr.total - pr.done}</button>
        <button class="chip" data-act="goto-cats">${icon("grid")} Catálogo</button>
      </div>` : ""}
    ${groups.map((g) => `
      <div class="group-h"><strong>${esc(g.cat)}</strong><span class="num">${g.items.length} ${g.items.length > 1 ? "itens" : "item"}</span></div>
      <ul class="items">${g.items.map(itemRow).join("")}</ul>`).join("")}
    ${!state.items.length ? `<div class="empty"><span class="big">🧺</span><h3>Lista vazia</h3>Busque um item acima ou escolha pelo catálogo.<br><br><a class="btn ghost" href="#/categorias">${icon("grid")} Abrir catálogo</a></div>` : ""}
    ${state.items.length && !shown.length ? `<div class="empty"><span class="big">🎉</span><h3>Tudo no carrinho</h3>Hora de finalizar a feira.</div>` : ""}
  `;
  if (state.items.length) renderDock();
  bindSearch({ allowCustom: true });
}

function renderDock() {
  const l = state.list;
  const inCart = estimate(state.items.filter((i) => i.checked));
  const all = estimate(state.items);
  const budget = l.budget != null ? Number(l.budget) : null;
  const ref = budget ?? all;
  const pct = ref > 0 ? Math.min(100, (inCart / ref) * 100) : 0;
  const over = budget != null && all > budget;
  const dock = document.createElement("div");
  dock.className = "dock";
  dock.innerHTML = `
    <div class="pricetag ${over ? "over" : ""}">
      <button class="pricetag-info" data-act="budget" aria-label="Definir orçamento">
        <span class="pricetag-label">No carrinho</span>
        <span class="pricetag-total num">${brl.format(inCart)}</span>
        <span class="pricetag-of num">${budget != null
          ? (over ? `Estimado ${brl.format(all)} passa do orçamento de ${brl.format(budget)}` : `de ${brl.format(budget)} de orçamento`)
          : `Estimado ${brl.format(all)}`}</span>
        <span class="pricetag-meter"><i style="width:${pct}%"></i></span>
      </button>
      <button class="pricetag-go" data-act="finish">${icon("check")} Finalizar</button>
    </div>`;
  dock.onclick = onAction;
  document.querySelector(".app").append(dock);
  view.classList.add("has-dock");
}

// ---------- Folha do item ----------
function openItemSheet(item) {
  const draft = { ...item };
  const last = state.prices.get(nameKey(item.name));
  const draw = () => {
    const step = stepFor(draft.unit);
    const quick = { kg: [0.5, 1, 1.5, 2], g: [100, 250, 500], l: [1, 2, 6], un: [1, 2, 6, 12] }[draft.unit] || [1, 2, 3];
    const hint = unitHint(draft);
    const total = lineTotal(draft);
    sheet.innerHTML = `
      <form class="sheet-in" method="dialog" id="item-form">
        <div class="grab"></div>
        <div class="sheet-head">
          <div class="sheet-art">${tint(draft.category)}<span aria-hidden="true">${draft.emoji || categoryOf(draft.category).emoji}</span></div>
          <div style="flex:1;min-width:0">
            <h2 id="sheet-title">${esc(draft.name)}</h2>
            <select class="input" name="category" aria-label="Setor" style="margin-top:6px;min-height:40px;padding:6px 10px">
              ${CATEGORY_NAMES.map((c) => `<option ${c === draft.category ? "selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
          </div>
        </div>

        <div class="seg" role="group" aria-label="Comprar por">
          ${UNITS.map((u) => `<button type="button" data-unit="${u.id}" aria-pressed="${u.id === draft.unit}">${esc(u.short === "bdj" ? "bandeja" : u.short === "pct" ? "pacote" : u.short === "dz" ? "dúzia" : u.short)}</button>`).join("")}
        </div>

        <div class="row between">
          <div><strong>Quantidade</strong><div class="hint" data-live="hint">${esc(hint) || "&nbsp;"}</div></div>
          <div class="stepper">
            <button type="button" data-step="-1" aria-label="Diminuir">${icon("minus")}</button>
            <input name="quantity" inputmode="decimal" value="${fmtNum(draft.quantity)}" aria-label="Quantidade">
            <span class="u">${esc(unitShort(draft.unit))}</span>
            <button type="button" data-step="1" aria-label="Aumentar">${icon("plus")}</button>
          </div>
        </div>
        <div class="quick">${quick.map((q) => `<button type="button" data-q="${q}">${esc(fmtQty(q, draft.unit))}</button>`).join("")}</div>

        <label class="lbl">Preço ${draft.unit === "kg" || draft.unit === "g" ? "por kg" : draft.unit === "l" ? "por litro" : "por unidade"} <small>(opcional — ajuda a estimar o total)</small>
          <div class="field" style="min-height:50px"><span class="muted">R$</span>
            <input name="unit_price" inputmode="decimal" placeholder="0,00" value="${draft.unit_price != null ? fmtNum(draft.unit_price, 2) : ""}"></div>
        </label>
        ${last ? `<div class="last-price">Última vez: ${brl.format(last.price)}${priceLabel(last.unit)}${last.place ? ` em ${esc(last.place)}` : ""} · ${esc(dateShort(last.date))}</div>` : ""}
        <div class="row between" data-live="total-row" ${total ? "" : "hidden"}><span class="muted">Total deste item</span><strong class="num" data-live="total">${brl.format(total)}</strong></div>

        <label class="lbl">Observação
          <input class="input" name="note" maxlength="200" placeholder="Ex.: bem madura, marca preferida" value="${esc(draft.note || "")}">
        </label>

        <div class="sheet-actions">
          <button type="button" class="btn ghost" data-sheet="delete" aria-label="Remover da lista">${icon("trash")}</button>
          <button type="submit" class="btn primary">Salvar</button>
        </div>
      </form>`;
    const f = $("#item-form");
    const readForm = () => {
      draft.category = f.category.value;
      const q = parseNum(f.quantity.value);
      if (q) draft.quantity = q;
      const p = f.unit_price.value.trim();
      draft.unit_price = p ? parseNum(p, { allowZero: true }) ?? draft.unit_price : null;
      draft.note = f.note.value.trim() || null;
    };
    f.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.unit) {
        readForm();
        const from = draft.unit, to = b.dataset.unit;
        if (from === to) return;
        if (from === "kg" && to === "g") draft.quantity = Math.round(draft.quantity * 1000);
        else if (from === "g" && to === "kg") draft.quantity = Math.max(0.1, Math.round(draft.quantity / 100) / 10);
        else if (to === "g") draft.quantity = 250;
        else if (from === "g" || !Number.isInteger(draft.quantity)) draft.quantity = 1;
        if ((from === "kg" || from === "g") !== (to === "kg" || to === "g")) draft.unit_price = null;
        draft.unit = to;
        draw();
      } else if (b.dataset.step) {
        readForm();
        const n = Math.round((draft.quantity + Number(b.dataset.step) * step) * 1000) / 1000;
        if (n > 0) draft.quantity = n;
        draw();
      } else if (b.dataset.q) {
        readForm();
        draft.quantity = Number(b.dataset.q);
        draw();
      } else if (b.dataset.sheet === "delete") {
        sheet.close();
        const real = state.items.find((x) => x.id === item.id);
        if (real) deleteItem(real);
      }
    };
    // atualiza só a dica e o total enquanto digita (sem redesenhar: o toque em Salvar não se perde)
    f.quantity.oninput = f.unit_price.oninput = () => {
      readForm();
      const t = lineTotal(draft);
      f.querySelector('[data-live="hint"]').innerHTML = esc(unitHint(draft)) || "&nbsp;";
      f.querySelector('[data-live="total-row"]').hidden = !t;
      f.querySelector('[data-live="total"]').textContent = brl.format(t);
    };
    f.onsubmit = (e) => {
      e.preventDefault();
      const q = parseNum(f.quantity.value);
      if (!q) {
        f.quantity.focus();
        return toast("Digite uma quantidade maior que zero.");
      }
      readForm();
      sheet.close();
      const real = state.items.find((x) => x.id === item.id);
      if (!real) return;
      const patch = {};
      for (const k of ["category", "quantity", "unit", "unit_price", "note"]) {
        if (draft[k] !== real[k]) patch[k] = draft[k];
      }
      if (Object.keys(patch).length) patchItem(real, patch);
    };
  };
  draw();
  sheet.showModal();
}

sheet.addEventListener("click", (e) => {
  if (e.target === sheet) sheet.close();
});

function openMenuSheet(title, entries) {
  sheet.innerHTML = `
    <div class="sheet-in">
      <div class="grab"></div>
      <h2 id="sheet-title">${esc(title)}</h2>
      <div class="menu">${entries.map((e, i) => `<button data-i="${i}" class="${e.danger ? "danger" : ""}">${icon(e.icon)}${esc(e.label)}</button>`).join("")}</div>
    </div>`;
  sheet.querySelector(".menu").onclick = (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    sheet.close();
    entries[Number(b.dataset.i)].run();
  };
  sheet.showModal();
}

function openPromptSheet({ title, label, value = "", placeholder = "", inputmode = "text", submit = "Salvar", note = "" }) {
  return new Promise((resolve) => {
    sheet.innerHTML = `
      <form class="sheet-in" id="prompt-form">
        <div class="grab"></div>
        <h2 id="sheet-title">${esc(title)}</h2>
        <label class="lbl">${esc(label)}<input class="input" name="v" value="${esc(value)}" placeholder="${esc(placeholder)}" inputmode="${inputmode}" maxlength="80"></label>
        ${note ? `<p class="hint" style="margin:-8px 0 0">${esc(note)}</p>` : ""}
        <div class="sheet-actions"><button type="button" class="btn ghost" data-cancel>Cancelar</button><button class="btn primary">${esc(submit)}</button></div>
      </form>`;
    const f = $("#prompt-form");
    let done = false;
    f.onsubmit = (e) => { e.preventDefault(); done = true; sheet.close(); resolve(f.v.value.trim()); };
    f.querySelector("[data-cancel]").onclick = () => sheet.close();
    sheet.addEventListener("close", () => !done && resolve(null), { once: true });
    sheet.showModal();
    f.v.select();
  });
}

function confirmSheet(title, text, okLabel, danger = true) {
  return new Promise((resolve) => {
    sheet.innerHTML = `
      <div class="sheet-in">
        <div class="grab"></div>
        <h2 id="sheet-title">${esc(title)}</h2>
        <p class="muted" style="margin:0">${esc(text)}</p>
        <div class="sheet-actions"><button class="btn ghost" data-v="0">Cancelar</button><button class="btn ${danger ? "primary" : "primary"}" data-v="1" style="${danger ? "background:var(--tomato)" : ""}">${esc(okLabel)}</button></div>
      </div>`;
    let done = false;
    sheet.querySelector(".sheet-actions").onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      done = true;
      sheet.close();
      resolve(b.dataset.v === "1");
    };
    sheet.addEventListener("close", () => !done && resolve(false), { once: true });
    sheet.showModal();
  });
}

async function openShareSheet(list) {
  sheet.innerHTML = `<div class="sheet-in"><div class="grab"></div><h2 id="sheet-title">Compartilhar lista</h2><p class="muted">Carregando…</p></div>`;
  sheet.showModal();
  const { data: people, error } = await sb.rpc("list_people", { p_list: list.id });
  if (error) { sheet.close(); return toast("Conecte-se à internet para compartilhar."); }
  const owner = isOwner(list);
  const draw = (msg = "", err = false) => {
    sheet.innerHTML = `
      <form class="sheet-in" id="share-form">
        <div class="grab"></div>
        <h2 id="sheet-title">Compartilhar “${esc(list.name)}”</h2>
        <p class="muted" style="margin:0">Quem estiver na lista vê e marca os itens em tempo real. Bom para dividir a feira com a família.</p>
        <div>${people.map((p) => `<div class="person"><span class="avatar">${esc(p.email[0].toUpperCase())}</span><div style="flex:1;min-width:0"><strong style="overflow-wrap:anywhere">${esc(p.email)}</strong><div class="hint">${p.is_owner ? "Dono da lista" : "Pode editar"}</div></div>
          ${owner && !p.is_owner ? `<button type="button" class="link-btn" data-rm="${p.user_id}" style="color:var(--tomato)">Remover</button>` : ""}</div>`).join("")}</div>
        ${owner ? `
          <label class="lbl">Convidar por e-mail <small>A pessoa precisa ter conta no app.</small>
            <input class="input" name="email" type="email" inputmode="email" placeholder="nome@email.com" required></label>
          <p class="msg ${err ? "err" : ""}" role="status">${esc(msg)}</p>
          <button class="btn primary block">${icon("share")} Convidar</button>` : `
          <button type="button" class="btn danger block" data-leave>Sair desta lista</button>`}
      </form>`;
    const f = $("#share-form");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const email = f.email.value.trim();
      const { data, error } = await sb.rpc("share_list", { p_list: list.id, p_email: email });
      if (error) return draw(error.message, true);
      if (data === "not_found") return draw("Não encontramos conta com esse e-mail. Peça para a pessoa criar uma conta e tente de novo.", true);
      if (data === "self") return draw("Esse é o seu e-mail.", true);
      const r = await sb.rpc("list_people", { p_list: list.id });
      people.splice(0, people.length, ...(r.data || people));
      draw(`Pronto, ${email} já pode ver e marcar esta lista.`);
    };
    f.onclick = async (e) => {
      const rm = e.target.closest("[data-rm]");
      if (rm) {
        const { error } = await sb.from("list_members").delete().eq("list_id", list.id).eq("user_id", rm.dataset.rm);
        if (error) return draw("Não deu para remover. Tente de novo.", true);
        people.splice(people.findIndex((p) => p.user_id === rm.dataset.rm), 1);
        draw("Pessoa removida da lista.");
      }
      if (e.target.closest("[data-leave]")) {
        const { error } = await sb.rpc("leave_list", { p_list: list.id });
        if (error) return draw("Não deu para sair. Tente de novo.", true);
        sheet.close();
        state.lists = state.lists.filter((x) => x.id !== list.id);
        saveListsCache();
        toast("Você saiu da lista.");
        location.hash = "#/listas";
      }
    };
  };
  draw();
}

function listMenu() {
  const l = state.list;
  const owner = isOwner(l);
  const entries = [
    { icon: "list", label: "Trocar de lista ou criar nova", run: () => (location.hash = "#/listas") },
    { icon: "share", label: owner ? "Compartilhar com a família" : "Pessoas nesta lista", run: () => openShareSheet(l) },
    { icon: "check", label: "Definir orçamento", run: setBudget },
    { icon: "repeat", label: "Desmarcar todos os itens", run: async () => {
      const marked = state.items.filter((i) => i.checked);
      for (const i of marked) { i.checked = false; write("items", "update", i.id, { checked: false }).catch(fail); }
      syncLocal(); rerender();
    } },
  ];
  if (owner) {
    entries.splice(1, 0, { icon: "more", label: "Renomear lista", run: async () => {
      const name = await openPromptSheet({ title: "Renomear lista", label: "Nome", value: l.name });
      if (name) { await patchList(l, { name }); rerender(); }
    } });
    entries.push({ icon: "trash", label: "Excluir lista", danger: true, run: async () => {
      if (!(await confirmSheet("Excluir lista?", `“${l.name}” e os ${state.items.length} itens dela serão apagados.`, "Excluir"))) return;
      await write("lists", "delete", l.id).catch(fail);
      state.lists = state.lists.filter((x) => x.id !== l.id);
      saveListsCache();
      toast("Lista excluída");
      location.hash = "#/listas";
    } });
  } else {
    entries.push({ icon: "x", label: "Sair desta lista", danger: true, run: () => openShareSheet(l) });
  }
  openMenuSheet(l.name, entries);
}

async function setBudget() {
  const l = state.list;
  const v = await openPromptSheet({
    title: "Orçamento da feira", label: "Quanto você quer gastar? (R$)", inputmode: "decimal",
    value: l.budget != null ? fmtNum(l.budget, 2) : "", placeholder: "Ex.: 250,00",
    note: "Deixe em branco para não usar orçamento. O total usa os preços que você anotar nos itens.",
  });
  if (v === null) return;
  const budget = v ? parseNum(v) : null;
  if (v && budget == null) return toast("Digite um valor válido, como 250,00.");
  await patchList(l, { budget });
  rerender();
}

// ---------- Finalizar ----------
function renderFinish() {
  const l = state.list;
  if (l.status === "done") return (location.hash = `#/historico/${l.id}`);
  const picked = state.items.filter((i) => i.checked);
  const missing = state.items.length - picked.length;
  const est = estimate(picked);
  const f = (state.finish ??= { place: "supermercado", carry: true });
  const places = [...new Set(state.done.map((d) => d.place_name).filter(Boolean))].slice(0, 12);
  view.innerHTML = `
    <header class="head">
      <a class="round" href="#/lista/${l.id}" aria-label="Voltar">${icon("back")}</a>
      <div class="head-text"><h1 class="title sm">Finalizar feira</h1><p class="sub num">${picked.length} de ${state.items.length} itens no carrinho</p></div>
    </header>
    <form id="finish" class="stack" style="gap:22px">
      <fieldset style="border:0;padding:0;margin:0;display:grid;gap:10px">
        <legend style="font-weight:750;font-size:1.15rem;margin-bottom:10px">Onde você comprou?</legend>
        <div class="place-grid">
          ${PLACES.map((p) => `<button type="button" class="option" data-place="${p.id}" aria-pressed="${f.place === p.id}"><span class="e" aria-hidden="true">${p.emoji}</span><span class="t"><strong>${p.label}</strong></span></button>`).join("")}
        </div>
        <input class="input" name="place_name" list="places" maxlength="80" placeholder="Nome do lugar (opcional) — ex.: Feira da rua 7" aria-label="Nome do lugar" value="${esc(f.place_name || "")}">
        <datalist id="places">${places.map((p) => `<option value="${esc(p)}">`).join("")}</datalist>
      </fieldset>

      <label class="lbl" style="font-size:1.15rem;font-weight:750">Quanto você pagou?
        <div class="field"><span class="muted">R$</span><input name="paid" inputmode="decimal" placeholder="0,00" value="${f.paid ?? (est ? fmtNum(est, 2) : "")}" required></div>
        <small>${est ? `Pelos preços anotados, a estimativa é ${brl.format(est)}.` : "Digite o valor do cupom ou o que você gastou."}</small>
      </label>

      ${missing ? `
        <button type="button" class="option" data-carry aria-pressed="${f.carry}">
          <span class="e" aria-hidden="true">📝</span>
          <span class="t"><strong>Levar ${missing} ${missing > 1 ? "itens que faltaram" : "item que faltou"} para uma nova lista</strong><small>Para não esquecer na próxima compra</small></span>
          <span class="radio"></span>
        </button>` : ""}

      <button class="btn primary block">${icon("check")} Salvar no histórico</button>
    </form>`;
  const form = $("#finish");
  const keep = () => { f.place_name = form.place_name.value; f.paid = form.paid.value; };
  form.onclick = (e) => {
    const b = e.target.closest("button[type=button]");
    if (!b) return;
    keep();
    if (b.dataset.place) f.place = b.dataset.place;
    if ("carry" in b.dataset) f.carry = !f.carry;
    renderFinish();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    keep();
    const paid = parseNum(f.paid, { allowZero: true });
    if (paid == null) { form.paid.focus(); return toast("Digite quanto você pagou, como 87,50."); }
    form.querySelector(".btn.primary").disabled = true;
    try {
      const left = state.items.filter((i) => !i.checked);
      if (left.length && f.carry) {
        const nl = await createList(`${l.name} (o que faltou)`);
        const rows = left.map((i) => ({ id: uuid(), list_id: nl.id, name: i.name, category: i.category, quantity: i.quantity, unit: i.unit, unit_price: i.unit_price, emoji: i.emoji, note: i.note, checked: false }));
        for (const row of rows) await write("items", "insert", row.id, row);
        cacheSet("items:" + nl.id, rows.map((r) => ({ ...r, created_at: new Date().toISOString() })));
        nl.items = rows.map((r) => ({ id: r.id, checked: false }));
        setActive(nl.id);
      }
      const patch = { status: "done", finished_at: new Date().toISOString(), paid_total: paid, place_type: f.place, place_name: f.place_name.trim() || null };
      await patchList(l, patch);
      state.lists = state.lists.filter((x) => x.id !== l.id);
      saveListsCache();
      state.done.unshift({ ...l, ...patch, items: state.items });
      cacheSet("done", state.done);
      state.finish = null;
      toast("Feira salva no histórico");
      location.hash = `#/historico/${l.id}`;
    } catch (err) {
      fail(err);
      form.querySelector(".btn.primary").disabled = false;
    }
  };
}

// ---------- Histórico ----------
function renderHistory() {
  const months = monthlySpend(state.done);
  const max = Math.max(...months.map((m) => m.total), 1);
  const thisMonth = months[months.length - 1].total;
  const paid = state.done.filter((d) => d.paid_total != null);
  const avg = paid.length ? paid.reduce((s, d) => s + Number(d.paid_total), 0) / paid.length : 0;
  view.innerHTML = `
    <header class="head"><div class="head-text"><h1 class="title">Histórico</h1><p class="sub">Suas compras finalizadas</p></div></header>
    ${state.done.length ? `
      <section class="chart" aria-label="Gasto por mês">
        <div class="chart-top"><span class="muted">Gasto em ${new Date().toLocaleDateString("pt-BR", { month: "long" })}</span><strong class="num">${brl.format(thisMonth)}</strong></div>
        <div class="bars">${months.map((m, i) => `<div class="${i === months.length - 1 ? "now" : ""}" title="${m.label}: ${brl.format(m.total)}"><i style="height:${(m.total / max) * 100}%"></i><span>${m.label}</span></div>`).join("")}</div>
      </section>
      <div class="stats">
        <div class="stat"><strong class="num">${state.done.length}</strong><span>compras</span></div>
        <div class="stat"><strong class="num">${brl.format(avg)}</strong><span>média por compra</span></div>
        <div class="stat"><strong class="num">${state.prices.size}</strong><span>preços anotados</span></div>
      </div>
      <div class="section-h"><h2>Compras</h2></div>
      <div class="stack">
        ${state.done.map((d) => {
          const p = placeOf(d.place_type);
          return `<a class="trip" href="#/historico/${d.id}">
            <span class="trip-ic" aria-hidden="true">${p.emoji}</span>
            <span class="trip-body"><strong>${esc(d.place_name || p.label)}</strong><span>${esc(dateShort(d.finished_at))} · ${(d.items || []).filter((i) => i.checked).length} itens · ${esc(d.name)}</span></span>
            <span class="trip-val num">${d.paid_total != null ? brl.format(d.paid_total) : "—"}</span>
          </a>`;
        }).join("")}
      </div>` : `
      <div class="empty"><span class="big">🧾</span><h3>Nenhuma compra ainda</h3>Quando terminar uma feira, toque em <strong>Finalizar</strong> na lista. Ela aparece aqui com o valor pago e os preços de cada item.</div>`}
  `;
}

function renderTrip(id) {
  const d = state.done.find((x) => x.id === id);
  if (!d) {
    view.innerHTML = `<div class="empty"><span class="big">🧾</span><h3>Compra não encontrada</h3><a class="btn ghost" href="#/historico">Ver histórico</a></div>`;
    return;
  }
  const p = placeOf(d.place_type);
  const items = d.items || [];
  const got = items.filter((i) => i.checked);
  const est = estimate(got);
  view.innerHTML = `
    <header class="head">
      <a class="round" href="#/historico" aria-label="Voltar">${icon("back")}</a>
      <div class="head-text"><h1 class="title sm">${esc(d.place_name || p.label)}</h1><p class="sub">${p.emoji} ${esc(dateLong(d.finished_at))}</p></div>
    </header>
    <div class="panel">
      <div class="row between"><span class="muted">Valor pago</span><strong class="num" style="font-size:1.6rem">${d.paid_total != null ? brl.format(d.paid_total) : "—"}</strong></div>
      ${est ? `<div class="row between" style="margin-top:6px"><span class="muted">Soma dos preços anotados</span><span class="num">${brl.format(est)}</span></div>` : ""}
      <div class="row between" style="margin-top:6px"><span class="muted">Itens comprados</span><span class="num">${got.length} de ${items.length}</span></div>
    </div>
    <div class="row" style="margin-top:14px;gap:10px">
      <button class="btn primary" style="flex:1" data-act="repeat" data-id="${d.id}">${icon("repeat")} Repetir esta lista</button>
      ${isOwner(d) ? `<button class="btn ghost" data-act="del-trip" data-id="${d.id}" aria-label="Excluir do histórico">${icon("trash")}</button>` : ""}
    </div>
    ${groupItems(items).map((g) => `
      <div class="group-h"><strong>${esc(g.cat)}</strong><span class="num">${g.items.length}</span></div>
      <ul class="items">${g.items.map((i) => `
        <li class="item ${i.checked ? "" : "done"}">
          <span class="item-emoji" aria-hidden="true">${i.emoji || categoryOf(i.category).emoji}</span>
          <span class="item-body"><span class="item-name">${esc(i.name)}</span>
            <span class="item-sub num">${esc(fmtQty(i.quantity, i.unit))}${i.unit_price != null ? ` · ${brl.format(i.unit_price)}${priceLabel(i.unit)}` : ""}${i.checked ? "" : " · não comprado"}</span></span>
          <strong class="num">${i.unit_price != null && i.checked ? brl.format(lineTotal(i)) : ""}</strong>
        </li>`).join("")}</ul>`).join("")}
  `;
}

async function repeatTrip(id) {
  const d = state.done.find((x) => x.id === id);
  if (!d) return;
  const nl = await createList(`Feira de ${weekdayName()}`).catch(fail);
  if (!nl) return;
  const rows = (d.items || []).map((i) => ({
    id: uuid(), list_id: nl.id, name: i.name, category: i.category, quantity: i.quantity, unit: i.unit,
    unit_price: i.unit_price, emoji: i.emoji, note: i.note, checked: false,
  }));
  for (const r of rows) await write("items", "insert", r.id, r).catch(fail);
  cacheSet("items:" + nl.id, rows.map((r) => ({ ...r, created_at: new Date().toISOString() })));
  nl.items = rows.map((r) => ({ id: r.id, checked: false }));
  saveListsCache();
  setActive(nl.id);
  toast(`Nova lista com ${rows.length} itens`);
  location.hash = `#/lista/${nl.id}`;
}

// ---------- Perfil ----------
function renderProfile() {
  const u = state.user;
  const name = u.user_metadata?.name || "";
  const total = state.done.reduce((s, d) => s + Number(d.paid_total || 0), 0);
  view.innerHTML = `
    <header class="head">
      <span class="avatar" style="width:64px;height:64px;font-size:1.6rem">${esc((firstName() || "?")[0])}</span>
      <div class="head-text"><h1 class="title sm">${esc(name || firstName() || "Seu perfil")}</h1><p class="sub" style="overflow-wrap:anywhere">${esc(u.email)}</p></div>
    </header>
    <form id="name-form" class="panel stack" style="gap:12px">
      <label class="lbl">Como quer ser chamado?<input class="input" name="name" maxlength="60" value="${esc(name)}" placeholder="Seu nome"></label>
      <button class="btn ghost">Salvar nome</button>
    </form>
    <div class="stats">
      <div class="stat"><strong class="num">${state.done.length}</strong><span>compras</span></div>
      <div class="stat"><strong class="num">${brl.format(total)}</strong><span>gasto total</span></div>
      <div class="stat"><strong class="num">${state.lists.length}</strong><span>listas abertas</span></div>
    </div>
    <div class="panel" style="margin-top:12px">
      <h2 style="margin:0 0 8px;font-size:1.15rem">Instalar no celular</h2>
      <p class="muted" style="margin:0 0 6px"><strong>Android (Chrome):</strong> menu ⋮ → Instalar app.</p>
      <p class="muted" style="margin:0"><strong>iPhone (Safari):</strong> Compartilhar → Adicionar à Tela de Início.</p>
      <p class="muted" style="margin:10px 0 0">Depois de aberto uma vez, a lista funciona mesmo sem sinal no mercado.</p>
    </div>
    <div class="panel" style="margin-top:12px">
      <h2 style="margin:0 0 8px;font-size:1.15rem">Senha</h2>
      <p class="muted" style="margin:0 0 12px">Troque a senha que você usa para entrar no app.</p>
      <button class="btn ghost block" data-act="change-password">Mudar senha</button>
    </div>
    <button class="btn danger block" data-act="logout" style="margin-top:12px">Sair da conta</button>
  `;
  $("#name-form").onsubmit = async (e) => {
    e.preventDefault();
    const name = e.target.name.value.trim().slice(0, 60);
    const { data, error } = await sb.auth.updateUser({ data: { name } });
    if (error) return toast("Não deu para salvar. Verifique a internet.");
    state.user = data.user;
    toast("Nome salvo");
    rerender();
  };
}

// ---------- Receitas ----------
const RECIPE_EMOJIS = ["🍲", "🍛", "🍝", "🥘", "🍗", "🥩", "🐟", "🥗", "🍳", "🥪", "🍕", "🌮", "🍰", "🥕", "🍓", "☕", "🥤", "🍜"];

function normRecipe(r) {
  const items = fixCats([...(r.recipe_items || r.items || [])]).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const { recipe_items, ...rest } = r;
  return { ...rest, items };
}

async function loadRecipes() {
  if (pendingCount()) {
    state.recipes = cacheGet("recipes", []);
    return;
  }
  const r = await read("recipes", () => sb.from("recipes").select("*, recipe_items(*)").order("name"));
  state.recipes = (r.data || []).map(normRecipe);
}
function saveRecipesCache() {
  cacheSet("recipes", state.recipes.map(({ items, ...r }) => ({ ...r, recipe_items: items })));
}
const findRecipe = (id) => state.recipes.find((r) => r.id === id) || STARTERS.find((r) => r.id === id) || null;

function recipeCard(r) {
  return `<a class="trip" href="#/receitas/${r.id}">
    <span class="trip-ic" aria-hidden="true">${r.emoji || "🍲"}</span>
    <span class="trip-body"><strong>${esc(r.name)}</strong><span>${r.items.length} ingredientes · rende ${r.servings} ${r.servings > 1 ? "porções" : "porção"}</span></span>
    ${icon("chev")}
  </a>`;
}

function renderRecipes() {
  view.innerHTML = `
    <header class="head">
      <div class="head-text"><h1 class="title">Receitas</h1><p class="sub">Escolha uma receita e os ingredientes vão para a lista</p></div>
      <a class="round" href="#/receitas/nova" aria-label="Nova receita">${icon("plus")}</a>
    </header>
    <div class="section-h"><h2>Suas receitas</h2>${state.recipes.length ? `<a href="#/receitas/nova">Nova receita</a>` : ""}</div>
    ${state.recipes.length ? `<div class="stack">${state.recipes.map(recipeCard).join("")}</div>` : `
      <a class="option" href="#/receitas/nova" style="text-decoration:none">
        <span class="e" aria-hidden="true">📝</span>
        <span class="t"><strong>Criar minha primeira receita</strong><small>Ou abra uma sugestão abaixo e toque em “Copiar para editar”.</small></span>
        ${icon("plus")}
      </a>`}
    <div class="section-h"><h2>Sugestões</h2></div>
    <div class="stack">${STARTERS.map(recipeCard).join("")}</div>`;
}

function renderRecipe(id) {
  const r = findRecipe(id);
  if (!r) {
    view.innerHTML = `<div class="empty"><span class="big">🍲</span><h3>Receita não encontrada</h3><a class="btn ghost" href="#/receitas">Ver receitas</a></div>`;
    return;
  }
  if (state.rx?.id !== id) state.rx = { id, servings: r.servings, off: new Set() };
  const rx = state.rx;
  const factor = rx.servings / r.servings;
  const chosen = r.items.filter((_, i) => !rx.off.has(i)).length;
  view.innerHTML = `
    <header class="head">
      <a class="round" href="#/receitas" aria-label="Voltar">${icon("back")}</a>
      <div class="head-text"><h1 class="title sm">${esc(r.name)}</h1><p class="sub">${r.starter ? "Sugestão do app" : "Sua receita"} · rende ${r.servings} ${r.servings > 1 ? "porções" : "porção"}</p></div>
      <span class="sheet-art" aria-hidden="true" style="width:56px;height:56px;font-size:1.9rem"><i class="tint" style="background:#FBEBD6"></i><span>${r.emoji || "🍲"}</span></span>
    </header>

    <div class="panel row between">
      <div><strong>Vou fazer</strong><div class="hint">As quantidades se ajustam</div></div>
      <div class="stepper">
        <button type="button" data-act="rx-serv" data-d="-1" aria-label="Menos porções" ${rx.servings <= 1 ? "disabled" : ""}>${icon("minus")}</button>
        <input value="${rx.servings}" inputmode="numeric" aria-label="Porções" data-rx-serv style="width:56px">
        <span class="u">porç${rx.servings > 1 ? "ões" : "ão"}</span>
        <button type="button" data-act="rx-serv" data-d="1" aria-label="Mais porções">${icon("plus")}</button>
      </div>
    </div>

    <div class="group-h"><strong>Ingredientes</strong><span>Desmarque o que já tem em casa</span></div>
    <ul class="items">
      ${r.items.map((it, i) => {
        const q = scaleQty(it.quantity, it.unit, factor);
        const on = !rx.off.has(i);
        return `<li class="item rx-ing ${on ? "on" : "off"}" data-i="${i}">
          <button class="tick" data-act="rx-toggle" role="checkbox" aria-checked="${on}" aria-label="Levar ${esc(it.name)}">${icon("check")}</button>
          <span class="item-emoji" aria-hidden="true">${it.emoji || categoryOf(it.category).emoji}</span>
          <span class="item-body"><span class="item-name">${esc(it.name)}</span>${on ? "" : `<span class="item-sub">Já tenho em casa</span>`}</span>
          <span class="item-qty num">${esc(fmtQty(q, it.unit))}</span>
        </li>`;
      }).join("")}
    </ul>

    <button class="btn primary block" data-act="rx-add" style="margin-top:18px" ${chosen ? "" : "disabled"}>${icon("cart")} ${chosen ? `Adicionar ${chosen} ${chosen > 1 ? "ingredientes" : "ingrediente"} à lista` : "Nenhum ingrediente marcado"}</button>
    <div class="row" style="margin-top:10px;gap:10px">
      ${r.starter
        ? `<button class="btn ghost" style="flex:1" data-act="rx-copy">${icon("copy")} Copiar para editar</button>`
        : `<a class="btn ghost" style="flex:1" href="#/receitas/${r.id}/editar">${icon("edit")} Editar</a>
           <button class="btn ghost" data-act="rx-delete" aria-label="Excluir receita">${icon("trash")}</button>`}
    </div>`;
  const inp = view.querySelector("[data-rx-serv]");
  inp.onchange = () => {
    const n = Math.round(parseNum(inp.value) || 0);
    if (n >= 1 && n <= 100) rx.servings = n;
    rerender();
  };
}

async function addRecipeToList(r) {
  const rx = state.rx;
  const factor = rx.servings / r.servings;
  const ings = r.items.filter((_, i) => !rx.off.has(i))
    .map((it) => ({ name: it.name, category: it.category, unit: it.unit, emoji: it.emoji, quantity: scaleQty(it.quantity, it.unit, factor) }));
  if (!ings.length) return;
  const list = await ensureActiveList();
  const items = [...(await getItemsOf(list.id))];
  const plan = planRecipeAdd(items, ings, r.name);
  try {
    for (const u of plan.updates) {
      const patch = { quantity: u.quantity, checked: false, recipe: u.recipe };
      Object.assign(u.item, patch);
      await write("items", "update", u.item.id, patch);
    }
    for (const ing of plan.inserts) {
      const last = state.prices.get(nameKey(ing.name));
      const row = {
        id: uuid(), list_id: list.id, name: ing.name, category: ing.category || "Outros", unit: ing.unit,
        quantity: ing.quantity, unit_price: last && last.unit === ing.unit ? last.price : null,
        emoji: ing.emoji || null, note: null, checked: false, recipe: ing.recipe,
      };
      items.push({ ...row, created_at: new Date().toISOString() });
      await write("items", "insert", row.id, row);
    }
  } catch (e) {
    fail(e);
  }
  cacheSet("items:" + list.id, items);
  const l = state.lists.find((x) => x.id === list.id);
  if (l) { l.items = items.map(({ id, checked }) => ({ id, checked })); saveListsCache(); }
  const n = plan.inserts.length, m = plan.updates.length;
  toast(`${n} ${n === 1 ? "item novo" : "itens novos"}${m ? `, ${m} somado${m > 1 ? "s" : ""}` : ""} em “${list.name}”`, {
    label: "Ver lista", run: () => (location.hash = `#/lista/${list.id}`),
  });
}

function startDraft(r) {
  state.draft = r
    ? { id: r.starter ? null : r.id, name: r.name, emoji: r.emoji || "🍲", servings: r.servings, items: r.items.map((i) => ({ ...i })) }
    : { id: null, name: "", emoji: "🍲", servings: 4, items: [] };
  if (r && !r.starter) state.draft.id = r.id;
}

function renderRecipeEditor() {
  const d = state.draft;
  if (!d) return (location.hash = "#/receitas");
  view.innerHTML = `
    <header class="head">
      <a class="round" href="${d.id ? `#/receitas/${d.id}` : "#/receitas"}" aria-label="Cancelar">${icon("back")}</a>
      <div class="head-text"><h1 class="title sm">${d.id ? "Editar receita" : "Nova receita"}</h1></div>
    </header>
    <form id="rx-form" class="stack" style="gap:18px" novalidate>
      <label class="lbl">Nome<input class="input" name="name" maxlength="80" placeholder="Ex.: Strogonoff da vó" value="${esc(d.name)}" required></label>
      <div class="lbl">Ícone
        <div class="chips" role="group" aria-label="Ícone">${RECIPE_EMOJIS.map((e) => `<button type="button" class="chip" data-emoji="${e}" aria-pressed="${e === d.emoji}" style="font-size:1.3rem;padding:0 12px">${e}</button>`).join("")}</div>
      </div>
      <div class="row between">
        <strong>Rende</strong>
        <div class="stepper">
          <button type="button" data-serv="-1" aria-label="Menos porções">${icon("minus")}</button>
          <input name="servings" inputmode="numeric" value="${d.servings}" aria-label="Porções" style="width:56px">
          <span class="u">porções</span>
          <button type="button" data-serv="1" aria-label="Mais porções">${icon("plus")}</button>
        </div>
      </div>
      <div>
        <div class="group-h" style="margin-top:0"><strong>Ingredientes</strong><span class="num">${d.items.length}</span></div>
        <ul class="items" id="rx-items">
          ${d.items.map((it, i) => `
            <li class="item rx-edit" data-i="${i}">
              <span class="item-emoji" aria-hidden="true">${it.emoji || categoryOf(it.category).emoji}</span>
              <span class="item-name">${esc(it.name)}</span>
              <button type="button" class="round" data-rm="${i}" aria-label="Remover ${esc(it.name)}">${icon("x")}</button>
              <div class="rx-qty">
                <input class="input num" data-f="quantity" inputmode="decimal" value="${fmtNum(it.quantity)}" aria-label="Quantidade de ${esc(it.name)}">
                <select class="input" data-f="unit" aria-label="Medida de ${esc(it.name)}">
                  ${UNITS.map((u) => `<option value="${u.id}" ${u.id === it.unit ? "selected" : ""}>${esc(u.label)}</option>`).join("")}
                </select>
              </div>
            </li>`).join("")}
        </ul>
        ${searchBox("Adicionar ingrediente")}
      </div>
      <p id="rx-msg" class="msg err" role="status"></p>
      <button class="btn primary block">${icon("check")} Salvar receita</button>
    </form>`;
  const f = $("#rx-form");
  const keep = () => {
    d.name = f.name.value;
    const s = Math.round(parseNum(f.servings.value) || 0);
    if (s >= 1 && s <= 100) d.servings = s;
    for (const li of f.querySelectorAll("#rx-items li")) {
      const it = d.items[Number(li.dataset.i)];
      const q = parseNum(li.querySelector('[data-f="quantity"]').value);
      if (q) it.quantity = q;
      it.unit = li.querySelector('[data-f="unit"]').value;
    }
  };
  f.onclick = (e) => {
    const b = e.target.closest("button[type=button]");
    if (!b) return;
    keep();
    if (b.dataset.emoji) d.emoji = b.dataset.emoji;
    if (b.dataset.serv) d.servings = Math.min(100, Math.max(1, d.servings + Number(b.dataset.serv)));
    if (b.dataset.rm) d.items.splice(Number(b.dataset.rm), 1);
    renderRecipeEditor();
  };
  bindSearch({
    allowCustom: true,
    onPick: (p) => {
      keep();
      if (d.items.some((i) => nameKey(i.name) === nameKey(p.name))) return toast(`${p.name} já está na receita`);
      d.items.push({ name: p.name, category: p.cat || "Outros", unit: p.unit || "un", quantity: defaultQty(p.unit || "un"), emoji: p.emoji || null });
      renderRecipeEditor();
    },
  });
  f.onsubmit = async (e) => {
    e.preventDefault();
    keep();
    const msg = $("#rx-msg");
    const name = d.name.trim();
    if (!name) { f.name.focus(); return (msg.textContent = "Dê um nome para a receita."); }
    if (!d.items.length) return (msg.textContent = "Adicione pelo menos um ingrediente.");
    const bad = [...f.querySelectorAll('[data-f="quantity"]')].find((x) => !parseNum(x.value));
    if (bad) { bad.focus(); return (msg.textContent = "Digite quantidades maiores que zero."); }
    f.querySelector(".btn.primary").disabled = true;
    try {
      await saveRecipe({ ...d, name });
    } catch (err) {
      fail(err);
      f.querySelector(".btn.primary").disabled = false;
    }
  };
}

async function saveRecipe(d) {
  const isNew = !d.id;
  const id = d.id || uuid();
  const head = { name: d.name, emoji: d.emoji, servings: d.servings };
  const before = isNew ? null : state.recipes.find((r) => r.id === id);
  if (isNew) await write("recipes", "insert", id, { id, ...head });
  else await write("recipes", "update", id, head);
  const keepIds = new Set();
  const items = [];
  for (const [position, it] of d.items.entries()) {
    const row = { name: it.name, category: it.category || "Outros", quantity: it.quantity, unit: it.unit, emoji: it.emoji || null, position };
    if (it.id && !isNew) {
      keepIds.add(it.id);
      await write("recipe_items", "update", it.id, row);
      items.push({ ...row, id: it.id, recipe_id: id });
    } else {
      const nid = uuid();
      await write("recipe_items", "insert", nid, { id: nid, recipe_id: id, ...row });
      items.push({ ...row, id: nid, recipe_id: id });
    }
  }
  for (const old of before?.items || []) {
    if (!keepIds.has(old.id)) await write("recipe_items", "delete", old.id);
  }
  const rec = { id, ...head, user_id: state.user.id, items };
  state.recipes = [...state.recipes.filter((r) => r.id !== id), rec].sort((a, b) => a.name.localeCompare(b.name));
  saveRecipesCache();
  state.draft = null;
  state.rx = null;
  toast(isNew ? "Receita criada" : "Receita salva");
  location.hash = `#/receitas/${id}`;
}

// ---------- Senha ----------
const authMsg = (err) =>
  /different from the old/i.test(err?.message) ? "A nova senha precisa ser diferente da atual." :
  /weak|pwned|leaked|characters/i.test(err?.message) ? "Essa senha é fraca ou já vazou na internet. Escolha outra." :
  /rate limit|seconds/i.test(err?.message) ? "Muitas tentativas. Espere alguns minutos e tente de novo." :
  /fetch|network/i.test(err?.message) ? "Sem internet. Conecte-se e tente de novo." :
  "Não deu para concluir. Tente de novo.";

function openPasswordSheet({ recovery }) {
  if (!state.user) return;
  const draw = (msg = "") => {
    sheet.innerHTML = `
      <form class="sheet-in" id="pw-form" novalidate>
        <div class="grab"></div>
        <h2 id="sheet-title">${recovery ? "Crie uma nova senha" : "Mudar senha"}</h2>
        ${recovery ? `<p class="muted" style="margin:0">Você entrou pelo link do e-mail. Escolha a nova senha para ${esc(state.user.email)}.</p>` : ""}
        <input type="email" name="username" value="${esc(state.user.email)}" autocomplete="username" hidden>
        ${recovery ? "" : `<label class="lbl">Senha atual<input class="input" type="password" name="current" autocomplete="current-password"></label>`}
        <label class="lbl">Nova senha <small>Pelo menos 6 caracteres.</small><input class="input" type="password" name="next" autocomplete="new-password"></label>
        <label class="lbl">Repita a nova senha<input class="input" type="password" name="confirm" autocomplete="new-password"></label>
        <label class="row" style="gap:8px;font-size:.95rem"><input type="checkbox" name="show" style="width:20px;height:20px;accent-color:var(--leaf)"> Mostrar senhas</label>
        <p class="msg err" role="status">${esc(msg)}</p>
        <div class="sheet-actions">
          <button type="button" class="btn ghost" data-cancel>Cancelar</button>
          <button class="btn primary">Salvar nova senha</button>
        </div>
      </form>`;
    const f = $("#pw-form");
    f.show.onchange = () => f.querySelectorAll("input[type=password], input[data-pw]").forEach((i) => {
      i.dataset.pw = "1";
      i.type = f.show.checked ? "text" : "password";
    });
    f.querySelector("[data-cancel]").onclick = () => sheet.close();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const current = f.current?.value || "";
      const next = f.next.value, confirm = f.confirm.value;
      const err = checkNewPassword({ current, next, confirm, needCurrent: !recovery });
      const out = f.querySelector(".msg");
      if (err) return (out.textContent = err);
      const btn = f.querySelector(".btn.primary");
      btn.disabled = true;
      out.textContent = "";
      try {
        if (!recovery) {
          // confirma a senha atual antes de trocar
          const { error } = await sb.auth.signInWithPassword({ email: state.user.email, password: current });
          if (error) {
            out.textContent = /invalid/i.test(error.message) ? "Senha atual incorreta." : authMsg(error);
            btn.disabled = false;
            f.current.focus();
            return;
          }
        }
        const { error } = await sb.auth.updateUser({ password: next });
        if (error) throw error;
        sheet.close();
        toast("Senha alterada");
      } catch (ex) {
        out.textContent = authMsg(ex);
        btn.disabled = false;
      }
    };
    (f.current || f.next).focus();
  };
  draw();
  sheet.showModal();
}

function openForgotSheet() {
  const typed = $("#auth-form input[name=email]")?.value.trim() || "";
  sheet.innerHTML = `
    <form class="sheet-in" id="forgot-form" novalidate>
      <div class="grab"></div>
      <h2 id="sheet-title">Esqueci minha senha</h2>
      <p class="muted" style="margin:0">Enviamos um link para o seu e-mail. Abra o link neste aparelho para criar uma senha nova.</p>
      <label class="lbl">E-mail<input class="input" type="email" name="email" inputmode="email" autocomplete="email" value="${esc(typed)}"></label>
      <p class="msg" role="status"></p>
      <div class="sheet-actions">
        <button type="button" class="btn ghost" data-cancel>Fechar</button>
        <button class="btn primary">Enviar link</button>
      </div>
    </form>`;
  const f = $("#forgot-form");
  f.querySelector("[data-cancel]").onclick = () => sheet.close();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const out = f.querySelector(".msg");
    const email = f.email.value.trim();
    out.className = "msg err";
    if (!/^\S+@\S+\.\S+$/.test(email)) return (out.textContent = "Digite um e-mail válido.");
    const btn = f.querySelector(".btn.primary");
    btn.disabled = true;
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    btn.disabled = false;
    if (error && !/not found/i.test(error.message)) return (out.textContent = authMsg(error));
    out.className = "msg";
    out.textContent = `Pronto. Se houver conta com ${email}, o link chega em alguns minutos. Confira também o spam.`;
    btn.textContent = "Enviar de novo";
  };
  sheet.showModal();
  f.email.focus();
}

// ---------- Itens próprios ----------
function openCustomSheet(cat) {
  const draft = { name: "", unit: "un" };
  const draw = (msg = "") => {
    sheet.innerHTML = `
      <form class="sheet-in" id="custom-form" novalidate>
        <div class="grab"></div>
        <div class="sheet-head">
          <div class="sheet-art">${tint(cat.name)}<span aria-hidden="true">${cat.emoji}</span></div>
          <div><h2 id="sheet-title">Novo item em ${esc(cat.name)}</h2>
            <p class="hint" style="margin:4px 0 0">Para o que não está no catálogo. Até ${CUSTOM_LIMIT} por categoria.</p></div>
        </div>
        <label class="lbl">Nome<input class="input" name="name" maxlength="60" placeholder="Ex.: Pão de fermentação natural" value="${esc(draft.name)}" autocomplete="off"></label>
        <div class="lbl">Costuma comprar por
          <div class="seg" role="group" aria-label="Medida">
            ${UNITS.map((u) => `<button type="button" data-unit="${u.id}" aria-pressed="${u.id === draft.unit}">${esc(u.label)}</button>`).join("")}
          </div>
        </div>
        <p class="msg err" role="status">${esc(msg)}</p>
        <div class="sheet-actions">
          <button type="button" class="btn ghost" data-cancel>Cancelar</button>
          <button class="btn primary">Salvar item</button>
        </div>
      </form>`;
    const f = $("#custom-form");
    f.onclick = (e) => {
      const b = e.target.closest("button[type=button]");
      if (!b) return;
      draft.name = f.name.value;
      if (b.dataset.unit) { draft.unit = b.dataset.unit; draw(); }
      if ("cancel" in b.dataset) sheet.close();
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      draft.name = f.name.value.trim();
      const err = checkCustomName(draft.name, cat.name, state.customs);
      if (err) return draw(err);
      const name = draft.name[0].toUpperCase() + draft.name.slice(1);
      const row = { id: uuid(), name, category: cat.name, unit: draft.unit, emoji: cat.emoji };
      f.querySelector(".btn.primary").disabled = true;
      try {
        await write("custom_products", "insert", row.id, row);
      } catch (ex) {
        return draw(ex?.message?.includes("Limite") ? ex.message : /duplicate|unique/i.test(ex?.message) ? "Já existe um item seu com esse nome." : "Não deu para salvar. Tente de novo.");
      }
      const p = { id: row.id, name, cat: cat.name, unit: row.unit, emoji: row.emoji, custom: true };
      state.customs.push(p);
      saveCustomsCache();
      sheet.close();
      rerender();
      toast(`${name} salvo em ${cat.name}`, { label: "Pôr na lista", run: () => addProduct(p, { toActive: true }).then(async () => { await loadActiveItems(); rerender(); }) });
    };
    f.name.focus();
  };
  draw();
  sheet.showModal();
}

// ---------- Ações (delegação de eventos) ----------
async function onAction(e) {
  const t = e.target.closest("[data-act]");
  if (!t) return;
  const act = t.dataset.act;
  switch (act) {
    case "auth-switch":
      state.signUp = !state.signUp;
      return renderAuth();
    case "cat":
      e.preventDefault();
      state.catIdx = Number(t.dataset.idx);
      if (location.hash !== "#/categorias") location.hash = "#/categorias";
      else rerender();
      return;
    case "add": {
      const name = t.dataset.name;
      const p = findAnyProduct(name) ||
        (() => { const f = state.frequent.find((x) => x.name === name); return f && { ...f, cat: f.category }; })();
      if (!p) return;
      if (location.hash === "#/categorias" || location.hash === "" || location.hash === "#/") {
        const items = state.activeItems || [];
        const ex = items.find((i) => nameKey(i.name) === nameKey(name));
        if (ex) { toast(`${name} já está na lista · ${fmtQty(ex.quantity, ex.unit)}`, { label: "Ver lista", run: () => (location.hash = "#/lista") }); return; }
      }
      await addProduct(p, { toActive: true, keepQty: !!p.count });
      const l = state.lists.find((x) => x.id === activeId());
      if (l) state.activeItems = cacheGet("items:" + l.id, []);
      rerender();
      return;
    }
    case "new-list": {
      const l = await ensureActiveList().catch(fail);
      if (l) location.hash = `#/lista/${l.id}`;
      return;
    }
    case "use-list":
      setActive(t.dataset.id);
      return;
    case "tick": {
      const id = t.closest("[data-id]").dataset.id;
      const it = state.items.find((i) => i.id === id);
      if (!it) return;
      await patchItem(it, { checked: !it.checked });
      if (it.checked) view.querySelector(`[data-id="${id}"] .tick`)?.classList.add("pop");
      if (it.checked && navigator.vibrate) navigator.vibrate(12);
      return;
    }
    case "edit": {
      const it = state.items.find((i) => i.id === t.closest("[data-id]").dataset.id);
      if (it) openItemSheet(it);
      return;
    }
    case "filter":
      state.filter = t.dataset.f;
      return rerender();
    case "goto-cats":
      location.hash = "#/categorias";
      return;
    case "list-menu":
      return listMenu();
    case "budget":
      return setBudget();
    case "finish":
      if (!state.items.some((i) => i.checked)) {
        const ok = await confirmSheet("Nenhum item marcado", "Você ainda não marcou nada como pego. Finalizar mesmo assim?", "Finalizar", false);
        if (!ok) return;
      }
      state.finish = null;
      location.hash = `#/finalizar/${state.list.id}`;
      return;
    case "repeat":
      return repeatTrip(t.dataset.id);
    case "custom-new":
      return openCustomSheet(CATEGORIES[state.catIdx] || CATEGORIES[0]);
    case "custom-rm": {
      const c = state.customs.find((x) => x.id === t.dataset.id);
      if (!c || !(await confirmSheet("Remover dos seus itens?", `“${c.name}” sai de ${c.cat}. Suas listas não mudam.`, "Remover"))) return;
      try {
        await write("custom_products", "delete", c.id);
        state.customs = state.customs.filter((x) => x.id !== c.id);
        saveCustomsCache();
        toast(`${c.name} removido`);
        rerender();
      } catch (e) { fail(e); }
      return;
    }
    case "rx-serv": {
      const n = state.rx.servings + Number(t.dataset.d);
      if (n >= 1 && n <= 100) state.rx.servings = n;
      return rerender();
    }
    case "rx-toggle": {
      const i = Number(t.closest("[data-i]").dataset.i);
      if (state.rx.off.has(i)) state.rx.off.delete(i); else state.rx.off.add(i);
      return rerender();
    }
    case "rx-add": {
      const r = findRecipe(state.rx.id);
      t.disabled = true;
      if (r) await addRecipeToList(r);
      t.disabled = false;
      return;
    }
    case "rx-copy": {
      const r = findRecipe(state.rx.id);
      if (!r) return;
      startDraft(r);
      state.draft.name = r.name;
      location.hash = "#/receitas/nova-copia";
      return;
    }
    case "rx-delete": {
      const r = findRecipe(state.rx.id);
      if (!r || !(await confirmSheet("Excluir receita?", `“${r.name}” será apagada. As listas não mudam.`, "Excluir"))) return;
      await write("recipes", "delete", r.id).catch(fail);
      state.recipes = state.recipes.filter((x) => x.id !== r.id);
      saveRecipesCache();
      toast("Receita excluída");
      location.hash = "#/receitas";
      return;
    }
    case "del-trip": {
      const d = state.done.find((x) => x.id === t.dataset.id);
      if (!d || !(await confirmSheet("Excluir do histórico?", "A compra e os preços anotados nela serão apagados.", "Excluir"))) return;
      await write("lists", "delete", d.id).catch(fail);
      state.done = state.done.filter((x) => x.id !== d.id);
      cacheSet("done", state.done);
      toast("Compra excluída");
      location.hash = "#/historico";
      return;
    }
    case "change-password":
      return openPasswordSheet({ recovery: false });
    case "forgot":
      return openForgotSheet();
    case "logout":
      unsubscribe();
      await sb.auth.signOut();
      return;
  }
}
view.addEventListener("click", onAction);

// ---------- Início da sessão ----------
sb.auth.onAuthStateChange((event, session) => {
  // abriu o link "redefinir senha" do e-mail: pede a nova senha
  if (event === "PASSWORD_RECOVERY") {
    state.recovery = true;
    setTimeout(route, 0);
  }
  const prev = state.user?.id;
  state.user = session?.user ?? null;
  if (state.user && prev !== state.user.id) {
    initStore(sb, state.user.id);
    flush();
  }
  if (!state.ready || prev !== state.user?.id) {
    state.ready = true;
    state.lists = [];
    state.done = [];
    state.list = null;
    if (!state.user) location.hash = "";
    // fora do callback do auth para não travar o cliente
    setTimeout(route, 0);
  }
});
