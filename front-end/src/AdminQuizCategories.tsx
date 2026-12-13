import { FormEvent, useEffect, useState } from 'react';
import { Check, Pencil, Plus, Tags, Trash2, X } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import AdminInfoTooltip from './AdminInfoTooltip';

type QuizCategory={id:string;name:string;active:boolean;quizCount:number;createdAt:string};

export default function AdminQuizCategories({onChanged}:{onChanged:()=>void}){
  const [categories,setCategories]=useState<QuizCategory[]>([]);
  const [name,setName]=useState('');
  const [editing,setEditing]=useState<string|null>(null);
  const [editName,setEditName]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  const load=async()=>{
    setLoading(true);setError('');
    try{const response=await apiFetch('/api/admin/quiz-categories');if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível carregar as categorias.'));setCategories(await response.json() as QuizCategory[]);}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível carregar as categorias.');}
    finally{setLoading(false);}
  };
  useEffect(()=>{void load();},[]);

  const create=async(event:FormEvent)=>{
    event.preventDefault();const value=name.trim();if(value.length<2)return;
    setBusy('create');setError('');setNotice('');
    try{const response=await apiFetch('/api/admin/quiz-categories',{method:'POST',body:JSON.stringify({name:value})});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível criar a categoria.'));const created=await response.json() as QuizCategory;setCategories(current=>[...current,created].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')));setName('');setNotice(`Categoria “${created.name}” cadastrada.`);onChanged();}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível criar a categoria.');}
    finally{setBusy('');}
  };

  const rename=async(category:QuizCategory)=>{
    const value=editName.trim();if(value.length<2)return;
    setBusy(category.id);setError('');setNotice('');
    try{const response=await apiFetch(`/api/admin/quiz-categories/${encodeURIComponent(category.id)}`,{method:'PUT',body:JSON.stringify({name:value})});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível renomear a categoria.'));const saved=await response.json() as QuizCategory;setCategories(current=>current.map(item=>item.id===saved.id?saved:item).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')));setEditing(null);setNotice(`Categoria renomeada para “${saved.name}”.`);onChanged();}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível renomear a categoria.');}
    finally{setBusy('');}
  };

  const toggle=async(category:QuizCategory)=>{
    setBusy(category.id);setError('');setNotice('');
    try{const response=await apiFetch(`/api/admin/quiz-categories/${encodeURIComponent(category.id)}/status`,{method:'PATCH',body:JSON.stringify({active:!category.active})});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível alterar o estado.'));const saved=await response.json() as QuizCategory;setCategories(current=>current.map(item=>item.id===saved.id?saved:item));setNotice(saved.active?`“${saved.name}” está disponível para novos quizzes.`:`“${saved.name}” foi ocultada dos novos quizzes.`);onChanged();}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível alterar o estado.');}
    finally{setBusy('');}
  };

  const remove=async(category:QuizCategory)=>{
    if(category.quizCount>0)return;
    setBusy(category.id);setError('');setNotice('');
    try{const response=await apiFetch(`/api/admin/quiz-categories/${encodeURIComponent(category.id)}`,{method:'DELETE'});if(!response.ok)throw new Error(await responseMessage(response,'Não foi possível excluir a categoria.'));setCategories(current=>current.filter(item=>item.id!==category.id));setNotice(`Categoria “${category.name}” excluída.`);onChanged();}
    catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível excluir a categoria.');}
    finally{setBusy('');}
  };

  return <section className="admin-quiz-categories" aria-labelledby="admin-quiz-categories-title">
    <header><span className="admin-category-icon"><Tags size={19} aria-hidden="true"/></span><div><span className="eyebrow">CATÁLOGO DE CONTEÚDO</span><h2 id="admin-quiz-categories-title">Categorias de quizzes<AdminInfoTooltip text="Categorias ativas aparecem nos formulários de criação. A contagem mostra quantos quizzes existentes usam cada categoria; categorias vinculadas não podem ser excluídas." /></h2><p>Cadastre e organize as categorias disponíveis nos formulários de criação de quizzes.</p></div></header>
    <form className="admin-category-create" onSubmit={event=>void create(event)}><label htmlFor="admin-category-new">Nova categoria</label><div><input id="admin-category-new" value={name} onChange={event=>setName(event.target.value)} minLength={2} maxLength={60} placeholder="Ex.: Matemática" required/><button className="primary-btn" type="submit" disabled={busy==='create'||name.trim().length<2}><Plus size={16}/>{busy==='create'?'Salvando…':'Adicionar categoria'}</button></div></form>
    {error&&<p className="admin-category-message error" role="alert">{error}</p>}{notice&&<p className="admin-category-message success" role="status">{notice}</p>}
    {loading?<p className="admin-category-empty" role="status">Carregando categorias…</p>:categories.length?<div className="admin-category-list">{categories.map(category=><article key={category.id}>
      {editing===category.id?<form className="admin-category-edit" onSubmit={event=>{event.preventDefault();void rename(category);}}><input aria-label={`Nome da categoria ${category.name}`} value={editName} onChange={event=>setEditName(event.target.value)} maxLength={60} minLength={2} required autoFocus/><button className="table-action" type="submit" disabled={busy===category.id||editName.trim().length<2} aria-label="Salvar nome"><Check size={15}/></button><button className="table-action" type="button" onClick={()=>setEditing(null)} aria-label="Cancelar edição"><X size={15}/></button></form>:<div className="admin-category-name"><strong>{category.name}</strong><small>{category.quizCount} {category.quizCount===1?'quiz vinculado':'quizzes vinculados'}<AdminInfoTooltip text="Quantidade de quizzes já cadastrados que usam esta categoria." /></small></div>}
      <span className={'admin-category-status '+(category.active?'active':'inactive')}>{category.active?'Ativa':'Inativa'}<AdminInfoTooltip text={category.active?'Disponível para seleção em novos quizzes.':'Oculta dos novos cadastros; quizzes existentes permanecem preservados.'} /></span>
      <div className="admin-category-actions">{editing!==category.id&&<button className="table-action" type="button" onClick={()=>{setEditing(category.id);setEditName(category.name);}} aria-label={`Renomear ${category.name}`}><Pencil size={15}/></button>}<button className="table-action" type="button" disabled={busy===category.id} onClick={()=>void toggle(category)} aria-label={category.active?`Desativar ${category.name}`:`Ativar ${category.name}`}>{category.active?'Desativar':'Ativar'}</button><button className="table-action danger" type="button" disabled={busy===category.id||category.quizCount>0} title={category.quizCount>0?'Categorias vinculadas a quizzes não podem ser excluídas. Desative para removê-las dos novos cadastros.':'Excluir categoria'} onClick={()=>void remove(category)} aria-label={`Excluir ${category.name}`}><Trash2 size={15}/></button></div>
    </article>)}</div>:<p className="admin-category-empty">Nenhuma categoria cadastrada. Adicione a primeira categoria para liberar o cadastro de quizzes.</p>}
    <p className="admin-category-footnote">Categorias usadas em quizzes não podem ser excluídas. Desative-as para impedir que apareçam em novos cadastros; quizzes existentes continuam preservados.</p>
  </section>;
}
