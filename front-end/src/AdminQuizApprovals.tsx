import { useCallback, useEffect, useState } from 'react';
import { BookOpenCheck, Check, ChevronDown, CircleAlert, Clock3, X } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import AdminInfoTooltip from './AdminInfoTooltip';

type PendingQuiz={id:string;title:string;description:string;category:string;difficulty:string;authorId:string|null;authorName:string|null;questionCount:number;createdAt:string};
type QuizDetails={id:string;title:string;questions:{id:string;text:string;explanation:string;options:{id:string;text:string;correct:boolean}[]}[]};
const dateLabel=(value:string)=>{const date=new Date(value.replace(' ','T')+(value.endsWith('Z')?'':'Z'));return Number.isNaN(date.getTime())?'—':date.toLocaleString('pt-BR');};

export default function AdminQuizApprovals(){
  const [enabled,setEnabled]=useState(false);
  const [pending,setPending]=useState<PendingQuiz[]>([]);
  const [expanded,setExpanded]=useState('');
  const [details,setDetails]=useState<QuizDetails|null>(null);
  const [loadingDetails,setLoadingDetails]=useState('');
  const [saving,setSaving]=useState(false);
  const [busyId,setBusyId]=useState('');
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');

  const loadPending=useCallback(async()=>{
    const response=await apiFetch('/api/admin/quizzes/pending-approval');
    if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível carregar os quizzes pendentes.'));
    setPending(await response.json() as PendingQuiz[]);
  },[]);

  useEffect(()=>{
    let mounted=true;
    Promise.all([apiFetch('/api/admin/settings/quiz-approval'),apiFetch('/api/admin/quizzes/pending-approval')]).then(async([settingResponse,pendingResponse])=>{
      if(!settingResponse.ok)throw new Error(await responseMessage(settingResponse,'Não foi possível carregar a configuração.'));
      if(!pendingResponse.ok)throw new Error(await responseMessage(pendingResponse,'Não foi possível carregar os quizzes pendentes.'));
      const setting=await settingResponse.json() as {enabled:boolean};const items=await pendingResponse.json() as PendingQuiz[];
      if(mounted){setEnabled(setting.enabled);setPending(items);}
    }).catch(reason=>{if(mounted)setError(reason instanceof Error?reason.message:'Não foi possível carregar a aprovação de quizzes.');});
    return()=>{mounted=false;};
  },[]);

  const toggle=async()=>{
    setSaving(true);setError('');setMessage('');
    try{const response=await apiFetch('/api/admin/settings/quiz-approval',{method:'PUT',body:JSON.stringify({enabled:!enabled})});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível atualizar a configuração.'));const result=await response.json() as {enabled:boolean};setEnabled(result.enabled);setMessage(result.enabled?'A aprovação foi ativada para novos quizzes da comunidade.':'A aprovação foi desativada para novos quizzes da comunidade.');}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível atualizar a configuração.');}
    finally{setSaving(false);}
  };

  const toggleDetails=async(id:string)=>{
    if(expanded===id){setExpanded('');setDetails(null);return;}
    setExpanded(id);setDetails(null);setLoadingDetails(id);setError('');
    try{const response=await apiFetch('/api/admin/quizzes/'+encodeURIComponent(id));if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível carregar a prévia.'));setDetails(await response.json() as QuizDetails);}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível carregar a prévia.');}
    finally{setLoadingDetails('');}
  };

  const review=async(quiz:PendingQuiz,decision:'APPROVED'|'REJECTED')=>{
    setBusyId(quiz.id);setError('');setMessage('');
    try{const response=await apiFetch('/api/admin/quizzes/'+encodeURIComponent(quiz.id)+'/approval',{method:'POST',body:JSON.stringify({decision})});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível concluir a revisão.'));setPending(current=>current.filter(item=>item.id!==quiz.id));setExpanded('');setDetails(null);setMessage(decision==='APPROVED'?`“${quiz.title}” foi aprovado e publicado.`:`“${quiz.title}” foi recusado.`);}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível concluir a revisão.');}
    finally{setBusyId('');}
  };

  return <section className="admin-quiz-approval" aria-labelledby="quiz-approval-title">
    <header className="admin-quiz-approval-heading"><span className="admin-quiz-approval-icon"><BookOpenCheck size={20} aria-hidden="true"/></span><div><span className="eyebrow">CONTROLE DE PUBLICAÇÃO</span><h2 id="quiz-approval-title">Aprovação de quizzes<AdminInfoTooltip text="Quando ativada, a regra mantém novos quizzes da comunidade privados até a revisão. Quizzes pendentes continuam na fila mesmo que a regra seja desligada." /></h2><p>Controle se quizzes criados pela comunidade precisam ser revisados antes de aparecer na biblioteca.</p></div></header>
    <div className="admin-quiz-approval-setting"><div><strong>Exigir aprovação administrativa</strong><small>{enabled?'Novos quizzes ficam privados até a aprovação de um admin. Os que já estão pendentes continuam na fila.':'Novos quizzes são publicados automaticamente. Os que já estão pendentes continuam na fila até a revisão.'}</small></div><button className={'profile-switch-btn '+(enabled?'active':'')} type="button" role="switch" aria-checked={enabled} aria-label="Exigir aprovação de quizzes da comunidade" disabled={saving} onClick={()=>void toggle()}><span className="profile-switch-thumb"/></button></div>
    {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}
    <div className="admin-pending-quizzes-heading"><div><h3>Quizzes aguardando análise<AdminInfoTooltip text="Quizzes enviados por jogadores enquanto a aprovação está ativa. Aprovar publica o quiz; recusar impede sua publicação." /></h3><span>{pending.length} pendente{pending.length===1?'':'s'}</span></div><button className="table-action" type="button" onClick={()=>void loadPending().catch(reason=>setError(reason instanceof Error?reason.message:'Falha ao atualizar a fila.'))}>Atualizar fila</button></div>
    {!pending.length?<div className="admin-pending-empty"><Check size={18} aria-hidden="true"/><span>Nenhum quiz aguardando aprovação.</span></div>:<div className="admin-pending-list">{pending.map(quiz=><article className="admin-pending-quiz" key={quiz.id}>
      <header><div><span className="admin-pending-status"><Clock3 size={13} aria-hidden="true"/> Aguardando análise</span><h4>{quiz.title}</h4><p>{quiz.description}</p></div><span className="admin-pending-count">{quiz.questionCount} questão{quiz.questionCount===1?'':'ões'}</span></header>
      <div className="admin-pending-meta"><span>{quiz.category} · {quiz.difficulty}</span><span>Por {quiz.authorName||'Conta removida'}</span><time>{dateLabel(quiz.createdAt)}</time></div>
      <div className="admin-pending-actions"><button type="button" className="table-action" aria-expanded={expanded===quiz.id} onClick={()=>void toggleDetails(quiz.id)}>{expanded===quiz.id?'Fechar prévia':'Revisar perguntas'} <ChevronDown size={14} className={expanded===quiz.id?'open':''}/></button><button type="button" className="secondary-btn admin-pending-reject" disabled={busyId===quiz.id} onClick={()=>void review(quiz,'REJECTED')}><X size={15} aria-hidden="true"/> Recusar</button><button type="button" className="primary-btn" disabled={busyId===quiz.id} onClick={()=>void review(quiz,'APPROVED')}><Check size={15} aria-hidden="true"/> Aprovar e publicar</button></div>
      {expanded===quiz.id&&<div className="admin-pending-preview">{loadingDetails===quiz.id?<p role="status">Carregando perguntas…</p>:details?.id===quiz.id?<ol>{details.questions.map((question,index)=><li key={question.id}><strong>{index+1}. {question.text}</strong><ul>{question.options.map(option=><li className={option.correct?'correct':''} key={option.id}>{option.text}{option.correct?' · Resposta correta':''}</li>)}</ul>{question.explanation&&<p>{question.explanation}</p>}</li>)}</ol>:<p><CircleAlert size={15}/> Não foi possível mostrar a prévia deste quiz.</p>}</div>}
    </article>)}</div>}
  </section>;
}
