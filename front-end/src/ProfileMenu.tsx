import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import {
  ChevronDown,
  ClipboardCheck,
  ChevronRight,
  CalendarDays,
  ChartNoAxesCombined,
  BookOpen,
  Brain,
  Contrast,
  Heart,
  GitBranch,
  GraduationCap,
  HelpCircle,
  Gamepad2,
  LayoutDashboard,
  MessageSquareText,
  LogOut,
  Megaphone,
  Minus,
  Moon,
  Palette,
  RotateCcw,
  Plus,
  Route,
  ShieldCheck,
  Sparkles,
  Sun,
  Type,
  UserRound,
  UsersRound
} from 'lucide-react';
import { SessionUser } from './api';
import { themePresets, ThemeId } from './ThemePicker';
import { SystemNotification } from './notifications';

function MenuCategory({ id, title, description, icon: Icon, open, onToggle, children }: { id: string; title: string; description: string; icon: LucideIcon; open: boolean; onToggle: () => void; children: ReactNode }) {
  return <section className="profile-menu-category" role="group" aria-label={title}>
    <button type="button" className="profile-menu-category-trigger" role="menuitem" aria-expanded={open} aria-controls={`profile-category-${id}`} onClick={onToggle}>
      <span className="profile-menu-category-icon"><Icon size={17} aria-hidden="true" /></span>
      <span className="profile-menu-category-copy"><strong>{title}</strong><small>{description}</small></span>
      <ChevronDown size={16} className={open ? 'open' : ''} aria-hidden="true" />
    </button>
    <div id={`profile-category-${id}`} className="profile-menu-category-content" role="group" aria-label={title} hidden={!open}>{children}</div>
  </section>;
}

type ProfileMenuProps = {
  user: SessionUser;
  avatarDataUrl?: string | null;
  onOpenProfile: () => void;
  onOpenPublicProfile: () => void;
  onOpenDashboard: () => void;
  onOpenReview: () => void;
  onOpenInsights: () => void;
  onOpenKnowledgeMap: () => void;
  onOpenProgressionTree: () => void;
  onOpenTeacherMode: () => void;
  onOpenQuizTrail: () => void;
  onOpenGroupLearning: () => void;
  onOpenForum: () => void;
  onOpenDiagnosticMode: () => void;
  onOpenDailyChallenge: () => void;
  onOpenAdminDashboard: () => void;
  onOpenAdminNotifications: () => void;
  notifications: SystemNotification[];
  unreadNotificationCount: number;
  onMarkNotificationRead: (id: string) => void;
  onOpenFavorites: () => void;
  favoritesCount: number;
  onOpenMyStudio: () => void;
  onLogout: () => void;
  isDark: boolean;
  onToggleDark: () => void;
  palette: ThemeId;
  onPaletteChange: (theme: ThemeId) => void;
  fontScale: number;
  onFontScaleChange: (scale: number) => void;
  highContrast: boolean;
  onHighContrastChange: (enabled: boolean) => void;
  onOpenWelcomeGuide: () => void;
  keepMenuOpenForTour: boolean;
};

