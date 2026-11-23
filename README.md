# Quizly

Plataforma de quizzes e aprendizagem com API Java 17/Spring Boot e interface React. O backend usa **MySQL 8.0.16 ou superior** como banco principal. A estrutura completa e seus índices estão em [`backend/src/main/resources/schema-mysql.sql`](backend/src/main/resources/schema-mysql.sql).

## Banco de dados local

O backend carrega a configuração local de `backend/.env` (arquivo ignorado pelo Git) e se conecta a `localhost:3306`, ao banco `quizly` e ao usuário `root`. `createDatabaseIfNotExist=true` solicita ao Connector/J que crie o banco se ele ainda não existir; a conta precisa ter permissão para isso. Mantenha as credenciais nesse arquivo local, fora do repositório.

```powershell
cd backend
$env:MYSQL_USERNAME = 'root'
$env:MYSQL_PASSWORD = Read-Host 'Senha do MySQL'
..\.tools\apache-maven-3.10.0\bin\mvn.cmd spring-boot:run
```

As variáveis definidas no terminal substituem os valores de `backend/.env` para aquela execução.

Também é possível substituir a URL com `MYSQL_JDBC_URL`. Na primeira inicialização, a aplicação cria as tabelas MySQL. Se encontrar `backend/data/quizly.db`, tenta importar os registros uma única vez; `QUIZ_LEGACY_DB_PATH` permite indicar outro arquivo SQLite. A importação só é marcada como concluída depois de terminar, para permitir nova tentativa após falha. O arquivo SQLite original não é apagado.

Variáveis principais: `MYSQL_JDBC_URL`, `MYSQL_USERNAME`, `MYSQL_PASSWORD`, `QUIZ_LEGACY_DB_PATH` e `QUIZ_JWT_SECRET`. A API atende em `http://localhost:8080`. Consulte o [manual do backend](backend/README.md) e o [guia do frontend](front-end/README.md).

## Modelo relacional — mapa textual

O diagrama abaixo resume os domínios e os vínculos centrais. A lista textual descreve todas as 35 tabelas. `PK` indica chave primária, `FK` chave estrangeira; nas tabelas de associação, a chave primária composta também impede vínculos duplicados.

![Diagrama do modelo relacional Quizly](docs/modelo-relacional-mysql.svg)

### Contas, conteúdo e tentativas

- `users` (PK `id`, e-mail único) guarda conta, cargo, XP, nível derivado, itens e perfil público. Uma conta pode criar `quizzes` (`author_id` → `users.id`); ao excluir o autor, o quiz permanece e a autoria fica nula.
- `quizzes` (PK `id`) contém metadados, publicação, aprovação e capa. Um quiz possui muitas `questions` (`quiz_id` → `quizzes.id`, exclusão em cascata); cada questão possui muitas `options` (`question_id` → `questions.id`, cascata).
- `quiz_attempts` associa um quiz (`quiz_id` → `quizzes.id`), opcionalmente um jogador (`user_id` → `users.id`) e, se atribuído em turma, uma turma (`class_id` → `learning_classes.id`). Cada tentativa possui `attempt_answers` em cascata. As respostas guardam cópias do enunciado, gabarito e explicação para manter o resultado histórico.
- `user_favorites` liga jogadores a quizzes (N:N, ambas FKs com cascata). `review_answers` guarda respostas usadas na revisão vinculadas ao jogador; a pergunta e o quiz são referências históricas sem FK.
- `audit_logs` mantém eventos; a FK opcional `actor_id` é anulada se a conta for removida. `app_metadata` é um armazenamento de chave/valor técnico sem relação com outras tabelas.

### Turmas e acompanhamento pedagógico

- `learning_classes` pertence a um professor (`owner_id` → `users.id`) e possui código de acesso único. `class_members` liga alunos e turmas (N:N). `class_quizzes` liga turmas a quizzes (N:N). `quiz_attempts.class_id` identifica a turma em que a avaliação ocorreu.
- `diagnostic_sessions` pertence a um jogador. `diagnostic_session_questions` associa questões à sessão (N:N com snapshot do quiz); `diagnostic_answers` depende da chave composta da associação e é excluída junto com ela.
- `daily_challenge_assignments` define o quiz de cada data. `daily_challenge_completions` registra a conclusão por jogador e dia, e referencia a tentativa que a comprovou.

### Reel, XP e temporadas

- `reel_sessions` pertence a um jogador e contém modo/placar. `reel_session_categories` guarda categorias escolhidas (N:N por sessão); `reel_answers` guarda o histórico de respostas ligado à sessão.
- `experience_events` associa XP ao jogador e opcionalmente a uma sessão Reel. A unicidade de `(event_type, source_id)` evita duplicar concessões para a mesma origem.
- `leaderboard_seasons` guarda cada temporada. `leaderboard_season_players` guarda o retrato de cada jogador e sua colocação na temporada; `user_id` é intencionalmente um snapshot sem FK para preservar histórico mesmo que a conta seja removida.

### Salas, fórum e moderação

- `group_rooms` pertence a um anfitrião (`host_user_id` → `users.id`) e define quizzes/categorias em JSON. `group_room_players` liga usuários às salas (N:N), com posição única por sala. `group_room_questions` registra a sequência e resposta; quem respondeu é uma FK opcional de jogador. `group_room_switch_requests` liga sala, solicitante e alvo, todos com FKs. `group_room_events` vincula avisos à sala e mantém o nome do jogador como snapshot para exibir ativações de habilidades a todos. `group_room_messages` persiste o chat com FKs para sala e autor; a API só permite ler/enviar para quem participa da sala.
- `forum_posts` pertence a um autor (`author_id` → `users.id`). `content_reports` guarda denúncias de quiz, jogador ou postagem em referência polimórfica (`target_type` + `target_id`, sem FK única); `target_author_id` e `reporter_id` são referências históricas sem FK. O revisor tem FK opcional. Uma coluna gerada e índice único impedem denúncias abertas duplicadas pelo mesmo usuário para o mesmo alvo.
- `system_notifications` guarda comunicados globais com criador opcional. `user_notification_reads` associa usuários e comunicados (N:N) e registra a leitura.
- `schema_migrations` registra versão e descrição do schema.

### Catálogo completo

`schema_migrations`, `users`, `quizzes`, `questions`, `options`, `learning_classes`, `quiz_attempts`, `attempt_answers`, `app_metadata`, `user_favorites`, `audit_logs`, `reel_sessions`, `reel_session_categories`, `reel_answers`, `experience_events`, `content_reports`, `system_notifications`, `user_notification_reads`, `review_answers`, `daily_challenge_completions`, `daily_challenge_assignments`, `class_members`, `class_quizzes`, `diagnostic_sessions`, `diagnostic_session_questions`, `diagnostic_answers`, `leaderboard_seasons`, `leaderboard_season_players`, `group_rooms`, `group_room_players`, `group_room_questions`, `group_room_switch_requests`, `group_room_events`, `group_room_messages` e `forum_posts`.

## Verificação local

O código e o schema foram revisados, mas o banco MySQL do endereço configurado não pôde ser criado ou validado neste ambiente porque não havia serviço escutando na porta `3306`. Com o MySQL ativo e a senha configurada, a inicialização da API cria o banco e as tabelas; a conexão real e a importação ainda precisam ser confirmadas nessa máquina.
