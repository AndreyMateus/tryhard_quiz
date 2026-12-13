import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Award, Check, ChevronDown, CircleHelp, Flame, Heart, LogIn, Shield, Target, Trophy, X } from 'lucide-react';
import { apiFetch, responseMessage, SessionUser } from './api';
import Breadcrumbs from './Breadcrumbs';

type ReelOption = { id: string; text: string };
type ReelQuestion = { questionId: string; quizId: string; quizTitle: string; category: string; difficulty: string; time: number; text: string; options: ReelOption[] };
type GameMode = 'REEL' | 'TRYHARD' | 'SURVIVAL' | 'BOSS20';
type ReelSession = { id: string; status: string; mode: GameMode; startedAt: string; finishedAt: string | null; totalQuestions: number; correctCount: number; incorrectCount: number; currentCombo: number; bestCombo: number; totalExperience: number; livesRemaining: number; difficultyStage: number; questionLimit: number; minimumScore: number; gameOutcome: string; categories: string[] };
type ReelAnswer = { session: ReelSession; correct: boolean; selectedAnswer: string | null; correctAnswer: string; explanation: string; experienceGained: number };
type ReelItem = { question: ReelQuestion; answer?: ReelAnswer; presentedAt: number; selectedOptionId: string; weakCategory?: string | null };

