# TryhardQuiz

O TryhardQuiz é uma plataforma web de quizzes e aprendizagem gamificada. Jogadores praticam por matéria, acompanham a evolução e competem em modos individuais ou em grupo. Professores organizam atividades para turmas; administradores gerenciam conteúdo, contas, temporadas, denúncias e a operação da aplicação.

Este README resume o produto e as funcionalidades presentes no código. A especificação em [spec.md](spec.md) também registra visão e requisitos, inclusive itens de roadmap; a presença de um item na especificação não significa que já esteja implementado. [melhorias.md](melhorias.md) registra revisões técnicas e recomendações.

## Funcionalidades

### Jogadores

- Explorar quizzes publicados por busca, categoria e dificuldade; consultar os mais acessados, favoritar e criar ou editar quizzes próprios.
- Responder quizzes tradicionais com cronômetro, progresso, resultado e revisão comentada. A pontuação e a validação das respostas são feitas no backend.
- Jogar em sequência no **Reel**, praticar com reforço adaptativo no **TryHard Reel**, sobreviver com três vidas e dificuldade crescente, ou enfrentar o **Boss Quiz** de 20 questões difíceis, com mínimo de 16 acertos para vencer.
- Montar uma **Trilha de Quizzes** selecionando quizzes para responder em sequência.
- Fazer um **Diagnóstico** sem nota, XP ou efeito no ranking. O relatório separa conhecimentos consolidados, parciais e lacunas, recomenda conteúdos e sugere um nível inicial.
- Consultar o **Mapa de domínio** por matéria e assuntos que precisam de reforço; acompanhar a **Árvore de progressão** com etapas de iniciante, intermediário, avançado e especialista.
- Acompanhar atividade, precisão e recomendações, revisar erros, concluir o desafio diário e manter uma sequência de estudos.
- Acumular XP, subir de nível, desbloquear recompensas cosméticas e acompanhar o Top 100 de combos por temporada e Top Quizzes, com os quizzes mais acessados.
- Manter perfil público com estatísticas, conquistas, matérias dominadas, trilhas concluídas, evolução de aprendizagem, quizzes publicados e histórico competitivo do Reel.
- Baixar ou compartilhar em PDF o resultado de um quiz; publicar no fórum, responder comentários e denunciar conteúdo.

### Grupos de aprendizagem

- Criar salas e convidar participantes por código para atividades cooperativas, duelos jogador contra jogador ou disputas entre equipes.
- Jogar quizzes, trilhas, Reel ou TryHard Reel em turnos; acompanhar placar e feedback compartilhados.
- Conversar pelo chat da sala, ativar manualmente o **Anjo da Guarda** uma vez por partida e solicitar uma única troca de lugar por jogador.

### Professores

O Modo professor está disponível para contas autenticadas que criam ou participam de turmas; não é um cargo de autenticação separado. O professor pode criar uma turma, compartilhar código de acesso, atribuir quizzes, acompanhar resultados por aluno e matéria, comparar evolução e consultar questões com mais erros. O painel também sinaliza mudanças observáveis de participação (atividade recente, quizzes concluídos e avaliações abandonadas). Esses sinais orientam acompanhamento; não são uma previsão definitiva de evasão. Trilhas podem ser organizadas para impressão presencial, com opção de incluir gabarito.

### Administradores

- Navegar pelo painel lateral recolhível, consultar indicadores e tabelas paginadas, pesquisar jogadores e revisar tentativas, sessões Reel e auditoria.
- Editar dados do jogador, nível, foto de perfil, capa pública, biografia, redes sociais e itens cosméticos.
- Gerenciar quizzes e categorias; ativar aprovação administrativa de novos quizzes, aprovar ou rejeitar envios.
- Revisar denúncias de quizzes, jogadores e postagens; publicar notificações globais e configurar a capa padrão dos quizzes.
- Consultar domínio de conhecimento e árvore de progressão de um jogador.
- Reiniciar Top Quizzes ou encerrar a temporada do Top 100 de jogadores. Temporadas encerradas permanecem disponíveis no histórico.
- Acompanhar disponibilidade, tempo de resposta, requisições, erros, exceções, uso de heap e sessões ativas no painel de monitoramento.

## Arquitetura

- **Frontend:** React 18, TypeScript 5 e Vite 6. A interface usa Tailwind CSS, estilos e tokens próprios, Lucide React para ícones e Recharts para gráficos.
- **Backend:** Java 17, Spring Boot 3.4, Spring MVC, Spring Security, validação, JDBC/JdbcTemplate, Micrometer e Actuator.
- **Banco principal:** MySQL 8.0.16 ou superior. O schema está em [backend/src/main/resources/schema-mysql.sql](backend/src/main/resources/schema-mysql.sql). Existe importador opcional de um banco SQLite legado.
- **Comunicação:** API REST com token Bearer. As permissões são verificadas no backend; os perfis técnicos são USER e ADMIN. O Modo professor é um conjunto de recursos com autorização por turma.

