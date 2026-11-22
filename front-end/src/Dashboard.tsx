import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Award, BarChart3, BookOpen, Clock3, Flame, Heart, Plus, Trophy } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import Breadcrumbs from './Breadcrumbs';

type Attempt = { id: string; quizId: string; title: string; score: number; correctCount: number; totalQuestions: number; timeSpentSeconds: number; finishedAt: string };
type Quiz = { id: string; title: string; category: string; questionCount: number };
type DashboardData = { attemptsCompleted: number; accuracyPercent: number; quizzesCreated: number; favorites: number; experience: number; level: number; reelSessions: number; reelCorrect: number; reelIncorrect: number; reelBestCombo: number; reelExperience: number; recentAttempts: Attempt[]; myQuizzes: Quiz[] };

export default function Dashboard({ onClose, onManageQuizzes, onOpenReels }: { onClose: () => void; onManageQuizzes: () => void; onOpenReels: () => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/users/me/dashboard')
      .then(async response => {
        if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar o painel.'));
        setData(await response.json() as DashboardData);
      })
      .catch(reason => setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o painel.'));
  }, []);

  return <main id="main-content" tabIndex={-1} className="dashboard-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: 'Meu painel' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar à biblioteca</button>
    <div className="dashboard-heading">
      <div><span className="eyebrow">ÁREA DO ALUNO</span><h1>Meu painel</h1><p>Acompanhe suas tentativas e organize os quizzes que criou.</p></div>
      <button className="primary-btn" type="button" onClick={onManageQuizzes}><Plus size={17} aria-hidden="true" /> Criar quiz</button>
    </div>

    {error && <div className="form-error" role="alert">{error}</div>}
    {!data && !error && <div className="dashboard-loading" role="status" aria-live="polite">Carregando seu painel…</div>}
    {data && <>
      <section className="dashboard-stats" aria-label="Resumo do seu aprendizado">
        <article><span className="dashboard-stat-icon coral" aria-hidden="true"><Trophy size={19} /></span><div><b>{data.attemptsCompleted}</b><small>quizzes concluídos</small></div></article>
        <article><span className="dashboard-stat-icon green" aria-hidden="true"><BarChart3 size={19} /></span><div><b>{data.accuracyPercent}%</b><small>de acertos no total</small></div></article>
        <article><span className="dashboard-stat-icon violet" aria-hidden="true"><BookOpen size={19} /></span><div><b>{data.quizzesCreated}</b><small>quizzes criados</small></div></article>
        <article><span className="dashboard-stat-icon peach" aria-hidden="true"><Heart size={19} /></span><div><b>{data.favorites}</b><small>favoritos salvos</small></div></article>
        <article><span className="dashboard-stat-icon violet" aria-hidden="true"><Award size={19} /></span><div><b>Nível {data.level}</b><small>{data.experience.toLocaleString('pt-BR')} XP</small></div></article>
      </section>

      <section className="reel-dashboard-card" aria-labelledby="reel-dashboard-heading">
        <div className="reel-dashboard-intro"><span className="reel-dashboard-icon" aria-hidden="true"><Flame size={21} /></span><div><span className="eyebrow">MODO INFINITO</span><h2 id="reel-dashboard-heading">Seu histórico Reel</h2><p>Respostas e XP salvos em todas as suas sequências.</p></div></div>
        <div className="reel-dashboard-stats"><span><strong>{data.reelSessions}</strong> sessões</span><span><strong>{data.reelCorrect}</strong> acertos</span><span><strong>{data.reelIncorrect}</strong> erros</span><span><strong>{data.reelBestCombo}x</strong> maior combo</span><span><strong>{data.reelExperience.toLocaleString('pt-BR')}</strong> XP no Reel</span></div>
        <button className="reel-dashboard-action" type="button" onClick={onOpenReels}><Flame size={16} aria-hidden="true" /> Continuar jogando</button>
      </section>

      <div className="dashboard-content">
        <section className="dashboard-panel" aria-labelledby="recent-heading">
          <div className="dashboard-panel-head"><div><span className="eyebrow">SEU HISTÓRICO</span><h2 id="recent-heading">Tentativas recentes</h2></div><span>{data.attemptsCompleted} no total</span></div>
          {data.recentAttempts.length ? <ol className="dashboard-list">
            {data.recentAttempts.map(attempt => <li className="dashboard-attempt" key={attempt.id}>
              <span className="attempt-medal" aria-hidden="true"><Trophy size={17} /></span>
              <div className="attempt-detail"><b>{attempt.title}</b><small>{attempt.correctCount} de {attempt.totalQuestions} corretas · {attempt.timeSpentSeconds} s · {new Date(attempt.finishedAt).toLocaleDateString('pt-BR')}</small></div>
              <strong aria-label={Math.round(attempt.correctCount / Math.max(attempt.totalQuestions, 1) * 100) + ' por cento de acertos'}>{Math.round(attempt.correctCount / Math.max(attempt.totalQuestions, 1) * 100)}%</strong>
            </li>)}
          </ol> : <div className="dashboard-empty"><p>Seu histórico aparecerá aqui depois que você concluir um quiz.</p><button className="text-action" type="button" onClick={onClose}>Explorar quizzes <ArrowRight size={16} aria-hidden="true" /></button></div>}
        </section>

        <section className="dashboard-panel" aria-labelledby="my-quizzes-heading">
          <div className="dashboard-panel-head"><div><span className="eyebrow">CONTEÚDO DA COMUNIDADE</span><h2 id="my-quizzes-heading">Meus quizzes</h2></div><button className="text-action" type="button" onClick={onManageQuizzes}>Gerenciar <ArrowRight size={16} aria-hidden="true" /></button></div>
          {data.myQuizzes.length ? <ul className="dashboard-list">
            {data.myQuizzes.slice(0, 5).map(quiz => <li className="dashboard-quiz" key={quiz.id}>
              <span className="quiz-mini-icon" aria-hidden="true"><BookOpen size={17} /></span><div><b>{quiz.title}</b><small>{quiz.category} · {quiz.questionCount} perguntas</small></div>
            </li>)}
          </ul> : <div className="dashboard-empty"><p>Crie um quiz para compartilhar um tema que você conhece.</p><button className="primary-btn" type="button" onClick={onManageQuizzes}><Plus size={16} aria-hidden="true" /> Criar meu primeiro quiz</button></div>}
        </section>
      </div>
      <aside className="dashboard-tip"><Clock3 size={18} aria-hidden="true" /><span><strong>Dica de estudo:</strong> revisar as explicações ajuda a consolidar o conteúdo.</span></aside>
    </>}
  </main>;
}

