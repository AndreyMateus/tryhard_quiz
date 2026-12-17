# TryhardQuiz API — guia para desenvolvimento backend

API REST do TryhardQuiz em Java 17 e Spring Boot 3.4.1. O servidor expõe operações de quizzes, tentativas, aprendizagem, perfis, turmas, grupos, rankings, administração e monitoramento. A persistência principal usa JDBC/JdbcTemplate e MySQL; existe um importador opcional de uma instalação SQLite anterior.

## Requisitos

- Java 17.
- MySQL 8.0.16 ou superior, ativo em `localhost:3306`.
- Maven 3.9+; o repositório inclui Maven 3.10.0 em `.tools`.
- Conta MySQL com permissão para criar o banco `tryhardquiz`, ou banco previamente criado.

## Início rápido

O Spring Boot importa `backend/.env` no diretório de trabalho da aplicação. Na raiz do repositório:

    cd backend
    ..\.tools\apache-maven-3.10.0\bin\mvn.cmd spring-boot:run

Se o Maven estiver instalado no `PATH`, use `mvn spring-boot:run`. O endpoint base será `http://localhost:8081` por padrão (`SERVER_PORT` altera a porta). A inicialização conecta ao MySQL, cria o banco `tryhardquiz` se ainda não existir e a conta tiver permissão, e aplica as tabelas definidas em [src/main/resources/schema-mysql.sql](src/main/resources/schema-mysql.sql). Para outro nome de banco ou credenciais diferentes, configure `backend/.env` antes de iniciar.

Para compilar e executar os testes backend:

    ..\.tools\apache-maven-3.10.0\bin\mvn.cmd clean verify

Para compilar sem executar testes:

    ..\.tools\apache-maven-3.10.0\bin\mvn.cmd -DskipTests package

## Configuração do `.env`

Crie `backend/.env` usando os nomes e valores de exemplo abaixo. O arquivo local é ignorado pelo Git; não versione credenciais reais. Variáveis exportadas no ambiente do processo têm precedência sobre valores do arquivo.

    MYSQL_HOST=localhost
    MYSQL_PORT=3306
    MYSQL_DATABASE=tryhardquiz
    SERVER_PORT=8081
    MYSQL_USERNAME=root
    MYSQL_PASSWORD=<senha local do MySQL>
    MYSQL_DRIVER_CLASS=com.mysql.cj.jdbc.Driver
    QUIZ_JWT_SECRET=<segredo aleatório com pelo menos 32 caracteres>
    QUIZ_ADMIN_REGISTRATION_CODE=<convite administrativo>
    QUIZ_CORS_ALLOWED_ORIGINS=http://localhost:5173
    QUIZ_RATE_LIMIT_LOGIN_PER_MINUTE=12
    QUIZ_RATE_LIMIT_REGISTER_PER_HOUR=20
    QUIZ_RATE_LIMIT_ATTEMPT_START_PER_MINUTE=30
    QUIZ_RATE_LIMIT_ATTEMPT_SUBMIT_PER_MINUTE=60
    QUIZ_REPORTING_TIME_ZONE=America/Sao_Paulo

| Variável | Finalidade e padrão aplicado |
| --- | --- |
| `MYSQL_HOST` | Host MySQL; padrão `localhost`. |
| `MYSQL_PORT` | Porta MySQL; padrão `3306`. |
| `SERVER_PORT` | Porta HTTP do backend; padrão `8081`. |
| `MYSQL_DATABASE` | Schema; padrão `tryhardquiz`. A URL JDBC habilita `createDatabaseIfNotExist`, que cria o banco após conectar ao servidor se ele ainda não existir. |
| `MYSQL_USERNAME` | Usuário MySQL; padrão `root`. |
| `MYSQL_PASSWORD` | Senha MySQL; não há senha padrão. |
| `MYSQL_DRIVER_CLASS` | Driver; padrão `com.mysql.cj.jdbc.Driver`. |
| `QUIZ_JWT_SECRET` | Chave de assinatura dos tokens. Defina um valor aleatório com pelo menos 32 caracteres em ambientes compartilhados. Quando ausente ou curto, o código recorre a uma chave fixa de desenvolvimento; não use esse fallback em produção. |
| `QUIZ_ADMIN_REGISTRATION_CODE` | Convite exigido ao registrar uma conta ADMIN; o padrão de desenvolvimento no código é `admin`. Substitua-o antes de expor o cadastro administrativo. |
| `QUIZ_CORS_ALLOWED_ORIGINS` | Lista separada por vírgulas de origens permitidas, sem caminhos; padrão `http://localhost:5173`. |
| `QUIZ_RATE_LIMIT_LOGIN_PER_MINUTE` | Tentativas de login por IP/minuto; padrão `12`. |
| `QUIZ_RATE_LIMIT_REGISTER_PER_HOUR` | Cadastros por IP/hora; padrão `20`. |
| `QUIZ_RATE_LIMIT_ATTEMPT_START_PER_MINUTE` | Inícios de tentativa por IP/minuto; padrão `30`. |
| `QUIZ_RATE_LIMIT_ATTEMPT_SUBMIT_PER_MINUTE` | Envios de tentativa tradicional por IP/minuto; padrão `60`. Os limites residem em memória nesta instância. |
| `QUIZ_REPORTING_TIME_ZONE` | Fuso usado nos relatórios e desafio diário; padrão `America/Sao_Paulo`. |
| `QUIZ_LEGACY_DB_PATH` | Caminho opcional para o SQLite legado; padrão `./data/quizly.db`, relativo ao diretório `backend`. **Esta variável é lida diretamente do ambiente do processo**, não do arquivo `.env`. A importação é idempotente e não remove o arquivo original. |

