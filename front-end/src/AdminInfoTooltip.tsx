import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleHelp } from 'lucide-react';

const tooltipDetails: Record<string,string> = {
  'Reiniciar Top Quizzes zera a contagem de acessos. Encerrar o Top 100 de jogadores arquiva a temporada para consulta histórica; tentativas e sessões não são apagadas.': 'Top Quizzes reinicia o contador de acessos usado para ordenar os quizzes mais vistos. Encerrar o Top 100 grava uma cópia dos 100 primeiros colocados e inicia uma nova temporada; tentativas, sessões e XP continuam no histórico da plataforma.',
  'Contas cadastradas inclui todos os perfis existentes. A quantidade de admins indica quantas dessas contas têm privilégios administrativos.': 'Contas cadastradas é o total de linhas em users, incluindo ADMIN e USER. A quantidade de admins é um subconjunto desse total; jogadores são as contas USER.',
  'Quizzes inclui os registros do catálogo. Publicados são os que estão disponíveis para os jogadores; itens pendentes ou arquivados não entram nessa contagem.': 'Quizzes é o total de registros cadastrados. Publicados conta apenas itens publicados e aprovados, disponíveis na biblioteca; pendentes, recusados ou arquivados permanecem no total geral, mas não no total publicado.',
  'Mostra tentativas concluídas sobre todas as tentativas iniciadas, inclusive as ainda em andamento.': 'O primeiro número é o total de tentativas com data de conclusão. O segundo é todas as tentativas iniciadas, incluindo as que ainda estão em andamento; por exemplo, 8/10 significa duas tentativas abertas.',
  'XP é a soma da experiência dos jogadores. Eventos são as ações registradas no log de auditoria.': 'XP é a soma atual do campo de experiência de todas as contas, incluindo administradores. Eventos é a quantidade total de ações armazenadas no log de auditoria, não o número de usuários.',
  'Abertas aguardam análise administrativa. O total também inclui denúncias resolvidas ou descartadas.': 'Denúncias abertas têm estado OPEN e ainda precisam de decisão administrativa. O total inclui também as denúncias já resolvidas e as descartadas.',
  'Contas criadas na data de hoje, usando o fuso horário de São Paulo.': 'Conta cada perfil cuja data de criação cai no dia de hoje no fuso America/Sao_Paulo. O período começa à meia-noite local e não usa o fuso do navegador.',
  'Pessoas distintas que registraram ao menos uma resposta em quiz ou Reel hoje.': 'Conta cada usuário uma única vez se ele respondeu pelo menos uma questão de quiz ou Reel hoje, no fuso America/Sao_Paulo. Responder várias questões no dia não aumenta este indicador.',
  'Total de respostas enviadas em quizzes e no modo Reel hoje. A linha inferior separa acertos e erros.': 'Soma cada resposta enviada hoje em quizzes e Reel, no fuso America/Sao_Paulo. A linha inferior divide esse total em respostas corretas e incorretas; não representa tentativas completas.',
  'Cada barra representa respostas enviadas e novos cadastros em um dia do período exibido.': 'Cada barra corresponde a um dia dos últimos sete dias. A série de respostas soma respostas de quiz e Reel; a série de cadastros conta contas criadas naquele dia, no fuso America/Sao_Paulo.',
  'Compara respostas corretas e incorretas por categoria. Os dados somam quizzes e modo Reel; categorias sem respostas também aparecem com zero.': 'Agrupa respostas dos últimos sete dias pelo tema do quiz e compara acertos com erros. Inclui quiz e Reel; categorias sem respostas no período aparecem com valor zero.',
  'Contas cadastradas que não têm o cargo de administrador.': 'Conta somente perfis com cargo USER. Contas com cargo ADMIN ficam no indicador Administradores e não entram neste total.',
  'Contas que podem acessar funções administrativas.': 'Conta perfis com cargo ADMIN, que podem abrir ferramentas de gestão, moderação e relatórios. Não é a quantidade de administradores ativos neste momento.',
  'Experiência acumulada por todas as contas da plataforma.': 'Soma o XP atual de todos os perfis cadastrados. É um saldo acumulado; não é o XP ganho apenas hoje nem a média por jogador.',
  'Lista de jogadores e administradores. Nível e XP representam a progressão; quizzes, favoritos e tentativas são contagens por usuário.': 'Cada linha é uma conta. Nível deriva do XP; as três contagens mostram quizzes criados por essa conta, favoritos salvos e tentativas iniciadas por ela. Use Pesquisar para localizar por nome ou e-mail.',
  'Permissão da conta na plataforma: jogador ou administrador.': 'USER identifica uma conta de jogador. ADMIN identifica uma conta com acesso às ferramentas administrativas; esse cargo controla permissões, não o nível de experiência.',
  'Nível atual calculado a partir da experiência do jogador. Pode ser ajustado nesta área.': 'O nível é calculado pelo XP em faixas de 100 pontos: 0–99 XP é nível 1, 100–199 é nível 2, e assim por diante, limitado ao nível 75. Ao editar o nível, o XP é ajustado para o início daquela faixa.',
  'Pontos de experiência acumulados pelo jogador.': 'Mostra o saldo total de XP da conta. O painel administrativo ajusta esse valor indiretamente ao salvar o nível do jogador.',
  'Contagens de quizzes criados, quizzes salvos como favoritos e tentativas iniciadas pelo usuário.': 'A ordem é: quizzes de autoria da conta, favoritos salvos e tentativas iniciadas. Tentativas incluem as que ainda não foram concluídas.',
  'Borda e fonte escolhidas para personalizar o perfil do jogador.': 'Exibe os identificadores da moldura e da fonte atualmente equipadas no perfil. Esses itens alteram a aparência do nome/avatar e não mudam pontuação nem permissões.',
  'Data e hora em que a conta foi criada.': 'Momento em que o cadastro foi gravado. O horário é apresentado conforme o fuso local configurado no navegador.',
  'Quantidade total de quizzes cadastrados, incluindo conteúdos aguardando aprovação ou arquivados.': 'Conta todos os quizzes armazenados, publicados ou não. Inclui pendentes, recusados e arquivados; use o indicador Publicados para saber quantos estão disponíveis aos jogadores.',
  'Quizzes disponíveis para os jogadores na biblioteca.': 'Conta quizzes publicados e aprovados que podem aparecer na biblioteca. Itens pendentes, recusados ou arquivados não ficam disponíveis para iniciar uma partida.',
  'Total de relações entre jogadores e quizzes marcados como favoritos.': 'Conta cada combinação jogador + quiz salva como favorita. Se uma pessoa favoritar cinco quizzes, contribui com cinco registros.',
  'Relação de quizzes que os jogadores marcaram como favoritos, com a data em que cada item foi salvo.': 'Cada linha representa um jogador que salvou um quiz. O mesmo quiz pode aparecer várias vezes quando pessoas diferentes o favoritam; a data indica quando aquela relação foi criada.',
  'Data e hora em que o jogador adicionou o quiz aos favoritos.': 'Momento em que esta pessoa salvou este quiz. A linha pode desaparecer se o jogador remover o favorito.',
  'Inclui quizzes do catálogo com autor, categoria, dificuldade, estado de publicação e data de criação. Abra Perguntas para conferir conteúdo e alternativas.': 'Esta tabela lista quizzes de todos os estados e autores. O estado informa se o conteúdo está disponível, aguardando aprovação, recusado ou arquivado; Perguntas abre enunciados, alternativas, resposta correta e explicações.',
  'Tema do catálogo associado ao quiz.': 'Categoria usada para organizar e filtrar o quiz na biblioteca. Não indica nível de dificuldade nem o autor do conteúdo.',
  'Classificação de dificuldade definida para o quiz.': 'Nível de dificuldade informado pelo autor ou pela administração no cadastro. É uma classificação editorial, não uma taxa calculada automaticamente a partir dos resultados.',
  'Quantidade de questões cadastradas no quiz.': 'Número de questões atualmente associadas ao quiz. Não é o total respondido por jogadores nem a quantidade de tentativas.',
  'Indica se o quiz está publicado, aguardando aprovação, recusado ou arquivado.': 'Publicado significa que o quiz foi aprovado e está disponível. Aguardando aprovação requer revisão; recusado foi rejeitado; arquivado está oculto da biblioteca, mas continua cadastrado.',
  'Data e hora em que o quiz foi cadastrado.': 'Momento da criação do registro do quiz. Alterações posteriores não mudam esta data.',
  'Número de tentativas de quiz registradas, incluindo as que ainda não foram concluídas.': 'Cada tentativa começa quando um jogador abre um quiz. A contagem inclui tentativas em andamento e concluídas; uma nova tentativa do mesmo jogador conta novamente.',
  'Tentativas finalizadas com resultado registrado.': 'Conta tentativas com horário de conclusão preenchido. O resultado e as respostas ficam disponíveis nos detalhes da linha.',
  'Tentativas iniciadas que ainda não têm conclusão registrada.': 'É calculado subtraindo tentativas concluídas do total iniciado. Uma tentativa abandonada continua em andamento até o sistema marcar sua conclusão.',
  'Sessões iniciadas no modo Reel. As respostas e os resultados ficam disponíveis na seção abaixo.': 'Cada sessão corresponde a uma sequência Reel iniciada por um usuário. A seção abaixo mostra jogador, categorias, respostas, acertos, erros, combo, XP e estado.',
  'Cada registro corresponde a uma tentativa iniciada. Resultado mostra acertos sobre total e pontos; tentativas sem conclusão aparecem como Em andamento.': 'Uma linha é uma tentativa, não uma pessoa única. Resultado mostra acertos/questões e pontos; sem horário de conclusão, a tentativa aparece como Em andamento e ainda pode não ter pontuação final.',
  'Acertos sobre total de questões e pontuação obtida. Em andamento indica que a tentativa não foi finalizada.': 'O resultado concluído apresenta respostas corretas sobre o total de questões e os pontos obtidos. Em andamento significa que ainda não foi gravado um resultado final.',
  'Tempo total registrado para a tentativa, em segundos.': 'Duração total entre o início e a conclusão da tentativa, expressa em segundos. Não é o tempo médio gasto em cada questão.',
  'Data e hora em que a tentativa começou.': 'Horário em que o jogador iniciou esta tentativa. Use junto à conclusão para entender a duração total.',
  'Data e hora em que o jogador finalizou. Vazio significa que ainda está em andamento.': 'Horário em que o resultado final foi salvo. Campo vazio indica uma tentativa em andamento, sem conclusão registrada.',
  'Sessões do modo Reel e respostas acumuladas. Combo máximo é a maior sequência consecutiva de acertos; XP é a experiência concedida nesse modo.': 'Uma sessão Reel é uma rodada contínua por categorias. Respostas soma questões respondidas; combo máximo é a maior série de acertos consecutivos; XP soma a experiência concedida nessas sessões.',
  'Categorias de quizzes incluídas na sessão Reel.': 'Matérias selecionadas para esta sessão. Uma sessão pode combinar várias categorias.',
  'Número de questões respondidas durante a sessão.': 'Quantidade de respostas registradas na sessão, incluindo acertos e erros.',
  'Contagem de respostas corretas e incorretas na sessão.': 'O primeiro valor é acertos; o segundo, erros. A soma deve corresponder às respostas registradas na sessão.',
  'Maior sequência consecutiva de acertos registrada na sessão.': 'Maior quantidade de respostas corretas seguidas, sem erro entre elas, durante esta sessão.',
  'Experiência concedida ao jogador nesta sessão.': 'XP total que esta sessão adicionou ao jogador. Não representa o saldo total de XP da conta.',
  'Indica se a sessão foi encerrada ou ainda está em andamento.': 'Encerrado significa que o jogador finalizou a sessão. Em andamento significa que ela ainda não recebeu um horário de conclusão.',
  'Quantidade total de ações presentes no log de auditoria.': 'Total de eventos guardados no histórico de auditoria, em todos os períodos e tipos de ação.',
  'Quantidade de eventos que correspondem à aba de origem selecionada.': 'Total de eventos após aplicar o filtro Todos, Administradores, Jogadores ou Sistema. A paginação muda as linhas mostradas, mas não este total filtrado.',
  'Quantidade de linhas exibidas nesta página da tabela. Use a paginação para consultar os demais eventos.': 'Número de eventos visíveis na página atual. Pode ser menor que o total filtrado; use Anterior e Próxima para navegar pelos demais registros.',
  'Registro cronológico de ações feitas por administradores, jogadores e pelo sistema. Os filtros dividem os eventos por origem; detalhes complementam a ação registrada.': 'Cada linha registra uma ação e seu horário, responsável, cargo, recurso afetado e detalhes disponíveis. Os filtros separam ações de administradores, jogadores ou processos do sistema; eles não apagam nem alteram os registros.',
  'Data e hora em que a ação foi registrada.': 'Momento em que a ação entrou no log de auditoria. A ordenação mostra primeiro os registros mais recentes.',
  'Conta ou processo do sistema responsável pela ação.': 'Nome e e-mail identificam a conta que executou a ação. Sistema indica uma tarefa automática; em algumas ações antigas, o responsável pode não estar disponível.',
  'Papel atribuído à conta que realizou a ação, como jogador ou administrador.': 'Cargo registrado no momento da ação. Sistema identifica eventos automáticos; ADMIN e USER indicam ações feitas por contas da plataforma.',
  'Tipo de evento ocorrido, por exemplo criação, edição ou aprovação.': 'Nome padronizado da ação realizada, como criar, editar, aprovar, responder ou remover. Consulte Detalhes para saber qual registro foi afetado.',
  'Tipo e identificador do item afetado pela ação, quando disponível.': 'Recurso informa a categoria do objeto afetado, e o identificador permite localizar esse registro. Pode estar vazio em eventos que não se referem a um item específico.',
  'Informações complementares registradas junto ao evento.': 'Dados adicionais da ação, como campos alterados, resultado da operação ou configuração escolhida. O conteúdo depende do tipo de evento.',
  'Uma notificação enviada é distribuída a todas as contas cadastradas e aparece como não lida no menu de notificações dos usuários.': 'Ao enviar, o aviso fica disponível para todas as contas atuais e futuras conforme o comportamento do sistema. Cada usuário vê o aviso como não lido até marcar a notificação como lida.',
  'Lista e quantidade de notificações já publicadas para os usuários. Remover um aviso o retira da caixa de notificações de todos.': 'Mostra os avisos já enviados e a quantidade total cadastrada. Remover um aviso o apaga da central de todos os usuários; essa ação não apenas oculta o item para quem administra.',
  'Quando ativada, a regra mantém novos quizzes da comunidade privados até a revisão. Quizzes pendentes continuam na fila mesmo que a regra seja desligada.': 'Com a regra ligada, novos quizzes criados por jogadores ficam pendentes e invisíveis na biblioteca até um administrador aprovar. Desligá-la afeta apenas envios futuros; não publica nem remove itens que já estão pendentes.',
  'Quizzes enviados por jogadores enquanto a aprovação está ativa. Aprovar publica o quiz; recusar impede sua publicação.': 'Cada linha é um quiz da comunidade aguardando decisão. Aprovar muda o estado para publicado e libera o conteúdo na biblioteca; recusar mantém o quiz fora da biblioteca e registra a decisão.',
  'Categorias ativas aparecem nos formulários de criação. A contagem mostra quantos quizzes existentes usam cada categoria; categorias vinculadas não podem ser excluídas.': 'Uma categoria ativa pode ser escolhida ao criar um quiz. A contagem inclui quizzes cadastrados que usam aquela categoria, mesmo se não estiverem publicados; com vínculos existentes, desative em vez de excluir.',
  'Quantidade de quizzes já cadastrados que usam esta categoria.': 'Conta quizzes associados à categoria no catálogo, incluindo pendentes ou arquivados. Uma categoria com vínculo não pode ser excluída sem antes mudar a categoria dos quizzes.',
  'Imagem usada nos cards dos quizzes sem capa própria. Alterar esta configuração não substitui capas personalizadas já cadastradas.': 'Esta é a capa padrão aplicada apenas aos quizzes que ainda não possuem imagem própria. Salvar uma nova capa padrão não altera as imagens personalizadas existentes.',
  'Cada denúncia é um relato enviado por um jogador sobre um quiz, perfil ou postagem. A decisão administrativa fica registrada para consulta.': 'A denúncia identifica o tipo e o conteúdo relatado, o motivo informado e, quando fornecido, os detalhes do jogador. Resolver ou descartar registra a decisão e o administrador responsável para auditoria.',
  'Denúncias analisadas e consideradas improcedentes ou sem ação necessária.': 'Conta relatos revisados e descartados por não exigirem ação. O conteúdo denunciado não é removido automaticamente por essa decisão.',
  'Denúncias analisadas e marcadas como resolvidas.': 'Conta relatos revisados cuja análise resultou em uma ação ou solução registrada. A decisão fica associada à denúncia.',
  'Denúncias que ainda aguardam análise de um administrador.': 'São relatos com estado aberto, ainda sem decisão final. Abra o item para avaliar o conteúdo e registrar se foi resolvido ou descartado.',
  'Filtra a fila por denúncias em análise, resolvidas, descartadas ou por todos os estados.': 'Escolhe quais estados aparecem na lista: abertas aguardam decisão, resolvidas tiveram ação, descartadas não exigiram ação e Todos reúne os três grupos.',
  'Filtra pelo conteúdo denunciado: quiz, perfil de jogador ou postagem do fórum.': 'Restringe a fila ao tipo de conteúdo escolhido. O filtro altera apenas a lista exibida; não muda o estado nem remove denúncias.',
  'Todas as denúncias registradas, independentemente do estado atual.': 'Total histórico de relatos recebidos, somando abertos, resolvidos e descartados. O filtro por estado muda a tabela, não este total geral.',
  'A categoria organiza o quiz no catálogo. As opções são gerenciadas pelos administradores; uma categoria desativada pode aparecer apenas ao editar um quiz existente.': 'A categoria define o tema de organização do quiz e os filtros da biblioteca. Categorias são cadastradas pela administração; uma categoria desativada deixa de ser oferecida em novos quizzes, mas continua visível para manter quizzes antigos corretamente classificados.',
  'Área para criar, revisar e editar quizzes da biblioteca. O estado de publicação pode depender da configuração de aprovação da comunidade.': 'O editor grava título, descrição, categoria, dificuldade, questões e alternativas. Quizzes administrativos podem ser publicados diretamente; quizzes enviados pela comunidade seguem a regra de aprovação configurada.',
  'Quantidade de quizzes carregados na biblioteca. Quando uma busca está preenchida, a contagem mostra resultados encontrados sobre o total carregado.': 'Sem busca, mostra os quizzes carregados para gestão. Com texto de busca, o primeiro número é quantos correspondem ao termo e o segundo é o total carregado na lista.',
  'Estado atual do health check da aplicação. O tempo em execução corresponde ao período desde a última inicialização do backend.': 'O estado vem do endpoint de saúde do Spring Boot: UP significa que a aplicação respondeu; DOWN indica falha no health check. Tempo em execução mede desde o último reinício do processo, não desde a criação do servidor.',
  'Falhas internas que resultaram em resposta 5xx e foram observadas pelo handler da aplicação.': 'Conta erros HTTP 5xx que passaram pelo handler monitorado desde a inicialização atual do backend. Não inclui falhas de validação do usuário com status 4xx.',
  'Média, em milissegundos, do tempo de processamento das requisições HTTP desde que o backend iniciou.': 'Média de duração das requisições medidas pelo backend desde a inicialização atual, em milissegundos. Não é latência de rede ponta a ponta nem uma medição apenas do período selecionado.',
  'Memória usada pela heap da JVM em relação ao limite máximo informado pela própria JVM.': 'Compara a memória ocupada pelo heap Java ao limite máximo que a JVM pode usar. Não representa toda a memória do computador ou do processo, pois memória nativa não entra nesse indicador.',
  'Quantidade de contas autenticadas que fizeram requisições na janela de atividade indicada.': 'Conta contas autenticadas com requisições dentro da janela de atividade mostrada no painel. Uma pessoa pode aparecer apenas uma vez nessa janela, mesmo enviando várias requisições.',
  'Quantidade total de requisições recebidas pelo backend desde a inicialização atual.': 'Contador acumulado desde o último início do backend. Reiniciar a aplicação zera essa métrica; ela não representa o total histórico de acessos ao site.',
  'Respostas com status HTTP 4xx ou 5xx. A taxa abaixo mostra a parcela desses erros sobre todas as requisições.': '4xx são requisições recusadas por erro ou permissão do cliente; 5xx são falhas internas do servidor. A taxa divide esses erros pelo total de requisições medidas.',
  'Assuntos com menor percentual de acerto, sugeridos para revisão. O indicador descreve o histórico observado, não prevê desempenho futuro.': 'Lista matérias com menor proporção de respostas corretas no histórico disponível e as sugere para estudo. É uma recomendação baseada em respostas registradas, não uma previsão nem uma nota escolar.',
  'O percentual por matéria é calculado pela proporção de respostas corretas do jogador naquela categoria.': 'A conta é acertos ÷ respostas registradas na matéria × 100. Se ainda não houver respostas, não há percentual confiável para calcular.',
  'Percentual de respostas corretas sobre todas as respostas analisadas deste jogador.': 'Divide respostas corretas pelo total de respostas analisadas do jogador e converte o resultado em porcentagem. Inclui somente as respostas presentes no histórico consultado.',
  'Quantidade de matérias que têm ao menos uma resposta registrada.': 'Conta categorias em que o jogador respondeu ao menos uma questão. Matérias sem respostas ainda não contribuem com dados de domínio.',
  'Total de respostas consideradas no cálculo do domínio, incluindo quizzes e modo Reel.': 'Soma as respostas de quiz e Reel usadas para calcular os percentuais de domínio. Uma sessão com várias questões contribui com uma resposta por questão.',
  'A etapa é liberada quando o percentual de domínio alcança o requisito daquela fase. O progresso considera respostas registradas nesta matéria.': 'Compara o percentual de acertos do jogador com o requisito em porcentagem da etapa. A etapa fica liberada ao atingir ou superar esse valor; só contam respostas registradas na matéria correspondente.',
  'Nível global do jogador, derivado da experiência acumulada na plataforma.': 'Nível calculado pelo XP total da conta, considerando a progressão global do jogador. Não é o nível específico de uma matéria.',
  'Percentual de respostas corretas do jogador nesta matéria.': 'Acertos registrados nesta matéria divididos pelo total de respostas da mesma matéria. O percentual alimenta os requisitos de liberação da árvore.',
  'Quantidade de etapas liberadas pelo domínio atual sobre o total de etapas disponíveis nas matérias.': 'Mostra quantas etapas atingiram o requisito de domínio em relação a todas as etapas cadastradas. O numerador conta etapas liberadas; o denominador é o total disponível.',
  'Total de pontos de experiência registrados para este jogador.': 'Saldo acumulado de XP do jogador em toda a plataforma. O valor pode alimentar níveis e recompensas, mas não indica apenas a experiência de uma matéria.'
};

