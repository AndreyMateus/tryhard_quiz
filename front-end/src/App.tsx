import { useEffect, useMemo, useRef, useState } from 'react';
import Reveal, { type RevealApi } from 'reveal.js';
import 'reveal.js/reveal.css';
import { ArrowLeft, ArrowRight, Atom, BookOpen, Check, Clock3, Edit3, FileDown, Flag, Flame, FlaskConical, Globe2, GraduationCap, Heart, Landmark, Lightbulb, LogIn, Menu, Moon, Search, Share2, Sun, Trash2, TrendingUp, Trophy, UserRound, UsersRound, X, Zap } from 'lucide-react';
import { apiFetch, getToken, responseMessage, saveToken, SessionUser } from './api';
import AuthDialog from './AuthDialog';
import AdminStudio from './AdminStudio';
import AdminDashboard from './AdminDashboard';
import Dashboard from './Dashboard';
import Profile from './Profile';
import Reels from './Reels';
import Breadcrumbs from './Breadcrumbs';
import Leaderboard from './Leaderboard';
import ThemePicker, { isThemeId, ThemeId } from './ThemePicker';
import ProfileMenu from './ProfileMenu';
import SocialLinks from './SocialLinks';
import PublicProfile from './PublicProfile';
import AdminReports from './AdminReports';
import ReportDialog, { ReportTarget } from './ReportDialog';
import AdminNotifications from './AdminNotifications';
import { NotificationListResponse, SystemNotification } from './notifications';
import Quizz100 from './Quizz100';
import ReviewMistakes from './ReviewMistakes';
import LearningInsights from './LearningInsights';
import DailyChallenge from './DailyChallenge';
import WelcomeTour from './WelcomeTour';
import KnowledgeMap from './KnowledgeMap';
import ProgressionTree from './ProgressionTree';
import TeacherMode from './TeacherMode';
import QuizTrail from './QuizTrail';
import type { TrailQuiz } from './QuizTrail';
import DiagnosticMode from './DiagnosticMode';
import GroupLearning from './GroupLearning';
import ForumPage from './ForumPage';
import { buildQuizResultPdf } from './quizResultPdf';

type Option = { id: string; text: string };
type Question = { id: string; text: string; options: Option[] };
type Quiz = { id: string; title: string; description: string; category: string; difficulty: 'Fácil' | 'Médio' | 'Difícil'; time: number; questionCount: number; questions: Question[]; color: string; icon: typeof Atom; tag: string; coverDataUrl: string | null; authorId: string | null; authorName: string; attemptId?: string };
type Review = { questionId: string; question: string; selectedAnswer: string | null; correctAnswer: string; correct: boolean; explanation: string; timeTaken: number };
type Evaluation = { attemptId: string; score: number; totalQuestions: number; timeSpentSeconds: number; experienceGained: number; dailyChallengeBonusXp?: number; reviews: Review[] };
type QuizCardDto = Omit<Quiz, 'questions' | 'icon' | 'attemptId'>;
type StartedAttemptDto = { attemptId: string; quizId: string; title: string; category: string; time: number; questions: Question[] };
type ActiveQuizTrail = { quizIds: string[]; currentIndex: number };
const letters = ['A', 'B', 'C', 'D'];
const iconFor = (category: string) => category === 'Ciência' ? Atom : category === 'Geografia' ? Globe2 : category === 'Arte & cultura' ? Landmark : category === 'Literatura' ? BookOpen : category === 'Tecnologia' ? Lightbulb : FlaskConical;

async function migrateLocalAvatar(user: SessionUser): Promise<SessionUser> {
  const legacyAvatar = window.localStorage.getItem('quizly-avatar');
  if (user.avatarDataUrl || !legacyAvatar?.startsWith('data:image/jpeg;base64,') || legacyAvatar.length > 700_000) return user;
  try {
    const response = await apiFetch('/api/users/me/avatar', { method: 'PUT', body: JSON.stringify({ avatarDataUrl: legacyAvatar }) });
    if (!response.ok) return user;
    const result = await response.json() as { avatarDataUrl: string };
    window.localStorage.removeItem('quizly-avatar');
    return { ...user, avatarDataUrl: result.avatarDataUrl };
  } catch { return user; }
}

