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
