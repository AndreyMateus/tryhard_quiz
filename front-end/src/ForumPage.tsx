import { ArrowLeft, MessagesSquare } from 'lucide-react';
import ForumPosts from './ForumPosts';
import type { ReportTarget } from './ReportDialog';
import type { SessionUser } from './api';

export default function ForumPage({user,onClose,onOpenProfile,onReport,onRequestLogin}:{user:SessionUser|null;onClose:()=>void;onOpenProfile:(id:string)=>void;onReport:(target:ReportTarget)=>void;onRequestLogin:()=>void}) {
  return <main id="main-content" tabIndex={-1} className="forum-page"><button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true"/> Voltar à biblioteca</button><header className="forum-heading"><span className="forum-heading-icon"><MessagesSquare size={23} aria-hidden="true"/></span><div><span className="eyebrow">CONVERSAS DA COMUNIDADE</span><h1>Fórum de aprendizagem</h1><p>Compartilhe ideias, dúvidas e descobertas. Cada postagem aparece junto ao perfil público de quem publicou.</p></div></header><ForumPosts currentUserId={user?.id??null} canCreate={Boolean(user)} onOpenProfile={onOpenProfile} onReport={onReport} onRequestLogin={onRequestLogin}/></main>;
}
