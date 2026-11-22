import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowLeft, Check, CheckCircle2, Copy, Crown, HeartHandshake, Play, RotateCcw, Shield, ShieldCheck, UsersRound, X } from 'lucide-react';
import { apiFetch, responseMessage, SessionUser } from './api';
import { TrailQuiz } from './QuizTrail';

type GroupPlayer={userId:string;name:string;avatarDataUrl:string|null;order:number;score:number;correctAnswers:number;incorrectAnswers:number;guardianUsed:boolean;seatSwitchUsed:boolean;isCurrentTurn:boolean};
type GroupOption={id:string;text:string};
type GroupQuestion={quizTitle:string;category:string;text:string;options:GroupOption[]};
type GroupFeedback={playerName:string;status:'CORRECT'|'INCORRECT'|'PROTECTED';correctAnswer:string;explanation:string};
type SwitchRequest={id:string;requesterUserId:string;requesterName:string;targetUserId:string;targetName:string;status:string};
type GroupRoom={id:string;code:string;name:string;mode:'QUIZ'|'TRAIL'|'REEL'|'TRYHARD';status:'LOBBY'|'PLAYING'|'FINISHED';hostUserId:string;questionNumber:number;totalQuestions:number;currentTurnUserId:string|null;currentQuestion:GroupQuestion|null;lastFeedback:GroupFeedback|null;players:GroupPlayer[];switchRequests:SwitchRequest[]};
const modeNames={QUIZ:'Quiz em grupo',TRAIL:'Trilha de quizzes',REEL:'Modo Reel',TRYHARD:'Reel TryHard'};

