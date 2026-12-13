import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Brain, CircleHelp, Compass, Lightbulb, LockKeyhole, Sparkles, Target, X } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import Breadcrumbs from './Breadcrumbs';

type Subject={name:string;questionCount:number};
type Choice={id:string;text:string};
type DiagnosticQuestion={questionId:string;topic:string;difficulty:string;text:string;options:Choice[]};
type Session={sessionId:string;subject:string;questionCount:number;questions:DiagnosticQuestion[]};
type TopicResult={quizId:string;topic:string;answered:number;correct:number;masteryPercent:number};
type Recommendation={quizId:string;title:string;category:string;masteryPercent:number;reason:string};
type Report={subject:string;analyzedQuestions:number;overallMasteryPercent:number;suggestedLevel:string;consolidated:TopicResult[];partial:TopicResult[];gaps:TopicResult[];recommendations:Recommendation[]};

export default function DiagnosticMode({onClose,onStartQuiz,onOpenProgression}:{onClose:()=>void;onStartQuiz:(quizId:string)=>void;onOpenProgression:()=>void}) {
  const [subjects,setSubjects]=useState<Subject[]>([]);
  const [session,setSession]=useState<Session|null>(null);
  const [answers,setAnswers]=useState<Record<string,string|null>>({});
  const [index,setIndex]=useState(0);
  const [report,setReport]=useState<Report|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const openSessionId=useRef<string|null>(null);
  const current=session?.questions[index];
  const completedCount=useMemo(()=>session?.questions.filter(question=>Object.prototype.hasOwnProperty.call(answers,question.questionId)).length??0,[session,answers]);

  useEffect(()=>{openSessionId.current=session?.sessionId??null;},[session?.sessionId]);
  useEffect(()=>()=>{const sessionId=openSessionId.current;if(sessionId)void apiFetch(`/api/diagnostic/${encodeURIComponent(sessionId)}`,{method:'DELETE'});},[]);

  const exitPage=()=>{onClose();};
  const leaveAssessment=()=>{
    if(session)void apiFetch(`/api/diagnostic/${encodeURIComponent(session.sessionId)}`,{method:'DELETE'});
    setSession(null);setAnswers({});setIndex(0);
  };

  useEffect(()=>{
    let active=true;
    apiFetch('/api/diagnostic/subjects').then(async response=>{
      if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível carregar as matérias.'));
      const data=await response.json() as Subject[];if(active)setSubjects(data);
    }).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Não foi possível carregar as matérias.');});
    return()=>{active=false;};
  },[]);

  const begin=async(subject:string)=>{
    setBusy(true);setError('');
    try{
      const response=await apiFetch('/api/diagnostic/start',{method:'POST',body:JSON.stringify({subject})});
      if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível iniciar o diagnóstico.'));
      const next=await response.json() as Session;setSession(next);setAnswers({});setIndex(0);setReport(null);
    }catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível iniciar o diagnóstico.');}finally{setBusy(false);}
  };

  const submit=async()=>{
    if(!session)return;setBusy(true);setError('');
    try{
      const response=await apiFetch(`/api/diagnostic/${encodeURIComponent(session.sessionId)}/submit`,{method:'POST',body:JSON.stringify({answers:session.questions.map(question=>({questionId:question.questionId,selectedOptionId:answers[question.questionId]??null}))})});
      if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível gerar seu relatório.'));
      setReport(await response.json() as Report);setSession(null);
    }catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível gerar seu relatório.');}finally{setBusy(false);}
  };

  const advance=()=>{if(!session)return;if(index+1<session.questions.length)setIndex(index+1);else void submit();};
  return <main id="main-content" tabIndex={-1} className="diagnostic-page">
    <Breadcrumbs items={[{label:'Biblioteca',onSelect:exitPage},{label:'Meu perfil',onSelect:exitPage},{label:'Modo diagnóstico'}]}/>
    <button className="back-link" type="button" onClick={()=>{if(report){setReport(null);return;}if(session){leaveAssessment();return;}onClose();}}><ArrowLeft size={17} aria-hidden="true"/>{report?'Voltar às matérias':session?'Sair do diagnóstico':'Voltar'}</button>
    <header className="diagnostic-heading"><span className="diagnostic-heading-icon"><Brain size={24} aria-hidden="true"/></span><p className="eyebrow">CONHEÇA SEU PONTO DE PARTIDA</p><h1>Modo diagnóstico</h1><p>Descubra o que você já domina e onde vale a pena concentrar os estudos. Esta avaliação não gera nota nem altera seu ranking ou XP.</p></header>
    {error&&<div className="diagnostic-error" role="alert">{error}<button type="button" aria-label="Fechar aviso" onClick={()=>setError('')}><X size={15}/></button></div>}
    {!session&&!report&&<section className="diagnostic-subject-picker"><div className="diagnostic-section-head"><div><span className="eyebrow">ESCOLHA UMA MATÉRIA</span><h2>Por onde quer começar?</h2></div><span>{subjects.length} matérias</span></div>{subjects.length?<div className="diagnostic-subject-grid">{subjects.map(subject=><button className="diagnostic-subject-card" key={subject.name} type="button" disabled={busy} onClick={()=>void begin(subject.name)}><span><BookOpen size={19}/></span><div><strong>{subject.name}</strong><small>{subject.questionCount} questões disponíveis</small></div><ArrowRight size={17}/></button>)}</div>:<div className="diagnostic-empty"><CircleHelp size={23}/><strong>{error?'Não foi possível carregar as matérias':'Nenhuma matéria disponível'}</strong><span>O diagnóstico aparece quando houver questões publicadas.</span></div>}</section>}
    {session&&current&&<section className="diagnostic-assessment"><div className="diagnostic-progress-head"><span>DIAGNÓSTICO · {session.subject}</span><strong>Questão {index+1} de {session.questionCount}</strong></div><div className="diagnostic-progress-track" role="progressbar" aria-label="Progresso do diagnóstico" aria-valuemin={0} aria-valuemax={session.questionCount} aria-valuenow={index+1}><span style={{width:`${(index+1)/session.questionCount*100}%`}}/></div><div key={current.questionId} className="diagnostic-question-card quiz-swipe-enter"><span className="diagnostic-topic"><BookOpen size={14}/>{current.topic}</span><h2>{current.text}</h2><p>Escolha uma alternativa. Se não souber, pode seguir sem resposta: o diagnóstico serve para encontrar seu ponto de partida.</p><fieldset><legend className="visually-hidden">Alternativas da questão</legend>{current.options.map((option,optionIndex)=><label key={option.id} className={'diagnostic-option'+(answers[current.questionId]===option.id?' selected':'')}><input type="radio" name={current.questionId} checked={answers[current.questionId]===option.id} onChange={()=>setAnswers(value=>({...value,[current.questionId]:option.id}))}/><span>{String.fromCharCode(65+optionIndex)}</span><span>{option.text}</span></label>)}</fieldset><button type="button" className="diagnostic-skip" onClick={()=>setAnswers(value=>({...value,[current.questionId]:null}))}>Não sei / deixar em branco</button></div><footer className="diagnostic-assessment-footer"><span>{completedCount} de {session.questionCount} respondidas ou revisadas</span><button className="primary-btn" type="button" disabled={busy} onClick={advance}>{index+1===session.questionCount?'Gerar relatório':'Próxima questão'} <ArrowRight size={17}/></button></footer></section>}
    {report&&<DiagnosticReport report={report} onStartQuiz={onStartQuiz} onOpenProgression={onOpenProgression} onRestart={()=>{setReport(null);setError('');}}/>}
  </main>;
}