export default function App() {
  const [category, setCategory] = useState('Todos');
  const [difficulty, setDifficulty] = useState('Todas');
  const [search, setSearch] = useState('');
  const [searchPlaceholder, setSearchPlaceholder] = useState('Buscar: quizzes');
  const [active, setActive] = useState<Quiz | null>(null);
  const [startingQuiz, setStartingQuiz] = useState<Quiz | null>(null);
  const quizStartRequestRef = useRef(0);
  const [index, setIndex] = useState(0);
  const [selectedByQuestion, setSelectedByQuestion] = useState<Record<string, string>>({});
  const revealContainerRef = useRef<HTMLDivElement>(null);
  const revealApiRef = useRef<RevealApi | null>(null);
  const currentIndexRef = useRef(0);
  const confirmedQuestionsRef = useRef(new Set<number>());
  const [answers, setAnswers] = useState<{ questionId: string; selectedOptionId: string | null; timeTaken: number }[]>([]);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const selectionsRef = useRef(selectedByQuestion);
  selectionsRef.current = selectedByQuestion;
  const [seconds, setSeconds] = useState(20);
  const secondsRef = useRef(seconds);
  secondsRef.current = seconds;
  const [finished, setFinished] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [catalog, setCatalog] = useState<Quiz[]>([]);
  const [defaultQuizCover, setDefaultQuizCover] = useState('/default-quiz-cover.png');
  const [categories, setCategories] = useState<string[]>([]);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [resultPdfMessage, setResultPdfMessage] = useState('');
  const [sharingResultPdf, setSharingResultPdf] = useState(false);
  const [apiError, setApiError] = useState('');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [avatarDataUrl, setAvatarDataUrl] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [welcomeTourOpen, setWelcomeTourOpen] = useState(false);
  const [welcomeTourStepId, setWelcomeTourStepId] = useState('search');
  const [pendingQuiz, setPendingQuiz] = useState<Quiz | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [adminDashboardOpen, setAdminDashboardOpen] = useState(false);
  const [adminNotificationsOpen, setAdminNotificationsOpen] = useState(false);
  const [adminReportsOpen, setAdminReportsOpen] = useState(false);
  const [myStudioOpen, setMyStudioOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [publicProfileId, setPublicProfileId] = useState<string | null>(null);
  const [adminEditTarget, setAdminEditTarget] = useState<string | undefined>();
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [quizContextMenu, setQuizContextMenu] = useState<{ quizId: string; quizTitle: string; authorId: string | null; x: number; y: number } | null>(null);
  const [reelsOpen, setReelsOpen] = useState(false);
  const [reelSessionActive, setReelSessionActive] = useState(false);
  const [reelViewKey, setReelViewKey] = useState(0);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [quizz100Open, setQuizz100Open] = useState(false);
  const [knowledgeMapOpen, setKnowledgeMapOpen] = useState(false);
  const [progressionTreeOpen, setProgressionTreeOpen] = useState(false);
  const [teacherModeOpen, setTeacherModeOpen] = useState(false);
  const [quizTrailOpen, setQuizTrailOpen] = useState(false);
  const [groupLearningOpen, setGroupLearningOpen] = useState(false);
  const [forumOpen, setForumOpen] = useState(false);
  const [quizTrailIds, setQuizTrailIds] = useState<string[]>([]);
  const [activeQuizTrail, setActiveQuizTrail] = useState<ActiveQuizTrail | null>(null);
  const [diagnosticModeOpen, setDiagnosticModeOpen] = useState(false);
  const [learningPage, setLearningPage] = useState<'review' | 'insights' | 'daily' | null>(null);
  const [reelMode, setReelMode] = useState<'REEL' | 'TRYHARD' | 'SURVIVAL' | 'BOSS20'>('REEL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [palette, setPalette] = useState<ThemeId>(() => {
    const saved = window.localStorage.getItem('quizly-palette');
    return isThemeId(saved) ? saved : 'tryhard';
  });
  const [fontScale, setFontScale] = useState(() => {
    const saved = Number(window.localStorage.getItem('quizly-font-scale'));
    return [80, 90, 100, 110, 120, 130, 140, 150].includes(saved) ? saved : 100;
  });
  const [highContrast, setHighContrast] = useState(() => window.localStorage.getItem('quizly-high-contrast') === 'true');
  const fontBaseSizes = useRef(new WeakMap<HTMLElement, number>());
  const [isDark, setIsDark] = useState(() => {
    const saved = window.localStorage.getItem('quizly-dark-mode');
    if (saved === 'true' || saved === 'false') return saved === 'true';
    const legacy = window.localStorage.getItem('quizly-theme');
    return legacy ? legacy === 'dark' : true;
  });
  const previousView = useRef('');

  useEffect(()=>{
    const cancel=(event:Event)=>event.preventDefault();
    const onSelection=(event:Event)=>{const target=event.target;if(target instanceof Element&&target.closest('input,textarea,select,[contenteditable="true"]'))return;event.preventDefault();};
    const onKeyDown=(event:KeyboardEvent)=>{
      const key=event.key.toLowerCase(),modifier=event.ctrlKey||event.metaKey;
      const clipboard=modifier&&(key==='c'||key==='v');
      const devtools=key==='f12'||(modifier&&event.shiftKey&&(key==='i'||key==='j'||key==='c'))||(modifier&&key==='u');
      if(clipboard||devtools){event.preventDefault();event.stopPropagation();}
    };
    document.addEventListener('copy',cancel,true);
    document.addEventListener('cut',cancel,true);
    document.addEventListener('paste',cancel,true);
    document.addEventListener('selectstart',onSelection,true);
    document.addEventListener('contextmenu',cancel,true);
    window.addEventListener('keydown',onKeyDown,true);
    return()=>{document.removeEventListener('copy',cancel,true);document.removeEventListener('cut',cancel,true);document.removeEventListener('paste',cancel,true);document.removeEventListener('selectstart',onSelection,true);document.removeEventListener('contextmenu',cancel,true);window.removeEventListener('keydown',onKeyDown,true);};
  },[]);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const response = await apiFetch('/api/notifications');
      if (!response.ok) return;
      const result = await response.json() as NotificationListResponse;
      setNotifications(result.notifications);
      setUnreadNotificationCount(result.unreadCount);
    } catch { /* The next refresh will retry without blocking the page. */ }
  };

  const markNotificationRead = async (id: string) => {
    try {
      const response = await apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
      if (!response.ok) return;
      setNotifications(current => current.map(notification => notification.id === id ? { ...notification, read: true } : notification));
      setUnreadNotificationCount(current => Math.max(0, current - 1));
    } catch { /* Keep the notification unread if the request fails. */ }
  };

  useEffect(() => {
    if (!user) { setNotifications([]); setUnreadNotificationCount(0); return; }
    let active = true;
    let controller:AbortController|null=null;
    let reconnectTimer:number|undefined;
    const refresh = async () => {
      try {
        const response = await apiFetch('/api/notifications');
        if (!response.ok) return;
        const result = await response.json() as NotificationListResponse;
        if (active) { setNotifications(result.notifications); setUnreadNotificationCount(result.unreadCount); }
      } catch { /* Retry on the next interval. */ }
    };
    const connect=async()=>{
      while(active) {
        controller=new AbortController();
        try {
          const response=await apiFetch('/api/notifications/stream',{headers:{Accept:'text/event-stream'},signal:controller.signal});
          if(!response.ok||!response.body) throw new Error('Notificações em tempo real indisponíveis');
          const reader=response.body.getReader(),decoder=new TextDecoder();
          let buffer='';
          while(active) {
            const {value,done}=await reader.read();
            if(done)break;
            buffer+=decoder.decode(value,{stream:true}).replace(/\r\n/g,'\n');
            let boundary=buffer.indexOf('\n\n');
            while(boundary>=0) {
              const eventFrame=buffer.slice(0,boundary);
              buffer=buffer.slice(boundary+2);
              if(eventFrame.includes('event: notification-created')||eventFrame.includes('event: notification-deleted')||eventFrame.includes('event: notification-read')) void refresh();
              boundary=buffer.indexOf('\n\n');
            }
          }
        } catch { /* A conexão é retomada automaticamente. */ }
        if(active) await new Promise<void>(resolve=>{reconnectTimer=window.setTimeout(resolve,2500);});
      }
    };
    void refresh();
    void connect();
    return () => { active = false; controller?.abort();if(reconnectTimer!==undefined)window.clearTimeout(reconnectTimer); };
  }, [user?.id]);

  useEffect(() => {
    if (!quizContextMenu) return;
    const onPointerDown = (event: PointerEvent) => { if (!(event.target instanceof Element) || !event.target.closest('.quiz-context-menu')) setQuizContextMenu(null); };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setQuizContextMenu(null); };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => { window.removeEventListener('pointerdown', onPointerDown); window.removeEventListener('keydown', onKeyDown); };
  }, [quizContextMenu]);

  useEffect(() => {
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    document.documentElement.dataset.palette = palette;
    document.documentElement.classList.toggle('dark', isDark);
    window.localStorage.setItem('quizly-dark-mode', String(isDark));
    window.localStorage.setItem('quizly-palette', palette);
    window.localStorage.setItem('quizly-theme', isDark ? 'dark' : 'light');
  }, [isDark, palette]);

  useEffect(() => {
    const selector = 'h1,h2,h3,h4,h5,h6,p,small,strong,em,button,a,label,li,td,th,time,legend,summary,figcaption,blockquote,dt,dd,.admin-info-tooltip,.admin-dashboard-page .action-badge,.admin-dashboard-page .role-pill,.admin-dashboard-page .table-count,.admin-dashboard-page .admin-pagination span,.group-learning-page,.group-learning-page span,.group-learning-page input,.group-learning-page textarea,.group-learning-page select,.group-message,.group-live,.group-chat-live,.group-team-empty,.group-admin-readonly';
    const baseSizes = fontBaseSizes.current;
    document.documentElement.style.removeProperty('font-size');
    const applyScale = (scope: ParentNode) => {
      const elements = Array.from(scope.querySelectorAll<HTMLElement>(selector));
      if (scope instanceof HTMLElement && scope.matches(selector)) elements.unshift(scope);
      elements.sort((a,b) => {
        for (let node=a;node;node=node.parentElement!) if(node===b)return 1;
        for (let node=b;node;node=node.parentElement!) if(node===a)return -1;
        return 0;
      });
      for (const element of elements) {
        let base = baseSizes.get(element);
        if (base === undefined) {
          const computed = Number.parseFloat(getComputedStyle(element).fontSize);
          const parent = element.parentElement;
          const parentBase = parent ? baseSizes.get(parent) : undefined;
          const parentSize = parent ? Number.parseFloat(getComputedStyle(parent).fontSize) : 0;
          base = parentBase !== undefined && Math.abs(computed-parentSize)<0.1 ? parentBase : computed;
          baseSizes.set(element,base);
        }
        element.style.fontSize = `${base * fontScale / 100}px`;
      }
    };
    applyScale(document.body);
    const observer = new MutationObserver(records => {
      for (const record of records) for (const node of Array.from(record.addedNodes)) {
        if (node instanceof HTMLElement) applyScale(node);
      }
    });
    observer.observe(document.body,{childList:true,subtree:true});
    window.localStorage.setItem('quizly-font-scale', String(fontScale));
    return () => observer.disconnect();
  }, [fontScale]);

  useEffect(() => {
    document.documentElement.dataset.contrast = highContrast ? 'high' : 'normal';
    window.localStorage.setItem('quizly-high-contrast', String(highContrast));
  }, [highContrast]);

  const refreshCatalog = async () => {
    try {
      const [quizResponse, categoryResponse] = await Promise.all([apiFetch('/api/quizzes'), apiFetch('/api/categories')]);
      if (!quizResponse.ok || !categoryResponse.ok) throw new Error();
      const items = await quizResponse.json() as QuizCardDto[];
      const categoryItems = await categoryResponse.json() as string[];
      setCatalog(items.map(item => ({ ...item, questions: [], icon: iconFor(item.category) })));
      setCategories(categoryItems);
      setApiError('');
    } catch {
      setApiError('Não foi possível conectar ao backend. Inicie a API Java e atualize a página.');
    }
  };

  useEffect(() => {
    void refreshCatalog();
    apiFetch('/api/settings/quiz-cover').then(async response => {
      if (!response.ok) return;
      const setting = await response.json() as { coverDataUrl: string | null };
      setDefaultQuizCover(setting.coverDataUrl || '/default-quiz-cover.png');
    }).catch(() => {});
    if (getToken()) {
      apiFetch('/api/auth/me').then(async response => {
        if (!response.ok) throw new Error();
        const currentUser = await migrateLocalAvatar(await response.json() as SessionUser);
        setUser(currentUser);
        setAvatarDataUrl(currentUser.avatarDataUrl ?? '');
        const favoritesResponse = await apiFetch('/api/favorites/mine');
        if (favoritesResponse.ok) setFavorites(await favoritesResponse.json() as string[]);
        setFavoritesLoaded(true);
      }).catch(() => {
        saveToken(null);
        setUser(null);
        setFavorites([]);
        setFavoritesLoaded(false);
      });
    }
  }, []);

  const searchSuggestions = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    if (!term) return [];
    const suggestions = new Map<string, string>();
    for (const quiz of catalog) {
      if (quiz.title.toLocaleLowerCase('pt-BR').includes(term)) suggestions.set(quiz.title, `Quiz · ${quiz.category}`);
      if (quiz.category.toLocaleLowerCase('pt-BR').includes(term)) suggestions.set(quiz.category, 'Categoria');
      if (quiz.authorName.toLocaleLowerCase('pt-BR').includes(term)) suggestions.set(quiz.authorName, 'Criador');
    }
    return [...suggestions.entries()]
      .sort(([left], [right]) => Number(!left.toLocaleLowerCase('pt-BR').startsWith(term)) - Number(!right.toLocaleLowerCase('pt-BR').startsWith(term)))
      .slice(0, 8)
      .map(([value, label]) => ({ value, label }));
  }, [catalog, search]);

  useEffect(() => {
    const examples = ['história', 'ciência', 'Brasil', 'Instituto Cyrela'];
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setSearchPlaceholder('Busque um tema ou quiz');
      return;
    }
    let exampleIndex = 0;
    let characterIndex = 0;
    let deleting = false;
    let timer = 0;
    const animate = () => {
      const example = examples[exampleIndex];
      if (!deleting) {
        characterIndex += 1;
        setSearchPlaceholder(`Buscar: ${example.slice(0, characterIndex)}`);
        if (characterIndex === example.length) {
          deleting = true;
          timer = window.setTimeout(animate, 1100);
          return;
        }
        timer = window.setTimeout(animate, 85);
        return;
      }
      characterIndex -= 1;
      setSearchPlaceholder(characterIndex > 0 ? `Buscar: ${example.slice(0, characterIndex)}` : 'Busque um tema ou quiz');
      if (characterIndex === 0) {
        deleting = false;
        exampleIndex = (exampleIndex + 1) % examples.length;
        timer = window.setTimeout(animate, 550);
        return;
      }
      timer = window.setTimeout(animate, 42);
    };
    timer = window.setTimeout(animate, 700);
    return () => window.clearTimeout(timer);
  }, []);

  const filtered = useMemo(() => catalog.filter(quiz =>
    (category === 'Todos' || quiz.category === category) &&
    (difficulty === 'Todas' || quiz.difficulty === difficulty) &&
    ([quiz.title, quiz.description, quiz.category, quiz.authorName].some(value => value.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))) || !search.trim()) &&
    (!onlyFavorites || favorites.includes(quiz.id))
  ), [catalog, category, difficulty, search, onlyFavorites, favorites]);

  const current = active?.questions[index];
  const selected = current ? selectedByQuestion[current.id] ?? null : null;

  useEffect(() => {
    const element = revealContainerRef.current;
    if (!active || finished || !element) return;
    const reveal = new Reveal(element, {
      view: 'scroll',
      scrollActivationWidth: 0,
      scrollLayout: 'full',
      scrollSnap: 'mandatory',
      scrollProgress: false,
      embedded: true,
      width: '100%',
      height: '100%',
      center: false,
      controls: false,
      progress: false,
      keyboard: false,
      touch: true,
      hash: false,
      history: false,
      transition: 'slide',
      transitionSpeed: 'fast',
    });
    const handleSlideChanged = (rawEvent: Event) => {
      const slideIndex = (rawEvent as Event & { indexh: number }).indexh;
      const previousIndex = currentIndexRef.current;
      if (slideIndex > previousIndex) {
        if (slideIndex !== previousIndex + 1) {
          reveal.slide(previousIndex + 1, 0);
          return;
        }
        if (!confirmedQuestionsRef.current.has(previousIndex)) {
          const question = active.questions[previousIndex];
          const nextAnswers = [...answersRef.current];
          nextAnswers[previousIndex] = { questionId: question.id, selectedOptionId: selectionsRef.current[question.id] ?? null, timeTaken: active.time - secondsRef.current };
          answersRef.current = nextAnswers;
          setAnswers(nextAnswers);
          confirmedQuestionsRef.current.add(previousIndex);
        }
      }
      currentIndexRef.current = slideIndex;
      setIndex(slideIndex);
      setSeconds(active.time);
    };
    let mounted = true;
    reveal.on('slidechanged', handleSlideChanged);
    revealApiRef.current = reveal;
    void reveal.initialize().then(() => {
      if (!mounted) return;
      reveal.slide(currentIndexRef.current, 0);
    }).catch(() => {});
    return () => {
      mounted = false;
      reveal.off('slidechanged', handleSlideChanged);
      reveal.destroy();
      revealApiRef.current = null;
    };
  }, [active?.attemptId, finished]);

  const advance = async (questionIndex = index) => {
    if (!active || !active.questions[questionIndex]) return;
    const question = active.questions[questionIndex];
    const next = [...answersRef.current];
    next[questionIndex] = { questionId: question.id, selectedOptionId: selectedByQuestion[question.id] ?? null, timeTaken: active.time - seconds };
    answersRef.current = next;
    setAnswers(next);
    confirmedQuestionsRef.current.add(questionIndex);
    if (questionIndex + 1 >= active.questions.length) {
      try {
        const response = await apiFetch('/api/attempts/' + active.attemptId + '/submit', { method: 'POST', body: JSON.stringify({ answers: next }) });
        if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível avaliar suas respostas.'));
        setEvaluation(await response.json() as Evaluation);
        setFinished(true);
      } catch (error) {
        setApiError(error instanceof Error ? error.message : 'Não foi possível enviar suas respostas. Confira se o backend está ativo.');
      }
      return;
    }
    if (revealApiRef.current) revealApiRef.current.next();
    else { currentIndexRef.current = questionIndex + 1; setIndex(questionIndex + 1); setSeconds(active.time); }
  };

  const createResultPdf = () => {
    if (!active || !evaluation) return null;
    const pdf = buildQuizResultPdf({ quizTitle: active.title, category: active.category, playerName: user?.name ?? 'Jogador', score: evaluation.score, totalQuestions: evaluation.totalQuestions, timeSpentSeconds: evaluation.timeSpentSeconds, experienceGained: evaluation.experienceGained, completedAt: new Date(), reviews: evaluation.reviews });
    const safeName = active.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'quiz';
    return { file: new File([pdf], `resultado-${safeName}.pdf`, { type: 'application/pdf' }), blob: pdf, filename: `resultado-${safeName}.pdf` };
  };

  const downloadResultPdf = () => {
    const result = createResultPdf();
    if (!result) return;
    const url = URL.createObjectURL(result.blob);
    const link = document.createElement('a'); link.href = url; link.download = result.filename; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setResultPdfMessage('PDF do resultado baixado.');
  };

  const shareResultPdf = async () => {
    const result = createResultPdf();
    if (!result) return;
    setSharingResultPdf(true); setResultPdfMessage('');
    try {
      if (navigator.share && navigator.canShare?.({ files: [result.file] })) {
        await navigator.share({ files: [result.file], title: `Resultado: ${active?.title}`, text: `Meu resultado no quiz ${active?.title}.` });
        setResultPdfMessage('PDF compartilhado.');
      } else {
        const url = URL.createObjectURL(result.blob);
        const link = document.createElement('a'); link.href = url; link.download = result.filename; link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setResultPdfMessage('Este navegador não compartilha arquivos diretamente. O PDF foi baixado para você anexá-lo onde quiser.');
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setResultPdfMessage('Não foi possível compartilhar o PDF. Baixe o arquivo e tente novamente.');
    } finally { setSharingResultPdf(false); }
  };

  useEffect(() => {
    if (!active || finished || selected || !current) return;
    const timerId = window.setInterval(() => setSeconds(value => {
      if (value <= 1) {
        window.clearInterval(timerId);
        return 0;
      }
      return value - 1;
    }), 1000);
    return () => window.clearInterval(timerId);
  }, [active, finished, selected, current]);

  useEffect(() => {
    if (seconds === 0 && active && !finished) void advance();
  }, [seconds]);

  const start = async (quiz: Quiz, classId?: string) => {
    if (!user) {
      setPendingQuiz(quiz);
      setAuthOpen(true);
      return;
    }
    setApiError('');
    setResultPdfMessage('');
    const requestId=++quizStartRequestRef.current;
    setStartingQuiz(quiz);
    try {
      const response = await apiFetch('/api/attempts/start', { method: 'POST', body: JSON.stringify({ quizId: quiz.id, ...(classId ? { classId } : {}) }) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível iniciar o quiz.'));
      const attempt = await response.json() as StartedAttemptDto;
      if(requestId!==quizStartRequestRef.current)return;
      setActive({ ...quiz, attemptId: attempt.attemptId, questions: attempt.questions, time: attempt.time });
      setStartingQuiz(null);
      setIndex(0);
      currentIndexRef.current = 0;
      confirmedQuestionsRef.current.clear();
      setSelectedByQuestion({});
      selectionsRef.current = {};
      setAnswers([]);
      answersRef.current = [];
      setSeconds(attempt.time);
      setEvaluation(null);
      setFinished(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      if(requestId===quizStartRequestRef.current){setStartingQuiz(null);setApiError(error instanceof Error ? error.message : 'Não foi possível iniciar o quiz. Verifique a conexão com o backend.');}
    }
  };

  useEffect(() => {
    if (!user || !pendingQuiz) return;
    const quiz = pendingQuiz;
    setPendingQuiz(null);
    void start(quiz);
  }, [user, pendingQuiz]);

  const closeQuiz = () => {
    quizStartRequestRef.current++;
    setStartingQuiz(null);
    setActive(null);
    setFinished(false);
    setEvaluation(null);
    setActiveQuizTrail(null);
    setQuizTrailOpen(false);
    setDiagnosticModeOpen(false);
  };

  const closeLearningTrees = () => { setKnowledgeMapOpen(false); setProgressionTreeOpen(false); };

  const goHome = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setLearningPage(null);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setAdminNotificationsOpen(false);
    setPublicProfileId(null);
    setAdminReportsOpen(false);
    setQuizContextMenu(null);
    setReelsOpen(false);
    setLeaderboardOpen(false);
    setDashboardOpen(false);
    setAdminDashboardOpen(false);
    setAdminOpen(false);
    setMyStudioOpen(false);
    setProfileOpen(false);
    closeQuiz();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToCatalog = () => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      document.getElementById('explorar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  };

  const openExplore = () => {
    goHome();
    setOnlyFavorites(false);
    scrollToCatalog();
  };

  const startWelcomeTour = () => {
    goHome();
    setMobileMenuOpen(false);
    setWelcomeTourStepId('search');
    setWelcomeTourOpen(true);
  };

  const prepareWelcomeTourStep = (stepId: string) => {
    setWelcomeTourStepId(stepId);
    setMobileMenuOpen(stepId === 'reel' && window.matchMedia('(max-width: 860px)').matches);
  };

  const openDashboard = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setLearningPage(null);
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setAdminNotificationsOpen(false);
    setPublicProfileId(null);
    setAdminReportsOpen(false);
    setReelsOpen(false);
    setLeaderboardOpen(false);
    setDashboardOpen(true);
    setAdminDashboardOpen(false);
    setAdminOpen(false);
    setMyStudioOpen(false);
    setProfileOpen(false);
    closeQuiz();
  };

  const openLearningPage = (page: 'review' | 'insights' | 'daily') => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setOnlyFavorites(false); setQuizz100Open(false); setLearningPage(page);
    setAdminNotificationsOpen(false); setPublicProfileId(null); setAdminReportsOpen(false);
    setReelsOpen(false); setLeaderboardOpen(false); setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(false); setMyStudioOpen(false); setProfileOpen(false);
    closeQuiz(); window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openKnowledgeMap = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    setLearningPage(null); setProgressionTreeOpen(false); setKnowledgeMapOpen(true); setOnlyFavorites(false); setQuizz100Open(false);
    setAdminNotificationsOpen(false); setPublicProfileId(null); setAdminReportsOpen(false);
    setReelsOpen(false); setLeaderboardOpen(false); setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(false); setMyStudioOpen(false); setProfileOpen(false);
    closeQuiz(); window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openProgressionTree = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    setLearningPage(null); setKnowledgeMapOpen(false); setProgressionTreeOpen(true); setOnlyFavorites(false); setQuizz100Open(false);
    setAdminNotificationsOpen(false); setPublicProfileId(null); setAdminReportsOpen(false);
    setReelsOpen(false); setLeaderboardOpen(false); setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(false); setMyStudioOpen(false); setProfileOpen(false);
    closeQuiz(); window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAdminDashboard = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setLearningPage(null);
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setAdminNotificationsOpen(false);
    setPublicProfileId(null);
    setAdminReportsOpen(false);
    setReelsOpen(false);
    setLeaderboardOpen(false);
    setAdminDashboardOpen(true);
    setDashboardOpen(false);
    setAdminOpen(false);
    setMyStudioOpen(false);
    setProfileOpen(false);
    closeQuiz();
  };

  const openProfile = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setLearningPage(null);
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setAdminNotificationsOpen(false);
    setPublicProfileId(null);
    setAdminReportsOpen(false);
    setReelsOpen(false);
    setLeaderboardOpen(false);
    setProfileOpen(true);
    setDashboardOpen(false);
    setAdminDashboardOpen(false);
    setAdminOpen(false);
    setMyStudioOpen(false);
    closeQuiz();
  };

  const openMyQuizzes = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setDiagnosticModeOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setLearningPage(null);
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setAdminNotificationsOpen(false);
    setPublicProfileId(null);
    setAdminReportsOpen(false);
    setReelsOpen(false);
    setLeaderboardOpen(false);
    setMyStudioOpen(true);
    setDashboardOpen(false);
    setAdminDashboardOpen(false);
    setAdminOpen(false);
    setProfileOpen(false);
  };

  const openReels = (mode: 'REEL' | 'TRYHARD' | 'SURVIVAL' | 'BOSS20' = 'REEL') => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setLearningPage(null);
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setReelMode(mode);
    setReelViewKey(current => current + 1);
    setAdminNotificationsOpen(false);
    setPublicProfileId(null);
    setAdminReportsOpen(false);
    setReelsOpen(true);
    setLeaderboardOpen(false);
    setDashboardOpen(false);
    setAdminDashboardOpen(false);
    setAdminOpen(false);
    setMyStudioOpen(false);
    setProfileOpen(false);
    closeQuiz();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLeaderboard = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setLearningPage(null);
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setAdminNotificationsOpen(false);
    setPublicProfileId(null);
    setAdminReportsOpen(false);
    setReelsOpen(false);
    setLeaderboardOpen(true);
    setDashboardOpen(false);
    setAdminDashboardOpen(false);
    setAdminOpen(false);
    setMyStudioOpen(false);
    setProfileOpen(false);
    closeQuiz();
  };

  const openPublicProfile = (id: string) => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setAdminNotificationsOpen(false);
    setPublicProfileId(id);
    setAdminReportsOpen(false);
    setQuizContextMenu(null);
    setReelsOpen(false); setLeaderboardOpen(false); setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(false); setMyStudioOpen(false); setProfileOpen(false);
    closeQuiz();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAdminReports = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setAdminNotificationsOpen(false);
    setAdminReportsOpen(true);
    setPublicProfileId(null);
    setQuizContextMenu(null);
    setReelsOpen(false); setLeaderboardOpen(false); setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(false); setMyStudioOpen(false); setProfileOpen(false);
    closeQuiz();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const requestReport = (target: ReportTarget) => {
    setQuizContextMenu(null);
    setReportTarget(target);
    if (!user) setAuthOpen(true);
  };

  const openAdminQuizEditor = (quizId: string) => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setAdminNotificationsOpen(false);
    setAdminEditTarget(quizId);
    setQuizContextMenu(null);
    setAdminReportsOpen(false);
    setReelsOpen(false); setLeaderboardOpen(false); setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(true); setMyStudioOpen(false); setProfileOpen(false); setPublicProfileId(null);
    closeQuiz();
  };

  const openAdminNotifications = () => {
    if (user?.role !== 'ADMIN') return;
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setAdminNotificationsOpen(true);
    setPublicProfileId(null); setAdminReportsOpen(false); setReelsOpen(false); setLeaderboardOpen(false);
    setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(false); setMyStudioOpen(false); setProfileOpen(false);
    setQuizContextMenu(null);
    closeQuiz();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openQuizz100 = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setTeacherModeOpen(false);
    closeLearningTrees();
    setOnlyFavorites(false);
    setQuizz100Open(true);
    setAdminNotificationsOpen(false); setPublicProfileId(null); setAdminReportsOpen(false);
    setReelsOpen(false); setLeaderboardOpen(false); setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(false); setMyStudioOpen(false); setProfileOpen(false);
    closeQuiz();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const removeQuizFromLibrary = async (quizId: string) => {
    setQuizContextMenu(null);
    if (!window.confirm('Excluir este quiz da biblioteca?')) return;
    try {
      const response = await apiFetch('/api/admin/quizzes/' + encodeURIComponent(quizId), { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível excluir o quiz.'));
      await refreshCatalog();
    } catch (reason) {
      setApiError(reason instanceof Error ? reason.message : 'Não foi possível excluir o quiz.');
    }
  };

  const startPublishedQuiz = (quizId: string) => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setQuizTrailOpen(false);
    setReelsOpen(false);
    setLeaderboardOpen(false);
    setDashboardOpen(false);
    setAdminDashboardOpen(false);
    setAdminOpen(false);
    setMyStudioOpen(false);
    setProfileOpen(false);
    const quiz = catalog.find(item => item.id === quizId);
    if (!quiz) { goHome(); setApiError('Este quiz não está disponível na biblioteca.'); return; }
    setPublicProfileId(null);
    setDiagnosticModeOpen(false);
    setTeacherModeOpen(false);
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setLearningPage(null);
    closeLearningTrees();
    setAdminNotificationsOpen(false);
    void start(quiz);
  };

  const startClassQuiz = (quizId: string, classId: string) => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    const quiz = catalog.find(item => item.id === quizId);
    if (!quiz) { setApiError('Este quiz não está disponível na biblioteca.'); return; }
    setTeacherModeOpen(false);
    setDiagnosticModeOpen(false);
    setOnlyFavorites(false);
    setQuizz100Open(false);
    setLearningPage(null);
    closeLearningTrees();
    void start(quiz, classId);
  };

  const openTeacherMode = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    setQuizTrailOpen(false);
    setTeacherModeOpen(true);
    setLearningPage(null); closeLearningTrees(); setOnlyFavorites(false); setQuizz100Open(false);
    setAdminNotificationsOpen(false); setPublicProfileId(null); setAdminReportsOpen(false);
    setReelsOpen(false); setLeaderboardOpen(false); setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(false); setMyStudioOpen(false); setProfileOpen(false);
    closeQuiz(); window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openQuizTrail = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    closeQuiz(); setQuizTrailOpen(true); setTeacherModeOpen(false); setLearningPage(null); closeLearningTrees();
    setOnlyFavorites(false); setQuizz100Open(false); setAdminNotificationsOpen(false); setPublicProfileId(null); setAdminReportsOpen(false);
    setReelsOpen(false); setLeaderboardOpen(false); setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(false); setMyStudioOpen(false); setProfileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openDiagnosticMode = () => {
    setForumOpen(false);
    setGroupLearningOpen(false);
    closeQuiz(); setDiagnosticModeOpen(true); setTeacherModeOpen(false); setQuizTrailOpen(false);
    setLearningPage(null); closeLearningTrees(); setOnlyFavorites(false); setQuizz100Open(false); setAdminNotificationsOpen(false); setPublicProfileId(null); setAdminReportsOpen(false);
    setReelsOpen(false); setLeaderboardOpen(false); setDashboardOpen(false); setAdminDashboardOpen(false); setAdminOpen(false); setMyStudioOpen(false); setProfileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openGroupLearning = () => {
    if(!user){setAuthOpen(true);return;}
    setForumOpen(false);
    closeQuiz();setGroupLearningOpen(true);setTeacherModeOpen(false);setQuizTrailOpen(false);setDiagnosticModeOpen(false);
    setLearningPage(null);closeLearningTrees();setOnlyFavorites(false);setQuizz100Open(false);setAdminNotificationsOpen(false);setPublicProfileId(null);setAdminReportsOpen(false);
    setReelsOpen(false);setLeaderboardOpen(false);setDashboardOpen(false);setAdminDashboardOpen(false);setAdminOpen(false);setMyStudioOpen(false);setProfileOpen(false);
    window.scrollTo({top:0,behavior:'smooth'});
  };

  const openForum = () => {
    setForumOpen(true);setGroupLearningOpen(false);closeQuiz();setTeacherModeOpen(false);setQuizTrailOpen(false);setDiagnosticModeOpen(false);
    setLearningPage(null);closeLearningTrees();setOnlyFavorites(false);setQuizz100Open(false);setAdminNotificationsOpen(false);setPublicProfileId(null);setAdminReportsOpen(false);
    setReelsOpen(false);setLeaderboardOpen(false);setDashboardOpen(false);setAdminDashboardOpen(false);setAdminOpen(false);setMyStudioOpen(false);setProfileOpen(false);
    window.scrollTo({top:0,behavior:'smooth'});
  };

  const startQuizTrail = (ids:string[]) => {
    if(ids.length<2) return;
    const first=catalog.find(quiz=>quiz.id===ids[0]);
    if(!first) { setApiError('Um dos quizzes desta trilha não está mais disponível.'); return; }
    setActiveQuizTrail({quizIds:ids,currentIndex:0}); setQuizTrailIds(ids); setQuizTrailOpen(false); setApiError('');
    void start(first);
  };

  const startNextQuizInTrail = () => {
    if(!activeQuizTrail) return;
    const nextIndex=activeQuizTrail.currentIndex+1;
    if(nextIndex>=activeQuizTrail.quizIds.length) { closeQuiz(); goHome(); return; }
    const nextQuiz=catalog.find(quiz=>quiz.id===activeQuizTrail.quizIds[nextIndex]);
    if(!nextQuiz) { setApiError('O próximo quiz da trilha não está mais disponível.'); closeQuiz(); goHome(); return; }
    setActiveQuizTrail({...activeQuizTrail,currentIndex:nextIndex});
    void start(nextQuiz);
  };

  const endQuizTrail = () => { closeQuiz(); goHome(); };

  const closeWelcomeTour = () => {
    if (user) {
      try { window.localStorage.setItem(`quizly-onboarding-complete:${user.id}`, 'true'); } catch { /* The guide still closes when browser storage is unavailable. */ }
    }
    setWelcomeTourOpen(false);
    setWelcomeTourStepId('search');
  };

  const onAuthenticated = (nextUser: SessionUser, created: boolean) => {
    setUser(nextUser);
    if (created) {
      let alreadyCompleted = false;
      try { alreadyCompleted = window.localStorage.getItem(`quizly-onboarding-complete:${nextUser.id}`) === 'true'; } catch { /* Show the guide for this registration even if storage is blocked. */ }
      setWelcomeTourStepId('search');
      setWelcomeTourOpen(!alreadyCompleted);
    } else setWelcomeTourOpen(false);
    setAvatarDataUrl(nextUser.avatarDataUrl ?? '');
    void apiFetch('/api/auth/me').then(async response => {
      if (!response.ok) return;
      const currentUser = await migrateLocalAvatar(await response.json() as SessionUser);
      setUser(currentUser);
      setAvatarDataUrl(currentUser.avatarDataUrl ?? '');
    });
    setApiError('');
    setFavoritesLoaded(false);
    void apiFetch('/api/favorites/mine').then(async response => {
      if (!response.ok) throw new Error('Não foi possível carregar os favoritos.');
      setFavorites(await response.json() as string[]);
    }).catch(() => setFavorites([])).finally(() => setFavoritesLoaded(true));
  };

  const openFavorites = () => {
    if (!user) { setAuthOpen(true); return; }
    goHome();
    setOnlyFavorites(true);
    scrollToCatalog();
  };

  const toggleFavorite = async (id: string) => {
    if (!user) { setAuthOpen(true); return; }
    const wasFavorite = favorites.includes(id);
    const next = wasFavorite ? favorites.filter(value => value !== id) : [...favorites, id];
    setFavorites(next);
    try {
      const response = await apiFetch('/api/favorites/' + id, { method: wasFavorite ? 'DELETE' : 'POST' });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível salvar o favorito.'));
    } catch (error) {
      setFavorites(favorites);
      setApiError(error instanceof Error ? error.message : 'Não foi possível salvar o favorito.');
    }
  };

  const score = evaluation?.score ?? 0;
  const appIsHome = !active && !startingQuiz && !forumOpen && !groupLearningOpen && !reelsOpen && !leaderboardOpen && !quizz100Open && !knowledgeMapOpen && !progressionTreeOpen && !teacherModeOpen && !quizTrailOpen && !diagnosticModeOpen && !learningPage && !dashboardOpen && !adminDashboardOpen && !adminNotificationsOpen && !adminReportsOpen && !adminOpen && !myStudioOpen && !profileOpen && !publicProfileId;
  const viewKey = forumOpen ? 'forum' : groupLearningOpen ? 'group-learning' : diagnosticModeOpen ? 'diagnostic-mode' : quizTrailOpen ? 'quiz-trail' : teacherModeOpen ? 'teacher-mode' : progressionTreeOpen ? 'progression-tree' : knowledgeMapOpen ? 'knowledge-map' : reelsOpen ? 'reels-' + reelMode : leaderboardOpen ? 'leaderboard' : quizz100Open ? 'quizz100' : learningPage ? `learning-${learningPage}` : adminNotificationsOpen ? 'admin-notifications' : adminReportsOpen ? 'admin-reports' : adminDashboardOpen ? 'admin-dashboard' : publicProfileId ? 'public-profile-' + publicProfileId : profileOpen ? 'profile' : adminOpen ? 'admin' : myStudioOpen ? 'my-quizzes' : dashboardOpen ? 'dashboard' : startingQuiz ? `quiz-loading-${startingQuiz.id}` : active ? `attempt-${active.attemptId}-${finished ? 'result' : 'question-' + index}` : 'home';

  useEffect(() => {
    const previous = previousView.current;
    previousView.current = viewKey;
    if (!previous || previous === viewKey) return;
    const frame = window.requestAnimationFrame(() => {
      const targetId = startingQuiz || !active ? 'main-content' : finished ? 'result-heading' : `question-heading-${index}`;
      document.getElementById(targetId)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [viewKey, active, startingQuiz, finished, index]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
      <datalist id="quiz-search-suggestions">
        {searchSuggestions.map(suggestion => <option key={`${suggestion.value}-${suggestion.label}`} value={suggestion.value} label={suggestion.label} />)}
      </datalist>
      {(!reelsOpen || !reelSessionActive) && <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#top" onClick={() => { setMobileMenuOpen(false); goHome(); }} aria-label="TryhardQuiz, início">
            <img className="brand-logo" src="/tryhard-quiz-logo.png" alt="TryhardQuiz" />
          </a>

          <form className="header-search" role="search" onSubmit={event => { event.preventDefault(); openExplore(); setMobileMenuOpen(false); }}>
            <label className="visually-hidden" htmlFor="header-quiz-search">Buscar quizzes</label>
            <input id="header-quiz-search" type="search" list="quiz-search-suggestions" value={search} onChange={event => setSearch(event.target.value)} placeholder={searchPlaceholder} />
            <button type="submit" aria-label="Buscar quizzes"><Search size={19} aria-hidden="true" /></button>
          </form>

          <nav className="main-nav desktop-only" aria-label="Navegação principal">
            <a className={['nav-link', appIsHome && !onlyFavorites ? 'current' : ''].filter(Boolean).join(' ')} href="#explorar" aria-current={appIsHome && !onlyFavorites ? 'page' : undefined} onClick={event => { event.preventDefault(); openExplore(); }}>
              <BookOpen size={16} aria-hidden="true" />
              <span>Explorar</span>
            </a>
            {user && <button className={['nav-link', 'nav-button', onlyFavorites ? 'current' : ''].filter(Boolean).join(' ')} type="button" aria-pressed={onlyFavorites} onClick={openFavorites}>
              <Heart size={16} aria-hidden="true" />
              <span>Favoritos</span>
              {favorites.length > 0 && <span className="nav-badge">{favorites.length}</span>}
            </button>}
            <button className="nav-link nav-button reel-nav-link" type="button" onClick={() => openReels()}>
              <Flame size={16} aria-hidden="true" />
              <span>Modo Reel</span>
            </button>
            <button className="nav-link nav-button" type="button" onClick={() => openReels('TRYHARD')}>
              <Zap size={16} aria-hidden="true" />
              <span>TryHard Reel</span>
            </button>
            <button className={['nav-link', 'nav-button', groupLearningOpen ? 'current' : ''].filter(Boolean).join(' ')} type="button" onClick={openGroupLearning} aria-current={groupLearningOpen ? 'page' : undefined}>
              <UsersRound size={16} aria-hidden="true" />
              <span>Quiz em grupo</span>
            </button>
            <button className={['nav-link', 'nav-button', leaderboardOpen ? 'current' : ''].filter(Boolean).join(' ')} type="button" onClick={openLeaderboard} aria-current={leaderboardOpen ? 'page' : undefined}>
              <Trophy size={16} aria-hidden="true" />
              <span>Top 100</span>
            </button>
            <button className={['nav-link', 'nav-button', quizz100Open ? 'current' : ''].filter(Boolean).join(' ')} type="button" onClick={openQuizz100} aria-current={quizz100Open ? 'page' : undefined}>
              <TrendingUp size={16} aria-hidden="true" />
              <span>Top Quizzes</span>
            </button>
          </nav>

          <div className="top-actions">
            {!user && (
              <>
                <button className="account-btn theme-toggle" type="button" onClick={() => setIsDark(value => !value)} aria-label={isDark ? 'Ativar tema claro' : 'Ativar tema escuro'} title={isDark ? 'Ativar tema claro' : 'Ativar tema escuro'}>
                  {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
                </button>
                <ThemePicker value={palette} onChange={setPalette} highContrast={highContrast} onHighContrastChange={setHighContrast} />
              </>
            )}

            {user ? (
              <ProfileMenu
                user={user}
                avatarDataUrl={avatarDataUrl}
                onOpenProfile={openProfile}
                onOpenPublicProfile={() => openPublicProfile(user.id)}
                onOpenDashboard={openDashboard}
                onOpenWelcomeGuide={startWelcomeTour}
                keepMenuOpenForTour={welcomeTourOpen && ['dashboard', 'review', 'daily', 'admin', 'appearance', 'restart'].includes(welcomeTourStepId)}
                onOpenReview={() => openLearningPage('review')}
                onOpenInsights={() => openLearningPage('insights')}
                onOpenKnowledgeMap={openKnowledgeMap}
                onOpenProgressionTree={openProgressionTree}
                onOpenTeacherMode={openTeacherMode}
                onOpenQuizTrail={openQuizTrail}
                onOpenGroupLearning={openGroupLearning}
                onOpenForum={openForum}
                onOpenDiagnosticMode={openDiagnosticMode}
                onOpenDailyChallenge={() => openLearningPage('daily')}
                onOpenAdminDashboard={openAdminDashboard}
                onOpenAdminNotifications={openAdminNotifications}
                notifications={notifications}
                unreadNotificationCount={unreadNotificationCount}
                onMarkNotificationRead={markNotificationRead}
                onOpenFavorites={openFavorites}
                favoritesCount={favorites.length}
                onOpenMyStudio={openMyQuizzes}
                onLogout={() => { saveToken(null); setUser(null); setWelcomeTourOpen(false); setFavorites([]); setFavoritesLoaded(false); setOnlyFavorites(false); setReportTarget(null); goHome(); }}
                isDark={isDark}
                onToggleDark={() => setIsDark(value => !value)}
                palette={palette}
                onPaletteChange={setPalette}
                fontScale={fontScale}
                onFontScaleChange={setFontScale}
                highContrast={highContrast}
                onHighContrastChange={setHighContrast}
              />
            ) : (
              <button className="primary-btn login-btn" type="button" onClick={() => setAuthOpen(true)}>
                <LogIn size={17} aria-hidden="true" /> <span>Entrar</span>
              </button>
            )}

            <button
              className="mobile-menu-toggle"
              type="button"
              aria-label={mobileMenuOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(prev => !prev)}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="mobile-nav-drawer" aria-label="Navegação móvel">
            <a
              className={['mobile-nav-link', appIsHome && !onlyFavorites ? 'current' : ''].filter(Boolean).join(' ')}
              href="#explorar"
              onClick={event => { event.preventDefault(); setMobileMenuOpen(false); openExplore(); }}
            >
              <BookOpen size={18} aria-hidden="true" />
              <span>Explorar quizzes</span>
            </a>
            {user && <button
              className={['mobile-nav-link', onlyFavorites ? 'current' : ''].filter(Boolean).join(' ')}
              type="button"
              onClick={() => { setMobileMenuOpen(false); openFavorites(); }}
            >
              <Heart size={18} aria-hidden="true" />
              <span>Favoritos</span>
              {favorites.length > 0 && <span className="nav-badge">{favorites.length}</span>}
            </button>}
            <button
              className="mobile-nav-link reel-mobile"
              type="button"
              onClick={() => { setMobileMenuOpen(false); openReels(); }}
            >
              <Flame size={18} aria-hidden="true" />
              <span>Modo Reel</span>
            </button>
            <button className="mobile-nav-link reel-mobile" type="button" onClick={() => { setMobileMenuOpen(false); openReels('TRYHARD'); }}>
              <Zap size={18} aria-hidden="true" />
              <span>TryHard Reel</span>
            </button>
            <button className={['mobile-nav-link', groupLearningOpen ? 'current' : ''].filter(Boolean).join(' ')} type="button" onClick={() => { setMobileMenuOpen(false); openGroupLearning(); }} aria-current={groupLearningOpen ? 'page' : undefined}>
              <UsersRound size={18} aria-hidden="true" />
              <span>Quiz em grupo</span>
            </button>
            <button
              className={['mobile-nav-link', leaderboardOpen ? 'current' : ''].filter(Boolean).join(' ')}
              type="button"
              onClick={() => { setMobileMenuOpen(false); openLeaderboard(); }}
            >
              <Trophy size={18} aria-hidden="true" />
              <span>Top 100 Jogadores</span>
            </button>
            <button className={['mobile-nav-link', quizz100Open ? 'current' : ''].filter(Boolean).join(' ')} type="button" onClick={() => { setMobileMenuOpen(false); openQuizz100(); }}>
              <TrendingUp size={18} aria-hidden="true" />
              <span>Top Quizzes</span>
            </button>
          </nav>
        )}
      </header>}

      {forumOpen ? <ForumPage user={user} onClose={goHome} onOpenProfile={openPublicProfile} onReport={requestReport} onRequestLogin={()=>setAuthOpen(true)} />
      : groupLearningOpen ? <GroupLearning user={user} categories={categories} quizzes={catalog as TrailQuiz[]} onClose={goHome} onRequestLogin={()=>setAuthOpen(true)} />
      : diagnosticModeOpen ? <DiagnosticMode onClose={goHome} onStartQuiz={startPublishedQuiz} onOpenProgression={openProgressionTree} />
      : quizTrailOpen ? <QuizTrail quizzes={catalog as TrailQuiz[]} selectedIds={quizTrailIds} onSelectedIdsChange={setQuizTrailIds} onStart={startQuizTrail} onClose={goHome} />
      : teacherModeOpen ? <TeacherMode onClose={goHome} onStartQuiz={startClassQuiz} />
        : progressionTreeOpen ? <ProgressionTree onClose={goHome} onStartQuiz={startPublishedQuiz} />
        : knowledgeMapOpen ? <KnowledgeMap onClose={goHome} />
        : learningPage === 'review' ? <ReviewMistakes onClose={goHome} />
        : learningPage === 'insights' ? <LearningInsights onClose={goHome} defaultCover={defaultQuizCover} onStartQuiz={startPublishedQuiz} />
        : learningPage === 'daily' ? <DailyChallenge onClose={goHome} defaultCover={defaultQuizCover} onStartQuiz={startPublishedQuiz} />
      : quizz100Open ? <Quizz100 onClose={goHome} defaultCover={defaultQuizCover} onStartQuiz={startPublishedQuiz} />
        : reelsOpen ? <Reels key={reelViewKey} categories={categories.filter(category => catalog.some(quiz => quiz.questionCount > 0 && quiz.category.trim().toLocaleLowerCase() === category.trim().toLocaleLowerCase()))} user={user} mode={reelMode} onModeChange={setReelMode} onRequestLogin={() => setAuthOpen(true)} onExit={goHome} onSessionActiveChange={setReelSessionActive} />
        : leaderboardOpen ? <Leaderboard onClose={goHome} currentUserId={user?.id ?? null} isAdmin={user?.role==='ADMIN'} onOpenProfile={openPublicProfile} onReportPlayer={(id,name)=>requestReport({targetType:'PLAYER',targetId:id,targetLabel:name})} />
          : adminNotificationsOpen && user?.role === 'ADMIN' ? <AdminNotifications onClose={openAdminDashboard} onSent={() => void loadNotifications()} />
          : adminReportsOpen ? <AdminReports onClose={openAdminDashboard} onOpenPlayer={openPublicProfile} onEditQuiz={openAdminQuizEditor} />
        : publicProfileId ? <PublicProfile userId={publicProfileId} onClose={goHome} defaultCover={defaultQuizCover} onStartQuiz={startPublishedQuiz} currentUserId={user?.id ?? null} onOpenProfile={openPublicProfile} onReport={requestReport} onRequestLogin={()=>setAuthOpen(true)} />
          : adminDashboardOpen ? <AdminDashboard onClose={goHome} onDefaultCoverChanged={cover => setDefaultQuizCover(cover || '/default-quiz-cover.png')} onCategoriesChanged={() => void refreshCatalog()} onManageQuizzes={() => { setAdminDashboardOpen(false); setAdminEditTarget(undefined); setAdminOpen(true); }} onManageReports={openAdminReports} />
        : profileOpen ? <Profile onClose={goHome} avatarDataUrl={avatarDataUrl} onAvatarChange={value => { setAvatarDataUrl(value); setUser(current => current ? { ...current, avatarDataUrl: value || null } : current); }} onCosmeticsChange={(equippedBorder, equippedFont) => setUser(current => current ? { ...current, equippedBorder, equippedFont } : current)} />
          : adminOpen ? <AdminStudio scope="admin" initialQuizId={adminEditTarget} onClose={openAdminDashboard} onChanged={() => void refreshCatalog()} />
        : myStudioOpen ? <AdminStudio scope="mine" onClose={openDashboard} onChanged={() => void refreshCatalog()} />
          : dashboardOpen ? <Dashboard onClose={goHome} onManageQuizzes={openMyQuizzes} onOpenReels={openReels} />
            : startingQuiz ? <main id="main-content" tabIndex={-1} className="play-page quiz-loading-page" aria-busy="true"><Breadcrumbs items={[{label:activeQuizTrail?'Trilha de quizzes':'Biblioteca',onSelect:goHome},{label:startingQuiz.title}]} /><section className="quiz-loading-card" aria-label={'Carregando quiz '+startingQuiz.title}><span className="visually-hidden" role="status">Preparando o quiz {startingQuiz.title}.</span><div className="quiz-loading-skeleton" aria-hidden="true"><span className="quiz-skeleton-back"/><span className="quiz-skeleton-category"/><span className="quiz-skeleton-title"/><span className="quiz-skeleton-progress"/><div className="quiz-skeleton-meta"><span/><span/></div><span className="quiz-skeleton-question"/><span className="quiz-skeleton-question short"/><div className="quiz-skeleton-options">{[0,1,2,3].map(item=><span key={item}><i/><b/></span>)}</div><div className="quiz-skeleton-footer"><span/><i/></div></div></section></main>
            : !active ? <>
              <main id="main-content" tabIndex={-1} className="home-page">
                <div id="top" className="page-anchor" />
                {apiError && <div className="api-notice" role="alert">{apiError}</div>}
                <section className="hero hero-full-bleed" aria-labelledby="hero-heading">
                  <div className="hero-copy">
                    <span className="eyebrow"><span className="hero-brand-dot" aria-hidden="true" /> TRYHARDQUIZ <span aria-hidden="true">/</span> APRENDER FAZ PARTE DO CAMINHO</span>
                    <h1 id="hero-heading">Aprender começa com uma boa pergunta.</h1>
                    <p>Escolha um tema, pratique com quizzes curtos e confira as explicações para consolidar o que aprendeu.</p>
                    <div className="hero-actions"><a className="primary-link" href="#explorar">Explorar a biblioteca <ArrowRight size={18} aria-hidden="true" /></a><button className="hero-reel-cta" type="button" onClick={() => openReels()}><Flame size={18} aria-hidden="true" /> Jogar no modo Reel</button></div>
                    <p className="hero-caption">Acesse gratuitamente. Entre para guardar seu histórico e seus favoritos.</p>
                  </div>
                  <aside className="hero-study-card" aria-labelledby="study-card-heading">
                    <span className="eyebrow hero-method-label"><span className="hero-method-spark" aria-hidden="true">✦</span> UM MÉTODO SIMPLES</span>
                    <h2 id="study-card-heading">Estude em três passos</h2>
                    <ol className="study-steps">
                      <li><span className="step-number" aria-hidden="true">01</span><div className="study-step-copy"><strong>Escolha um tema</strong><p>Encontre um assunto que desperte sua curiosidade.</p></div><span className="study-step-mark" aria-hidden="true">01</span></li>
                      <li><span className="step-number" aria-hidden="true">02</span><div className="study-step-copy"><strong>Responda às perguntas</strong><p>Pratique lembrando e relacionando ideias.</p></div><span className="study-step-mark" aria-hidden="true">02</span></li>
                      <li><span className="step-number" aria-hidden="true">03</span><div className="study-step-copy"><strong>Revise o resultado</strong><p>Leia as explicações e acompanhe seu progresso.</p></div><span className="study-step-mark" aria-hidden="true">03</span></li>
                    </ol>
                  </aside>
                </section>

                <section className="learning-principles" aria-label="Como o TryhardQuiz ajuda no aprendizado">
                  <article className="learning-card"><span className="learning-card-icon"><BookOpen size={20} aria-hidden="true" /></span><div><span className="learning-card-kicker">TREINO DIRETO</span><h2>Prática objetiva</h2><p>Uma pergunta de cada vez, com temas variados.</p></div><span className="learning-card-index" aria-hidden="true">01</span></article>
                  <article className="learning-card"><span className="learning-card-icon"><Check size={20} aria-hidden="true" /></span><div><span className="learning-card-kicker">APRENDIZADO ATIVO</span><h2>Retorno para aprender</h2><p>Veja as respostas e explicações ao concluir.</p></div><span className="learning-card-index" aria-hidden="true">02</span></article>
                  <article className="learning-card"><span className="learning-card-icon"><GraduationCap size={20} aria-hidden="true" /></span><div><span className="learning-card-kicker">EVOLUÇÃO CONTÍNUA</span><h2>Progresso pessoal</h2><p>Entre para consultar tentativas e resultados.</p></div><span className="learning-card-index" aria-hidden="true">03</span></article>
                </section>

                <section className="catalog" id="explorar" aria-labelledby="catalog-heading">
                  <div className="section-top">
                    <div>
                      <span className="eyebrow">BIBLIOTECA</span>
                      <h2 id="catalog-heading">{onlyFavorites ? 'Seus favoritos' : 'Escolha o próximo tema'}</h2>
                      <p className="catalog-description">Filtre por assunto ou dificuldade e encontre um quiz para praticar.</p>
                    </div>
                    {user && <button className="text-action" type="button" onClick={openDashboard}>Ver meu progresso <ArrowRight size={16} aria-hidden="true" /></button>}
                  </div>

                  <div className="filters-panel">
                    <div className="filter-group">
                      <span className="filter-label" id="category-filter-label">Assunto</span>
                      <div className="category-tabs" role="group" aria-labelledby="category-filter-label">
                        {['Todos', ...categories].map(value => <button key={value} type="button" className={['tab', category === value ? 'active' : ''].filter(Boolean).join(' ')} aria-pressed={category === value} onClick={() => setCategory(value)}>{value}</button>)}
                      </div>
                    </div>
                    <div className="filter-tools">
                      <label className="search-box">
                        <span>Buscar quizzes</span>
                        <div className="search-input-wrap"><Search size={17} aria-hidden="true" /><input type="search" list="quiz-search-suggestions" value={search} onChange={event => setSearch(event.target.value)} placeholder={searchPlaceholder} /></div>
                      </label>
                      <label className="difficulty-select">
                        <span>Dificuldade</span>
                        <select value={difficulty} onChange={event => setDifficulty(event.target.value)}>
                          <option>Todas</option><option>Fácil</option><option>Médio</option><option>Difícil</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  <p className="results-count" aria-live="polite">{filtered.length} {filtered.length === 1 ? 'quiz encontrado' : 'quizzes encontrados'}</p>
                  {filtered.length ? <div className="quiz-grid">
                    {filtered.map((item, itemIndex) => {
                      const Icon = item.icon;
                      const isFavorite = favorites.includes(item.id);
                      return <article className="quiz-card" key={item.id} aria-labelledby={'quiz-' + item.id} onContextMenu={event => {
                        event.preventDefault();
                        setQuizContextMenu({ quizId: item.id, quizTitle: item.title, authorId: item.authorId, x: Math.min(event.clientX, window.innerWidth - 250), y: Math.min(event.clientY, window.innerHeight - (user?.role === 'ADMIN' ? 245 : 145)) });
                      }}>
                        <div className={'quiz-cover has-cover ' + item.color}>
                            <img className="quiz-cover-image" src={item.coverDataUrl || defaultQuizCover} alt={'Capa do quiz ' + item.title} />
                          <span className="quiz-tag">{item.tag}</span>
                          <button className={['favorite-btn', isFavorite ? 'liked' : ''].filter(Boolean).join(' ')} type="button" aria-label={(isFavorite ? 'Remover dos' : 'Adicionar aos') + ' favoritos: ' + item.title} aria-pressed={isFavorite} onClick={() => void toggleFavorite(item.id)}>
                            <Heart size={19} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
                          </button>
                            {!item.coverDataUrl && defaultQuizCover === '/default-quiz-cover.png' && <span className="cover-icon" aria-hidden="true"><Icon size={42} strokeWidth={1.6} /></span>}
                            {!item.coverDataUrl && defaultQuizCover === '/default-quiz-cover.png' && <span className="cover-number" aria-hidden="true">{String(itemIndex + 1).padStart(2, '0')}</span>}
                        </div>
                        <div className="quiz-info">
                          <div className="quiz-meta"><span>{item.category}</span><span className="meta-separator" aria-hidden="true">·</span><span>{item.difficulty}</span></div>
                          <p className="quiz-author">Por {item.authorId ? <button className="quiz-author-link" type="button" onClick={() => openPublicProfile(item.authorId!)} aria-label={'Abrir perfil público de ' + (item.authorName || 'criador do quiz')}>{item.authorName || 'TryhardQuiz'}</button> : <strong>{item.authorName || 'TryhardQuiz'}</strong>}</p>
                          <h3 id={'quiz-' + item.id}>{item.title}</h3>
                          <p>{item.description}</p>
                          <div className="quiz-card-bottom">
                            <span className="question-count"><BookOpen size={16} aria-hidden="true" /> {item.questionCount} perguntas <span aria-hidden="true">·</span> <Clock3 size={16} aria-hidden="true" /> {item.time} s por pergunta</span>
                            <button className="play-btn" type="button" aria-label={'Iniciar quiz: ' + item.title} onClick={() => void start(item)}>Começar <ArrowRight size={17} aria-hidden="true" /></button>
                          </div>
                        </div>
                      </article>;
                    })}
                  </div> : onlyFavorites && favoritesLoaded && favorites.length === 0 ? <div className="empty-state favorites-empty-state" role="status">
                    <Heart size={29} aria-hidden="true" />
                    <h3>Você ainda não tem favoritos</h3>
                    <p>Toque no coração de um quiz para salvá-lo aqui e encontrar mais rápido depois.</p>
                    <button type="button" className="secondary-btn" onClick={() => { setOnlyFavorites(false); setSearch(''); setCategory('Todos'); setDifficulty('Todas'); }}>Explorar quizzes</button>
                  </div> : <div className="empty-state" role="status">
                    {onlyFavorites && !favoritesLoaded ? <Heart size={27} aria-hidden="true" /> : <Search size={27} aria-hidden="true" />}
                    <h3>{onlyFavorites && !favoritesLoaded ? 'Carregando favoritos…' : catalog.length === 0 && !apiError ? 'Carregando quizzes…' : 'Nenhum quiz encontrado'}</h3>
                    <p>{onlyFavorites && !favoritesLoaded ? 'Seus quizzes salvos aparecerão aqui.' : catalog.length === 0 && !apiError ? 'A biblioteca aparecerá aqui.' : 'Altere os filtros ou remova a busca para ver outros temas.'}</p>
                    {(search || category !== 'Todos' || difficulty !== 'Todas' || onlyFavorites && favorites.length > 0) && <button type="button" className="secondary-btn" onClick={() => { setSearch(''); setCategory('Todos'); setDifficulty('Todas'); setOnlyFavorites(false); }}>Limpar filtros</button>}
                  </div>}
                </section>

                <section className="learning-note" aria-labelledby="learning-note-heading">
                  <BookOpen size={25} aria-hidden="true" />
                  <div><span className="eyebrow">APRENDER COM CALMA</span><h2 id="learning-note-heading">Errar também faz parte do estudo.</h2><p>Use o resultado como uma oportunidade para revisar conceitos e tentar novamente.</p></div>
                </section>
              </main>
              <footer className="site-footer">
                <a className="brand footer-brand" href="#top" onClick={goHome} aria-label="TryhardQuiz, início"><img className="brand-logo" src="/tryhard-quiz-logo.png" alt="TryhardQuiz" /></a>
                <span className="footer-tagline">Um espaço para praticar e aprender.</span>
                <SocialLinks />
                <small className="footer-copyright">© {new Date().getFullYear()} TryhardQuiz. Todos os direitos reservados.</small>
              </footer>
            </> : <main id="main-content" tabIndex={-1} className="play-page">
              <Breadcrumbs items={finished ? [...(activeQuizTrail ? [{ label: 'Trilha de quizzes', onSelect: endQuizTrail }] : [{ label: 'Biblioteca', onSelect: goHome }]), { label: active.title }, { label: 'Resultado' }] : [...(activeQuizTrail ? [{ label: 'Trilha de quizzes', onSelect: endQuizTrail }] : [{ label: 'Biblioteca', onSelect: goHome }]), { label: active.title }]} />
              {finished ? <section className="result-card" aria-labelledby="result-heading">
                <button className="back-link" type="button" onClick={activeQuizTrail ? endQuizTrail : closeQuiz}><ArrowLeft size={17} aria-hidden="true" /> {activeQuizTrail ? 'Encerrar trilha' : 'Voltar à biblioteca'}</button>
                {apiError&&<div className="api-notice quiz-start-error" role="alert">{apiError}</div>}
                {activeQuizTrail&&<div className="quiz-trail-result-progress"><div><strong>Trilha de quizzes</strong><span>Etapa {activeQuizTrail.currentIndex+1} de {activeQuizTrail.quizIds.length}</span></div><div className="quiz-trail-result-track" role="progressbar" aria-label="Progresso da trilha de quizzes" aria-valuemin={0} aria-valuemax={activeQuizTrail.quizIds.length} aria-valuenow={activeQuizTrail.currentIndex+1}><span style={{width:`${(activeQuizTrail.currentIndex+1)/activeQuizTrail.quizIds.length*100}%`}}/></div></div>}
                <span className="result-eyebrow">TENTATIVA CONCLUÍDA</span>
                <h1 id="result-heading" tabIndex={-1}>Resultado do quiz</h1>
                <p className="result-sub">Você acertou <strong>{score} de {active.questions.length}</strong> perguntas. Revise as explicações e pratique no seu ritmo.</p>
                <div className="score-summary" aria-label={Math.round(score / Math.max(active.questions.length, 1) * 100) + ' por cento de acertos'}>
                  <strong>{Math.round(score / Math.max(active.questions.length, 1) * 100)}%</strong><span>de acertos nesta tentativa</span>
                  {evaluation?.experienceGained ? <span className="earned-xp">+{evaluation.experienceGained} XP para seu perfil{evaluation.dailyChallengeBonusXp ? ` (inclui +${evaluation.dailyChallengeBonusXp} XP do desafio diário)` : ''}</span> : !user && <span className="earned-xp">Entre para guardar seu progresso e ganhar XP.</span>}
                </div>
                <section className="answer-review" aria-labelledby="review-heading">
                  <h2 id="review-heading">Revisão das respostas</h2>
                  <ol className="review-list">{evaluation?.reviews.map((review, reviewIndex) => <li className="review-item" key={review.questionId}>
                    <div className="review-top"><span className={'review-state ' + (review.correct ? 'good' : 'needs-review')}>{review.correct ? 'Correta' : 'Para revisar'}</span><span>Questão {reviewIndex + 1} de {evaluation.totalQuestions}</span></div>
                    <h3>{review.question}</h3>
                    <p>Sua resposta: <strong>{review.selectedAnswer ?? 'Tempo esgotado, sem resposta'}</strong></p>
                    {!review.correct && <p className="correct-text">Resposta correta: <strong>{review.correctAnswer}</strong></p>}
                    {review.explanation && <p className="explanation">{review.explanation}</p>}
                  </li>)}</ol>
                </section>
                <div className="result-share-actions"><button className="secondary-btn" type="button" disabled={!evaluation||sharingResultPdf} onClick={()=>void shareResultPdf()}><Share2 size={17} aria-hidden="true"/>{sharingResultPdf?'Preparando PDF…':'Compartilhar resultado em PDF'}</button><button className="secondary-btn" type="button" disabled={!evaluation||sharingResultPdf} onClick={downloadResultPdf}><FileDown size={17} aria-hidden="true"/>Baixar PDF</button></div>
                {resultPdfMessage&&<p className="result-pdf-message" role="status">{resultPdfMessage}</p>}
                <div className="result-actions">{activeQuizTrail ? activeQuizTrail.currentIndex+1<activeQuizTrail.quizIds.length ? <><button className="primary-btn" type="button" onClick={startNextQuizInTrail}>Próximo quiz da trilha <ArrowRight size={17} aria-hidden="true" /></button><button className="secondary-btn" type="button" onClick={() => void start(active)}>Refazer este quiz</button><button className="secondary-btn" type="button" onClick={endQuizTrail}>Encerrar trilha</button></> : <><button className="primary-btn" type="button" onClick={endQuizTrail}>Concluir trilha <Check size={17} aria-hidden="true" /></button><button className="secondary-btn" type="button" onClick={() => void start(active)}>Refazer este quiz</button></> : <><button className="primary-btn" type="button" onClick={() => void start(active)}>Tentar novamente <ArrowRight size={17} aria-hidden="true" /></button><button className="secondary-btn" type="button" onClick={closeQuiz}>Escolher outro quiz</button></>}</div>
              </section> : <div ref={revealContainerRef} className="quiz-reveal-root reveal" aria-label="Questões do quiz">
                <div className="slides">{active.questions.map((question, questionIndex) => <section key={question.id} aria-label={`Questão ${questionIndex + 1} de ${active.questions.length}`}>
                  <article className="game-card" aria-labelledby={`game-heading-${questionIndex}`}>
                    <button className="back-link" type="button" onClick={closeQuiz}><ArrowLeft size={17} aria-hidden="true" /> Sair do quiz</button>
                    <div className="game-heading"><span className="eyebrow">{active.category}</span><h1 id={`game-heading-${questionIndex}`}>{active.title}</h1></div>
                    {activeQuizTrail&&<div className="quiz-trail-game-progress"><span>TRILHA · ETAPA {activeQuizTrail.currentIndex+1} DE {activeQuizTrail.quizIds.length}</span><strong>{activeQuizTrail.currentIndex+1<activeQuizTrail.quizIds.length?catalog.find(quiz=>quiz.id===activeQuizTrail.quizIds[activeQuizTrail.currentIndex+1])?.title:'Último quiz da trilha'}</strong></div>}
                    <div className="progress-line" role="progressbar" aria-label="Progresso do quiz" aria-valuemin={0} aria-valuemax={active.questions.length} aria-valuenow={questionIndex} aria-valuetext={'Respondidas ' + questionIndex + ' de ' + active.questions.length}><span style={{ width: (questionIndex / active.questions.length * 100) + '%' }} /></div>
                    <div className="game-meta"><span>Questão <strong>{questionIndex + 1}</strong> de {active.questions.length}</span>{questionIndex === index && <span className={['timer', seconds <= 5 ? 'urgent' : ''].filter(Boolean).join(' ')} role="timer" aria-label={'Tempo restante: ' + seconds + ' segundos'} aria-live="off"><Clock3 size={17} aria-hidden="true" /> 00:{String(seconds).padStart(2, '0')}</span>}</div>
                    <h2 className="question-text" id={`question-heading-${questionIndex}`} tabIndex={-1}>{question.text}</h2>
                    <fieldset className="options-list" aria-labelledby={`question-heading-${questionIndex}`}>
                      <legend className="visually-hidden">Selecione uma alternativa</legend>
                      {question.options.map((option, optionIndex) => <label key={option.id} className={['option', selectedByQuestion[question.id] === option.id ? 'selected' : ''].filter(Boolean).join(' ')}>
                        <input type="radio" name={'question-' + question.id} value={option.id} checked={selectedByQuestion[question.id] === option.id} disabled={questionIndex > index} onChange={() => setSelectedByQuestion(current => ({ ...current, [question.id]: option.id }))} />
                        <span className="option-letter" aria-hidden="true">{letters[optionIndex]}</span><span className="option-text">{option.text}</span>
                        {selectedByQuestion[question.id] === option.id && <Check className="option-check" size={19} aria-hidden="true" />}
                      </label>)}
                    </fieldset>
                    {questionIndex === index && <p className="visually-hidden" aria-live="polite">{selected ? 'Alternativa ' + letters[question.options.findIndex(option => option.id === selected) ?? 0] + ' selecionada.' : 'Selecione uma alternativa.'}</p>}
                    <div className="game-footer"><p>O tempo restante aparece ao lado do número da questão.</p><button className="primary-btn" type="button" disabled={questionIndex > index || !selectedByQuestion[question.id]} onClick={() => void advance(questionIndex)}>{questionIndex === active.questions.length - 1 ? 'Ver resultado' : 'Confirmar resposta'} <ArrowRight size={17} aria-hidden="true" /></button></div>
                  </article>
                </section>)}</div>
              </div>}
            </main>}
      {authOpen && <AuthDialog onClose={() => { setAuthOpen(false); if (!getToken()) setReportTarget(null); }} onAuthenticated={onAuthenticated} />}
      {welcomeTourOpen && user && !authOpen && <WelcomeTour key={user.id} user={user} onClose={closeWelcomeTour} stepId={welcomeTourStepId} onStepChange={prepareWelcomeTourStep} />}
      {reportTarget && user && <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />}
      {quizContextMenu && <div className="quiz-context-menu" role="menu" aria-label="Opções do quiz" style={{ left: quizContextMenu.x, top: quizContextMenu.y }}>
        {user?.role === 'ADMIN' && <>
          <button type="button" role="menuitem" onClick={() => openAdminQuizEditor(quizContextMenu.quizId)}><Edit3 size={16} aria-hidden="true" /> Editar quiz</button>
          <button type="button" role="menuitem" className="danger" onClick={() => void removeQuizFromLibrary(quizContextMenu.quizId)}><Trash2 size={16} aria-hidden="true" /> Excluir quiz</button>
        </>}
        <button type="button" role="menuitem" onClick={() => requestReport({targetType:'QUIZ',targetId:quizContextMenu.quizId,targetLabel:quizContextMenu.quizTitle})}><Flag size={16} aria-hidden="true" /> Denunciar quiz</button>
        {quizContextMenu.authorId && <button type="button" role="menuitem" onClick={() => openPublicProfile(quizContextMenu.authorId!)}><UserRound size={16} aria-hidden="true" /> Ir para perfil do autor</button>}
      </div>}
    </div>
  );
}

