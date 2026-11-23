import { FormEvent, Fragment, useEffect, useState } from 'react';
import { Activity, ArrowLeft, BarChart3, BookOpen, CheckCircle2, Clock3, Database, Flag, GraduationCap, ImagePlus, Save, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from 'recharts';
import { apiFetch, responseMessage } from './api';
import Breadcrumbs from './Breadcrumbs';
import AdminQuizCoverSettings from './AdminQuizCoverSettings';
import KnowledgeMap from './KnowledgeMap';
import ProgressionTree from './ProgressionTree';
import AdminMonitoring from './AdminMonitoring';
import AdminQuizApprovals from './AdminQuizApprovals';

type AdminUser = { id: string; name: string; email: string; role: string; experience: number; level: number; equippedBorder: string; equippedFont: string; quizzes: number; favorites: number; attempts: number; createdAt: string };
type AdminPlayerProfile = { id: string; name: string; email: string; level: number; experience: number; avatarDataUrl: string | null; publicCoverDataUrl: string | null; publicBio: string; instagramUrl: string; youtubeUrl: string; twitchUrl: string; equippedBorder: string; equippedFont: string };
type AdminAttempt = { id: string; quizId: string; quizTitle: string; userId: string | null; userName: string | null; userEmail: string | null; score: number; correctCount: number; totalQuestions: number; timeSpentSeconds: number; startedAt: string; finishedAt: string | null };
type AdminQuiz = { id: string; title: string; category: string; difficulty: string; authorId: string | null; authorName: string | null; published: boolean; approvalStatus: 'APPROVED'|'PENDING'|'REJECTED'; questionCount: number; createdAt: string };
type QuizDetail = { id: string; title: string; description: string; category: string; difficulty: string; time: number; questions: { id: string; text: string; explanation: string; options: { id: string; text: string; correct: boolean }[] }[] };
type FavoriteRecord = { userId: string; userName: string; userEmail: string; quizId: string; quizTitle: string; createdAt: string };
type ReelSessionRecord = { id: string; userId: string; userName: string; userEmail: string; status: string; categories: string; totalQuestions: number; correctCount: number; incorrectCount: number; bestCombo: number; totalExperience: number; startedAt: string; finishedAt: string | null };
type AuditEntry = { id: string; actorId: string | null; actorName: string | null; actorEmail: string | null; actorRole: string; action: string; resourceType: string; resourceId: string | null; details: string; createdAt: string };
type DailyActivity = { date: string; registrations: number; answers: number; correctAnswers: number; incorrectAnswers: number };
type AdminData = {
  users: number;
  admins: number;
  quizzes: number;
  publishedQuizzes: number;
  attempts: number;
  completedAttempts: number;
  auditEvents: number;
  totalExperience: number;
  favorites: number;
  reports: number;
  openReports: number;
  registeredToday: number;
  answersToday: number;
  usersAnsweredToday: number;
  correctAnswersToday: number;
  incorrectAnswersToday: number;
  activityByDay?: DailyActivity[];
  userRecords: AdminUser[];
  attemptRecords: AdminAttempt[];
  quizRecords: AdminQuiz[];
  favoriteRecords: FavoriteRecord[];
  auditEventsAll: AuditEntry[];
  reelSessions: number;
  reelAnswered: number;
  reelCorrect: number;
  reelIncorrect: number;
  reelExperience: number;
  reelSessionRecords: ReelSessionRecord[];
};
type AdminSection = 'users' | 'favorites' | 'quizzes' | 'attempts' | 'reels' | 'audit';
type AuditFilter = 'ALL' | 'ADMIN' | 'USER' | 'SYSTEM';
const auditFilters: {id:AuditFilter;label:string}[] = [{id:'ALL',label:'Todos'},{id:'ADMIN',label:'Administradores'},{id:'USER',label:'Jogadores'},{id:'SYSTEM',label:'Sistema'}];
type AdminPage<T> = { items: T[]; page: number; size: number; totalElements: number; totalPages: number };
const PAGE_SIZE = 25;
type AttemptDetail = { attempt: AdminAttempt; answers: { id: string; questionId: string; selectedOptionId: string | null; question: string; selectedAnswer: string | null; correctAnswer: string; correct: boolean; timeTakenSeconds: number; explanation: string }[] };
type ReelDetail = { session: ReelSessionRecord; answers: { id: string; quizId: string; questionId: string; question: string; selectedAnswer: string | null; correctAnswer: string; correct: boolean; comboAfter: number; experienceGained: number; timeTakenSeconds: number; explanation: string; answeredAt: string }[] };

const formatDate = (value: string | null) => value ? new Date(value.replace(' ', 'T') + (value.endsWith('Z') ? '' : 'Z')).toLocaleString('pt-BR') : 'Em andamento';
const actionLabel: Record<string, string> = {
  ACCOUNT_CREATED: 'Conta criada', AUTH_LOGIN: 'Login', PROFILE_UPDATED: 'Perfil atualizado', PASSWORD_CHANGED: 'Senha trocada',
  REWARD_EQUIPPED: 'Recompensa equipada', FAVORITE_ADDED: 'Favorito adicionado', FAVORITE_REMOVED: 'Favorito removido',
  QUIZ_CREATED: 'Quiz criado', QUIZ_UPDATED: 'Quiz atualizado', QUIZ_DELETED: 'Quiz removido',
  QUIZ_SUBMITTED_FOR_APPROVAL: 'Quiz enviado para aprovação', QUIZ_APPROVED: 'Quiz aprovado', QUIZ_REJECTED: 'Quiz recusado', QUIZ_APPROVAL_SETTING_CHANGED: 'Regra de aprovação alterada',
  ADMIN_QUIZ_CREATED: 'Quiz administrativo criado', ADMIN_QUIZ_UPDATED: 'Quiz administrativo atualizado', ADMIN_QUIZ_DELETED: 'Quiz administrativo removido',
  QUIZ_ATTEMPT_STARTED: 'Tentativa iniciada', QUIZ_ATTEMPT_COMPLETED: 'Tentativa concluída',
  QUIZ_ANSWER_CORRECT: 'Quiz: Resposta correta', QUIZ_ANSWER_INCORRECT: 'Quiz: Resposta incorreta',
  REEL_SESSION_STARTED: 'Modo Reel iniciado', REEL_SESSION_FINISHED: 'Modo Reel encerrado',
  REEL_ANSWER_CORRECT: 'Reel: Resposta correta', REEL_ANSWER_INCORRECT: 'Reel: Resposta incorreta',
  REPORT_SUBMITTED: 'Denúncia enviada', REPORT_RESOLVED: 'Denúncia resolvida', REPORT_DISMISSED: 'Denúncia descartada',
  ADMIN_PLAYER_PROFILE_UPDATED: 'Perfil do jogador editado', ADMIN_RANKING_RESET: 'Ranking reiniciado'
};

const getActionClass = (action: string) => {
  if (action.includes('CORRECT') || action.includes('CREATED')) return 'action-badge success';
  if (action.includes('INCORRECT') || action.includes('DELETED')) return 'action-badge danger';
  if (action.includes('PASSWORD') || action.includes('PROFILE') || action.includes('REWARD') || action.includes('RESET')) return 'action-badge warning';
  return 'action-badge neutral';
};

export default function AdminDashboard({ onClose, onManageQuizzes, onManageReports, onDefaultCoverChanged }: { onClose: () => void; onManageQuizzes: () => void; onManageReports: () => void; onDefaultCoverChanged: (coverDataUrl: string | null) => void }) {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState('');
  const [attemptDetail, setAttemptDetail] = useState<AttemptDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState('');
  const [quizDetail, setQuizDetail] = useState<QuizDetail | null>(null);
  const [quizDetailLoading, setQuizDetailLoading] = useState('');
  const [reelDetail, setReelDetail] = useState<ReelDetail | null>(null);
  const [reelDetailLoading, setReelDetailLoading] = useState('');
  const [pages, setPages] = useState<Partial<Record<AdminSection, number>>>({});
  const [auditFilter,setAuditFilter]=useState<AuditFilter>('ALL');
  const [auditTotal,setAuditTotal]=useState<number|null>(null);
  const [loadingPage, setLoadingPage] = useState<AdminSection | null>(null);
  const [playerProfile, setPlayerProfile] = useState<AdminPlayerProfile | null>(null);
  const [playerLoading, setPlayerLoading] = useState('');
  const [playerSaving, setPlayerSaving] = useState(false);
  const [rankingBusy, setRankingBusy] = useState('');
  const [success, setSuccess] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userSearchResults, setUserSearchResults] = useState<AdminUser[] | null>(null);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [knowledgePlayerId, setKnowledgePlayerId] = useState<string | null>(null);
  const [progressionPlayerId, setProgressionPlayerId] = useState<string | null>(null);
  const [monitoringOpen, setMonitoringOpen] = useState(false);

  useEffect(() => {
    apiFetch('/api/admin/dashboard').then(async response => {
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar os dados administrativos.'));
      const result=await response.json() as AdminData;
      setData(result);setAuditTotal(result.auditEvents);
    }).catch(reason => setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os dados administrativos.'));
  }, []);

  const changePage = async (section: AdminSection, requestedPage: number, filter: AuditFilter = auditFilter) => {
    setLoadingPage(section);
    setError('');
    try {
      const response = await apiFetch(`/api/admin/records/${section}?page=${requestedPage}&size=${PAGE_SIZE}${section==='audit'?'&filter='+filter:''}`);
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar esta página de dados.'));
      const result = await response.json() as AdminPage<AdminUser | AdminAttempt | AdminQuiz | FavoriteRecord | ReelSessionRecord | AuditEntry>;
      setData(current => {
        if (!current) return current;
        switch (section) {
          case 'users': return { ...current, userRecords: result.items as AdminUser[] };
          case 'favorites': return { ...current, favoriteRecords: result.items as FavoriteRecord[] };
          case 'quizzes': return { ...current, quizRecords: result.items as AdminQuiz[] };
          case 'attempts': return { ...current, attemptRecords: result.items as AdminAttempt[] };
          case 'reels': return { ...current, reelSessionRecords: result.items as ReelSessionRecord[] };
          case 'audit': return { ...current, auditEventsAll: result.items as AuditEntry[] };
        }
      });
      setPages(current => ({ ...current, [section]: result.page }));
      if(section==='audit')setAuditTotal(result.totalElements);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar esta página de dados.');
    } finally { setLoadingPage(null); }
  };

  const selectAuditFilter=(filter:AuditFilter)=>{
    setAuditFilter(filter);setPages(current=>({...current,audit:0}));void changePage('audit',0,filter);
  };

  const pagination = (section: AdminSection, total: number) => {
    const page = pages[section] ?? 0;
    const totalPages = Math.ceil(total / PAGE_SIZE);
    if (totalPages <= 1) return null;
    const first = page * PAGE_SIZE + 1;
    const last = Math.min((page + 1) * PAGE_SIZE, total);
    return <nav className="admin-pagination" aria-label={`Paginação: ${section}`}>
      <span>Exibindo {first}–{last} de {total}</span>
      <div><button className="table-action" type="button" disabled={page === 0 || loadingPage === section} onClick={() => void changePage(section, page - 1)}>Anterior</button>
      <span aria-live="polite">Página {page + 1} de {totalPages}</span>
      <button className="table-action" type="button" disabled={page + 1 >= totalPages || loadingPage === section} onClick={() => void changePage(section, page + 1)}>{loadingPage === section ? 'Carregando…' : 'Próxima'}</button></div>
    </nav>;
  };

  const toggleAttemptDetail = async (id: string) => {
    if (attemptDetail?.attempt.id === id) { setAttemptDetail(null); return; }
    setDetailLoading(id);
    setError('');
    try {
      const response = await apiFetch('/api/admin/attempts/' + id);
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível abrir as respostas.'));
      setAttemptDetail(await response.json() as AttemptDetail);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível abrir as respostas.');
    } finally { setDetailLoading(''); }
  };

  const toggleQuizDetail = async (id: string) => {
    if (quizDetail?.id === id) { setQuizDetail(null); return; }
    setQuizDetailLoading(id);
    setError('');
    try {
      const response = await apiFetch('/api/admin/quizzes/' + id);
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível abrir o conteúdo do quiz.'));
      setQuizDetail(await response.json() as QuizDetail);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível abrir o conteúdo do quiz.');
    } finally { setQuizDetailLoading(''); }
  };

  const toggleReelDetail = async (id: string) => {
    if (reelDetail?.session.id === id) { setReelDetail(null); return; }
    setReelDetailLoading(id);
    setError('');
    try {
      const response = await apiFetch('/api/admin/reels/sessions/' + id);
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível abrir as respostas do Reel.'));
      setReelDetail(await response.json() as ReelDetail);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível abrir as respostas do Reel.');
    } finally { setReelDetailLoading(''); }
  };

  const editPlayer = async (id: string) => {
    setPlayerLoading(id); setError(''); setSuccess('');
    try {
      const response = await apiFetch('/api/admin/users/' + id);
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar o perfil do jogador.'));
      setPlayerProfile(await response.json() as AdminPlayerProfile);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o perfil do jogador.'); }
    finally { setPlayerLoading(''); }
  };

  const savePlayer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!playerProfile) return;
    setPlayerSaving(true); setError(''); setSuccess('');
    try {
      const response = await apiFetch('/api/admin/users/' + playerProfile.id, { method: 'PUT', body: JSON.stringify(playerProfile) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível salvar o perfil do jogador.'));
      const saved = await response.json() as AdminPlayerProfile;
      setPlayerProfile(saved); setSuccess('Perfil de ' + saved.name + ' atualizado.');
      setData(current => current ? { ...current, userRecords: current.userRecords.map(user => user.id === saved.id ? { ...user, name: saved.name, email: saved.email, level: saved.level, experience: saved.experience, equippedBorder: saved.equippedBorder, equippedFont: saved.equippedFont } : user) } : current);
      setUserSearchResults(current => current ? current.map(user => user.id === saved.id ? { ...user, name: saved.name, email: saved.email, level: saved.level, experience: saved.experience, equippedBorder: saved.equippedBorder, equippedFont: saved.equippedFont } : user) : current);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível salvar o perfil do jogador.'); }
    finally { setPlayerSaving(false); }
  };

  const updatePlayerImage = async (field: 'avatarDataUrl' | 'publicCoverDataUrl', file: File | undefined) => {
    if (!playerProfile || !file) return;
    if (!file.type.startsWith('image/')) { setError('Escolha um arquivo de imagem.'); return; }
    if (file.size > 12 * 1024 * 1024) { setError('A imagem deve ter no máximo 12 MB.'); return; }
    try {
      const source = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.')); reader.readAsDataURL(file); });
      const image = await new Promise<HTMLImageElement>((resolve, reject) => { const element = new Image(); element.onload = () => resolve(element); element.onerror = () => reject(new Error('Não foi possível abrir essa imagem.')); element.src = source; });
      const canvas = document.createElement('canvas');
      const scale = field === 'avatarDataUrl' ? Math.min(1, 512 / Math.max(image.width, image.height)) : Math.min(1, 1600 / image.width, 700 / image.height);
      canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      let resized = canvas.toDataURL('image/jpeg', 0.82);
      for (const quality of [0.72, 0.62, 0.52, 0.42]) { if ((resized.length - 'data:image/jpeg;base64,'.length) * 0.75 <= 512 * 1024) break; resized = canvas.toDataURL('image/jpeg', quality); }
      setPlayerProfile(current => current ? { ...current, [field]: resized } : current); setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível processar a imagem.'); }
  };

  const resetRanking = async (ranking: 'quizz100' | 'players') => {
    const label = ranking === 'quizz100' ? 'Quizz100' : 'Top 100 de jogadores';
    const confirmation=ranking==='players'?`Reiniciar ${label}? A temporada atual será arquivada permanentemente e uma nova temporada começará.`:`Reiniciar ${label}? O histórico de tentativas continuará salvo e o ranking contará apenas novos acessos.`;
    if (!window.confirm(confirmation)) return;
    setRankingBusy(ranking); setError(''); setSuccess('');
    try {
      const response = await apiFetch('/api/admin/rankings/reset', { method: 'POST', body: JSON.stringify({ ranking }) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível reiniciar o ranking.'));
      const result = await response.json() as { message: string }; setSuccess(result.message);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível reiniciar o ranking.'); }
    finally { setRankingBusy(''); }
  };

  const searchPlayers = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = userSearch.trim();
    if (!query) { setUserSearchResults(null); return; }
    setSearchingUsers(true); setError('');
    try {
      const response = await apiFetch('/api/admin/players/search?q=' + encodeURIComponent(query));
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível pesquisar jogadores.'));
      setUserSearchResults(await response.json() as AdminUser[]);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível pesquisar jogadores.'); }
    finally { setSearchingUsers(false); }
  };

  if (!data) return <main id="main-content" tabIndex={-1} className="admin-dashboard-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: 'Painel administrativo' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar à biblioteca</button>
    {error ? <div className="form-error" role="alert">{error}</div> : <p role="status">Carregando dados administrativos…</p>}
  </main>;

  const formattedDailyActivity = (data.activityByDay ?? []).map(item => {
    const parts = item.date.split('-');
    const formattedDate = parts.length === 3 ? `${parts[2]}/${parts[1]}` : item.date;
    return { ...item, formattedDate };
  });

  return <main id="main-content" tabIndex={-1} className="admin-dashboard-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: 'Painel administrativo' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar à biblioteca</button>
    <header className="admin-dashboard-heading"><div><span className="eyebrow"><ShieldCheck size={16} aria-hidden="true" /> VISÃO ADMINISTRATIVA</span><h1>Painel administrativo</h1><p>Visão consolidada de contas, quizzes, tentativas, métricas de hoje e registros de auditoria.</p></div><div className="admin-dashboard-actions"><button className="secondary-btn" type="button" aria-expanded={monitoringOpen} onClick={()=>setMonitoringOpen(current=>!current)}><Activity size={17} aria-hidden="true" /> {monitoringOpen?'Ocultar monitoramento':'Monitoramento da plataforma'}</button><button className="secondary-btn" type="button" onClick={onManageReports}><Flag size={17} aria-hidden="true" /> Analisar denúncias{data.openReports>0?` · ${data.openReports}`:''}</button><button className="primary-btn" type="button" onClick={onManageQuizzes}><BookOpen size={17} aria-hidden="true" /> Gerenciar quizzes</button></div></header>
    {error && <div className="form-error" role="alert">{error}</div>}
    {success && <p className="admin-success" role="status">{success}</p>}

    {monitoringOpen&&<AdminMonitoring/>}

    <section className="admin-data-section admin-ranking-tools" aria-labelledby="admin-ranking-heading">
      <div className="admin-section-heading"><div><span className="eyebrow">FERRAMENTAS DE MODERAÇÃO</span><h2 id="admin-ranking-heading">Rankings públicos</h2></div></div>
      <p>Reinicie a contagem do Quizz100 ou encerre a temporada atual do Top 100. Cada temporada de jogadores é arquivada permanentemente e pode ser consultada no seletor do ranking; nenhuma sessão ou tentativa é apagada.</p>
      <div className="admin-ranking-actions"><button className="secondary-btn" type="button" disabled={!!rankingBusy} onClick={() => void resetRanking('quizz100')}>{rankingBusy === 'quizz100' ? 'Reiniciando…' : 'Reiniciar Quizz100'}</button><button className="secondary-btn" type="button" disabled={!!rankingBusy} onClick={() => void resetRanking('players')}>{rankingBusy === 'players' ? 'Reiniciando…' : 'Reiniciar Top 100 de jogadores'}</button></div>
    </section>

    <AdminQuizCoverSettings onChanged={onDefaultCoverChanged} />
    <AdminQuizApprovals />

    <section className="admin-overview grid grid-cols-2 gap-3 xl:grid-cols-5" aria-label="Indicadores gerais">
      <article><span aria-hidden="true"><Users size={20} /></span><div><strong>{data.users}</strong><small>contas · {data.admins} admins</small></div></article>
      <article><span aria-hidden="true"><BookOpen size={20} /></span><div><strong>{data.quizzes}</strong><small>quizzes · {data.publishedQuizzes} publicados</small></div></article>
      <article><span aria-hidden="true"><GraduationCap size={20} /></span><div><strong>{data.completedAttempts}/{data.attempts}</strong><small>tentativas concluídas</small></div></article>
      <article><span aria-hidden="true"><Database size={20} /></span><div><strong>{data.totalExperience.toLocaleString('pt-BR')} XP</strong><small>{data.auditEvents} eventos registrados</small></div></article>
      <article className="admin-reports-overview"><span aria-hidden="true"><Flag size={20} /></span><div><strong>{data.openReports}</strong><small>denúncias abertas · {data.reports} no total</small></div><button type="button" onClick={onManageReports}>Abrir fila de denúncias</button></article>
    </section>

    <section className="admin-today-kpis grid grid-cols-1 md:grid-cols-3 gap-3" aria-label="Atividade registrada hoje">
      <article className="info-stat-card">
        <span className="info-stat-icon" aria-hidden="true"><UserPlus size={24} /></span>
        <div className="info-stat-content">
          <strong className="info-stat-number">+{data.registeredToday}</strong>
          <span className="info-stat-label">Cadastros hoje</span>
          <small className="info-stat-sub">Novos usuários na plataforma</small>
        </div>
      </article>
      <article className="info-stat-card">
        <span className="info-stat-icon" aria-hidden="true"><Activity size={24} /></span>
        <div className="info-stat-content">
          <strong className="info-stat-number">{data.usersAnsweredToday}</strong>
          <span className="info-stat-label">Usuários ativos hoje</span>
          <small className="info-stat-sub">Responderam pelo menos um quiz ou reel</small>
        </div>
      </article>
      <article className="info-stat-card">
        <span className="info-stat-icon" aria-hidden="true"><CheckCircle2 size={24} /></span>
        <div className="info-stat-content">
          <strong className="info-stat-number">{data.answersToday}</strong>
          <span className="info-stat-label">Respostas registradas hoje</span>
          <small className="info-stat-sub">{data.correctAnswersToday} acertos · {data.incorrectAnswersToday} erros</small>
        </div>
      </article>
    </section>

    {formattedDailyActivity.length > 0 && (
      <section className="admin-charts-section" aria-labelledby="admin-charts-heading">
        <div className="admin-section-heading">
          <div><span className="eyebrow"><BarChart3 size={16} aria-hidden="true" /> MÉTRICAS E DESEMPENHO</span><h2 id="admin-charts-heading">Gráficos de atividade e assertividade</h2></div>
        </div>
        <div className="admin-charts-grid grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="admin-chart-box">
            <h3>Atividade diária (últimos 7 dias)</h3>
            <p className="chart-subtext">Volume de respostas de quizzes e novos cadastros</p>
            <div className="chart-wrapper">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={formattedDailyActivity} margin={{ top: 12, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="formattedDate" fontSize={12} tickLine={false} />
                  <YAxis fontSize={12} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--paper)', borderRadius: '8px', border: '1px solid var(--line)', color: 'var(--ink)' }} />
                  <Legend />
                  <Bar dataKey="answers" name="Respostas" fill="#ea580c" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="registrations" name="Cadastros" fill="#0284c7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="admin-chart-box">
            <h3>Assertividade das respostas (últimos 7 dias)</h3>
            <p className="chart-subtext">Acertos vs erros no catálogo e no modo Reel</p>
            <div className="chart-wrapper">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={formattedDailyActivity} margin={{ top: 12, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="formattedDate" fontSize={12} tickLine={false} />
                  <YAxis fontSize={12} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--paper)', borderRadius: '8px', border: '1px solid var(--line)', color: 'var(--ink)' }} />
                  <Legend />
                  <Bar dataKey="correctAnswers" name="Acertos" fill="#16a34a" stackId="a" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="incorrectAnswers" name="Erros" fill="#dc2626" stackId="a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>
    )}

    <nav className="admin-data-nav" aria-label="Seções de dados administrativos">
      <a href="#admin-users">Contas</a><a href="#admin-favorites">Favoritos</a><a href="#admin-quizzes">Quizzes</a><a href="#admin-attempts">Tentativas</a><a href="#admin-reels">Reels</a><a href="#admin-audit">Auditoria</a>
    </nav>

    <section className="admin-data-section" id="admin-users" aria-labelledby="admin-users-heading">
      <div className="admin-section-heading"><div><span className="eyebrow">ACESSO E PROGRESSO</span><h2 id="admin-users-heading">Contas cadastradas <span className="table-count">{data.users}</span></h2></div>
        <form className="admin-player-search" role="search" onSubmit={event => void searchPlayers(event)}><label className="visually-hidden" htmlFor="admin-player-search-input">Pesquisar jogador por nome ou e-mail</label><input id="admin-player-search-input" type="search" placeholder="Nome ou e-mail do jogador" value={userSearch} onChange={event => setUserSearch(event.target.value)} /><button className="table-action" type="submit" disabled={searchingUsers}>{searchingUsers ? 'Buscando…' : 'Pesquisar'}</button>{userSearchResults && <button className="table-action" type="button" onClick={() => { setUserSearch(''); setUserSearchResults(null); }}>Limpar</button>}</form>
      </div>
      {userSearchResults && <p className="admin-search-count" role="status">{userSearchResults.length} resultado(s){userSearchResults.length === 50 ? ' · exibindo os primeiros 50' : ''}</p>}
      <div className="table-scroll"><table><caption className="visually-hidden">Todas as contas cadastradas e sua progressão</caption><thead><tr><th scope="col">Nome</th><th scope="col">E-mail</th><th scope="col">Cargo</th><th scope="col">Nível</th><th scope="col">XP</th><th scope="col">Quizzes · favoritos · tentativas</th><th scope="col">Itens equipados</th><th scope="col">Cadastro</th><th scope="col">Perfil</th></tr></thead><tbody>
        {(userSearchResults ?? data.userRecords).map(user => <tr key={user.id}><th scope="row">{user.name}</th><td>{user.email}</td><td><span className={'role-pill ' + (user.role === 'ADMIN' ? 'admin' : '')}>{user.role}</span></td><td>{user.level}</td><td>{user.experience.toLocaleString('pt-BR')}</td><td>{user.quizzes} · {user.favorites} · {user.attempts}</td><td>{user.equippedBorder} · {user.equippedFont}</td><td>{formatDate(user.createdAt)}</td><td><div className="admin-player-row-actions"><button className="table-action" type="button" onClick={() => void editPlayer(user.id)}>{playerLoading === user.id ? 'Abrindo…' : playerProfile?.id === user.id ? 'Editando' : 'Editar'}</button><button className="table-action" type="button" onClick={() => { setProgressionPlayerId(null); setKnowledgePlayerId(user.id); }}>Domínio</button><button className="table-action" type="button" onClick={() => { setKnowledgePlayerId(null); setProgressionPlayerId(user.id); }}>Árvore</button></div></td></tr>)}
      </tbody></table></div>
      {!userSearchResults && pagination('users', data.users)}
      {userSearchResults?.length === 0 && <p className="empty-inline">Nenhum jogador encontrado com esse nome ou e-mail.</p>}
      {knowledgePlayerId && <KnowledgeMap userId={knowledgePlayerId} embedded onClose={() => setKnowledgePlayerId(null)} />}
      {progressionPlayerId && <ProgressionTree userId={progressionPlayerId} embedded onClose={() => setProgressionPlayerId(null)} />}
      {playerProfile && <form className="admin-player-editor" onSubmit={savePlayer}>
        <div className="admin-section-heading"><div><span className="eyebrow">EDIÇÃO ADMINISTRATIVA</span><h3>Perfil de {playerProfile.name}</h3><p>Nível {playerProfile.level} · {playerProfile.experience.toLocaleString('pt-BR')} XP</p></div><button className="table-action" type="button" onClick={() => setPlayerProfile(null)}>Fechar</button></div>
        <div className="admin-player-fields">
          <label>Nome<input required minLength={2} maxLength={80} value={playerProfile.name} onChange={event => setPlayerProfile({ ...playerProfile, name: event.target.value })} /></label>
          <label>E-mail<input required type="email" maxLength={254} value={playerProfile.email} onChange={event => setPlayerProfile({ ...playerProfile, email: event.target.value })} /></label>
          <label>Nível (1–75)<input required type="number" min={1} max={75} value={playerProfile.level} onChange={event => { const level = Number(event.target.value); setPlayerProfile({ ...playerProfile, level, experience: Math.max(0, (level - 1) * 100) }); }} /></label>
          <label>Borda equipada<select value={playerProfile.equippedBorder} onChange={event => setPlayerProfile({ ...playerProfile, equippedBorder: event.target.value })}><option value="border-level-1">Estudante</option><option value="border-bronze">Bronze</option><option value="border-silver">Prata</option><option value="border-gold">Dourada</option><option value="border-ruby">Rubi</option><option value="border-obsidian">Obsidiana</option><option value="border-diamond">Diamante</option><option value="border-neon">Neon</option><option value="border-crown">Coroa</option></select></label>
          <label>Fonte equipada<select value={playerProfile.equippedFont} onChange={event => setPlayerProfile({ ...playerProfile, equippedFont: event.target.value })}><option value="font-default">Padrão</option><option value="font-leaf">Folha</option><option value="font-ocean">Oceano</option><option value="font-violet">Violeta</option><option value="font-crimson">Carmesim</option><option value="font-gold">Dourada</option><option value="font-ice">Gelo</option><option value="font-emerald">Esmeralda</option></select></label>
          <label>Instagram<input maxLength={250} value={playerProfile.instagramUrl} onChange={event => setPlayerProfile({ ...playerProfile, instagramUrl: event.target.value })} /></label>
          <label>YouTube<input maxLength={250} value={playerProfile.youtubeUrl} onChange={event => setPlayerProfile({ ...playerProfile, youtubeUrl: event.target.value })} /></label>
          <label>Twitch<input maxLength={250} value={playerProfile.twitchUrl} onChange={event => setPlayerProfile({ ...playerProfile, twitchUrl: event.target.value })} /></label>
          <label className="admin-player-wide">Bio pública<textarea maxLength={220} rows={3} value={playerProfile.publicBio} onChange={event => setPlayerProfile({ ...playerProfile, publicBio: event.target.value })} /></label>
          <div className="admin-player-image"><span>Foto de perfil</span>{playerProfile.avatarDataUrl && <img src={playerProfile.avatarDataUrl} alt="Prévia da foto de perfil" />}<label className="profile-avatar-edit"><ImagePlus size={15} aria-hidden="true" /> Escolher foto<input type="file" accept="image/*" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void updatePlayerImage('avatarDataUrl', file); }} /></label>{playerProfile.avatarDataUrl && <button className="table-action" type="button" onClick={() => setPlayerProfile({ ...playerProfile, avatarDataUrl: null })}>Remover foto</button>}</div>
          <div className="admin-player-image admin-player-cover"><span>Capa do perfil</span>{playerProfile.publicCoverDataUrl && <img src={playerProfile.publicCoverDataUrl} alt="Prévia da capa do perfil" />}<label className="profile-avatar-edit"><ImagePlus size={15} aria-hidden="true" /> Escolher capa<input type="file" accept="image/*" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void updatePlayerImage('publicCoverDataUrl', file); }} /></label>{playerProfile.publicCoverDataUrl && <button className="table-action" type="button" onClick={() => setPlayerProfile({ ...playerProfile, publicCoverDataUrl: null })}>Remover capa</button>}</div>
        </div>
        <button className="primary-btn" type="submit" disabled={playerSaving}><Save size={16} aria-hidden="true" /> {playerSaving ? 'Salvando…' : 'Salvar perfil'}</button>
      </form>}
    </section>

    <section className="admin-data-section" id="admin-favorites" aria-labelledby="admin-favorites-heading">
      <div className="admin-section-heading"><div><span className="eyebrow">PREFERÊNCIAS DOS USUÁRIOS</span><h2 id="admin-favorites-heading">Favoritos salvos <span className="table-count">{data.favorites}</span></h2></div></div>
      <div className="table-scroll"><table><caption className="visually-hidden">Todos os quizzes favoritados por usuários</caption><thead><tr><th scope="col">Pessoa</th><th scope="col">E-mail</th><th scope="col">Quiz</th><th scope="col">Salvo em</th></tr></thead><tbody>
        {data.favoriteRecords.map((favorite, index) => <tr key={favorite.userId + '-' + favorite.quizId + '-' + index}><th scope="row">{favorite.userName}</th><td>{favorite.userEmail}</td><td>{favorite.quizTitle}</td><td>{formatDate(favorite.createdAt)}</td></tr>)}
      </tbody></table></div>
      {pagination('favorites', data.favorites)}
    </section>

    <section className="admin-data-section" id="admin-quizzes" aria-labelledby="admin-quizzes-heading">
      <div className="admin-section-heading"><div><span className="eyebrow">CATÁLOGO E AUTORIA</span><h2 id="admin-quizzes-heading">Todos os quizzes <span className="table-count">{data.quizzes}</span></h2></div></div>
      <div className="table-scroll"><table><caption className="visually-hidden">Quizzes publicados e arquivados</caption><thead><tr><th scope="col">Título</th><th scope="col">Categoria</th><th scope="col">Dificuldade</th><th scope="col">Autor</th><th scope="col">Perguntas</th><th scope="col">Estado</th><th scope="col">Criação</th><th scope="col">Conteúdo</th></tr></thead><tbody>
        {data.quizRecords.map(quiz => <Fragment key={quiz.id}><tr><th scope="row">{quiz.title}</th><td>{quiz.category}</td><td>{quiz.difficulty}</td><td>{quiz.authorName ?? 'Quiz de catálogo'}</td><td>{quiz.questionCount}</td><td><span className={'role-pill ' + (quiz.approvalStatus==='PENDING'?'pending':quiz.approvalStatus==='REJECTED'?'archived':quiz.published?'':'archived')}>{quiz.approvalStatus==='PENDING'?'Aguardando aprovação':quiz.approvalStatus==='REJECTED'?'Recusado':quiz.published?'Publicado':'Arquivado'}</span></td><td>{formatDate(quiz.createdAt)}</td><td><button className="table-action" type="button" aria-expanded={quizDetail?.id === quiz.id} onClick={() => void toggleQuizDetail(quiz.id)}>{quizDetailLoading === quiz.id ? 'Abrindo…' : quizDetail?.id === quiz.id ? 'Fechar' : 'Perguntas'}</button></td></tr>
          {quizDetail?.id === quiz.id && <tr><td colSpan={8}><section className="answer-detail" aria-label={'Conteúdo do quiz ' + quiz.title}><h3>{quizDetail.title}</h3><p>{quizDetail.description}</p><ol>{quizDetail.questions.map((question, index) => <li key={question.id}><strong>{index + 1}. {question.text}</strong><ul>{question.options.map(option => <li key={option.id}>{option.text}{option.correct ? ' · Resposta correta' : ''}</li>)}</ul>{question.explanation && <small>{question.explanation}</small>}</li>)}</ol></section></td></tr>}</Fragment>)}
      </tbody></table></div>
      {pagination('quizzes', data.quizzes)}
    </section>

    <section className="admin-data-section" id="admin-attempts" aria-labelledby="admin-attempts-heading">
      <div className="admin-section-heading"><div><span className="eyebrow">RESULTADOS DE APRENDIZAGEM</span><h2 id="admin-attempts-heading">Todas as tentativas <span className="table-count">{data.attempts}</span></h2></div></div>
      <div className="table-scroll"><table><caption className="visually-hidden">Tentativas dos usuários e visitantes</caption><thead><tr><th scope="col">Quiz</th><th scope="col">Pessoa</th><th scope="col">Resultado</th><th scope="col">Tempo</th><th scope="col">Início</th><th scope="col">Conclusão</th><th scope="col">Dados</th></tr></thead><tbody>
        {data.attemptRecords.map(attempt => <Fragment key={attempt.id}><tr><th scope="row">{attempt.quizTitle}</th><td>{attempt.userName ? <>{attempt.userName}<small className="table-subtext">{attempt.userEmail}</small></> : 'Visitante'}</td><td>{attempt.finishedAt ? attempt.correctCount + '/' + attempt.totalQuestions + ' · ' + attempt.score + ' pts' : 'Em andamento'}</td><td><span><Clock3 size={14} aria-hidden="true" /> {attempt.timeSpentSeconds} s</span></td><td>{formatDate(attempt.startedAt)}</td><td>{formatDate(attempt.finishedAt)}</td><td><button className="table-action" type="button" onClick={() => void toggleAttemptDetail(attempt.id)}>{detailLoading === attempt.id ? 'Abrindo…' : attemptDetail?.attempt.id === attempt.id ? 'Fechar' : 'Respostas'}</button></td></tr>
          {attemptDetail?.attempt.id === attempt.id && <tr><td colSpan={7}><section className="answer-detail" aria-label={'Respostas da tentativa de ' + attempt.quizTitle}><h3>Respostas e correção</h3>{attemptDetail.answers.length ? <ol>{attemptDetail.answers.map(answer => <li key={answer.id}><strong>{answer.question}</strong><span>Sua resposta: {answer.selectedAnswer ?? 'Sem resposta'} · Correta: {answer.correctAnswer}</span>{answer.explanation && <small>{answer.explanation}</small>}</li>)}</ol> : <p>Esta tentativa ainda não tem respostas concluídas.</p>}</section></td></tr>}</Fragment>)}
      </tbody></table></div>
      {pagination('attempts', data.attempts)}
    </section>

    <section className="admin-data-section" id="admin-reels" aria-labelledby="admin-reels-heading">
      <div className="admin-section-heading"><div><span className="eyebrow">SEQUÊNCIAS INFINITAS</span><h2 id="admin-reels-heading">Modo Reel <span className="table-count">{data.reelSessions}</span></h2></div></div>
      <div className="reel-admin-stats" aria-label="Indicadores do modo Reel"><article><strong>{data.reelAnswered}</strong><span>respostas</span></article><article><strong>{data.reelCorrect}</strong><span>acertos</span></article><article><strong>{data.reelIncorrect}</strong><span>erros</span></article><article><strong>{data.reelExperience.toLocaleString('pt-BR')} XP</strong><span>XP concedidos no Reel</span></article></div>
      <div className="table-scroll"><table><caption className="visually-hidden">Sessões Reel de todos os usuários</caption><thead><tr><th scope="col">Pessoa</th><th scope="col">Categorias</th><th scope="col">Respostas</th><th scope="col">Acertos · erros</th><th scope="col">Combo máximo</th><th scope="col">XP</th><th scope="col">Início</th><th scope="col">Estado</th><th scope="col">Detalhes</th></tr></thead><tbody>
        {data.reelSessionRecords.map(reel => <Fragment key={reel.id}><tr><th scope="row">{reel.userName}<small className="table-subtext">{reel.userEmail}</small></th><td>{reel.categories || '—'}</td><td>{reel.totalQuestions}</td><td>{reel.correctCount} · {reel.incorrectCount}</td><td>{reel.bestCombo}x</td><td>{reel.totalExperience}</td><td>{formatDate(reel.startedAt)}</td><td><span className={'role-pill ' + (reel.status==='FINISHED'?'':'archived')}>{reel.status==='FINISHED'?'Encerrado':'Em andamento'}</span></td><td><button className="table-action" type="button" aria-expanded={reelDetail?.session.id===reel.id} onClick={() => void toggleReelDetail(reel.id)}>{reelDetailLoading===reel.id?'Abrindo…':reelDetail?.session.id===reel.id?'Fechar':'Respostas'}</button></td></tr>
          {reelDetail?.session.id===reel.id && <tr><td colSpan={9}><section className="answer-detail" aria-label={'Respostas da sessão Reel de '+reel.userName}><h3>Respostas da sequência</h3>{reelDetail.answers.length?<ol>{reelDetail.answers.map(answer=><li key={answer.id}><strong>{answer.question}</strong><span>{answer.correct?'Acerto':'Erro'} · resposta: {answer.selectedAnswer??'Sem resposta'} · correta: {answer.correctAnswer}</span><small>Combo {answer.comboAfter}x · +{answer.experienceGained} XP · {answer.timeTakenSeconds}s{answer.explanation?' · '+answer.explanation:''}</small></li>)}</ol>:<p>Nenhuma resposta registrada nesta sessão.</p>}</section></td></tr>}</Fragment>)}
      </tbody></table></div>
      {pagination('reels', data.reelSessions)}
      {!data.reelSessionRecords.length && <p className="empty-inline">As sessões Reel dos usuários aparecerão aqui.</p>}
    </section>

    <section className="admin-data-section" id="admin-audit" aria-labelledby="admin-audit-heading">
      <div className="admin-section-heading"><div><span className="eyebrow">RASTREABILIDADE</span><h2 id="admin-audit-heading">Log de auditoria <span className="table-count">{auditTotal??data.auditEvents}</span></h2></div></div>
      <div className="audit-tabs" role="tablist" aria-label="Filtrar eventos de auditoria">
        {auditFilters.map((tab,index)=><button key={tab.id} id={`audit-tab-${tab.id.toLowerCase()}`} type="button" role="tab" aria-selected={auditFilter===tab.id} aria-controls="admin-audit-table-panel" tabIndex={auditFilter===tab.id?0:-1} className={auditFilter===tab.id?'active':''} disabled={loadingPage==='audit'} onClick={()=>selectAuditFilter(tab.id)} onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const nextIndex=event.key==='Home'?0:event.key==='End'?auditFilters.length-1:(index+(event.key==='ArrowRight'?1:-1)+auditFilters.length)%auditFilters.length;const next=auditFilters[nextIndex];event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#audit-tab-${next.id.toLowerCase()}`)?.focus();selectAuditFilter(next.id);}}>{tab.label}</button>)}
      </div>
      <div id="admin-audit-table-panel" role="tabpanel" aria-labelledby={`audit-tab-${auditFilter.toLowerCase()}`} tabIndex={0}>
        <div className="table-scroll"><table><caption className="visually-hidden">Registro de ações de todas as contas</caption><thead><tr><th scope="col">Data</th><th scope="col">Ator</th><th scope="col">Cargo</th><th scope="col">Ação</th><th scope="col">Recurso</th><th scope="col">Detalhes</th></tr></thead><tbody>
          {data.auditEventsAll.map(event => {
            const actor = event.actorName ? event.actorName + (event.actorEmail ? ' · ' + event.actorEmail : '') : event.actorId ? `Conta ${event.actorId.slice(0, 8)}` : 'Sistema';
            return <tr key={event.id}><td>{formatDate(event.createdAt)}</td><td>{actor}</td><td><span className={'role-pill ' + (event.actorRole === 'ADMIN' ? 'admin' : '')}>{event.actorRole}</span></td><td><span className={getActionClass(event.action)}>{actionLabel[event.action] ?? event.action}</span></td><td>{event.resourceType}{event.resourceId ? ' · ' + event.resourceId : ''}</td><td>{event.details || '—'}</td></tr>;
          })}
          {!data.auditEventsAll.length&&<tr><td colSpan={6}><p className="audit-empty-state">Nenhum evento nesta categoria ainda.</p></td></tr>}
        </tbody></table></div>
      </div>
      {pagination('audit', auditTotal??data.auditEvents)}
    </section>
  </main>;
}

