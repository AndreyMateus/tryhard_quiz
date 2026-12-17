# TryhardQuiz

## Como executar o projeto

### Requisitos

- Java 17.
- MySQL 8.0.16 ou superior em execução.
- Node.js 18 ou superior e npm.
- No Windows, o repositório inclui Maven em `.tools`.

### 1. Configurar e iniciar o backend

O MySQL precisa estar em execução. Configure host, porta, usuário e senha em `backend/.env` quando não forem os padrões locais. Sem esse arquivo, o backend tenta conectar em `localhost:3306` como `root`, usando senha vazia e o banco `tryhardquiz`; a conta precisa ter permissão para criar esse banco se ele ainda não existir. Consulte o [guia do backend](backend/README.md#configuração-do-env) para ver as variáveis disponíveis.

No primeiro terminal, a partir da pasta raiz do projeto, execute:

```powershell
cd backend
..\.tools\apache-maven-3.10.0\bin\mvn.cmd spring-boot:run
```

Aguarde a inicialização da API. Por padrão, o backend fica disponível em `http://localhost:8081`.

### Banco de dados: criação das tabelas e carga inicial

O repositório já inclui o script [schema-mysql.sql](backend/src/main/resources/schema-mysql.sql). Ao iniciar, o backend aplica esse schema automaticamente ao MySQL; as tabelas usam criação idempotente (`CREATE TABLE IF NOT EXISTS`). Não é necessário executar uma migration separada no fluxo normal. A conta configurada precisa conseguir criar o banco `tryhardquiz` (ou o nome definido em `MYSQL_DATABASE`). A URL JDBC usa `createDatabaseIfNotExist=true`, então a aplicação cria o banco configurado ao conectar ao MySQL quando ele ainda não existir e a conta tiver essa permissão.

O backend também aplica [seed-institution-quizzes.sql](backend/src/main/resources/seed-institution-quizzes.sql) na inicialização. Esse script insere, de forma idempotente, quizzes sobre Instituto Cyrela, Instituto BAT Brasil, Recode e geografia do Brasil.

Se precisar preparar o banco manualmente, crie o banco `tryhardquiz` e, dentro da pasta `backend`, execute os scripts nesta ordem:

```powershell
mysql -h localhost -P 3306 -u SEU_USUARIO -p tryhardquiz < src/main/resources/schema-mysql.sql
mysql -h localhost -P 3306 -u SEU_USUARIO -p tryhardquiz < src/main/resources/seed-institution-quizzes.sql
```

### 2. Instalar e iniciar o frontend

Abra um segundo terminal na pasta raiz do projeto e execute:

```powershell
cd front-end
npm ci
npm run dev
```

Abra o endereço mostrado pelo Vite, normalmente `http://localhost:5173`. Durante o desenvolvimento, o frontend encaminha as chamadas da API para o backend em `http://localhost:8081`; mantenha os dois servidores em execução.

## Sobre o projeto

O TryhardQuiz é uma plataforma web de quizzes e aprendizagem gamificada. Seu objetivo é ajudar pessoas a estudar por meio de questionários, acompanhar o próprio progresso e aprender em atividades individuais ou em grupo. Professores também podem organizar quizzes para suas turmas e acompanhar resultados.

## Funcionalidades

- **Estudo e prática:** catálogo de quizzes, criação de questionários, trilhas, Reel, desafios e revisão de respostas.
- **Progresso:** estatísticas, recomendações, diagnóstico de aprendizagem, XP, conquistas e rankings.
- **Jogos em grupo:** salas por convite para partidas cooperativas, duelos, equipes e modo Todos x Todos.
- **Turmas:** atribuição de quizzes e acompanhamento do desempenho dos alunos.
- **Comunidade e perfis:** perfis públicos, favoritos, fórum e compartilhamento de resultados.
- **Administração:** gestão de quizzes, categorias, contas, denúncias e funcionamento da plataforma.

## Tecnologias

- **Frontend:** React, TypeScript e Vite.
- **Backend:** Java 17, Spring Boot e API REST.
- **Banco de dados:** MySQL.

## Mais informações

- [Guia do backend](backend/README.md)
- [Guia do frontend](front-end/README.md)
- [Especificação do projeto](spec.md)
- [Diagrama do banco de dados](docs/modelo-relacional-mysql.svg)
