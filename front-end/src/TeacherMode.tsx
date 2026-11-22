import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Activity, ArrowDown, ArrowLeft, ArrowUp, BarChart3, BookOpen, Check, Clipboard, Copy, GraduationCap, LineChart as LineIcon, Plus, Printer, Search, Users, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch, responseMessage } from './api';

type Classroom = { id:string; name:string; accessCode:string; ownerId:string; ownerName:string; studentCount:number; quizCount:number; owner:boolean; joinedAt:string };
type Quiz = { id:string; title:string; category:string; difficulty:string; questionCount:number };
type AssignedQuiz = Quiz & { assignedAt:string };
type StudentProgress = { userId:string; name:string; avatarDataUrl:string|null; attempts:number; averagePercent:number; firstPercent:number; latestPercent:number; changePercent:number; trend:number[] };
type EngagementStudent = { userId:string; name:string; avatarDataUrl:string|null; lastActivityAt:string|null; daysSinceActivity:number; activeDaysRecent:number; activeDaysPrevious:number; quizzesRecent:number; quizzesPrevious:number; abandonedAttempts:number; engagementPercent:number; attentionLevel:'ALTO'|'MODERADO'|'BAIXO'; signals:string[] };
type Topic = { category:string; answers:number; accuracyPercent:number };
type DifficultQuestion = { questionId:string; question:string; quizTitle:string; answers:number; errorCount:number; errorPercent:number };
type Evolution = { day:string; attempts:number; averagePercent:number };
type Detail = { classroom:Classroom; quizzes:AssignedQuiz[] };
type Dashboard = { classroom:Classroom; students:StudentProgress[]; topics:Topic[]; difficultQuestions:DifficultQuestion[]; evolution:Evolution[]; engagement:EngagementStudent[]; highAttentionCount:number; attentionCount:number };
type PrintableTrail = { className:string; includesAnswerKey:boolean; totalQuestions:number; quizzes:{id:string;title:string;category:string;difficulty:string;questions:{number:number;text:string;options:string[]}[]}[]; answerKey:{number:number;letter:string;quizTitle:string}[] };

const chartColors=['#22d3ee','#34d399','#a78bfa','#fbbf24','#fb7185'];
const shortName=(value:string)=>value.length>22?`${value.slice(0,20)}…`:value;

