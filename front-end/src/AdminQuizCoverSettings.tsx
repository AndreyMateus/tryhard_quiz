import { useEffect, useState } from 'react';
import { ImagePlus, RotateCcw, Save } from 'lucide-react';
import { apiFetch, responseMessage } from './api';
import AdminInfoTooltip from './AdminInfoTooltip';

const FALLBACK_COVER = '/default-quiz-cover.png';
type Props = { onChanged: (coverDataUrl: string | null) => void };

export default function AdminQuizCoverSettings({ onChanged }: Props) {
  const [savedCover, setSavedCover] = useState<string | null>(null);
  const [draftCover, setDraftCover] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiFetch('/api/settings/quiz-cover').then(async response => {
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível carregar a capa padrão.'));
      const result = await response.json() as { coverDataUrl: string | null };
      setSavedCover(result.coverDataUrl);
    }).catch(reason => setError(reason instanceof Error ? reason.message : 'Não foi possível carregar a capa padrão.'));
  }, []);

  const chooseImage = async (file?: File) => {
    setError(''); setMessage('');
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Selecione um arquivo de imagem.'); return; }
    if (file.size > 12 * 1024 * 1024) { setError('A imagem deve ter no máximo 12 MB.'); return; }
    try {
      const source = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Não foi possível ler a imagem.')); reader.onerror = () => reject(new Error('Não foi possível ler a imagem.')); reader.readAsDataURL(file);
      });
      const image = await new Promise<HTMLImageElement>((resolve, reject) => { const element = new Image(); element.onload = () => resolve(element); element.onerror = () => reject(new Error('Arquivo de imagem inválido.')); element.src = source; });
      const scale = Math.min(1, 1200 / image.width, 675 / image.height);
      const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d'); if (!context) throw new Error('Não foi possível preparar a imagem.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let result = '';
      for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42, 0.32]) {
        result = canvas.toDataURL('image/jpeg', quality);
        if ((result.length - 'data:image/jpeg;base64,'.length) * 0.75 <= 512 * 1024) break;
      }
      if ((result.length - 'data:image/jpeg;base64,'.length) * 0.75 > 512 * 1024) throw new Error('A imagem não pôde ser reduzida o suficiente. Escolha outra imagem.');
      setDraftCover(result);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível preparar a imagem.'); }
  };

  const saveCover = async (coverDataUrl: string | null) => {
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await apiFetch('/api/admin/settings/quiz-cover', { method: 'PUT', body: JSON.stringify({ coverDataUrl }) });
      if (!response.ok) throw new Error(await responseMessage(response, 'Não foi possível salvar a capa padrão.'));
      const result = await response.json() as { coverDataUrl: string | null };
      setSavedCover(result.coverDataUrl); setDraftCover(null); onChanged(result.coverDataUrl);
      setMessage(result.coverDataUrl ? 'A capa padrão foi atualizada para os quizzes sem capa própria.' : 'A capa padrão original foi restaurada.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível salvar a capa padrão.'); }
    finally { setBusy(false); }
  };

  const preview = draftCover ?? savedCover ?? FALLBACK_COVER;
  return <section className="admin-cover-settings" aria-labelledby="admin-cover-title">
    <div className="admin-cover-copy"><span className="eyebrow"><ImagePlus size={16} aria-hidden="true" /> APARÊNCIA DA BIBLIOTECA</span><h2 id="admin-cover-title">Capa padrão dos quizzes<AdminInfoTooltip text="Imagem usada nos cards dos quizzes sem capa própria. Alterar esta configuração não substitui capas personalizadas já cadastradas." /></h2><p>Esta imagem aparece nos cards de quizzes que não têm uma capa própria.</p>
      <label className="cover-upload-btn"> <ImagePlus size={17} aria-hidden="true" /> Escolher imagem<input type="file" accept="image/*" onChange={event => { void chooseImage(event.target.files?.[0]); event.currentTarget.value = ''; }} /></label>
      <small>JPG, PNG ou WebP · até 12 MB. A imagem é otimizada ao enviar.</small>
    </div>
    <div className="admin-cover-preview-wrap"><img className="admin-cover-preview" src={preview} alt="Prévia da capa padrão dos cards de quiz" />
      <div className="admin-cover-actions"><button className="primary-btn" type="button" disabled={!draftCover || busy} onClick={() => void saveCover(draftCover)}><Save size={16} aria-hidden="true" /> {busy ? 'Salvando…' : 'Salvar capa'}</button><button className="table-action" type="button" disabled={busy || (!savedCover && !draftCover)} onClick={() => void saveCover(null)}><RotateCcw size={16} aria-hidden="true" /> Restaurar original</button></div>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}{message && <p className="form-success" role="status">{message}</p>}
  </section>;
}
