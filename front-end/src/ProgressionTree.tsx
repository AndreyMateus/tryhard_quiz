import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Check, CircleHelp, Crown, LockKeyhole, Play, Sparkles, Sprout, Star, Target, Trophy, Zap } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import AdminInfoTooltip from './AdminInfoTooltip';
import Breadcrumbs from './Breadcrumbs';

type LearningContent = { id: string; title: string; description: string; difficulty: string; questionCount: number };
type Stage = { key: string; title: string; requiredMastery: number; unlocked: boolean; content: LearningContent[] };
type SubjectPath = { subject: string; masteryPercent: number; answered: number; unlockedStages: number; stages: Stage[] };
type ProgressionData = { userId: string; playerName: string; experience: number; level: number; unlockedStages: number; totalStages: number; subjects: SubjectPath[] };

const icons = [Sprout, Zap, Star, Crown];

export default function ProgressionTree({ userId, onClose, onStartQuiz, embedded = false }: { userId?: string; onClose: () => void; onStartQuiz?: (quizId: string) => void; embedded?: boolean }) {
  const [data, setData] = useState<ProgressionData | null>(null);
  const [error, setError] = useState('');
  const [selectedStages, setSelectedStages] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const endpoint = userId ? `/api/admin/users/${encodeURIComponent(userId)}/progression` : '/api/users/me/progression';
    apiFetch(endpoint).then(async response => {
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar a árvore de progressão.'));
      const result = await response.json() as ProgressionData;
      if (active) {
        setData(result);
        setSelectedStages(Object.fromEntries(result.subjects.map(subject => [subject.subject, subject.stages.filter(stage => stage.unlocked).reverse()[0]?.key ?? subject.stages[0]?.key ?? 'beginner'])));
      }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Não foi possível carregar a árvore de progressão.'); });
    return () => { active = false; };
  }, [userId]);

  const Container = embedded ? 'section' : 'main';
  return <Container id={embedded ? undefined : 'main-content'} tabIndex={-1} className="progression-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: userId ? 'Painel administrativo' : 'Meu perfil', onSelect: onClose }, { label: 'Árvore de progressão' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar</button>
    <header className="progression-heading"><span className="progression-heading-icon" aria-hidden="true"><Sparkles size={25} /></span><p className="eyebrow">TRILHAS DE APRENDIZAGEM</p><h1>Árvore de progressão</h1><p>Avance matéria por matéria. Seu domínio abre novos níveis e conteúdos para praticar.</p></header>
    {error && <div className="form-error" role="alert">{error}</div>}
    {!data && !error && <p className="progression-loading" role="status">Preparando suas trilhas…</p>}
    {data && <>
      {userId && <p className="progression-player-label">Árvore de <strong>{data.playerName}</strong></p>}
      <section className="progression-overview" aria-label="Resumo da progressão"><article><span><Trophy size={19} aria-hidden="true" /></span><div><strong>Nível {data.level}</strong><small>nível geral do jogador{embedded&&<AdminInfoTooltip text="Nível global do jogador, derivado da experiência acumulada na plataforma." />}</small></div></article><article><span><Zap size={19} aria-hidden="true" /></span><div><strong>{data.experience.toLocaleString('pt-BR')} XP</strong><small>experiência acumulada{embedded&&<AdminInfoTooltip text="Total de pontos de experiência registrados para este jogador." />}</small></div></article><article><span><Target size={19} aria-hidden="true" /></span><div><strong>{data.unlockedStages}/{data.totalStages}</strong><small>etapas desbloqueadas{embedded&&<AdminInfoTooltip text="Quantidade de etapas liberadas pelo domínio atual sobre o total de etapas disponíveis nas matérias." />}</small></div></article></section>
      {data.subjects.length === 0 ? <section className="progression-empty"><BookOpen size={25} aria-hidden="true" /><h2>Nenhuma trilha publicada ainda</h2><p>Quando houver quizzes publicados, as matérias disponíveis aparecerão aqui.</p><button className="primary-btn" type="button" onClick={onClose}>Voltar</button></section> : <section className="progression-paths" aria-label="Trilhas por matéria">
        {data.subjects.map(subject => {
          const selected = subject.stages.find(stage => stage.key === selectedStages[subject.subject]) ?? subject.stages[0];
          return <article className="progression-subject" key={subject.subject}>
            <header className="progression-subject-header"><div><span className="progression-subject-icon"><BookOpen size={18} aria-hidden="true" /></span><div><h2>{subject.subject}</h2><small>{subject.answered} respostas analisadas · {subject.unlockedStages}/4 etapas liberadas{embedded&&<AdminInfoTooltip text="A etapa é liberada quando o percentual de domínio alcança o requisito daquela fase. O progresso considera respostas registradas nesta matéria." />}</small></div></div><strong className="progression-mastery">{subject.masteryPercent}%<small>domínio{embedded&&<AdminInfoTooltip text="Percentual de respostas corretas do jogador nesta matéria." />}</small></strong></header>
            <div className="progression-track" role="progressbar" aria-label={`Domínio em ${subject.subject}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={subject.masteryPercent}><span style={{ width: `${subject.masteryPercent}%` }} /></div>
            <ol className="progression-stage-list" aria-label={`Etapas de ${subject.subject}`}>
              {subject.stages.map((stage,index) => { const StageIcon=icons[index]; const isSelected=stage.key===selected?.key; return <li className={`${stage.unlocked?'is-unlocked':'is-locked'} ${isSelected?'is-selected':''}`} key={stage.key}>
                <button type="button" aria-pressed={isSelected} onClick={() => setSelectedStages(current => ({ ...current, [subject.subject]: stage.key }))}>
                  <span className="progression-stage-node">{stage.unlocked?<StageIcon size={18} aria-hidden="true" />:<LockKeyhole size={16} aria-hidden="true" />}</span><span className="progression-stage-title">{stage.title}</span><small>{stage.unlocked?'Desbloqueado':`Domínio ${stage.requiredMastery}%`}</small>
                </button>
              </li>; })}
            </ol>
            {selected && <section className="progression-content" aria-label={`${selected.title} em ${subject.subject}`}>
              <div className="progression-content-heading"><div><span className="eyebrow">{selected.unlocked?'ETAPA DISPONÍVEL':'PRÓXIMO MARCO'}</span><h3>{selected.title} · {subject.subject}</h3></div><span>{selected.unlocked?<Check size={16} aria-hidden="true" />:<LockKeyhole size={15} aria-hidden="true" />} {selected.unlocked?'Liberado':`${selected.requiredMastery}% para liberar`}</span></div>
              {!selected.unlocked ? <p className="progression-locked-note">Aumente seu domínio nesta matéria respondendo quizzes e praticando no modo Reel. Ao atingir {selected.requiredMastery}%, esta etapa abre automaticamente.</p> : <>
                {selected.key==='specialist' && <p className="progression-locked-note">Desafio cumulativo: revise os quizzes da matéria e mantenha pelo menos 85% de domínio.</p>}
                {selected.content.length ? <div className="progression-content-list">{selected.content.map(quiz => <article key={quiz.id}><span className="progression-quiz-icon"><BookOpen size={17} aria-hidden="true" /></span><div><strong>{quiz.title}</strong><small>{quiz.difficulty} · {quiz.questionCount} questões</small><p>{quiz.description}</p></div>{onStartQuiz && !userId && <button className="progression-play" type="button" onClick={() => onStartQuiz(quiz.id)} aria-label={`Jogar ${quiz.title}`}><Play size={16} aria-hidden="true" /> Jogar</button>}</article>)}</div> : <p className="progression-locked-note">Ainda não há quizzes publicados para esta etapa. Continue estudando esta matéria e volte para acompanhar novos conteúdos.</p>}
              </>}
            </section>}
          </article>;
        })}
      </section>}
      <p className="progression-method"><CircleHelp size={15} aria-hidden="true" /> O domínio é calculado pela precisão das respostas em quizzes e no modo Reel. As etapas exigem 0%, 50%, 70% e 85% de domínio; a etapa Especialista reúne uma revisão cumulativa da matéria.</p>
    </>}
  </Container>;
}
