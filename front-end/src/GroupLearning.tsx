import { FormEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, ArrowLeft, ArrowLeftRight, Check, CheckCircle2, ChevronDown, Clock3, Copy, Crown, HeartHandshake, LogOut, MessageCircle, Play, RotateCcw, Send, Settings, Shield, ShieldCheck, Swords, UserMinus, UsersRound, X } from 'lucide-react';
import { apiFetch, responseMessage, SessionUser } from './api';
import { TrailQuiz } from './QuizTrail';

type GroupPlayer={userId:string;name:string;avatarDataUrl:string|null;order:number;score:number;correctAnswers:number;incorrectAnswers:number;guardianUsed:boolean;guardianActive:boolean;seatSwitchUsed:boolean;isCurrentTurn:boolean;teamNo:number;kickVotes:number;hasVoted:boolean;responseTimeMs:number};
type GroupOption={id:string;text:string};
type GroupQuestion={quizTitle:string;category:string;text:string;options:GroupOption[];selectedOptionId:string|null};
type GroupFeedback={playerName:string;status:'CORRECT'|'INCORRECT'|'PROTECTED';correctAnswer:string;explanation:string};
type SwitchRequest={id:string;requesterUserId:string;requesterName:string;targetUserId:string;targetName:string;status:string};
type GroupEvent={id:string;playerName:string;message:string;createdAt:string;eventType:string};
type GroupMessage={id:string;authorId:string;authorName:string;content:string;createdAt:string;teamNo:number|null};
type PlayerContextMenu={userId:string;playerName:string;left:number;top:number};
type GroupRoom={id:string;code:string;name:string;mode:'QUIZ'|'TRAIL'|'REEL'|'TRYHARD';competitionType:'COOP'|'DUEL'|'TEAMS'|'FREE_FOR_ALL';minimumPlayers:number;quizIds:string[];categories:string[];questionLimit:number;status:'LOBBY'|'PLAYING'|'FINISHED';hostUserId:string;questionNumber:number;totalQuestions:number;currentTurnUserId:string|null;turnStartedAtMs:number;currentQuestion:GroupQuestion|null;lastFeedback:GroupFeedback|null;players:GroupPlayer[];teamScores:{teamNo:number;score:number;correctAnswers:number;incorrectAnswers:number;players:number;responseTimeMs:number}[];switchRequests:SwitchRequest[];events:GroupEvent[];messages:GroupMessage[];usedSkills:string[];hiddenOptionIds:string[]};
type LobbyRoomSummary={id:string;code:string;name:string;hostName:string;mode:GroupRoom['mode'];competitionType:GroupRoom['competitionType'];status:'LOBBY'|'PLAYING';playerCount:number;maxPlayers:number;minimumPlayers:number;questionNumber:number;totalQuestions:number;isMember:boolean};
const modeNames={QUIZ:'Quiz em grupo',TRAIL:'Trilha de quizzes',REEL:'Modo Reel',TRYHARD:'Reel TryHard'};
const competitionNames={COOP:'Cooperativo',DUEL:'Player vs Player',TEAMS:'Grupo vs grupo',FREE_FOR_ALL:'Todos x Todos'};
const GROUP_SKILLS=[['GUARDIAN','Anjo da Guarda','Protege seu próximo erro.'],['ORACLE','Dica do Oráculo','Remove duas alternativas erradas desta questão.'],['DOUBLE','Dobro de Pontos','Dobra os pontos do seu próximo acerto.'],['RESET_TIMER','Tempo Extra','Reinicia o cronômetro da questão.'],['STEAL','Roubo de Pontos','Transfere até 50 pontos de outro jogador.'],['ERASER','Apagar Erro','Remove um erro do seu placar.'],['BONUS','Bônus de Precisão','Recebe 35 pontos imediatamente.'],['TEAM_GUARD','Escudo Coletivo','Protege os outros jogadores da sua equipe.'],['SABOTAGE','Relógio Pesado','Adiciona 15 s ao tempo de outro jogador.'],['PASS','Passar Questão','Pula a questão atual e conta um erro.']] as const;

