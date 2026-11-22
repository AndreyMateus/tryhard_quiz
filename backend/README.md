# Quizly API

API REST da plataforma Quizly, desenvolvida em Java 17 com Spring Boot, Spring Security, validação Jakarta, JDBC e SQLite. O backend mantém autenticação, regras de cargos, catálogo de quizzes, tentativas, XP, perfil, ranking Reel, trilha de auditoria e documentação OpenAPI/Swagger.

## Requisitos

- Java 17 ou superior
- Maven 3.8 ou superior, ou o Maven incluído em `../.tools/apache-maven-3.10.0`
- PowerShell para os exemplos específicos do Windows; em macOS/Linux, use Maven instalado no `PATH` e configure variáveis de ambiente pelo shell da sua plataforma

## Início rápido

1. Instale o Java 17 e o Maven 3.8 ou superior. No Windows, este repositório também inclui o Maven em `../.tools/apache-maven-3.10.0`.
2. Abra um terminal na pasta `backend` e inicie a API:

   ```powershell
   # Windows, usando o Maven incluído no repositório
   ..\.tools\apache-maven-3.10.0\bin\mvn.cmd spring-boot:run

   # Ou, em qualquer sistema com Maven no PATH
   mvn spring-boot:run
   ```

3. A API estará em `http://localhost:8080`. Inicie o [frontend](../front-end/README.md#início-rápido) em outro terminal para usar a aplicação completa.

Na primeira inicialização, o Spring cria ou atualiza o banco SQLite e inclui quizzes de exemplo se o catálogo estiver vazio. O banco local fica em `backend/data/quizly.db` e é preservado entre reinicializações. A pasta `backend/data/` já faz parte do repositório.

Para facilitar o desenvolvimento local, a aplicação tem uma chave JWT de desenvolvimento quando `QUIZ_JWT_SECRET` não é definida. Essa chave é pública no código e **não deve ser usada em produção**. Configure um segredo próprio antes de publicar a API.

## Executar localmente com uma chave JWT própria (opcional)

No terminal, a partir da pasta `backend`:

```powershell
$jwtBytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
  $rng.GetBytes($jwtBytes)
  $env:QUIZ_JWT_SECRET = [Convert]::ToBase64String($jwtBytes)
} finally {
  $rng.Dispose()
}
..\.tools\apache-maven-3.10.0\bin\mvn.cmd spring-boot:run
```

Se o Maven estiver no `PATH`, use `mvn spring-boot:run`. A API inicia em `http://localhost:8080`. Na inicialização, o backend cria ou migra as tabelas SQLite e insere quizzes de exemplo apenas se o banco ainda não tiver catálogo. O arquivo padrão é `backend/data/quizly.db`; os dados continuam lá entre reinicializações.

Com a API no ar, consulte o [manual técnico do projeto](http://localhost:8080/docs/), a [interface interativa do Swagger](http://localhost:8080/swagger-ui.html) ou a [especificação OpenAPI JSON](http://localhost:8080/v3/api-docs). No botão **Authorize** do Swagger, informe somente o token JWT; a interface acrescenta o prefixo Bearer.

## Backup e restauração do SQLite

O banco local fica em `backend/data/quizly.db`. Para gerar uma cópia consistente, pare a API com `Ctrl+C` antes de copiar o arquivo; isso evita copiar enquanto o SQLite está gravando. No PowerShell, a partir da pasta `backend`:

```powershell
$backupStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
Copy-Item .\data\quizly.db ".\data\quizly-$backupStamp.backup.db"
```

Para restaurar, pare a API, preserve a versão atual e então copie o backup sobre o banco ativo:

```powershell
Copy-Item .\data\quizly.db ".\data\quizly-before-restore-$(Get-Date -Format 'yyyyMMdd-HHmmss').db"
Copy-Item .\data\quizly-AAAAMMDD-HHMMSS.backup.db .\data\quizly.db -Force
```

Substitua o nome de exemplo pelo backup escolhido. A aplicação mantém as versões do schema na tabela `schema_migrations`; a versão 1 registra a estrutura base e pode ser consultada com `SELECT version, description, applied_at FROM schema_migrations ORDER BY version;`. Cada alteração futura de estrutura deve receber um novo número de migração. Guarde cópias fora da pasta do projeto e teste a restauração antes de depender delas.

## Arquivos de log do servidor

O Spring grava o log técnico em `backend/logs/quizly-server.log` ao iniciar a API. Os arquivos são rotacionados ao atingir 10 MB, mantidos por até 30 dias e limitados a 300 MB no total. A pasta `backend/logs/` já existe no projeto; os arquivos gerados são ignorados pelo Git. Erros inesperados incluem detalhes técnicos no log do servidor, enquanto a resposta HTTP continua genérica.

Para compilar e criar o JAR sem executar testes:

```powershell
..\.tools\apache-maven-3.10.0\bin\mvn.cmd -DskipTests package
```

## Configuração

As propriedades usam variáveis de ambiente e valores locais de desenvolvimento:

| Variável | Uso | Padrão/validação |
| --- | --- | --- |
| `QUIZ_DB_URL` | URL JDBC do SQLite | `jdbc:sqlite:./data/quizly.db`, relativa ao diretório `backend` ao iniciar a API |
| `QUIZ_JWT_SECRET` | Assinatura dos tokens Bearer | Opcional em desenvolvimento local (usa uma chave pública de desenvolvimento); configure um segredo aleatório próprio com pelo menos 32 caracteres em qualquer ambiente compartilhado ou de produção |
| `QUIZ_CORS_ALLOWED_ORIGINS` | Origens liberadas para chamadas ao `/api/**` | `http://localhost:5173`; em produção, configure os domínios da interface separados por vírgula |
| `QUIZ_RATE_LIMIT_LOGIN_PER_MINUTE` | Logins por IP a cada minuto | `12` |
| `QUIZ_RATE_LIMIT_REGISTER_PER_HOUR` | Cadastros por IP por hora | `20` |
| `QUIZ_RATE_LIMIT_ATTEMPT_START_PER_MINUTE` | Inícios de quiz tradicional por IP/minuto | `30` |
| `QUIZ_RATE_LIMIT_ATTEMPT_SUBMIT_PER_MINUTE` | Envios de quiz tradicional por IP/minuto | `60` |
| `QUIZ_ADMIN_REGISTRATION_CODE` | Convite para escolher `ADMIN` durante o cadastro | `admin` por padrão; pode ser substituído por variável de ambiente |
| `QUIZ_ADMIN_EMAIL` | E-mail para semear uma conta administrativa inicial | Opcional |
| `QUIZ_ADMIN_PASSWORD` | Senha dessa conta inicial | Opcional; o seed exige pelo menos 12 caracteres |

PowerShell, exemplo com convite para novos administradores:

```powershell
$jwtBytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
  $rng.GetBytes($jwtBytes)
  $env:QUIZ_JWT_SECRET = [Convert]::ToBase64String($jwtBytes)
} finally {
  $rng.Dispose()
}
$env:QUIZ_ADMIN_REGISTRATION_CODE = "convite-administrativo-local"
$env:QUIZ_ADMIN_EMAIL = "admin@quizly.local"
$env:QUIZ_ADMIN_PASSWORD = "SenhaInicialForte123"
..\.tools\apache-maven-3.10.0\bin\mvn.cmd spring-boot:run
```

O seed cria a conta inicial apenas se o e-mail ainda não existir. Novas contas escolhem `USER` ou `ADMIN` no cadastro; a escolha `ADMIN` exige o código de convite configurado, que por padrão é `admin` e pode ser substituído por `QUIZ_ADMIN_REGISTRATION_CODE`. O código é comparado no servidor e não é persistido. O cargo de uma conta não pode ser alterado pelo endpoint de perfil. **O valor padrão `admin` serve apenas para desenvolvimento**; em uma implantação compartilhada, configure um convite próprio.

### Gerar um código de convite de administrador

O backend aceita `admin` por padrão. Para substituir esse valor, quem opera a API pode gerar um código aleatório e defini-lo em `QUIZ_ADMIN_REGISTRATION_CODE` antes de iniciar o servidor. No PowerShell:

```powershell
$adminKeyBytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
  $rng.GetBytes($adminKeyBytes)
  $env:QUIZ_ADMIN_REGISTRATION_CODE = [Convert]::ToBase64String($adminKeyBytes)
} finally {
  $rng.Dispose()
}
$jwtBytes = New-Object byte[] 32
$jwtRng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
  $jwtRng.GetBytes($jwtBytes)
  $env:QUIZ_JWT_SECRET = [Convert]::ToBase64String($jwtBytes)
} finally {
  $jwtRng.Dispose()
}
Write-Output $env:QUIZ_ADMIN_REGISTRATION_CODE
..\.tools\apache-maven-3.10.0\bin\mvn.cmd spring-boot:run
```

Copie o valor exibido e, no cadastro do frontend, escolha `ADMIN` e informe o código. A variável fica disponível nesse terminal; depois de fechá-lo, gere/configure outra vez e reinicie o backend. Não publique esse segredo em repositórios. Se a variável não estiver configurada, a API usa `admin` como código padrão.

O segredo JWT também é gerado no terminal em cada exemplo de inicialização. Em produção, configure-o no gerenciador de segredos do ambiente; não use uma chave compartilhada ou commitada no projeto. Respostas 4xx continuam recebendo mensagens de validação controladas pelo backend. Erros inesperados retornam uma mensagem genérica, enquanto os detalhes ficam no log do servidor.

### Limites de requisição

O backend aplica limites configuráveis por endereço IP e por instância: por padrão são 12 logins por minuto, 20 cadastros por hora, 30 inícios de tentativa por minuto e 60 envios de tentativa por minuto. As variáveis `QUIZ_RATE_LIMIT_*` alteram esses valores; todos devem ser positivos. Ao ultrapassar o limite, responde `429 Too Many Requests` com `Retry-After`. As respostas do modo Reel não têm limite de sessão para preservar o fluxo contínuo. O contador em memória atende a execução local de uma instância; uma implantação com várias instâncias deve usar armazenamento compartilhado para coordenar os limites.

## Arquitetura

O código está organizado por responsabilidades MVC, com classes Spring e repositórios JDBC:

```text
src/main/java/com/quizly/
├── QuizlyApplication.java
├── config/       # inicialização/migrações SQLite e CORS
├── controller/   # endpoints REST, incluindo ranking e sessões Reel
├── repository/   # consultas e gravações JDBC
├── security/     # filtro Bearer e regras de autorização
└── service/      # tokens e regras de XP/recompensas

src/main/resources/
├── application.properties
└── static/docs/index.html  # manual navegável servido em /docs/
```

- **Controller:** valida a entrada HTTP, aplica limites de acesso e coordena os serviços/repositórios.
- **Repository:** concentra consultas SQL e persistência.
- **Service:** concentra regras de tokens e progressão.
- **Config/Security:** prepara o banco, CORS e autorização por rota.

O banco é criado/migrado em `DatabaseInitializer`. As migrações adicionam colunas/tabelas quando necessário e preservam os registros já existentes.

## Modelo de dados

- `users`: identidade, e-mail, hash BCrypt, cargo, XP e personalização; `token_version` invalida tokens após troca de senha.
- `quizzes`, `questions`, `options`: catálogo, perguntas, alternativas e gabarito.
- `quiz_attempts`, `attempt_answers`: tentativas e respostas, inclusive tentativas anônimas.
- `user_favorites`: favoritos associados à conta.
- `audit_logs`: ator, cargo, ação, recurso, detalhes e data; senhas nunca são gravadas no log.
- `app_metadata`: controle da inserção inicial de quizzes de exemplo.
- `schema_migrations`: versões aplicadas do schema SQLite e data de aplicação.
- `reel_sessions`, `reel_session_categories`, `reel_answers`: sessões, categorias, respostas, acertos/erros, combo, XP e tempo de cada resposta.
- `experience_events`: extrato de XP de quizzes tradicionais e Reels, com origem única para impedir crédito repetido.
- `content_reports`: denúncias abertas por usuários e decisões de análise do administrador.
- `system_notifications`, `user_notification_reads`: comunicados globais e controle de leitura por usuário.
- `review_answers`: tentativas de revisão de questões erradas; um acerto remove a questão da fila de revisão.
- `daily_challenge_completions`, `daily_challenge_assignments`: conclusão diária, bônus de XP, sequência pessoal e quiz do dia compartilhado.

## Autenticação, cargos e validações

O cadastro e login retornam um token assinado, usado no cabeçalho `Authorization: Bearer <token>`. Senhas são armazenadas com BCrypt. APIs de perfil, favoritos e quizzes próprios exigem autenticação; `/api/admin/**` exige cargo `ADMIN`. O servidor confere a versão do token no banco e aceita tokens por 24 horas.

No cadastro e na edição do perfil, o backend valida nome (2–80 caracteres), e-mail e unicidade do e-mail. A senha de cadastro e a nova senha precisam ter entre 10 e 72 caracteres, incluindo letras e números. A troca de senha também exige senha atual, rejeita repetir a senha e encerra os tokens anteriores. Quizzes validam campos e limites de perguntas/alternativas; cada pergunta precisa ter exatamente uma alternativa correta.

## API

Todas as respostas e mensagens estão em JSON. Rotas protegidas usam `Authorization: Bearer <token>`.

| Método e rota | Acesso | Descrição |
| --- | --- | --- |
| `POST /api/auth/register` | Público | Cria conta; recebe `name`, `email`, `password`, `role` (`USER` ou `ADMIN`) e, para `ADMIN`, `adminInviteCode` |
| `POST /api/auth/login` | Público | Autentica e devolve token + conta |
| `GET /api/auth/me` | Autenticado | Retorna identidade, cargo e foto de perfil (data URL) da sessão |
| `PUT /api/users/me/avatar` | Autenticado | Salva foto JPEG como `{ "avatarDataUrl": "data:image/jpeg;base64,..." }` (máximo 512 KiB) |
| `DELETE /api/users/me/avatar` | Autenticado | Remove a foto da conta atual |
| `GET /api/categories` | Público | Lista categorias publicadas |
| `GET /api/quizzes?category=&difficulty=&search=` | Público | Pesquisa o catálogo publicado |
| `GET /api/quizzes/popular` | Público | Os 100 quizzes publicados com mais tentativas iniciadas |
| `GET /api/leaderboard/combos` | Público | Até 100 jogadores ordenados pelo maior combo histórico |
| `POST /api/attempts/start` | Autenticado | Inicia tentativa associada à conta |
| `POST /api/attempts/{attemptId}/submit` | Autenticado | Corrige e grava respostas da própria tentativa |
| `GET /api/attempts/mine` | Autenticado | Histórico de tentativas próprias |
| `GET /api/my/quizzes` | Autenticado | Lista os próprios quizzes publicados |
| `POST /api/my/quizzes` | Autenticado | Cria quiz próprio |
| `GET /api/my/quizzes/{id}` | Proprietário | Consulta conteúdo de quiz próprio |
| `PUT /api/my/quizzes/{id}` | Proprietário | Atualiza quiz próprio |
| `DELETE /api/my/quizzes/{id}` | Proprietário | Arquiva quiz próprio |
| `GET /api/users/me/dashboard` | Autenticado | Resumo de tentativas, acertos, quizzes, favoritos e XP |
| `GET /api/users/me/insights` | Autenticado | Acertos por categoria, atividade recente e sugestões de quizzes |
| `GET /api/users/me/review` | Autenticado | Questões erradas que ainda não foram corrigidas na revisão |
| `POST /api/users/me/review/{questionId}/answer` | Autenticado | Registra uma resposta de revisão; revisões não concedem XP |
| `GET /api/daily-challenge` | Autenticado | Quiz do dia, estado de conclusão, sequência e bônus disponível |
| `GET /api/users/me` | Autenticado | Perfil e progresso detalhados, incluindo a foto em data URL |
| `PUT /api/users/me/profile` | Autenticado | Atualiza nome/e-mail |
| `PUT /api/users/me/public-cover` | Autenticado | Define a capa do perfil público |
| `DELETE /api/users/me/public-cover` | Autenticado | Restaura a capa padrão do perfil público |
| `PUT /api/users/me/password` | Autenticado | Troca a senha e devolve token renovado |
| `PUT /api/users/me/cosmetics` | Autenticado | Equipa uma recompensa já desbloqueada |
| `GET /api/users/me/audit` | Autenticado | Eventos da própria conta |
| `GET /api/favorites/mine` | Autenticado | Lista IDs favoritos próprios |
| `POST /api/favorites/{quizId}` | Autenticado | Adiciona favorito |
| `DELETE /api/favorites/{quizId}` | Autenticado | Remove favorito |
| `GET /api/public/users/{userId}` | Público | Perfil público, redes sociais, recompensas e quizzes do autor |
| `POST /api/reports` | Autenticado | Denuncia um quiz ou jogador |
| `GET /api/admin/reports?status=OPEN&type=ALL&page=0&size=50&search=` | ADMIN | Lista denúncias com filtros e paginação |
| `GET /api/admin/reports/summary` | ADMIN | Contadores de denúncias no painel administrativo |
| `PATCH /api/admin/reports/{id}` | ADMIN | Resolve ou descarta uma denúncia |
| `GET /api/notifications` | Autenticado | Lista comunicados e a quantidade não lida da conta |
| `POST /api/notifications/{notificationId}/read` | Autenticado | Marca um comunicado como lido |
| `POST /api/admin/notifications` | ADMIN | Envia um comunicado global |
| `GET /api/admin/notifications` | ADMIN | Lista comunicados enviados |
| `DELETE /api/admin/notifications/{notificationId}` | ADMIN | Remove um comunicado |
| `GET /api/settings/quiz-cover` | Público | Retorna a capa padrão dos cards de quiz |
| `PUT /api/admin/settings/quiz-cover` | ADMIN | Altera a capa padrão dos cards de quiz |
| `/api/admin/quizzes` | ADMIN | Lista, consulta, cria, edita e arquiva quizzes globais |
| `GET /api/admin/dashboard` | ADMIN | Indicadores globais e primeira página de cada lista administrativa |
| `GET /api/admin/records/{section}?page=0&size=25` | ADMIN | Páginas de `users`, `favorites`, `quizzes`, `attempts`, `reels` ou `audit`; tamanho máximo 100 |
| `GET /api/admin/audit?page=0&size=25` | ADMIN | Página dos eventos de auditoria com identificação do ator; tamanho máximo 100 |
| `GET /api/admin/attempts/{id}` | ADMIN | Tentativa e respostas detalhadas |
| `POST /api/reels/sessions` | Autenticado | Abre uma sequência para 1–10 categorias selecionadas |
| `POST /api/reels/sessions/{id}/next` | Dono da sessão | Entrega uma pergunta sem gabarito e evita repetição até esgotar as selecionadas |
| `POST /api/reels/sessions/{id}/answers` | Dono da sessão | Corrige, registra a resposta, atualiza combo/XP e libera a próxima |
| `POST /api/reels/sessions/{id}/finish` | Dono da sessão | Finaliza a sessão e devolve o resumo salvo |
| `GET /api/admin/reels/sessions/{id}` | ADMIN | Consulta respostas, combo e XP de uma sessão Reel |

As rotas de denúncia administrativa e de quiz global são protegidas para o cargo `ADMIN`. Uma denúncia nova é criada pelo próprio usuário autenticado e uma mesma conta não pode manter duas denúncias abertas para o mesmo alvo. Rotas de revisão, insights e desafio diário também exigem login; o backend calcula a pontuação e concede o bônus diário uma única vez por pessoa e data.

## OpenAPI e documentação técnica

O projeto usa `springdoc-openapi-starter-webmvc-ui` 2.8.8 para Spring Boot 3.4.x. As anotações `@Tag`, `@Operation` e `@SecurityRequirement` organizam os recursos e indicam quando a API espera Bearer JWT. A biblioteca publica Swagger UI em `/swagger-ui.html` e os formatos OpenAPI JSON/YAML em `/v3/api-docs` e `/v3/api-docs.yaml`.

O manual HTML em `src/main/resources/static/docs/index.html` explica arquitetura MVC, componentes React, classes e responsabilidades, tabelas SQLite, regras de XP, autenticação, cargos, configuração, comandos locais e endpoints. Ele é servido em `/docs/` e também pode ser aberto como arquivo no repositório.

## Painel administrativo e privacidade

O painel agrega indicadores globais de contas, quizzes, favoritos, tentativas, experiência e auditoria. As tabelas administrativas são paginadas com 25 registros por página; a API aceita tamanhos até 100. Isso permite ao administrador percorrer todas as contas (nome, e-mail, cargo, criação, nível, XP, itens equipados e contagens), quizzes publicados/arquivados, favoritos, tentativas e eventos de auditoria sem enviar todo o banco em uma única resposta. Um administrador também pode consultar perguntas, alternativas e explicações de qualquer quiz e abrir as respostas registradas de cada tentativa. Hashes de senha, segredos e tokens não são enviados ao painel.

O painel também agrega as sessões Reel de todas as contas e permite abrir as respostas de cada sequência. Usuários comuns consultam apenas estatísticas das próprias sessões.

Usuários comuns só consultam seu próprio perfil, favoritos, histórico e eventos de auditoria. O isolamento é aplicado no backend a partir da identidade do token; esconder botões na interface não é usado como controle de acesso.

## Auditoria

São registrados eventos de criação de conta, login, atualização de perfil/senha, equipamento de recompensa, favoritos, criação/edição/arquivamento de quizzes e início/conclusão de tentativas. O log guarda o ator e o recurso relacionado, limita detalhes a 500 caracteres e não inclui valores de senha. Usuários acessam `GET /api/users/me/audit`; administradores acessam a visão global no painel ou em `GET /api/admin/audit`.

## XP e recompensas

Uma tentativa concluída por usuário autenticado rende `10 XP + 2 XP` por resposta correta. Tentativas anônimas são gravadas, mas não recebem XP. Cada 100 XP avança um nível, começando no nível 1 e chegando ao nível 75. Recompensas equipadas aparecem no perfil, no menu da conta e junto ao nome do jogador no Top 100:

| Nível | Item |
| ---: | --- |
| 1 | Borda de estudante |
| 5 | Fonte folha |
| 10 | Borda bronze |
| 15 | Fonte oceano |
| 20 | Borda prata |
| 25 | Fonte violeta |
| 30 | Borda dourada |
| 35 | Fonte carmesim |
| 40 | Borda rubi |
| 45 | Fonte dourada |
| 50 | Borda obsidiana |
| 55 | Fonte gelo |
| 60 | Borda diamante |
| 65 | Fonte esmeralda |
| 70 | Borda neon |
| 75 | Borda lendária MAX |

Ao concluir o desafio diário, o usuário recebe mais 20 XP, além do XP normal da tentativa. O quiz do dia é o mesmo para todas as contas e permanece atribuído à data; a sequência atual conta conclusões em dias consecutivos e a sequência máxima fica disponível no desafio.

No Reel, cada acerto rende 3 XP e aumenta o combo; a cada cinco acertos consecutivos há mais 2 XP por resposta, com bônus limitado a 10 XP. Uma resposta errada rende 1 XP de participação e zera o combo. O servidor calcula o gabarito e os pontos. Cada resposta e seu evento de XP são gravados no banco ao confirmar, sem esperar a saída. O botão de encerrar pede confirmação e mostra o resumo final. É necessário entrar na conta para iniciar, pois o XP e o histórico pertencem ao usuário.

## Integração com o frontend

No desenvolvimento local, o Vite encaminha `/api` para `http://localhost:8080` e o backend aceita chamadas da origem `http://localhost:5173`. Esses destinos podem ser ajustados sem alterar o código: `VITE_API_PROXY_TARGET` define o destino do proxy Vite e `QUIZ_CORS_ALLOWED_ORIGINS` define as origens permitidas pelo backend, separadas por vírgulas. Para um frontend hospedado separadamente, `VITE_API_BASE_URL` define a origem absoluta da API no build; nesse cenário, configure também a origem exata do frontend em `QUIZ_CORS_ALLOWED_ORIGINS` e use HTTPS. Veja [a configuração do frontend](../front-end/README.md#configuração-da-api).
