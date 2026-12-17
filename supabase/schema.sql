-- Já aplicado no projeto Supabase "Pessoal" (migrações lista_de_mercado_schema e reforco_seguranca).
-- Para recriar em outro projeto: painel > SQL Editor > New query > Run

create table if not exists public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'Outros',
  quantity numeric(10,3) not null default 1 check (quantity > 0),
  unit_price numeric(10,2) check (unit_price is null or unit_price >= 0),
  checked boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists items_list_id_idx on public.items (list_id);
create index if not exists items_user_id_idx on public.items (user_id);
create index if not exists lists_user_id_idx on public.lists (user_id);

-- Segurança: cada usuário só enxerga e altera os próprios dados
alter table public.lists enable row level security;
alter table public.items enable row level security;

drop policy if exists "lists_owner" on public.lists;
create policy "lists_owner" on public.lists
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "items_owner" on public.items;
create policy "items_owner" on public.items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.lists l where l.id = list_id and l.user_id = (select auth.uid()))
  );

-- Reforço de segurança (migração reforco_seguranca) -----------------------

-- Permissões mínimas: anônimo não acessa nada; logado só o que o app usa
revoke all on public.lists, public.items from anon;
revoke truncate, trigger, references on public.lists, public.items from authenticated;
alter default privileges in schema public revoke all on tables from anon;

-- Limites contra abuso (encher o banco)
alter table public.items drop constraint if exists items_category_len;
alter table public.items add constraint items_category_len check (char_length(category) between 1 and 40);
alter table public.items drop constraint if exists items_quantity_max;
alter table public.items add constraint items_quantity_max check (quantity <= 100000);

create or replace function public.limitar_listas()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.lists where user_id = new.user_id) >= 100 then
    raise exception 'Limite de 100 listas por usuário atingido';
  end if;
  return new;
end $$;

create or replace function public.limitar_itens()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.items where list_id = new.list_id) >= 1000 then
    raise exception 'Limite de 1000 itens por lista atingido';
  end if;
  return new;
end $$;

revoke all on function public.limitar_listas(), public.limitar_itens() from public, anon, authenticated;

drop trigger if exists limitar_listas on public.lists;
create trigger limitar_listas before insert on public.lists for each row execute function public.limitar_listas();
drop trigger if exists limitar_itens on public.items;
create trigger limitar_itens before insert on public.items for each row execute function public.limitar_itens();

-- =====================================================================
-- v2 "Feira" (migrações feira_v2, feira_v2_items_policies,
-- feira_v2_private_helper, feira_v2_list_people_fix) — estado final
-- =====================================================================

-- Itens: unidade, observação, emoji
alter table public.items add column if not exists unit text not null default 'un';
alter table public.items add column if not exists note text;
alter table public.items add column if not exists emoji text;
alter table public.items drop constraint if exists items_unit_chk;
alter table public.items add constraint items_unit_chk check (unit in ('un','kg','g','maco','dz','bandeja','l','pct'));
alter table public.items drop constraint if exists items_note_len;
alter table public.items add constraint items_note_len check (note is null or char_length(note) <= 200);
alter table public.items drop constraint if exists items_emoji_len;
alter table public.items add constraint items_emoji_len check (emoji is null or char_length(emoji) <= 16);

-- Listas: local, orçamento, status e fechamento (histórico)
alter table public.lists add column if not exists place_type text;
alter table public.lists add column if not exists place_name text;
alter table public.lists add column if not exists budget numeric(10,2);
alter table public.lists add column if not exists status text not null default 'open';
alter table public.lists add column if not exists finished_at timestamptz;
alter table public.lists add column if not exists paid_total numeric(10,2);
alter table public.lists drop constraint if exists lists_place_type_chk;
alter table public.lists add constraint lists_place_type_chk check (place_type is null or place_type in ('supermercado','hortifruti','feira','outro'));
alter table public.lists drop constraint if exists lists_place_name_len;
alter table public.lists add constraint lists_place_name_len check (place_name is null or char_length(place_name) <= 80);
alter table public.lists drop constraint if exists lists_status_chk;
alter table public.lists add constraint lists_status_chk check (status in ('open','done'));
alter table public.lists drop constraint if exists lists_money_chk;
alter table public.lists add constraint lists_money_chk check ((budget is null or budget between 0 and 1000000) and (paid_total is null or paid_total between 0 and 1000000));

