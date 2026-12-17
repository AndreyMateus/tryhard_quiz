import { useEffect, useState } from 'react';
import { Activity, ArrowLeft, Award, BookOpen, CalendarDays, CheckCircle2, Flag, Flame, Instagram, Link2, LockKeyhole, Medal, Search, Target, Trophy, Twitch, UserRound, Youtube, Zap } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import Breadcrumbs from './Breadcrumbs';
import ForumPosts from './ForumPosts';
import type { ReportTarget } from './ReportDialog';

type Reward = { id: string; name: string; type: 'border' | 'font'; level: number; cssClass: string; equipped: boolean };
type QuizPost = { id: string; title: string; description: string; category: string; difficulty: string; time: number; questionCount: number; coverDataUrl: string | null; authorId: string | null; authorName: string };
type PublicStats = { completedQuizzes: number; questionsAnswered: number; correctAnswers: number; accuracyPercent: number; reelSessions: number; reelCorrect: number; reelExperience: number };
type Achievement = { id: string; title: string; description: string; currentValue: number; goalValue: number; unlocked: boolean };
type MasteredSubject = { subject: string; answered: number; correct: number; masteryPercent: number; mastered: boolean };
type LearningEvolution = { date:string; answers:number; correctAnswers:number; accuracyPercent:number; cumulativeAccuracyPercent:number };
type CompetitiveSession = { id: string; mode: string; status: string; startedAt: string; finishedAt: string | null; totalQuestions: number; correctCount: number; incorrectCount: number; bestCombo: number; totalExperience: number };
type PublicGroupMatch={id:string;matchNumber:number;roomName:string;competitionType:string;finishedAt:string;score:number;correctAnswers:number;incorrectAnswers:number;responseTimeMs:number};
type PublicPlayer = { id: string; name: string; avatarDataUrl: string | null; publicCoverDataUrl: string | null; bio: string; instagramUrl: string; youtubeUrl: string; twitchUrl: string; createdAt: string; bestCombo: number; quizCount: number; progress: { experience: number; level: number; equippedBorder: string; equippedFont: string }; stats: PublicStats; earnedRewards: Reward[]; achievements: Achievement[]; subjects: MasteredSubject[]; learningEvolution:LearningEvolution[]; competitiveHistory: CompetitiveSession[]; groupMatchHistory:PublicGroupMatch[]; quizzes: QuizPost[] };
type ProfileSearchResult={id:string;name:string;avatarDataUrl:string|null};

const dateLabel = (value: string) => {
  const date = new Date(value.replace(' ', 'T') + (value.endsWith('Z') ? '' : 'Z'));
  return Number.isNaN(date.getTime()) ? 'Membro da comunidade' : date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};