## Execução local

Requisitos: Java 17, MySQL 8.0.16 ou superior, Node.js 18+ e npm. Configure `backend/.env` com as credenciais e demais variáveis descritas no [README do backend](backend/README.md#configuração-do-env). O arquivo contém segredos locais e não deve ser versionado.

No primeiro terminal, inicie o backend a partir da pasta `backend`:

    ..\.tools\apache-maven-3.10.0\bin\mvn.cmd spring-boot:run

No segundo terminal, inicie o frontend a partir da raiz:

    cd front-end
    npm ci
    npm run dev

Abra o endereço informado pelo Vite, normalmente `http://localhost:5173`. A API local usa `http://localhost:8081` por padrão; a variável `SERVER_PORT` permite alterar a porta.

## Documentação e guias

- [Documentação técnica e guia de usabilidade do projeto](http://localhost:8081/docs/) — disponível com o backend em execução.
- [Swagger UI da API](http://localhost:8081/swagger-ui/index.html) e [especificação OpenAPI em JSON](http://localhost:8081/v3/api-docs).
- [Guia do frontend](front-end/README.md) — execução, bibliotecas, design system e estrutura da interface.
- [Guia do backend](backend/README.md) — configuração, execução, segurança, banco e catálogo de rotas.

## Estrutura do repositório

    front-end/   interface React, TypeScript e estilos
    backend/     API Spring Boot, schema MySQL e documentação web
    docs/        diagrama do modelo relacional
    spec.md      especificação de produto e técnica
    melhorias.md registro de revisão técnica e backlog

## Modelo relacional — mapa textual

O diagrama resume os domínios e vínculos centrais. A lista textual descreve as 37 tabelas do schema MySQL atual. PK indica chave primária e FK, chave estrangeira; tabelas de associação usam chaves compostas para impedir vínculos duplicados.

![Diagrama do modelo relacional TryhardQuiz](docs/modelo-relacional-mysql.svg)

### Contas, conteúdo e tentativas

- `users` (PK `id`, e-mail único) guarda conta, cargo, XP, nível derivado, itens e perfil público. Uma conta pode criar `quizzes` (`author_id` → `users.id`); ao excluir o autor, o quiz permanece e a autoria fica nula.
- `quizzes` (PK `id`) contém metadados, publicação, aprovação e capa. Um quiz possui muitas `questions` (`quiz_id` → `quizzes.id`, exclusão em cascata); cada questão possui muitas `options` (`question_id` → `questions.id`, cascata).
- `quiz_categories` (PK `id`, nome único) contém categorias administradas e sua disponibilidade para novos cadastros. `quizzes.category` armazena o nome como snapshot textual, sem FK; renomear uma categoria atualiza quizzes associados e desativá-la preserva conteúdos existentes.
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
- `forum_posts` pertence a um autor (`author_id` → `users.id`). `forum_comments` liga cada comentário à postagem (`post_id` → `forum_posts.id`) e permite resposta encadeada por autorreferência opcional (`parent_comment_id` → `forum_comments.id`); postagens, autores e comentários pais são excluídos em cascata.
- `content_reports` guarda denúncias de quiz, jogador ou postagem em referência polimórfica (`target_type` + `target_id`, sem FK única); `target_author_id` e `reporter_id` são referências históricas sem FK. O revisor tem FK opcional. Uma coluna gerada e índice único impedem denúncias abertas duplicadas pelo mesmo usuário para o mesmo alvo.
- `system_notifications` guarda comunicados globais com criador opcional. `user_notification_reads` associa usuários e comunicados (N:N) e registra a leitura.
- `schema_migrations` registra versão e descrição do schema.

### Catálogo completo

`schema_migrations`, `users`, `quizzes`, `questions`, `options`, `quiz_categories`, `learning_classes`, `quiz_attempts`, `attempt_answers`, `app_metadata`, `user_favorites`, `audit_logs`, `reel_sessions`, `reel_session_categories`, `reel_answers`, `experience_events`, `content_reports`, `system_notifications`, `user_notification_reads`, `review_answers`, `daily_challenge_completions`, `daily_challenge_assignments`, `class_members`, `class_quizzes`, `diagnostic_sessions`, `diagnostic_session_questions`, `diagnostic_answers`, `leaderboard_seasons`, `leaderboard_season_players`, `group_rooms`, `group_room_players`, `group_room_questions`, `group_room_switch_requests`, `group_room_events`, `group_room_messages`, `forum_posts` e `forum_comments`.

Consulte o schema versionado para definições de colunas, índices, chaves e restrições: [schema-mysql.sql](backend/src/main/resources/schema-mysql.sql).