export default function TeacherMode({onClose,onStartQuiz}:{onClose:()=>void;onStartQuiz:(quizId:string,classId:string)=>void}) {
  const [classes,setClasses]=useState<Classroom[]>([]);
  const [quizzes,setQuizzes]=useState<Quiz[]>([]);
  const [selectedId,setSelectedId]=useState('');
  const [detail,setDetail]=useState<Detail|null>(null);
  const [dashboard,setDashboard]=useState<Dashboard|null>(null);
  const [newName,setNewName]=useState('');
  const [joinCode,setJoinCode]=useState('');
  const [selectedQuiz,setSelectedQuiz]=useState('');
  const [printSelection,setPrintSelection]=useState<string[]>([]);
  const [includeAnswerKey,setIncludeAnswerKey]=useState(false);
  const [printableTrail,setPrintableTrail]=useState<PrintableTrail|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  const loadClasses=useCallback(async()=>{
    const response=await apiFetch('/api/classes');
    if(!response.ok) throw new Error(await responseMessage(response,'Não foi possível carregar suas turmas.'));
    const result=await response.json() as Classroom[];
    setClasses(result);
    return result;
  },[]);

  const loadSelected=useCallback(async(classId:string)=>{
    setError(''); setNotice(''); setDashboard(null); setDetail(null);
    if(!classId) return;
    try {
      const response=await apiFetch(`/api/classes/${encodeURIComponent(classId)}`);
      if(!response.ok) throw new Error(await responseMessage(response,'Não foi possível abrir a turma.'));
      const selected=await response.json() as Detail; setDetail(selected);
      if(selected.classroom.owner) {
        const report=await apiFetch(`/api/classes/${encodeURIComponent(classId)}/dashboard`);
        if(!report.ok) throw new Error(await responseMessage(report,'Não foi possível carregar o painel da turma.'));
        setDashboard(await report.json() as Dashboard);
      }
    } catch(reason) { setError(reason instanceof Error?reason.message:'Não foi possível abrir a turma.'); }
  },[]);

  useEffect(()=>{
    void Promise.all([loadClasses(),apiFetch('/api/quizzes')]).then(async([list,response])=>{
      if(response.ok) setQuizzes(await response.json() as Quiz[]);
      if(!list.length) return;
    }).catch(reason=>setError(reason instanceof Error?reason.message:'Não foi possível carregar os dados.'));
  },[loadClasses]);

  useEffect(()=>{setSelectedQuiz('');setPrintSelection([]);setPrintableTrail(null);void loadSelected(selectedId);},[selectedId,loadSelected]);

  const reloadClasses=async(preferredId?:string)=>{
    const result=await loadClasses();
    const nextId=preferredId??(result.some(item=>item.id===selectedId)?selectedId:'');
    if(nextId!==selectedId) setSelectedId(nextId); else if(nextId) await loadSelected(nextId);
  };

  const createClass=async(event:FormEvent)=>{
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const response=await apiFetch('/api/classes',{method:'POST',body:JSON.stringify({name:newName})});
      if(!response.ok) throw new Error(await responseMessage(response,'Não foi possível criar a turma.'));
      const created=await response.json() as Classroom; setNewName(''); setNotice('Turma criada. Compartilhe o código de acesso com os alunos.');
      await reloadClasses(created.id);
    } catch(reason) {setError(reason instanceof Error?reason.message:'Não foi possível criar a turma.');} finally {setBusy(false);}
  };

  const joinClass=async(event:FormEvent)=>{
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const response=await apiFetch('/api/classes/join',{method:'POST',body:JSON.stringify({code:joinCode})});
      if(!response.ok) throw new Error(await responseMessage(response,'Não foi possível entrar na turma.'));
      const joined=await response.json() as Classroom; setJoinCode(''); setNotice(`Você entrou em “${joined.name}”.`); await reloadClasses(joined.id);
    } catch(reason) {setError(reason instanceof Error?reason.message:'Não foi possível entrar na turma.');} finally {setBusy(false);}
  };

  const addQuiz=async()=>{
    if(!selectedId||!selectedQuiz) return;
    setBusy(true); setError('');
    try {
      const response=await apiFetch(`/api/classes/${encodeURIComponent(selectedId)}/quizzes`,{method:'POST',body:JSON.stringify({quizId:selectedQuiz})});
      if(!response.ok) throw new Error(await responseMessage(response,'Não foi possível vincular o quiz.'));
      setSelectedQuiz(''); await loadSelected(selectedId); await reloadClasses(); setNotice('Quiz vinculado à turma.');
    } catch(reason) {setError(reason instanceof Error?reason.message:'Não foi possível vincular o quiz.');} finally {setBusy(false);}
  };

  const removeQuiz=async(quizId:string)=>{
    if(!selectedId) return;
    setBusy(true); setError('');
    try {
      const response=await apiFetch(`/api/classes/${encodeURIComponent(selectedId)}/quizzes/${encodeURIComponent(quizId)}`,{method:'DELETE'});
      if(!response.ok) throw new Error(await responseMessage(response,'Não foi possível remover o quiz.'));
      await loadSelected(selectedId); await reloadClasses();
    } catch(reason) {setError(reason instanceof Error?reason.message:'Não foi possível remover o quiz.');} finally {setBusy(false);}
  };

  const copyCode=async(code:string)=>{
    try { await navigator.clipboard.writeText(code); setNotice('Código copiado para a área de transferência.'); }
    catch { setNotice(`Código da turma: ${code}`); }
  };

  const buildPrintTrail=async()=>{
    if(printSelection.length<1||printSelection.length>20) return;
    setBusy(true);setError('');setNotice('');
    try {
      const response=await apiFetch('/api/teacher/trails/print-preview',{method:'POST',body:JSON.stringify({quizIds:printSelection,className:detail?.classroom.name??'',includeAnswerKey})});
      if(!response.ok) throw new Error(await responseMessage(response,'Não foi possível preparar a trilha para impressão.'));
      setPrintableTrail(await response.json() as PrintableTrail);setNotice('Trilha pronta para impressão em papel A4.');
    } catch(reason) {setError(reason instanceof Error?reason.message:'Não foi possível preparar a trilha para impressão.');} finally {setBusy(false);}
  };

  const movePrintQuiz=(quizId:string,direction:-1|1)=>setPrintSelection(current=>{
    const index=current.indexOf(quizId),target=index+direction;
    if(index<0||target<0||target>=current.length) return current;
    const next=[...current];[next[index],next[target]]=[next[target],next[index]];return next;
  });

  const scoreCompare=useMemo(()=>dashboard?.students.slice(0,10).map(student=>({name:shortName(student.name),anterior:student.firstPercent,atual:student.latestPercent,mudanca:student.changePercent}))??[],[dashboard]);
  const questionErrors=useMemo(()=>dashboard?.difficultQuestions.slice(0,8).map(question=>({...question,label:shortName(question.question)}))??[],[dashboard]);

  return <main id="main-content" tabIndex={-1} className="teacher-page">
    <header className="teacher-heading"><button className="teacher-back" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true"/> Voltar</button><div><span className="eyebrow"><GraduationCap size={15} aria-hidden="true"/> AMBIENTE EDUCACIONAL</span><h1>Painel do professor</h1><p>Organize turmas, acompanhe a aprendizagem e identifique onde a classe precisa de reforço.</p></div><div className="teacher-heading-stat"><Users size={18} aria-hidden="true"/><strong>{classes.length}</strong><span>turmas</span></div></header>
    {error&&<div className="teacher-message error" role="alert">{error}</div>}{notice&&<div className="teacher-message success" role="status">{notice}<button type="button" aria-label="Dispensar aviso" onClick={()=>setNotice('')}><X size={14}/></button></div>}
    <section className="teacher-onboarding-grid" aria-label="Criar ou acessar uma turma">
      <form className="teacher-action-card" onSubmit={createClass}><span className="teacher-action-icon cyan"><Plus size={19}/></span><div><h2>Criar turma</h2><p>Gere um código para convidar seus alunos.</p></div><label htmlFor="teacher-class-name">Nome da turma</label><div className="teacher-input-action"><input id="teacher-class-name" maxLength={80} required value={newName} onChange={event=>setNewName(event.target.value)} placeholder="Ex.: 8º ano · Matemática"/><button className="teacher-primary" disabled={busy||newName.trim().length<2} type="submit">Criar</button></div></form>
      <form className="teacher-action-card" onSubmit={joinClass}><span className="teacher-action-icon violet"><Users size={19}/></span><div><h2>Entrar em uma turma</h2><p>Use o código compartilhado pelo professor.</p></div><label htmlFor="teacher-class-code">Código de acesso</label><div className="teacher-input-action"><input id="teacher-class-code" maxLength={20} required value={joinCode} onChange={event=>setJoinCode(event.target.value.toUpperCase())} placeholder="Ex.: 4A8F21C0"/><button className="teacher-primary" disabled={busy||!joinCode.trim()} type="submit">Entrar</button></div></form>
    </section>

    <section className="teacher-classes-section"><div className="teacher-section-heading"><div><span className="eyebrow">SUAS TURMAS</span><h2>Turmas e atividades</h2></div><span>{classes.length} no total</span></div>
      {!classes.length?<div className="teacher-empty"><Users size={25}/><strong>Você ainda não tem turmas</strong><span>Crie uma turma ou entre com um código para começar.</span></div>:<div className="teacher-class-layout"><div className="teacher-class-list" role="list" aria-label="Lista de turmas">{classes.map(classroom=><button key={classroom.id} type="button" className={'teacher-class-item'+(selectedId===classroom.id?' active':'')} onClick={()=>setSelectedId(classroom.id)}><span className="teacher-class-avatar"><GraduationCap size={19}/></span><span className="teacher-class-copy"><strong>{classroom.name}</strong><small>{classroom.owner?'Professor responsável':`Professor: ${classroom.ownerName}`}</small><small>{classroom.studentCount} aluno{classroom.studentCount===1?'':'s'} · {classroom.quizCount} quiz{classroom.quizCount===1?'':'zes'}</small></span><span aria-hidden="true">›</span></button>)}</div>
      {detail&&<div className="teacher-class-content"><div className="teacher-class-title"><div><span className="eyebrow">{detail.classroom.owner?'SUA TURMA':'TURMA MATRICULADA'}</span><h3>{detail.classroom.name}</h3></div>{detail.classroom.owner&&<button className="teacher-code-button" type="button" onClick={()=>void copyCode(detail.classroom.accessCode)}><span>Código <strong>{detail.classroom.accessCode}</strong></span><Copy size={15}/></button>}</div>
        {detail.classroom.owner?<>
          <div className="teacher-assignment-bar"><label htmlFor="teacher-quiz-select"><BookOpen size={17}/> Vincular quiz</label><select id="teacher-quiz-select" value={selectedQuiz} onChange={event=>setSelectedQuiz(event.target.value)}><option value="">Selecione um quiz publicado</option>{quizzes.filter(quiz=>!detail.quizzes.some(assigned=>assigned.id===quiz.id)).map(quiz=><option value={quiz.id} key={quiz.id}>{quiz.title} · {quiz.category}</option>)}</select><button className="teacher-primary" type="button" disabled={busy||!selectedQuiz} onClick={()=>void addQuiz()}>Atribuir</button></div>
          <div className="teacher-assigned-list">{detail.quizzes.length?detail.quizzes.map(quiz=><article key={quiz.id}><span className="teacher-quiz-icon"><BookOpen size={17}/></span><div><strong>{quiz.title}</strong><small>{quiz.category} · {quiz.difficulty} · {quiz.questionCount} questões</small></div><button type="button" className="teacher-remove" title="Remover quiz da turma" aria-label={`Remover ${quiz.title}`} disabled={busy} onClick={()=>void removeQuiz(quiz.id)}><X size={16}/></button></article>):<p className="teacher-subtle">Nenhum quiz atribuído. Vincule um quiz para os alunos iniciarem as atividades.</p>}</div>
          {detail.quizzes.length>0&&<section className="teacher-print-builder"><header><div><span className="eyebrow">ATIVIDADE PRESENCIAL</span><h3>Trilha de quizzes para impressão</h3><p>Escolha os quizzes, organize a sequência e prepare uma folha A4 para a turma.</p></div><Printer size={20}/></header><div className="teacher-print-choices">{detail.quizzes.map(quiz=><label key={quiz.id}><input type="checkbox" checked={printSelection.includes(quiz.id)} onChange={event=>{setPrintableTrail(null);setPrintSelection(current=>event.target.checked?[...current,quiz.id]:current.filter(id=>id!==quiz.id));}}/><span><strong>{quiz.title}</strong><small>{quiz.category} · {quiz.questionCount} questões</small></span>{printSelection.includes(quiz.id)&&<span className="teacher-print-order">{printSelection.indexOf(quiz.id)+1}</span>}</label>)}</div><div className="teacher-print-selected"><strong>Sequência ({printSelection.length}/20)</strong>{printSelection.length?printSelection.map((quizId,index)=>{const quiz=detail.quizzes.find(item=>item.id===quizId);if(!quiz)return null;return <div key={quizId}><span>{index+1}. {quiz.title}</span><button type="button" aria-label={`Mover ${quiz.title} para cima`} disabled={index===0} onClick={()=>{setPrintableTrail(null);movePrintQuiz(quizId,-1);}}><ArrowUp size={15}/></button><button type="button" aria-label={`Mover ${quiz.title} para baixo`} disabled={index===printSelection.length-1} onClick={()=>{setPrintableTrail(null);movePrintQuiz(quizId,1);}}><ArrowDown size={15}/></button><button type="button" aria-label={`Remover ${quiz.title} da sequência`} onClick={()=>{setPrintableTrail(null);setPrintSelection(current=>current.filter(id=>id!==quizId));}}><X size={15}/></button></div>}):<p>Selecione um ou mais quizzes vinculados à turma.</p>}</div><div className="teacher-print-actions"><label><input type="checkbox" checked={includeAnswerKey} onChange={event=>{setIncludeAnswerKey(event.target.checked);setPrintableTrail(null);}}/> Incluir gabarito do professor em folha separada</label><button className="teacher-primary" type="button" disabled={busy||printSelection.length<1||printSelection.length>20} onClick={()=>void buildPrintTrail()}><Printer size={15}/> Preparar para impressão</button></div>{printableTrail&&<div className="teacher-print-preview"><div><strong>Prévia pronta</strong><span>{printableTrail.quizzes.length} quizzes · {printableTrail.totalQuestions} questões</span></div><button type="button" className="teacher-primary" onClick={()=>window.print()}><Printer size={15}/> Imprimir trilha</button></div>}</section>}
          {dashboard&&<TeacherDashboard dashboard={dashboard} compare={scoreCompare} questionErrors={questionErrors}/>}
        </>:<><div className="teacher-student-intro"><Check size={17}/><span>Você está matriculado. Abra um quiz atribuído para iniciar uma tentativa vinculada a esta turma.</span></div><div className="teacher-assigned-list">{detail.quizzes.length?detail.quizzes.map(quiz=><article key={quiz.id}><span className="teacher-quiz-icon"><BookOpen size={17}/></span><div><strong>{quiz.title}</strong><small>{quiz.category} · {quiz.difficulty} · {quiz.questionCount} questões</small></div><button className="teacher-primary" type="button" onClick={()=>onStartQuiz(quiz.id,detail.classroom.id)}>Começar</button></article>):<p className="teacher-subtle">O professor ainda não vinculou quizzes a esta turma.</p>}</div></>}
      </div>}</div>}
    </section>
    {printableTrail&&<PrintableTrailSheet trail={printableTrail} onEdit={()=>setPrintableTrail(null)}/>}
  </main>;
}

