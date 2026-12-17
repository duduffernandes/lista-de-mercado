import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const CATEGORIES = [
  "Hortifruti", "Açougue e peixaria", "Frios e laticínios", "Padaria",
  "Mercearia", "Bebidas", "Congelados", "Limpeza", "Higiene", "Pet", "Outros",
];

const $ = (sel) => document.querySelector(sel);
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const state = { user: null, lists: [], currentList: null, items: [], signUp: false };

// ---------- Configuração ----------
const configured = !SUPABASE_URL.includes("SEU-PROJETO") && !SUPABASE_ANON_KEY.includes("SUA-CHAVE");
if (!configured) {
  $("#config-warning").hidden = false;
  throw new Error("Supabase não configurado (config.js)");
}
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

// ---------- Utilidades ----------
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 3500);
}

function check({ data, error }) {
  if (error) {
    toast(error.message);
    throw error;
  }
  return data;
}

function fillCategories(select, value = "Outros") {
  select.replaceChildren(...CATEGORIES.map((c) => new Option(c, c, false, c === value)));
}

function numOrNull(v) {
  if (v === "" || v == null) return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// ---------- Navegação ----------
function show(view) {
  for (const id of ["auth-view", "lists-view", "items-view"]) $("#" + id).hidden = id !== view;
  $("#logout-btn").hidden = view === "auth-view";
  $("#back-btn").hidden = view !== "items-view";
  $("#title").textContent = view === "items-view" ? state.currentList.name : "Lista de Mercado";
}

function route() {
  if (!state.user) return show("auth-view");
  const id = location.hash.match(/^#\/lista\/(.+)$/)?.[1];
  if (id) return openList(id);
  state.currentList = null;
  show("lists-view");
  loadLists();
}
window.addEventListener("hashchange", route);
$("#back-btn").onclick = () => (location.hash = "");

// ---------- Autenticação ----------
$("#auth-switch").onclick = () => {
  state.signUp = !state.signUp;
  $("#auth-heading").textContent = state.signUp ? "Criar conta" : "Entrar";
  $("#auth-submit").textContent = state.signUp ? "Criar conta" : "Entrar";
  $("#auth-switch-text").textContent = state.signUp ? "Já tem conta?" : "Não tem conta?";
  $("#auth-switch").textContent = state.signUp ? "Entrar" : "Criar conta";
  $("#auth-msg").textContent = "";
};

$("#auth-form").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const creds = { email: f.get("email"), password: f.get("password") };
  const btn = $("#auth-submit");
  btn.disabled = true;
  $("#auth-msg").textContent = "";
  try {
    if (state.signUp) {
      const { data, error } = await sb.auth.signUp({
        ...creds,
        options: { emailRedirectTo: location.origin + location.pathname },
      });
      if (error) throw error;
      if (!data.session) $("#auth-msg").textContent = "Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.";
    } else {
      const { error } = await sb.auth.signInWithPassword(creds);
      if (error) throw error;
    }
  } catch (err) {
    $("#auth-msg").textContent =
      err.message === "Invalid login credentials" ? "E-mail ou senha incorretos." :
      err.message === "Email not confirmed" ? "Confirme seu e-mail antes de entrar." : err.message;
  } finally {
    btn.disabled = false;
  }
};

$("#logout-btn").onclick = () => sb.auth.signOut();

sb.auth.onAuthStateChange((_event, session) => {
  const prev = state.user?.id;
  state.user = session?.user ?? null;
  if (!state.ready || prev !== state.user?.id) {
    state.ready = true;
    route();
  }
});

// ---------- Listas ----------
async function loadLists() {
  const data = check(
    await sb.from("lists").select("id, name, created_at, items(checked)").order("created_at", { ascending: false })
  );
  state.lists = data;
  renderLists();
}

function renderLists() {
  const ul = $("#lists");
  ul.replaceChildren(
    ...state.lists.map((l) => {
      const total = l.items.length;
      const done = l.items.filter((i) => i.checked).length;
      const del = el("button", { className: "icon-btn danger", title: "Excluir lista", textContent: "🗑" });
      del.onclick = async (e) => {
        e.preventDefault();
        if (!confirm(`Excluir a lista "${l.name}" e todos os itens?`)) return;
        check(await sb.from("lists").delete().eq("id", l.id));
        loadLists();
      };
      const rename = el("button", { className: "icon-btn", title: "Renomear", textContent: "✎" });
      rename.onclick = async (e) => {
        e.preventDefault();
        const name = prompt("Novo nome da lista:", l.name)?.trim();
        if (!name) return;
        check(await sb.from("lists").update({ name }).eq("id", l.id));
        loadLists();
      };
      const link = el(
        "a",
        { href: `#/lista/${l.id}`, className: "list-link" },
        el("strong", { textContent: l.name }),
        el("span", { className: "muted", textContent: total ? `${done}/${total} itens comprados` : "vazia" })
      );
      return el("li", { className: "card list-card" }, link, rename, del);
    })
  );
  $("#lists-empty").hidden = state.lists.length > 0;
}

$("#new-list-form").onsubmit = async (e) => {
  e.preventDefault();
  const name = new FormData(e.target).get("name").trim();
  if (!name) return;
  const data = check(await sb.from("lists").insert({ name }).select().single());
  e.target.reset();
  location.hash = `#/lista/${data.id}`;
};

// ---------- Itens ----------
async function openList(id) {
  let list = state.lists.find((l) => l.id === id);
  if (!list) {
    const { data } = await sb.from("lists").select("id, name").eq("id", id).maybeSingle();
    if (!data) {
      toast("Lista não encontrada.");
      location.hash = "";
      return;
    }
    list = data;
  }
  state.currentList = list;
  show("items-view");
  $("#items").replaceChildren();
  await loadItems();
}

async function loadItems() {
  state.items = check(
    await sb.from("items").select("*").eq("list_id", state.currentList.id).order("created_at")
  );
  renderItems();
}

function lineTotal(i) {
  return i.unit_price == null ? 0 : Number(i.unit_price) * Number(i.quantity);
}

function fmtQty(q) {
  return Number(q).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

function renderItems() {
  const hide = $("#hide-checked").checked;
  const visible = state.items.filter((i) => !(hide && i.checked));
  const groups = new Map();
  for (const c of CATEGORIES) groups.set(c, []);
  for (const i of visible) {
    if (!groups.has(i.category)) groups.set(i.category, []);
    groups.get(i.category).push(i);
  }

  const sections = [];
  for (const [cat, items] of groups) {
    if (!items.length) continue;
    items.sort((a, b) => a.checked - b.checked);
    sections.push(
      el(
        "section",
        { className: "group" },
        el("h3", { textContent: cat }),
        el("ul", { className: "cards" }, ...items.map(renderItem))
      )
    );
  }
  $("#items").replaceChildren(...sections);
  $("#items-empty").hidden = state.items.length > 0;

  const all = state.items.reduce((s, i) => s + lineTotal(i), 0);
  const inCart = state.items.filter((i) => i.checked).reduce((s, i) => s + lineTotal(i), 0);
  $("#total-all").textContent = brl.format(all);
  $("#total-checked").textContent = brl.format(inCart);
}

function renderItem(i) {
  const cb = el("input", { type: "checkbox", checked: i.checked, ariaLabel: `Marcar ${i.name}` });
  cb.onchange = () => updateItem(i, { checked: cb.checked });

  const meta = [`${fmtQty(i.quantity)} ×`];
  if (i.unit_price != null) meta.push(`${brl.format(i.unit_price)} = ${brl.format(lineTotal(i))}`);
  else meta.push("sem preço");

  const body = el(
    "button",
    { className: "item-body", title: "Editar" },
    el("span", { className: "item-name", textContent: i.name }),
    el("span", { className: "muted", textContent: meta.join(" ") })
  );
  body.onclick = () => editItem(i);

  return el("li", { className: "card item" + (i.checked ? " done" : "") }, cb, body);
}

async function updateItem(item, patch) {
  const before = { ...item };
  Object.assign(item, patch);
  renderItems();
  const { error } = await sb.from("items").update(patch).eq("id", item.id);
  if (error) {
    Object.assign(item, before);
    renderItems();
    toast(error.message);
  }
}

$("#new-item-form").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const row = {
    list_id: state.currentList.id,
    name: f.get("name").trim(),
    category: f.get("category"),
    quantity: numOrNull(f.get("quantity")) || 1,
    unit_price: numOrNull(f.get("unit_price")),
  };
  if (!row.name) return;
  const data = check(await sb.from("items").insert(row).select().single());
  state.items.push(data);
  renderItems();
  const cat = row.category;
  e.target.reset();
  e.target.elements.category.value = cat; // mantém a categoria para agilizar
  e.target.elements.name.focus();
};

$("#hide-checked").onchange = renderItems;

$("#clear-checked").onclick = async () => {
  const done = state.items.filter((i) => i.checked);
  if (!done.length) return toast("Nenhum item comprado para remover.");
  if (!confirm(`Remover ${done.length} item(ns) comprado(s)?`)) return;
  check(await sb.from("items").delete().in("id", done.map((i) => i.id)));
  state.items = state.items.filter((i) => !i.checked);
  renderItems();
};

function editItem(item) {
  const dlg = $("#edit-dialog");
  const f = $("#edit-form");
  f.elements.name.value = item.name;
  f.elements.category.value = item.category;
  f.elements.quantity.value = item.quantity;
  f.elements.unit_price.value = item.unit_price ?? "";
  dlg.onclose = async () => {
    if (dlg.returnValue === "save") {
      const name = f.elements.name.value.trim();
      if (!name) return;
      await updateItem(item, {
        name,
        category: f.elements.category.value,
        quantity: numOrNull(f.elements.quantity.value) || 1,
        unit_price: numOrNull(f.elements.unit_price.value),
      });
    } else if (dlg.returnValue === "delete") {
      if (!confirm(`Excluir "${item.name}"?`)) return;
      check(await sb.from("items").delete().eq("id", item.id));
      state.items = state.items.filter((i) => i.id !== item.id);
      renderItems();
    }
  };
  dlg.returnValue = "";
  dlg.showModal();
}

fillCategories($("#new-item-form").elements.category);
fillCategories($("#edit-form").elements.category);
