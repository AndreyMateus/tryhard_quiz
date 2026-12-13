import { useEffect, useRef, useState } from 'react';
import { Check, Contrast, Palette } from 'lucide-react';

export const themePresets = [
  { id: 'default', name: 'Default', colors: ['#fffaf6', '#e56d2f', '#201914'] },
  { id: 'tryhard', name: 'TryhardQuiz', colors: ['#0b0b0d', '#e32636', '#f2b93b'] },
  { id: 'quizly', name: 'Clássico', colors: ['#fffaf6', '#e56d2f', '#201914'] },
  { id: 'cupcake', name: 'Cupcake', colors: ['#fff7f7', '#c96b89', '#30222a'] },
  { id: 'bumblebee', name: 'Bumblebee', colors: ['#fffbea', '#e6a900', '#2d2613'] },
  { id: 'emerald', name: 'Emerald', colors: ['#f4fbf8', '#0d8a6a', '#172a25'] },
  { id: 'nord', name: 'Nord', colors: ['#f4f7fb', '#5b7fa6', '#202b38'] },
  { id: 'retro', name: 'Retro', colors: ['#faf4e8', '#bb673a', '#342820'] },
  { id: 'synthwave', name: 'Synthwave', colors: ['#f8f1ff', '#a344c2', '#291b36'] },
  { id: 'forest', name: 'Forest', colors: ['#f3f8f1', '#4f7b48', '#1d2a1c'] },
] as const;

export type ThemeId = typeof themePresets[number]['id'];

export function isThemeId(value: string | null): value is ThemeId {
  return themePresets.some(theme => theme.id === value);
}

export default function ThemePicker({ value, onChange, highContrast, onHighContrastChange }: { value: ThemeId; onChange: (theme: ThemeId) => void; highContrast: boolean; onHighContrastChange: (enabled: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const active = themePresets.find(theme => theme.id === value) ?? themePresets[0];

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return <div className="theme-picker" ref={rootRef}>
    <button ref={triggerRef} className="theme-picker-trigger" type="button" aria-label={`Escolher tema. Tema atual: ${active.name}`} aria-expanded={open} aria-controls="theme-picker-menu" title="Escolher tema" onClick={() => setOpen(current => !current)}>
      <Palette size={18} aria-hidden="true" />
    </button>
    {open && <div className="theme-picker-menu" id="theme-picker-menu" role="group" aria-label="Opções de aparência">
      <span className="theme-picker-title">Escolha um tema</span>
      {themePresets.map(theme => <button key={theme.id} type="button" className="theme-option" aria-pressed={value === theme.id} onClick={() => { onChange(theme.id); setOpen(false); triggerRef.current?.focus(); }}>
        <span className="theme-option-swatches" aria-hidden="true">{theme.colors.map(color => <i key={color} style={{ backgroundColor: color }} />)}</span>
        <span>{theme.name}</span>
        {value === theme.id && <Check size={16} aria-hidden="true" />}
      </button>)}
      <div className="theme-picker-divider" />
      <div className="theme-picker-contrast-row">
        <span><Contrast size={17} aria-hidden="true" /> Alto contraste</span>
        <button type="button" role="switch" aria-checked={highContrast} aria-label="Ativar modo de alto contraste" className={`profile-switch-btn ${highContrast ? 'active' : ''}`} onClick={() => onHighContrastChange(!highContrast)}><span className="profile-switch-thumb" /></button>
      </div>
    </div>}
  </div>;
}
