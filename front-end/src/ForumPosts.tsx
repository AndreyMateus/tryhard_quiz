import { CSSProperties, FormEvent, ReactNode, useEffect, useState } from 'react';
import { ExternalLink, Flag, MessageSquareText, Reply, Send, UserRound } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import type { ReportTarget } from './ReportDialog';

type ForumPost={id:string;authorId:string;authorName:string;avatarDataUrl:string|null;content:string;createdAt:string};
type ForumComment={id:string;postId:string;parentCommentId:string|null;authorId:string;authorName:string;avatarDataUrl:string|null;content:string;createdAt:string};
const dateLabel=(value:string)=>{const date=new Date(value.replace(' ','T')+(value.endsWith('Z')?'':'Z'));return Number.isNaN(date.getTime())?'Agora':date.toLocaleString('pt-BR',{dateStyle:'medium',timeStyle:'short'});};

export default function ForumPosts({userId,currentUserId,canCreate,onOpenProfile,onReport,onRequestLogin}:{userId?:string;currentUserId:string|null;canCreate:boolean;onOpenProfile:(id:string)=>void;onReport:(target:ReportTarget)=>void;onRequestLogin:()=>void}) {
  const [posts,setPosts]=useState<ForumPost[]>([]);
  const [content,setContent]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [openCommentPost,setOpenCommentPost]=useState('');
  const [commentsByPost,setCommentsByPost]=useState<Record<string,ForumComment[]>>({});
  const [commentsLoading,setCommentsLoading]=useState('');
  const [commentDraft,setCommentDraft]=useState('');
  const [replyTarget,setReplyTarget]=useState<{id:string;authorName:string}|null>(null);
  const [commentBusy,setCommentBusy]=useState(false);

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

  const toggleComments=async(postId:string)=>{
    if(openCommentPost===postId){setOpenCommentPost('');setReplyTarget(null);return;}
    setOpenCommentPost(postId);setReplyTarget(null);setCommentDraft('');
    if(commentsByPost[postId])return;
    setCommentsLoading(postId);
    try{const response=await apiFetch(`/api/forum/posts/${encodeURIComponent(postId)}/comments`);if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível carregar os comentários.'));const comments=await response.json() as ForumComment[];setCommentsByPost(current=>({...current,[postId]:comments}));}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível carregar os comentários.');}
    finally{setCommentsLoading('');}
  };

  const submitComment=async(event:FormEvent,postId:string)=>{
    event.preventDefault();if(!currentUserId){onRequestLogin();return;}
    const text=commentDraft.trim();if(text.length<2)return;
    setCommentBusy(true);setError('');
    try{const response=await apiFetch(`/api/forum/posts/${encodeURIComponent(postId)}/comments`,{method:'POST',body:JSON.stringify({content:text,parentCommentId:replyTarget?.id??null})});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível publicar o comentário.'));const created=await response.json() as ForumComment;setCommentsByPost(current=>({...current,[postId]:[...(current[postId]??[]),created]}));setCommentDraft('');setReplyTarget(null);}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível publicar o comentário.');}
    finally{setCommentBusy(false);}
  };

  const renderComment=(comment:ForumComment,all:ForumComment[],depth=0):ReactNode=>{
    const children=all.filter(child=>child.parentCommentId===comment.id);
    const indent=Math.min(depth,3)*14;
    return <div className="forum-comment-branch" key={comment.id} style={{'--forum-comment-indent':`${indent}px`} as CSSProperties}>
      <article className="forum-comment"><button className="forum-comment-author" type="button" onClick={()=>onOpenProfile(comment.authorId)}>{comment.avatarDataUrl?<img src={comment.avatarDataUrl} alt=""/>:<UserRound size={14} aria-hidden="true"/>}<strong>{comment.authorName}</strong></button><time dateTime={comment.createdAt}>{dateLabel(comment.createdAt)}</time><p>{comment.content}</p><button className="forum-reply-button" type="button" onClick={()=>{setReplyTarget({id:comment.id,authorName:comment.authorName});setCommentDraft('');}}><Reply size={13} aria-hidden="true"/> Responder</button></article>
      {children.map(child=>renderComment(child,all,depth+1))}
    </div>;
  };

  return <section className="forum-posts" aria-label={userId?'Postagens deste perfil':'Postagens da comunidade'}>
    {canCreate&&<form className="forum-composer" onSubmit={submit}><label htmlFor="forum-post-content"><MessageSquareText size={18} aria-hidden="true"/><span>Compartilhe algo com a comunidade</span></label><textarea id="forum-post-content" maxLength={2000} minLength={2} rows={4} value={content} onChange={event=>setContent(event.target.value)} placeholder="O que você está aprendendo, pensando ou quer conversar?"/><div><small>{content.length}/2000 · sua publicação ficará vinculada ao seu perfil público</small><button className="primary-btn" type="submit" disabled={busy||content.trim().length<2}><Send size={15} aria-hidden="true"/>{busy?'Publicando…':'Publicar'}</button></div></form>}
    {notice&&<p className="forum-message success" role="status">{notice}</p>}{error&&<p className="forum-message error" role="alert">{error}</p>}
    {loading?<p className="forum-empty" role="status">Carregando postagens…</p>:posts.length?<div className="forum-post-list">{posts.map(post=><article className="forum-post-card" key={post.id}><header><button className="forum-author" type="button" onClick={()=>onOpenProfile(post.authorId)}><span>{post.avatarDataUrl?<img src={post.avatarDataUrl} alt=""/>:<UserRound size={18} aria-hidden="true"/>}</span><strong>{post.authorName}</strong><ExternalLink size={13} aria-hidden="true"/></button><time dateTime={post.createdAt}>{dateLabel(post.createdAt)}</time></header><p className="forum-post-content">{post.content}</p><footer><button type="button" className="forum-report-button" onClick={()=>onReport({targetType:'POST',targetId:post.id,targetLabel:post.content.length>80?`${post.content.slice(0,77)}…`:post.content})}><Flag size={14} aria-hidden="true"/> Denunciar postagem</button><button type="button" className="forum-profile-button" onClick={()=>onOpenProfile(post.authorId)}>Ver perfil público <ExternalLink size={13}/></button><button type="button" className="forum-profile-button" aria-expanded={openCommentPost===post.id} onClick={()=>void toggleComments(post.id)}><MessageSquareText size={14} aria-hidden="true"/> {openCommentPost===post.id?'Ocultar comentários':'Comentários'}{commentsByPost[post.id]?.length?` (${commentsByPost[post.id].length})`:''}</button></footer>
      {openCommentPost===post.id&&<section className="forum-comments" aria-label={`Comentários em ${post.authorName}`}>
        {commentsLoading===post.id?<p className="forum-comments-empty" role="status">Carregando comentários…</p>:<div className="forum-comment-thread">{(commentsByPost[post.id]??[]).filter(comment=>!comment.parentCommentId||!(commentsByPost[post.id]??[]).some(parent=>parent.id===comment.parentCommentId)).map(comment=>renderComment(comment,commentsByPost[post.id]??[]))}{!(commentsByPost[post.id]?.length)&&<p className="forum-comments-empty">Seja a primeira pessoa a comentar.</p>}</div>}
        <form className="forum-comment-composer" onSubmit={event=>void submitComment(event,post.id)}>{replyTarget&&<div className="forum-replying"><span>Respondendo a <strong>{replyTarget.authorName}</strong></span><button type="button" onClick={()=>setReplyTarget(null)} aria-label="Cancelar resposta">Cancelar</button></div>}<div><textarea aria-label={replyTarget?'Escreva uma resposta':'Escreva um comentário'} rows={2} maxLength={1000} value={commentDraft} onChange={event=>setCommentDraft(event.target.value)} placeholder={replyTarget?`Responder a ${replyTarget.authorName}…`:'Escreva um comentário…'}/><button className="primary-btn" type="submit" disabled={commentBusy||commentDraft.trim().length<2}>{commentBusy?'Enviando…':<><Send size={14} aria-hidden="true"/> Comentar</>}</button></div></form>
      </section>}
    </article>)}</div>:<div className="forum-empty"><MessageSquareText size={25} aria-hidden="true"/><strong>Ainda não há postagens</strong><span>{canCreate?'Publique algo para iniciar a conversa.':'As publicações deste perfil aparecerão aqui.'}</span></div>}
  </section>;
}
