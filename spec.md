# Especificação de Produto e Técnica: Plataforma de Quiz (QuizApp)

Este documento descreve a visão geral, requisitos funcionais e não funcionais, arquitetura de software, modelo de dados e o roadmap de implementação para o desenvolvimento da aplicação de **Quiz**.

---

## 1. Visão Geral do Produto

### 1.1 Objetivo

Desenvolver uma plataforma web moderna, interativa e responsiva para criação, compartilhamento e realização de quizzes dinâmicos. A plataforma permite tanto o entretenimento casual quanto o aprendizado focado, com feedback imediato, métricas de desempenho e rankings competitivos.

### 1.2 Modos de Uso

1. **Modo Visitante (Sem Login):** Qualquer usuário pode jogar quizzes públicos, ver sua pontuação final e compartilhar o resultado.
2. **Modo Usuário Cadastrado:** Permite salvar histórico de tentativas, acumular pontos no ranking global, favoritar quizzes e criar seus próprios questionários.
3. **Modo Criador/Administrador:** Ferramentas para criação, edição, categorização e acompanhamento de métricas das perguntas e quizzes.

---

## 2. Requisitos do Sistema

### 2.1 Requisitos Funcionais (RF)

| ID | Nome | Descrição | Prioridade |
| --- | --- | --- | --- |

| **RF-02** | **Exploração & Filtros** | Listagem de quizzes com busca por título, filtragem por categoria, tags e nível de dificuldade (Fácil, Médio, Difícil). | Essencial (MVP) |

| **RF-03** | **Execução de Quiz (Gameplay)** | Interface imersiva com exibição sequencial de perguntas, cronômetro por pergunta, seleção de alternativas e barra de progresso. | Essencial (MVP) |
| **RF-04** | **Validação Segura no Servidor** | As respostas corretas não devem ser expostas no payload inicial do cliente; a pontuação deve ser calculada e validada no backend. | Essencial (MVP) |
| **RF-05** | **Tela de Resultados & Análise** | Exibição de pontuação final, percentual de acerto, tempo gasto, respostas corretas vs. selecionadas e explicações/justificativas. | Essencial (MVP) |
| **RF-06** | **Sistema de Pontuação Dinâmica** | Pontuação base por acerto somada a bônus de velocidade (tempo restante no cronômetro). | Importante |
| **RF-07** | **Criador de Quizzes (Quiz Studio)** | Interface intuitiva para criar quizzes com título, descrição, capa, tempo limite e adição dinâmica de perguntas com 2 a 5 alternativas. | Importante |
| **RF-08** | **Rankings & Leaderboards** | Placar de líderes por quiz e ranking global com os usuários mais bem pontuados. | Desejável |
| **RF-09** | **Tipos Variados de Perguntas** | Suporte a Múltipla Escolha (1 correta), Múltipla Seleção (várias corretas) e Verdadeiro ou Falso. | Desejável |
| **RF-10** | **Histórico do Jogador** | Dashboard do usuário com histórico de quizzes concluídos e estatísticas de evolução. | Desejável |

---

### 2.2 Requisitos Não Funcionais (RNF)

- **RNF-01 (Performance):** Tempo de carregamento inicial (LCP) inferior a 1.5s em redes 4G; transições entre perguntas sem engasgos (< 100ms).
- **RNF-02 (Responsividade & Mobile-First):** Layout adaptável para smartphones, tablets e desktops. Controles táteis otimizados.
- **RNF-03 (Segurança):**
  - Proteção contra trapaças (anti-cheat): respostas e gabaritos mantidos no servidor.
  - Sanitização de inputs para prevenir XSS e injeção de código.
  - Rate limiting nas rotas de submissão de respostas.
- **RNF-04 (Acessibilidade):** Conformidade com WCAG 2.1 AA (contraste adequado, navegação por teclado e suporte a leitores de tela).
- **RNF-05 (Manutenibilidade & Tipagem):** Código 100% tipado com TypeScript e padrões modulares bem definidos.

---

## 3. Arquitetura e Stack Recomendada

```
+-----------------------------------------------------------+
|                   Frontend (React)              |
|   - Tailwind CSS + Shadcn UI 
|     
|   - Lucide React (Ícones) / Framer Motion (Animações)     |
+-----------------------------+-----------------------------+
                              |
                     REST API / Server Actions
                              |
+-----------------------------v-----------------------------+
|               Backend (Spring boot)             |
|       
+-----------------------------+-----------------------------+
                              |
+-----------------------------v-----------------------------+
|                       Banco de Dados                      |
|   - SQLite (Ambiente local / Desenvolvimento ágil)        |
|   |
+-----------------------------------------------------------+
```

---

## 4. Modelo de Dados (Entidades)

