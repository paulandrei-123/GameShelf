import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon.tsx';

interface SheetProps {
  title: string;
  onClose: () => void;
  /** Off for forms, so a stray tap does not throw away what was typed. */
  closeOnBackdrop?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

export const Sheet = ({ title, onClose, closeOnBackdrop = true, footer, children }: SheetProps) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    document.body.classList.add('sheet-open');
    return () => {
      document.body.classList.remove('sheet-open');
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <div className="backdrop" onClick={closeOnBackdrop ? onClose : undefined}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <header className="sheet-header">
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-footer">{footer}</footer>}
      </div>
    </div>
  );
};
