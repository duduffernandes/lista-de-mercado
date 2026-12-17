-- Já aplicado no projeto Supabase "Pessoal" (migração lista_de_mercado_schema).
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
