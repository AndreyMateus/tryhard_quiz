import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCheck, ExternalLink, FileText, Flag, Search, ShieldCheck, UserRound, XCircle } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import Breadcrumbs from './Breadcrumbs';
import AdminInfoTooltip from './AdminInfoTooltip';

type Status = 'OPEN' | 'RESOLVED' | 'DISMISSED' | 'ALL';
type TargetType = 'QUIZ' | 'PLAYER' | 'POST' | 'ALL';
type Report = { id: string; targetType: 'QUIZ' | 'PLAYER' | 'POST'; targetId: string; targetLabel: string; targetContent: string | null; targetAuthorId: string | null; targetAuthorName: string | null; reporterId: string | null; reporterName: string | null; reason: string; details: string; status: 'OPEN' | 'RESOLVED' | 'DISMISSED'; createdAt: string; reviewerName: string | null; reviewedAt: string | null; resolutionNote: string };
type Page = { items: Report[]; page: number; size: number; totalElements: number; totalPages: number };
type Summary = { total: number; open: number; resolved: number; dismissed: number };
const reasonNames: Record<string,string> = { INAPPROPRIATE:'Conteúdo impróprio', INCORRECT:'Informação incorreta', SPAM:'Spam ou propaganda', HARASSMENT:'Assédio ou abuso', IMPERSONATION:'Falsidade ou impersonação', OTHER:'Outro motivo' };
const statusNames: Record<Report['status'],string> = { OPEN:'Em análise', RESOLVED:'Resolvida', DISMISSED:'Descartada' };
const dateLabel = (value: string) => { const date=new Date(value.replace(' ','T')+(value.endsWith('Z')?'':'Z')); return Number.isNaN(date.getTime())?'—':date.toLocaleString('pt-BR'); };

