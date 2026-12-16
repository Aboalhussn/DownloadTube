import type { ReactNode } from 'react';

/** iOS-style alert: title, message, a cancel button and a red destructive button. */
export function Confirm({ title, message, cancel, ok, onCancel, onOk }: { title: string; message: string; cancel: string; ok: string; onCancel: () => void; onOk: () => void }) {
  return (
    <>
      <div className="scrim" style={{ zIndex: 70 }} onClick={onCancel} />
      <div role="alertdialog" aria-modal="true" aria-label={title} className="alert">
        <div style={{ padding: '20px 18px 16px' }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>{title}</h2>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--muted)', lineHeight: 1.5 }}>{message}</p>
        </div>
        <div style={{ display: 'flex', borderTop: '1px solid var(--line)' }}>
          <button onClick={onOk} style={{ flex: 1, minHeight: 48, color: 'var(--bad)', fontSize: 17, fontWeight: 700, borderInlineEnd: '1px solid var(--line)' }}>{ok}</button>
          <button onClick={onCancel} style={{ flex: 1, minHeight: 48, color: 'var(--tint)', fontSize: 17 }}>{cancel}</button>
        </div>
      </div>
    </>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: ReactNode }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} role="tab" aria-selected={value === o.v} onClick={() => onChange(o.v)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Bottom action sheet (iOS style). */
export function ActionSheet({ header, actions, cancel, onClose }: { header?: ReactNode; actions: { label: ReactNode; icon?: ReactNode; danger?: boolean; note?: string; onClick: () => void }[]; cancel: string; onClose: () => void }) {
  return (
    <>
      <div className="scrim" style={{ zIndex: 60, backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }} onClick={onClose} />
      <div style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)', zIndex: 61, display: 'flex', flexDirection: 'column', gap: 8, animation: 'up .2s ease' }}>
        {header && <div className="group" style={{ borderRadius: 16, padding: '12px 14px' }}>{header}</div>}
        <div className="group" role="menu" style={{ borderRadius: 16 }}>
          {actions.map((a, i) => (
            <button key={i} className="row" role="menuitem" style={{ minHeight: 52, color: a.danger ? 'var(--bad)' : 'var(--text)' }} onClick={() => { onClose(); a.onClick(); }}>
              {a.icon}<span className="label">{a.label}</span>{a.note && <span className="value" style={{ fontSize: 13 }}>{a.note}</span>}
            </button>
          ))}
        </div>
        <button className="group" style={{ minHeight: 56, borderRadius: 16, fontSize: 17, fontWeight: 700, color: 'var(--tint)' }} onClick={onClose}>{cancel}</button>
      </div>
    </>
  );
}
