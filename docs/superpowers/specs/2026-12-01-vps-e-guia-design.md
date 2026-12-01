# VPS própria, domínio e guia público — Desenho

Data: 2026-12-01 · Status: aguardando aprovação do usuário · Branch: `vps`

## Intenção

O usuário quer **autonomia**: tirar o Elenco da Galera da Vercel, rodar num servidor
próprio (VPS) com **domínio próprio** e transformar o endereço num **site**:

- quem chega **sem login** encontra um **guia**: qual é a ideia do Elenco da Galera e
  como ele funciona, passo a passo, com o botão de entrar;
- **ao fazer login, o mesmo site vira o web app**, com todas as funcionalidades de hoje
  (Início com a carta, jogos, elenco, pagamentos, seção);
- tudo pensado para celular.

A produção atual (Vercel, branch `main`) **não pode ser afetada** enquanto isso é
construído.

## Objetivos

1. **Guia público** no lugar da tela de login atual (`LoginScreen` em
   `src/routes/index.tsx`), mobile-first, no visual preto/amarelo do app:
   - topo: nome, frase da ideia e botão **Entrar com Google** (mesmo fluxo de hoje,
     incluindo `?invite=`);
   - "Como funciona" em passos curtos, na ordem real de uso:
     1. Entre com sua conta Google.
     2. Crie a sua seção ou entre na da galera pelo código/link de convite.
     3. Configure sua carta (posição, atributos, foto) — ou diga "essa carta sou eu"
        se o admin já tiver criado.
     4. No Início, confirme presença nos jogos marcados.
     5. Jogo cobrado? Pague pelo Pix no próprio cartão e toque em "Já paguei"; o admin
        confirma.
     6. O admin sorteia times equilibrados entre quem confirmou (e pagou).
   - "Para o admin": Pix da seção, aluguel da quadra, mensalidade/avulso, mensalistas,
     validação de pagamentos, estilos de jogo;
   - perguntas frequentes curtas (precisa instalar? como entro numa seção? o que o
     admin faz?) — sem prometer preço ou limites que o app não define;
   - rodapé com segundo botão **Entrar**.
   - Com `?invite=CODIGO` na URL, o topo destaca "Você foi convidado para uma seção"
     antes do botão de entrar.
2. **Instalável no celular** (já existe `manifest.webmanifest` e ícones): o guia
   explica "Adicionar à tela inicial" em uma linha.
3. **Infraestrutura da VPS (abordagem A)**:
   - VPS Ubuntu 24.04 no Brasil, domínio `.com.br` no Registro.br (comprados pelo
     usuário);
   - **Caddy** servindo `dist/client` com HTTPS automático (Let's Encrypt), fallback
     de rotas para `/_shell.html` (equivalente ao `vercel.json`), cache longo em
     `/assets/*` (arquivos com hash) e sem cache no `_shell.html`; cabeçalhos de
     segurança básicos;
   - `www.` redireciona para o domínio raiz;
   - **publicação automática**: GitHub Actions na branch `vps` roda lint/testes/build
     (com `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` e
     `VITE_GOOGLE_MAPS_EMBED_KEY` dos _secrets_ do repositório) e envia `dist/client`
     por SSH/rsync para uma pasta nova por versão, trocando um link simbólico
     `current` (troca atômica, permite voltar uma versão);
   - **script de preparo da VPS** (idempotente) que instala o Caddy, cria um usuário
     `deploy` só com acesso à pasta do site, ativa firewall (22, 80, 443) e
     atualizações automáticas de segurança;
   - **guia de passo a passo** em português para o usuário: comprar domínio e VPS,
     apontar o DNS (registros A de `@` e `www` para o IP da VPS), rodar o script,
     cadastrar os _secrets_ no GitHub, e atualizar Supabase/Google para o novo domínio.
4. **Login no novo domínio**: documentar a troca no Supabase (Site URL e Redirect
   URLs) e no Google Cloud (origens autorizadas). O código já usa
   `window.location.origin` como retorno.

## Não-objetivos

- Tirar banco/login do Supabase (continua como está).
- App nativo de loja (iOS/Android).
- Painel de administração do servidor (Coolify etc. — abordagem B descartada).
- Mudar funcionalidades do web app além de trocar a tela de login pelo guia.

## Anti-objetivos

- Afetar a produção na Vercel antes da virada (a `main` não recebe nada da `vps` até
  o usuário decidir).
- Guardar chaves/senhas no repositório (tudo em _secrets_ do GitHub ou no servidor).
- Login quebrado após a mudança de domínio.

## Restrições

- Branch `vps` criada da `main`; publicações da VPS saem só dela.
- O app é estático (`tanstackStart({ spa: { enabled: true } })` → `dist/client`).
- Regras do `AGENTS.md` continuam valendo; UI em pt-BR, mobile-first, sem rolagem
  horizontal de 320 a 1280px; botões via componentes de `src/components/ui`.
- O usuário ainda não tem VPS nem domínio: a infraestrutura é entregue como arquivos
  - guia, e a primeira publicação real acontece quando ele contratar e configurar.

## Abordagens

- **A) Caddy + GitHub Actions (escolhida pelo usuário).** Leve, HTTPS automático,
  funciona na menor VPS; configuração por arquivo.
- **B) Painel tipo Coolify.** Tela parecida com a Vercel, mas exige VPS maior e mais
  manutenção.
- **C) Nginx + publicação manual.** Descartada: trabalho manual a cada mudança.

Onde fica o guia: dentro do web app (substitui a tela de login), porque o usuário quer
um único endereço que muda de guia para web app ao logar. Trabalho na branch `vps`
(escolha do usuário) em vez de um repositório separado, para não manter dois códigos.

## Virada (quando o usuário decidir)

1. VPS publicada e testada no novo domínio com o login funcionando.
2. Merge de `vps` em `main` (a Vercel também passa a mostrar o guia, sem prejuízo).
3. Workflow de publicação passa a rodar também na `main`; Vercel pode ser desligada.

## Decisões tomadas por mim (Claude) após a revisão — o usuário pode corrigir

1. **Mesmo projeto Supabase da produção.** A VPS usa o mesmo banco e login de hoje
   (são os mesmos jogadores e seções). Testar na VPS mexe em dados reais, como usar o
   app na Vercel. Antes da virada, o novo domínio entra só como **Redirect URL
   adicional**; o **Site URL** só muda no passo 1 da virada, para não afetar o login na
   Vercel.
2. **Domínio raiz** (`seudominio.com.br`) para o site/web app, com `www` redirecionando.
   Registros DNS: A de `@` e `www` para o IP da VPS.
3. **Antes de existir a VPS**, o workflow da branch `vps` roda lint/testes/build e
   **pula a publicação** quando os *secrets* de SSH não estão cadastrados (sem falhar).
   Também pode ser disparado à mão.
4. **Depois da virada**, só a `main` publica na VPS (um único `current`); o workflow
   troca o gatilho de `vps` para `main` e a branch `vps` deixa de publicar.
5. **Google:** o login com Google passa pelo Supabase, então o Google Cloud não precisa
   mudar para o login; só a chave do Google Maps precisa do novo domínio na restrição
   por referrer.

## Deixado para quem constrói

- Texto final do guia (seguindo os passos acima), ilustrações simples em CSS/SVG ou
  capturas do próprio app.
- Nomes de arquivos de infraestrutura (sugestão: `deploy/Caddyfile`,
  `deploy/setup-vps.sh`, `.github/workflows/deploy-vps.yml`, `docs/vps.md`).