function PrintableTrailSheet({trail,onEdit}:{trail:PrintableTrail;onEdit:()=>void}) {
  return <section id="teacher-print-sheet" className="teacher-print-sheet" aria-label="Folha de atividade pronta para impressão"><div className="teacher-print-screen-actions"><p>Confira a atividade. O gabarito, quando incluído, começa em uma folha separada.</p><button type="button" onClick={onEdit}>Editar sequência</button><button className="teacher-primary" type="button" onClick={()=>window.print()}><Printer size={15}/> Imprimir</button></div><header className="print-cover"><span>ATIVIDADE · TRILHA DE QUIZZES</span><h1>{trail.className||'Trilha de quizzes'}</h1><p>Nome: ______________________________________________ &nbsp; Turma: ___________________</p><p>Data: ____ / ____ / ______ &nbsp; Professor(a): ________________________________________</p><p>{trail.quizzes.length} etapas · {trail.totalQuestions} questões</p></header>{trail.quizzes.map((quiz,index)=><article className="print-quiz-page" key={quiz.id}><header><span>ETAPA {index+1} DE {trail.quizzes.length}</span><h2>{quiz.title}</h2><p>{quiz.category} · {quiz.difficulty}</p></header><ol>{quiz.questions.map(question=><li key={question.number}><strong>{question.text}</strong><ul>{question.options.map((option,optionIndex)=><li key={optionIndex}><span className="print-option-marker">{String.fromCharCode(65+optionIndex)})</span> {option}</li>)}</ul></li>)}</ol></article>)}{trail.includesAnswerKey&&<section className="print-answer-key"><span>USO DO PROFESSOR</span><h2>Gabarito da trilha</h2><p>{trail.className||'Trilha de quizzes'} · {trail.totalQuestions} questões</p><ol>{trail.answerKey.map(item=><li key={item.number}><strong>Questão {item.number}: {item.letter}</strong><span>{item.quizTitle}</span></li>)}</ol></section>}</section>;
}

