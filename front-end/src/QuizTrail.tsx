import { useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Check, ListPlus, Play, Search, Trash2 } from 'lucide-react';

export type TrailQuiz = { id:string; title:string; category:string; difficulty:string; questionCount:number };

export default function QuizTrail({quizzes,selectedIds,onSelectedIdsChange,onStart,onClose}:{quizzes:TrailQuiz[];selectedIds:string[];onSelectedIdsChange:(ids:string[])=>void;onStart:(ids:string[])=>void;onClose:()=>void}) {
  const [search,setSearch]=useState('');
  const selected=useMemo(()=>selectedIds.map(id=>quizzes.find(quiz=>quiz.id===id)).filter((quiz):quiz is TrailQuiz=>Boolean(quiz)),[selectedIds,quizzes]);
  const available=useMemo(()=>quizzes.filter(quiz=>!selectedIds.includes(quiz.id)&&`${quiz.title} ${quiz.category}`.toLowerCase().includes(search.toLowerCase())),[quizzes,selectedIds,search]);
  const add=(id:string)=>onSelectedIdsChange([...selectedIds,id]);
  const remove=(id:string)=>onSelectedIdsChange(selectedIds.filter(value=>value!==id));
  const move=(index:number,offset:number)=>{
    const next=[...selectedIds]; const destination=index+offset;
    if(destination<0||destination>=next.length)return;
    [next[index],next[destination]]=[next[destination],next[index]];
    onSelectedIdsChange(next);
  };

  return <main id="main-content" tabIndex={-1} className="quiz-trail-page">
    <header className="quiz-trail-heading"><button className="quiz-trail-back" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true"/> Voltar</button><div><span className="eyebrow"><ListPlus size={15} aria-hidden="true"/> JOGUE NO SEU RITMO</span><h1>Trilha de quizzes</h1><p>Monte uma sequência com os quizzes que deseja jogar. Ao concluir cada etapa, avance para a próxima.</p></div></header>
    <div className="quiz-trail-layout">
      <section className="quiz-trail-picker" aria-labelledby="trail-picker-heading"><header><span className="quiz-trail-icon"><BookOpen size={19} aria-hidden="true"/></span><div><h2 id="trail-picker-heading">Escolha seus quizzes</h2><p>Adicione os quizzes na ordem em que quer jogá-los.</p></div></header>
        <label className="quiz-trail-search"><Search size={17} aria-hidden="true"/><span className="visually-hidden">Buscar quizzes</span><input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Buscar por quiz ou matéria"/></label>
        <div className="quiz-trail-available" role="list" aria-label="Quizzes disponíveis">
          {available.length?available.map(quiz=><article key={quiz.id} className="quiz-trail-available-item"><span className="quiz-trail-number"><BookOpen size={16} aria-hidden="true"/></span><div><strong>{quiz.title}</strong><small>{quiz.category} · {quiz.difficulty} · {quiz.questionCount} questões</small></div><button type="button" className="quiz-trail-add" aria-label={`Adicionar ${quiz.title}`} onClick={()=>add(quiz.id)}><ListPlus size={17}/><span>Adicionar</span></button></article>):<div className="quiz-trail-empty">{quizzes.length?'Nenhum quiz encontrado.':'Nenhum quiz disponível no momento.'}</div>}
        </div>
      </section>
      <section className="quiz-trail-sequence" aria-labelledby="trail-sequence-heading"><header><span className="quiz-trail-icon purple"><Play size={18} aria-hidden="true"/></span><div><h2 id="trail-sequence-heading">Sua sequência</h2><p>{selected.length} quiz{selected.length===1?'':'zes'} · arrume a ordem antes de começar</p></div><span className="quiz-trail-count">{selected.length}</span></header>
        {selected.length?<ol className="quiz-trail-selected">{selected.map((quiz,index)=><li key={quiz.id}><span className="quiz-trail-step">{index+1}</span><div><strong>{quiz.title}</strong><small>{quiz.category} · {quiz.questionCount} questões</small></div><div className="quiz-trail-controls"><button type="button" aria-label={`Mover ${quiz.title} para cima`} title="Mover para cima" disabled={index===0} onClick={()=>move(index,-1)}><ArrowUp size={15} aria-hidden="true"/></button><button type="button" aria-label={`Mover ${quiz.title} para baixo`} title="Mover para baixo" disabled={index===selected.length-1} onClick={()=>move(index,1)}><ArrowDown size={15} aria-hidden="true"/></button><button type="button" className="remove" aria-label={`Remover ${quiz.title}`} title="Remover da trilha" onClick={()=>remove(quiz.id)}><Trash2 size={15} aria-hidden="true"/></button></div></li>)}</ol>:<div className="quiz-trail-empty sequence-empty"><ListPlus size={23}/><strong>Adicione quizzes para formar sua trilha</strong><span>Os itens serão jogados na ordem exibida aqui.</span></div>}
        <div className="quiz-trail-footer"><p><Check size={15} aria-hidden="true"/> Seu progresso de cada quiz será salvo individualmente.</p><button type="button" className="primary-btn" disabled={selected.length<2} onClick={()=>onStart(selected.map(quiz=>quiz.id))}>{selected.length<2?'Adicione ao menos 2 quizzes':'Começar trilha'} <ArrowRight size={17} aria-hidden="true"/></button></div>
      </section>
    </div>
  </main>;
}
