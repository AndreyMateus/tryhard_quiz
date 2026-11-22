import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Brain, ChartNoAxesCombined, CircleHelp, Target, TrendingDown, Trophy } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import Breadcrumbs from './Breadcrumbs';

type SubjectMastery = { subject: string; answered: number; correct: number; masteryPercent: number };
type WeakTopic = { subject: string; topic: string; answered: number; correct: number; masteryPercent: number };
type KnowledgeData = { userId: string; playerName: string; answered: number; correct: number; masteryPercent: number; subjects: SubjectMastery[]; weakTopics: WeakTopic[] };

export default function KnowledgeMap({ userId, onClose, embedded = false }: { userId?: string; onClose: () => void; embedded?: boolean }) {
  const [data, setData] = useState<KnowledgeData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const endpoint = userId ? `/api/admin/users/${encodeURIComponent(userId)}/knowledge` : '/api/users/me/knowledge';
    apiFetch(endpoint).then(async response => {
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar o mapa de domínio.'));
      const result = await response.json() as KnowledgeData;
      if (active) setData(result);
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o mapa de domínio.'); });
    return () => { active = false; };
  }, [userId]);

  const Container = embedded ? 'section' : 'main';
  return <Container id={embedded ? undefined : 'main-content'} tabIndex={-1} className="knowledge-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: userId ? 'Painel administrativo' : 'Meu perfil', onSelect: onClose }, { label: 'Mapa de domínio' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar</button>
    <header className="knowledge-heading"><span className="knowledge-heading-icon" aria-hidden="true"><Brain size={25} /></span><p className="eyebrow">SEU PROGRESSO DE APRENDIZAGEM</p><h1>Mapa de domínio</h1><p>Acompanhe seu desempenho por matéria e descubra quais temas merecem mais atenção.</p></header>
    {error && <div className="form-error" role="alert">{error}</div>}
    {!data && !error && <p className="knowledge-loading" role="status">Calculando seu mapa de domínio…</p>}
    {data && <>
      {userId && <p className="knowledge-player-label">Perfil de <strong>{data.playerName}</strong></p>}
      {data.answered === 0 ? <section className="knowledge-empty"><span aria-hidden="true"><BookOpen size={25} /></span><h2>Seu mapa começa na próxima resposta</h2><p>Responda quizzes ou jogue no modo Reel para ver seu domínio por matéria e receber sugestões de assuntos para revisar.</p><button className="primary-btn" type="button" onClick={onClose}>Explorar quizzes</button></section> : <>
        <section className="knowledge-summary" aria-label="Resumo do domínio"><article><span><Target size={19} aria-hidden="true" /></span><div><strong>{data.masteryPercent}%</strong><small>precisão geral</small></div></article><article><span><CircleHelp size={19} aria-hidden="true" /></span><div><strong>{data.answered}</strong><small>respostas analisadas</small></div></article><article><span><ChartNoAxesCombined size={19} aria-hidden="true" /></span><div><strong>{data.subjects.length}</strong><small>matérias praticadas</small></div></article></section>

        <section className="knowledge-subjects" aria-labelledby="knowledge-subjects-heading">
          <div className="knowledge-section-heading"><div><span className="eyebrow"><ChartNoAxesCombined size={15} aria-hidden="true" /> VISÃO POR MATÉRIA</span><h2 id="knowledge-subjects-heading">Seu domínio em cada matéria</h2></div><span>{data.subjects.length} matérias</span></div>
          {data.subjects.length ? <div className="knowledge-subject-list">{data.subjects.map(subject => <article className="knowledge-subject" key={subject.subject}>
            <div className="knowledge-subject-icon" aria-hidden="true"><BookOpen size={18} /></div><div className="knowledge-subject-main"><div className="knowledge-subject-label"><strong>{subject.subject}</strong><span>{subject.masteryPercent}%</span></div><div className="knowledge-track" role="progressbar" aria-label={`Domínio em ${subject.subject}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={subject.masteryPercent}><span style={{ width: `${subject.masteryPercent}%` }} /></div><small>{subject.correct} acertos em {subject.answered} respostas</small></div>
          </article>)}</div> : <p className="knowledge-muted">Ainda não há respostas suficientes para separar o desempenho por matéria.</p>}
        </section>

        <section className="knowledge-weaknesses" aria-labelledby="knowledge-weaknesses-heading">
          <div className="knowledge-section-heading"><div><span className="eyebrow"><TrendingDown size={15} aria-hidden="true" /> PRÓXIMOS PASSOS</span><h2 id="knowledge-weaknesses-heading">Assuntos para reforçar</h2></div><span><Trophy size={15} aria-hidden="true" /> aprendizagem contínua</span></div>
          {data.weakTopics.length ? <div className="knowledge-topic-list">{data.weakTopics.map(topic => <article key={`${topic.subject}-${topic.topic}`}><span className="knowledge-topic-icon"><TrendingDown size={17} aria-hidden="true" /></span><div><strong>{topic.topic}</strong><small>{topic.subject} · {topic.correct} acertos em {topic.answered} respostas</small></div><b>{topic.masteryPercent}%</b></article>)}</div> : <div className="knowledge-strength"><Trophy size={20} aria-hidden="true" /><p>Você está mantendo um bom desempenho nos assuntos praticados. Continue explorando novas matérias para ampliar seu domínio.</p></div>}
          <p className="knowledge-method">Um assunto aparece aqui quando sua precisão fica abaixo de 60% em pelo menos 3 respostas. O domínio por matéria considera acertos em quizzes e no modo Reel.</p>
        </section>
      </>}
    </>}
  </Container>;
}