const dateTimeLabel = (value: string) => {
  const date = new Date(value.replace(' ', 'T') + (value.endsWith('Z') ? '' : 'Z'));
  return Number.isNaN(date.getTime()) ? 'Data indisponível' : date.toLocaleString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export default function PublicProfile({ userId, onClose, defaultCover, onStartQuiz, currentUserId, onOpenProfile, onReport, onRequestLogin }: { userId: string; onClose: () => void; defaultCover: string; onStartQuiz: (id: string) => void; currentUserId: string | null; onOpenProfile:(id:string)=>void; onReport: (target:ReportTarget)=>void; onRequestLogin:()=>void }) {
  const [player, setPlayer] = useState<PublicPlayer | null>(null);
  const [error, setError] = useState('');
  const [profileQuery,setProfileQuery]=useState('');
  const [profileResults,setProfileResults]=useState<ProfileSearchResult[]>([]);
  const [profileSearchLoading,setProfileSearchLoading]=useState(false);

  useEffect(() => {
    let mounted = true;
    apiFetch('/api/public/users/' + encodeURIComponent(userId)).then(async response => {
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível abrir este perfil.'));
      const result = await response.json() as PublicPlayer;
      if (mounted) setPlayer(result);
    }).catch(reason => { if (mounted) setError(reason instanceof Error ? reason.message : 'Não foi possível abrir este perfil.'); });
    return () => { mounted = false; };
  }, [userId]);

  useEffect(()=>{const query=profileQuery.trim();if(query.length<2){setProfileResults([]);setProfileSearchLoading(false);return;}let active=true;const timer=window.setTimeout(()=>{setProfileSearchLoading(true);apiFetch('/api/public/users/search?q='+encodeURIComponent(query)).then(async response=>{if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível buscar perfis.'));return response.json() as Promise<ProfileSearchResult[]>;}).then(results=>{if(active)setProfileResults(results.filter(result=>result.id!==userId));}).catch(()=>{if(active)setProfileResults([]);}).finally(()=>{if(active)setProfileSearchLoading(false);});},250);return()=>{active=false;window.clearTimeout(timer);};},[profileQuery,userId]);

  if (!player) return <main id="main-content" tabIndex={-1} className="public-profile-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: 'Perfil público' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar à biblioteca</button>
    {error ? <div className="form-error" role="alert">{error}</div> : <p role="status">Carregando perfil público…</p>}
  </main>;

  const borderClass = 'profile-' + (player.progress.equippedBorder || 'border-level-1');
  const fontClass = 'profile-' + (player.progress.equippedFont || 'font-default');
  const socials = [
    { label: 'Instagram', url: player.instagramUrl, Icon: Instagram },
    { label: 'YouTube', url: player.youtubeUrl, Icon: Youtube },
    { label: 'Twitch', url: player.twitchUrl, Icon: Twitch }
  ].filter(item => item.url);
  const completedTracks=player.subjects.filter(subject=>subject.masteryPercent>=85);
  const evolutionPoints=player.learningEvolution.map((point,index)=>({ ...point,x:player.learningEvolution.length<2?400:24+index*752/(player.learningEvolution.length-1),y:184-point.cumulativeAccuracyPercent*1.5 }));
  const evolutionLine=evolutionPoints.map(point=>`${point.x},${point.y}`).join(' ');
  const evolutionDate=(value:string)=>{const date=new Date(`${value}T12:00:00`);return Number.isNaN(date.getTime())?value:date.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'});};

  return <main id="main-content" tabIndex={-1} className="public-profile-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: player.name }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar à biblioteca</button>

    <section className="public-profile-search" role="search" aria-label="Buscar perfis públicos">
      <label htmlFor="public-profile-search-input"><Search size={18} aria-hidden="true"/> Buscar outros perfis</label>
      <input id="public-profile-search-input" type="search" value={profileQuery} onChange={event=>setProfileQuery(event.target.value)} placeholder="Digite o nome de um jogador" autoComplete="off"/>
      {profileQuery.trim().length>=2&&<div className="public-profile-search-results" aria-live="polite">{profileSearchLoading?<span>Buscando perfis…</span>:profileResults.length?profileResults.map(result=><button type="button" key={result.id} onClick={()=>{setProfileQuery('');setProfileResults([]);onOpenProfile(result.id);}}><span className="public-profile-search-avatar">{result.avatarDataUrl?<img src={result.avatarDataUrl} alt=""/>:<UserRound size={17}/>}</span><span>{result.name}</span><ArrowLeft size={15} aria-hidden="true"/></button>):<span>Nenhum outro perfil encontrado.</span>}</div>}
    </section>

    <section className="public-profile-header" aria-labelledby="public-profile-name">
      <div className="public-profile-cover" aria-hidden="true">{player.publicCoverDataUrl && <img src={player.publicCoverDataUrl} alt="" />}</div>
      <div className="public-profile-identity">
        <span className={'public-profile-avatar ' + borderClass}>{player.avatarDataUrl ? <img src={player.avatarDataUrl} alt={'Foto de perfil de ' + player.name} /> : <UserRound size={46} aria-hidden="true" />}</span>
        <div className="public-profile-name-block"><span className="eyebrow">PERFIL DA COMUNIDADE · NÍVEL {player.progress.level}</span><h1 id="public-profile-name" className={fontClass}>{player.name}</h1><p className="public-profile-bio">{player.bio || 'Este jogador ainda não adicionou uma frase ao perfil.'}</p><small><CalendarDays size={14} aria-hidden="true" /> Membro desde {dateLabel(player.createdAt)}</small></div>
        {currentUserId!==player.id&&<button className="secondary-btn public-profile-report-btn" type="button" onClick={()=>onReport({targetType:'PLAYER',targetId:player.id,targetLabel:player.name})}><Flag size={16} aria-hidden="true"/> Denunciar jogador</button>}
      </div>
      <div className="public-profile-socials" aria-label="Redes sociais">
        {socials.length ? socials.map(({ label, url, Icon }) => <a key={label} href={url} target="_blank" rel="noopener noreferrer"><span className="public-social-icon"><Icon size={18} aria-hidden="true" /></span><span>{label}</span></a>) : <span><Link2 size={16} aria-hidden="true" /> Nenhuma rede social adicionada</span>}
      </div>
    </section>

    <section className="public-profile-stats" aria-label="Estatísticas públicas do jogador">
      <article><BookOpen size={20} aria-hidden="true" /><strong>{player.quizCount}</strong><span>Quizzes publicados</span></article>
      <article><CheckCircle2 size={20} aria-hidden="true" /><strong>{player.stats.completedQuizzes}</strong><span>Quizzes concluídos</span></article>
      <article><Target size={20} aria-hidden="true" /><strong>{player.stats.accuracyPercent}%</strong><span>Precisão geral · {player.stats.questionsAnswered} respostas</span></article>
      <article><Flame size={20} aria-hidden="true" /><strong>{player.bestCombo}x</strong><span>Maior combo</span></article>
      <article><span className="public-profile-level-icon">N</span><strong>{player.progress.level}</strong><span>Nível</span></article>
      <article><span className="public-profile-xp-icon">XP</span><strong>{player.progress.experience.toLocaleString('pt-BR')}</strong><span>Experiência</span></article>
    </section>

    <section className="public-profile-group-matches" aria-labelledby="public-group-matches-heading">
      <div className="public-profile-section-heading"><div><p className="eyebrow">SALAS DE APRENDIZAGEM</p><h2 id="public-group-matches-heading">Partidas em grupo</h2></div><span>{player.groupMatchHistory.length} partidas</span></div>
      {player.groupMatchHistory.length?<ol className="public-group-match-list">{player.groupMatchHistory.map(match=><li key={match.id}><span className="public-group-match-icon"><Trophy size={17} aria-hidden="true"/></span><div><strong>Partida {match.matchNumber} · {match.roomName}</strong><small>{dateTimeLabel(match.finishedAt)} · {match.competitionType==='FREE_FOR_ALL'?'Todos x Todos':match.competitionType==='DUEL'?'Duelo':match.competitionType==='TEAMS'?'Equipes':'Cooperativo'}</small><small>{match.correctAnswers} acertos · {match.incorrectAnswers} erros · {(match.responseTimeMs/1000).toFixed(1).replace('.',',')} s de resposta</small></div><b>{match.score} pts</b></li>)}</ol>:<p className="public-profile-empty">Os resultados das salas de aprendizagem aparecerão aqui após suas partidas.</p>}
    </section>

    <section className="public-profile-achievements" aria-labelledby="public-achievements-heading">
      <div className="public-profile-section-heading"><div><p className="eyebrow">MARCOS DE APRENDIZAGEM E COMPETIÇÃO</p><h2 id="public-achievements-heading">Conquistas</h2></div><span>{player.achievements.filter(item => item.unlocked).length}/{player.achievements.length} desbloqueadas</span></div>
      <div className="public-achievement-grid">{player.achievements.map(achievement => <article className={'public-achievement ' + (achievement.unlocked ? 'unlocked' : '')} key={achievement.id}>
        <span className="public-achievement-icon">{achievement.unlocked ? <Award size={20} aria-hidden="true" /> : <LockKeyhole size={18} aria-hidden="true" />}</span><div className="public-achievement-copy"><strong>{achievement.title}</strong><small>{achievement.description}</small><div className="public-achievement-track" role="progressbar" aria-label={`Progresso: ${achievement.title}`} aria-valuemin={0} aria-valuemax={achievement.goalValue} aria-valuenow={Math.min(achievement.currentValue,achievement.goalValue)}><span style={{ width: `${Math.min(100,Math.round(achievement.currentValue/achievement.goalValue*100))}%` }} /></div><small>{achievement.unlocked ? 'Conquistada' : `${Math.min(achievement.currentValue,achievement.goalValue)} de ${achievement.goalValue}`}</small></div>
      </article>)}</div>
    </section>

    <section className="public-profile-forum" aria-labelledby="public-forum-heading"><div className="public-profile-section-heading"><div><p className="eyebrow">CONVERSAS DA COMUNIDADE</p><h2 id="public-forum-heading">Postagens de {player.name}</h2></div><span>Fórum</span></div><ForumPosts userId={player.id} currentUserId={currentUserId} canCreate={currentUserId===player.id} onOpenProfile={onOpenProfile} onReport={onReport} onRequestLogin={onRequestLogin}/></section>

    <section className="public-profile-subjects" aria-labelledby="public-subjects-heading">
      <div className="public-profile-section-heading"><div><p className="eyebrow">DESEMPENHO POR MATÉRIA</p><h2 id="public-subjects-heading">Matérias dominadas</h2></div><span>{player.subjects.filter(subject => subject.mastered).length} dominadas</span></div>
      {player.subjects.length ? <div className="public-subject-list">{player.subjects.map(subject => <article className="public-subject" key={subject.subject}>
        <div className="public-subject-heading"><strong>{subject.subject}</strong><span className={subject.mastered ? 'mastered' : ''}>{subject.mastered ? <><Medal size={15} aria-hidden="true" /> Dominada</> : `${subject.masteryPercent}%`}</span></div><div className="public-subject-track" role="progressbar" aria-label={`Precisão em ${subject.subject}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={subject.masteryPercent}><span style={{ width: `${subject.masteryPercent}%` }} /></div><small>{subject.correct} acertos em {subject.answered} respostas · {subject.masteryPercent}% de precisão</small>
      </article>)}</div> : <p className="public-profile-empty">As matérias praticadas aparecerão aqui quando houver respostas registradas.</p>}
      <p className="public-profile-note">Uma matéria é marcada como dominada com pelo menos 80% de precisão em 5 respostas.</p>
    </section>

    <section className="public-profile-portfolio" aria-labelledby="public-portfolio-heading">
      <div className="public-profile-section-heading"><div><p className="eyebrow">PORTFÓLIO DE COMPETÊNCIAS</p><h2 id="public-portfolio-heading">Aprendizagem em destaque</h2></div><span>{completedTracks.length} trilha{completedTracks.length===1?'':'s'} concluída{completedTracks.length===1?'':'s'}</span></div>
      <div className="public-portfolio-grid"><article className="public-portfolio-tracks"><header><div><BookOpen size={18} aria-hidden="true"/><div><h3>Trilhas de aprendizagem concluídas</h3><p>Uma trilha por matéria é concluída ao atingir 85% de domínio.</p></div></div><strong>{completedTracks.length}</strong></header>
        {completedTracks.length?<div className="public-portfolio-track-list">{completedTracks.map(subject=><article key={subject.subject}><span className="public-portfolio-check"><CheckCircle2 size={17} aria-hidden="true"/></span><div><strong>{subject.subject}</strong><small>{subject.answered} respostas analisadas · especialista</small></div><b>{subject.masteryPercent}%</b></article>)}</div>:<p className="public-profile-empty">As trilhas concluídas aparecerão quando o jogador alcançar 85% de domínio em uma matéria.</p>}
      </article><article className="public-portfolio-evolution"><header><div><Activity size={18} aria-hidden="true"/><div><h3>Evolução de aprendizagem</h3><p>Precisão acumulada por dia de prática concluída</p></div></div><strong>{player.learningEvolution[player.learningEvolution.length-1]?.cumulativeAccuracyPercent??player.stats.accuracyPercent}%</strong></header>
        {evolutionPoints.length?<><svg className="public-portfolio-chart" viewBox="0 0 800 225" role="img" aria-label="Gráfico da evolução da precisão acumulada nas atividades de aprendizagem"><line x1="24" y1="34" x2="776" y2="34"/><line x1="24" y1="109" x2="776" y2="109"/><line x1="24" y1="184" x2="776" y2="184"/><text x="0" y="38">100%</text><text x="5" y="113">50%</text><text x="12" y="188">0%</text>{evolutionPoints.length>1&&<polyline points={evolutionLine} />}{evolutionPoints.map(point=><circle key={point.date} cx={point.x} cy={point.y} r="5"><title>{evolutionDate(point.date)} · {point.cumulativeAccuracyPercent}% acumulado · {point.accuracyPercent}% no dia · {point.answers} respostas</title></circle>)}<text x="24" y="216">{evolutionDate(evolutionPoints[0].date)}</text><text x="776" y="216" textAnchor="end">{evolutionDate(evolutionPoints[evolutionPoints.length-1].date)}</text></svg><div className="public-portfolio-chart-legend"><span><i/> Precisão acumulada</span><small>{player.learningEvolution.length} dias com atividade · quizzes e Reel</small></div></>:<p className="public-profile-empty">A evolução aparecerá após a conclusão de atividades em quizzes ou no modo Reel.</p>}
      </article></div>
    </section>

    <section className="public-profile-competitive" aria-labelledby="public-competitive-heading">
      <div className="public-profile-section-heading"><div><p className="eyebrow">MODO REEL</p><h2 id="public-competitive-heading">Histórico competitivo</h2></div><span>{player.stats.reelSessions} sessões</span></div>
      <div className="public-competitive-summary"><article><Flame size={17} aria-hidden="true" /><strong>{player.bestCombo}x</strong><small>recorde de combo</small></article><article><CheckCircle2 size={17} aria-hidden="true" /><strong>{player.stats.reelCorrect}</strong><small>acertos no Reel</small></article><article><Zap size={17} aria-hidden="true" /><strong>{player.stats.reelExperience.toLocaleString('pt-BR')} XP</strong><small>XP no Reel</small></article></div>
      {player.competitiveHistory.length ? <ol className="public-competitive-list">{player.competitiveHistory.map(session => <li key={session.id}><span className="public-competitive-icon"><Trophy size={17} aria-hidden="true" /></span><div className="public-competitive-main"><strong>{session.mode === 'TRYHARD' ? 'TryHard Reel' : 'Reel'} · combo {session.bestCombo}x</strong><small>{dateTimeLabel(session.startedAt)} · {session.totalQuestions} respostas · {session.correctCount} acertos · {session.incorrectCount} erros</small></div><span className={'public-competitive-xp ' + (session.status === 'FINISHED' ? 'finished' : '')}>+{session.totalExperience} XP</span></li>)}</ol> : <p className="public-profile-empty">As sessões de Reel aparecerão aqui quando o jogador competir.</p>}
    </section>

    <section className="public-profile-rewards" aria-labelledby="public-rewards-heading">
      <div className="public-profile-section-heading"><div><p className="eyebrow">PERSONALIZAÇÃO</p><h2 id="public-rewards-heading">Recompensas conquistadas</h2></div><span>{player.earnedRewards.length} desbloqueadas</span></div>
      {player.earnedRewards.length ? <div className="public-reward-list">{player.earnedRewards.map(reward => <article className={'public-reward ' + (reward.equipped ? 'equipped' : '')} key={reward.id}>
        <span className="public-reward-swatch"><i className={reward.cssClass} aria-hidden="true">Aa</i></span><span><strong>{reward.name}</strong><small>{reward.level ? `Nível ${reward.level}` : reward.type === 'border' ? 'Borda' : 'Fonte'}{reward.equipped ? ' · Equipada' : ''}</small></span>
      </article>)}</div> : <p className="public-profile-empty">As recompensas desbloqueadas aparecerão aqui.</p>}
    </section>

    <section className="public-profile-quizzes" aria-labelledby="public-quizzes-heading">
      <div className="public-profile-section-heading"><div><p className="eyebrow">CONTEÚDO DO AUTOR</p><h2 id="public-quizzes-heading">Quizzes criados por {player.name}</h2></div><span>{player.quizzes.length} publicados</span></div>
      {player.quizzes.length ? <div className="public-quiz-grid">{player.quizzes.map(quiz => <article className="public-quiz-card" key={quiz.id}>
        <img src={quiz.coverDataUrl || defaultCover} alt={'Capa do quiz ' + quiz.title} loading="lazy" />
        <div><small>{quiz.category} · {quiz.difficulty}</small><h3>{quiz.title}</h3><p>{quiz.description}</p><footer><span>{quiz.questionCount} perguntas · {quiz.time}s por pergunta</span><button type="button" className="primary-btn" onClick={() => onStartQuiz(quiz.id)}>Jogar</button></footer></div>
      </article>)}</div> : <p className="public-profile-empty">Este autor ainda não publicou quizzes.</p>}
    </section>
  </main>;
}
