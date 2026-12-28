-- Schema próprio do app Feira (o projeto Supabase é compartilhado).
create schema if not exists feira;
grant usage on schema feira to authenticated, service_role;
alter default privileges in schema feira grant all on tables to authenticated, service_role;
alter default privileges in schema feira grant all on sequences to authenticated, service_role;

-- Já aplicado no projeto Supabase "Pessoal" (migrações lista_de_mercado_schema e reforco_seguranca).
-- Para recriar em outro projeto: painel > SQL Editor > New query > Run

create table if not exists feira.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);

create table if not exists feira.items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references feira.lists (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'Outros',
  quantity numeric(10,3) not null default 1 check (quantity > 0),
  unit_price numeric(10,2) check (unit_price is null or unit_price >= 0),
  checked boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists items_list_id_idx on feira.items (list_id);
create index if not exists items_user_id_idx on feira.items (user_id);
create index if not exists lists_user_id_idx on feira.lists (user_id);

-- Segurança: cada usuário só enxerga e altera os próprios dados
alter table feira.lists enable row level security;
alter table feira.items enable row level security;

drop policy if exists "lists_owner" on feira.lists;
create policy "lists_owner" on feira.lists
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "items_owner" on feira.items;
create policy "items_owner" on feira.items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from feira.lists l where l.id = list_id and l.user_id = (select auth.uid()))
  );

-- Reforço de segurança (migração reforco_seguranca) -----------------------

-- Permissões mínimas: anônimo não acessa nada; logado só o que o app usa
revoke all on feira.lists, feira.items from anon;
revoke truncate, trigger, references on feira.lists, feira.items from authenticated;
alter default privileges in schema feira revoke all on tables from anon;

-- Limites contra abuso (encher o banco)
alter table feira.items drop constraint if exists items_category_len;
alter table feira.items add constraint items_category_len check (char_length(category) between 1 and 40);
alter table feira.items drop constraint if exists items_quantity_max;
alter table feira.items add constraint items_quantity_max check (quantity <= 100000);

create or replace function feira.limitar_listas()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from feira.lists where user_id = new.user_id) >= 100 then
    raise exception 'Limite de 100 listas por usuário atingido';
  end if;
  return new;
end $$;

create or replace function feira.limitar_itens()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from feira.items where list_id = new.list_id) >= 1000 then
    raise exception 'Limite de 1000 itens por lista atingido';
  end if;
  return new;
end $$;

revoke all on function feira.limitar_listas(), feira.limitar_itens() from public, anon, authenticated;

drop trigger if exists limitar_listas on feira.lists;
create trigger limitar_listas before insert on feira.lists for each row execute function feira.limitar_listas();
drop trigger if exists limitar_itens on feira.items;
create trigger limitar_itens before insert on feira.items for each row execute function feira.limitar_itens();

-- =====================================================================
-- v2 "Feira" (migrações feira_v2, feira_v2_items_policies,
-- feira_v2_private_helper, feira_v2_list_people_fix) — estado final
-- =====================================================================

-- Itens: unidade, observação, emoji
alter table feira.items add column if not exists unit text not null default 'un';
alter table feira.items add column if not exists note text;
alter table feira.items add column if not exists emoji text;
alter table feira.items drop constraint if exists items_unit_chk;
alter table feira.items add constraint items_unit_chk check (unit in ('un','kg','g','maco','dz','bandeja','l','pct'));
alter table feira.items drop constraint if exists items_note_len;
alter table feira.items add constraint items_note_len check (note is null or char_length(note) <= 200);
alter table feira.items drop constraint if exists items_emoji_len;
alter table feira.items add constraint items_emoji_len check (emoji is null or char_length(emoji) <= 16);

-- Listas: local, orçamento, status e fechamento (histórico)
alter table feira.lists add column if not exists place_type text;
alter table feira.lists add column if not exists place_name text;
alter table feira.lists add column if not exists budget numeric(10,2);
alter table feira.lists add column if not exists status text not null default 'open';
alter table feira.lists add column if not exists finished_at timestamptz;
alter table feira.lists add column if not exists paid_total numeric(10,2);
alter table feira.lists drop constraint if exists lists_place_type_chk;
alter table feira.lists add constraint lists_place_type_chk check (place_type is null or place_type in ('supermercado','hortifruti','feira','outro'));
alter table feira.lists drop constraint if exists lists_place_name_len;
alter table feira.lists add constraint lists_place_name_len check (place_name is null or char_length(place_name) <= 80);
alter table feira.lists drop constraint if exists lists_status_chk;
alter table feira.lists add constraint lists_status_chk check (status in ('open','done'));
alter table feira.lists drop constraint if exists lists_money_chk;
alter table feira.lists add constraint lists_money_chk check ((budget is null or budget between 0 and 1000000) and (paid_total is null or paid_total between 0 and 1000000));