export default function Reels({ categories, user, mode, onModeChange, onRequestLogin, onExit, onSessionActiveChange }: {
  categories: string[]; user: SessionUser | null; mode: GameMode; onModeChange: (mode: GameMode) => void; onRequestLogin: () => void; onExit: () => void; onSessionActiveChange: (active: boolean) => void;
}) {
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [session, setSession] = useState<ReelSession | null>(null);
  const [items, setItems] = useState<ReelItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadingNext, setLoadingNext] = useState(false);
  const [exitDialog, setExitDialog] = useState(false);
  const [summary, setSummary] = useState<ReelSession | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [advancing, setAdvancing] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [autoAdvance, setAutoAdvance] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const feedRef = useRef<HTMLDivElement>(null);
  const requestInFlight = useRef(false);
  const startInFlight = useRef(false);
  const scrollToNextQuestionRef = useRef(false);
  const advanceTimerRef = useRef<number | null>(null);
  const exitConfirmRef = useRef<HTMLButtonElement>(null);
  const lastItem = items[items.length - 1];
  const challengeMode = mode === 'SURVIVAL' || mode === 'BOSS20';
  const canStart = challengeMode ? categories.length > 0 : selectedCategories.length > 0 && selectedCategories.length <= 10;
  const selectionLabel = useMemo(() => selectedCategories.length === 1 ? '1 categoria selecionada' : `${selectedCategories.length} categorias selecionadas`, [selectedCategories.length]);

  useEffect(() => {
    if (!selectedCategories.length && categories.length) setSelectedCategories([categories[0]]);
  }, [categories, selectedCategories.length]);

  useEffect(() => {
    if (exitDialog) exitConfirmRef.current?.focus();
  }, [exitDialog]);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
      if (event.matches) setAutoAdvance(false);
    };
    preference.addEventListener('change', syncPreference);
    return () => preference.removeEventListener('change', syncPreference);
  }, []);

  useEffect(() => () => {
    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
  }, []);

  const loadNext = useCallback(async (afterAnswer = false) => {
    if (!session || requestInFlight.current || !afterAnswer && lastItem && !lastItem.answer) return;
    requestInFlight.current = true;
    setLoadingNext(true);
    setError('');
    try {
      const response = await apiFetch(`/api/reels/sessions/${session.id}/next`, { method: 'POST' });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar a próxima pergunta.'));
      const result = await response.json() as { session: ReelSession; question: ReelQuestion; weakCategory?: string | null };
      setSession(result.session);
      scrollToNextQuestionRef.current = true;
      setItems(current => [...current.slice(-1), { question: result.question, presentedAt: Date.now(), selectedOptionId: '', weakCategory: result.weakCategory }]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar a próxima pergunta.');
    } finally {
      requestInFlight.current = false;
      setLoadingNext(false);
      setAdvancing(false);
    }
  }, [lastItem, reducedMotion, session]);

  const start = async () => {
    if (!canStart || busy || startInFlight.current) return;
    if (!user) { onRequestLogin(); return; }
    startInFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await apiFetch('/api/reels/sessions', { method: 'POST', body: JSON.stringify({ categories: challengeMode ? categories : selectedCategories, mode }) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível iniciar o modo Reel.'));
      const nextSession = await response.json() as ReelSession;
      setSession(nextSession);
      onSessionActiveChange(true);
      setItems([]);
      setSummary(null);
      setNotice('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível iniciar o modo Reel.');
    } finally {
      startInFlight.current = false;
      setBusy(false);
    }
  };

  useEffect(() => {
    if (session && !items.length && !loadingNext && !error) void loadNext();
  }, [session, items.length, loadingNext, error, loadNext]);

  useLayoutEffect(() => {
    if (!scrollToNextQuestionRef.current || !items.length) return;
    scrollToNextQuestionRef.current = false;
    const cards = feedRef.current?.querySelectorAll<HTMLElement>('.reel-card');
    cards?.[cards.length - 1]?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }, [items, reducedMotion]);

  const setChoice = (questionId: string, optionId: string) => {
    setItems(current => current.map(item => item.question.questionId === questionId && !item.answer ? { ...item, selectedOptionId: optionId } : item));
  };

  const answer = async (item: ReelItem) => {
    if (!session || !item.selectedOptionId || busy || item.answer) return;
    setBusy(true);
    setError('');
    try {
      const timeTaken = Math.min(item.question.time, Math.max(0, Math.floor((Date.now() - item.presentedAt) / 1000)));
      const response = await apiFetch(`/api/reels/sessions/${session.id}/answers`, {
        method: 'POST', body: JSON.stringify({ questionId: item.question.questionId, selectedOptionId: item.selectedOptionId, timeTaken })
      });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível salvar sua resposta.'));
      const result = await response.json() as ReelAnswer;
      setSession(result.session);
      setItems(current => current.map(currentItem => currentItem.question.questionId === item.question.questionId ? { ...currentItem, answer: result } : currentItem));
      if (result.session.status === 'FINISHED') {
        setSummary(result.session);
        onSessionActiveChange(false);
        return;
      }
      if (autoAdvance) {
        setAdvancing(!reducedMotion);
        advanceTimerRef.current = window.setTimeout(() => {
          void loadNext(true);
        }, 1100);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível salvar sua resposta.');
    } finally { setBusy(false); }
  };

  const onFeedScroll = () => {
    const feed = feedRef.current;
    if (!feed || !lastItem?.answer || advancing || loadingNext || requestInFlight.current) return;
    if (feed.scrollHeight - feed.scrollTop - feed.clientHeight < 150) {
      if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
      void loadNext();
    }
  };

  const advanceToNext = () => {
    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = null;
    void loadNext();
  };

  const requestExit = () => {
    if (!session || summary) { onExit(); return; }
    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = null;
    setAdvancing(false);
    setExitDialog(true);
  };

  const finish = async () => {
    if (!session) { onExit(); return; }
    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = null;
    setAdvancing(false);
    setBusy(true);
    setError('');
    try {
      const response = await apiFetch(`/api/reels/sessions/${session.id}/finish`, { method: 'POST' });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível encerrar a sessão. Seus dados ainda estão salvos; tente novamente.'));
      const finalSession = await response.json() as ReelSession;
      setSession(finalSession);
      setSummary(finalSession);
      onSessionActiveChange(false);
      setExitDialog(false);
      feedRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível encerrar a sessão. Tente novamente.');
    } finally { setBusy(false); }
  };

  const startAnother = () => {
    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = null;
    setAdvancing(false);
    setSummary(null);
    setSession(null);
    onSessionActiveChange(false);
    setItems([]);
    setError('');
    setNotice(mode === 'TRYHARD' ? 'Escolha categorias para iniciar outra sessão adaptativa.' : 'Escolha categorias para começar outra sequência.');
  };

  const modeTitle = mode === 'TRYHARD' ? 'TryHard Reel' : mode === 'SURVIVAL' ? 'Modo sobrevivência' : mode === 'BOSS20' ? 'Boss Quiz' : 'Modo Reel';
  const modeIntro = mode === 'TRYHARD' ? 'Errou? O TryHard Reel aumenta a frequência daquela categoria. Conforme você acerta, o reforço diminui e a sequência volta ao equilíbrio.' : mode === 'SURVIVAL' ? 'Você tem 3 vidas. A dificuldade aumenta a cada 5 respostas e a partida termina quando perder a terceira vida.' : mode === 'BOSS20' ? 'Enfrente 20 questões difíceis. Acerte pelo menos 16 para derrotar o chefe.' : 'Escolha os temas que quer praticar. Role para avançar por perguntas novas; seu XP, acertos e combo ficam salvos.';
  return <main id="main-content" tabIndex={-1} className={'reels-shell' + (session && !summary ? ' is-playing' : '') + (mode === 'TRYHARD' ? ' is-tryhard' : '') + (mode === 'SURVIVAL' ? ' is-survival' : '') + (mode === 'BOSS20' ? ' is-boss' : '')}>
    {(!session || summary) && <div className="reel-page-breadcrumb"><Breadcrumbs items={[{ label: 'Biblioteca', onSelect: requestExit }, { label: modeTitle }]} /></div>}

    {error && session && <div className="reel-error" role="alert"><span>{error}</span>{session && !items.length && <button type="button" className="table-action" onClick={() => void loadNext()}>Tentar novamente</button>}</div>}

    {!session && !summary && <section className="reel-setup" aria-labelledby="reel-setup-heading">
      <div className="reel-mode-picker" role="group" aria-label="Escolha o modo de jogo">
        {([['REEL','Reel','Sequência livre'],['TRYHARD','TryHard','Reforce seus erros'],['SURVIVAL','Sobrevivência','3 vidas'],['BOSS20','Boss Quiz','20 difíceis']] as [GameMode,string,string][]).map(([id,label,detail]) => <button key={id} type="button" className={mode===id?'selected':''} aria-pressed={mode===id} onClick={() => onModeChange(id)}><span>{id==='SURVIVAL'?<Heart size={17} aria-hidden="true"/>:id==='BOSS20'?<Trophy size={17} aria-hidden="true"/>:id==='TRYHARD'?<Target size={17} aria-hidden="true"/>:<Flame size={17} aria-hidden="true"/>}</span><strong>{label}</strong><small>{detail}</small></button>)}
      </div>
      <div className="reel-setup__intro"><span className="eyebrow"><Flame size={15} aria-hidden="true" /> {mode === 'TRYHARD' ? 'PRÁTICA ADAPTATIVA' : mode === 'SURVIVAL' ? 'SOBREVIVA AO DESAFIO' : mode === 'BOSS20' ? 'DESAFIO ESPECIAL' : 'SEQUÊNCIA INFINITA'}</span><h1 id="reel-setup-heading">{mode === 'TRYHARD' ? 'Supere seus pontos fracos.' : mode === 'SURVIVAL' ? 'Quantas perguntas você aguenta?' : mode === 'BOSS20' ? 'Derrote o chefe.' : 'Um quiz puxa o próximo.'}</h1><p>{modeIntro}</p></div>
      <form className="reel-category-panel" onSubmit={event => { event.preventDefault(); void start(); }}>
        <div className="reel-panel-heading"><div><h2>{challengeMode?'Todas as matérias':'Escolha as categorias'}</h2><p>{challengeMode?'As perguntas serão sorteadas entre todos os quizzes publicados.':`${selectionLabel} · até 10`}</p></div><CircleHelp size={20} aria-hidden="true" /></div>
        {!categories.length ? <p className="reel-empty">As categorias aparecem quando o backend estiver conectado.</p> : challengeMode ? <div className="reel-game-rules"><span>{mode==='SURVIVAL'?<Heart size={18} aria-hidden="true"/>:<Shield size={18} aria-hidden="true"/>}</span><p>{mode==='SURVIVAL'?'3 vidas · a cada 5 questões, a dificuldade sobe de fácil para médio e depois difícil.':<>20 questões difíceis · pontuação mínima: <strong>16 acertos</strong>.</>}</p></div> : <div className="reel-category-grid" role="group" aria-label="Categorias para a sequência de quizzes">
          {categories.map(category => <label className={selectedCategories.includes(category) ? 'selected' : ''} key={category}>
            <input type="checkbox" checked={selectedCategories.includes(category)} onChange={event => setSelectedCategories(current => event.target.checked ? current.length < 10 ? [...current, category] : current : current.filter(item => item !== category))} />
            <span className="reel-category-check" aria-hidden="true">{selectedCategories.includes(category) && <Check size={14} />}</span><span>{category}</span>
          </label>)}
        </div>}
        <div className="reel-start-row"><p>{user ? `Sua conta: ${user.name}. Cada resposta será registrada no seu histórico.` : 'Entre na sua conta para salvar respostas e receber XP.'}</p><button className="reel-start-btn" type="button" onClick={() => void start()} disabled={!canStart || busy}>{busy ? 'Iniciando…' : !canStart ? categories.length ? 'Selecione uma categoria' : 'Sem matérias disponíveis' : user ? 'Começar sequência' : <><LogIn size={17} aria-hidden="true" /> Entrar e começar</>} {canStart && !busy && <ChevronDown size={17} aria-hidden="true" />}</button></div>
        {!session && error && <p className="reel-setup-error" role="alert">{error}</p>}
      </form>
      {notice && <p className="reel-notice" role="status">{notice}</p>}
    </section>}

    {session && !summary && <>
      {mode==='SURVIVAL' && <div className="reel-challenge-status survival-status" aria-label="Vidas e nível de dificuldade"><div className="reel-lives">{[0,1,2].map(life=><Heart key={life} size={21} fill={life<session.livesRemaining?'currentColor':'none'} aria-hidden="true" />)}<strong>{session.livesRemaining} {session.livesRemaining===1?'vida':'vidas'}</strong></div><span>Nível {session.difficultyStage} · {session.difficultyStage===1?'Fácil':session.difficultyStage===2?'Médio':'Difícil'}</span></div>}
      {mode==='BOSS20' && <div className="reel-challenge-status boss-status" aria-label="Progresso e pontuação do Boss Quiz"><div><strong>Questão {Math.min(20,session.totalQuestions+(lastItem?.answer?0:1))}/20</strong><span>{session.correctCount} acertos · mínimo 16</span></div><div className="boss-progress" role="progressbar" aria-label="Progresso do desafio Boss" aria-valuemin={0} aria-valuemax={20} aria-valuenow={Math.min(20,session.totalQuestions+(lastItem?.answer?0:1))}><span style={{width:`${Math.min(100,(session.totalQuestions+(lastItem?.answer?0:1))*5)}%`}} /></div></div>}
      <div className="reel-feed" ref={feedRef} onScroll={onFeedScroll} aria-label={modeTitle}>
        {notice && <p className="reel-feed-notice" role="status">{notice}</p>}
        {items.map(item => <article className="reel-card" key={item.question.questionId} aria-labelledby={'reel-question-' + item.question.questionId}>
          {mode === 'TRYHARD' && item.weakCategory && (
            <aside className="reel-weak-category-alert" role="alert">
              <span className="reel-weak-icon" aria-hidden="true"><AlertTriangle size={18} /></span>
              <div className="reel-weak-text">
                <strong>TryHard Reel: mais questões de {item.weakCategory}</strong>
                <span>Os erros recentes aumentaram a frequência desta categoria. Conforme você acerta, ela volta gradualmente ao equilíbrio.</span>
              </div>
            </aside>
          )}
          <div className="reel-card__top"><span className="reel-category-badge">{item.question.category}</span><span>{item.question.difficulty}</span><span>{mode==='BOSS20'?`Questão ${Math.min(20,session.totalQuestions+(item.answer?0:1))} de 20`:mode==='SURVIVAL'?`Nível ${session.difficultyStage}`:`Reel ${session.totalQuestions + (item.answer ? 0 : 1)}`}</span></div>
          <div className="reel-card__content"><p className="reel-quiz-title">{item.question.quizTitle}</p><h2 id={'reel-question-' + item.question.questionId}>{item.question.text}</h2>
            <fieldset className="reel-options" disabled={Boolean(item.answer)}>
              <legend className="visually-hidden">Escolha uma resposta para {item.question.text}</legend>
              {item.question.options.map((option,optionIndex) => <label className={item.selectedOptionId===option.id?'selected':''} key={option.id}>
                <input type="radio" name={'reel-'+item.question.questionId} checked={item.selectedOptionId===option.id} onChange={() => setChoice(item.question.questionId,option.id)} />
                <span className="reel-option-letter">{String.fromCharCode(65+optionIndex)}</span><span>{option.text}</span>
                {item.answer?.correctAnswer===option.text && <Check size={18} aria-label="Resposta correta" />}
              </label>)}
            </fieldset>
            {item.answer ? <div className={'reel-feedback '+(item.answer.correct?'correct':'incorrect')} role="status" aria-live="polite">
              <div><strong>{item.answer.correct ? 'Boa! Resposta correta.' : 'Dessa vez não.'}</strong><span>{item.answer.correct ? `+${item.answer.experienceGained} XP · combo ${item.answer.session.currentCombo}x` : `A resposta certa era: ${item.answer.correctAnswer}`}</span></div>
              {item.answer.explanation && <p>{item.answer.explanation}</p>}
            </div> : <div className="reel-card__actions"><button className="reel-answer-btn" type="button" disabled={!item.selectedOptionId || busy} onClick={() => void answer(item)}>{busy ? 'Salvando resposta…' : 'Confirmar resposta'} <Check size={17} aria-hidden="true" /></button><span>Selecione uma alternativa para continuar.</span></div>}
          </div>
          {item.answer && <div className="reel-card__footer"><span><Award size={17} aria-hidden="true" /> +{item.answer.experienceGained} XP salvos</span><span>{autoAdvance ? 'Próxima pergunta chegando…' : 'Leia o feedback e avance quando quiser.'}</span></div>}
        </article>)}
        {loadingNext && <div className="reel-loading" role="status" aria-live="polite"><span className="reel-loading-dot" aria-hidden="true" /><span className="visually-hidden">Carregando a próxima pergunta</span></div>}
        {lastItem?.answer && !loadingNext && !advancing && <div className="reel-next-prompt"><p>Pronto para a próxima?</p><button type="button" className="reel-next-btn" onClick={advanceToNext}>Próximo Reel <ChevronDown size={18} aria-hidden="true" /></button></div>}
      </div>
      <div className="reel-active-exit-wrap"><button className="reel-active-exit" type="button" onClick={requestExit}><X size={17} aria-hidden="true" /> Sair do modo Reel</button></div>
    </>}

    {summary && <section className="reel-summary" aria-labelledby="reel-summary-heading">
      <span className="eyebrow"><Trophy size={16} aria-hidden="true" /> {mode==='BOSS20'?(summary.gameOutcome==='VICTORY'?'CHEFE DERROTADO':summary.gameOutcome==='DEFEAT'?'DESAFIO ENCERRADO':'DESAFIO INTERROMPIDO'):mode==='SURVIVAL'?(summary.gameOutcome==='ELIMINATED'?'ELIMINADO':'SOBREVIVÊNCIA ENCERRADA'):'SESSÃO SALVA'}</span><h1 id="reel-summary-heading">{mode==='BOSS20'?(summary.gameOutcome==='VICTORY'?'Você derrotou o chefe!':summary.gameOutcome==='DEFEAT'?'O chefe resistiu.':'Desafio interrompido'):mode==='SURVIVAL'?(summary.gameOutcome==='ELIMINATED'?'Suas três vidas acabaram.':'Você encerrou a partida.'):'Mandou bem na sequência.'}</h1><p>{mode==='BOSS20'?`${summary.correctCount} de 20 acertos. ${summary.gameOutcome==='VICTORY'?'Você atingiu os 16 acertos necessários para vencer.':'Eram necessários pelo menos 16 acertos para derrotar o chefe.'}`:mode==='SURVIVAL'?`Você respondeu ${summary.totalQuestions} questões e perdeu ${summary.incorrectCount} vidas.`:'Suas respostas e pontos já foram gravados no seu histórico e no perfil.'} Seu resultado foi salvo.</p>
      <div className="reel-summary-grid"><article><strong>{summary.totalExperience} XP</strong><span>XP nesta sessão</span></article><article><strong>{summary.correctCount}</strong><span>acertos</span></article><article><strong>{summary.incorrectCount}</strong><span>erros</span></article><article><strong>{summary.bestCombo}x</strong><span>maior combo</span></article></div>
      <p className="reel-summary-note">Você respondeu {summary.totalQuestions} perguntas em {summary.categories.join(', ')}.</p>
      <div className="reel-summary-actions"><button className="reel-start-btn" type="button" onClick={startAnother}>Jogar outra sequência <Flame size={17} aria-hidden="true" /></button><button className="secondary-btn" type="button" onClick={onExit}>Voltar à biblioteca</button></div>
    </section>}

    {exitDialog && <div className="reel-dialog-backdrop" onKeyDown={event => { if(event.key==='Escape') setExitDialog(false); if(event.key==='Tab'){ const buttons=Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button:not(:disabled)')); if(event.shiftKey&&document.activeElement===buttons[0]){event.preventDefault();buttons[buttons.length-1]?.focus();}else if(!event.shiftKey&&document.activeElement===buttons[buttons.length-1]){event.preventDefault();buttons[0]?.focus();} } }}>
      <section className="reel-exit-dialog" role="alertdialog" aria-modal="true" aria-labelledby="reel-exit-heading" aria-describedby="reel-exit-description">
        <button className="reel-dialog-close" type="button" aria-label="Continuar jogando" onClick={() => setExitDialog(false)}><X size={18} /></button>
        <span className="reel-dialog-icon"><Award size={22} aria-hidden="true" /></span><h2 id="reel-exit-heading">Encerrar esta sequência?</h2>
        <p id="reel-exit-description">{session?.totalExperience ?? 0} XP, {session?.correctCount ?? 0} acertos, {session?.incorrectCount ?? 0} erros e recorde de combo {session?.bestCombo ?? 0}x. Cada resposta já está salva; encerrar também fecha a sessão.</p>
        <div className="reel-dialog-actions"><button className="secondary-btn" type="button" onClick={() => setExitDialog(false)}>Continuar jogando</button><button ref={exitConfirmRef} className="reel-exit-confirm" type="button" disabled={busy} onClick={() => void finish()}>{busy?'Salvando…':'Encerrar e salvar'}</button></div>
      </section>
    </div>}
  </main>;
}
