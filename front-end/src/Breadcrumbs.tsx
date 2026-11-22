import { ChevronRight, Home } from 'lucide-react';

export type BreadcrumbItem = { label: string; onSelect?: () => void };

export default function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  if (!items.length) return null;
  return <nav className="breadcrumbs" aria-label="Trilha de navegação">
    <ol>
      {items.map((item,index) => <li key={item.label}>
        {index > 0 && <ChevronRight size={15} aria-hidden="true" />}
        {item.onSelect && index < items.length - 1
          ? <button type="button" onClick={item.onSelect}>{index === 0 && <Home size={14} aria-hidden="true" />}{item.label}</button>
          : <span aria-current={index === items.length - 1 ? 'page' : undefined}>{item.label}</span>}
      </li>)}
    </ol>
  </nav>;
}
