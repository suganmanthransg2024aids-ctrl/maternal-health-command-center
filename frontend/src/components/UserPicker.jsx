import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/**
 * Drop-down list with grouped, two-column options. Browsers draw a <select>'s
 * open list themselves, so it cannot be laid out. Focus stays on the button and
 * aria-activedescendant tells screen readers which option is highlighted.
 */
export default function UserPicker({ id, value, onChange, placeholder, groups }) {
  const options = groups.flatMap((g) => g.options);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const chosen = options.find((o) => o.id === value);
  const optionId = (o) => `${id}-${o.id}`;

  useEffect(() => {
    if (!open) return;
    listRef.current.scrollTop = 0;
    listRef.current.scrollIntoView({ block: 'nearest' });
  }, [open]);
  useEffect(() => {
    if (open) listRef.current.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const show = () => { setActive(Math.max(0, options.indexOf(chosen))); setOpen(true); };
  const choose = (o) => { onChange(o.id); setOpen(false); };

  const findTyped = ({ key, timeStamp }) => {
    const continued = timeStamp - typed.current.at < 700 ? typed.current.text : '';
    typed.current = { text: continued + key.toLowerCase(), at: timeStamp };
    return options.findIndex((o) => [o.id, o.name].some((v) => v.toLowerCase().startsWith(typed.current.text)));
  };

  const onKeyDown = (e) => {
    const moves = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: options.length - 1 };
    if (e.key in moves) {
      e.preventDefault();
      if (!open) show();
      else setActive(Math.min(options.length - 1, Math.max(0, moves[e.key])));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open) choose(options[active]); else show();
    } else if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Tab') {
      if (open) choose(options[active]);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const match = findTyped(e);
      if (!open) show();
      if (match >= 0) setActive(match);
    }
  };

  return (
    <div className="relative">
      <button type="button" id={id} role="combobox" aria-haspopup="listbox" aria-expanded={open}
        aria-controls={`${id}-list`} aria-activedescendant={open ? optionId(options[active]) : undefined}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKeyDown} onBlur={() => setOpen(false)}
        className="premium-input flex items-center justify-between gap-3 text-left">
        {chosen
          ? <span className="truncate"><span className="font-semibold">{chosen.id}</span>{' '}<span className="ml-2">{chosen.name}</span></span>
          : <span style={{ color: 'var(--ccmc-text-hint)' }}>{placeholder}</span>}
        <ChevronDown aria-hidden="true" className={`w-4 h-4 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <div ref={listRef} id={`${id}-list`} role="listbox" aria-label={placeholder} hidden={!open}
        onMouseDown={(e) => e.preventDefault()}
        className="absolute z-20 inset-x-0 top-full mt-1.5 p-1.5 max-h-[24rem] overflow-y-auto rounded-xl"
        style={{ background: 'var(--ccmc-panel)', border: '1px solid var(--ccmc-border-s)', boxShadow: 'var(--ccmc-shadow-pop)' }}>
        {groups.map((g, i) => (
          <div key={g.label} role="group" aria-label={g.label}
            className={i > 0 ? 'mt-1.5 pt-1.5' : ''} style={i > 0 ? { borderTop: '1px solid var(--ccmc-border)' } : undefined}>
            <div aria-hidden="true" className="px-3 py-1.5 text-xs font-semibold" style={{ color: 'var(--ccmc-text-hint)' }}>{g.label}</div>
            {g.options.map((o) => {
              const isActive = options[active] === o;
              const isChosen = o === chosen;
              return (
                <div key={o.id} id={optionId(o)} role="option" aria-selected={isChosen} data-active={isActive || undefined}
                  onClick={() => choose(o)} onMouseMove={() => setActive(options.indexOf(o))}
                  className="grid grid-cols-[4.5rem_1fr_1rem] items-center min-h-9 px-3 rounded-md text-sm cursor-pointer"
                  style={{ background: isActive ? 'var(--ccmc-surface2)' : 'transparent' }}>
                  <span className="font-semibold">{o.id}</span>
                  <span className="truncate" style={{ color: 'var(--ccmc-text-sec)' }}>{o.name}</span>
                  {isChosen && <Check aria-hidden="true" className="w-4 h-4" style={{ color: 'var(--ccmc-accent)' }} />}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
