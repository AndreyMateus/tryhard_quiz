# TryhardQuiz — frontend

Cliente web responsivo da plataforma TryhardQuiz, construído com React e TypeScript. Este guia cobre apenas o frontend: execução, integração HTTP, stack, interface e organização do código. A configuração do banco e da API fica no [README do backend](../backend/README.md).

## Requisitos

- Node.js 18 ou superior e npm.
- Backend acessível em `http://localhost:8081` para login, quizzes, progresso e funcionalidades que persistem dados.

## Executar em desenvolvimento

A partir da raiz do repositório:

    cd front-end
    npm ci
    npm run dev

Abra o endereço que o Vite mostrar (por padrão, `http://localhost:5173`). O Vite encaminha as chamadas `/api` ao backend local em 8081. Mantenha o terminal aberto; encerre o servidor com `Ctrl+C`.

Para iniciar o backend, configurar o banco ou investigar erros de conexão, use as instruções do [README do backend](../backend/README.md).

## Configuração de API

O Vite proxy usa `http://localhost:8081` como destino padrão. Copie `.env.example` para `.env.local` quando precisar alterar o destino:

PowerShell:

    Copy-Item .env.example .env.local

macOS/Linux:

    cp .env.example .env.local

Variáveis disponíveis:

| Variável | Finalidade |
| --- | --- |
| `VITE_API_PROXY_TARGET` | Origem da API para o proxy durante `npm run dev`. |
| `VITE_API_BASE_URL` | Origem absoluta da API em um build hospedado em domínio separado. Deixe vazia quando o frontend e a API usam a mesma origem. |

`VITE_*` é incorporado ao JavaScript entregue ao navegador. Não use essas variáveis para guardar senhas, tokens privados ou outras credenciais. Se frontend e API estiverem em origens diferentes, inclua a origem do site em `QUIZ_CORS_ALLOWED_ORIGINS` no backend.

## Build e pré-visualização

    npm run build
    npm run preview

O build executa `tsc -b` e `vite build`, produzindo os arquivos estáticos em `dist/`. O preview serve esses arquivos localmente e não substitui um servidor de produção nem a API.

## Funcionalidades da interface

### Catálogo e jogo

- Busca no catálogo por título e filtros de categoria e dificuldade; exibição de quizzes populares e favoritos.
- Fluxo de quiz com temporizador, barra de progresso, feedback, explicações e revisão de respostas no resultado.
- Modo Reel e TryHard Reel adaptativo, Modo sobrevivência de três vidas e Boss Quiz com 20 questões.
- Criador de Trilha de Quizzes com seleção e execução sequencial.
- Geração local de PDF do resultado, com opção de download e compartilhamento quando o navegador oferece suporte.

### Aprendizagem e perfil

- Dashboard pessoal, estatísticas, atividade, recomendações, revisão de erros e desafio diário com sequência e XP.
- Diagnóstico sem nota, relatório de pontos fortes, domínio parcial, lacunas, recomendações e nível inicial.
- Mapa de domínio por matéria e assuntos com baixa precisão; árvore de progressão com níveis por matéria.
- Perfil configurável e menu agrupado por categorias, portfólio público, conquistas e histórico competitivo.
- Ranking Top 100 por temporada, Top Quizzes e consulta ao histórico permanente de temporadas.

### Professor, comunidade e grupos

- Painel de turmas com convite por código, atribuição de quizzes, análise de desempenho por aluno e matéria, evolução coletiva e sinais observáveis de engajamento.
- Pré-visualização de trilhas para impressão presencial e gabarito opcional.
- Fórum com postagens vinculadas a perfis, comentários e respostas encadeadas, denúncia de conteúdo.
- Salas cooperativas, duelos jogador contra jogador, equipes e modo Todos x Todos com pontuação individual; quiz, trilha, Reel e TryHard em turnos, placar e feedback compartilhados, chat, troca de lugar e habilidade Anjo da Guarda.

### Administração

- Dashboard com navegação lateral, indicadores e registros paginados; pesquisa e edição de perfis de jogadores.
- Gerenciamento de quizzes e categorias, aprovação de quizzes, configurações de capa, temporadas e reinício de rankings.
- Moderação de denúncias, auditoria, notificações globais e painel de saúde do backend.

O frontend apresenta os fluxos e envia as solicitações. A API continua responsável por autenticação, autorização, cálculo de XP, validação de respostas e persistência.

## Design system

### Tipografia

A família principal é `Inter`, com fallback para `"Segoe UI"`, `Roboto` e `Arial`, sem dependência de uma fonte remota. A escala de texto acessível pode variar de 80% a 150%; a preferência é guardada localmente.

### Tema padrão e tokens visuais

O tema inicial é **TryhardQuiz** em modo escuro. O tema e a alternância claro/escuro são controles separados. A paleta TryhardQuiz usa como referências:

