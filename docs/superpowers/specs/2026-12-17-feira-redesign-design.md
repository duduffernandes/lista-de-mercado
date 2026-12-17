# Redesign "Feira" — lista para compras presenciais

## Intenção
Ajudar a pessoa a fazer a feira **pessoalmente** (supermercado, hortifruti, feira livre): escolher itens com
quantidade/peso, marcar o que já pegou, acompanhar o gasto e guardar o histórico. **Sem entrega, sem pagamento
online.** As telas do zip servem como referência visual (verde, cartões arredondados, ícones, categorias).

## Metas
- Catálogo pronto (~300 itens comuns, com emoji e unidade padrão) + itens livres.
- Quantidade por unidade ou peso (un, kg, g, maço, dz, bandeja, L, pct), preço opcional por unidade/kg, observação.
- Lista por setor, marcar como pego, progresso, total estimado, orçamento com alerta.
- "Finalizar feira": tipo de local + nome, valor pago, data → vai para o histórico.
- Histórico: compras passadas, gasto por mês, último preço pago por item, "repetir lista".
- Compartilhar lista com outra conta (família) e sincronizar em tempo real.
- Funcionar com internet ruim no mercado: dados em cache e marcações enfileiradas até reconectar.

## Não-metas / anti-metas
- Nada de carrinho de loja, frete, endereço, Pix/cartão, cupom.
- Não perder os dados existentes (1 usuário, 1 lista).

## Abordagens consideradas
1. **Evoluir o app atual (HTML/CSS/JS sem build)** — escolhida: já está no GitHub Pages e ligada ao Supabase;
   zero ferramenta extra para manter.
2. Reescrever em React/Vite + GitHub Actions — mais estrutura, mas adiciona build e deploy sem ganho real aqui.
3. App nativo (Flutter/React Native) — exige lojas de apps; PWA já instala no celular.

## Decisões técnicas (minhas)
- Migração **aditiva** no Supabase: colunas novas em `lists`/`items`, tabela `list_members`, RPC `share_list`
  (security definer) para convidar por e-mail; RLS por "dono ou membro".
- Realtime do Supabase em `items` para listas compartilhadas.
- Navegação inferior: Início · Categorias · Lista · Histórico · Perfil.
- Tipografia e paleta próprias seguindo as telas; modo escuro automático.
