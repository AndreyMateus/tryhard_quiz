import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleHelp } from 'lucide-react';

/** Small contextual help marker for administrative metrics and terms. */
export default function AdminInfoTooltip({ text }: { text: string }) {
  const tooltipId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  const cancelClose = useCallback(() => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }, []);
  const closeSoon = useCallback(() => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      if (!buttonRef.current?.matches(':focus')) setOpen(false);
    }, 140);
  }, [cancelClose]);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const anchor = buttonRef.current?.getBoundingClientRect();
      const tooltip = tooltipRef.current?.getBoundingClientRect();
      if (!anchor || !tooltip) return;
      const margin = 8;
      const left = Math.max(margin, Math.min(anchor.left + anchor.width / 2 - tooltip.width / 2, window.innerWidth - tooltip.width - margin));
      const above = anchor.top - tooltip.height - margin;
      const below = anchor.bottom + margin;
      const top = above >= margin ? above : Math.min(below, window.innerHeight - tooltip.height - margin);
      setPosition({ top: Math.max(margin, top), left });
    };
    updatePosition();
    const observer = tooltipRef.current ? new ResizeObserver(updatePosition) : null;
    if (tooltipRef.current) observer?.observe(tooltipRef.current);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, text]);

  return <span className="admin-info-tip-wrap" onMouseEnter={() => { cancelClose(); setOpen(true); }} onMouseLeave={closeSoon}>
    <button ref={buttonRef} className="admin-info-tip" type="button" aria-label="Mais informações" aria-describedby={open ? tooltipId : undefined} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      <CircleHelp size={15} aria-hidden="true" />
    </button>
    {open && createPortal(<span ref={tooltipRef} className="admin-info-tooltip" id={tooltipId} role="tooltip" style={position} onMouseEnter={cancelClose} onMouseLeave={closeSoon}>{text}</span>, document.body)}
  </span>;
}