Para informar outro caminho de SQLite no PowerShell, defina a variável no processo antes de iniciar:

    $env:QUIZ_LEGACY_DB_PATH = 'C:\dados\quizly.db'

Também é possível definir variáveis do MySQL diretamente no PowerShell:

    $env:MYSQL_PASSWORD = Read-Host 'Senha do MySQL'
    $env:QUIZ_JWT_SECRET = Read-Host 'Segredo JWT (mínimo 32 caracteres)'
    ..\.tools\apache-maven-3.10.0\bin\mvn.cmd spring-boot:run

Não salve senhas ou segredos em README, logs, parâmetros de linha de comando ou no repositório.

## Persistência e arquitetura

- O schema principal e seus índices estão em [schema-mysql.sql](src/main/resources/schema-mysql.sql). A inicialização cria tabelas de forma idempotente e executa a carga inicial necessária.
- O banco SQLite antigo, se existir, pode ser importado uma vez para MySQL por `LegacySqliteImporter`. O arquivo original não é apagado.
- Os controllers validam e autorizam chamadas HTTP; services concentram regras de negócio; repositories e `JdbcTemplate` consultam o banco. As respostas de quiz e a pontuação são validadas no servidor.
- Tentativas, respostas, sessões Reel, eventos de XP, temporadas, auditoria, denúncias e atividades de turma são persistidos no MySQL.
- O mapeamento textual das entidades e relações fica no [README raiz](../README.md#modelo-relacional--mapa-textual), e o diagrama em [docs/modelo-relacional-mysql.svg](../docs/modelo-relacional-mysql.svg).

### Identidade e autorização

As contas usam os cargos técnicos `USER` e `ADMIN`. O token Bearer é stateless e acompanha chamadas autenticadas no cabeçalho `Authorization: Bearer <token>`. Senhas são armazenadas com hash; as permissões também são conferidas nos controllers e nos serviços que verificam acesso às turmas e salas.

O Modo professor não é um cargo separado: recursos de turma exigem autenticação e cada professor administra as turmas que criou. O convite ADMIN é aplicado no cadastro. O token tem validade de 24 horas.

## Catálogo completo de rotas

As rotas abaixo são mapeadas pelos controllers atuais. Salvo as rotas explicitamente públicas na tabela e as rotas de documentação, as operações exigem token Bearer. Toda a família `/api/admin/**` e `/actuator/**` exige papel ADMIN. A autorização por dono ou participante também é verificada no domínio.

### Autenticação, catálogo e tentativas

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Público | Criar conta USER; cadastro ADMIN exige convite. |
| `POST` | `/api/auth/login` | Público | Autenticar e emitir token. |
| `GET` | `/api/auth/me` | Token | Consultar a sessão do usuário autenticado. |
| `GET` | `/api/categories` | Público | Listar categorias ativas. |
| `GET` | `/api/quizzes` | Público | Listar quizzes publicados; aceita `category`, `difficulty` e `search`. |
| `GET` | `/api/quizzes/popular` | Público | Listar quizzes mais acessados. |
| `POST` | `/api/attempts/start` | Token | Iniciar uma tentativa e obter questões sem gabarito. |
| `POST` | `/api/attempts/{attemptId}/submit` | Token do autor da tentativa | Enviar respostas; o backend valida gabarito, tempo, propriedade e pontuação. |
| `GET` | `/api/attempts/mine` | Token | Consultar histórico de tentativas concluídas. |
| `GET` | `/api/my/quizzes` | Token | Listar quizzes próprios. |
| `GET` | `/api/my/quizzes/{id}` | Token do autor | Consultar quiz próprio para edição. |
| `POST` | `/api/my/quizzes` | Token | Criar quiz próprio. Pode ficar pendente de aprovação se a configuração estiver ativa. |
| `PUT` | `/api/my/quizzes/{id}` | Token do autor | Atualizar quiz próprio. |
| `DELETE` | `/api/my/quizzes/{id}` | Token do autor | Arquivar ou remover quiz próprio. |

### Perfil, progresso e aprendizagem

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| `GET` | `/api/users/me` | Token | Ler perfil e dados da sessão atual. |
| `GET` | `/api/users/me/dashboard` | Token | Estatísticas e dados do painel pessoal. |
| `PUT` | `/api/users/me/profile` | Token | Atualizar informações públicas do perfil. |
| `PUT` | `/api/users/me/avatar` | Token | Definir foto de perfil. |
| `DELETE` | `/api/users/me/avatar` | Token | Remover foto de perfil. |
| `PUT` | `/api/users/me/public-cover` | Token | Definir capa do perfil público. |
| `DELETE` | `/api/users/me/public-cover` | Token | Remover capa do perfil público. |
| `PUT` | `/api/users/me/password` | Token | Alterar senha. |
| `PUT` | `/api/users/me/cosmetics` | Token | Atualizar itens cosméticos equipados. |
| `GET` | `/api/users/me/audit` | Token | Consultar o histórico de ações da própria conta. |
| `GET` | `/api/public/users/{userId}` | Público | Ler perfil público, estatísticas, conquistas, domínio, evolução e histórico competitivo. |
| `GET` | `/api/favorites/mine` | Token | Listar quizzes favoritos. |
| `POST` | `/api/favorites/{quizId}` | Token | Favoritar quiz. |
| `DELETE` | `/api/favorites/{quizId}` | Token | Remover quiz dos favoritos. |
| `GET` | `/api/users/me/review` | Token | Listar questões erradas ainda não resolvidas na revisão. |
| `POST` | `/api/users/me/review/{questionId}/answer` | Token | Responder questão da revisão e registrar resultado. |
| `GET` | `/api/users/me/insights` | Token | Consultar evolução, precisão por categoria e recomendações. |
| `GET` | `/api/daily-challenge` | Token | Consultar desafio diário, sequência e bônus. |
| `GET` | `/api/users/me/knowledge` | Token | Consultar mapa de domínio por matéria e assuntos com dificuldade. |
| `GET` | `/api/admin/users/{userId}/knowledge` | ADMIN | Consultar mapa de domínio de outro jogador no painel. |
| `GET` | `/api/users/me/progression` | Token | Consultar árvore de progressão por matéria. |
| `GET` | `/api/admin/users/{userId}/progression` | ADMIN | Consultar progressão de um jogador no painel. |
| `GET` | `/api/diagnostic/subjects` | Token | Listar matérias disponíveis para diagnóstico. |
| `POST` | `/api/diagnostic/start` | Token | Iniciar uma avaliação diagnóstica por matéria. |
| `POST` | `/api/diagnostic/{sessionId}/submit` | Token do autor | Enviar respostas e gerar relatório de conhecimentos e nível inicial. |
| `DELETE` | `/api/diagnostic/{sessionId}` | Token do autor | Encerrar uma sessão diagnóstica sem concluir. |

### Reel, rankings e temporadas

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| `POST` | `/api/reels/sessions` | Token | Iniciar Reel, TryHard, Sobrevivência ou Boss Quiz. |
| `POST` | `/api/reels/sessions/{sessionId}/next` | Token do autor | Obter a próxima questão sem expor a resposta correta. |
| `POST` | `/api/reels/sessions/{sessionId}/answers` | Token do autor | Enviar resposta e receber feedback. |
| `POST` | `/api/reels/sessions/{sessionId}/finish` | Token do autor | Encerrar a sessão. |
| `GET` | `/api/leaderboard/combos` | Público | Consultar Top 100 por combo; aceita `seasonId`. |
| `GET` | `/api/leaderboard/seasons` | Público | Listar temporada atual e temporadas arquivadas. |
| `POST` | `/api/admin/rankings/reset` | ADMIN | Reiniciar Top Quizzes (`ranking: "quizz100"`) ou arquivar a temporada de jogadores e iniciar outra (`ranking: "players"`). |

### Professor e trilhas para impressão

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| `GET` | `/api/classes` | Token | Listar turmas próprias e turmas das quais participa. |
| `POST` | `/api/classes` | Token | Criar turma e código de acesso. |
| `POST` | `/api/classes/join` | Token | Entrar em uma turma com código. |
| `GET` | `/api/classes/{classId}` | Proprietário ou membro | Consultar turma e atividades atribuídas. |
| `GET` | `/api/classes/{classId}/dashboard` | Proprietário ou ADMIN | Consultar métricas de turma, dificuldades e sinais de engajamento. |
| `POST` | `/api/classes/{classId}/quizzes` | Proprietário | Atribuir quiz à turma. |
| `DELETE` | `/api/classes/{classId}/quizzes/{quizId}` | Proprietário | Remover quiz atribuído. |
| `POST` | `/api/teacher/trails/print-preview` | Token | Montar prévia imprimível de 1 a 20 quizzes; aceita nome da turma e opção de gabarito. |

Os sinais do painel de engajamento são métricas comportamentais observadas (por exemplo, dias ativos, quizzes recentes e tentativas sem envio por mais de 24 horas). Não representam uma previsão determinística de evasão.

### Salas e jogo em grupo

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| `GET` | `/api/groups/rooms` | Token | Listar salas abertas ou em jogo que ainda possuem vagas. |
| `POST` | `/api/groups/rooms` | Token | Criar sala cooperativa, duelo, equipes ou Todos x Todos, para quiz, trilha, Reel ou TryHard. |
| `POST` | `/api/groups/rooms/join` | Token | Entrar em sala pelo código e, quando aplicável, selecionar equipe. |
| `GET` | `/api/groups/rooms/{code}` | Membro | Consultar sala, turno, placar, feedback, chat e pedidos de troca. |
| `POST` | `/api/groups/rooms/{code}/messages` | Membro | Enviar mensagem no chat da sala. |
| `DELETE` | `/api/groups/rooms/{code}/leave` | Membro | Sair da sala. |
| `POST` | `/api/groups/rooms/{code}/start` | Anfitrião | Iniciar atividade e turnos. |
| `PATCH` | `/api/groups/rooms/{code}/settings` | Anfitrião | Personalizar nome, formato, mínimo de jogadores, atividade e regras da sala antes de iniciar. |
| `PATCH` | `/api/groups/rooms/{code}/replay` | Anfitrião | Reconfigurar e reiniciar a sala após o encerramento da partida. |
| `POST` | `/api/groups/rooms/{code}/answer` | Jogador do turno | Responder a questão atual. |
| `POST` | `/api/groups/rooms/{code}/skills/guardian` | Jogador do turno | Ativar manualmente o Anjo da Guarda; disponível uma vez por partida. |
| `POST` | `/api/groups/rooms/{code}/switch-requests` | Participante | Solicitar uma troca de lugar. |
| `POST` | `/api/groups/rooms/{code}/switch-requests/{requestId}` | Destinatário | Aceitar ou recusar pedido de troca. |

### Fórum e denúncias

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| `GET` | `/api/forum/posts` | Público | Listar postagens, opcionalmente filtrar por `userId`; aceita `page` e `size`. |
| `POST` | `/api/forum/posts` | Token | Criar postagem vinculada ao perfil público. |
| `GET` | `/api/forum/posts/{postId}/comments` | Token | Listar comentários e respostas encadeadas. |
| `POST` | `/api/forum/posts/{postId}/comments` | Token | Comentar ou responder a outro comentário. |
| `POST` | `/api/reports` | Token | Denunciar quiz, jogador ou postagem do fórum. |
| `GET` | `/api/admin/reports` | ADMIN | Listar denúncias com filtros de moderação. |
| `GET` | `/api/admin/reports/summary` | ADMIN | Consultar resumo das denúncias. |
| `PATCH` | `/api/admin/reports/{id}` | ADMIN | Atualizar análise e resolução da denúncia. |

### Administração de quizzes, categorias e notificações

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| `GET` | `/api/admin/quizzes` | ADMIN | Listar quizzes para administração. |
| `GET` | `/api/admin/quizzes/{id}` | ADMIN | Consultar quiz e questões para administração. |
| `POST` | `/api/admin/quizzes` | ADMIN | Criar quiz global. |
| `PUT` | `/api/admin/quizzes/{id}` | ADMIN | Editar quiz global. |
| `DELETE` | `/api/admin/quizzes/{id}` | ADMIN | Arquivar/remover quiz global. |
| `GET` | `/api/admin/quiz-categories` | ADMIN | Listar categorias, estado e quantidade de quizzes. |
| `POST` | `/api/admin/quiz-categories` | ADMIN | Criar categoria. |
| `PUT` | `/api/admin/quiz-categories/{id}` | ADMIN | Renomear categoria e atualizar os quizzes associados. |
| `PATCH` | `/api/admin/quiz-categories/{id}/status` | ADMIN | Ativar ou desativar categoria para novos quizzes. |
| `DELETE` | `/api/admin/quiz-categories/{id}` | ADMIN | Excluir categoria sem quizzes associados. |
| `GET` | `/api/admin/settings/quiz-approval` | ADMIN | Consultar se novos quizzes exigem aprovação. |
| `PUT` | `/api/admin/settings/quiz-approval` | ADMIN | Ativar ou desativar aprovação obrigatória. |
| `GET` | `/api/admin/quizzes/pending-approval` | ADMIN | Listar quizzes aguardando análise. |
| `POST` | `/api/admin/quizzes/{id}/approval` | ADMIN | Aprovar ou rejeitar quiz. |
| `GET` | `/api/settings/quiz-cover` | Público | Consultar capa padrão do catálogo. |
| `PUT` | `/api/admin/settings/quiz-cover` | ADMIN | Atualizar capa padrão. |
| `GET` | `/api/notifications` | Token | Listar notificações do usuário e contagem não lida. |
| `POST` | `/api/notifications/{notificationId}/read` | Token | Marcar notificação como lida. |
| `GET` | `/api/admin/notifications` | ADMIN | Listar comunicados globais. |
| `POST` | `/api/admin/notifications` | ADMIN | Publicar comunicado global. |
| `DELETE` | `/api/admin/notifications/{notificationId}` | ADMIN | Excluir comunicado global. |

### Painel administrativo e observabilidade

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| `GET` | `/api/admin/dashboard` | ADMIN | Consultar KPIs, gráficos e primeira página de registros. |
| `GET` | `/api/admin/records/{section}` | ADMIN | Paginar `users`, `favorites`, `quizzes`, `attempts`, `reels` ou `audit`; aceita `page`, `size` e `filter`. |
| `GET` | `/api/admin/players/search?q=...` | ADMIN | Pesquisar jogadores por nome ou e-mail. |
| `GET` | `/api/admin/users/{id}` | ADMIN | Consultar perfil completo para edição administrativa. |
| `PUT` | `/api/admin/users/{id}` | ADMIN | Atualizar nome, e-mail, nível, fotos, capa, biografia, redes sociais e cosméticos. |
| `GET` | `/api/admin/audit` | ADMIN | Consultar eventos de auditoria paginados. |
| `GET` | `/api/admin/attempts/{id}` | ADMIN | Consultar respostas e resultado de uma tentativa. |
| `GET` | `/api/admin/reels/sessions/{id}` | ADMIN | Consultar respostas e placar de uma sessão Reel. |
| `GET` | `/api/admin/monitoring` | ADMIN | Consultar disponibilidade, uptime, requisições, erros, latência média, exceções, memória e sessões ativas. |
| `GET` | `/actuator/health` | ADMIN | Health check do Spring Boot Actuator. |
| `GET` | `/actuator/metrics` | ADMIN | Índice de métricas Micrometer expostas pelo Actuator. |
| `GET` | `/actuator/metrics/{requiredMetricName}` | ADMIN | Consultar detalhes de uma métrica Micrometer pelo nome. |

O monitoramento administrativo consulta métricas Micrometer/JVM, estado do Actuator e o rastreador local de sessões. Contadores e médias são acumulados desde a inicialização do processo; os limites de requisição também são locais à instância.

## Documentação HTTP

Com a aplicação em execução:

- [Manual técnico e guia de usabilidade do TryhardQuiz](http://localhost:8081/docs/).
- [Swagger UI](http://localhost:8081/swagger-ui/index.html).
- [Documento OpenAPI em JSON](http://localhost:8081/v3/api-docs).

No Swagger, use **Authorize** e informe o token JWT. Ao chamar rotas protegidas diretamente, envie `Authorization: Bearer <token>`. Payloads, schemas, parâmetros e respostas documentados pelos controllers estão disponíveis no OpenAPI.

## Logs e manutenção

A aplicação grava logs em `backend/logs/quizly-server.log` e mantém arquivos rotacionados conforme `application.properties`. Erros inesperados retornam mensagens genéricas ao cliente; a causa técnica aparece no log.

Para bancos já existentes, mantenha backup antes de atualizações de schema e confira os logs depois da inicialização. A cópia SQLite antiga não é apagada após a importação para MySQL.