-- Compartilhamento
create table if not exists feira.list_members (
  list_id uuid not null references feira.lists (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);
create index if not exists list_members_user_idx on feira.list_members (user_id);
alter table feira.list_members enable row level security;
revoke all on feira.list_members from anon;
revoke insert, update, truncate, trigger, references on feira.list_members from authenticated;

create schema if not exists feira_private;
revoke all on schema feira_private from public, anon;
grant usage on schema feira_private to authenticated;

create or replace function feira_private.has_list_access(p_list uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from feira.lists l where l.id = p_list and l.user_id = (select auth.uid()))
      or exists (select 1 from feira.list_members m where m.list_id = p_list and m.user_id = (select auth.uid()));
$$;
revoke all on function feira_private.has_list_access(uuid) from public, anon;
grant execute on function feira_private.has_list_access(uuid) to authenticated;

drop policy if exists "members_select" on feira.list_members;
create policy "members_select" on feira.list_members for select to authenticated
  using (user_id = (select auth.uid()) or feira_private.has_list_access(list_id));
drop policy if exists "members_delete" on feira.list_members;
create policy "members_delete" on feira.list_members for delete to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from feira.lists l where l.id = list_id and l.user_id = (select auth.uid())));

drop policy if exists "lists_owner" on feira.lists;
drop policy if exists "lists_select" on feira.lists;
drop policy if exists "lists_insert" on feira.lists;
drop policy if exists "lists_update" on feira.lists;
drop policy if exists "lists_delete" on feira.lists;
create policy "lists_select" on feira.lists for select to authenticated using (feira_private.has_list_access(id));
create policy "lists_insert" on feira.lists for insert to authenticated with check (user_id = (select auth.uid()));
create policy "lists_update" on feira.lists for update to authenticated using (feira_private.has_list_access(id)) with check (feira_private.has_list_access(id));
create policy "lists_delete" on feira.lists for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "items_owner" on feira.items;
drop policy if exists "items_select" on feira.items;
drop policy if exists "items_insert" on feira.items;
drop policy if exists "items_update" on feira.items;
drop policy if exists "items_delete" on feira.items;
create policy "items_select" on feira.items for select to authenticated using (feira_private.has_list_access(list_id));
create policy "items_insert" on feira.items for insert to authenticated
  with check (user_id = (select auth.uid()) and feira_private.has_list_access(list_id));
create policy "items_update" on feira.items for update to authenticated
  using (feira_private.has_list_access(list_id)) with check (feira_private.has_list_access(list_id));
create policy "items_delete" on feira.items for delete to authenticated using (feira_private.has_list_access(list_id));

-- Dono da lista / autor do item não mudam numa edição
create or replace function feira.lists_keep_owner()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin new.user_id := old.user_id; return new; end $$;
create or replace function feira.items_keep_owner()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin new.user_id := old.user_id; new.list_id := old.list_id; return new; end $$;
revoke all on function feira.lists_keep_owner(), feira.items_keep_owner() from public, anon, authenticated;
drop trigger if exists lists_keep_owner on feira.lists;
create trigger lists_keep_owner before update on feira.lists for each row execute function feira.lists_keep_owner();
drop trigger if exists items_keep_owner on feira.items;
create trigger items_keep_owner before update on feira.items for each row execute function feira.items_keep_owner();

-- Convidar por e-mail (só o dono) -> 'ok' | 'not_found' | 'self'
create or replace function feira.share_list(p_list uuid, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not exists (select 1 from feira.lists where id = p_list and user_id = auth.uid()) then
    raise exception 'Só o dono pode compartilhar esta lista';
  end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if v_user is null then return 'not_found'; end if;
  if v_user = auth.uid() then return 'self'; end if;
  if (select count(*) from feira.list_members where list_id = p_list) >= 20 then
    raise exception 'Limite de 20 pessoas por lista';
  end if;
  insert into feira.list_members (list_id, user_id) values (p_list, v_user) on conflict do nothing;
  return 'ok';
end $$;

create or replace function feira.list_people(p_list uuid)
returns table (user_id uuid, email text, is_owner boolean) language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, true from feira.lists l join auth.users u on u.id = l.user_id
   where l.id = p_list and feira_private.has_list_access(p_list)
  union all
  select u.id, u.email::text, false from feira.list_members m join auth.users u on u.id = m.user_id
   where m.list_id = p_list and feira_private.has_list_access(p_list);
$$;

create or replace function feira.leave_list(p_list uuid)
returns void language sql security invoker set search_path = '' as $$
  delete from feira.list_members where list_id = p_list and user_id = (select auth.uid());
$$;

revoke all on function feira.share_list(uuid, text), feira.list_people(uuid), feira.leave_list(uuid) from public, anon;
grant execute on function feira.share_list(uuid, text), feira.list_people(uuid), feira.leave_list(uuid) to authenticated;

-- Tempo real (listas compartilhadas)
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='items') then
    alter publication supabase_realtime add table feira.items;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='lists') then
    alter publication supabase_realtime add table feira.lists;
  end if;
