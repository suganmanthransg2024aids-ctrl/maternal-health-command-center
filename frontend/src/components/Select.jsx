import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

const EDGE_GAP = 24;
const FULL_HEIGHT = 456;
const MIN_HEIGHT = 180;
const LIST_WIDTH = 288;

/** Places the open list beside its button and inside the window, so nothing can cut it off. */
function placement(button) {
  const box = button.getBoundingClientRect();
  const below = window.innerHeight - box.bottom - EDGE_GAP;
  const above = box.top - EDGE_GAP;
  const up = below < MIN_HEIGHT && above > below;
  const alignRight = box.left + Math.max(LIST_WIDTH, box.width) > window.innerWidth - 8;
  return {
    maxHeight: Math.min(FULL_HEIGHT, Math.max(up ? above : below, 120)),
    minWidth: box.width,
    maxWidth: Math.max(LIST_WIDTH, box.width),
    ...(up ? { bottom: window.innerHeight - box.top + 6 } : { top: box.bottom + 6 }),
    ...(alignRight ? { right: Math.max(8, window.innerWidth - box.right) } : { left: box.left }),
  };
}

const toOption = (o) => (typeof o === 'string' ? { value: o, label: o } : o);

/**
 * The app's drop-down list. Browsers draw a <select>'s open list themselves, so
 * it cannot follow the design. Focus stays on the button, and
 * aria-activedescendant tells screen readers which option is highlighted.
 *
 * Options are strings or { value, label, code, count }. Pass `groups` for headings.
 * `compact` is the toolbar filter: it is marked while anything but the first option is chosen.
 */
export default function Select({ id, label, value, onChange, options, groups, placeholder, compact = false, className = '' }) {
  const autoId = useId();
  const baseId = id || autoId;
  const sections = (groups || [{ options }]).map((g) => ({ ...g, options: g.options.map(toOption) }));
  const all = sections.flatMap((g) => g.options);
  const chosenIndex = all.findIndex((o) => o.value === value);
  const chosen = all[chosenIndex];
  const hasCodes = all.some((o) => o.code);

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState({});
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const optionId = (index) => `${baseId}-option-${index}`;

  useEffect(() => {
    if (!open) return undefined;
    const refit = (e) => { if (e.target !== listRef.current) setPlace(placement(buttonRef.current)); };
    window.addEventListener('resize', refit);
    window.addEventListener('scroll', refit, true);
    return () => {
      window.removeEventListener('resize', refit);
      window.removeEventListener('scroll', refit, true);
    };
  }, [open]);

  // Moves only the list, never the page.
  useEffect(() => {
    const list = listRef.current;
    const item = open && list?.querySelector('[data-active]');
    if (!item) return;
    const [l, i] = [list.getBoundingClientRect(), item.getBoundingClientRect()];
    if (i.top < l.top + 6) list.scrollTop -= l.top + 6 - i.top;
    else if (i.bottom > l.bottom - 6) list.scrollTop += i.bottom - l.bottom + 6;
  }, [open, active]);

  const show = () => {
    setPlace(placement(buttonRef.current));
    setActive(Math.max(0, chosenIndex));
    setOpen(true);
  };
  const choose = (option) => {
    setOpen(false);
    if (!option || option.value === value) return;
    onChange(option.value);
    buttonRef.current.dispatchEvent(new Event('input', { bubbles: true })); // tells a form dialog it has unsaved changes
  };

  const findTyped = ({ key, timeStamp }) => {
    const continued = timeStamp - typed.current.at < 700 ? typed.current.text : '';
    typed.current = { text: continued + key.toLowerCase(), at: timeStamp };
    return all.findIndex((o) => [o.code, o.label].some((v) => v?.toLowerCase().startsWith(typed.current.text)));
  };

  const onKeyDown = (e) => {
    const moves = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: all.length - 1 };
    const typing = typed.current.text && e.timeStamp - typed.current.at < 700;
    if (e.key in moves) {
      e.preventDefault();
      if (!open) show();
      else setActive(Math.min(all.length - 1, Math.max(0, moves[e.key])));
    } else if (e.key === 'Enter' || (e.key === ' ' && !typing)) {
      e.preventDefault();
      if (open) choose(all[active]); else show();
    } else if (e.key === 'Escape') {
      if (open) e.stopPropagation(); // closes this list, not the dialog around it
      setOpen(false);
    } else if (e.key === 'Tab') {
      if (open) choose(all[active]);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const match = findTyped(e);
      if (!open) show();
      if (match >= 0) setActive(match);
    }
  };

  const filtering = compact && chosenIndex > 0;
  return (
    <>
      <button ref={buttonRef} type="button" id={id} role="combobox" aria-haspopup="listbox" aria-expanded={open}
        aria-label={label} aria-controls={open ? `${baseId}-list` : undefined}
        aria-activedescendant={open ? optionId(active) : undefined}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKeyDown} onBlur={() => setOpen(false)}
        className={`select-button ${compact ? 'select-compact' : ''} ${filtering ? 'is-filtering' : ''} ${className}`}>
        <span className="truncate" style={chosen ? undefined : { color: 'var(--ccmc-text-hint)' }}>
          {chosen?.code && <><span className="font-semibold">{chosen.code}</span>{' '}</>}
          <span className={chosen?.code ? 'ml-1.5' : ''}>{chosen ? chosen.label : placeholder}</span>
        </span>
        <ChevronDown aria-hidden="true" className={`w-4 h-4 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          style={{ color: 'var(--ccmc-text-hint)' }} />
      </button>

      {open && createPortal(
        <div ref={listRef} id={`${baseId}-list`} role="listbox" aria-label={label || placeholder}
          onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.stopPropagation()}
          className="select-list" style={place}>
          {sections.map((g, s) => {
            const start = sections.slice(0, s).reduce((n, x) => n + x.options.length, 0);
            return (
              <div key={g.label || s} role={g.label ? 'group' : 'presentation'} aria-label={g.label} className="select-section">
                {g.label && <div aria-hidden="true" className="select-heading">{g.label}</div>}
                {g.options.map((o, i) => {
                  const index = start + i;
                  return (
                    <div key={o.value} id={optionId(index)} role="option" aria-selected={index === chosenIndex}
                      data-active={index === active || undefined} className="select-option"
                      onClick={() => choose(o)} onMouseMove={() => setActive(index)}>
                      {hasCodes && o.code && <span className="select-code">{o.code}</span>}
                      <span className="flex-1 truncate">{o.label}</span>
                      {o.count !== undefined && <span className="select-count">{o.count.toLocaleString()}</span>}
                      <Check aria-hidden="true" className={`w-4 h-4 flex-shrink-0 ${index === chosenIndex ? '' : 'invisible'}`}
                        style={{ color: 'var(--ccmc-accent)' }} />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </>
  );
}
