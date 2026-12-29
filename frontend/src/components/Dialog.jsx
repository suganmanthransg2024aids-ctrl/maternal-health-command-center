import { useEffect, useRef } from 'react';

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]';
const openDialogs = [];

/**
 * Modal container: takes focus, keeps Tab inside, closes on Escape, then gives
 * focus back. With `form`, Escape asks first once something has been typed.
 */
export default function Dialog({ label, onClose, form = false, children, ...rest }) {
  const typed = useRef(false);
  const ref = useRef(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = () => {
      if (!form || !typed.current || window.confirm('Close without saving what you entered?')) onClose();
    };
  });

  useEffect(() => {
    const node = ref.current;
    const previous = document.activeElement;
    openDialogs.push(node);
    node.focus();

    const onKeyDown = (e) => {
      if (openDialogs.at(-1) !== node) return;
      if (e.key === 'Escape') {
        close.current();
      } else if (e.key === 'Tab') {
        const items = [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        const edge = e.shiftKey ? items[0] : items.at(-1);
        const outside = !node.contains(document.activeElement) || document.activeElement === node;
        if (items.length === 0 || document.activeElement === edge || (outside && e.shiftKey)) {
          e.preventDefault();
          (e.shiftKey ? items.at(-1) : items[0])?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      openDialogs.splice(openDialogs.indexOf(node), 1);
      previous?.focus?.();
    };
  }, []);

  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}
      onInput={() => { typed.current = true; }} {...rest}>
      {children}
    </div>
  );
}
