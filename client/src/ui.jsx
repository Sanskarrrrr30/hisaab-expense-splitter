import { useEffect, useRef } from 'react';

export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 8h20M2 16h12" />
      </svg>
      Hisaab
    </span>
  );
}

export function Avatar({ name, tone = 0 }) {
  return (
    <span className={`avatar tone-${tone % 6}`} aria-hidden="true">
      {[...name][0].toUpperCase()}
    </span>
  );
}

export function ErrorText({ children }) {
  return children ? <p className="error" role="alert">{children}</p> : null;
}

export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

// The browser's own <dialog> gives us focus handling and the Escape key.
export function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector('[data-focus]')?.focus(); // otherwise the close button gets it
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="dialog-body">
        <header>
          <h2>{title}</h2>
          <button type="button" className="close" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

// Banknotes use interlaced curves called guilloche. This draws one:
// a wavy circle, repeated with the wave turned a little each time.
function guilloche(petals, turns) {
  return Array.from({ length: turns }, (_, turn) => {
    const points = Array.from({ length: 721 }, (_, i) => {
      const angle = (i / 720) * Math.PI * 2;
      const wave = Math.cos(petals * angle + (turn / turns) * Math.PI * 2);
      const radius = 68 + 28 * wave;
      return `${(100 + radius * Math.cos(angle)).toFixed(1)} ${(100 + radius * Math.sin(angle)).toFixed(1)}`;
    });
    return `M${points.join('L')}Z`;
  }).join('');
}
const small = guilloche(8, 6);
const large = guilloche(12, 14);

export function Rosette({ detailed = false }) {
  return (
    <svg className="rosette" viewBox="0 0 200 200" aria-hidden="true">
      <path d={detailed ? large : small} />
    </svg>
  );
}
