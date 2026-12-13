import { useEffect, useState } from 'react';
import { ArrowLeft, BarChart3, BookOpen, Clock3, Play, RefreshCw } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import Breadcrumbs from './Breadcrumbs';

type Quiz = { id: string; title: string; description: string; category: string; difficulty: string; time: number; questionCount: number; coverDataUrl: string | null; authorId: string | null; authorName: string };
type PopularQuiz = { rank: number; quiz: Quiz; accesses: number };

const accessLabel = (value: number) => `${value.toLocaleString('pt-BR')} ${value === 1 ? 'acesso' : 'acessos'}`;

export default function Quizz100({ onClose, defaultCover, onStartQuiz }: { onClose: () => void; defaultCover: string; onStartQuiz: (id: string) => void }) {
  const [quizzes, setQuizzes] = useState<PopularQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try {
      const response = await apiFetch('/api/quizzes/popular');
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar Top Quizzes.'));
      setQuizzes(await response.json() as PopularQuiz[]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar Top Quizzes.');
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, []);

  return <main id="main-content" tabIndex={-1} className="quizz100-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: 'Top Quizzes' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar à biblioteca</button>
    <header className="quizz100-heading"><span className="quizz100-heading-icon"><BarChart3 size={24} aria-hidden="true" /></span><p className="eyebrow">POPULAR NA COMUNIDADE</p><h1>Top Quizzes</h1><p>Os 100 quizzes mais acessados, ordenados pelas tentativas iniciadas na biblioteca.</p></header>
    {error && <div className="leaderboard-error" role="alert"><span>{error}</span><button className="secondary-btn" type="button" onClick={() => void load()}><RefreshCw size={16} aria-hidden="true" /> Tentar novamente</button></div>}
    {loading && <p className="leaderboard-state" role="status">Carregando os quizzes mais acessados…</p>}
    {!loading && !error && !quizzes.length && <section className="leaderboard-empty"><span aria-hidden="true"><BookOpen size={25} /></span><h2>A biblioteca está pronta para ganhar acessos.</h2><p>Os quizzes iniciados aparecerão aqui conforme a comunidade começar a jogar.</p><button className="leaderboard-empty-action" type="button" onClick={onClose}>Explorar quizzes</button></section>}
    {!loading && quizzes.length > 0 && <>
      <div className="quizz100-list-heading"><div><span className="eyebrow">RANKING DA BIBLIOTECA</span><h2>Top {quizzes.length} quizzes</h2></div><span>{quizzes.length} quizzes</span></div>
      <section className="quizz100-grid" aria-label="Quizzes mais acessados">
        {quizzes.map(item => <article className="quizz100-card" key={item.quiz.id}>
          <div className="quizz100-cover"><img src={item.quiz.coverDataUrl || defaultCover} alt={'Capa do quiz ' + item.quiz.title} loading="lazy" /><span className="quizz100-rank">#{item.rank}</span><span className="quizz100-accesses"><BarChart3 size={14} aria-hidden="true" /> {accessLabel(item.accesses)}</span></div>
          <div className="quizz100-card-body"><small>{item.quiz.category} · {item.quiz.difficulty}</small><h3>{item.quiz.title}</h3><p>{item.quiz.description}</p><div className="quizz100-author">Por <strong>{item.quiz.authorName || 'TryhardQuiz'}</strong></div><div className="quizz100-meta"><span><BookOpen size={14} aria-hidden="true" /> {item.quiz.questionCount} perguntas</span><span><Clock3 size={14} aria-hidden="true" /> {item.quiz.time}s por pergunta</span></div><button type="button" className="primary-btn" onClick={() => onStartQuiz(item.quiz.id)}><Play size={16} aria-hidden="true" /> Jogar quiz</button></div>
        </article>)}
      </section>
      <p className="quizz100-footnote">A contagem inclui cada tentativa iniciada, mesmo que não tenha sido concluída.</p>
    </>}
  </main>;
}