export default function GroupLearning({user,categories,quizzes,onClose,onRequestLogin}:{user:SessionUser|null;categories:string[];quizzes:TrailQuiz[];onClose:()=>void;onRequestLogin:()=>void}) {
  const [room,setRoom]=useState<GroupRoom|null>(null);
  const [mode,setMode]=useState<GroupRoom['mode']>('QUIZ');
  const [competitionType,setCompetitionType]=useState<GroupRoom['competitionType']>('COOP');
  const [minimumPlayers,setMinimumPlayers]=useState(2);
  const [minimumPlayersMenuOpen,setMinimumPlayersMenuOpen]=useState(false);
  const [roomName,setRoomName]=useState('');
  const [joinCode,setJoinCode]=useState('');
  const [quizIds,setQuizIds]=useState<string[]>([]);
  const [quizSearch,setQuizSearch]=useState('');
  const [subjects,setSubjects]=useState<string[]>([]);
  const [questionCount,setQuestionCount]=useState(10);
  const [roomSetup,setRoomSetup]=useState<{code:string;kind:'replay'|'settings'}|null>(null);
  const [selectedOption,setSelectedOption]=useState('');
  const [elapsedSeconds,setElapsedSeconds]=useState(0);
  const [chatDraft,setChatDraft]=useState('');
  const [skillTarget,setSkillTarget]=useState('');
  const [chatTeamNo,setChatTeamNo]=useState<number|null>(null);
  const [showLeaveConfirm,setShowLeaveConfirm]=useState(false);
  const [hostWaitSent,setHostWaitSent]=useState(false);
  const [playerContextMenu,setPlayerContextMenu]=useState<PlayerContextMenu|null>(null);
  const [eventToasts,setEventToasts]=useState<GroupEvent[]>([]);
  const [adminTeamTargets,setAdminTeamTargets]=useState<Record<string,number>>({});
  const [busy,setBusy]=useState(false);
  const [lobbyBrowserOpen,setLobbyBrowserOpen]=useState(false);
  const [lobbyRooms,setLobbyRooms]=useState<LobbyRoomSummary[]>([]);
  const [lobbyLoading,setLobbyLoading]=useState(false);
  const [lobbySearch,setLobbySearch]=useState('');
  const [lobbyStatusFilter,setLobbyStatusFilter]=useState<'ALL'|'LOBBY'|'PLAYING'>('ALL');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const chatListRefs=useRef<Record<1|2,HTMLOListElement|null>>({1:null,2:null});
  const chatInputRefs=useRef<Record<1|2,HTMLTextAreaElement|null>>({1:null,2:null});
  const noticesListRef=useRef<HTMLOListElement|null>(null);
  const selectionRequestRef=useRef<Promise<void>>(Promise.resolve());
  const playerContextMenuRef=useRef<HTMLDivElement|null>(null);
  const playerContextMenuActionRef=useRef<HTMLButtonElement|null>(null);
  const playerContextMenuAnchorRef=useRef<HTMLElement|null>(null);
  const leaveButtonRef=useRef<HTMLButtonElement>(null);
  const leaveCancelRef=useRef<HTMLButtonElement>(null);
  const minimumPlayersSelectRef=useRef<HTMLDivElement>(null);
  const minimumPlayersTriggerRef=useRef<HTMLButtonElement>(null);
  const selectedQuizIdsRef=useRef<string[]>([]);
  const finishedDialogRef=useRef<HTMLElement>(null);
  const replaySetupHeadingRef=useRef<HTMLHeadingElement>(null);
  const seenRoomCodeRef=useRef('');
  const seenEventIdsRef=useRef<Set<string>>(new Set());
  const seenChatMessageIdsRef=useRef<Set<string>>(new Set());
  const seenChatRoomCodeRef=useRef('');

  const playChatSound=()=>{
    try {
      const AudioContextConstructor=window.AudioContext;
      if(!AudioContextConstructor)return;
      const context=new AudioContextConstructor();
      const oscillator=context.createOscillator(),gain=context.createGain();
      oscillator.type='sine';oscillator.frequency.setValueAtTime(740,context.currentTime);oscillator.frequency.setValueAtTime(560,context.currentTime+0.09);
      gain.gain.setValueAtTime(0.0001,context.currentTime);gain.gain.exponentialRampToValueAtTime(0.12,context.currentTime+0.015);gain.gain.exponentialRampToValueAtTime(0.0001,context.currentTime+0.2);
      oscillator.connect(gain);gain.connect(context.destination);oscillator.start();oscillator.stop(context.currentTime+0.21);
      oscillator.onended=()=>{void context.close();};
    } catch {/* Audio is optional when the browser blocks playback. */}
  };
  const playSkillSound=()=>{try{const AudioContextConstructor=window.AudioContext;if(!AudioContextConstructor)return;const context=new AudioContextConstructor();const oscillator=context.createOscillator(),gain=context.createGain();oscillator.type='triangle';oscillator.frequency.setValueAtTime(520,context.currentTime);oscillator.frequency.setValueAtTime(780,context.currentTime+0.08);oscillator.frequency.setValueAtTime(1040,context.currentTime+0.16);gain.gain.setValueAtTime(0.0001,context.currentTime);gain.gain.exponentialRampToValueAtTime(0.11,context.currentTime+0.02);gain.gain.exponentialRampToValueAtTime(0.0001,context.currentTime+0.34);oscillator.connect(gain);gain.connect(context.destination);oscillator.start();oscillator.stop(context.currentTime+0.35);oscillator.onended=()=>{void context.close();};}catch{/* Áudio opcional se o navegador bloquear a reprodução. */}};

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
  const loadLobbyRooms=useCallback(async(silent=false)=>{
    if(!user)return;
    if(!silent)setLobbyLoading(true);
    try{
      const response=await apiFetch('/api/groups/rooms');
      if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível carregar o lobby de salas.'));
      setLobbyRooms(await response.json() as LobbyRoomSummary[]);
    }catch(reason){
      if(!silent)setError(reason instanceof Error?reason.message:'Não foi possível carregar o lobby de salas.');
    }finally{
      if(!silent)setLobbyLoading(false);
    }
  },[user]);
  useEffect(()=>{
    if(!user||room||!lobbyBrowserOpen)return;
    void loadLobbyRooms(false);
    const timer=window.setInterval(()=>void loadLobbyRooms(true),3000);
    return()=>window.clearInterval(timer);
  },[user,room,lobbyBrowserOpen,loadLobbyRooms]);
  const observeRoom=async(event:FormEvent)=>{event.preventDefault();if(user?.role!=='ADMIN')return;setBusy(true);setError('');try{await refresh(joinCode.trim().toUpperCase());setNotice('Sala carregada para acompanhamento administrativo.');}catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível localizar a sala.');}finally{setBusy(false);}};

  useEffect(()=>{
    if(!user){return;}
    try{const saved=window.localStorage.getItem('quizly-group-room');if(saved){setJoinCode(saved);void refresh(saved).catch(()=>{window.localStorage.removeItem('quizly-group-room');});}}catch{/* Storage is optional. */}
  },[user,refresh]);
  useEffect(()=>{
    if(!room)return;
    const timer=window.setInterval(()=>void refresh(room.code).catch(reason=>setError(reason instanceof Error?reason.message:'Falha ao sincronizar a sala.')),2000);
    return()=>window.clearInterval(timer);
  },[room?.code,room?.status,refresh]);
  useEffect(()=>{
    if(!playerContextMenu)return;
    playerContextMenuActionRef.current?.focus();
    const closeOnOutside=(event:PointerEvent)=>{if(!playerContextMenuRef.current?.contains(event.target as Node))setPlayerContextMenu(null);};
    const closeOnKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){setPlayerContextMenu(null);playerContextMenuAnchorRef.current?.focus();}};
    const closeOnScroll=()=>setPlayerContextMenu(null);
    window.addEventListener('pointerdown',closeOnOutside);
    window.addEventListener('keydown',closeOnKey);
    window.addEventListener('scroll',closeOnScroll,true);
    return()=>{window.removeEventListener('pointerdown',closeOnOutside);window.removeEventListener('keydown',closeOnKey);window.removeEventListener('scroll',closeOnScroll,true);};
  },[playerContextMenu?.userId]);
  useEffect(()=>{setSelectedOption('');setNotice('');},[room?.questionNumber,room?.status]);
  useEffect(()=>{if(selectedOption&&room?.currentQuestion&&!room.currentQuestion.options.some(option=>option.id===selectedOption))setSelectedOption('');},[room?.currentQuestion?.options,selectedOption]);
  useEffect(()=>{if(room?.status!=='PLAYING'||!room.turnStartedAtMs){setElapsedSeconds(0);return;}const update=()=>setElapsedSeconds(Math.max(0,Math.floor((Date.now()-room.turnStartedAtMs)/1000)));update();const timer=window.setInterval(update,1000);return()=>window.clearInterval(timer);},[room?.status,room?.turnStartedAtMs]);
  useEffect(()=>{setHostWaitSent(false);},[room?.code,room?.status]);
  useEffect(()=>{setChatTeamNo(null);setChatDraft('');},[room?.code]);
  useEffect(()=>{
    if(!room)return;
    if(seenRoomCodeRef.current!==room.code) {
      seenRoomCodeRef.current=room.code;
      seenEventIdsRef.current=new Set(room.events.map(event=>event.id));
      setEventToasts([]);
      return;
    }
    const newEvents=room.events.filter(event=>!seenEventIdsRef.current.has(event.id));
    if(newEvents.length) {
      newEvents.forEach(event=>seenEventIdsRef.current.add(event.id));
      newEvents.filter(event=>event.eventType==='SKILL').forEach(()=>playSkillSound());
      setEventToasts(current=>[...current,...newEvents].slice(-4));
    }
  },[room?.code,room?.events]);
  useEffect(()=>{
    if(!room)return;
    if(seenChatRoomCodeRef.current!==room.code) {
      seenChatRoomCodeRef.current=room.code;
      seenChatMessageIdsRef.current=new Set(room.messages.map(message=>message.id));
      return;
    }
    const added=room.messages.filter(message=>!seenChatMessageIdsRef.current.has(message.id));
    if(added.length) {
      added.forEach(message=>seenChatMessageIdsRef.current.add(message.id));
      added.forEach(()=>playChatSound());
    }
  },[room?.code,room?.messages]);
  useEffect(()=>{
    const toastId=eventToasts[0]?.id;
    if(!toastId)return;
    const timer=window.setTimeout(()=>setEventToasts(current=>current.filter(event=>event.id!==toastId)),5000);
    return()=>window.clearTimeout(timer);
  },[eventToasts[0]?.id]);
  useEffect(()=>{
    if(!showLeaveConfirm)return;
    leaveCancelRef.current?.focus();
    const handleEscape=(event:KeyboardEvent)=>{if(event.key==='Escape')setShowLeaveConfirm(false);};
    window.addEventListener('keydown',handleEscape);
    return()=>{window.removeEventListener('keydown',handleEscape);leaveButtonRef.current?.focus();};
  },[showLeaveConfirm]);
  useEffect(()=>{
    if(!minimumPlayersMenuOpen)return;
    const handlePointerDown=(event:PointerEvent)=>{if(!minimumPlayersSelectRef.current?.contains(event.target as Node))setMinimumPlayersMenuOpen(false);};
    const handleKeyDown=(event:KeyboardEvent)=>{if(event.key==='Escape'){setMinimumPlayersMenuOpen(false);minimumPlayersTriggerRef.current?.focus();}};
    window.addEventListener('pointerdown',handlePointerDown);
    window.addEventListener('keydown',handleKeyDown);
    return()=>{window.removeEventListener('pointerdown',handlePointerDown);window.removeEventListener('keydown',handleKeyDown);};
  },[minimumPlayersMenuOpen]);
  useEffect(()=>{
    if(room?.status!=='FINISHED'||roomSetup||showLeaveConfirm)return;
    const dialog=finishedDialogRef.current;
    dialog?.focus();
    const handleTab=(event:KeyboardEvent)=>{
      if(event.key!=='Tab'||!dialog)return;
      const focusable=Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])'));
      if(!focusable.length){event.preventDefault();dialog.focus();return;}
      const first=focusable[0],last=focusable[focusable.length-1];
      if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first.focus();}
    };
    window.addEventListener('keydown',handleTab);
    return()=>window.removeEventListener('keydown',handleTab);
  },[room?.status,roomSetup,showLeaveConfirm]);
  useEffect(()=>{
    if(room?.status!=='FINISHED'||roomSetup)return;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return()=>{document.body.style.overflow=previousOverflow;};
  },[room?.status,roomSetup]);
  useEffect(()=>{
    if(!roomSetup)return;
    const frame=window.requestAnimationFrame(()=>{
      const heading=replaySetupHeadingRef.current;
      heading?.scrollIntoView({behavior:'smooth',block:'start'});
      heading?.focus({preventScroll:true});
    });
    return()=>window.cancelAnimationFrame(frame);
  },[roomSetup]);

  const callRoom=async(path:string,body:unknown)=>{
    setBusy(true);setError('');setNotice('');
    try{const response=await apiFetch(path,{method:'POST',body:JSON.stringify(body)});await applyResponse(response);}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível atualizar a sala.');}
    finally{setBusy(false);}
  };
  const createRoom=async(event:FormEvent)=>{
    event.preventDefault();if(!user){onRequestLogin();return;}
    const selectedQuizIds=[...selectedQuizIdsRef.current];
    const payload={name:roomName.trim()||`Grupo de ${user.name}`,mode,competitionType,minimumPlayers:competitionType==='DUEL'?2:minimumPlayers,quizIds:mode==='QUIZ'||mode==='TRAIL'?selectedQuizIds:[],categories:mode==='REEL'||mode==='TRYHARD'?subjects:[],questionCount};
    if(mode==='QUIZ'&&!selectedQuizIds.length){setError('Escolha pelo menos um quiz para começar.');return;}
    if(mode==='TRAIL'&&selectedQuizIds.length<2){setError('Escolha pelo menos dois quizzes para montar a trilha.');return;}
    if((mode==='REEL'||mode==='TRYHARD')&&!subjects.length){setError('Escolha ao menos uma matéria para a partida.');return;}
    setBusy(true);setError('');
    try{
      const setupEndpoint=roomSetup?`/api/groups/rooms/${encodeURIComponent(roomSetup.code)}/${roomSetup.kind==='replay'?'replay':'settings'}`:'/api/groups/rooms';
      const response=await apiFetch(setupEndpoint,{method:roomSetup?'PATCH':'POST',body:JSON.stringify(payload)});
      await applyResponse(response);
      if(roomSetup){
        const kind=roomSetup.kind;
        setRoomSetup(null);
        setNotice(kind==='replay'?'Nova partida configurada. A sala voltou ao lobby.':'Configurações da sala atualizadas.');
      }else setRoomName('');
    }
    catch(reason){const message=reason instanceof Error?reason.message:'Não foi possível criar a sala.';setError(mode==='QUIZ'&&selectedQuizIds.length>1&&/Selecione um quiz para a sala\.?/i.test(message)?'A API da sala ainda está usando a validação antiga de quiz único. Atualize e reinicie o backend para aceitar vários quizzes.':message);}
    finally{setBusy(false);}
  };
  const toggleQuizSelection=(quizId:string,checked:boolean)=>{
    setError('');
    const next=checked?(selectedQuizIdsRef.current.includes(quizId)?selectedQuizIdsRef.current:[...selectedQuizIdsRef.current,quizId]):selectedQuizIdsRef.current.filter(id=>id!==quizId);
    selectedQuizIdsRef.current=next;
    setQuizIds(next);
  };
  const selectMode=(nextMode:GroupRoom['mode'])=>{if(mode===nextMode)return;setMode(nextMode);if(nextMode!=='TRYHARD'&&questionCount===0)setQuestionCount(10);selectedQuizIdsRef.current=[];setQuizIds([]);setSubjects([]);setQuizSearch('');setError('');};
  const syncSetupFromRoom=(currentRoom:GroupRoom)=>{setRoomName(currentRoom.name);setMode(currentRoom.mode);setCompetitionType(currentRoom.competitionType);setMinimumPlayers(currentRoom.minimumPlayers||2);selectedQuizIdsRef.current=currentRoom.quizIds??[];setQuizIds(selectedQuizIdsRef.current);setSubjects(currentRoom.categories??[]);setQuestionCount(currentRoom.questionLimit??10);setQuizSearch('');};
  const openRoomSetup=(kind:'replay'|'settings')=>{if(!room)return;syncSetupFromRoom(room);setRoomSetup({code:room.code,kind});setError('');setNotice('');};
  const cancelRoomSetup=()=>{if(!room)return;syncSetupFromRoom(room);setRoomSetup(null);setError('');};
  const joinRoom=async(event:FormEvent)=>{event.preventDefault();if(!user){onRequestLogin();return;}setBusy(true);setError('');try{const response=await apiFetch('/api/groups/rooms/join',{method:'POST',body:JSON.stringify({code:joinCode.trim().toUpperCase()})});await applyResponse(response);setLobbyBrowserOpen(false);}catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível entrar na sala.');}finally{setBusy(false);}};
  const enterLobbyRoom=async(target:LobbyRoomSummary)=>{
    if(!user){onRequestLogin();return;}
    setBusy(true);setError('');
    try{
      if(target.isMember){await refresh(target.code);}
      else{const response=await apiFetch('/api/groups/rooms/join',{method:'POST',body:JSON.stringify({code:target.code})});await applyResponse(response);}
      setLobbyBrowserOpen(false);
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Não foi possível entrar na sala.');
      void loadLobbyRooms(true);
    }finally{setBusy(false);}
  };
  const observeLobbyRoom=async(code:string)=>{
    if(!isAdmin)return;
    setBusy(true);setError('');
    try{await refresh(code);setLobbyBrowserOpen(false);setNotice('Sala carregada para acompanhamento administrativo.');}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível acompanhar esta sala.');}
    finally{setBusy(false);}
  };
  const leaveRoom=async()=>{if(!room)return;setBusy(true);setError('');try{const response=await apiFetch(`/api/groups/rooms/${encodeURIComponent(room.code)}/leave`,{method:'DELETE'});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível sair da sala.'));setRoomSetup(null);setRoom(null);setNotice('Você saiu da sala.');try{window.localStorage.removeItem('quizly-group-room');}catch{/* optional */}}catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível sair da sala.');}finally{setBusy(false);}};
  const notifyHostWaiting=async()=>{
    if(!room||!myPlayer||room.status!=='FINISHED'||user?.id===room.hostUserId||busy||hostWaitSent)return;
    setBusy(true);setError('');
    try{
      const response=await apiFetch(`/api/groups/rooms/${encodeURIComponent(room.code)}/wait-host`,{method:'POST'});
      if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível avisar o anfitrião.'));
      await applyResponse(response);
      setHostWaitSent(true);
      setNotice('O anfitrião foi avisado que você está aguardando.');
    }catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível avisar o anfitrião.');}
    finally{setBusy(false);}
  };
  const closeRoomView=()=>{if(myPlayer)onClose();else{setRoomSetup(null);setRoom(null);setError('');}};
  const confirmLeaveRoom=()=>{setShowLeaveConfirm(false);void leaveRoom();};
  const movePlayer=async(player:GroupPlayer)=>{if(!room||user?.role!=='ADMIN')return;setBusy(true);setError('');try{const response=await apiFetch(`/api/groups/rooms/${encodeURIComponent(room.code)}/players/${encodeURIComponent(player.userId)}/team`,{method:'PATCH',body:JSON.stringify({teamNo:adminTeamTargets[player.userId]??(player.teamNo===1?2:1)})});await applyResponse(response);setNotice(`${player.name} foi movido para outro lado.`);}catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível mover o jogador.');}finally{setBusy(false);}};
  const removePlayer=async(player:GroupPlayer)=>{if(!room||user?.role!=='ADMIN')return;setBusy(true);setError('');try{const response=await apiFetch(`/api/groups/rooms/${encodeURIComponent(room.code)}/players/${encodeURIComponent(player.userId)}`,{method:'DELETE'});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível remover o jogador.'));const result=await response.json() as {roomClosed?:boolean;room?:GroupRoom};if(result.roomClosed){setRoom(null);setNotice('A sala foi encerrada porque não havia mais jogadores.');try{window.localStorage.removeItem('quizly-group-room');}catch{/* optional */}}else if(result.room){setRoom(result.room);setNotice(`${player.name} foi removido da sala.`);}}catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível remover o jogador.');}finally{setBusy(false);}};
  const voteToKick=async(player:GroupPlayer)=>{if(!room||!myPlayer||player.userId===myPlayer.userId||player.hasVoted||busy)return;setBusy(true);setError('');try{const response=await apiFetch(`/api/groups/rooms/${encodeURIComponent(room.code)}/kick-votes`,{method:'POST',body:JSON.stringify({targetUserId:player.userId})});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível registrar seu voto.'));const updated=await applyResponse(response);const remaining=updated.players.find(candidate=>candidate.userId===player.userId);setNotice(remaining?`Voto registrado para expulsar ${player.name} (${remaining.kickVotes}/${Math.floor(Math.max(0,updated.players.length-1)/2)+1}).`:`A votação expulsou ${player.name} da sala.`);}catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível registrar seu voto.');}finally{setBusy(false);}};
  const startGame=()=>void callRoom(`/api/groups/rooms/${encodeURIComponent(room!.code)}/start`,{});
  const chooseOption=(optionId:string)=>{if(!room||room.currentTurnUserId!==user?.id||busy)return;setSelectedOption(optionId);const code=room.code;selectionRequestRef.current=selectionRequestRef.current.catch(()=>{}).then(async()=>{const response=await apiFetch('/api/groups/rooms/'+encodeURIComponent(code)+'/selection',{method:'POST',body:JSON.stringify({selectedOptionId:optionId})});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível sincronizar a alternativa.'));await applyResponse(response);}).catch(reason=>setError(reason instanceof Error?reason.message:'Não foi possível sincronizar a alternativa.'));};
  const sendAnswer=async()=>{if(!room)return;const optionId=selectedOption||room.currentQuestion?.selectedOptionId;if(!optionId)return;await selectionRequestRef.current;void callRoom('/api/groups/rooms/'+encodeURIComponent(room.code)+'/answer',{selectedOptionId:optionId});};
  const sendChatMessage=async(event:FormEvent<HTMLFormElement>,targetTeamNo:number|null)=>{
    event.preventDefault();if(!room||!chatDraft.trim()||busy)return;
    setBusy(true);setError('');
    try{const response=await apiFetch(`/api/groups/rooms/${encodeURIComponent(room.code)}/messages`,{method:'POST',body:JSON.stringify({content:chatDraft.trim(),teamNo:targetTeamNo})});await applyResponse(response);setChatDraft('');}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível enviar a mensagem.');}
    finally{setBusy(false);const focusSide:1|2=targetTeamNo===2?2:1;window.requestAnimationFrame(()=>chatInputRefs.current[focusSide]?.focus());}
  };
  const copyCode=async()=>{if(!room)return;try{await navigator.clipboard.writeText(room.code);setNotice('Código copiado. Compartilhe com os outros jogadores.');}catch{setNotice(`Código da sala: ${room.code}`);}};
  const answerSwitch=(request:SwitchRequest,accept:boolean)=>void callRoom(`/api/groups/rooms/${encodeURIComponent(room!.code)}/switch-requests/${encodeURIComponent(request.id)}`,{accept});
  const activateSkill=(skillCode:string,needsTarget:boolean)=>{if(room)void callRoom('/api/groups/rooms/'+encodeURIComponent(room.code)+'/skills',{skillCode,targetUserId:needsTarget?skillTarget:null});};
  const myPlayer=room?.players.find(player=>player.userId===user?.id);
  const isAdmin=user?.role==='ADMIN';
  const changeMyTeam=async(targetTeam:number)=>{
    if(!room||!myPlayer||busy)return;
    setBusy(true);setError('');
    try{const response=await apiFetch(`/api/groups/rooms/${encodeURIComponent(room.code)}/my-team`,{method:'PATCH',body:JSON.stringify({teamNo:targetTeam})});await applyResponse(response);setNotice(`Você mudou para a equipe ${targetTeam===1?'vermelha':'azul'}.`);}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível trocar de equipe.');}
    finally{setBusy(false);}
  };
  const isTeamsRoom=room?.competitionType==='TEAMS';
  const isDuelRoom=room?.competitionType==='DUEL';
  const isFreeForAllRoom=room?.competitionType==='FREE_FOR_ALL';
  const visibleRoomEvents=useMemo(()=>room?[...room.events].reverse():[],[room?.events]);
  const latestMessageSignature=room?`${room.messages[room.messages.length-1]?.id??''}:${room.events[room.events.length-1]?.id??''}`:'';
  useLayoutEffect(()=>{
    const scrollLatest=()=>{([1,2] as const).forEach(side=>{const list=chatListRefs.current[side];if(list)list.scrollTop=list.scrollHeight;});if(noticesListRef.current)noticesListRef.current.scrollTop=noticesListRef.current.scrollHeight;};
    const frame=window.requestAnimationFrame(scrollLatest);const list=noticesListRef.current;
    const observer=list&&typeof ResizeObserver!=='undefined'?new ResizeObserver(scrollLatest):null;
    if(list)observer?.observe(list);
    return()=>{window.cancelAnimationFrame(frame);observer?.disconnect();};
  },[chatTeamNo,latestMessageSignature,myPlayer?.teamNo,room?.events.length,room?.messages.length]);
  const sortedPlayers=useMemo(()=>room?[...room.players].sort((a,b)=>a.order-b.order):[],[room]);
  const sideForPlayer=(player:GroupPlayer)=>room?.competitionType==='COOP'||room?.competitionType==='FREE_FOR_ALL'?sortedPlayers.findIndex(item=>item.userId===player.userId)%2+1:player.teamNo;
  const leftPlayers=sortedPlayers.filter(player=>sideForPlayer(player)===1);
  const rightPlayers=sortedPlayers.filter(player=>sideForPlayer(player)===2);
  const groupTotalScore=room?.players.reduce((sum,player)=>sum+player.score,0)??0;
  const totalAnswers=room?.players.reduce((sum,player)=>sum+player.correctAnswers+player.incorrectAnswers,0)??0;
  const totalCorrect=room?.players.reduce((sum,player)=>sum+player.correctAnswers,0)??0;
  const totalIncorrect=room?.players.reduce((sum,player)=>sum+player.incorrectAnswers,0)??0;
  const matchAccuracy=room?.totalQuestions?Math.round(totalCorrect*100/room.totalQuestions):0;
  const hasPlayersOnBothTeams=Boolean(room?.players.some(player=>player.teamNo===1)&&room.players.some(player=>player.teamNo===2));
  const rankedPlayers=room?[...room.players].sort((a,b)=>b.score-a.score||a.incorrectAnswers-b.incorrectAnswers||a.responseTimeMs-b.responseTimeMs):[];
  const playersTie=(a:GroupPlayer|undefined,b:GroupPlayer|undefined)=>Boolean(a&&b&&a.score===b.score&&a.incorrectAnswers===b.incorrectAnswers&&a.responseTimeMs===b.responseTimeMs);
  const rankedTeams=room?[...room.teamScores].sort((a,b)=>b.score-a.score||a.incorrectAnswers-b.incorrectAnswers||a.responseTimeMs-b.responseTimeMs):[];
  const teamsTie=(a:typeof rankedTeams[number]|undefined,b:typeof rankedTeams[number]|undefined)=>Boolean(a&&b&&a.score===b.score&&a.incorrectAnswers===b.incorrectAnswers&&a.responseTimeMs===b.responseTimeMs);
  const winningTeam=hasPlayersOnBothTeams&&rankedTeams.length===2&&!teamsTie(rankedTeams[0],rankedTeams[1])?rankedTeams[0]:null;
  const winningDuelPlayer=room?.competitionType==='DUEL'&&winningTeam?room.players.find(player=>player.teamNo===winningTeam.teamNo)??null:null;
  const topScorer=rankedPlayers[0]&&!playersTie(rankedPlayers[0],rankedPlayers[1])?rankedPlayers[0]:null;
  const kickVotesNeeded=Math.floor(Math.max(0,(room?.players.length??0)-1)/2)+1;
  const enoughPlayers=!!room&&room.players.length>=(room.minimumPlayers??2);
  const canStart=!!room&&(room.competitionType==='TEAMS'?enoughPlayers&&(room.teamScores.find(team=>team.teamNo===1)?.players??0)>=2&&(room.teamScores.find(team=>team.teamNo===2)?.players??0)>=2:room.competitionType==='DUEL'?room.players.length===2:enoughPlayers);
  const canJoinTeamSide=(targetTeam:number)=>{if(!isTeamsRoom||!myPlayer||room?.status!=='LOBBY'||targetTeam===myPlayer.teamNo)return false;const targetCount=room?.teamScores.find(team=>team.teamNo===targetTeam)?.players??0;return targetCount<6;};
  const canOpenPlayerContextMenu=(player:GroupPlayer)=>Boolean(myPlayer&&room?.status==='PLAYING'&&player.userId!==myPlayer.userId);
  const openPlayerContextMenu=(player:GroupPlayer,left:number,top:number,anchor:HTMLElement)=>{playerContextMenuAnchorRef.current=anchor;setPlayerContextMenu({userId:player.userId,playerName:player.name,left:Math.max(8,Math.min(left,window.innerWidth-248)),top:Math.max(8,Math.min(top,window.innerHeight-82))});};
  const renderPlayerCard=(player:GroupPlayer)=><article className={`group-player-card ${player.isCurrentTurn&&room?.status==='PLAYING'?'current-turn':''}`} key={player.userId} tabIndex={canOpenPlayerContextMenu(player)?0:undefined} aria-haspopup={canOpenPlayerContextMenu(player)?'menu':undefined} aria-label={canOpenPlayerContextMenu(player)?`${player.name}. Shift+F10 abre as ações do jogador.`:undefined} onContextMenu={canOpenPlayerContextMenu(player)?event=>{event.preventDefault();openPlayerContextMenu(player,event.clientX,event.clientY,event.currentTarget);}:undefined} onKeyDown={canOpenPlayerContextMenu(player)?event=>{if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();const bounds=event.currentTarget.getBoundingClientRect();openPlayerContextMenu(player,bounds.left+bounds.width/2,bounds.top+bounds.height/2,event.currentTarget);}}:undefined}><div className="group-player-top"><span className="group-player-avatar">{player.avatarDataUrl?<img src={player.avatarDataUrl} alt=""/>:player.name.slice(0,1).toUpperCase()}</span><div><strong>{player.name}{player.userId===room?.hostUserId&&<Crown size={14}/>}</strong><small>{player.isCurrentTurn&&room?.status==='PLAYING'?'Sua vez':isTeamsRoom?`Equipe ${player.teamNo===1?'Red':'Blue'}`:isDuelRoom?`Jogador ${player.teamNo}`:`Lugar ${sortedPlayers.findIndex(item=>item.userId===player.userId)+1}`}</small></div><strong className="group-player-score">{player.score}<small> pts</small></strong></div><div className="group-player-meter" role="progressbar" aria-label={`Precisão de ${player.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={player.correctAnswers+player.incorrectAnswers?Math.round(player.correctAnswers*100/(player.correctAnswers+player.incorrectAnswers)):0}><span style={{width:`${player.correctAnswers+player.incorrectAnswers?Math.round(player.correctAnswers*100/(player.correctAnswers+player.incorrectAnswers)):0}%`}}/></div><div className="group-player-stats"><span>{player.correctAnswers} acertos</span><span>{player.incorrectAnswers} erros</span><span className={player.guardianActive?'ready':player.guardianUsed?'used':'ready'}>{player.guardianActive?<ShieldCheck size={13}/>:<Shield size={13}/>} Anjo {player.guardianActive?'ativo':player.guardianUsed?'usado':'pronto'}</span></div>{isAdmin&&room?.status!=='FINISHED'&&<div className="group-admin-player-actions">{room?.competitionType!=='COOP'&&room?.competitionType!=='FREE_FOR_ALL'&&room?.status==='LOBBY'&&<><label className="visually-hidden" htmlFor={`team-${player.userId}`}>Mover {player.name} para</label><select id={`team-${player.userId}`} value={adminTeamTargets[player.userId]??(player.teamNo===1?2:1)} onChange={event=>setAdminTeamTargets(current=>({...current,[player.userId]:Number(event.target.value)}))}><option value={1}>Equipe 1</option><option value={2}>Equipe 2</option></select><button type="button" title="Mover jogador" aria-label={`Mover ${player.name} para a equipe selecionada`} disabled={busy||(adminTeamTargets[player.userId]??(player.teamNo===1?2:1))===player.teamNo} onClick={()=>void movePlayer(player)}><ArrowLeftRight size={14}/><span>Mover</span></button></>}<button type="button" className="remove-player" title="Remover da sala" aria-label={`Remover ${player.name} da sala`} disabled={busy} onClick={()=>void removePlayer(player)}><UserMinus size={14}/><span>Remover</span></button></div>}{myPlayer&&(room?.players.length??0)>=3&&room?.status!=='FINISHED'&&player.userId!==myPlayer.userId&&<button type="button" className="group-vote-kick" disabled={busy||player.hasVoted} onClick={()=>void voteToKick(player)} aria-label={player.hasVoted?`Seu voto para expulsar ${player.name}: ${player.kickVotes}/${kickVotesNeeded}`:`Votar para expulsar ${player.name}: ${player.kickVotes}/${kickVotesNeeded} votos`}>{player.hasVoted?`Voto registrado · ${player.kickVotes}/${kickVotesNeeded}`:`Votar para expulsar · ${player.kickVotes}/${kickVotesNeeded}`}</button>}</article>;
  const renderPlayerEntry=(player:GroupPlayer)=>{
    const incomingRequests=room?.switchRequests.filter(request=>request.targetUserId===player.userId)??[];
    const canRequestSwap=Boolean(myPlayer&&player.userId!==user?.id&&room?.status==='PLAYING');
    return <div className={`group-player-rail-player ${canRequestSwap?'has-swap':''}`} key={player.userId}>
      {renderPlayerCard(player)}
      {canRequestSwap&&<button type="button" className="group-seat-swap-arrow" title={`Pedir troca com ${player.name}`} aria-label={`Pedir troca de lugar com ${player.name}`} disabled={busy||!!myPlayer?.seatSwitchUsed} onClick={()=>void callRoom(`/api/groups/rooms/${encodeURIComponent(room!.code)}/switch-requests`,{targetUserId:player.userId})}><ArrowLeftRight size={17}/></button>}
      {myPlayer&&player.userId===user?.id&&incomingRequests.length>0&&<div className="group-incoming-swap-list">{incomingRequests.map(request=><div className="group-incoming-swap-request" key={request.id}><span><strong>{request.requesterName}</strong> pediu uma troca de lugar.</span><div><button type="button" disabled={busy} onClick={()=>answerSwitch(request,true)}><Check size={14}/> Aceitar</button><button type="button" disabled={busy} onClick={()=>answerSwitch(request,false)}><X size={14}/> Recusar</button></div></div>)}</div>}
    </div>;
  };
  const filteredQuizzes=quizzes.filter(quiz=>`${quiz.title} ${quiz.category}`.toLocaleLowerCase('pt-BR').includes(quizSearch.trim().toLocaleLowerCase('pt-BR')));
  const filteredLobbyRooms=useMemo(()=>{
    const term=lobbySearch.trim().toLocaleLowerCase('pt-BR');
    return lobbyRooms.filter(item=>{
      if(lobbyStatusFilter!=='ALL'&&item.status!==lobbyStatusFilter)return false;
      if(!term)return true;
      return `${item.name} ${item.code} ${item.hostName} ${modeNames[item.mode]}`.toLocaleLowerCase('pt-BR').includes(term);
    });
  },[lobbyRooms,lobbySearch,lobbyStatusFilter]);
  const renderTeamChat=(sideTeamNo:1|2)=>{
    if(!room)return null;
    const isVisible=isTeamsRoom?(myPlayer?.teamNo===sideTeamNo||(!myPlayer&&isAdmin)):(sideTeamNo===1&&(Boolean(myPlayer)||isAdmin));
    if(!isVisible)return null;
    const targetTeamNo=isTeamsRoom?sideTeamNo:null;
    const sideMessages=isTeamsRoom?room.messages.filter(message=>message.teamNo===sideTeamNo):room.messages.filter(message=>message.teamNo===null||message.teamNo===1);
    const chatTitle=isTeamsRoom?(sideTeamNo===1?'Chat · Equipe Red':'Chat · Equipe Blue'):'Chat do Grupo';
    const chatSubtitle=isTeamsRoom?`Visível apenas para Equipe ${sideTeamNo===1?'Red':'Blue'}.`:'Visível para todos na sala.';
    const inputId=`group-chat-message-${sideTeamNo}`;
    return <section className={`group-chat-panel group-side-chat ${isTeamsRoom?`team-chat-${sideTeamNo}`:'single-team-chat'}`} aria-label={chatTitle}>
      <header><div><MessageCircle size={15}/><div><h3>{chatTitle}</h3><p>{chatSubtitle}</p></div></div><span className="group-chat-live"><i/> VIVO</span></header>
      <ol className="group-chat-messages" ref={element=>{chatListRefs.current[sideTeamNo]=element;}} role="log" aria-label={`Mensagens: ${chatTitle}`} aria-live="polite" aria-relevant="additions text">
        {sideMessages.map(message=><li key={message.id} className={message.authorId===user?.id?'own-message':''}><div><strong>{message.authorName}</strong><time dateTime={message.createdAt}>{formatChatTime(message.createdAt)}</time></div><p>{message.content}</p></li>)}
        {!sideMessages.length&&<li className="group-chat-empty">{isTeamsRoom?'Converse com sua equipe.':'Converse com o grupo por aqui.'}</li>}
      </ol>
      {myPlayer?<form className="group-chat-compose" onSubmit={event=>void sendChatMessage(event,targetTeamNo)}><label className="visually-hidden" htmlFor={inputId}>Sua mensagem em {chatTitle}</label><textarea ref={element=>{chatInputRefs.current[sideTeamNo]=element;}} id={inputId} value={chatDraft} maxLength={500} rows={2} disabled={busy||room.status==='FINISHED'} placeholder={room.status==='FINISHED'?'Chat encerrado.':'Mensagem…'} onChange={event=>setChatDraft(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();event.currentTarget.form?.requestSubmit();}}}/><button type="submit" aria-label="Enviar mensagem" disabled={busy||room.status==='FINISHED'||!chatDraft.trim()}><Send size={15}/></button><small>{room.status==='FINISHED'?'Partida encerrada.':`${chatDraft.length}/500 · Enter envia`}</small></form>:<p className="group-admin-readonly">Somente leitura.</p>}
    </section>;
  };

  const renderNoticesPanel=()=>{
    if(!room)return null;
    return <section className="group-chat-panel group-side-chat group-log-panel" aria-label="Log e avisos da arena">
      <header><div><ShieldCheck size={15}/><div><h3>LOG · Avisos</h3><p>Eventos da arena em tempo real.</p></div></div><span className="group-chat-live group-log-count"><i/> {room.events.length}</span></header>
      <ol className="group-chat-messages is-notice-log" ref={noticesListRef} role="log" aria-label="Avisos gerais da arena" aria-live="polite" aria-relevant="additions text">
        {visibleRoomEvents.map(event=><li className="group-chat-notice" key={event.id}><ShieldCheck size={14}/><span>{event.message}</span><time dateTime={event.createdAt}>{formatChatTime(event.createdAt)}</time></li>)}
        {!room.events.length&&<li className="group-chat-empty">Ainda não há avisos na partida.</li>}
      </ol>
    </section>;
  };

  return <main id="main-content" tabIndex={-1} className={`group-learning-page ${room?'has-room':''}`}>
    <nav className="group-breadcrumbs" aria-label="Navegação estrutural"><ol><li><button type="button" onClick={onClose}>Biblioteca</button></li><li><span aria-current={room?undefined:'page'}>Grupo de aprendizagem</span></li>{room&&<li><span aria-current="page">{room.name}</span></li>}</ol></nav>
    <header className="group-learning-heading"><div><span className="eyebrow"><UsersRound size={16}/> APRENDER EM EQUIPE</span><h1>Grupo de aprendizagem</h1><p>Crie uma sala, convide sua turma e respondam juntos, um turno por vez.</p></div><div className="group-learning-heading-actions">{user&&!room&&<button type="button" className="group-lobby-browse-btn" disabled={busy} onClick={()=>setLobbyBrowserOpen(open=>!open)}><UsersRound size={17}/><span>{lobbyBrowserOpen?'Voltar para criar/entrar':'Olhar lobby de salas'}</span></button>}<button type="button" className="group-back" disabled={busy} onClick={room?closeRoomView:onClose}><ArrowLeft size={17}/>{room?(myPlayer?'Voltar à biblioteca':'Voltar às salas'):'Voltar'}</button></div></header>
    {error&&<div className="group-message error" role="alert">{error}</div>}{notice&&<div className="group-message success" role="status">{notice}<button type="button" aria-label="Fechar aviso" onClick={()=>setNotice('')}><X size={15}/></button></div>}
    {!user?<section className="group-login-card"><UsersRound size={28}/><h2>Entre para jogar em grupo</h2><p>As salas salvam a ordem dos turnos e o placar para todos os participantes.</p><button className="primary-btn" type="button" onClick={onRequestLogin}>Entrar ou criar conta</button></section>:(!room&&lobbyBrowserOpen)?<section className="group-lobby-browser" aria-label="Lobby de salas disponíveis">
      <header className="group-lobby-browser-header">
        <div>
          <span className="eyebrow"><Swords size={14}/> SALAS ATIVAS</span>
          <h2>Lobby de salas</h2>
          <p>Todas as salas abertas ou em jogo que ainda não estão lotadas.</p>
        </div>
        <div className="group-lobby-browser-actions">
          <button type="button" className="secondary-btn" disabled={lobbyLoading||busy} onClick={()=>void loadLobbyRooms(false)}><RotateCcw size={15}/> {lobbyLoading?'Atualizando…':'Atualizar'}</button>
          <button type="button" className="primary-btn" disabled={busy} onClick={()=>setLobbyBrowserOpen(false)}><ArrowLeft size={15}/> Criar ou entrar por código</button>
        </div>
      </header>
      <div className="group-lobby-browser-toolbar">
        <label className="group-quiz-search"><span className="visually-hidden">Buscar sala</span><input type="search" value={lobbySearch} onChange={event=>setLobbySearch(event.target.value)} placeholder="Buscar por nome, código ou anfitrião…" aria-label="Buscar sala no lobby"/></label>
        <div className="group-lobby-filter-tabs" role="group" aria-label="Filtrar salas por estado">
          <button type="button" aria-pressed={lobbyStatusFilter==='ALL'} onClick={()=>setLobbyStatusFilter('ALL')}>Todas ({lobbyRooms.length})</button>
          <button type="button" aria-pressed={lobbyStatusFilter==='LOBBY'} onClick={()=>setLobbyStatusFilter('LOBBY')}>No lobby ({lobbyRooms.filter(item=>item.status==='LOBBY').length})</button>
          <button type="button" aria-pressed={lobbyStatusFilter==='PLAYING'} onClick={()=>setLobbyStatusFilter('PLAYING')}>Em jogo ({lobbyRooms.filter(item=>item.status==='PLAYING').length})</button>
        </div>
      </div>
      {lobbyLoading&&!lobbyRooms.length?<div className="group-lobby-empty">Carregando salas disponíveis…</div>:filteredLobbyRooms.length?<div className="group-lobby-room-grid">{filteredLobbyRooms.map(item=><article className={`group-lobby-room-card ${item.status==='PLAYING'?'is-playing':''}`} key={item.id}>
        <div className="group-lobby-room-top">
          <span className="group-lobby-room-mode">{modeNames[item.mode]} · {competitionNames[item.competitionType]}</span>
          <span className={`group-lobby-room-status ${item.status==='PLAYING'?'is-playing':'is-open'}`}>{item.status==='PLAYING'?`Em jogo${item.totalQuestions?` · ${item.questionNumber}/${item.totalQuestions}`:''}`:'Aberta'}</span>
        </div>
        <h3>{item.name}</h3>
        <div className="group-lobby-room-meta">
          <span>Anfitrião: <strong>{item.hostName}</strong></span>
          <span>Código: <code>{item.code}</code></span>
        </div>
        <div className="group-lobby-room-capacity">
          <div><span>Vagas ocupadas</span><strong>{item.playerCount}/{item.maxPlayers} jogadores</strong></div>
          <div className="group-lobby-capacity-track" role="progressbar" aria-label={`Lotação de ${item.name}`} aria-valuemin={0} aria-valuemax={item.maxPlayers} aria-valuenow={item.playerCount}><span style={{width:`${Math.min(100,Math.round(item.playerCount*100/item.maxPlayers))}%`}}/></div>
          <small>Mínimo para iniciar: {item.minimumPlayers} jogadores</small>
        </div>
        <div className="group-lobby-room-footer">
          {item.isMember?<button type="button" className="primary-btn" disabled={busy} onClick={()=>void enterLobbyRoom(item)}><Play size={15}/> Voltar à sala</button>:item.status==='LOBBY'?<button type="button" className="primary-btn" disabled={busy} onClick={()=>void enterLobbyRoom(item)}><UsersRound size={15}/> Entrar na sala</button>:isAdmin?<button type="button" className="secondary-btn" disabled={busy} onClick={()=>void observeLobbyRoom(item.code)}><Activity size={15}/> Acompanhar sala</button>:<button type="button" className="group-lobby-playing-btn" disabled title="A partida já começou; aguarde o fim para entrar no próximo lobby">Em jogo ({item.playerCount}/{item.maxPlayers})</button>}
        </div>
      </article>)}</div>:<div className="group-lobby-empty">Nenhuma sala disponível com vagas no momento. Crie uma nova sala ou limpe os filtros.</div>}
    </section>:(!room||roomSetup)?<div className="group-lobby-grid"><form className="group-create-card" onSubmit={createRoom}><header><span className="group-card-icon"><UsersRound size={20}/></span><div><h2 ref={roomSetup?replaySetupHeadingRef:undefined} tabIndex={roomSetup?-1:undefined}>{roomSetup?.kind==='replay'?'Configurar próxima partida':roomSetup?.kind==='settings'?'Personalizar sala':'Criar uma sala'}</h2><p>{roomSetup?.kind==='replay'?'Revise e escolha novamente a atividade, os quizzes e as regras.':roomSetup?.kind==='settings'?'Personalize o nome, o formato, a atividade e as regras da sala.':'Escolha entre cooperativo, duelo, equipes ou Todos x Todos.'}</p></div></header><label>Nome do grupo<input value={roomName} maxLength={80} onChange={event=>setRoomName(event.target.value)} placeholder={`Grupo de ${user.name}`}/></label><fieldset className="group-match-type-picker"><legend>Formato da partida</legend><button type="button" className="group-match-type-option" aria-pressed={competitionType==='COOP'} onClick={()=>setCompetitionType('COOP')}><UsersRound/><strong>Cooperativo</strong><small>Todo mundo joga junto</small></button><button type="button" className="group-match-type-option" aria-pressed={competitionType==='DUEL'} onClick={()=>setCompetitionType('DUEL')}><ArrowLeftRight/><strong>Player vs Player</strong><small>Duelo individual 1×1</small></button><button type="button" className="group-match-type-option" aria-pressed={competitionType==='TEAMS'} onClick={()=>setCompetitionType('TEAMS')}><Shield/><strong>Grupo vs grupo</strong><small>Times competem por pontos</small></button><button type="button" className="group-match-type-option" aria-pressed={competitionType==='FREE_FOR_ALL'} onClick={()=>setCompetitionType('FREE_FOR_ALL')}><Swords/><strong>Todos x Todos</strong><small>Cada jogador compete por pontos; vence quem fizer mais</small></button></fieldset>{competitionType==='DUEL'&&<small className="group-minimum-help">O duelo 1×1 começa quando os dois jogadores estiverem na sala.</small>}{competitionType!=='DUEL'&&<div className="group-minimum-control"><span id="group-minimum-label">Mínimo de jogadores para iniciar</span><div className="group-minimum-select" ref={minimumPlayersSelectRef}><button type="button" ref={minimumPlayersTriggerRef} className="group-minimum-trigger" aria-labelledby="group-minimum-label" aria-haspopup="listbox" aria-controls="group-minimum-options" aria-expanded={minimumPlayersMenuOpen} onClick={()=>setMinimumPlayersMenuOpen(open=>!open)}><strong>{minimumPlayers} jogadores</strong><ChevronDown size={17}/></button>{minimumPlayersMenuOpen&&<div className="group-minimum-options" id="group-minimum-options" role="listbox" aria-labelledby="group-minimum-label">{Array.from({length:11},(_,index)=>index+2).map(count=><button type="button" role="option" aria-selected={minimumPlayers===count} className={minimumPlayers===count?'selected':''} key={count} onClick={()=>{setMinimumPlayers(count);setMinimumPlayersMenuOpen(false);setError('');}}>{count} jogadores{minimumPlayers===count&&<Check size={15}/>}</button>)}</div>}</div><small className="group-minimum-help">{competitionType==='TEAMS'?'Além deste mínimo, cada equipe precisa de dois jogadores.':'A partida será liberada quando este total entrar na sala.'}</small></div>}<fieldset className="group-activity-picker"><legend>Atividade</legend><button type="button" className="group-activity-option" aria-pressed={mode==='QUIZ'} onClick={()=>selectMode('QUIZ')}><CheckCircle2/><strong>Quiz em grupo</strong><small>Escolha os quizzes da partida</small></button><button type="button" className="group-activity-option" aria-pressed={mode==='TRAIL'} onClick={()=>selectMode('TRAIL')}><Activity/><strong>Trilha de quizzes</strong><small>Organize uma sequência</small></button><button type="button" className="group-activity-option" aria-pressed={mode==='REEL'} onClick={()=>selectMode('REEL')}><Play/><strong>Modo Reel</strong><small>Perguntas rápidas por matéria</small></button><button type="button" className="group-activity-option" aria-pressed={mode==='TRYHARD'} onClick={()=>selectMode('TRYHARD')}><Shield/><strong>Reel TryHard</strong><small>Desafio com dificuldade maior</small></button></fieldset>
      {(mode==='QUIZ'||mode==='TRAIL')&&<fieldset className="group-select-list"><legend>{mode==='QUIZ'?'Escolha os quizzes':'Escolha os quizzes e monte a sequência'}</legend><label className="group-quiz-search"><span className="visually-hidden">Buscar quiz</span><input type="search" value={quizSearch} onChange={event=>setQuizSearch(event.target.value)} placeholder="Buscar quiz por nome ou matéria…" aria-label="Buscar quiz por nome ou matéria"/></label><small className="group-quiz-count">{quizIds.length} de 10 quizzes selecionados</small>{filteredQuizzes.length?filteredQuizzes.map(quiz=><label key={quiz.id}><input type="checkbox" name="group-quiz" checked={quizIds.includes(quiz.id)} disabled={!quizIds.includes(quiz.id)&&quizIds.length>=10} onChange={event=>toggleQuizSelection(quiz.id,event.currentTarget.checked)}/><span><strong>{quiz.title}</strong><small>{quiz.category} · {quiz.questionCount} questões</small></span>{quizIds.includes(quiz.id)&&<small className="group-order-badge">{quizIds.indexOf(quiz.id)+1}</small>}</label>):<p className="group-quiz-empty">Nenhum quiz encontrado.</p>}</fieldset>}
      {(mode==='REEL'||mode==='TRYHARD')&&<fieldset className="group-category-list"><legend>Matérias</legend>{categories.map(category=><label key={category}><input type="checkbox" checked={subjects.includes(category)} onChange={event=>setSubjects(current=>event.target.checked?[...current,category]:current.filter(item=>item!==category))}/>{category}</label>)}</fieldset>}
      {(mode==='REEL'||mode==='TRYHARD')&&<label>Número de turnos<select value={questionCount} onChange={event=>setQuestionCount(Number(event.target.value))}>{[5,10,15,20,30].map(count=><option key={count} value={count}>{count} questões</option>)}{mode==='TRYHARD'&&<option value={0}>Infinito</option>}</select>{mode==='TRYHARD'&&questionCount===0&&<small className="group-minimum-help">A partida usará todas as questões disponíveis nas matérias selecionadas.</small>}</label>}{roomSetup&&<button className="group-replay-back" type="button" disabled={busy} onClick={cancelRoomSetup}><ArrowLeft size={16}/><span>{roomSetup.kind==='replay'?'Voltar ao resultado':'Voltar à sala'}</span></button>}<button className="primary-btn" type="submit" disabled={busy}>{busy?'Salvando…':roomSetup?.kind==='replay'?'Salvar e preparar nova partida':roomSetup?.kind==='settings'?'Salvar personalização':'Criar e convidar jogadores'}</button>
    </form>{!roomSetup&&<section className="group-join-card"><header><span className="group-card-icon violet"><HeartHandshake size={20}/></span><div><h2>Entrar em uma sala</h2><p>Peça o código de convite a quem criou a sala.</p></div></header><form onSubmit={joinRoom}><label>Código da sala<input value={joinCode} maxLength={16} onChange={event=>setJoinCode(event.target.value.toUpperCase())} placeholder="Ex.: A4F92C18" required/></label><button className="primary-btn" type="submit" disabled={busy||joinCode.trim().length<6}>Entrar na sala</button></form><button type="button" className="group-lobby-browse-btn is-card" disabled={busy} onClick={()=>setLobbyBrowserOpen(true)}><UsersRound size={16}/><span>Olhar lobby de salas</span></button>{isAdmin&&<form className="group-admin-observe" onSubmit={observeRoom}><strong>Acompanhamento administrativo</strong><p>Consulte uma sala pelo código para moderar equipes e participantes.</p><button type="submit" className="secondary-btn" disabled={busy||joinCode.trim().length<6}>Acompanhar sala</button></form>}<div className="group-how"><strong>Como funciona</strong><span>1. Quem hospeda escolhe o modo e compartilha o código.</span><span>2. Cada jogador responde apenas no próprio turno.</span><span>3. O placar e o feedback são sincronizados na sala.</span></div></section>}</div>:<section className={`group-room ${myPlayer?'':'admin-observing'}`}><header className="group-room-header"><div className="group-room-header-info"><div><span className="eyebrow">{modeNames[room.mode].toUpperCase()} · {competitionNames[room.competitionType]}</span><h2>{room.name}</h2><p>{room.status==='LOBBY'?'Sala aberta · aguardando o início':room.status==='FINISHED'?'Partida concluída':'Pergunta '+room.questionNumber+' de '+room.totalQuestions}{!myPlayer&&' · acompanhamento administrativo'}</p></div><button type="button" className="group-code-button" onClick={()=>void copyCode()}><span>Código de convite<strong>{room.code}</strong></span><Copy size={16}/></button></div><div className="group-room-header-actions">{myPlayer&&user?.id===room.hostUserId&&<button type="button" className="group-room-settings-button" disabled={busy||room.status==='PLAYING'} aria-label="Personalizar sala" title={room.status==='PLAYING'?'Aguarde o fim da partida para personalizar a sala':'Personalizar sala'} onClick={()=>openRoomSetup(room.status==='FINISHED'?'replay':'settings')}><Settings size={17} aria-hidden="true"/></button>}{myPlayer&&<button type="button" ref={leaveButtonRef} className="group-leave-room-button" disabled={busy} onClick={()=>setShowLeaveConfirm(true)}><LogOut size={15}/> Sair da sala</button>}</div></header>
      {eventToasts.length>0&&<div className="group-event-toasts" aria-live="polite" aria-label="Novos avisos da sala">{eventToasts.map(event=><div className={'group-event-toast'+(event.eventType==='WAITING'?' is-host-waiting':'')} key={event.id}><ShieldCheck size={16}/><span>{event.message}</span><button type="button" aria-label="Dispensar aviso" onClick={()=>setEventToasts(current=>current.filter(item=>item.id!==event.id))}><X size={14}/></button></div>)}</div>}
      <div className={`group-match-layout ${room.status==='PLAYING'?'is-playing':''}`}>
        <div className={`group-side-column group-side-left ${isTeamsRoom?'team-1':'single-team'}`}>
          <aside className={`group-player-rail group-player-rail-left ${isTeamsRoom?'team-1':'single-team'} ${canJoinTeamSide(1)?'is-team-target':''}`} aria-label={canJoinTeamSide(1)?'Equipe Red. Clique no card da equipe para entrar.':isTeamsRoom?'Equipe Red':isDuelRoom?'Jogador 1':'Participantes do grupo'} title={canJoinTeamSide(1)?'Clique no card para entrar na Equipe Red':undefined} role={canJoinTeamSide(1)&&!isAdmin?'button':undefined} tabIndex={canJoinTeamSide(1)?0:undefined} onClick={canJoinTeamSide(1)?event=>{if((event.target as HTMLElement).closest('button,select,input,label,textarea'))return;void changeMyTeam(1);}:undefined} onKeyDown={canJoinTeamSide(1)?event=>{if((event.target as HTMLElement).closest('button,select,input,label,textarea'))return;if(event.key==='Enter'||event.key===' '){event.preventDefault();void changeMyTeam(1);}}:undefined}>
            <header className="group-player-rail-heading"><div><span>{isTeamsRoom?'EQUIPE RED':isDuelRoom?'JOGADOR 1':isFreeForAllRoom?'JOGADORES':'GRUPO'}</span><strong>{room.competitionType==='COOP'||isFreeForAllRoom?`${leftPlayers.length} jogadores`:room.teamScores.find(team=>team.teamNo===1)?.score??0}<small>{room.competitionType==='COOP'||isFreeForAllRoom?' na sala':' pts'}</small></strong></div><span>{leftPlayers.length} {leftPlayers.length===1?'player':'players'}</span></header>
            {isTeamsRoom&&<div className="group-team-join-prompt"><ArrowLeftRight size={13}/> {canJoinTeamSide(1)?'Clique no card para entrar nesta equipe':room.status==='LOBBY'?'Sua equipe atual':'Equipe Red'}</div>}<div className="group-player-rail-roster">{leftPlayers.map(player=>renderPlayerEntry(player))}{!leftPlayers.length&&<div className="group-team-empty">Aguardando jogadores deste lado</div>}</div>
          </aside>
          {renderTeamChat(1)}
        </div>

        <section className="group-center-stage" aria-label="Arena do quiz">
          <div className="group-center-status"><div><Swords size={18}/><div><h3>{room.competitionType==='COOP'?'Arena do grupo':isFreeForAllRoom?'Arena · Todos x Todos':room.competitionType==='DUEL'?'Arena · Duelo 1×1':'Arena · Batalha de equipes'}</h3><p>{room.players.length} jogadores <span aria-hidden="true">·</span> {totalAnswers} turnos</p></div></div><span className={`group-live ${room.status==='FINISHED'?'is-finished':''}`}><i/> {room.status==='LOBBY'?'SALA ABERTA':room.status==='PLAYING'?'AO VIVO':'FIM DE JOGO'}</span></div>
          <div className={`group-center-scoreline ${room.competitionType==='COOP'?'cooperative':''}`}>
            <div className="group-score-team team-one"><small>{room.competitionType==='COOP'?'PONTOS DO GRUPO':isFreeForAllRoom?(rankedPlayers[0]?.name??'JOGADOR 1'):room.competitionType==='DUEL'?'JOGADOR 1':'EQUIPE VERMELHA'}</small><strong>{room.competitionType==='COOP'?groupTotalScore:isFreeForAllRoom?(rankedPlayers[0]?.score??0):room.teamScores.find(team=>team.teamNo===1)?.score??0}<span>PTS</span></strong></div>
            {room.competitionType==='COOP'?<span className="group-score-round">{room.status==='LOBBY'?'PREPARADO':'RODADA'} <strong>{room.status==='LOBBY'?'●':`${Math.min(room.questionNumber,room.totalQuestions)}/${room.totalQuestions}`}</strong></span>:<><b className="group-score-versus"><span>VS</span></b><div className="group-score-team team-two"><small>{isFreeForAllRoom?(rankedPlayers[1]?.name??'JOGADOR 2'):room.competitionType==='DUEL'?'JOGADOR 2':'EQUIPE AZUL'}</small><strong>{isFreeForAllRoom?(rankedPlayers[1]?.score??0):room.teamScores.find(team=>team.teamNo===2)?.score??0}<span>PTS</span></strong></div></>}
          </div>
          <div className="group-match-progress"><div><span>PROGRESSO DA ARENA</span><strong>{room.status==='LOBBY'?'PRONTO':`${Math.min(room.questionNumber,room.totalQuestions)}/${room.totalQuestions}`}</strong></div><div className="group-match-progress-track" role="progressbar" aria-label="Progresso da partida" aria-valuemin={0} aria-valuemax={Math.max(1,room.totalQuestions)} aria-valuenow={Math.min(room.questionNumber,room.totalQuestions)}><span style={{width:`${room.totalQuestions?Math.min(100,room.questionNumber/room.totalQuestions*100):0}%`}}/></div></div>
          {room.status==='LOBBY'&&(()=>{const hostName=room.players.find(player=>player.userId===room.hostUserId)?.name??'Anfitrião';const isHost=user?.id===room.hostUserId;const selectedQuizTitles=room.quizIds.map(id=>quizzes.find(quiz=>quiz.id===id)?.title).filter((title):title is string=>Boolean(title));const contentSummary=room.mode==='QUIZ'||room.mode==='TRAIL'?(selectedQuizTitles.length?selectedQuizTitles.join(' · '):`${room.quizIds.length} ${room.quizIds.length===1?'quiz':'quizzes'}`):(room.categories.length?room.categories.join(' · '):'Matérias selecionadas');const rulesSummary=`${room.mode==='REEL'||room.mode==='TRYHARD'?`${room.questionLimit===0?'Infinito':`${room.questionLimit} questões`} · `:''}${room.competitionType==='DUEL'?'2 jogadores':`Mín. ${room.minimumPlayers} jogadores`}`;return <div className="group-waiting"><span className="group-waiting-crest"><Swords size={28}/></span><div className="group-waiting-body"><strong>{isHost?'Aguardando você iniciar a partida':`Aguardando o anfitrião ${hostName}`}</strong><div className="group-waiting-host"><Crown size={14}/><span>Anfitrião: <b>{hostName}</b>{isHost?' (você)':''}</span></div><div className="group-waiting-config" aria-label="Configurações da partida"><article><small>Atividade</small><b>{modeNames[room.mode]}</b></article><article><small>Formato</small><b>{competitionNames[room.competitionType]}</b></article><article><small>{room.mode==='QUIZ'||room.mode==='TRAIL'?'Quizzes':'Matérias'}</small><b>{contentSummary}</b></article><article><small>Regras</small><b>{rulesSummary}</b></article></div></div>{isHost&&<button className="primary-btn" type="button" disabled={busy||!canStart} onClick={startGame}><Play size={16}/> Começar partida</button>}</div>;})()}
          {room.status==='PLAYING'&&room.currentQuestion&&<div className="group-game-layout"><section key={room.questionNumber} className="group-active-question quiz-swipe-enter"><div className={'group-turn-banner '+(room.currentTurnUserId===user?.id?'your-turn':'opponent-turn')}>{room.currentTurnUserId===user?.id?<><Shield size={17}/> SUA VEZ <small>Escolha sua resposta</small></>:<><UsersRound size={17}/> VEZ DE {room.players.find(player=>player.userId===room.currentTurnUserId)?.name??'OUTRO JOGADOR'} <small>Aguarde e acompanhe a rodada</small></>}</div><header><span>{room.currentQuestion.category} <i>·</i> {room.currentQuestion.quizTitle}</span><small>QUESTÃO {room.questionNumber}/{room.totalQuestions}</small><span className="group-question-timer" role="timer" aria-label={'Tempo decorrido '+Math.floor(elapsedSeconds/60)+' minutos e '+elapsedSeconds%60+' segundos'}><Clock3 size={14}/>Tempo {String(Math.floor(elapsedSeconds/60)).padStart(2,'0')}:{String(elapsedSeconds%60).padStart(2,'0')}</span></header><h3>{room.currentQuestion.text}</h3><div className="group-answer-options">{room.currentQuestion.options.map((option,index)=><button key={option.id} type="button" disabled={room.currentTurnUserId!==user?.id||busy} className={(selectedOption||room.currentQuestion?.selectedOptionId)===option.id?'selected':''} onClick={()=>chooseOption(option.id)}><span>{String.fromCharCode(65+index)}</span>{option.text}</button>)}</div>{room.currentQuestion?.selectedOptionId&&<small className="group-shared-selection">Alternativa escolhida por {room.players.find(player=>player.userId===room.currentTurnUserId)?.name??'jogador do turno'}</small>}{room.currentTurnUserId===user?.id&&<button className="primary-btn group-submit-answer" type="button" disabled={!(selectedOption||room.currentQuestion?.selectedOptionId)||busy} onClick={sendAnswer}><Check size={16}/> Confirmar resposta</button>}</section><aside className="group-skills-sidebar" aria-label="Habilidades da partida"><div className="group-skills-heading"><ShieldCheck size={18}/><div><h3>Habilidades (10)</h3><p>{isAdmin?'Uso ilimitado para administradores':'Uma vez por jogador em cada partida'}</p></div></div>{GROUP_SKILLS.map(([code,name,description])=>{const used=!isAdmin&&room.usedSkills.includes(code);const needsTarget=code==='STEAL'||code==='SABOTAGE';const active=code==='GUARDIAN'&&myPlayer?.guardianActive;return <article className={'group-skill-card'+(active?' active':'')} key={code}><span className="group-skill-icon"><ShieldCheck size={20}/></span><strong>{name}</strong><p>{description}</p>{needsTarget&&<select aria-label={'Alvo de '+name} value={skillTarget} onChange={event=>setSkillTarget(event.target.value)}><option value="">Escolha um jogador</option>{room.players.filter(player=>player.userId!==user?.id).map(player=><option key={player.userId} value={player.userId}>{player.name}</option>)}</select>}<button type="button" className="group-skill-action" disabled={busy||room.currentTurnUserId!==user?.id||used||(needsTarget&&!skillTarget)} onClick={()=>activateSkill(code,needsTarget)}>{active?(isAdmin?'Usar novamente':'Proteção ativa'):used?'Habilidade usada':room.currentTurnUserId===user?.id?'Usar habilidade':'Aguarde seu turno'}</button></article>;})}</aside></div>}

          {room.lastFeedback&&<aside className={`group-feedback ${room.lastFeedback.status.toLowerCase()}`} aria-live="polite"><span className="group-feedback-icon">{room.lastFeedback.status==='CORRECT'?<CheckCircle2 size={20}/>:room.lastFeedback.status==='PROTECTED'?<ShieldCheck size={20}/>:<RotateCcw size={19}/>}</span><div><strong>{room.lastFeedback.status==='CORRECT'?`${room.lastFeedback.playerName} acertou!`:room.lastFeedback.status==='PROTECTED'?`O Anjo da Guarda protegeu ${room.lastFeedback.playerName}!`:`${room.lastFeedback.playerName} errou.`}</strong><p>Resposta: {room.lastFeedback.correctAnswer}{room.lastFeedback.explanation?` · ${room.lastFeedback.explanation}`:''}</p></div></aside>}
          {room.status==='FINISHED'&&createPortal(<div className="group-finished-backdrop"><section className="group-finished-panel" role="dialog" aria-modal="true" aria-labelledby="group-finished-title" aria-describedby="group-finished-description" tabIndex={-1} ref={finishedDialogRef}><header><span className="group-finished-trophy"><TrophyIcon/></span><div><small>RESULTADO DA PARTIDA · {room.name}</small><h3 id="group-finished-title">{room.competitionType==='COOP'?'Partida concluída!':isFreeForAllRoom?topScorer?`${topScorer.name} venceu!`:'Empate!':isDuelRoom&&hasPlayersOnBothTeams?winningDuelPlayer?`${winningDuelPlayer.name} venceu!`:'Empate!':!hasPlayersOnBothTeams?'Partida concluída':winningTeam?`Equipe ${winningTeam.teamNo} venceu!`:'Empate!'}</h3><p id="group-finished-description">{room.competitionType==='COOP'?'O grupo completou o desafio.':isFreeForAllRoom?`Placar individual: ${rankedPlayers.map(player=>`${player.name}: ${player.score} pontos`).join(' · ')}.`:isDuelRoom&&hasPlayersOnBothTeams?`Placar final: ${room.players.map(player=>`${player.name}: ${player.score} pontos`).join(' · ')}.`:!hasPlayersOnBothTeams?'Como apenas uma equipe tinha jogadores, não há vencedores ou perdedores.':`Placar final: ${room.teamScores.map(team=>`Equipe ${team.teamNo}: ${team.score} pontos`).join(' · ')}.`}</p></div></header><p className="group-finished-scoring-note">Cada acerto vale até 100 pontos: perde 1 ponto por segundo de resposta, até o mínimo de 10. Em empate de pontos, vence quem tiver menos erros; depois, quem somou menor tempo de resposta.</p><div className="group-finished-metrics"><article><span>Questões</span><strong>{room.totalQuestions}</strong></article><article><span>Acertos</span><strong>{totalCorrect}</strong></article><article><span>Erros</span><strong>{totalIncorrect}</strong></article><article><span>Precisão</span><strong>{matchAccuracy}%</strong></article></div><div className="group-finished-ranking" aria-label="Desempenho dos jogadores">{rankedPlayers.map((player,index)=>{const attempts=player.correctAnswers+player.incorrectAnswers;return <article key={player.userId}><span className="group-finished-rank">{index+1}</span><div><strong>{player.name}</strong><small>{player.correctAnswers} acertos · {player.incorrectAnswers} erros · {formatResponseTime(player.responseTimeMs)}{attempts?` · ${Math.round(player.correctAnswers*100/attempts)}% de precisão`:''}</small></div><b>{player.score}<small> pts</small></b></article>;})}</div><footer>{myPlayer&&user?.id===room.hostUserId&&<button type="button" className="primary-btn" disabled={busy} onClick={()=>openRoomSetup('replay')}><RotateCcw size={16}/> Jogar de novo</button>}{myPlayer&&<button type="button" className="group-finished-leave" disabled={busy} onClick={()=>setShowLeaveConfirm(true)}><LogOut size={15}/> Sair da sala</button>}{myPlayer&&user?.id!==room.hostUserId&&<><button type="button" className="group-wait-host-button" disabled={busy||hostWaitSent} onClick={()=>void notifyHostWaiting()}><MessageCircle size={15}/>{hostWaitSent?'Anfitrião avisado':'Aguardar anfitrião'}</button><span className="group-finished-waiting">O anfitrião receberá um aviso para configurar a próxima partida.</span></>}{!myPlayer&&<button type="button" className="group-finished-leave" onClick={closeRoomView}>Voltar às salas</button>}</footer></section></div>,document.body)}
        </section>

        <div className={`group-side-column group-side-right ${isTeamsRoom?'team-2':'single-team'}`}>
          <aside className={`group-player-rail group-player-rail-right ${isTeamsRoom?'team-2':'single-team'} ${canJoinTeamSide(2)?'is-team-target':''}`} aria-label={canJoinTeamSide(2)?'Equipe Blue. Clique no card da equipe para entrar.':isTeamsRoom?'Equipe Blue':isDuelRoom?'Jogador 2':'Participantes do grupo'} title={canJoinTeamSide(2)?'Clique no card para entrar na Equipe Blue':undefined} role={canJoinTeamSide(2)&&!isAdmin?'button':undefined} tabIndex={canJoinTeamSide(2)?0:undefined} onClick={canJoinTeamSide(2)?event=>{if((event.target as HTMLElement).closest('button,select,input,label,textarea'))return;void changeMyTeam(2);}:undefined} onKeyDown={canJoinTeamSide(2)?event=>{if((event.target as HTMLElement).closest('button,select,input,label,textarea'))return;if(event.key==='Enter'||event.key===' '){event.preventDefault();void changeMyTeam(2);}}:undefined}>
            <header className="group-player-rail-heading"><div><span>{isTeamsRoom?'EQUIPE BLUE':isDuelRoom?'JOGADOR 2':isFreeForAllRoom?'JOGADORES':'GRUPO'}</span><strong>{room.competitionType==='COOP'||isFreeForAllRoom?`${rightPlayers.length} jogadores`:room.teamScores.find(team=>team.teamNo===2)?.score??0}<small>{room.competitionType==='COOP'||isFreeForAllRoom?' na sala':' pts'}</small></strong></div><span>{rightPlayers.length} {rightPlayers.length===1?'player':'players'}</span></header>
            {isTeamsRoom&&<div className="group-team-join-prompt"><ArrowLeftRight size={13}/> {canJoinTeamSide(2)?'Clique no card para entrar nesta equipe':room.status==='LOBBY'?'Sua equipe atual':'Equipe Blue'}</div>}<div className="group-player-rail-roster">{rightPlayers.map(player=>renderPlayerEntry(player))}{!rightPlayers.length&&<div className="group-team-empty">{room.competitionType==='COOP'?'Aguardando mais participantes':'Aguardando jogadores deste lado'}</div>}</div>
          </aside>
          {renderTeamChat(2)}
          {renderNoticesPanel()}
        </div>
      </div>
    </section>}
    {playerContextMenu&&createPortal(<div className="group-player-context-menu" ref={playerContextMenuRef} role="menu" aria-label={`Ações de ${playerContextMenu.playerName}`} style={{left:playerContextMenu.left,top:playerContextMenu.top}}><small>{playerContextMenu.playerName}</small><button type="button" role="menuitem" ref={playerContextMenuActionRef} disabled={busy||room?.status!=='PLAYING'||!!myPlayer?.seatSwitchUsed} onClick={()=>{const targetId=playerContextMenu.userId;setPlayerContextMenu(null);if(room)void callRoom(`/api/groups/rooms/${encodeURIComponent(room.code)}/switch-requests`,{targetUserId:targetId});}}><ArrowLeftRight size={15}/><span>{myPlayer?.seatSwitchUsed?'Pedido de troca já usado':'Pedir troca de lugar'}</span></button></div>,document.body)}
    {showLeaveConfirm&&room&&createPortal(<div className="group-leave-confirm-backdrop"><section className="group-leave-confirm" role="alertdialog" aria-modal="true" aria-labelledby="group-leave-title" aria-describedby="group-leave-description"><span className="group-leave-confirm-icon"><LogOut size={20}/></span><h2 id="group-leave-title">Sair desta sala?</h2><p id="group-leave-description">{room.status==='FINISHED'?'Você será removido da lista de participantes desta sala.':'Você será removido da partida e deixará de participar das próximas rodadas.'}</p><div><button type="button" className="group-leave-cancel" ref={leaveCancelRef} onClick={()=>setShowLeaveConfirm(false)}>Continuar na sala</button><button type="button" className="group-leave-confirm-action" disabled={busy} onClick={confirmLeaveRoom}><LogOut size={15}/> Sair da sala</button></div></section></div>,document.body)}
  </main>;
}

function TrophyIcon(){return <span className="group-finished-trophy"><CheckCircle2 size={24}/></span>;}
function formatResponseTime(value:number){const totalSeconds=Math.max(0,Math.round(value/1000));return `${Math.floor(totalSeconds/60)}m ${String(totalSeconds%60).padStart(2,'0')}s de resposta`;}
function formatChatTime(value:string){const normalized=value.includes('T')?value:value.replace(' ','T');const timestamp=new Date(/(?:Z|[+-]\d{2}:?\d{2})$/.test(normalized)?normalized:`${normalized}Z`);return Number.isNaN(timestamp.getTime())?'':timestamp.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});}
