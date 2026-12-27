import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el.getClientRects().length > 0
  );
}

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  titleIcon?: React.ReactNode;
  busy?: boolean;
  closeOnBackdrop?: boolean;
  showCloseButton?: boolean;
  maxWidthClass?: string;
  zIndexClass?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  title,
  titleIcon,
  busy = false,
  closeOnBackdrop = true,
  showCloseButton = true,
  maxWidthClass = 'max-w-md',
  zIndexClass = 'z-50',
  initialFocusRef,
  children,
}: ModalDialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previousActiveRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);

  onCloseRef.current = onClose;
  busyRef.current = busy;

  useEffect(() => {
    if (!open) return;

    previousActiveRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusTimer = window.setTimeout(() => {
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
        return;
      }
      const panel = panelRef.current;
      if (!panel) return;
      const autoFocused = panel.querySelector<HTMLElement>('[data-autofocus]');
      if (autoFocused) {
        autoFocused.focus();
        return;
      }
      const focusables = getFocusableElements(panel);
      const preferred =
        focusables.find((el) => !el.hasAttribute('data-modal-close')) ?? focusables[0];
      if (preferred) {
        preferred.focus();
      } else {
        panel.focus();
      }
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!busyRef.current) {
          e.preventDefault();
          e.stopPropagation();
          onCloseRef.current();
        }
        return;
      }

      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;

      const focusables = getFocusableElements(panel);
      if (focusables.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (e.shiftKey) {
        if (active === first || !panel.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      const prev = previousActiveRef.current;
      previousActiveRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [open, initialFocusRef]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (closeOnBackdrop && !busy && e.target === e.currentTarget) {
          onClose();
        }
      }}
      className={cn(
        'fixed inset-0 bg-[#1B2620]/45 flex items-center justify-center p-4 overflow-y-auto print:hidden',
        zIndexClass
      )}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          'w-full bg-white border border-[#727F77] rounded-[2px] shadow-lg overflow-hidden focus:outline-none',
          maxWidthClass
        )}
      >
        <div className="px-3.5 h-8 bg-[#0F3D2E] text-white flex items-center justify-between gap-2 border-b border-[#0A291F]">
          <div className="flex items-center gap-2 min-w-0">
            {titleIcon}
            <h3 id={titleId} className="text-[12.5px] font-semibold text-white truncate">
              {title}
            </h3>
          </div>
          {showCloseButton && (
            <button
              type="button"
              data-modal-close
              disabled={busy}
              onClick={onClose}
              aria-label="Tutup dialog"
              className="p-1 rounded-[2px] text-white/80 hover:bg-white/15 hover:text-white disabled:opacity-50 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
