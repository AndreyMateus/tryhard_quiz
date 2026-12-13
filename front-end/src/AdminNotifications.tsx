import { FormEvent, useEffect, useState } from 'react';
import { ArrowLeft, Megaphone, Send, Trash2 } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import Breadcrumbs from './Breadcrumbs';
import AdminInfoTooltip from './AdminInfoTooltip';

const dateLabel = (value?: string) => value
  ? new Date(value.replace(' ', 'T') + (value.endsWith('Z') ? '' : 'Z')).toLocaleString('pt-BR')
  : 'Agora';
type SentNotification = { id: string; title: string; message: string; createdAt: string };

export default function AdminNotifications({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [sentNotifications, setSentNotifications] = useState<SentNotification[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [deletingId, setDeletingId] = useState('');

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const response = await apiFetch('/api/admin/notifications');
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar os avisos enviados.'));
      setSentNotifications(await response.json() as SentNotification[]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os avisos enviados.');
    } finally { setLoadingHistory(false); }
  };

  useEffect(() => { void loadHistory(); }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(''); setSuccess('');
    try {
      const response = await apiFetch('/api/admin/notifications', { method: 'POST', body: JSON.stringify({ title, message }) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível enviar a notificação.'));
      setSuccess('Notificação enviada para todos os usuários.');
      await loadHistory();
      onSent();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível enviar a notificação.');
    } finally { setBusy(false); }
  };

  const removeNotification = async (notification: SentNotification) => {
    if (!window.confirm(`Remover a notificação “${notification.title}” para todos os usuários?`)) return;
    setDeletingId(notification.id); setError(''); setSuccess('');
    try {
      const response = await apiFetch('/api/admin/notifications/' + encodeURIComponent(notification.id), { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível remover a notificação.'));
      setSentNotifications(current => current.filter(item => item.id !== notification.id));
      setSuccess('Notificação removida para todos os usuários.');
      onSent();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível remover a notificação.');
    } finally { setDeletingId(''); }
  };

  return <main id="main-content" tabIndex={-1} className="admin-notifications-page">
    <Breadcrumbs items={[{ label: 'Painel administrativo', onSelect: onClose }, { label: 'Notificações do sistema' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar ao painel administrativo</button>
    <header className="admin-notifications-heading"><div><span className="eyebrow"><Megaphone size={16} aria-hidden="true" /> COMUNICAÇÃO COM USUÁRIOS</span><h1>Notificações do sistema<AdminInfoTooltip text="Uma notificação enviada é distribuída a todas as contas cadastradas e aparece como não lida no menu de notificações dos usuários." /></h1><p>Envie um aviso para todos os usuários. A prévia mostra como a mensagem ficará no menu de notificações.</p></div></header>
    {error && <div className="form-error" role="alert">{error}</div>}
    {success && <div className="form-success" role="status">{success}</div>}
    <div className="admin-notifications-layout">
      <section className="admin-notification-form-panel profile-panel" aria-labelledby="admin-notification-form-heading">
        <h2 id="admin-notification-form-heading">Nova mensagem</h2>
        <form className="admin-notification-form" onSubmit={submit}>
          <label htmlFor="notification-title">Título<input id="notification-title" required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} placeholder="Ex.: Novidade no TryhardQuiz" /></label>
          <label htmlFor="notification-message">Mensagem<textarea id="notification-message" required maxLength={4000} rows={9} value={message} onChange={event => setMessage(event.target.value)} placeholder="Escreva o aviso que todos os usuários receberão." /></label>
          <small>{message.length}/4000 caracteres</small>
          <button className="primary-btn" type="submit" disabled={busy || !title.trim() || !message.trim()}><Send size={17} aria-hidden="true" /> {busy ? 'Enviando…' : 'Enviar para todos'}</button>
        </form>
      </section>
      <section className="admin-notification-preview-panel profile-panel" aria-labelledby="admin-notification-preview-heading">
        <div className="profile-panel-heading"><div><span className="eyebrow">PRÉVIA</span><h2 id="admin-notification-preview-heading">Como aparecerá</h2></div><Megaphone size={21} aria-hidden="true" /></div>
        <div className="notification-popover notification-preview" aria-label="Prévia da notificação no menu do usuário">
          <div className="notification-popover-heading"><strong>Notificações</strong><span>1 não lida</span></div>
          <article className="notification-item unread">
            <span className="notification-item-icon"><Megaphone size={17} aria-hidden="true" /></span>
            <div><strong>{title.trim() || 'Título da notificação'}</strong><p>{message.trim() || 'A mensagem enviada pela administração aparecerá aqui para os usuários.'}</p><time>{dateLabel()}</time></div>
          </article>
        </div>
        <p className="notification-preview-note">O aviso será enviado para todos os usuários cadastrados e aparecerá como não lido.</p>
      </section>
    </div>
    <section className="admin-notification-history profile-panel" aria-labelledby="admin-notification-history-heading">
      <div className="profile-panel-heading"><div><span className="eyebrow">HISTÓRICO</span><h2 id="admin-notification-history-heading">Avisos enviados<AdminInfoTooltip text="Lista e quantidade de notificações já publicadas para os usuários. Remover um aviso o retira da caixa de notificações de todos." /></h2></div><span>{sentNotifications.length}</span></div>
      {loadingHistory ? <p className="panel-intro" role="status">Carregando avisos…</p> : sentNotifications.length ? <div className="admin-notification-history-list">
        {sentNotifications.map(notification => <article className="admin-notification-history-item" key={notification.id}>
          <div><strong>{notification.title}</strong><time>{dateLabel(notification.createdAt)}</time><p>{notification.message}</p></div>
          <button type="button" className="admin-notification-delete" disabled={Boolean(deletingId)} onClick={() => void removeNotification(notification)} aria-label={'Remover notificação: ' + notification.title} title="Remover para todos os usuários"><Trash2 size={17} aria-hidden="true" />{deletingId === notification.id ? 'Removendo…' : 'Remover'}</button>
        </article>)}
      </div> : <p className="notification-empty">Ainda não há notificações enviadas.</p>}
    </section>
  </main>;
}