-- Compartilhamento
create table if not exists public.list_members (
  list_id uuid not null references public.lists (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);
create index if not exists list_members_user_idx on public.list_members (user_id);
alter table public.list_members enable row level security;
revoke all on public.list_members from anon;
revoke insert, update, truncate, trigger, references on public.list_members from authenticated;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.has_list_access(p_list uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lists l where l.id = p_list and l.user_id = (select auth.uid()))
      or exists (select 1 from public.list_members m where m.list_id = p_list and m.user_id = (select auth.uid()));
$$;
revoke all on function private.has_list_access(uuid) from public, anon;
grant execute on function private.has_list_access(uuid) to authenticated;

drop policy if exists "members_select" on public.list_members;
create policy "members_select" on public.list_members for select to authenticated
  using (user_id = (select auth.uid()) or private.has_list_access(list_id));
drop policy if exists "members_delete" on public.list_members;
create policy "members_delete" on public.list_members for delete to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.lists l where l.id = list_id and l.user_id = (select auth.uid())));

drop policy if exists "lists_owner" on public.lists;
drop policy if exists "lists_select" on public.lists;
drop policy if exists "lists_insert" on public.lists;
drop policy if exists "lists_update" on public.lists;
drop policy if exists "lists_delete" on public.lists;
create policy "lists_select" on public.lists for select to authenticated using (private.has_list_access(id));
create policy "lists_insert" on public.lists for insert to authenticated with check (user_id = (select auth.uid()));
create policy "lists_update" on public.lists for update to authenticated using (private.has_list_access(id)) with check (private.has_list_access(id));
create policy "lists_delete" on public.lists for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "items_owner" on public.items;
drop policy if exists "items_select" on public.items;
drop policy if exists "items_insert" on public.items;
drop policy if exists "items_update" on public.items;
drop policy if exists "items_delete" on public.items;
create policy "items_select" on public.items for select to authenticated using (private.has_list_access(list_id));
create policy "items_insert" on public.items for insert to authenticated
  with check (user_id = (select auth.uid()) and private.has_list_access(list_id));
create policy "items_update" on public.items for update to authenticated
  using (private.has_list_access(list_id)) with check (private.has_list_access(list_id));
create policy "items_delete" on public.items for delete to authenticated using (private.has_list_access(list_id));

-- Dono da lista / autor do item não mudam numa edição
create or replace function public.lists_keep_owner()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin new.user_id := old.user_id; return new; end $$;
create or replace function public.items_keep_owner()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin new.user_id := old.user_id; new.list_id := old.list_id; return new; end $$;
revoke all on function public.lists_keep_owner(), public.items_keep_owner() from public, anon, authenticated;
drop trigger if exists lists_keep_owner on public.lists;
create trigger lists_keep_owner before update on public.lists for each row execute function public.lists_keep_owner();
drop trigger if exists items_keep_owner on public.items;
create trigger items_keep_owner before update on public.items for each row execute function public.items_keep_owner();

-- Convidar por e-mail (só o dono) -> 'ok' | 'not_found' | 'self'
create or replace function public.share_list(p_list uuid, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not exists (select 1 from public.lists where id = p_list and user_id = auth.uid()) then
    raise exception 'Só o dono pode compartilhar esta lista';
  end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if v_user is null then return 'not_found'; end if;
  if v_user = auth.uid() then return 'self'; end if;
  if (select count(*) from public.list_members where list_id = p_list) >= 20 then
    raise exception 'Limite de 20 pessoas por lista';
  end if;
  insert into public.list_members (list_id, user_id) values (p_list, v_user) on conflict do nothing;
  return 'ok';
end $$;

create or replace function public.list_people(p_list uuid)
returns table (user_id uuid, email text, is_owner boolean) language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, true from public.lists l join auth.users u on u.id = l.user_id
   where l.id = p_list and private.has_list_access(p_list)
  union all
  select u.id, u.email::text, false from public.list_members m join auth.users u on u.id = m.user_id
   where m.list_id = p_list and private.has_list_access(p_list);
$$;

create or replace function public.leave_list(p_list uuid)
returns void language sql security invoker set search_path = '' as $$
  delete from public.list_members where list_id = p_list and user_id = (select auth.uid());
$$;

revoke all on function public.share_list(uuid, text), public.list_people(uuid), public.leave_list(uuid) from public, anon;
grant execute on function public.share_list(uuid, text), public.list_people(uuid), public.leave_list(uuid) to authenticated;

-- Tempo real (listas compartilhadas)
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='items') then
    alter publication supabase_realtime add table public.items;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='lists') then
    alter publication supabase_realtime add table public.lists;
  end if;
