-- Move o app Feira de public/private para feira/feira_private, sem copiar nem apagar dados.
create schema if not exists feira;
create schema if not exists feira_private;
grant usage on schema feira to anon, authenticated, service_role;
revoke all on schema feira_private from public, anon;
grant usage on schema feira_private to authenticated;
alter default privileges in schema feira grant all on tables to authenticated, service_role;
alter default privileges in schema feira grant all on sequences to authenticated, service_role;

do $mover$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public'
           and tablename in ('lists','items','list_members','recipes','recipe_items','custom_products') loop
    execute format('alter table public.%I set schema feira', r.tablename);
  end loop;
  alter function private.has_list_access(uuid) set schema feira_private;
  for r in select p.oid::regprocedure as f from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('items_keep_owner','leave_list','limitar_ingredientes','limitar_itens',
             'limitar_itens_proprios','limitar_listas','limitar_receitas','list_people','lists_keep_owner','share_list') loop
    execute format('alter function %s set schema feira', r.f);
  end loop;
  -- O corpo das funções é texto: precisa apontar para os nomes novos.
  for r in select p.oid from pg_proc p
           where p.pronamespace in ('feira'::regnamespace, 'feira_private'::regnamespace) loop
    execute regexp_replace(regexp_replace(pg_get_functiondef(r.oid),
      '\mpublic\.(lists|items|list_members|recipes|recipe_items|custom_products)\M', 'feira.\1', 'g'),
      '\mprivate\.has_list_access\M', 'feira_private.has_list_access', 'g');
  end loop;
end $mover$;