function TeacherDashboard({dashboard,compare,questionErrors}:{dashboard:Dashboard;compare:{name:string;anterior:number;atual:number;mudanca:number}[];questionErrors:(DifficultQuestion&{label:string})[]}) {
  const trendData=dashboard.evolution.map(point=>({day:point.day.slice(5),media:point.averagePercent,participacoes:point.attempts}));
  const avg=dashboard.students.length?Math.round(dashboard.students.reduce((sum,student)=>sum+student.averagePercent,0)/dashboard.students.length):0;
  const needsSupport=dashboard.students.filter(student=>student.attempts>0&&student.averagePercent<50).length;
  const totalAnswers=dashboard.difficultQuestions.reduce((sum,question)=>sum+question.answers,0);
  return <div className="teacher-dashboard"><div className="teacher-kpis"><article><span className="kpi-symbol"><Users size={19}/></span><div><strong>{dashboard.classroom.studentCount}</strong><small>alunos matriculados</small></div></article><article><span className="kpi-symbol"><BarChart3 size={19}/></span><div><strong>{avg}%</strong><small>média da turma</small></div></article><article className="attention"><span className="kpi-symbol"><Activity size={19}/></span><div><strong>{needsSupport}</strong><small>precisam de apoio</small></div></article></div>
    <section className="teacher-engagement-card"><header><span className="engagement-heading-icon"><Activity size={18}/></span><div><h3>Simulação de evasão e engajamento</h3><p>Sinais observáveis para orientar um acompanhamento individual.</p></div><span className="engagement-disclaimer">Indicador de atenção · não é previsão definitiva</span></header><div className="engagement-summary"><article className="high"><strong>{dashboard.highAttentionCount}</strong><span>atenção alta</span></article><article className="moderate"><strong>{dashboard.attentionCount-dashboard.highAttentionCount}</strong><span>em observação</span></article><article className="low"><strong>{dashboard.engagement.length-dashboard.attentionCount}</strong><span>sem alertas atuais</span></article></div>
      {dashboard.engagement.length?<div className="engagement-student-list">{[...dashboard.engagement].sort((a,b)=>({ALTO:0,MODERADO:1,BAIXO:2}[a.attentionLevel]-{ALTO:0,MODERADO:1,BAIXO:2}[b.attentionLevel])||b.daysSinceActivity-a.daysSinceActivity).map(student=><article className="engagement-student" key={student.userId}><div className="engagement-student-heading"><span className="engagement-avatar">{student.avatarDataUrl?<img src={student.avatarDataUrl} alt=""/>:student.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()}</span><strong>{student.name}</strong><span className={`engagement-risk ${student.attentionLevel.toLowerCase()}`}>{student.attentionLevel==='ALTO'?'Atenção alta':student.attentionLevel==='MODERADO'?'Observar':'Sem alerta'}</span></div><div className="engagement-indicators"><span><b>Última atividade</b>{!student.lastActivityAt?'Sem registro':student.daysSinceActivity===0?'Hoje':`há ${student.daysSinceActivity} dia${student.daysSinceActivity===1?'':'s'}`}</span><span><b>Dias ativos</b>{student.activeDaysRecent} / 7 · antes {student.activeDaysPrevious}</span><span><b>Quizzes concluídos</b>{student.quizzesRecent} / 7 · antes {student.quizzesPrevious}</span><span><b>Sem envio &gt; 24h</b>{student.abandonedAttempts}</span></div><div className="engagement-meter"><span style={{width:`${student.engagementPercent}%`}}/></div>{student.signals.length>0?<ul className="engagement-signals">{student.signals.map(signal=><li key={signal}>{signal}</li>)}</ul>:<p className="engagement-no-signal">Não há sinais recentes que indiquem queda de participação.</p>}</article>)}</div>:<ChartEmpty text="Os sinais de engajamento aparecerão quando alunos entrarem na turma."/>}
      <p className="engagement-method">Frequência usa dias de acesso registrados e atividade em quizzes da turma. Abandono considera tentativas não enviadas após 24 horas. Os sinais ajudam a priorizar conversas de apoio e não determinam a situação do aluno.</p>
    </section>
    <div className="teacher-chart-grid"><article className="teacher-chart-card"><header><div><h3>Evolução coletiva</h3><p>Média de acertos por dia de atividade</p></div><LineIcon size={18}/></header>{trendData.length?<div className="teacher-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={trendData} margin={{top:10,right:12,left:-14,bottom:0}}><CartesianGrid stroke="#334155" strokeDasharray="4 4"/><XAxis dataKey="day" tick={{fill:'#94a3b8',fontSize:11}}/><YAxis domain={[0,100]} tick={{fill:'#94a3b8',fontSize:11}}/><Tooltip contentStyle={{background:'#101827',border:'1px solid #334155',borderRadius:10,color:'#f8fafc'}} formatter={(value,name)=>[name==='media'?`${value}%`:value,name==='media'?'Média de acertos':'Tentativas']}/><Line type="monotone" dataKey="media" stroke="#22d3ee" strokeWidth={3} dot={{r:4,fill:'#22d3ee'}} activeDot={{r:6}}/></LineChart></ResponsiveContainer></div>:<ChartEmpty text="As tentativas concluídas aparecerão aqui."/>}</article>
      <article className="teacher-chart-card"><header><div><h3>Domínio por matéria</h3><p>Precisão nas respostas da turma</p></div><BookOpen size={18}/></header>{dashboard.topics.length?<div className="teacher-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={dashboard.topics} margin={{top:10,right:5,left:-16,bottom:5}}><CartesianGrid stroke="#334155" strokeDasharray="4 4" vertical={false}/><XAxis dataKey="category" tick={{fill:'#cbd5e1',fontSize:10}} interval={0} angle={-12} textAnchor="end" height={46}/><YAxis domain={[0,100]} tick={{fill:'#94a3b8',fontSize:11}}/><Tooltip contentStyle={{background:'#101827',border:'1px solid #334155',borderRadius:10,color:'#f8fafc'}} formatter={(value)=>[`${value}%`,'Acertos']}/><Bar dataKey="accuracyPercent" radius={[6,6,0,0]}>{dashboard.topics.map((topic,index)=><Cell key={topic.category} fill={topic.accuracyPercent<50?'#fb7185':chartColors[index%chartColors.length]}/>)}</Bar></BarChart></ResponsiveContainer></div>:<ChartEmpty text="As matérias serão calculadas após as primeiras respostas."/>}</article></div>
    <article className="teacher-chart-card teacher-difficulty-card"><header><div><h3>Questões com maior índice de erros</h3><p>{totalAnswers} respostas analisadas · identifique conteúdos para retomar</p></div><Search size={18}/></header>{questionErrors.length?<div className="teacher-chart teacher-error-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={questionErrors} layout="vertical" margin={{top:4,right:22,left:10,bottom:0}}><CartesianGrid stroke="#334155" strokeDasharray="4 4" horizontal={false}/><XAxis type="number" domain={[0,100]} tick={{fill:'#94a3b8',fontSize:11}}/><YAxis type="category" dataKey="label" width={150} tick={{fill:'#cbd5e1',fontSize:10}}/><Tooltip contentStyle={{background:'#101827',border:'1px solid #334155',borderRadius:10,color:'#f8fafc'}} formatter={(value)=>[`${value}% erraram`,'Índice de erros']}/><Bar dataKey="errorPercent" fill="#fb7185" radius={[0,6,6,0]}/></BarChart></ResponsiveContainer></div>:<ChartEmpty text="Ainda não há respostas suficientes para identificar questões difíceis."/>}
      {dashboard.difficultQuestions.length>0&&<div className="teacher-question-list">{dashboard.difficultQuestions.slice(0,5).map(question=><div className="teacher-question-row" key={question.questionId}><span className="teacher-error-pill">{question.errorPercent}% erraram</span><div><strong>{question.question}</strong><small>{question.quizTitle} · {question.errorCount} erros em {question.answers} respostas</small></div></div>)}</div>}</article>
    <article className="teacher-chart-card teacher-students-card"><header><div><h3>Comparativo de evolução dos alunos</h3><p>Primeiro resultado versus tentativa mais recente</p></div><Users size={18}/></header>{compare.length?<div className="teacher-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={compare} margin={{top:10,right:10,left:-12,bottom:0}}><CartesianGrid stroke="#334155" strokeDasharray="4 4"/><XAxis dataKey="name" tick={{fill:'#cbd5e1',fontSize:10}}/><YAxis domain={[0,100]} tick={{fill:'#94a3b8',fontSize:11}}/><Tooltip contentStyle={{background:'#101827',border:'1px solid #334155',borderRadius:10,color:'#f8fafc'}} formatter={(value,name)=>[`${value}%`,name==='anterior'?'Primeiro resultado':'Mais recente']}/><Bar dataKey="anterior" name="Primeiro resultado" fill="#64748b" radius={[5,5,0,0]}/><Bar dataKey="atual" name="Mais recente" fill="#22d3ee" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div>:<ChartEmpty text="Os alunos aparecerão após concluírem atividades."/>}
      <div className="teacher-student-table-wrap"><table><thead><tr><th>Aluno</th><th>Tentativas</th><th>Média</th><th>Evolução</th></tr></thead><tbody>{dashboard.students.map(student=><tr key={student.userId}><td><span className="teacher-student-name">{student.avatarDataUrl?<img src={student.avatarDataUrl} alt=""/>:<i>{student.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()}</i>}{student.name}</span></td><td>{student.attempts}</td><td>{student.averagePercent}%</td><td className={student.changePercent>0?'positive':student.changePercent<0?'negative':''}>{student.attempts?`${student.changePercent>0?'+':''}${student.changePercent}%`:'—'}</td></tr>)}</tbody></table></div></article>
  </div>;
}

function ChartEmpty({text}:{text:string}) { return <div className="teacher-chart-empty"><Clipboard size={22}/><span>{text}</span></div>; }
