import { FormEvent, useEffect, useState } from 'react';
import { ArrowLeft, Edit3, Plus, PlusCircle, Search, Trash2 } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import Breadcrumbs from './Breadcrumbs';
import AdminInfoTooltip from './AdminInfoTooltip';

type OptionDraft = { text: string; correct: boolean };
type QuestionDraft = { text: string; explanation: string; options: OptionDraft[] };
type QuizRow = { id: string; title: string; description: string; category: string; questionCount: number; authorName: string; approvalStatus: 'APPROVED'|'PENDING'|'REJECTED' };
type QuizDetails = QuizRow & { description: string; difficulty: 'Fácil' | 'Médio' | 'Difícil'; time: number; coverDataUrl: string | null; questions: { text: string; explanation: string; options: OptionDraft[] }[] };
const newQuestion = (): QuestionDraft => ({ text: '', explanation: '', options: [{ text: '', correct: true }, { text: '', correct: false }] });
const defaultCover = '/default-quiz-cover.png';

function optimizeCover(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('O arquivo selecionado não é uma imagem válida.'));
      image.onload = () => {
        const scale = Math.min(1, 1200 / image.width, 675 / image.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        if (!context) { reject(new Error('Não foi possível processar a imagem.')); return; }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        if (dataUrl.length > 700_000) { reject(new Error('A capa ficou muito grande. Escolha uma imagem menor.')); return; }
        resolve(dataUrl);
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function AdminStudio({ onClose, onChanged, scope = 'admin', initialQuizId }: { onClose: () => void; onChanged: () => void; scope?: 'admin' | 'mine'; initialQuizId?: string }) {
  const base = scope === 'admin' ? '/api/admin/quizzes' : '/api/my/quizzes';
  const [quizzes, setQuizzes] = useState<QuizRow[]>([]);
  const [quizSearch, setQuizSearch] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<'Fácil' | 'Médio' | 'Difícil'>('Fácil');
  const [time, setTime] = useState(20);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [questions, setQuestions] = useState<QuestionDraft[]>([newQuestion()]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = async () => {
    try {
      const response = await apiFetch(base);
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar os quizzes.'));
      setQuizzes(await response.json() as QuizRow[]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os quizzes.');
    }
  };

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    apiFetch('/api/categories').then(async response => {
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar as categorias.'));
      setCategories(await response.json() as string[]);
    }).catch(reason => setError(reason instanceof Error ? reason.message : 'Não foi possível carregar as categorias.'));
  }, []);

  const updateQuestion = (questionIndex: number, patch: Partial<QuestionDraft>) => {
    setQuestions(current => current.map((question, index) => index === questionIndex ? { ...question, ...patch } : question));
  };

  const updateOption = (questionIndex: number, optionIndex: number, patch: Partial<OptionDraft>) => {
    setQuestions(current => current.map((question, index) => {
      if (index !== questionIndex) return question;
      const options = question.options.map((option, itemIndex) => {
        if (itemIndex === optionIndex) return { ...option, ...patch };
        return patch.correct ? { ...option, correct: false } : option;
      });
      return { ...question, options };
    }));
  };

  const removeOption = (questionIndex: number, optionIndex: number) => {
    setQuestions(current => current.map((question, index) => {
      if (index !== questionIndex) return question;
      const removed = question.options[optionIndex];
      let options = question.options.filter((_, itemIndex) => itemIndex !== optionIndex);
      if (removed.correct && options.length) options = options.map((option, itemIndex) => ({ ...option, correct: itemIndex === 0 }));
      return { ...question, options };
    }));
  };

  const reset = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setCategory('');
    setDifficulty('Fácil');
    setTime(20);
    setCoverDataUrl(null);
    setQuestions([newQuestion()]);
  };

  const edit = async (id: string) => {
    setError('');
    setMessage('');
    try {
      const response = await apiFetch(base + '/' + id);
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível abrir o quiz.'));
      const quiz = await response.json() as QuizDetails;
      setEditingId(id);
      setTitle(quiz.title);
      setDescription(quiz.description);
      setCategory(quiz.category);
      setDifficulty(quiz.difficulty);
      setTime(quiz.time);
      setCoverDataUrl(quiz.coverDataUrl || null);
      setQuestions(quiz.questions.map(question => ({ text: question.text, explanation: question.explanation, options: question.options.map(option => ({ text: option.text, correct: option.correct })) })));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao abrir quiz.');
    }
  };

  useEffect(() => { if (scope === 'admin' && initialQuizId) void edit(initialQuizId); }, [initialQuizId, scope]);

  const saveQuiz = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      if (coverBusy) throw new Error('Aguarde o processamento da capa.');
      const response = await apiFetch(editingId ? base + '/' + editingId : base, {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify({ title, description, category, difficulty, time, coverDataUrl, questions })
      });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível salvar o quiz.'));
      const result=editingId?null:await response.json() as {approvalStatus?:string};
      setMessage(editingId ? 'Quiz atualizado.' : result?.approvalStatus==='PENDING' ? 'Quiz enviado para aprovação. Ele aparecerá na biblioteca depois da análise de um admin.' : 'Quiz publicado na biblioteca.');
      reset();
      onChanged();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao salvar quiz.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Excluir este quiz e suas perguntas?')) return;
    setError('');
    setMessage('');
    try {
      const response = await apiFetch(base + '/' + id, { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível excluir o quiz.'));
      setMessage('Quiz removido da biblioteca.');
      await load();
      onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao excluir quiz.');
    }
  };

  const filteredQuizzes = quizzes.filter(quiz => `${quiz.title} ${quiz.category} ${quiz.description} ${quiz.authorName}`.toLocaleLowerCase('pt-BR').includes(quizSearch.trim().toLocaleLowerCase('pt-BR')));

  return <main id="main-content" tabIndex={-1} className="admin-page">
    <Breadcrumbs items={scope === 'admin' ? [{ label: 'Painel administrativo', onSelect: onClose }, { label: 'Editor de quizzes' }] : [{ label: 'Meu painel', onSelect: onClose }, { label: 'Meus quizzes' }]} />
    <button className="back-link" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> {scope === 'admin' ? 'Voltar ao painel admin' : 'Voltar ao painel'}</button>
    <div className="admin-heading"><div><span className="eyebrow">{scope === 'admin' ? 'ÁREA ADMINISTRATIVA' : 'MEU ESPAÇO'}</span><h1>{scope === 'admin' ? 'Editor de quizzes' : 'Meus quizzes'}{scope === 'admin'&&<AdminInfoTooltip text="Área para criar, revisar e editar quizzes da biblioteca. O estado de publicação pode depender da configuração de aprovação da comunidade." />}</h1><p>Crie e gerencie quizzes. Eles ficam salvos e aparecem na biblioteca.</p></div></div>

    <div className="admin-layout">
      <form className="studio-form" onSubmit={saveQuiz} aria-labelledby="studio-form-heading">
        <h2 id="studio-form-heading">{editingId ? 'Editar quiz' : 'Novo quiz'}</h2>
        <label htmlFor="quiz-title">Título<input id="quiz-title" required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} placeholder="Ex.: História do Brasil" /></label>
        <label htmlFor="quiz-description">Descrição<textarea id="quiz-description" required maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} rows={3} /></label>
        <section className="quiz-cover-editor" aria-labelledby="quiz-cover-heading">
          <div className="quiz-cover-preview"><img src={coverDataUrl || defaultCover} alt={coverDataUrl ? 'Prévia da capa personalizada' : 'Capa padrão do quiz'} /></div>
          <div className="quiz-cover-controls">
            <h3 id="quiz-cover-heading">Capa do quiz</h3>
            <p>Adicione uma imagem para personalizar o card. A capa padrão será usada quando nenhuma imagem for escolhida.</p>
            <div className="quiz-cover-actions"><label className="quiz-cover-upload" htmlFor="quiz-cover-file">{coverBusy ? 'Processando imagem…' : 'Escolher imagem'}<input id="quiz-cover-file" type="file" accept="image/jpeg,image/png,image/webp" disabled={coverBusy} onChange={async event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (!file) return;
              if (file.size > 8 * 1024 * 1024) { setError('A imagem deve ter no máximo 8 MB.'); return; }
              setError(''); setCoverBusy(true);
              try { setCoverDataUrl(await optimizeCover(file)); }
              catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível processar a capa.'); }
              finally { setCoverBusy(false); }
            }} /></label>
            {coverDataUrl && <button className="secondary-btn" type="button" onClick={() => setCoverDataUrl(null)}>Usar capa padrão</button>}</div>
          </div>
        </section>
        <div className="studio-fields">
          <label htmlFor="quiz-category">Categoria{scope==='admin'&&<AdminInfoTooltip text="A categoria organiza o quiz no catálogo. As opções são gerenciadas pelos administradores; uma categoria desativada pode aparecer apenas ao editar um quiz existente." />}<select id="quiz-category" required value={category} onChange={event => setCategory(event.target.value)}><option value="">Selecione uma categoria</option>{category&&!categories.some(item=>item.toLocaleLowerCase('pt-BR')===category.toLocaleLowerCase('pt-BR'))&&<option value={category}>{category} · categoria desativada</option>}{categories.map(item=><option key={item} value={item}>{item}</option>)}</select></label>
          <label htmlFor="quiz-difficulty">Dificuldade<select id="quiz-difficulty" value={difficulty} onChange={event => setDifficulty(event.target.value as 'Fácil' | 'Médio' | 'Difícil')}><option>Fácil</option><option>Médio</option><option>Difícil</option></select></label>
          <label htmlFor="quiz-time">Segundos por pergunta<input id="quiz-time" type="number" min={5} max={180} value={time} onChange={event => setTime(Number(event.target.value))} /></label>
        </div>
        <div className="question-builder-head"><h3>Perguntas ({questions.length}/50)</h3><button type="button" className="small-action" disabled={questions.length >= 50} onClick={() => setQuestions(current => [...current, newQuestion()])}><Plus size={17} aria-hidden="true" /> Adicionar pergunta</button></div>
        {questions.map((question, questionIndex) => <section className="question-editor" key={questionIndex} aria-labelledby={'question-title-' + questionIndex}>
          <div className="question-editor-title"><h3 id={'question-title-' + questionIndex}>Pergunta {questionIndex + 1}</h3>{questions.length > 1 && <button type="button" aria-label={'Remover pergunta ' + (questionIndex + 1)} onClick={() => setQuestions(current => current.filter((_, index) => index !== questionIndex))}><Trash2 size={17} aria-hidden="true" /></button>}</div>
          <label htmlFor={'question-text-' + questionIndex}>Enunciado<input id={'question-text-' + questionIndex} required maxLength={500} value={question.text} onChange={event => updateQuestion(questionIndex, { text: event.target.value })} /></label>
          <label htmlFor={'question-explanation-' + questionIndex}>Explicação (opcional)<textarea id={'question-explanation-' + questionIndex} maxLength={2000} value={question.explanation} onChange={event => updateQuestion(questionIndex, { explanation: event.target.value })} rows={2} /></label>
          <fieldset className="option-editor-list">
            <legend>Alternativas. Marque uma resposta correta.</legend>
            {question.options.map((option, optionIndex) => <div className="option-editor" key={optionIndex}>
              <label className="option-text-label" htmlFor={'option-text-' + questionIndex + '-' + optionIndex}>Texto da alternativa {optionIndex + 1}<input id={'option-text-' + questionIndex + '-' + optionIndex} required maxLength={200} value={option.text} onChange={event => updateOption(questionIndex, optionIndex, { text: event.target.value })} /></label>
              <label className="correct-option"><input type="radio" name={'correct-' + questionIndex} checked={option.correct} onChange={() => updateOption(questionIndex, optionIndex, { correct: true })} /> Correta</label>
              {question.options.length > 2 && <button type="button" aria-label={'Remover alternativa ' + (optionIndex + 1) + ' da pergunta ' + (questionIndex + 1)} onClick={() => removeOption(questionIndex, optionIndex)}><Trash2 size={17} aria-hidden="true" /></button>}
            </div>)}
          </fieldset>
          <button type="button" className="add-option" disabled={question.options.length >= 5} onClick={() => updateQuestion(questionIndex, { options: [...question.options, { text: '', correct: false }] })}><PlusCircle size={17} aria-hidden="true" /> Adicionar alternativa</button>
        </section>)}
        {error && <div className="form-error" role="alert">{error}</div>}
        {message && <div className="form-success" role="status">{message}</div>}
        <button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy ? 'Salvando…' : editingId ? 'Salvar alterações' : 'Publicar quiz'}</button>
        {editingId && <button type="button" className="secondary-btn studio-cancel" onClick={reset}>Cancelar edição</button>}
      </form>

      <aside className="studio-list" aria-labelledby="studio-list-heading">
        <h2 id="studio-list-heading">{scope === 'admin' ? 'Quizzes da biblioteca' : 'Seus quizzes'} <span>{quizSearch ? `${filteredQuizzes.length}/${quizzes.length}` : quizzes.length}</span>{scope==='admin'&&<AdminInfoTooltip text="Quantidade de quizzes carregados na biblioteca. Quando uma busca está preenchida, a contagem mostra resultados encontrados sobre o total carregado." />}</h2>
        <label className="studio-list-search" htmlFor="studio-quiz-search"><Search size={17} aria-hidden="true" /><input id="studio-quiz-search" type="search" value={quizSearch} onChange={event => setQuizSearch(event.target.value)} placeholder="Buscar por título, autor, categoria ou descrição" /></label>
        {error && !quizzes.length && <p className="form-error" role="status">{error}</p>}
        {!error && !quizzes.length && <p className="studio-list-empty">Nenhum quiz publicado ainda.</p>}
        {quizzes.length > 0 && filteredQuizzes.length === 0 && <p className="studio-list-empty" role="status">Nenhum quiz corresponde à busca.</p>}
        {filteredQuizzes.map(quiz => <article key={quiz.id}>
          <div><b>{quiz.title}</b><small className="studio-quiz-author">Por {quiz.authorName || 'TryhardQuiz'}</small><small>{quiz.category} · {quiz.questionCount} perguntas</small><small className={'studio-quiz-status '+quiz.approvalStatus.toLowerCase()}>{quiz.approvalStatus==='PENDING'?'Aguardando aprovação':quiz.approvalStatus==='REJECTED'?'Recusado · edite para reenviar':'Publicado'}</small></div>
          <div className="studio-row-actions"><button type="button" onClick={() => void edit(quiz.id)} aria-label={'Editar ' + quiz.title}><Edit3 size={17} aria-hidden="true" /></button><button type="button" onClick={() => void remove(quiz.id)} aria-label={'Excluir ' + quiz.title}><Trash2 size={17} aria-hidden="true" /></button></div>
        </article>)}
      </aside>
    </div>
  </main>;
}

