import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CalendarCheck2, ChartNoAxesCombined, CircleHelp, Filter, Flame, Palette, Search, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SessionUser } from './api';

type TourStep = { id: string; eyebrow: string; title: string; description: string; details: string[]; Icon: LucideIcon; target: string; fallback?: string; mobileTarget?: string };

export default function WelcomeTour({ user, onClose, stepId, onStepChange }: { user: SessionUser; onClose: () => void; stepId: string; onStepChange: (stepId: string) => void }) {
  const steps: TourStep[] = [
    { id: 'search', eyebrow: 'BIBLIOTECA', title: 'Comece pela busca', description: 'Use a busca no topo da página para encontrar quizzes por assunto ou título.', details: ['A busca fica disponível enquanto você navega pela biblioteca.'], Icon: Search, target: '#header-quiz-search' },
    { id: 'categories', eyebrow: 'FILTROS', title: 'Explore por assunto', description: 'Filtre a biblioteca por categoria e dificuldade para encontrar uma prática que combine com você.', details: ['Você pode combinar a busca com os filtros da biblioteca.'], Icon: Filter, target: '.category-tabs', fallback: '#explorar .section-top' },
    { id: 'practice', eyebrow: 'PRÁTICA', title: 'Escolha um quiz e pratique', description: 'Abra um quiz para responder uma pergunta de cada vez e ver explicações ao concluir.', details: ['Suas tentativas ficam salvas no histórico e ajudam a acumular XP.'], Icon: BookOpen, target: '.quiz-grid .play-btn', fallback: '.empty-state .primary-btn' },
    { id: 'reel', eyebrow: 'MODOS DE JOGO', title: 'Experimente os modos Reel', description: 'O Reel apresenta perguntas em sequência. O TryHard Reel reforça as categorias em que você erra.', details: ['No celular, este acesso fica dentro do menu de navegação.'], Icon: Flame, target: '.reel-nav-link', mobileTarget: '.mobile-nav-drawer .reel-mobile' },
    { id: 'profile', eyebrow: 'SUA CONTA', title: 'Abra seu menu de perfil', description: 'Aqui você acessa seu painel, quizzes favoritos, perfil público e preferências da conta.', details: ['Ajustes de tema, contraste e tamanho do texto também ficam nesse menu.'], Icon: UserRound, target: '[data-tour-target="profile-trigger"]' },
    { id: 'dashboard', eyebrow: 'PROGRESSO', title: 'Consulte seu painel', description: 'O painel reúne tentativas, aproveitamento, nível, XP e quizzes criados por você.', details: ['Acesse o painel por esta opção no menu de perfil.'], Icon: ChartNoAxesCombined, target: '.profile-dropdown-card [data-tour-target="dashboard"]' },
    { id: 'review', eyebrow: 'REVISÃO', title: 'Volte às questões que errou', description: 'A revisão reúne perguntas erradas. Quando você acerta uma delas, ela sai da sua fila.', details: ['A revisão ajuda a transformar um erro em uma nova tentativa de aprendizado.'], Icon: Sparkles, target: '.profile-dropdown-card [data-tour-target="review"]' },
    { id: 'daily', eyebrow: 'ROTINA DE ESTUDO', title: 'Faça o desafio diário', description: 'Complete o quiz do dia para ganhar XP bônus e acompanhar sua sequência de dias.', details: ['O desafio do dia é igual para todos os jogadores.'], Icon: CalendarCheck2, target: '.profile-dropdown-card [data-tour-target="daily"]' },
    ...(user.role === 'ADMIN' ? [{ id: 'admin', eyebrow: 'ADMINISTRAÇÃO', title: 'Acesse as ferramentas administrativas', description: 'O painel administrativo mostra indicadores da comunidade e oferece acesso à gestão de quizzes e denúncias.', details: ['Você também encontra os comunicados do sistema no menu de perfil.'], Icon: ShieldCheck, target: '.profile-dropdown-card [data-tour-target="admin"]' }] : []),
    { id: 'appearance', eyebrow: 'PERSONALIZAÇÃO', title: 'Ajuste a aparência', description: 'Escolha uma paleta, alterne o contraste e ajuste o tamanho do texto nas preferências do perfil.', details: ['As preferências ficam salvas neste navegador.'], Icon: Palette, target: '.profile-dropdown-card [data-tour-target="appearance"]' },
    { id: 'restart', eyebrow: 'GUIA', title: 'Refaça este guia quando quiser', description: 'Depois de concluir, use esta opção no menu de perfil para rever os principais recursos.', details: ['Você pode pular qualquer etapa ou voltar para uma anterior.'], Icon: CircleHelp, target: '.profile-dropdown-card [data-tour-target="restart"]' }
  ];
  const initialIndex = Math.max(0, steps.findIndex(step => step.id === stepId));
  const [index, setIndex] = useState(initialIndex);
  const [spotlight, setSpotlight] = useState<DOMRect | null>(null);
  const [spotlightRevision, setSpotlightRevision] = useState(0);
  const [popup, setPopup] = useState({ left: 16, top: 16 });
  const indexRef = useRef(index);
  const popupRef = useRef<HTMLElement>(null);
  const highlightedRef = useRef<Element | null>(null);
  const current = steps[index];
  indexRef.current = index;
  const last = index === steps.length - 1;
  const closeRef = useRef(onClose);
  const stepChangeRef = useRef(onStepChange);
  closeRef.current = onClose;
  stepChangeRef.current = onStepChange;

  const goTo = (next: number) => {
    const bounded = Math.max(0, Math.min(steps.length - 1, next));
    setIndex(bounded);
    stepChangeRef.current(steps[bounded].id);
  };

  useEffect(() => { stepChangeRef.current(steps[initialIndex].id); }, []);

  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    const visibleTarget = (selector: string) => Array.from(document.querySelectorAll(selector)).find(element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden') ?? null;
    const reveal = () => {
      if (cancelled) return;
      const target = visibleTarget(current.target) ?? (current.mobileTarget ? visibleTarget(current.mobileTarget) : null) ?? (current.fallback ? visibleTarget(current.fallback) : null);
      if (!target) {
        if (frame++ < 24) window.requestAnimationFrame(reveal);
        return;
      }
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      window.requestAnimationFrame(() => {
        if (cancelled) return;
        highlightedRef.current?.classList.remove('tour-current-target');
        highlightedRef.current = target;
        target.classList.add('tour-current-target');
        setSpotlight(target.getBoundingClientRect());
        setSpotlightRevision(value => value + 1);
      });
    };
    const onResize = () => { frame = 0; stepChangeRef.current(current.id); window.requestAnimationFrame(reveal); };
    reveal();
    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
      highlightedRef.current?.classList.remove('tour-current-target');
      highlightedRef.current = null;
      setSpotlight(null);
    };
  }, [current.id]);

  useEffect(() => {
    if (!spotlight) return;
    const update = () => {
      const target = highlightedRef.current;
      if (!target) return;
      setSpotlight(target.getBoundingClientRect());
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const popupWidth = Math.min(390, viewportWidth - 24);
      const popupHeight = popupRef.current?.getBoundingClientRect().height ?? 300;
      const rect = target.getBoundingClientRect();
      let left = Math.max(12, Math.min(viewportWidth - popupWidth - 12, rect.right + 18));
      if (rect.right + 18 + popupWidth > viewportWidth - 12 && rect.left - popupWidth - 18 >= 12) left = rect.left - popupWidth - 18;
      if (viewportWidth <= 700) left = 12;
      let top = Math.max(12, Math.min(viewportHeight - popupHeight - 12, rect.top + rect.height / 2 - popupHeight / 2));
      if (viewportWidth <= 700) top = rect.top < viewportHeight / 2 ? viewportHeight - popupHeight - 12 : 12;
      setPopup({ left, top });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => { window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [current.id, spotlightRevision]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    popupRef.current?.querySelector<HTMLElement>('button')?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return; }
      if (event.key === 'ArrowRight') { event.preventDefault(); goTo(indexRef.current + 1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(indexRef.current - 1); }
      if (event.key !== 'Tab' || !popupRef.current) return;
      const focusable = Array.from(popupRef.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
      const first = focusable[0]; const lastFocusable = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); lastFocusable?.focus(); }
      else if (!event.shiftKey && document.activeElement === lastFocusable) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => { document.removeEventListener('keydown', handleKeyDown); previousFocus?.focus(); };
  }, []);

  const padding = 9;
  const rect = spotlight;
  const rectTop = Math.max(0, Math.min(window.innerHeight, (rect?.top ?? 0) - padding));
  const rectLeft = Math.max(0, Math.min(window.innerWidth, (rect?.left ?? 0) - padding));
  const rectRight = Math.max(rectLeft, Math.min(window.innerWidth, (rect?.right ?? 0) + padding));
  const rectBottom = Math.max(rectTop, Math.min(window.innerHeight, (rect?.bottom ?? 0) + padding));

  return <div className="product-tour-layer" aria-label="Guia de funcionalidades">
    {rect && <div className="product-tour-mask" aria-hidden="true">
      <div className="tour-mask-panel" style={{ top: 0, left: 0, width: '100vw', height: rectTop }} />
      <div className="tour-mask-panel" style={{ top: rectTop, left: 0, width: rectLeft, height: rectBottom - rectTop }} />
      <div className="tour-mask-panel" style={{ top: rectTop, left: rectRight, width: Math.max(0, window.innerWidth - rectRight), height: rectBottom - rectTop }} />
      <div className="tour-mask-panel" style={{ top: rectBottom, left: 0, width: '100vw', height: Math.max(0, window.innerHeight - rectBottom) }} />
      <div className="tour-hole-blocker" style={{ top: rectTop, left: rectLeft, width: rectRight - rectLeft, height: rectBottom - rectTop }} />
    </div>}
    <section className="product-tour-card" ref={popupRef} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-description" style={{ left: popup.left, top: popup.top }}>
      <div className="product-tour-card-top"><span className="product-tour-icon"><current.Icon size={22} aria-hidden="true" /></span><span className="product-tour-step-number">{index + 1} / {steps.length}</span></div>
      <span className="eyebrow">{current.eyebrow}</span>
      <h2 id="tour-title">{index === 0 ? `Boas-vindas, ${user.name.split(' ')[0]}!` : current.title}</h2>
      <p id="tour-description">{index === 0 ? 'Vamos percorrer a plataforma juntos, um recurso de cada vez.' : current.description}</p>
      <ul className="product-tour-details">{current.details.map(detail => <li key={detail}>{detail}</li>)}</ul>
      <div className="product-tour-progress" aria-label={`Etapa ${index + 1} de ${steps.length}`}>
        {steps.map((step, stepIndex) => <span key={step.id} className={stepIndex === index ? 'active' : stepIndex < index ? 'done' : ''} />)}
      </div>
      <footer className="product-tour-actions">
        <button className="secondary-btn product-tour-skip" type="button" onClick={() => closeRef.current()}>Pular</button>
        <div>
          {index > 0 && <button className="secondary-btn" type="button" onClick={() => goTo(index - 1)}><ArrowLeft size={16} aria-hidden="true" /> Voltar</button>}
          <button className="primary-btn" type="button" onClick={() => last ? closeRef.current() : goTo(index + 1)}>{last ? 'Concluir' : 'Próximo'} {!last && <ArrowRight size={16} aria-hidden="true" />}</button>
        </div>
      </footer>
    </section>
  </div>;
}