function DiagnosticReport({report,onStartQuiz,onOpenProgression,onRestart}:{report:Report;onStartQuiz:(id:string)=>void;onOpenProgression:()=>void;onRestart:()=>void}) {
  const sections:[string,string,TopicResult[],string][]=[['Consolidado','Você demonstrou segurança nestes conteúdos.',report.consolidated,'strong'],['Parcialmente dominado','Uma revisão pode transformar estes conhecimentos em domínio.',report.partial,'partial'],['Lacunas de aprendizagem','Comece por estes assuntos para construir a base.',report.gaps,'gap']];
  return <section className="diagnostic-report" aria-labelledby="diagnostic-report-heading"><div className="diagnostic-report-banner"><span className="diagnostic-report-icon"><Sparkles size={20}/></span><div><span className="eyebrow">SEU RELATÓRIO DE APRENDIZAGEM</span><h2 id="diagnostic-report-heading">Seu ponto de partida em {report.subject}</h2><p>Analisamos {report.analyzedQuestions} questões para encontrar conhecimentos prévios e próximos passos. Este relatório não é uma nota.</p></div><span className="diagnostic-no-grade"><Target size={15}/> sem nota</span></div>
    <article className="diagnostic-level-card"><span className="diagnostic-level-symbol"><Compass size={21}/></span><div><small>NÍVEL INICIAL SUGERIDO</small><strong>{report.suggestedLevel}</strong><p>Use esta etapa como ponto de partida e avance quando estiver pronto.</p></div><button type="button" className="diagnostic-tree-button" onClick={onOpenProgression}>Ver árvore de progressão <ArrowRight size={16}/></button></article>
    <div className="diagnostic-report-grid">{sections.map(([title,description,topics,kind])=><section className={`diagnostic-topic-section ${kind}`} key={title}><header><div><h3>{title}</h3><p>{description}</p></div><strong>{topics.length}</strong></header>{topics.length?<ul>{topics.map(topic=><li key={topic.quizId}><div><strong>{topic.topic}</strong><small>{topic.correct} de {topic.answered} respostas corretas</small></div><span>{topic.masteryPercent}%</span><i aria-hidden="true"><b style={{width:`${topic.masteryPercent}%`}}/></i></li>)}</ul>:<p className="diagnostic-section-empty">Nenhum tópico nesta faixa. Continue explorando a matéria.</p>}</section>)}</div>
    <section className="diagnostic-recommendations"><header><span className="diagnostic-recommendation-icon"><Lightbulb size={19}/></span><div><h3>Conteúdos recomendados</h3><p>Comece pelo que mais precisa de prática, na ordem sugerida.</p></div></header>{report.recommendations.length?<div className="diagnostic-recommendation-list">{report.recommendations.map((item,index)=><article key={item.quizId}><span className="diagnostic-recommendation-number">{index+1}</span><div><strong>{item.title}</strong><small>{item.category} · {item.reason}</small></div><button className="primary-btn" type="button" onClick={()=>onStartQuiz(item.quizId)}>Estudar <ArrowRight size={15}/></button></article>)}</div>:<p className="diagnostic-section-empty">Explore outros quizzes desta matéria para continuar aprendendo.</p>}</section>
    <div className="diagnostic-report-actions"><button className="secondary-btn" type="button" onClick={onRestart}>Fazer outro diagnóstico</button><p><LockKeyhole size={14}/> Diagnóstico independente das notas, do XP e do ranking.</p></div>
  </section>;
}
