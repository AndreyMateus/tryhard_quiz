import { FormEvent, useEffect, useState } from 'react';
import { ExternalLink, Flag, MessageSquareText, Send, UserRound } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import type { ReportTarget } from './ReportDialog';

type ForumPost={id:string;authorId:string;authorName:string;avatarDataUrl:string|null;content:string;createdAt:string};
const dateLabel=(value:string)=>{const date=new Date(value.replace(' ','T')+(value.endsWith('Z')?'':'Z'));return Number.isNaN(date.getTime())?'Agora':date.toLocaleString('pt-BR',{dateStyle:'medium',timeStyle:'short'});};

export default function ForumPosts({userId,currentUserId,canCreate,onOpenProfile,onReport,onRequestLogin}:{userId?:string;currentUserId:string|null;canCreate:boolean;onOpenProfile:(id:string)=>void;onReport:(target:ReportTarget)=>void;onRequestLogin:()=>void}) {
  const [posts,setPosts]=useState<ForumPost[]>([]);
  const [content,setContent]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  const load=async()=>{
    setLoading(true);setError('');
    try{const query=new URLSearchParams({size:'40',page:'0'});if(userId)query.set('userId',userId);const response=await apiFetch('/api/forum/posts?'+query);if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível carregar as postagens.'));setPosts(await response.json() as ForumPost[]);}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível carregar as postagens.');}
    finally{setLoading(false);}
  };
  useEffect(()=>{void load();},[userId]);

  const submit=async(event:FormEvent)=>{
    event.preventDefault();if(!currentUserId){onRequestLogin();return;}
    const trimmed=content.trim();if(trimmed.length<2)return;
    setBusy(true);setError('');setNotice('');
    try{const response=await apiFetch('/api/forum/posts',{method:'POST',body:JSON.stringify({content:trimmed})});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível publicar.'));const created=await response.json() as ForumPost;setPosts(current=>[created,...current.filter(post=>post.id!==created.id)]);setContent('');setNotice('Postagem publicada no seu perfil público.');}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível publicar.');}
    finally{setBusy(false);}
  };

  return <section className="forum-posts" aria-label={userId?'Postagens deste perfil':'Postagens da comunidade'}>
    {canCreate&&<form className="forum-composer" onSubmit={submit}><label htmlFor="forum-post-content"><MessageSquareText size={18} aria-hidden="true"/><span>Compartilhe algo com a comunidade</span></label><textarea id="forum-post-content" maxLength={2000} minLength={2} rows={4} value={content} onChange={event=>setContent(event.target.value)} placeholder="O que você está aprendendo, pensando ou quer conversar?"/><div><small>{content.length}/2000 · sua publicação ficará vinculada ao seu perfil público</small><button className="primary-btn" type="submit" disabled={busy||content.trim().length<2}><Send size={15} aria-hidden="true"/>{busy?'Publicando…':'Publicar'}</button></div></form>}
    {notice&&<p className="forum-message success" role="status">{notice}</p>}{error&&<p className="forum-message error" role="alert">{error}</p>}
    {loading?<p className="forum-empty" role="status">Carregando postagens…</p>:posts.length?<div className="forum-post-list">{posts.map(post=><article className="forum-post-card" key={post.id}><header><button className="forum-author" type="button" onClick={()=>onOpenProfile(post.authorId)}><span>{post.avatarDataUrl?<img src={post.avatarDataUrl} alt=""/>:<UserRound size={18} aria-hidden="true"/>}</span><strong>{post.authorName}</strong><ExternalLink size={13} aria-hidden="true"/></button><time dateTime={post.createdAt}>{dateLabel(post.createdAt)}</time></header><p className="forum-post-content">{post.content}</p><footer><button type="button" className="forum-report-button" onClick={()=>onReport({targetType:'POST',targetId:post.id,targetLabel:post.content.length>80?`${post.content.slice(0,77)}…`:post.content})}><Flag size={14} aria-hidden="true"/> Denunciar postagem</button><button type="button" className="forum-profile-button" onClick={()=>onOpenProfile(post.authorId)}>Ver perfil público <ExternalLink size={13}/></button></footer></article>)}</div>:<div className="forum-empty"><MessageSquareText size={25} aria-hidden="true"/><strong>Ainda não há postagens</strong><span>{canCreate?'Publique algo para iniciar a conversa.':'As publicações deste perfil aparecerão aqui.'}</span></div>}
  </section>;
}
