import { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, LogIn, UserPlus, X } from 'lucide-react';
import { apiFetch, AuthResult, responseMessage, SessionUser, saveToken } from './api';

export default function AuthDialog({ onClose, onAuthenticated }: { onClose: () => void; onAuthenticated: (user: SessionUser, created: boolean) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [role, setRole] = useState<'USER' | 'ADMIN'>('USER');
  const [adminInviteCode, setAdminInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.querySelector<HTMLElement>('input:not([disabled])')?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'));
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => { document.removeEventListener('keydown', handleKeyDown); previousFocus?.focus(); };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (mode === 'register' && password !== confirmPassword) { setError('A confirmação da senha está diferente.'); return; }
    if (mode === 'register' && role === 'ADMIN' && !adminInviteCode.trim()) { setError('Informe o código de convite administrativo.'); return; }
    setBusy(true);
    try {
      const path = mode === 'login' ? 'login' : 'register';
      const payload = mode === 'login' ? { email, password } : { name, email, password, role, adminInviteCode: role === 'ADMIN' ? adminInviteCode : undefined };
      const response = await apiFetch('/api/auth/' + path, { method: 'POST', body: JSON.stringify(payload) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível concluir o acesso.'));
      const result = await response.json() as AuthResult;
      saveToken(result.token);
      onAuthenticated(result.user, mode === 'register');
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha de conexão com a API.');
    } finally {
      setBusy(false);
    }
  };

  return <div className="dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="auth-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="auth-title" aria-describedby="auth-description">
      <button className="dialog-close" type="button" onClick={onClose} aria-label="Fechar janela"><X size={19} aria-hidden="true" /></button>
      <span className="dialog-icon" aria-hidden="true">{mode === 'login' ? <LogIn size={21} /> : <UserPlus size={21} />}</span>
      <span className="eyebrow">TRYHARDQUIZ · ÁREA DO ALUNO</span>
      <h2 id="auth-title">{mode === 'login' ? 'Entre na sua conta' : 'Crie sua conta'}</h2>
      <p id="auth-description">Acompanhe seu histórico, guarde favoritos e crie quizzes para a comunidade.</p>
      <form onSubmit={submit}>
        {mode === 'register' && <>
          <label htmlFor="auth-name">Seu nome<input id="auth-name" required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={event => setName(event.target.value)} placeholder="Como podemos te chamar?" /></label>
          <fieldset className="role-selector">
            <legend>Escolha seu cargo</legend>
            <label><input type="radio" name="account-role" value="USER" checked={role === 'USER'} onChange={() => setRole('USER')} /> Usuário</label>
            <label><input type="radio" name="account-role" value="ADMIN" checked={role === 'ADMIN'} onChange={() => setRole('ADMIN')} /> Administrador</label>
            <p>O cargo de administrador exige um código de convite fornecido pelo responsável pelo sistema.</p>
          </fieldset>
          {role === 'ADMIN' && <label htmlFor="admin-invite">Código de convite<input id="admin-invite" required autoComplete="off" value={adminInviteCode} onChange={event => setAdminInviteCode(event.target.value)} aria-describedby="admin-invite-help" /></label>}
          {role === 'ADMIN' && <p className="field-hint" id="admin-invite-help">Sem o código, a conta não será criada como administradora.</p>}
        </>}
        <label htmlFor="auth-email">E-mail<input id="auth-email" required type="email" maxLength={254} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="voce@email.com" aria-invalid={Boolean(error)} aria-describedby={error ? 'auth-error' : undefined} /></label>
        <div className="auth-password-field"><label htmlFor="auth-password">Senha</label><div className="password-input-wrap"><input id="auth-password" required type={showPassword ? 'text' : 'password'} minLength={mode === 'register' ? 10 : 8} maxLength={72} pattern={mode === 'register' ? '(?=.*[A-Za-z])(?=.*[0-9]).{10,72}' : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder={mode === 'register' ? 'Pelo menos 10 caracteres, letras e números' : 'Digite sua senha'} aria-invalid={Boolean(error)} aria-describedby={error ? 'auth-error' : mode === 'register' ? 'password-help' : undefined} /><button className="password-visibility" type="button" aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button></div></div>
        {mode === 'register' && <><p className="field-hint" id="password-help">A senha deve ter de 10 a 72 caracteres e incluir letras e números.</p><div className="auth-password-field"><label htmlFor="auth-confirm-password">Confirmar senha</label><div className="password-input-wrap"><input id="auth-confirm-password" required type={showConfirmPassword ? 'text' : 'password'} minLength={10} maxLength={72} autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? 'auth-error' : undefined} /><button className="password-visibility" type="button" aria-label={showConfirmPassword ? 'Ocultar confirmação da senha' : 'Mostrar confirmação da senha'} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword(value => !value)}>{showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button></div></div></>}
        {error && <div id="auth-error" className="form-error" role="alert">{error}</div>}
        <button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Criar conta'} <ArrowRight size={17} aria-hidden="true" /></button>
      </form>
      <button className="auth-switch" type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setShowPassword(false); setShowConfirmPassword(false); }}>{mode === 'login' ? 'Ainda não tem conta? Criar uma' : 'Já tem uma conta? Entrar'}</button>
    </section>
  </div>;
}

