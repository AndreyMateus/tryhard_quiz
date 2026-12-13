# Melhorias e pendências do TryhardQuiz

Revisão atualizada em 17/11/2026. O código foi conferido no backend, frontend, banco SQLite, configuração e documentação.

## Melhorias executadas nesta revisão

1. **Proteção das respostas do Reel.** `/api/reels/sessions/{id}/next` não envia explicação antes da resposta. A explicação continua no feedback após o envio.
2. **Propriedade das tentativas.** O backend compara o usuário autenticado com o dono da tentativa antes de corrigir ou conceder XP. Tentativas iniciadas sem conta continuam permitindo envio anônimo.
3. **Segredo JWT e erros.** O backend não tem chave de fábrica e falha ao iniciar sem `QUIZ_JWT_SECRET` de pelo menos 32 bytes. Erros inesperados retornam mensagem genérica; detalhes ficam nos logs.
4. **Limites por IP configuráveis.** Login: 12/min; cadastro: 20/h; início de tentativa: 30/min; envio tradicional: 60/min. Valores podem ser ajustados por variáveis `QUIZ_RATE_LIMIT_*`. Respostas Reel continuam sem limite de sessão. O README informa que o contador é local à instância.
5. **Testes de regressão.** Há seis testes backend cobrindo vazamento do Reel, propriedade da tentativa, limites de requisição e migração/seed repetidos.
6. **Configuração por ambiente.** `QUIZ_CORS_ALLOWED_ORIGINS`, `VITE_API_PROXY_TARGET` e `VITE_API_BASE_URL` permitem mudar origens e destino da API. Os exemplos estão nos dois READMEs e em `front-end/.env.example`.
7. **Paginação do painel admin.** Contas, favoritos, quizzes, tentativas, sessões Reel e auditoria são carregados em páginas de 25 linhas; a API permite até 100. Os contadores continuam globais e todas as páginas podem ser percorridas.
8. **Persistência SQLite.** `schema_migrations` registra o baseline numerado versão 1. O README explica como fazer backup/restauração com a API parada. Há teste da migração e do seed em reinicialização.
9. **Ritmo acessível no Reel.** A pessoa pode pausar o avanço e avançar manualmente. `prefers-reduced-motion` inicia em modo manual e desativa as animações.
10. **Reel inteligente com foco em reforço.** O modo Reel detecta a categoria onde o usuário mais cometeu erros na sessão e prioriza novas perguntas dessa categoria para acelerar o aprendizado, exibindo alerta vermelho informativo.
11. **Gráficos e novos KPIs no Admin Dashboard.** Integração com Recharts trazendo gráfico diário de respostas e cadastros (últimos 7 dias), gráfico de assertividade (acertos vs erros) e cards com métricas de hoje (cadastros hoje, usuários ativos hoje, respostas hoje com acertos e erros).
12. **Padronização visual e elevação dos cards.** Cartões de quizzes ganharam elevação fluida no hover e borda sutil. Cartões de informação foram centralizados nos eixos X e Y e padronizados com fundo BRANCO, destaque LARANJA e texto PRETO de alto contraste.
13. **Separação MVC com UserRepository.** Extração de consultas SQL de usuários em `AuthController`, `UserController` e `QuizController` para a camada de persistência `UserRepository`.

## Verificações desta revisão

- `npm run build`: passou (TypeScript e Vite).
- `mvn clean verify`: passou com 5 testes, sem falhas.
- A migração foi exercitada em banco temporário de teste. Não iniciei a aplicação contra o banco local do projeto.
- Não foi feita auditoria manual com leitor de tela nem avaliação em aparelhos físicos.

## Pendências técnicas recomendadas

| Prioridade | Estado | Próximo trabalho |
| --- | --- | --- |
| Média | Parcial | Paginar também o catálogo público e o histórico pessoal. O painel administrativo já foi paginado, mas `/api/quizzes` e algumas consultas de histórico ainda retornam listas completas. |
| Média | Pendente | Mover consultas SQL restantes de controllers e serviços para repositories, completando a separação MVC de forma uniforme. |
| Média | Pendente | Avaliar sessão por cookie `HttpOnly`, `Secure` e `SameSite` com proteção CSRF. O token está em `localStorage`; uma troca sem desenhar CSRF e CORS poderia abrir outro problema. |
| Média | Parcial | Limites de requisição já são ajustáveis por ambiente, mas são mantidos em memória por processo. Para múltiplas instâncias, usar armazenamento compartilhado. |
| Média | Parcial | Convite ADMIN pode ser rotacionado alterando `QUIZ_ADMIN_REGISTRATION_CODE` e reiniciando o backend. Convites individuais, descartáveis e com validade só valem a pena se o fluxo operacional exigir. |
| Média | Pendente | Adotar URLs e histórico do navegador para as telas internas (roteamento). É uma mudança transversal à navegação e aos breadcrumbs. |
| Média | Dependente de serviço | Recuperação de senha e verificação de e-mail exigem provedor de e-mail e política de expiração/revogação de sessão. |
| Média | Decisão de produto | Oferecer apelido público e opção de sair do Top 100; hoje o ranking mostra nome e combo, sem e-mail. |
| Média | Pendente | Adicionar testes de interface para login/cadastro, alternância de senha, filtros e saída do Reel; ainda não há infraestrutura de testes React. |
| Média | Próxima evolução | Transformar alterações futuras do banco em migrações numeradas incrementais. A versão 1 criada agora registra a estrutura-base existente. |
| Média | Pendente | Fazer auditoria manual de acessibilidade por teclado e leitor de tela, mais revisão em telas móveis e desktop. A revisão do código não comprova conformidade WCAG 2.1 AA. |

## Itens do `spec.md` que ainda pedem priorização

- Ranking por pontuação global e por quiz, além do Top 100 de combos já entregue.
- Bônus de velocidade na pontuação tradicional.
- Perguntas de múltipla seleção e verdadeiro/falso.
- Capa de quiz, página de prévia e compartilhamento de resultado.
- Filtro dedicado por tag.

Esses recursos alteram as regras de conteúdo e pontuação. Devem ser planejados antes de mudar o modelo de dados e as telas.