| Token visual | Cor |
| --- | --- |
| Fundo da aplicação | `#0b0b0d` |
| Superfícies principais | `#111114` e `#18181d` |
| Texto principal | `#f5f5f6` |
| Texto secundário | `#a1a1aa` |
| Cor principal e estados de ação | `#e32636` |
| Realce da ação | `#ff4655` |
| Destaque secundário | `#f2b93b` |

O seletor oferece também Default, Clássico, Cupcake, Bumblebee, Emerald, Nord, Retro, Synthwave e Forest. Os temas usam propriedades CSS para cores de texto, fundo, superfície, borda, foco e estado. Tema, contraste e modo claro/escuro são salvos no `localStorage`. O hover dos ícones sociais do rodapé usa `#e32636`.

### Layout, interação e acessibilidade

- Estilos específicos estão centralizados principalmente em `src/style.css`; Tailwind CSS também está configurado.
- A interface adapta navegação, tabelas, formulários, cartões e painéis a telas estreitas e largas. O documento aceita viewport mínimo de 320 px.
- As animações usam CSS e respeitam `prefers-reduced-motion`; não há dependência de animação dedicada.
- Há link para saltar ao conteúdo, foco visível, rótulos, estados anunciados e controles por teclado. O alto contraste é independente do tema.
- Use os tokens CSS existentes e os componentes/padrões da aplicação ao adicionar telas. Evite cores fixas quando já houver token semântico apropriado.

## Tecnologias e bibliotecas

| Tecnologia | Uso |
| --- | --- |
| React `18.3` e React DOM | Interface e composição de componentes. |
| TypeScript `5.6` | Tipos e checagem estática durante o build. |
| Vite `6` | Servidor de desenvolvimento e empacotamento. |
| Tailwind CSS `3.4`, PostCSS e Autoprefixer | Utilitários e processamento de estilos. |
| Lucide React | Ícones. |
| Recharts | Gráficos do dashboard e dos painéis. |

A interface usa componentes React próprios e CSS do projeto. O seletor de tema e a navegação interna não dependem de uma biblioteca de componentes ou de roteamento externo: o estado de telas é coordenado em `App.tsx`.

## Estrutura principal

    src/
      App.tsx                  navegação, catálogo, jogo e integração de telas
      api.ts                   cliente HTTP e token Bearer
      AuthDialog.tsx           login e cadastro
      Dashboard.tsx            painel pessoal
      Profile.tsx              perfil e preferências
      ProfileMenu.tsx          menu de perfil por categorias
      PublicProfile.tsx        perfil público e portfólio
      KnowledgeMap.tsx         mapa de domínio
      ProgressionTree.tsx      progressão por matéria
      DiagnosticMode.tsx       avaliação e relatório diagnóstico
      LearningInsights.tsx     atividade e recomendações
      ReviewMistakes.tsx       fila de revisão
      DailyChallenge.tsx       desafio diário
      Reels.tsx                Reel, TryHard, Sobrevivência e Boss Quiz
      QuizTrail.tsx            seleção e execução de trilhas
      GroupLearning.tsx         salas e jogos em grupo
      TeacherMode.tsx          turmas e painel pedagógico
      ForumPage.tsx            fórum
      AdminDashboard.tsx       painel administrativo
      AdminStudio.tsx          editor e gestão de quizzes
      AdminMonitoring.tsx      saúde operacional exibida no admin
      AdminReports.tsx         moderação de denúncias
      AdminQuizCategories.tsx  gestão de categorias
      AdminQuizApprovals.tsx   aprovação de quizzes
      style.css                tokens, temas, componentes e breakpoints

## Scripts disponíveis

O `package.json` configura `npm run dev`, `npm run build` e `npm run preview`. Não há script de lint ou de testes automatizados de interface configurado neste pacote; `npm run build` checa os tipos TypeScript e empacota o frontend.

## Diagnóstico de problemas

- **Catálogo sem dados:** confira se o backend está ativo na porta 8081 e se `VITE_API_PROXY_TARGET` aponta para ele. Reinicie o Vite após alterar `.env.local`.
- **Erro de CORS:** em desenvolvimento, o backend permite por padrão `http://localhost:5173`; para outra origem, altere `QUIZ_CORS_ALLOWED_ORIGINS` no servidor.
- **Falha de login:** verifique a resposta da API e os campos de cadastro. Para conta ADMIN, o servidor exige o código de convite configurado no backend.
- **Rota protegida retorna 401/403:** confirme o login e o papel/permissão da conta. Os detalhes das rotas estão na documentação técnica da API.

## Documentação relacionada

- [Manual técnico e guia de usabilidade](http://localhost:8081/docs/).
- [README do backend](../backend/README.md).
- [Swagger UI](http://localhost:8081/swagger-ui/index.html).