end $$;

-- =====================================================================
-- Receitas (migração receitas)
-- =====================================================================
create table if not exists feira.recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  emoji text check (emoji is null or char_length(emoji) <= 16),
  servings integer not null default 4 check (servings between 1 and 100),
  created_at timestamptz not null default now()
);
create table if not exists feira.recipe_items (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references feira.recipes (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'Outros' check (char_length(category) between 1 and 40),
  quantity numeric(10,3) not null default 1 check (quantity > 0 and quantity <= 100000),
  unit text not null default 'un' check (unit in ('un','kg','g','maco','dz','bandeja','l','pct')),
  emoji text check (emoji is null or char_length(emoji) <= 16),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists recipes_user_idx on feira.recipes (user_id);
create index if not exists recipe_items_recipe_idx on feira.recipe_items (recipe_id);
create index if not exists recipe_items_user_idx on feira.recipe_items (user_id);

alter table feira.recipes enable row level security;
alter table feira.recipe_items enable row level security;
revoke all on feira.recipes, feira.recipe_items from anon;
revoke truncate, trigger, references on feira.recipes, feira.recipe_items from authenticated;

drop policy if exists "recipes_owner" on feira.recipes;
create policy "recipes_owner" on feira.recipes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "recipe_items_owner" on feira.recipe_items;
create policy "recipe_items_owner" on feira.recipe_items for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from feira.recipes r where r.id = recipe_id and r.user_id = (select auth.uid())));

create or replace function feira.limitar_receitas()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from feira.recipes where user_id = new.user_id) >= 300 then
    raise exception 'Limite de 300 receitas por usuário atingido';
  end if;
  return new;
end $$;
create or replace function feira.limitar_ingredientes()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from feira.recipe_items where recipe_id = new.recipe_id) >= 100 then
    raise exception 'Limite de 100 ingredientes por receita atingido';
  end if;
  return new;
end $$;
revoke all on function feira.limitar_receitas(), feira.limitar_ingredientes() from public, anon, authenticated;
drop trigger if exists limitar_receitas on feira.recipes;
create trigger limitar_receitas before insert on feira.recipes for each row execute function feira.limitar_receitas();
drop trigger if exists limitar_ingredientes on feira.recipe_items;
create trigger limitar_ingredientes before insert on feira.recipe_items for each row execute function feira.limitar_ingredientes();

alter table feira.items add column if not exists recipe text;
alter table feira.items drop constraint if exists items_recipe_len;
alter table feira.items add constraint items_recipe_len check (recipe is null or char_length(recipe) <= 80);

-- =====================================================================
-- Itens próprios por categoria (migração itens_proprios) — até 10 por categoria
-- =====================================================================
create table if not exists feira.custom_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  category text not null check (char_length(category) between 1 and 40),
  unit text not null default 'un' check (unit in ('un','kg','g','maco','dz','bandeja','l','pct')),
  emoji text check (emoji is null or char_length(emoji) <= 16),
  created_at timestamptz not null default now()
);
create unique index if not exists custom_products_user_name_uq on feira.custom_products (user_id, lower(trim(name)));
create index if not exists custom_products_user_cat_idx on feira.custom_products (user_id, category);
alter table feira.custom_products enable row level security;
revoke all on feira.custom_products from anon;
revoke truncate, trigger, references on feira.custom_products from authenticated;
drop policy if exists "custom_products_owner" on feira.custom_products;
create policy "custom_products_owner" on feira.custom_products for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create or replace function feira.limitar_itens_proprios()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from feira.custom_products
       where user_id = new.user_id and category = new.category and id <> new.id) >= 10 then
    raise exception 'Limite de 10 itens próprios por categoria atingido';
  end if;
  return new;
end $$;
revoke all on function feira.limitar_itens_proprios() from public, anon, authenticated;
drop trigger if exists limitar_itens_proprios on feira.custom_products;
create trigger limitar_itens_proprios before insert or update of category on feira.custom_products
  for each row execute function feira.limitar_itens_proprios();

-- Migração dividir_hortifruti: categoria "Hortifruti" virou "Frutas" e "Verduras e legumes" (ovos -> "Frios e laticínios").
-- Dados antigos foram convertidos no banco; o app também converte o que estiver salvo no aparelho (normCategory).

-- Ícones não podem conter marcação HTML.
alter table feira.items add constraint items_emoji_seguro check (emoji !~ '[<>"''&]');
alter table feira.custom_products add constraint custom_products_emoji_seguro check (emoji !~ '[<>"''&]');
alter table feira.recipes add constraint recipes_emoji_seguro check (emoji !~ '[<>"''&]');
alter table feira.recipe_items add constraint recipe_items_emoji_seguro check (emoji !~ '[<>"''&]');