export default function GroupLearning({user,categories,quizzes,onClose,onRequestLogin}:{user:SessionUser|null;categories:string[];quizzes:TrailQuiz[];onClose:()=>void;onRequestLogin:()=>void}) {
  const [room,setRoom]=useState<GroupRoom|null>(null);
  const [mode,setMode]=useState<GroupRoom['mode']>('QUIZ');
  const [roomName,setRoomName]=useState('');
  const [joinCode,setJoinCode]=useState('');
  const [quizIds,setQuizIds]=useState<string[]>([]);
  const [subjects,setSubjects]=useState<string[]>([]);
  const [questionCount,setQuestionCount]=useState(10);
  const [selectedOption,setSelectedOption]=useState('');
  const [switchTarget,setSwitchTarget]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  const applyResponse=useCallback(async(response:Response)=>{
    if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível atualizar a sala.'));
    const next=await response.json() as GroupRoom;setRoom(next);setJoinCode(next.code);
    try{window.localStorage.setItem('quizly-group-room',next.code);}catch{/* Room still works for this page session. */}
    return next;
  },[]);
  const refresh=useCallback(async(code:string)=>{
    const response=await apiFetch(`/api/groups/rooms/${encodeURIComponent(code)}`);
    if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível recuperar esta sala.'));
    setRoom(await response.json() as GroupRoom);
  },[]);

  useEffect(()=>{
    if(!user){return;}
    try{const saved=window.localStorage.getItem('quizly-group-room');if(saved){setJoinCode(saved);void refresh(saved).catch(()=>{window.localStorage.removeItem('quizly-group-room');});}}catch{/* Storage is optional. */}
  },[user,refresh]);
  useEffect(()=>{
    if(!room||room.status==='FINISHED')return;
    const timer=window.setInterval(()=>void refresh(room.code).catch(reason=>setError(reason instanceof Error?reason.message:'Falha ao sincronizar a sala.')),2000);
    return()=>window.clearInterval(timer);
  },[room?.code,room?.status,refresh]);
  useEffect(()=>{setSelectedOption('');setNotice('');},[room?.questionNumber,room?.status]);

  const callRoom=async(path:string,body:unknown)=>{
    setBusy(true);setError('');setNotice('');
    try{const response=await apiFetch(path,{method:'POST',body:JSON.stringify(body)});await applyResponse(response);}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível atualizar a sala.');}
    finally{setBusy(false);}
  };
  const createRoom=async(event:FormEvent)=>{
    event.preventDefault();if(!user){onRequestLogin();return;}
    const payload={name:roomName.trim()||`Grupo de ${user.name}`,mode,quizIds:mode==='QUIZ'||mode==='TRAIL'?quizIds:[],categories:mode==='REEL'||mode==='TRYHARD'?subjects:[],questionCount};
    if(mode==='QUIZ'&&quizIds.length!==1){setError('Escolha um quiz para começar.');return;}
    if(mode==='TRAIL'&&quizIds.length<2){setError('Escolha pelo menos dois quizzes para montar a trilha.');return;}
    if((mode==='REEL'||mode==='TRYHARD')&&!subjects.length){setError('Escolha ao menos uma matéria para a partida.');return;}
    setBusy(true);setError('');
    try{const response=await apiFetch('/api/groups/rooms',{method:'POST',body:JSON.stringify(payload)});await applyResponse(response);setRoomName('');}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível criar a sala.');}
    finally{setBusy(false);}
  };
  const joinRoom=async(event:FormEvent)=>{event.preventDefault();if(!user){onRequestLogin();return;}setBusy(true);setError('');try{const response=await apiFetch('/api/groups/rooms/join',{method:'POST',body:JSON.stringify({code:joinCode.trim().toUpperCase()})});await applyResponse(response);}catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível entrar na sala.');}finally{setBusy(false);}};
  const leaveRoom=async()=>{if(!room)return;setBusy(true);setError('');try{const response=await apiFetch(`/api/groups/rooms/${encodeURIComponent(room.code)}/leave`,{method:'DELETE'});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível sair da sala.'));setRoom(null);setNotice('Você saiu da sala.');try{window.localStorage.removeItem('quizly-group-room');}catch{/* optional */}}catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível sair da sala.');}finally{setBusy(false);}};
  const startGame=()=>void callRoom(`/api/groups/rooms/${encodeURIComponent(room!.code)}/start`,{});
  const sendAnswer=()=>{if(!room||!selectedOption)return;void callRoom(`/api/groups/rooms/${encodeURIComponent(room.code)}/answer`,{selectedOptionId:selectedOption});};
  const copyCode=async()=>{if(!room)return;try{await navigator.clipboard.writeText(room.code);setNotice('Código copiado. Compartilhe com os outros jogadores.');}catch{setNotice(`Código da sala: ${room.code}`);}};
  const answerSwitch=(request:SwitchRequest,accept:boolean)=>void callRoom(`/api/groups/rooms/${encodeURIComponent(room!.code)}/switch-requests/${encodeURIComponent(request.id)}`,{accept});
  const myPlayer=room?.players.find(player=>player.userId===user?.id);
  const sortedPlayers=useMemo(()=>room?[...room.players].sort((a,b)=>a.order-b.order):[],[room]);
  const totalAnswers=room?.players.reduce((sum,player)=>sum+player.correctAnswers+player.incorrectAnswers,0)??0;

  return <main id="main-content" tabIndex={-1} className="group-learning-page"><header className="group-learning-heading"><button type="button" className="group-back" disabled={busy} onClick={room?()=>void leaveRoom():onClose}><ArrowLeft size={17}/>{room?'Sair da sala':'Voltar'}</button><div><span className="eyebrow"><UsersRound size={16}/> APRENDER EM EQUIPE</span><h1>Grupo de aprendizagem</h1><p>Crie uma sala, convide sua turma e respondam juntos, um turno por vez.</p></div></header>
    {error&&<div className="group-message error" role="alert">{error}</div>}{notice&&<div className="group-message success" role="status">{notice}<button type="button" aria-label="Fechar aviso" onClick={()=>setNotice('')}><X size={15}/></button></div>}
    {!user?<section className="group-login-card"><UsersRound size={28}/><h2>Entre para jogar em grupo</h2><p>As salas salvam a ordem dos turnos e o placar para todos os participantes.</p><button className="primary-btn" type="button" onClick={onRequestLogin}>Entrar ou criar conta</button></section>:!room?<div className="group-lobby-grid"><form className="group-create-card" onSubmit={createRoom}><header><span className="group-card-icon"><UsersRound size={20}/></span><div><h2>Criar uma sala</h2><p>Configure a atividade e convide até 11 jogadores.</p></div></header><label>Nome do grupo<input value={roomName} maxLength={80} onChange={event=>setRoomName(event.target.value)} placeholder={`Grupo de ${user.name}`}/></label><label>Atividade<select value={mode} onChange={event=>{setMode(event.target.value as GroupRoom['mode']);setQuizIds([]);setSubjects([]);}}><option value="QUIZ">Quiz em grupo</option><option value="TRAIL">Trilha de quizzes</option><option value="REEL">Modo Reel</option><option value="TRYHARD">Reel TryHard</option></select></label>
      {(mode==='QUIZ'||mode==='TRAIL')&&<fieldset className="group-select-list"><legend>{mode==='QUIZ'?'Escolha um quiz':'Escolha os quizzes e monte a sequência'}</legend>{quizzes.map(quiz=><label key={quiz.id}><input type={mode==='QUIZ'?'radio':'checkbox'} name="group-quiz" checked={quizIds.includes(quiz.id)} onChange={event=>setQuizIds(current=>mode==='QUIZ'?(event.target.checked?[quiz.id]:[]):event.target.checked?[...current,quiz.id]:current.filter(id=>id!==quiz.id))}/><span><strong>{quiz.title}</strong><small>{quiz.category} · {quiz.questionCount} questões</small></span>{mode==='TRAIL'&&quizIds.includes(quiz.id)&&<small className="group-order-badge">{quizIds.indexOf(quiz.id)+1}</small>}</label>)}</fieldset>}
      {(mode==='REEL'||mode==='TRYHARD')&&<fieldset className="group-category-list"><legend>Matérias</legend>{categories.map(category=><label key={category}><input type="checkbox" checked={subjects.includes(category)} onChange={event=>setSubjects(current=>event.target.checked?[...current,category]:current.filter(item=>item!==category))}/>{category}</label>)}</fieldset>}
      {(mode==='REEL'||mode==='TRYHARD')&&<label>Número de turnos<select value={questionCount} onChange={event=>setQuestionCount(Number(event.target.value))}>{[5,10,15,20,30].map(count=><option key={count} value={count}>{count} questões</option>)}</select></label>}<button className="primary-btn" type="submit" disabled={busy}>{busy?'Criando sala…':'Criar e convidar jogadores'}</button>
    </form><section className="group-join-card"><header><span className="group-card-icon violet"><HeartHandshake size={20}/></span><div><h2>Entrar em uma sala</h2><p>Peça o código de convite a quem criou a sala.</p></div></header><form onSubmit={joinRoom}><label>Código da sala<input value={joinCode} maxLength={16} onChange={event=>setJoinCode(event.target.value.toUpperCase())} placeholder="Ex.: A4F92C18" required/></label><button className="primary-btn" type="submit" disabled={busy||joinCode.trim().length<6}>Entrar na sala</button></form><div className="group-how"><strong>Como funciona</strong><span>1. Quem hospeda escolhe o modo e compartilha o código.</span><span>2. Cada jogador responde apenas no próprio turno.</span><span>3. O placar e o feedback são sincronizados na sala.</span></div></section></div>:<section className="group-room"><header className="group-room-header"><div><span className="eyebrow">{modeNames[room.mode].toUpperCase()}</span><h2>{room.name}</h2><p>{room.status==='LOBBY'?'Sala aberta · aguardando o início':room.status==='FINISHED'?'Partida concluída':'Pergunta '+room.questionNumber+' de '+room.totalQuestions}</p></div><button type="button" className="group-code-button" onClick={()=>void copyCode()}><span>Código de convite<strong>{room.code}</strong></span><Copy size={16}/></button></header>
      <div className="group-scoreboard"><header><div><Activity size={18}/><div><h3>Placar da equipe</h3><p>{room.players.length} jogadores · {totalAnswers} turnos respondidos</p></div></div><span className="group-live"><i/> AO VIVO</span></header><div className="group-player-grid">{sortedPlayers.map((player,index)=>{const attempted=player.correctAnswers+player.incorrectAnswers,accuracy=attempted?Math.round(player.correctAnswers*100/attempted):0;return <article className={`group-player-card ${player.isCurrentTurn&&room.status==='PLAYING'?'current-turn':''}`} key={player.userId}><div className="group-player-top"><span className="group-player-avatar">{player.avatarDataUrl?<img src={player.avatarDataUrl} alt=""/>:player.name.slice(0,1).toUpperCase()}</span><div><strong>{player.name}{player.userId===room.hostUserId&&<Crown size={14}/>}</strong><small>{player.isCurrentTurn&&room.status==='PLAYING'?'Sua vez':`Lugar ${index+1}`}</small></div><strong className="group-player-score">{player.score}<small> pts</small></strong></div><div className="group-player-meter" role="progressbar" aria-label={`Precisão de ${player.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={accuracy}><span style={{width:`${accuracy}%`}}/></div><div className="group-player-stats"><span>{player.correctAnswers} acertos</span><span>{player.incorrectAnswers} erros</span><span className={player.guardianUsed?'used':'ready'}>{player.guardianUsed?<ShieldCheck size={13}/>:<Shield size={13}/>} Anjo {player.guardianUsed?'usado':'pronto'}</span></div></article>;})}</div></div>
      {room.status==='LOBBY'&&<div className="group-waiting"><UsersRound size={22}/><div><strong>Convide os jogadores</strong><span>Compartilhe o código acima. A partida começa quando houver pelo menos duas pessoas.</span></div>{user?.id===room.hostUserId&&<button className="primary-btn" type="button" disabled={busy||room.players.length<2} onClick={startGame}><Play size={16}/> Começar partida</button>}</div>}
      {room.status==='PLAYING'&&room.currentQuestion&&<section className="group-active-question"><div className="group-turn-banner">{room.currentTurnUserId===user?.id?<><Shield size={17}/> É seu turno. O Anjo da Guarda protege automaticamente seu primeiro erro.</>:<><UsersRound size={17}/> Turno de {room.players.find(player=>player.userId===room.currentTurnUserId)?.name??'outro jogador'} · aguarde sua vez.</>}</div><header><span>{room.currentQuestion.category} · {room.currentQuestion.quizTitle}</span><small>PERGUNTA {room.questionNumber}/{room.totalQuestions}</small></header><h3>{room.currentQuestion.text}</h3><div className="group-answer-options">{room.currentQuestion.options.map((option,index)=><button key={option.id} type="button" disabled={room.currentTurnUserId!==user?.id||busy} className={selectedOption===option.id?'selected':''} onClick={()=>setSelectedOption(option.id)}><span>{String.fromCharCode(65+index)}</span>{option.text}</button>)}</div>{room.currentTurnUserId===user?.id&&<button className="primary-btn group-submit-answer" type="button" disabled={!selectedOption||busy} onClick={sendAnswer}><Check size={16}/> Confirmar resposta</button>}</section>}
      {room.lastFeedback&&<aside className={`group-feedback ${room.lastFeedback.status.toLowerCase()}`} aria-live="polite"><span className="group-feedback-icon">{room.lastFeedback.status==='CORRECT'?<CheckCircle2 size={20}/>:room.lastFeedback.status==='PROTECTED'?<ShieldCheck size={20}/>:<RotateCcw size={19}/>}</span><div><strong>{room.lastFeedback.status==='CORRECT'?`${room.lastFeedback.playerName} acertou!`:room.lastFeedback.status==='PROTECTED'?`O Anjo da Guarda protegeu ${room.lastFeedback.playerName}!`:`${room.lastFeedback.playerName} errou.`}</strong><p>Resposta: {room.lastFeedback.correctAnswer}{room.lastFeedback.explanation?` · ${room.lastFeedback.explanation}`:''}</p></div></aside>}
      {room.status==='FINISHED'&&<section className="group-finished"><TrophyIcon/><div><h3>Partida concluída!</h3><p>O grupo respondeu todas as questões. Veja o resultado final no placar acima.</p></div></section>}
      <section className="group-seat-swap"><header><div><UsersRound size={17}/><div><h3>Trocar de lugar</h3><p>Cada jogador pode enviar um único pedido; o outro jogador precisa aceitar.</p></div></div><span>{myPlayer?.seatSwitchUsed?'Pedido utilizado':'1 pedido disponível'}</span></header>{room.players.length>1&&<div className="group-seat-controls"><select aria-label="Jogador para troca" value={switchTarget} onChange={event=>setSwitchTarget(event.target.value)}><option value="">Escolha alguém</option>{room.players.filter(player=>player.userId!==user?.id).map(player=><option value={player.userId} key={player.userId}>{player.name} · lugar {player.order+1}</option>)}</select><button className="secondary-btn" type="button" disabled={busy||!switchTarget||myPlayer?.seatSwitchUsed||room.status==='FINISHED'} onClick={()=>void callRoom(`/api/groups/rooms/${encodeURIComponent(room.code)}/switch-requests`,{targetUserId:switchTarget})}>Pedir troca</button></div>}{room.switchRequests.map(request=><div className="group-switch-request" key={request.id}><span>{request.requesterName} pediu para trocar com {request.targetName}.</span>{request.targetUserId===user?.id&&<div><button type="button" disabled={busy} onClick={()=>answerSwitch(request,true)}><Check size={14}/> Aceitar</button><button type="button" disabled={busy} onClick={()=>answerSwitch(request,false)}><X size={14}/> Recusar</button></div>}</div>)}</section>
    </section>}
  </main>;
}

function TrophyIcon(){return <span className="group-finished-trophy"><CheckCircle2 size={24}/></span>;}
