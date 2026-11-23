import { CSSProperties, MouseEvent, useEffect, useState } from 'react';
import { Archive, Crown, Flag, Flame, Medal, RefreshCw, Trophy, UserRound } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import Breadcrumbs from './Breadcrumbs';

type Player = { rank: number; userId: string; playerName: string; avatarDataUrl: string | null; bestCombo: number; reelSessions: number; lastPlayedAt: string; equippedBorder: string; equippedFont: string };
type Season = { id:string; seasonNumber:number; startAt:string|null; endAt:string|null; active:boolean; playerCount:number };

const formatDate = (value: string) => {
  const normalized = value.includes('T') ? value : value.replace(' ', 'T') + 'Z';
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('pt-BR');
};

export default function Leaderboard({ onClose, currentUserId, isAdmin=false, onOpenProfile, onReportPlayer }: { onClose: () => void; currentUserId: string | null; isAdmin?: boolean; onOpenProfile: (id: string) => void; onReportPlayer: (id: string, name: string) => void }) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [seasons,setSeasons]=useState<Season[]>([]);
  const [selectedSeasonId,setSelectedSeasonId]=useState('CURRENT');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [seasonActionBusy, setSeasonActionBusy] = useState(false);
  const [seasonMessage, setSeasonMessage] = useState('');
  const [playerMenu, setPlayerMenu] = useState<{ player: Player; x: number; y: number } | null>(null);

  const load = async (seasonId=selectedSeasonId) => {
    setLoading(true);
    setError('');
    try {
      const [seasonResponse,response] = await Promise.all([apiFetch('/api/leaderboard/seasons'),apiFetch('/api/leaderboard/combos'+(seasonId==='CURRENT'?'':'?seasonId='+encodeURIComponent(seasonId)))]);
      if (!seasonResponse.ok) throw new Error(await responseMessage(seasonResponse,'Não foi possível carregar o histórico de temporadas.'));
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar o ranking.'));
      const availableSeasons=await seasonResponse.json() as Season[];
      setSeasons(availableSeasons);setSelectedSeasonId(seasonId);setPlayers(await response.json() as Player[]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o ranking.');
    } finally {
      setLoading(false);
    }
  };

  const startNextSeason = async () => {
    if (!isAdmin || seasonActionBusy) return;
    if (!window.confirm('Encerrar a temporada atual e iniciar a próxima? O resultado atual será arquivado permanentemente e continuará disponível no histórico.')) return;
    setSeasonActionBusy(true); setError(''); setSeasonMessage('');
    try {
      const response=await apiFetch('/api/admin/rankings/reset',{method:'POST',body:JSON.stringify({ranking:'players'})});
      if(!response.ok) throw new Error(await responseMessage(response,'Não foi possível iniciar a próxima temporada.'));
      const result=await response.json() as {message:string};
      setSeasonMessage(result.message);
      await load('CURRENT');
    } catch(reason) {
      setError(reason instanceof Error?reason.message:'Não foi possível iniciar a próxima temporada.');
    } finally { setSeasonActionBusy(false); }
  };

  useEffect(() => { void load('CURRENT'); }, []);

  useEffect(() => {
    if (!playerMenu) return;
    const closeMenu = (event: PointerEvent) => { if (!(event.target instanceof Element) || !event.target.closest('.leaderboard-context-menu')) setPlayerMenu(null); };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setPlayerMenu(null); };
    window.addEventListener('pointerdown', closeMenu);
    window.addEventListener('keydown', onKeyDown);
    return () => { window.removeEventListener('pointerdown', closeMenu); window.removeEventListener('keydown', onKeyDown); };
  }, [playerMenu]);

  const podium = players.slice(0, 3);
  const podiumSlots = [podium[1], podium[0], podium[2]];
  const cosmeticClasses = (player: Player) => `profile-${player.equippedBorder || 'border-level-1'} profile-${player.equippedFont || 'font-default'}`;
  const playerAvatar = (player: Player, size: 'small' | 'large' = 'small') => <span className={`leaderboard-avatar leaderboard-avatar-${size} ${cosmeticClasses(player)}`}>
    {player.avatarDataUrl ? <img src={player.avatarDataUrl} alt={`Foto de perfil de ${player.playerName}`} loading="lazy" /> : <UserRound size={size === 'large' ? 26 : 19} aria-hidden="true" />}
  </span>;
  const openPlayerMenu = (event: MouseEvent<HTMLElement>, player: Player) => {
    event.preventDefault();
    setPlayerMenu({ player, x: Math.max(8, Math.min(event.clientX, window.innerWidth - 232)), y: Math.max(8, Math.min(event.clientY, window.innerHeight - 112)) });
  };
  const playerMenuStyle = playerMenu ? ({ left: playerMenu.x, top: playerMenu.y } as CSSProperties) : undefined;
  const selectedSeason=seasons.find(season=>season.id===selectedSeasonId);
  const seasonPeriod=selectedSeason?(selectedSeason.startAt?formatDate(selectedSeason.startAt):'Desde o início')+(selectedSeason.endAt?' – '+formatDate(selectedSeason.endAt):''):'—';

  return <main id="main-content" tabIndex={-1} className="leaderboard-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: 'Top 100 de combos' }]} />
    <header className="leaderboard-heading">
      <span className="leaderboard-mark" aria-hidden="true"><Trophy size={23} /></span>
      <p className="eyebrow">MODO REEL · RECORDE PESSOAL</p>
      <h1>Quem mantém a sequência?</h1>
      <p>{selectedSeason?.active?'Os 100 maiores combos da temporada atual.':'Classificação histórica preservada ao final da temporada.'} O ranking considera o melhor combo de cada pessoa no período.</p>
    </header>

    <section className="leaderboard-season-toolbar" aria-label="Selecionar temporada do ranking"><div><label htmlFor="leaderboard-season-select">Temporada</label><select id="leaderboard-season-select" value={selectedSeasonId} onChange={event=>void load(event.target.value)} disabled={loading}>{seasons.map(season=><option key={season.id} value={season.id}>{season.active?`Temporada atual · ${season.seasonNumber}`:`Temporada ${season.seasonNumber}`} · {season.playerCount} jogador{season.playerCount===1?'':'es'}</option>)}</select></div><span className={selectedSeason?.active?'is-current':''}>{selectedSeason?.active?'Em andamento':'Histórico permanente'} · {seasonPeriod}</span></section>

    {isAdmin&&<section className="leaderboard-season-admin" aria-labelledby="leaderboard-season-admin-title"><div><span className="leaderboard-season-admin-icon"><Archive size={17} aria-hidden="true"/></span><div><h2 id="leaderboard-season-admin-title">Gerenciar temporadas</h2><p>Ao iniciar uma nova temporada, o Top 100 atual fica arquivado e consultável no histórico acima.</p></div></div><button className="secondary-btn" type="button" disabled={seasonActionBusy} onClick={()=>void startNextSeason()}>{seasonActionBusy?'Arquivando…':'Encerrar temporada e iniciar próxima'}</button></section>}
    {seasonMessage&&<p className="leaderboard-season-message" role="status">{seasonMessage}</p>}

    {error && <div className="leaderboard-error" role="alert"><span>{error}</span><button className="secondary-btn" type="button" onClick={() => void load()}><RefreshCw size={16} aria-hidden="true" /> Tentar novamente</button></div>}
    {loading && <p className="leaderboard-state" role="status">Carregando os melhores combos…</p>}
    {!loading && !error && players.length === 0 && <section className="leaderboard-empty"><span aria-hidden="true"><Flame size={25} /></span><h2>{selectedSeason?.active?'O primeiro recorde pode ser seu.':'Esta temporada não teve jogadores no Top 100.'}</h2><p>{selectedSeason?.active?'Jogue no modo Reel para registrar seu combo e aparecer no ranking.':'Selecione outra temporada para consultar seu histórico.'}</p><button className="leaderboard-empty-action" type="button" onClick={onClose}>Voltar à biblioteca</button></section>}
    {!loading && players.length > 0 && <>
      <section className="leaderboard-podium" aria-label="Os três maiores combos">
        {podiumSlots.map((player, slot) => player ? <article className={`leaderboard-podium-card place-${player.rank}`} key={player.rank} onContextMenu={event => openPlayerMenu(event, player)}>
          <span className="leaderboard-podium-rank" aria-label={`Posição ${player.rank}`}>{player.rank === 1 ? <Crown size={21} aria-hidden="true" /> : <Medal size={20} aria-hidden="true" />}</span>
          {playerAvatar(player, 'large')}<strong className={`leaderboard-player-name ${cosmeticClasses(player)}`}>{player.playerName}</strong><span className="leaderboard-podium-combo"><Flame size={19} aria-hidden="true" /> {player.bestCombo}x</span>
          <small>{player.rank === 1 ? (selectedSeason?.active?'Líder atual':'Campeão da temporada') : `${player.reelSessions} sessões`}</small>
        </article> : <div className={`leaderboard-podium-placeholder podium-slot-${slot}`} key={`empty-${slot}`} aria-hidden="true" />)}
      </section>
      <section className="leaderboard-table-section" aria-labelledby="leaderboard-table-heading">
        <div className="leaderboard-table-title"><div><p className="eyebrow">{selectedSeason?.active?'PLACAR ATUAL':'TEMPORADA '+selectedSeason?.seasonNumber}</p><h2 id="leaderboard-table-heading">Top {players.length} jogadores</h2></div><span>{players.length} recordes · {seasonPeriod}</span></div>
        <div className="leaderboard-table-wrap"><table><thead><tr><th scope="col">Posição</th><th scope="col">Jogador</th><th scope="col">Maior combo</th><th scope="col">Sessões Reel</th><th scope="col">Última atividade</th></tr></thead><tbody>
          {players.map(player => <tr key={player.rank} className={player.rank <= 3 ? `top-player top-player-${player.rank}` : undefined} onContextMenu={event => openPlayerMenu(event, player)}>
            <th scope="row"><span className="leaderboard-rank-number">{player.rank <= 3 && <Trophy size={14} aria-hidden="true" />}{player.rank}</span></th>
            <td><span className="leaderboard-player-cell">{playerAvatar(player)}<strong className={`leaderboard-player-name ${cosmeticClasses(player)}`}>{player.playerName}</strong>{player.rank <= 3 && <span className="leaderboard-champion-tag">TOP 3</span>}</span></td>
            <td><span className="leaderboard-combo-value"><Flame size={16} aria-hidden="true" /> {player.bestCombo}x</span></td>
            <td>{player.reelSessions}</td><td>{formatDate(player.lastPlayedAt)}</td>
          </tr>)}
        </tbody></table></div>
        <p className="leaderboard-footnote">O quadro mostra recordes de contas e não exibe e-mail ou dados de contato.</p>
      </section>
    </>}
    {playerMenu && <div className="leaderboard-context-menu quiz-context-menu" role="menu" aria-label={`Opções para ${playerMenu.player.playerName}`} style={playerMenuStyle} onContextMenu={event => event.preventDefault()}>
      <button type="button" role="menuitem" onClick={() => { const id = playerMenu.player.userId; setPlayerMenu(null); onOpenProfile(id); }}><UserRound size={16} aria-hidden="true" /> Ver perfil</button>
      {currentUserId !== playerMenu.player.userId && <button type="button" role="menuitem" className="danger" onClick={() => { const { userId, playerName } = playerMenu.player; setPlayerMenu(null); onReportPlayer(userId, playerName); }}><Flag size={16} aria-hidden="true" /> Denunciar jogador</button>}
    </div>}
  </main>;
}
