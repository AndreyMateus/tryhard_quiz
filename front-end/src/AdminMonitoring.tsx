import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, Clock3, Cpu, Database, HeartPulse, RefreshCw, Server, Users } from 'lucide-react';
import { apiFetch, responseMessage } from './api';

type Snapshot = { status:string; available:boolean; uptimeSeconds:number; requestCount:number; httpErrors:number; averageResponseMs:number; errorRatePercent:number; backendExceptions:number; heapUsedBytes:number; heapMaxBytes:number; activeSessions:number; activeSessionWindow:string; sampledAt:string };

const bytes=(value:number)=>{if(value<=0)return '—';const units=['B','KB','MB','GB'];let amount=value,index=0;while(amount>=1024&&index<units.length-1){amount/=1024;index++;}return `${amount.toLocaleString('pt-BR',{maximumFractionDigits:1})} ${units[index]}`;};
const duration=(seconds:number)=>{const days=Math.floor(seconds/86400),hours=Math.floor(seconds%86400/3600),minutes=Math.floor(seconds%3600/60);return days?`${days}d ${hours}h`:hours?`${hours}h ${minutes}min`:`${minutes} min`};

export default function AdminMonitoring() {
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const refresh=useCallback(async()=>{
    try {const response=await apiFetch('/api/admin/monitoring');if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível consultar a saúde da aplicação.'));setSnapshot(await response.json() as Snapshot);setError('');}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível consultar a saúde da aplicação.');}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();const timer=window.setInterval(()=>void refresh(),15000);return()=>window.clearInterval(timer);},[refresh]);
  const heapPercent=snapshot?.heapMaxBytes?Math.min(100,Math.round(snapshot.heapUsedBytes*100/snapshot.heapMaxBytes)):0;

  return <section className="admin-monitoring" aria-labelledby="admin-monitoring-title"><header className="admin-monitoring-heading"><div><span className="eyebrow"><HeartPulse size={16} aria-hidden="true"/> SAÚDE DA APLICAÇÃO</span><h2 id="admin-monitoring-title">Central de monitoramento</h2><p>Métricas operacionais do backend, atualizadas automaticamente a cada 15 segundos.</p></div><button className="secondary-btn" type="button" onClick={()=>{setLoading(true);void refresh();}} disabled={loading}><RefreshCw size={15} className={loading?'monitor-spin':''}/> Atualizar</button></header>
    {error&&<p className="admin-monitoring-error" role="alert">{error}</p>}
    {!snapshot&&!error&&<p role="status">Coletando métricas…</p>}
    {snapshot&&<><div className="admin-monitoring-status"><span className={`monitor-health-dot ${snapshot.available?'up':'down'}`}/><div><strong>{snapshot.available?'Aplicação disponível':'Aplicação indisponível'}</strong><small>Health check: {snapshot.status} · Em execução há {duration(snapshot.uptimeSeconds)}</small></div><span className="monitor-sampled">Amostra: {new Date(snapshot.sampledAt).toLocaleTimeString('pt-BR')}</span></div>
      <div className="admin-monitoring-grid"><article className="monitor-metric"><span className="monitor-icon cyan"><Clock3 size={18}/></span><div><small>Tempo médio de resposta</small><strong>{snapshot.averageResponseMs.toLocaleString('pt-BR',{maximumFractionDigits:2})} ms</strong><span>Média desde o início do processo</span></div></article><article className="monitor-metric"><span className="monitor-icon violet"><Activity size={18}/></span><div><small>Requisições HTTP</small><strong>{snapshot.requestCount.toLocaleString('pt-BR')}</strong><span>Total desde o início do processo</span></div></article><article className="monitor-metric"><span className="monitor-icon amber"><AlertTriangle size={18}/></span><div><small>Erros HTTP</small><strong>{snapshot.httpErrors.toLocaleString('pt-BR')}</strong><span>{snapshot.errorRatePercent.toLocaleString('pt-BR',{maximumFractionDigits:2})}% das requisições · respostas 4xx e 5xx</span></div></article><article className="monitor-metric"><span className="monitor-icon red"><Server size={18}/></span><div><small>Exceções do backend</small><strong>{snapshot.backendExceptions.toLocaleString('pt-BR')}</strong><span>Exceções 5xx registradas pelo handler</span></div></article><article className="monitor-metric monitor-memory"><span className="monitor-icon green"><Cpu size={18}/></span><div><small>Memória heap</small><strong>{bytes(snapshot.heapUsedBytes)} <i>/ {bytes(snapshot.heapMaxBytes)}</i></strong><div className="monitor-memory-track"><span style={{width:`${heapPercent}%`}}/></div><span>{heapPercent}% do limite de heap reportado pela JVM</span></div></article><article className="monitor-metric"><span className="monitor-icon blue"><Users size={18}/></span><div><small>Sessões ativas</small><strong>{snapshot.activeSessions.toLocaleString('pt-BR')}</strong><span>Contas autenticadas com atividade nos últimos {snapshot.activeSessionWindow}</span></div></article></div>
      <p className="admin-monitoring-note"><Database size={14}/> As métricas de requisições, tempo de resposta e memória vêm do Micrometer/JVM. A disponibilidade mostra o estado atual do Actuator; contagens e médias são acumuladas desde a inicialização do backend. Sessões ativas representam usuários distintos que fizeram requisições autenticadas na janela indicada.</p>
    </>}
  </section>;
}