```mermaid
erDiagram
    USER ||--o{ QUIZ : creates
    USER ||--o{ QUIZ_ATTEMPT : plays
    CATEGORY ||--o{ QUIZ : categorizes
    QUIZ ||--|{ QUESTION : contains
    QUESTION ||--|{ OPTION : has
    QUIZ_ATTEMPT ||--|{ ATTEMPT_ANSWER : records
    QUESTION ||--o{ ATTEMPT_ANSWER : evaluated_in
    OPTION ||--o{ ATTEMPT_ANSWER : selected

    USER {
        string id PK
        string name
        string email UK
        string password_hash
        string avatar_url
        datetime created_at
    }

    CATEGORY {
        string id PK
        string name UK
        string slug UK
        string icon
    }

    QUIZ {
        string id PK
        string title
        string slug UK
        string description
        string cover_image
        string difficulty "EASY | MEDIUM | HARD"
        int time_per_question "em segundos"
        boolean is_published
        string author_id FK
        string category_id FK
        datetime created_at
    }

    QUESTION {
        string id PK
        string quiz_id FK
        string text
        string explanation
        string image_url
        int order_index
        int points "default: 100"
    }

    OPTION {
        string id PK
        string question_id FK
        string text
        boolean is_correct
        int order_index
    }

    QUIZ_ATTEMPT {
        string id PK
        string quiz_id FK
        string user_id FK "nullable para guests"
        int total_score
        int correct_count
        int total_questions
        int time_spent_seconds
        datetime started_at
        datetime finished_at
    }

    ATTEMPT_ANSWER {
        string id PK
        string attempt_id FK
        string question_id FK
        string selected_option_id FK
        boolean is_correct
        int points_awarded
        int time_taken_seconds
    }
```

---

## 5. Estrutura de Rotas e Endpoints da API

### 5.1 Endpoints Principais (REST)

#### Quizzes & Categorias

- `GET /api/categories` - Lista categorias disponíveis.
- `GET /api/quizzes` - Lista quizzes públicos com suporte a paginação e filtros (`?category=...&difficulty=...&search=...`).
- `GET /api/quizzes/[id]` - Detalhes do quiz (metadados e contagem de questões, sem expor gabaritos).
- `POST /api/quizzes` - Criação de novo quiz (Requer autenticação).
- `PUT /api/quizzes/[id]` - Edição de quiz existente.
- `DELETE /api/quizzes/[id]` - Exclusão de quiz.

#### Gameplay & Avaliação

- `POST /api/attempts/start`
  - Inicia uma tentativa de quiz.
  - **Payload:** `{ quizId: string }`
  - **Retorno:** `{ attemptId: string, questions: [{ id, text, options: [{ id, text }] }] }` (omitindo `is_correct`).
- `POST /api/attempts/[attemptId]/submit`
  - Submete as respostas completas ou pergunta a pergunta.
  - **Payload:** `{ answers: [{ questionId: string, selectedOptionId: string, timeTaken: number }] }`
  - **Retorno:** Resumo com pontuação final, ranking obtido e gabarito com explicações.
- `GET /api/quizzes/[id]/leaderboard` - Ranking dos melhores desempenhos do quiz.

---

## 6. Fluxo de Experiência do Usuário (UX/UI)

```mermaid
flowchart TD
    A[Tela Inicial / Explorar] --> B[Selecionar Categoria / Quiz]
    B --> C[Tela de Visão Geral do Quiz\n- Quantidade de perguntas\n- Tempo estimado\n- Nível de dificuldade]
    C --> D[Iniciar Quiz]
    D --> E[Tela de Pergunta / Gameplay\n- Cronômetro ativo\n- Barra de progresso\n- Alternativas selecionáveis]
    E -->|Tempo acaba ou responde| F{Última pergunta?}
    F -- Não --> E
    F -- Sim --> G[Finalização & Cálculo no Servidor]
    G --> H[Tela de Resultados\n- Pontuação final com medalha/badge\n- Resumo de acertos/erros\n- Detalhamento de cada questão\n- Botão de Repetir / Compartilhar]
    H --> I[Leaderboard / Ranking]
```

### 6.1 Principais Telas da Aplicação

1. **Home / Catálogo:** Destaques, quizzes populares, filtro por categoria e barra de pesquisa rápida.
2. **Quiz Play:** Modo foco (distraction-free), transições suaves de perguntas, feedback sonoro e visual opcional.
3. **Scorecard (Resultado):** Gráfico de desempenho, breakdown de tempo por questão e gabarito comentado.
4. **Creator Studio:** Formulário dinâmico com drag-and-drop para reordenar perguntas, preenchimento de alternativas e preview em tempo real.

---
