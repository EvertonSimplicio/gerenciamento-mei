import { useEffect, useRef } from 'react';

// Keep the dialog inside the visible viewport when a mobile keyboard opens.
export function useModalLayout(onClose: () => void, active = true) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!active || !ref.current) return;
    const layer = ref.current as HTMLDivElement;
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const update = () => {
      const viewport = window.visualViewport;
      layer.style.height = `${viewport?.height ?? window.innerHeight}px`;
      layer.style.top = `${viewport?.offsetTop ?? 0}px`;
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close.current(); }
      if (event.key !== 'Tab') return;
      const items = Array.from(layer.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter(el => el.getClientRects().length > 0);
      const first = items[0], last = items[items.length - 1];
      if (!first) return;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === layer)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    update();
    layer.focus({ preventScroll: true });
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    layer.addEventListener('keydown', keyboard);
    return () => {
      document.body.style.overflow = overflow;
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      layer.removeEventListener('keydown', keyboard);
      previousFocus?.focus({ preventScroll: true });
    };
  }, [active]);
  return ref;
}