end $$;

-- =====================================================================
-- Receitas (migração receitas)
-- =====================================================================
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  emoji text check (emoji is null or char_length(emoji) <= 16),
  servings integer not null default 4 check (servings between 1 and 100),
  created_at timestamptz not null default now()
);
create table if not exists public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'Outros' check (char_length(category) between 1 and 40),
  quantity numeric(10,3) not null default 1 check (quantity > 0 and quantity <= 100000),
  unit text not null default 'un' check (unit in ('un','kg','g','maco','dz','bandeja','l','pct')),
  emoji text check (emoji is null or char_length(emoji) <= 16),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists recipes_user_idx on public.recipes (user_id);
create index if not exists recipe_items_recipe_idx on public.recipe_items (recipe_id);
create index if not exists recipe_items_user_idx on public.recipe_items (user_id);

alter table public.recipes enable row level security;
alter table public.recipe_items enable row level security;
revoke all on public.recipes, public.recipe_items from anon;
revoke truncate, trigger, references on public.recipes, public.recipe_items from authenticated;

drop policy if exists "recipes_owner" on public.recipes;
create policy "recipes_owner" on public.recipes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "recipe_items_owner" on public.recipe_items;
create policy "recipe_items_owner" on public.recipe_items for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = (select auth.uid())));

create or replace function public.limitar_receitas()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.recipes where user_id = new.user_id) >= 300 then
    raise exception 'Limite de 300 receitas por usuário atingido';
  end if;
  return new;
end $$;
create or replace function public.limitar_ingredientes()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.recipe_items where recipe_id = new.recipe_id) >= 100 then
    raise exception 'Limite de 100 ingredientes por receita atingido';
  end if;
  return new;
end $$;
revoke all on function public.limitar_receitas(), public.limitar_ingredientes() from public, anon, authenticated;
drop trigger if exists limitar_receitas on public.recipes;
create trigger limitar_receitas before insert on public.recipes for each row execute function public.limitar_receitas();
drop trigger if exists limitar_ingredientes on public.recipe_items;
create trigger limitar_ingredientes before insert on public.recipe_items for each row execute function public.limitar_ingredientes();

alter table public.items add column if not exists recipe text;
alter table public.items drop constraint if exists items_recipe_len;
alter table public.items add constraint items_recipe_len check (recipe is null or char_length(recipe) <= 80);

-- =====================================================================
-- Itens próprios por categoria (migração itens_proprios) — até 10 por categoria
-- =====================================================================
create table if not exists public.custom_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  category text not null check (char_length(category) between 1 and 40),
  unit text not null default 'un' check (unit in ('un','kg','g','maco','dz','bandeja','l','pct')),
  emoji text check (emoji is null or char_length(emoji) <= 16),
  created_at timestamptz not null default now()
);
create unique index if not exists custom_products_user_name_uq on public.custom_products (user_id, lower(trim(name)));
create index if not exists custom_products_user_cat_idx on public.custom_products (user_id, category);
alter table public.custom_products enable row level security;
revoke all on public.custom_products from anon;
revoke truncate, trigger, references on public.custom_products from authenticated;
drop policy if exists "custom_products_owner" on public.custom_products;
create policy "custom_products_owner" on public.custom_products for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create or replace function public.limitar_itens_proprios()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.custom_products
       where user_id = new.user_id and category = new.category and id <> new.id) >= 10 then
    raise exception 'Limite de 10 itens próprios por categoria atingido';
  end if;
  return new;
end $$;
revoke all on function public.limitar_itens_proprios() from public, anon, authenticated;
drop trigger if exists limitar_itens_proprios on public.custom_products;
create trigger limitar_itens_proprios before insert or update of category on public.custom_products
  for each row execute function public.limitar_itens_proprios();

-- Migração dividir_hortifruti: categoria "Hortifruti" virou "Frutas" e "Verduras e legumes" (ovos -> "Frios e laticínios").
-- Dados antigos foram convertidos no banco; o app também converte o que estiver salvo no aparelho (normCategory).
