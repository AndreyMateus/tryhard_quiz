import { FormEvent, useState } from 'react';
import { Flag, X } from 'lucide-react';
import { apiFetch, responseMessage } from './api';

export type ReportTarget = { targetType: 'QUIZ' | 'PLAYER' | 'POST'; targetId: string; targetLabel: string };
const reasons = [
  ['INAPPROPRIATE', 'Conteúdo impróprio'], ['INCORRECT', 'Informação incorreta'], ['SPAM', 'Spam ou propaganda'],
  ['HARASSMENT', 'Assédio ou abuso'], ['IMPERSONATION', 'Falsidade ou impersonação'], ['OTHER', 'Outro motivo']
];

export default function ReportDialog({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await apiFetch('/api/reports', { method: 'POST', body: JSON.stringify({ targetType: target.targetType, targetId: target.targetId, reason, details }) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível enviar a denúncia.'));
      setSuccess(true);
    } catch (value) { setError(value instanceof Error ? value.message : 'Não foi possível enviar a denúncia.'); }
    finally { setBusy(false); }
  };

  return <div className="dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="auth-dialog report-dialog" role="dialog" aria-modal="true" aria-labelledby="report-title">
      <button className="dialog-close" type="button" onClick={onClose} aria-label="Fechar denúncia"><X size={19} aria-hidden="true" /></button>
      <span className="dialog-icon report-dialog-icon" aria-hidden="true"><Flag size={21} /></span>
      {success ? <>
        <span className="eyebrow">DENÚNCIA ENVIADA</span><h2 id="report-title">Obrigado por avisar</h2>
        <p>Sua denúncia sobre “{target.targetLabel}” foi enviada para análise da equipe administrativa.</p>
        <button className="primary-btn auth-submit" type="button" onClick={onClose}>Concluir</button>
      </> : <>
        <span className="eyebrow">AJUDE A MODERAR A COMUNIDADE</span><h2 id="report-title">Denunciar {target.targetType === 'QUIZ' ? 'quiz' : target.targetType === 'POST' ? 'postagem' : 'jogador'}</h2>
        <p className="report-target-label">{target.targetLabel}</p>
        <form onSubmit={submit}>
          <label htmlFor="report-reason">Motivo<select id="report-reason" required value={reason} onChange={event => setReason(event.target.value)}><option value="" disabled>Selecione um motivo</option>{reasons.map(([value,label]) => <option value={value} key={value}>{label}</option>)}</select></label>
          <label htmlFor="report-details">Detalhes <span>(opcional)</span><textarea id="report-details" maxLength={1500} rows={4} value={details} onChange={event => setDetails(event.target.value)} placeholder="Conte o que devemos verificar." /></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Enviar denúncia'}</button>
        </form>
      </>}
    </section>
  </div>;
}
