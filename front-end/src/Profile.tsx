import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Award, Check, ImagePlus, LockKeyhole, Save, Shield, Trash2, UserRound } from 'lucide-react';
import { apiFetch, responseMessage, saveToken } from './api';
import Breadcrumbs from './Breadcrumbs';

type Reward = { id: string; level: number; type: 'border' | 'font'; name: string; description: string; cssClass: string };
type ProfileData = {
  id: string; name: string; email: string; role: 'ADMIN' | 'USER'; createdAt: string; avatarDataUrl: string | null; publicCoverDataUrl: string | null; publicBio: string; instagramUrl: string; youtubeUrl: string; twitchUrl: string;
  attemptsCompleted: number; accuracyPercent: number; quizzesCreated: number; favorites: number;
  progress: { experience: number; level: number; levelStartExperience: number; nextLevelExperience: number; progressPercent: number; isMax: boolean; equippedBorder: string; equippedFont: string; rewards: Reward[]; unlockedRewardIds: string[] };
};
type AuditEntry = { id: string; actorId: string; actorRole: string; action: string; resourceType: string; resourceId: string | null; details: string; createdAt: string };
type PasswordResult = { message: string; token: string };

const formatDate = (value: string) => new Date(value.replace(' ', 'T') + (value.endsWith('Z') ? '' : 'Z')).toLocaleDateString('pt-BR');
const actionLabel: Record<string, string> = {
  ACCOUNT_CREATED: 'Conta criada', AUTH_LOGIN: 'Login realizado', PROFILE_UPDATED: 'Perfil atualizado',
  PASSWORD_CHANGED: 'Senha alterada', REWARD_EQUIPPED: 'Recompensa equipada',
  FAVORITE_ADDED: 'Quiz favoritado', FAVORITE_REMOVED: 'Quiz removido dos favoritos',
  QUIZ_CREATED: 'Quiz criado', QUIZ_UPDATED: 'Quiz atualizado', QUIZ_DELETED: 'Quiz removido',
  QUIZ_ATTEMPT_STARTED: 'Tentativa iniciada', QUIZ_ATTEMPT_COMPLETED: 'Tentativa concluída',
  REEL_SESSION_STARTED: 'Modo Reel iniciado', REEL_SESSION_FINISHED: 'Modo Reel encerrado'
};