/** Small contextual help marker for administrative metrics and terms. */
export default function AdminInfoTooltip({ text }: { text: string }) {
  const tooltipId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  const cancelClose = useCallback(() => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }, []);
  const closeSoon = useCallback(() => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      if (!buttonRef.current?.matches(':focus')) setOpen(false);
    }, 140);
  }, [cancelClose]);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const anchor = buttonRef.current?.getBoundingClientRect();
      const tooltip = tooltipRef.current?.getBoundingClientRect();
      if (!anchor || !tooltip) return;
      const margin = 8;
      const left = Math.max(margin, Math.min(anchor.left + anchor.width / 2 - tooltip.width / 2, window.innerWidth - tooltip.width - margin));
      const above = anchor.top - tooltip.height - margin;
      const below = anchor.bottom + margin;
      const top = above >= margin ? above : Math.min(below, window.innerHeight - tooltip.height - margin);
      setPosition({ top: Math.max(margin, top), left });
    };
    updatePosition();
    const observer = tooltipRef.current ? new ResizeObserver(updatePosition) : null;
    if (tooltipRef.current) observer?.observe(tooltipRef.current);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, text]);

  return <span className="admin-info-tip-wrap" onMouseEnter={() => { cancelClose(); setOpen(true); }} onMouseLeave={closeSoon}>
    <button ref={buttonRef} className="admin-info-tip" type="button" aria-label="Mais informações" aria-describedby={open ? tooltipId : undefined} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      <CircleHelp size={15} aria-hidden="true" />
    </button>
    {open && createPortal(<span ref={tooltipRef} className="admin-info-tooltip" id={tooltipId} role="tooltip" style={position} onMouseEnter={cancelClose} onMouseLeave={closeSoon}><strong>Definição e leitura</strong><br/>{tooltipDetails[text]??text}</span>, document.body)}
  </span>;
}