export default function ProfileMenu({
  user,
  avatarDataUrl,
  onOpenProfile,
  onOpenPublicProfile,
  onOpenDashboard,
  onOpenReview,
  onOpenInsights,
  onOpenKnowledgeMap,
  onOpenProgressionTree,
  onOpenTeacherMode,
  onOpenQuizTrail,
  onOpenGroupLearning,
  onOpenForum,
  onOpenDiagnosticMode,
  onOpenDailyChallenge,
  onOpenAdminDashboard,
  onOpenAdminNotifications,
  notifications,
  unreadNotificationCount,
  onMarkNotificationRead,
  onOpenFavorites,
  favoritesCount,
  onOpenMyStudio,
  onLogout,
  isDark,
  onToggleDark,
  palette,
  onPaletteChange,
  fontScale,
  onFontScaleChange,
  highContrast,
  onHighContrastChange,
  onOpenWelcomeGuide,
  keepMenuOpenForTour
}: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [palettePickerOpen, setPalettePickerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; right: number; width: number; maxHeight: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const updateMenuPosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const mobile = window.matchMedia('(max-width: 700px)').matches;
    const width = mobile ? Math.min(370, window.innerWidth - 20) : 320;
    const right = Math.max(10, Math.min(window.innerWidth - rect.right, window.innerWidth - width - 10));
    const top = rect.bottom + 10;
    const maxHeight = mobile ? Math.max(180, Math.min(window.innerHeight * 0.78, 680, window.innerHeight - top - 12)) : Math.max(180, window.innerHeight - top - 20);
    setMenuPosition({ top, right, width, maxHeight });
  };

  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(word => word[0].toUpperCase())
    .join('');

  const currentTheme = themePresets.find(t => t.id === palette) ?? themePresets[0];
  const equippedBorderClass = `profile-${user.equippedBorder || 'border-level-1'}`;
  const equippedFontClass = `profile-${user.equippedFont || 'font-default'}`;

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (keepMenuOpenForTour) return;
      if (event.target instanceof Node && !rootRef.current?.contains(event.target) && !dropdownRef.current?.contains(event.target)) {
        setOpen(false);
        setPalettePickerOpen(false);
        setNotificationsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setPalettePickerOpen(false);
        setNotificationsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, keepMenuOpenForTour]);

  useEffect(() => {
    if (!open) { setMenuPosition(null); return; }
    updateMenuPosition();
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (keepMenuOpenForTour) { setNotificationsOpen(false); setOpen(true); }
    else setOpen(false);
  }, [keepMenuOpenForTour]);

  const toggleCategory = (category: string) => setOpenCategory(current => current === category ? null : category);

  const handleAction = (action: () => void) => {
    setOpen(false);
    setPalettePickerOpen(false);
    setNotificationsOpen(false);
    setOpenCategory(null);
    action();
  };

  const notificationDate = (value: string) => {
    const date = new Date(value.replace(' ', 'T') + (value.endsWith('Z') ? '' : 'Z'));
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString('pt-BR');
  };

  return (
    <div className="profile-menu-container" ref={rootRef}>
      <button type="button" className="notification-trigger" aria-label={`Notificações${unreadNotificationCount ? `, ${unreadNotificationCount} não lidas` : ''}`} aria-expanded={notificationsOpen} onClick={() => { setOpen(false); setNotificationsOpen(value => !value); }}>
        <Megaphone size={19} aria-hidden="true" />
        {unreadNotificationCount > 0 && <span className="notification-count-badge">{unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}</span>}
      </button>
      {/* Trigger Button - Minimalist, modern Shadcn pill */}
      <button
        ref={triggerRef}
        type="button"
        className="profile-menu-trigger"
        data-tour-target="profile-trigger"
        aria-label={`Menu de perfil de ${user.name}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => { setNotificationsOpen(false); setOpen(prev => !prev); }}
      >
        <span className={`profile-menu-avatar ${equippedBorderClass}`} aria-hidden="true">
          {avatarDataUrl ? <img src={avatarDataUrl} alt="" /> : initials || <UserRound size={16} />}
        </span>
        <span className={`profile-menu-trigger-name ${equippedFontClass}`}>{user.name.split(' ')[0]}</span>
        <ChevronDown
          size={15}
          className={`profile-menu-chevron ${open ? 'open' : ''}`}
          aria-hidden="true"
        />
      </button>

      {/* Floating Dropdown - Facebook & Shadcn style */}
      {open && menuPosition && document.querySelector('.app-shell') && createPortal((
        <div
          ref={dropdownRef}
          className="profile-dropdown-card"
          role="menu"
          aria-label="Opções da conta"
          style={{ position: 'fixed', top: menuPosition.top, right: menuPosition.right, width: menuPosition.width, maxWidth: 'calc(100vw - 20px)', maxHeight: menuPosition.maxHeight }}
        >
          {/* Header Card - Facebook-style clickable user identity */}
          <button
            type="button"
            className="profile-dropdown-header"
            onClick={() => handleAction(onOpenProfile)}
            role="menuitem"
          >
            <div className={`profile-header-avatar ${equippedBorderClass}`}>
              <span>{avatarDataUrl ? <img src={avatarDataUrl} alt="" /> : initials || <UserRound size={22} />}</span>
            </div>
            <div className="profile-header-info">
              <div className="profile-header-name-row">
                <strong className={`profile-header-name ${equippedFontClass}`}>{user.name}</strong>
                {user.role === 'ADMIN' && (
                  <span className="profile-badge-admin">Admin</span>
                )}
              </div>
              <span className="profile-header-email">{user.email}</span>
              <span className="profile-header-link">
                Ver perfil completo <ChevronRight size={14} aria-hidden="true" />
              </span>
            </div>
          </button>

          <div className="profile-dropdown-divider" />

          <div className="profile-menu-categories">
          <MenuCategory id="learning" title="Aprendizagem" description="Seu progresso e próximos passos" icon={BookOpen} open={openCategory === 'learning'} onToggle={() => toggleCategory('learning')}>
            <div className="profile-dropdown-section">
            <button
              type="button"
              className="profile-menu-item"
              onClick={() => handleAction(onOpenDashboard)}
              data-tour-target="dashboard"
              role="menuitem"
            >
              <span className="profile-item-icon blue">
                <LayoutDashboard size={18} />
              </span>
              <div className="profile-item-text">
                <span className="profile-item-title">Meu Painel</span>
                <span className="profile-item-subtitle">Estatísticas, nível e histórico</span>
              </div>
            </button>

            <button type="button" className="profile-menu-item" data-tour-target="review" onClick={() => handleAction(onOpenReview)} role="menuitem">
              <span className="profile-item-icon red"><RotateCcw size={18} /></span>
              <div className="profile-item-text"><span className="profile-item-title">Revisar erros</span><span className="profile-item-subtitle">Pratique questões que você errou</span></div>
            </button>
            <button type="button" className="profile-menu-item" onClick={() => handleAction(onOpenInsights)} role="menuitem">
              <span className="profile-item-icon blue"><ChartNoAxesCombined size={18} /></span>
              <div className="profile-item-text"><span className="profile-item-title">Progresso pessoal</span><span className="profile-item-subtitle">Categorias e atividade recente</span></div>
            </button>
            <button type="button" className="profile-menu-item" onClick={() => handleAction(onOpenKnowledgeMap)} role="menuitem">
              <span className="profile-item-icon green"><Brain size={18} aria-hidden="true" /></span>
              <div className="profile-item-text"><span className="profile-item-title">Mapa de domínio</span><span className="profile-item-subtitle">Domínio por matéria e temas para reforçar</span></div>
            </button>
            <button type="button" className="profile-menu-item" onClick={() => handleAction(onOpenProgressionTree)} role="menuitem">
              <span className="profile-item-icon purple"><GitBranch size={18} aria-hidden="true" /></span>
              <div className="profile-item-text"><span className="profile-item-title">Árvore de progressão</span><span className="profile-item-subtitle">Desbloqueie trilhas e conteúdos por matéria</span></div>
            </button>
            <button type="button" className="profile-menu-item" onClick={() => handleAction(onOpenDiagnosticMode)} role="menuitem">
              <span className="profile-item-icon orange"><ClipboardCheck size={18} aria-hidden="true" /></span>
              <div className="profile-item-text"><span className="profile-item-title">Modo diagnóstico</span><span className="profile-item-subtitle">Descubra seu nível inicial em cada matéria</span></div>
            </button>
            <button type="button" className="profile-menu-item" data-tour-target="daily" onClick={() => handleAction(onOpenDailyChallenge)} role="menuitem">
              <span className="profile-item-icon orange"><CalendarDays size={18} /></span>
              <div className="profile-item-text"><span className="profile-item-title">Desafio diário</span><span className="profile-item-subtitle">Ganhe XP e mantenha sua sequência</span></div>
            </button>
            </div>
          </MenuCategory>

          <MenuCategory id="play" title="Jogar e comunidade" description="Quizzes, trilhas e conversas" icon={Gamepad2} open={openCategory === 'play'} onToggle={() => toggleCategory('play')}>
            <div className="profile-dropdown-section">
            <button type="button" className="profile-menu-item" onClick={() => handleAction(onOpenTeacherMode)} role="menuitem">
              <span className="profile-item-icon teal"><GraduationCap size={18} aria-hidden="true" /></span>
              <div className="profile-item-text"><span className="profile-item-title">Modo professor</span><span className="profile-item-subtitle">Turmas, atividades e desempenho coletivo</span></div>
            </button>
            <button type="button" className="profile-menu-item" onClick={() => handleAction(onOpenQuizTrail)} role="menuitem">
              <span className="profile-item-icon blue"><Route size={18} aria-hidden="true" /></span>
              <div className="profile-item-text"><span className="profile-item-title">Trilha de quizzes</span><span className="profile-item-subtitle">Monte uma sequência de quizzes para jogar</span></div>
            </button>
            <button type="button" className="profile-menu-item" onClick={() => handleAction(onOpenGroupLearning)} role="menuitem">
              <span className="profile-item-icon teal"><UsersRound size={18} aria-hidden="true" /></span>
              <div className="profile-item-text"><span className="profile-item-title">Grupo de aprendizagem</span><span className="profile-item-subtitle">Crie salas e jogue em equipe por turnos</span></div>
            </button>
            <button type="button" className="profile-menu-item" onClick={() => handleAction(onOpenForum)} role="menuitem">
              <span className="profile-item-icon purple"><MessageSquareText size={18} aria-hidden="true" /></span>
              <div className="profile-item-text"><span className="profile-item-title">Fórum</span><span className="profile-item-subtitle">Converse com a comunidade de aprendizagem</span></div>
            </button>
            </div>
          </MenuCategory>

          <MenuCategory id="account" title="Perfil e criação" description="Sua presença e seus conteúdos" icon={UserRound} open={openCategory === 'account'} onToggle={() => toggleCategory('account')}>
            <div className="profile-dropdown-section">
            <button
              type="button"
              className="profile-menu-item"
              onClick={() => handleAction(onOpenPublicProfile)}
              role="menuitem"
            >
              <span className="profile-item-icon purple">
                <UserRound size={18} />
              </span>
              <div className="profile-item-text">
                <span className="profile-item-title">Perfil público</span>
                <span className="profile-item-subtitle">Veja como outras pessoas veem seu perfil</span>
              </div>
            </button>

            <button
              type="button"
              className="profile-menu-item"
              onClick={() => handleAction(onOpenFavorites)}
              role="menuitem"
            >
              <span className="profile-item-icon red">
                <Heart size={18} />
              </span>
              <div className="profile-item-text">
                <div className="profile-item-row">
                  <span className="profile-item-title">Quizzes Favoritos</span>
                  {favoritesCount > 0 && (
                    <span className="profile-count-pill">{favoritesCount}</span>
                  )}
                </div>
                <span className="profile-item-subtitle">Acesso rápido aos seus quizzes salvos</span>
              </div>
            </button>

            <button
              type="button"
              className="profile-menu-item"
              onClick={() => handleAction(onOpenMyStudio)}
              role="menuitem"
            >
              <span className="profile-item-icon orange">
                <Sparkles size={18} />
              </span>
              <div className="profile-item-text">
                <span className="profile-item-title">Estúdio de Criação</span>
                <span className="profile-item-subtitle">Gerenciar e criar quizzes próprios</span>
              </div>
            </button>

            </div>
          </MenuCategory>

          {user.role === 'ADMIN' && <MenuCategory id="admin" title="Administração" description="Ferramentas de gestão da plataforma" icon={ShieldCheck} open={openCategory === 'admin'} onToggle={() => toggleCategory('admin')}>
            <div className="profile-dropdown-section">
              <button type="button" className="profile-menu-item" onClick={() => handleAction(onOpenAdminNotifications)} role="menuitem"><span className="profile-item-icon orange"><Megaphone size={18} aria-hidden="true" /></span><div className="profile-item-text"><span className="profile-item-title">Notificações do sistema</span><span className="profile-item-subtitle">Enviar um aviso para os usuários</span></div></button>
              <button type="button" className="profile-menu-item" data-tour-target="admin" onClick={() => handleAction(onOpenAdminDashboard)} role="menuitem"><span className="profile-item-icon purple"><ShieldCheck size={18} /></span><div className="profile-item-text"><div className="profile-item-row"><span className="profile-item-title">Painel Administrativo</span><span className="profile-badge-admin-sm">ADMIN</span></div><span className="profile-item-subtitle">Visão global, contas e auditoria</span></div></button>
            </div>
          </MenuCategory>}

          <MenuCategory id="preferences" title="Aparência e acessibilidade" description="Personalize a leitura e o visual" icon={Palette} open={openCategory === 'preferences'} onToggle={() => toggleCategory('preferences')}>
            <div className="profile-dropdown-section">
            {/* Dark Mode Row with Switch */}
            <div className="profile-menu-item-row">
              <span className="profile-item-icon amber">
                {isDark ? <Sun size={18} /> : <Moon size={18} />}
              </span>
              <div className="profile-item-text">
                <span className="profile-item-title">Modo escuro</span>
                <span className="profile-item-subtitle">Alternar iluminação da interface</span>
              </div>
              <button
                type="button"
                className={`profile-switch-btn ${isDark ? 'active' : ''}`}
                onClick={onToggleDark}
                role="switch"
                aria-checked={isDark}
                aria-label="Ativar ou desativar modo escuro"
              >
                <span className="profile-switch-thumb" />
              </button>
            </div>

            {/* Theme Picker Row */}
            <div className="profile-palette-wrapper">
              <button
                type="button"
                className="profile-menu-item"
                data-tour-target="appearance"
                onClick={() => setPalettePickerOpen(prev => !prev)}
                aria-expanded={palettePickerOpen}
              >
                <span className="profile-item-icon teal">
                  <Palette size={18} />
                </span>
                <div className="profile-item-text">
                  <div className="profile-item-row">
                    <span className="profile-item-title">Paleta de Tema</span>
                    <span className="profile-palette-current">{currentTheme.name}</span>
                  </div>
                  <span className="profile-item-subtitle">Personalizar cores do layout</span>
                </div>
                <ChevronDown
                  size={14}
                  className={`profile-palette-chevron ${palettePickerOpen ? 'open' : ''}`}
                />
              </button>

              {palettePickerOpen && (
                <div className="profile-palette-grid" role="group" aria-label="Escolha um tema">
                  {themePresets.map(theme => (
                    <button
                      key={theme.id}
                      type="button"
                      className={`profile-palette-option ${palette === theme.id ? 'active' : ''}`}
                      onClick={() => onPaletteChange(theme.id)}
                      aria-pressed={palette === theme.id}
                    >
                      <span className="profile-palette-swatches">
                        {theme.colors.map(color => (
                          <i key={color} style={{ backgroundColor: color }} />
                        ))}
                      </span>
                      <span>{theme.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="profile-menu-item-row">
              <span className="profile-item-icon amber"><Contrast size={18} aria-hidden="true" /></span>
              <div className="profile-item-text">
                <span className="profile-item-title">Alto contraste</span>
                <span className="profile-item-subtitle">Reforce a leitura e os contornos</span>
              </div>
              <button
                type="button"
                className={`profile-switch-btn ${highContrast ? 'active' : ''}`}
                onClick={() => onHighContrastChange(!highContrast)}
                role="switch"
                aria-checked={highContrast}
                aria-label="Ativar ou desativar alto contraste"
              >
                <span className="profile-switch-thumb" />
              </button>
            </div>

            <div className="profile-font-scale-row">
              <span className="profile-item-icon teal"><Type size={18} aria-hidden="true" /></span>
              <div className="profile-item-text">
                <span className="profile-item-title">Tamanho do texto</span>
                <span className="profile-item-subtitle">Ajuste a leitura do site</span>
              </div>
              <div className="profile-font-scale-controls" role="group" aria-label="Ajustar tamanho do texto">
                <button type="button" aria-label="Diminuir tamanho do texto" title="Diminuir tamanho do texto" disabled={fontScale <= 80} onClick={() => onFontScaleChange(Math.max(80, fontScale - 10))}><Minus size={15} aria-hidden="true" /></button>
                <span aria-live="polite">{fontScale}%</span>
                <button type="button" aria-label="Aumentar tamanho do texto" title="Aumentar tamanho do texto" disabled={fontScale >= 150} onClick={() => onFontScaleChange(Math.min(150, fontScale + 10))}><Plus size={15} aria-hidden="true" /></button>
              </div>
            </div>
            </div>
          </MenuCategory>

          <MenuCategory id="help" title="Ajuda" description="Orientações para usar a plataforma" icon={HelpCircle} open={openCategory === 'help'} onToggle={() => toggleCategory('help')}>
            <div className="profile-dropdown-section">
              <button type="button" className="profile-menu-item profile-guide-item" data-tour-target="restart" onClick={() => handleAction(onOpenWelcomeGuide)} role="menuitem"><span className="profile-item-icon blue"><HelpCircle size={18} aria-hidden="true" /></span><div className="profile-item-text"><span className="profile-item-title">Refazer o guia</span><span className="profile-item-subtitle">Rever as principais funcionalidades</span></div></button>
              <a className="profile-menu-item profile-documentation-link" href="https://example.com/documentacao-tryhardquiz" target="_blank" rel="noopener noreferrer" role="menuitem" onClick={() => setOpen(false)}>
                <span className="profile-item-icon teal"><BookOpen size={18} aria-hidden="true" /></span>
                <span className="profile-item-text"><span className="profile-item-title">Documentação da plataforma</span><span className="profile-item-subtitle">Consultar o manual · link provisório</span></span>
              </a>
            </div>
          </MenuCategory>
          </div>

          <div className="profile-dropdown-divider" />

          {/* Footer - Logout Button */}
          <div className="profile-dropdown-footer">
            <button
              type="button"
              className="profile-logout-btn"
              onClick={() => handleAction(onLogout)}
              role="menuitem"
            >
              <span className="profile-logout-icon">
                <LogOut size={16} />
              </span>
              <span>Sair da conta</span>
            </button>
          </div>
        </div>
      ), document.querySelector('.app-shell')!)}
      {notificationsOpen && <section className="notification-popover" aria-label="Notificações do sistema">
        <div className="notification-popover-heading"><div><span className="eyebrow">CENTRAL DE AVISOS</span><strong>Notificações</strong></div>{unreadNotificationCount > 0 && <span>{unreadNotificationCount} não lida{unreadNotificationCount === 1 ? '' : 's'}</span>}</div>
        <div className="notification-list">
          {notifications.length ? notifications.map(notification => <article className={'notification-item' + (notification.read ? '' : ' unread')} key={notification.id}>
            <span className="notification-item-icon"><Megaphone size={16} aria-hidden="true" /></span>
            <div><strong>{notification.title}</strong><p>{notification.message}</p><time>{notificationDate(notification.createdAt)}</time>{!notification.read && <button type="button" className="notification-read-action" onClick={() => onMarkNotificationRead(notification.id)}>Marcar como lida</button>}</div>
          </article>) : <p className="notification-empty">Você não tem notificações no momento.</p>}
        </div>
        {user.role === 'ADMIN' && <button type="button" className="notification-admin-link" onClick={() => handleAction(onOpenAdminNotifications)}><Megaphone size={15} aria-hidden="true" /> Gerenciar notificações</button>}
      </section>}
    </div>
  );
}
