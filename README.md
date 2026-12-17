# 🛒 Lista de Mercado

App de lista de compras com login individual, várias listas, categorias por setor e total estimado em R$.
Usa **Supabase** (login + banco de dados) e é hospedado de graça no **GitHub Pages**. Instalável no celular (PWA).

Sem etapa de build: é HTML, CSS e JavaScript puros.

## Configuração (uma vez)

### 1. Supabase
1. Crie uma conta e um projeto em <https://supabase.com> (plano gratuito serve).
2. No painel, abra **SQL Editor → New query**, cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Em **Project Settings → API** (ou botão **Connect**), copie a **Project URL** e a chave **anon / publishable**.
4. Cole os dois valores em [`config.js`](config.js).
   - A chave anon é pública; quem protege os dados são as regras RLS do `schema.sql` (cada usuário só vê o que é seu).
   - **Nunca** use a chave `service_role` / `secret` no app.

### 2. GitHub Pages
1. No repositório: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`, pasta `/ (root)`, **Save**.
2. Em ~1 minuto o app fica em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.

### 3. Ligar o login ao endereço do app
No Supabase: **Authentication → URL Configuration**
- **Site URL**: `https://SEU-USUARIO.github.io/NOME-DO-REPO/`
- **Redirect URLs**: adicione o mesmo endereço.

Assim o link de confirmação enviado por e-mail volta para o app.
(Se preferir não exigir confirmação de e-mail: **Authentication → Sign In / Providers → Email → desative "Confirm email"**.)

## Instalar no celular
Abra o endereço do app no celular:
- **Android (Chrome):** menu ⋮ → *Instalar app* / *Adicionar à tela inicial*.
- **iPhone (Safari):** botão Compartilhar → *Adicionar à Tela de Início*.

## Rodar no computador
```bash
python3 -m http.server 8000
```
Depois abra <http://localhost:8000> (adicione `http://localhost:8000` às Redirect URLs do Supabase se for criar conta localmente).

## Estrutura
| Arquivo | O que é |
|---|---|
| `index.html` | Telas: login, listas, itens |
| `app.js` | Lógica e acesso ao Supabase |
| `style.css` | Visual (claro/escuro automático) |
| `config.js` | URL e chave anon do Supabase |
| `supabase/schema.sql` | Tabelas e regras de segurança |
| `manifest.webmanifest`, `sw.js`, `icon*` | PWA |