export default function AdminReports({ onClose, onOpenPlayer, onEditQuiz }: { onClose: () => void; onOpenPlayer: (id: string) => void; onEditQuiz: (id: string) => void }) {
  const [status, setStatus] = useState<Status>('OPEN');
  const [type, setType] = useState<TargetType>('ALL');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [pageIndex, setPageIndex] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [summary, setSummary] = useState<Summary>({ total:0,open:0,resolved:0,dismissed:0 });
  const [notes, setNotes] = useState<Record<string,string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ status, type, page:String(pageIndex), size:'50', search:appliedSearch });
      const [reportsResponse, summaryResponse] = await Promise.all([apiFetch('/api/admin/reports?'+params),apiFetch('/api/admin/reports/summary')]);
      if(!reportsResponse.ok) throw new Error(await responseMessage(reportsResponse,'Não foi possível carregar as denúncias.'));
      if(!summaryResponse.ok) throw new Error(await responseMessage(summaryResponse,'Não foi possível carregar o resumo de denúncias.'));
      setPage(await reportsResponse.json() as Page); setSummary(await summaryResponse.json() as Summary);
    } catch(reason) { setError(reason instanceof Error?reason.message:'Não foi possível carregar as denúncias.'); }
    finally { setLoading(false); }
  };
  useEffect(()=>{void load();},[status,type,appliedSearch,pageIndex]);

  const review = async (report: Report, nextStatus: 'RESOLVED'|'DISMISSED') => {
    setBusyId(report.id); setError(''); setMessage('');
    try {
      const response=await apiFetch('/api/admin/reports/'+encodeURIComponent(report.id),{method:'PATCH',body:JSON.stringify({status:nextStatus,resolutionNote:notes[report.id]??''})});
      if(!response.ok) throw new Error(await responseMessage(response,'Não foi possível atualizar a denúncia.'));
      setMessage(nextStatus==='RESOLVED'?'Denúncia marcada como resolvida.':'Denúncia descartada.');
      await load();
    } catch(reason) { setError(reason instanceof Error?reason.message:'Não foi possível atualizar a denúncia.'); }
    finally { setBusyId(''); }
  };

  return <main id="main-content" tabIndex={-1} className="admin-reports-page">
    <Breadcrumbs items={[{label:'Painel administrativo',onSelect:onClose},{label:'Denúncias'}]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar ao painel administrativo</button>
    <header className="admin-reports-heading"><div><span className="eyebrow"><ShieldCheck size={16} aria-hidden="true" /> MODERAÇÃO DA COMUNIDADE</span><h1>Denúncias<AdminInfoTooltip text="Cada denúncia é um relato enviado por um jogador sobre um quiz, perfil ou postagem. A decisão administrativa fica registrada para consulta." /></h1><p>Analise relatos sobre quizzes, perfis e postagens do fórum, registre a decisão e mantenha a comunidade segura.</p></div></header>
    <section className="report-summary-grid" aria-label="Resumo de denúncias">
      <article><strong>{summary.open}</strong><span>Abertas<AdminInfoTooltip text="Denúncias que ainda aguardam análise de um administrador." /></span></article><article><strong>{summary.resolved}</strong><span>Resolvidas<AdminInfoTooltip text="Denúncias analisadas e marcadas como resolvidas." /></span></article><article><strong>{summary.dismissed}</strong><span>Descartadas<AdminInfoTooltip text="Denúncias analisadas e consideradas improcedentes ou sem ação necessária." /></span></article><article><strong>{summary.total}</strong><span>Total recebido<AdminInfoTooltip text="Todas as denúncias registradas, independentemente do estado atual." /></span></article>
    </section>
    <form className="report-filters" onSubmit={event=>{event.preventDefault();setAppliedSearch(search.trim());}}>
      <label htmlFor="report-status-filter">Situação<AdminInfoTooltip text="Filtra a fila por denúncias em análise, resolvidas, descartadas ou por todos os estados." /><select id="report-status-filter" value={status} onChange={event=>{setPageIndex(0);setStatus(event.target.value as Status);}}><option value="OPEN">Em análise</option><option value="ALL">Todas</option><option value="RESOLVED">Resolvidas</option><option value="DISMISSED">Descartadas</option></select></label>
      <label htmlFor="report-type-filter">Tipo<AdminInfoTooltip text="Filtra pelo conteúdo denunciado: quiz, perfil de jogador ou postagem do fórum." /><select id="report-type-filter" value={type} onChange={event=>{setPageIndex(0);setType(event.target.value as TargetType);}}><option value="ALL">Todos</option><option value="QUIZ">Quizzes</option><option value="PLAYER">Jogadores</option><option value="POST">Postagens do fórum</option></select></label>
      <label className="report-search" htmlFor="report-search"><span>Buscar</span><div><Search size={16} aria-hidden="true"/><input id="report-search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Nome, motivo ou detalhes" /></div></label>
      <button type="submit" className="primary-btn" onClick={()=>setPageIndex(0)}>Aplicar busca</button>
    </form>
    {error&&<div className="form-error" role="alert">{error}</div>}{message&&<div className="form-success" role="status">{message}</div>}
    {loading?<p role="status">Carregando denúncias…</p>:!page?.items.length?<section className="reports-empty"><Flag size={26} aria-hidden="true"/><h2>Nenhuma denúncia nesta lista</h2><p>{status==='OPEN'?'Não há denúncias abertas para analisar.':'Altere os filtros para consultar outros registros.'}</p></section>:
      <section className="report-list" aria-label={`${page.totalElements} denúncias encontradas`}>
        <p className="report-results-count">{page.totalElements} {page.totalElements===1?'denúncia encontrada':'denúncias encontradas'}{appliedSearch?` para “${appliedSearch}”`:''}</p>
        {page.items.map(report=><article className={`report-card report-${report.status.toLowerCase()}`} key={report.id}>
          <header><div><span className={`report-status-pill ${report.status.toLowerCase()}`}>{statusNames[report.status]}</span><span className="report-type-pill">{report.targetType==='QUIZ'?'Quiz':report.targetType==='POST'?'Postagem':'Jogador'}</span><time>{dateLabel(report.createdAt)}</time></div><strong>{reasonNames[report.reason]??report.reason}</strong></header>
          <div className="report-target"><div><small>Alvo da denúncia</small><h2>{report.targetLabel}</h2>{(report.targetType==='QUIZ'||report.targetType==='POST')&&<p>Autor: {report.targetAuthorName??'Conta removida'}</p>}</div><div className="report-target-actions">{report.targetType==='PLAYER'?<button className="table-action" type="button" onClick={()=>onOpenPlayer(report.targetId)}><UserRound size={15} aria-hidden="true"/> Ver perfil</button>:report.targetType==='QUIZ'?<button className="table-action" type="button" onClick={()=>onEditQuiz(report.targetId)}><FileText size={15} aria-hidden="true"/> Abrir quiz</button>:report.targetAuthorId&&<button className="table-action" type="button" onClick={()=>onOpenPlayer(report.targetAuthorId!)}><ExternalLink size={15} aria-hidden="true"/> Ver perfil do autor</button>}{report.targetType==='QUIZ'&&report.targetAuthorId&&<button className="table-action" type="button" onClick={()=>onOpenPlayer(report.targetAuthorId!)}><ExternalLink size={15} aria-hidden="true"/> Ver autor</button>}</div></div>
          {report.targetType==='POST'&&<div className="report-post-content"><small>Conteúdo denunciado</small><p>{report.targetContent||report.details||'A postagem não está mais disponível.'}</p></div>}
          <p className="report-reporter">Enviada por <strong>{report.reporterName??'Conta removida'}</strong></p>
          <div className="report-details"><small>Relato</small><p>{report.details||'Nenhum detalhe adicional informado.'}</p></div>
          {report.status==='OPEN'?<><label className="report-resolution-label" htmlFor={`report-note-${report.id}`}>Nota da análise <span>(opcional)</span><textarea id={`report-note-${report.id}`} maxLength={1000} rows={2} value={notes[report.id]??''} onChange={event=>setNotes(current=>({...current,[report.id]:event.target.value}))} placeholder="Registre brevemente a decisão tomada." /></label><div className="report-review-actions"><button className="secondary-btn report-dismiss-btn" type="button" disabled={busyId===report.id} onClick={()=>void review(report,'DISMISSED')}><XCircle size={16} aria-hidden="true"/> {busyId===report.id?'Salvando…':'Descartar denúncia'}</button><button className="primary-btn" type="button" disabled={busyId===report.id} onClick={()=>void review(report,'RESOLVED')}><CheckCheck size={16} aria-hidden="true"/> Marcar resolvida</button></div></>:<footer className="report-reviewed">{report.status==='RESOLVED'?'Resolvida':'Descartada'} por {report.reviewerName??'admin'} · {dateLabel(report.reviewedAt??report.createdAt)}{report.resolutionNote&&<p>{report.resolutionNote}</p>}</footer>}
        </article>)}
        {page.totalPages>1&&<nav className="reports-pagination" aria-label="Paginação das denúncias"><span>Página {page.page+1} de {page.totalPages} · {page.totalElements} registros</span><div><button className="table-action" type="button" disabled={page.page===0||loading} onClick={()=>setPageIndex(value=>Math.max(0,value-1))}>Anterior</button><button className="table-action" type="button" disabled={page.page+1>=page.totalPages||loading} onClick={()=>setPageIndex(value=>value+1)}>Próxima</button></div></nav>}
      </section>}
  </main>;
}