export default function Profile({ onClose, avatarDataUrl, onAvatarChange, onCosmeticsChange }: { onClose: () => void; avatarDataUrl: string; onAvatarChange: (value: string) => void; onCosmeticsChange: (border: string, font: string) => void }) {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [publicBio, setPublicBio] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [twitchUrl, setTwitchUrl] = useState('');
  const [publicCoverDataUrl, setPublicCoverDataUrl] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);

  const updateAvatar = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Escolha um arquivo de imagem.'); return; }
    if (file.size > 8 * 1024 * 1024) { setError('A imagem deve ter no máximo 8 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 512 / Math.max(image.width, image.height));
        canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
        let resized = canvas.toDataURL('image/jpeg', 0.82);
        for (const quality of [0.72, 0.62, 0.52]) {
          if (resized.length <= 680_000) break;
          resized = canvas.toDataURL('image/jpeg', quality);
        }
        setBusy(true); setError(''); setMessage('');
        void apiFetch('/api/users/me/avatar', { method: 'PUT', body: JSON.stringify({ avatarDataUrl: resized }) })
          .then(async response => {
            if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível salvar a foto.'));
            const result = await response.json() as { avatarDataUrl: string };
            onAvatarChange(result.avatarDataUrl); setMessage('Foto de perfil atualizada.');
          })
          .catch(reason => setError(reason instanceof Error ? reason.message : 'Não foi possível salvar a foto.'))
          .finally(() => setBusy(false));
      };
      image.onerror = () => setError('Não foi possível abrir essa imagem.');
      image.src = String(reader.result);
    };
    reader.onerror = () => setError('Não foi possível ler o arquivo.');
    reader.readAsDataURL(file);
  };

  const updatePublicCover = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Escolha um arquivo de imagem para a capa.'); return; }
    if (file.size > 12 * 1024 * 1024) { setError('A imagem da capa deve ter no máximo 12 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1600 / image.width, 700 / image.height);
        canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
        let resized = canvas.toDataURL('image/jpeg', 0.82);
        for (const quality of [0.72, 0.62, 0.52, 0.42]) {
          if ((resized.length - 'data:image/jpeg;base64,'.length) * 0.75 <= 512 * 1024) break;
          resized = canvas.toDataURL('image/jpeg', quality);
        }
        setCoverBusy(true); setError(''); setMessage('');
        void apiFetch('/api/users/me/public-cover', { method: 'PUT', body: JSON.stringify({ publicCoverDataUrl: resized }) })
          .then(async response => {
            if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível salvar a capa.'));
            const result = await response.json() as { publicCoverDataUrl: string };
            setPublicCoverDataUrl(result.publicCoverDataUrl); setMessage('Capa do perfil público atualizada.');
          })
          .catch(reason => setError(reason instanceof Error ? reason.message : 'Não foi possível salvar a capa.'))
          .finally(() => setCoverBusy(false));
      };
      image.onerror = () => setError('Não foi possível abrir essa imagem.');
      image.src = String(reader.result);
    };
    reader.onerror = () => setError('Não foi possível ler o arquivo.');
    reader.readAsDataURL(file);
  };

  const removePublicCover = async () => {
    setCoverBusy(true); setError(''); setMessage('');
    try {
      const response = await apiFetch('/api/users/me/public-cover', { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível restaurar a capa padrão.'));
      setPublicCoverDataUrl(''); setMessage('Capa padrão restaurada.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível restaurar a capa padrão.');
    } finally { setCoverBusy(false); }
  };

  const load = async () => {
    setError('');
    try {
      const [profileResponse, auditResponse] = await Promise.all([apiFetch('/api/users/me'), apiFetch('/api/users/me/audit')]);
      if (!profileResponse.ok) throw new Error(await responseMessage(profileResponse, 'Não foi possível carregar o perfil.'));
      if (!auditResponse.ok) throw new Error(await responseMessage(auditResponse, 'Não foi possível carregar o histórico de auditoria.'));
      const nextProfile = await profileResponse.json() as ProfileData;
      setProfile(nextProfile);
      setPublicCoverDataUrl(nextProfile.publicCoverDataUrl ?? '');
      setName(nextProfile.name);
      setEmail(nextProfile.email);
      setPublicBio(nextProfile.publicBio ?? '');
      setInstagramUrl(nextProfile.instagramUrl ?? '');
      setYoutubeUrl(nextProfile.youtubeUrl ?? '');
      setTwitchUrl(nextProfile.twitchUrl ?? '');
      setAudit(await auditResponse.json() as AuditEntry[]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o perfil.');
    }
  };

  useEffect(() => { void load(); }, []);

  const borderReward = useMemo(() => profile?.progress.rewards.find(item => item.id === profile.progress.equippedBorder), [profile]);
  const fontReward = useMemo(() => profile?.progress.rewards.find(item => item.id === profile.progress.equippedFont), [profile]);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await apiFetch('/api/users/me/profile', { method: 'PUT', body: JSON.stringify({ name, email, publicBio, instagramUrl, youtubeUrl, twitchUrl }) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível salvar o perfil.'));
      setProfile(await response.json() as ProfileData);
      setMessage('Seus dados foram atualizados.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível salvar o perfil.');
    } finally { setBusy(false); }
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setError(''); setMessage('');
    if (newPassword !== confirmPassword) { setError('A confirmação da senha está diferente.'); return; }
    setBusy(true);
    try {
      const response = await apiFetch('/api/users/me/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível trocar a senha.'));
      const result = await response.json() as PasswordResult;
      saveToken(result.token);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      setMessage(result.message);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível trocar a senha.');
    } finally { setBusy(false); }
  };

  const equip = async (type: 'border' | 'font', rewardId: string) => {
    setError(''); setMessage('');
    try {
      const response = await apiFetch('/api/users/me/cosmetics', { method: 'PUT', body: JSON.stringify({ type, rewardId }) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível equipar a recompensa.'));
      const updatedProfile = await response.json() as ProfileData;
      setProfile(updatedProfile);
      onCosmeticsChange(updatedProfile.progress.equippedBorder, updatedProfile.progress.equippedFont);
      setMessage('Sua personalização foi atualizada.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível equipar a recompensa.');
    }
  };

  if (!profile) return <main id="main-content" tabIndex={-1} className="profile-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: 'Meu perfil' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar</button>
    {error ? <div className="form-error" role="alert">{error}</div> : <p role="status">Carregando seu perfil…</p>}
  </main>;

  const progress = profile.progress;
  const borderClass = borderReward?.cssClass ?? 'profile-border-level-1';
  const fontClass = fontReward?.cssClass ?? 'profile-font-default';

  return <main id="main-content" tabIndex={-1} className="profile-page">
    <Breadcrumbs items={[{ label: 'Biblioteca', onSelect: onClose }, { label: 'Meu perfil' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar à biblioteca</button>
    <header className="profile-heading"><div><span className="eyebrow">CONTA E PERSONALIZAÇÃO</span><h1>Meu perfil</h1><p>Seus dados, preferências e progresso ficam reunidos aqui.</p></div></header>
    {error && <div className="form-error" role="alert">{error}</div>}
    {message && <div className="form-success" role="status">{message}</div>}

    <section className="profile-overview" aria-labelledby="profile-overview-heading">
      <article className={'profile-identity ' + borderClass}>
        <div className="profile-avatar-wrap"><span className="profile-avatar" aria-hidden="true">{avatarDataUrl ? <img src={avatarDataUrl} alt="" /> : <UserRound size={28} />}</span><label className="profile-avatar-edit"><ImagePlus size={15} aria-hidden="true" /> Alterar foto<input type="file" accept="image/*" onChange={updateAvatar} aria-label="Escolher foto de perfil" /></label>{avatarDataUrl && <button className="profile-avatar-remove" type="button" disabled={busy} onClick={() => { setBusy(true); setError(''); void apiFetch('/api/users/me/avatar', { method: 'DELETE' }).then(async response => { if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível remover a foto.')); onAvatarChange(''); setMessage('Foto de perfil removida.'); }).catch(reason => setError(reason instanceof Error ? reason.message : 'Não foi possível remover a foto.')).finally(() => setBusy(false)); }}><Trash2 size={14} aria-hidden="true" /> Remover</button>}</div>
        <div><span className="profile-role" aria-label={'Cargo: ' + (profile.role === 'ADMIN' ? 'Administrador' : 'Usuário')}>Cargo · {profile.role === 'ADMIN' ? 'Administrador' : 'Usuário'}</span><h2 id="profile-overview-heading" className={'profile-name ' + fontClass}>{profile.name}</h2><p>{profile.email}</p><small>Membro desde {formatDate(profile.createdAt)}</small></div>
        {profile.role === 'ADMIN' && <Shield className="profile-shield" size={21} aria-label="Conta administrativa" />}
      </article>
      <section className="profile-progress" aria-labelledby="experience-heading">
        <div className="profile-progress-top"><div><span className="eyebrow">SUA JORNADA</span><h2 id="experience-heading">Nível {progress.level}{progress.isMax ? ' · MAX' : ''}</h2></div><strong>{progress.experience} XP</strong></div>
        <p>{progress.isMax ? 'Você alcançou o nível máximo.' : 'Mais ' + Math.max(0, progress.nextLevelExperience - progress.experience) + ' XP para o próximo nível.'}</p>
        <div className="experience-track" role="progressbar" aria-label="Progresso de experiência até o próximo nível" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.progressPercent}><span style={{ width: progress.progressPercent + '%' }} /></div>
        <small>{progress.isMax ? 'Nível máximo atingido' : progress.progressPercent + '% do próximo nível'}</small>
      </section>
    </section>

    <section className="profile-stat-grid grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Resumo da conta">
      <article><strong>{profile.attemptsCompleted}</strong><span>Tentativas concluídas</span></article>
      <article><strong>{profile.accuracyPercent}%</strong><span>Aproveitamento total</span></article>
      <article><strong>{profile.quizzesCreated}</strong><span>Quizzes criados</span></article>
      <article><strong>{profile.favorites}</strong><span>Favoritos</span></article>
    </section>

    <div className="profile-columns grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div className="profile-main-column">
        <section className="profile-panel profile-cover-editor" aria-labelledby="profile-cover-heading">
          <div className="profile-panel-heading"><div><span className="eyebrow">PERFIL PÚBLICO</span><h2 id="profile-cover-heading">Foto de capa</h2></div><ImagePlus size={21} aria-hidden="true" /></div>
          <p className="panel-intro">A capa aparece no topo do seu perfil público.</p>
          <div className="profile-cover-preview">{publicCoverDataUrl ? <img src={publicCoverDataUrl} alt="Prévia da capa do perfil público" /> : <span>Capa padrão</span>}</div>
          <div className="profile-cover-actions"><label className="profile-avatar-edit"><ImagePlus size={15} aria-hidden="true" /> {coverBusy ? 'Salvando…' : 'Escolher imagem'}<input type="file" accept="image/*" onChange={updatePublicCover} aria-label="Escolher foto de capa do perfil público" disabled={coverBusy} /></label>{publicCoverDataUrl && <button className="profile-avatar-remove" type="button" disabled={coverBusy} onClick={() => void removePublicCover()}><Trash2 size={14} aria-hidden="true" /> Restaurar padrão</button>}</div>
          <small className="profile-cover-hint">Imagens de até 12 MB. A imagem será ajustada para exibição na capa.</small>
        </section>
        <section className="profile-panel" aria-labelledby="profile-info-heading">
          <h2 id="profile-info-heading">Dados pessoais</h2>
          <form className="profile-form" onSubmit={saveProfile}>
            <label htmlFor="profile-name">Nome<input id="profile-name" required minLength={2} maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
            <label htmlFor="profile-email">E-mail<input id="profile-email" required type="email" maxLength={254} value={email} onChange={event => setEmail(event.target.value)} /></label>
            <label htmlFor="profile-public-bio">Frase do perfil público<textarea id="profile-public-bio" maxLength={220} rows={3} value={publicBio} onChange={event => setPublicBio(event.target.value)} placeholder="Uma frase que represente você." /></label>
            <p className="panel-intro profile-social-hint">Links opcionais, visíveis para quem abrir seu perfil público. Aceitam endereços com ou sem https://.</p>
            <label htmlFor="profile-instagram">Instagram<input id="profile-instagram" type="text" inputMode="url" maxLength={250} value={instagramUrl} onChange={event => setInstagramUrl(event.target.value)} placeholder="https://instagram.com/seu-perfil" /></label>
            <label htmlFor="profile-youtube">YouTube<input id="profile-youtube" type="text" inputMode="url" maxLength={250} value={youtubeUrl} onChange={event => setYoutubeUrl(event.target.value)} placeholder="https://youtube.com/@seu-canal" /></label>
            <label htmlFor="profile-twitch">Twitch<input id="profile-twitch" type="text" inputMode="url" maxLength={250} value={twitchUrl} onChange={event => setTwitchUrl(event.target.value)} placeholder="https://twitch.tv/seu-canal" /></label>
            <button className="primary-btn" type="submit" disabled={busy}><Save size={17} aria-hidden="true" /> Salvar dados</button>
          </form>
        </section>

        <section className="profile-panel" aria-labelledby="password-heading">
          <h2 id="password-heading">Trocar senha</h2>
          <p className="panel-intro">Use uma senha com pelo menos 10 caracteres, letras e números. Ao trocar, as outras sessões são encerradas.</p>
          <form className="profile-form" onSubmit={changePassword}>
            <label htmlFor="current-password">Senha atual<input id="current-password" required type="password" autoComplete="current-password" maxLength={72} value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} /></label>
            <label htmlFor="new-password">Nova senha<input id="new-password" required type="password" autoComplete="new-password" minLength={10} maxLength={72} pattern="(?=.*[A-Za-z])(?=.*\d).{10,72}" value={newPassword} onChange={event => setNewPassword(event.target.value)} /></label>
            <label htmlFor="confirm-password">Confirmar nova senha<input id="confirm-password" required type="password" autoComplete="new-password" minLength={10} maxLength={72} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} /></label>
            <button className="primary-btn" type="submit" disabled={busy}>Atualizar senha</button>
          </form>
        </section>

        <section className="profile-panel" aria-labelledby="audit-heading">
          <div className="profile-panel-heading"><h2 id="audit-heading">Atividade da conta</h2><span>{audit.length} registros</span></div>
          <p className="panel-intro">Este histórico mostra ações da sua conta. Administradores têm uma visão global no painel administrativo.</p>
          {audit.length ? <ol className="audit-list">{audit.slice(0, 30).map(entry => <li key={entry.id}><span className="audit-dot" aria-hidden="true" /><div><strong>{actionLabel[entry.action] ?? entry.action}</strong><small>{entry.resourceType}{entry.details ? ' · ' + entry.details : ''}</small></div><time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time></li>)}</ol> : <p className="empty-inline">Ainda não há eventos registrados.</p>}
        </section>
      </div>

      <section className="profile-panel reward-panel" aria-labelledby="rewards-heading">
        <div className="profile-panel-heading"><div><span className="eyebrow">RECOMPENSAS</span><h2 id="rewards-heading">Itens por nível</h2></div><Award size={22} aria-hidden="true" /></div>
        <p className="panel-intro">{profile.role === 'ADMIN' ? 'Administradores podem equipar qualquer recompensa, independentemente do XP.' : 'Conclua quizzes para ganhar XP e desbloquear recompensas para equipar no seu perfil.'} Suas bordas e cores equipadas também aparecem no menu e no Top 100.</p>
        <div className="reward-list">{progress.rewards.map(reward => {
          const unlocked = progress.unlockedRewardIds.includes(reward.id);
          const equipped = reward.type === 'border' ? progress.equippedBorder === reward.id : progress.equippedFont === reward.id;
          return <article className={'reward-item' + (unlocked ? ' unlocked' : ' locked')} key={reward.id}>
            <span className="reward-level">{reward.level === 75 ? 'MAX · Nível 75' : 'Nível ' + reward.level}</span>
            <div className="reward-swatch"><span className={reward.cssClass} aria-hidden="true">Aa</span></div>
            <div className="reward-description"><strong>{reward.name}</strong><small>{reward.description}</small></div>
            {unlocked ? <button type="button" className="reward-action" disabled={equipped} onClick={() => void equip(reward.type, reward.id)}>{equipped ? <><Check size={16} aria-hidden="true" /> Equipado</> : 'Equipar'}</button> : <span className="reward-locked"><LockKeyhole size={15} aria-hidden="true" /> Bloqueado</span>}
          </article>;
        })}</div>
        <article className="reward-item unlocked default-reward">
          <span className="reward-level">Padrão</span><div className="reward-swatch"><span className="profile-font-default" aria-hidden="true">Aa</span></div><div className="reward-description"><strong>Fonte padrão</strong><small>Volte para a cor original.</small></div>
          <button type="button" className="reward-action" disabled={progress.equippedFont === 'font-default'} onClick={() => void equip('font', 'font-default')}>{progress.equippedFont === 'font-default' ? 'Equipado' : 'Equipar'}</button>
        </article>
        <p className="reward-footnote">XP recebido por tentativa concluída: 10 pontos mais 2 por resposta correta.</p>
      </section>
    </div>
  </main>;
}

