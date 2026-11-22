# Quizly — frontend

Aplicação web responsiva do Quizly, uma plataforma para criar e praticar quizzes. O frontend usa React, TypeScript e Vite e consome a API REST Spring Boot do diretório [`../backend`](../backend/README.md).

## Requisitos

- Node.js 18 ou superior e npm.
- A API local em `http://localhost:8080` para login, quizzes, favoritos, progresso e demais recursos ligados a dados.
- Git para clonar o repositório (opcional se você recebeu o projeto como arquivo).

## Início rápido

Clone ou extraia o projeto e abra **dois terminais** na pasta raiz `quizz`.

### Terminal 1: iniciar a API

Siga o [início rápido do backend](../backend/README.md#início-rápido). A API deve ficar disponível em `http://localhost:8080`.

### Terminal 2: iniciar o frontend

```powershell
cd front-end
npm ci
npm run dev
```

Abra o endereço exibido pelo Vite, normalmente `http://localhost:5173`. O frontend fica em execução até você interrompê-lo com `Ctrl+C`.

Em macOS/Linux, os mesmos comandos funcionam em um terminal Bash:

```bash
cd front-end
npm ci
npm run dev
```

O Vite encaminha automaticamente as chamadas `/api` para `http://localhost:8080`. Se o backend estiver desligado, a página carrega, mas operações que dependem de dados mostrarão erro de conexão.

## Configuração da API

O proxy de desenvolvimento tem `http://localhost:8080` como padrão. Para usar outra URL, copie `.env.example` para `.env.local` e ajuste a variável:

```dotenv
VITE_API_PROXY_TARGET=http://localhost:8080
VITE_API_BASE_URL=
```

No PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Em macOS/Linux:

```bash
cp .env.example .env.local
```

- `VITE_API_PROXY_TARGET`: destino do proxy usado por `npm run dev`.
- `VITE_API_BASE_URL`: origem absoluta da API para builds em que frontend e API estão hospedados em domínios diferentes. Deixe vazia quando `/api` for encaminhado pelo mesmo domínio.

Se frontend e API estiverem em origens diferentes, configure também `QUIZ_CORS_ALLOWED_ORIGINS` no backend com a origem exata do frontend. Não coloque segredos no frontend: variáveis `VITE_*` ficam públicas no JavaScript compilado.

## Build e pré-visualização

```bash
npm run build
npm run preview
```

`npm run build` executa a checagem de tipos do TypeScript e gera os arquivos estáticos em `dist/`. `npm run preview` serve esse build localmente para conferência; não substitui a API e não é um servidor de produção.

## Funcionalidades

- **Biblioteca:** busca por quizzes, filtros de categoria e dificuldade, autoria dos cards, quizzes mais acessados e capa padrão configurável pelo administrador.
- **Prática tradicional:** tentativa de quiz para contas registradas, temporizador, pontuação e explicações ao concluir.
- **Modo Reel e TryHard Reel:** sequência de perguntas por categoria; no modo TryHard a distribuição de perguntas se adapta aos erros recentes.
- **Revisão de erros:** questões erradas ficam disponíveis para praticar novamente; responder corretamente as remove da fila.
- **Progresso pessoal:** aproveitamento por categoria, atividade recente e sugestões de quizzes.
- **Desafio diário:** quiz diário compartilhado, acompanhamento de sequência e bônus de XP ao concluir.
- **Quizz100 e Top 100:** páginas públicas para os quizzes mais acessados e jogadores com maiores combos, incluindo fotos de perfil no ranking.
- **Conta e perfil:** avatar, cargo, XP, recompensas, temas, escala do texto e modo de alto contraste. Os controles de texto do perfil vão de 80% a 150%.
- **Guia de boas-vindas:** após criar a conta, um tour conduz o usuário pelos itens da biblioteca, modos de jogo, progresso e perfil, destacando um elemento por vez. Administradores também veem as ferramentas administrativas. O guia pode ser pulado e reaberto pela opção **Refazer o guia** no menu de perfil.
- **Perfil público:** foto e capa, biografia, links sociais, quizzes publicados, maior combo e recompensas do jogador.
- **Favoritos e estúdio:** favoritos e criação/edição dos próprios quizzes exigem login.
- **Recursos administrativos:** painel e gráficos globais, busca e edição de quizzes, denúncias, configurações da capa padrão e comunicados do sistema.

O frontend controla a apresentação e a navegação. A API continua sendo responsável por autenticação, permissões, XP e validação dos dados.

## Temas e acessibilidade

O padrão visual escolhido inicialmente é **TryHard Quiz**; o menu também permite selecionar **Default** e outras paletas. O modo claro/escuro e o alto contraste são controles separados. As preferências visuais são salvas no navegador.

A interface inclui navegação por teclado, link para pular ao conteúdo, foco visível, rótulos para controles, mensagens de estado e layouts ajustados para desktop, tablet e celular. Animações respeitam `prefers-reduced-motion`.

## Estrutura do código

```text
src/
├── App.tsx                 # navegação e fluxo da biblioteca e quizzes
├── api.ts                  # chamadas HTTP e token Bearer
├── AuthDialog.tsx          # cadastro e login
├── Dashboard.tsx           # painel pessoal
├── Profile.tsx             # dados, avatar, capa e recompensas
├── PublicProfile.tsx       # perfil público do jogador
├── ReviewMistakes.tsx      # revisão de questões erradas
├── LearningInsights.tsx    # atividade e progresso por categoria
├── DailyChallenge.tsx      # desafio diário e sequência
├── Reels.tsx               # Reel e TryHard Reel
├── AdminDashboard.tsx      # painel administrativo
├── AdminStudio.tsx         # criação e edição de quizzes
├── AdminReports.tsx        # análise de denúncias
├── AdminNotifications.tsx  # criação de comunicados
└── style.css               # temas, componentes e layouts responsivos
```

## Solução de problemas

### A página abre, mas os quizzes não carregam

Confirme que o backend está rodando em `http://localhost:8080`. Verifique também `VITE_API_PROXY_TARGET` e reinicie o Vite depois de alterar `.env.local`.

### Erro de CORS

Para desenvolvimento local, o backend permite `http://localhost:5173` por padrão. Se o Vite usar outra porta/origem, atualize `QUIZ_CORS_ALLOWED_ORIGINS` no backend.

### Login ou cadastro retorna erro

Confira se o banco pode ser criado/escrito em `backend/data/quizly.db`, se API e frontend estão usando as URLs corretas e se a senha atende às regras descritas no [README do backend](../backend/README.md#autenticação-cargos-e-validações). O cadastro ADMIN também exige o código configurado no servidor; o padrão local é `admin`.

## Documentação relacionada

- [README do backend: instalação, configuração, banco e endpoints](../backend/README.md)
- [Manual técnico interativo da API](../backend/src/main/resources/static/docs/index.html) — disponível com a API ligada em `http://localhost:8080/docs/`.
