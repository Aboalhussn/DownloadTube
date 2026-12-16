import { useEffect, useState } from 'react';
import { useApp } from '../store';
import { Downloader, type DownloadItem } from '../native';
import { Icon } from '../icons';
import { ItemRow } from './Completed';

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode('downloadtube:' + pin);
  try {
    const d = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // very old web views without subtle crypto
    let h = 0; for (const b of data) h = (h * 31 + b) | 0; return 'x' + h;
  }
}

/** Passcode screen. mode "unlock" checks the saved code; mode "set" asks for a new code twice. */
export function PinPad({ mode, onDone, onCancel }: { mode: 'unlock' | 'set'; onDone: () => void; onCancel: () => void }) {
  const { t, s, set } = useApp();
  const [pin, setPin] = useState('');
  const [first, setFirst] = useState('');
  const [msg, setMsg] = useState('');
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (mode === 'unlock' && s.vaultBio) {
      Downloader.biometric({ title: t.vault, cancel: t.enterPin }).then((r) => { if (r.ok) onDone(); }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pin.length < 4) return;
    (async () => {
      if (mode === 'unlock') {
        if ((await hashPin(pin)) === s.vaultPin) onDone();
        else { setMsg(t.wrongPin); setShake(true); setTimeout(() => setShake(false), 400); setPin(''); }
      } else if (!first) { setFirst(pin); setPin(''); setMsg(''); }
      else if (first === pin) { set({ vaultPin: await hashPin(pin), vaultOn: true }); onDone(); }
      else { setMsg(t.pinMismatch); setFirst(''); setPin(''); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  const title = mode === 'unlock' ? t.enterPin : first ? t.confirmPin : t.newPin;
  const key = (k: string) => setPin((p) => (p.length < 4 ? p + k : p));
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'var(--page)', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 'calc(env(safe-area-inset-top, 0px) + 70px) 0 calc(env(safe-area-inset-bottom, 0px) + 24px)' }}>
      <span style={{ width: 64, height: 64, borderRadius: 32, background: 'rgba(255,138,61,.16)', color: 'var(--accent-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="lock" size={30} /></span>
      <h1 style={{ margin: '16px 0 0', fontSize: 22, fontWeight: 800 }}>{title}</h1>
      <div dir="ltr" aria-label={title} style={{ marginTop: 22, display: 'flex', gap: 18, transform: shake ? 'translateX(8px)' : 'none', transition: 'transform .08s' }}>
        {[0, 1, 2, 3].map((i) => <span key={i} style={{ width: 14, height: 14, borderRadius: 7, border: '2px solid var(--text)', background: i < pin.length ? 'var(--text)' : 'transparent' }} />)}
      </div>
      <p role="alert" style={{ minHeight: 22, margin: '14px 0 0', fontSize: 14, color: 'var(--bad)' }}>{msg}</p>
      <div style={{ flex: 1 }} />
      <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 78px)', columnGap: 26, rowGap: 16 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => <button key={k} className="pin-key" onClick={() => key(k)}>{k}</button>)}
        {mode === 'unlock' && s.vaultBio ? (
          <button aria-label={t.fingerprint} style={{ width: 78, height: 78, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--tint-ink)' }}
            onClick={() => Downloader.biometric({ title: t.vault, cancel: t.enterPin }).then((r) => { if (r.ok) onDone(); })}><Icon name="finger" size={30} /></button>
        ) : <span />}
        <button className="pin-key" onClick={() => key('0')}>0</button>
        <button onClick={() => setPin((p) => p.slice(0, -1))} style={{ width: 78, height: 78, fontSize: 16 }}>{t.erase}</button>
      </div>
      <button className="btn-text" style={{ marginTop: 14 }} onClick={onCancel}>{t.cancel}</button>
    </div>
  );
}

export function VaultList({ items, onClose }: { items: DownloadItem[]; onClose: () => void }) {
  const { t, openPlayer, toast } = useApp();
  const list = items.filter((x) => x.vault && x.status === 'done');
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 45, background: 'var(--page)', overflowY: 'auto', paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <header style={{ height: 52, padding: '0 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button onClick={onClose} style={{ height: 44, display: 'flex', alignItems: 'center', gap: 2, color: 'var(--tint)', fontSize: 17 }}><span className="dir-icon"><Icon name="chevStart" size={24} sw={2.6} /></span>{t.completed}</button>
        <button onClick={onClose} style={{ height: 44, display: 'flex', alignItems: 'center', gap: 6, padding: '0 8px', color: 'var(--accent-ink)', fontSize: 16, fontWeight: 700 }}><Icon name="lock" size={18} />{t.lock}</button>
      </header>
      <div className="pad" style={{ paddingTop: 6 }}>
        <h1 className="large-title">{t.vault}</h1>
        <p className="muted" style={{ margin: 0, fontSize: 15 }}>{t.vaultHint}</p>
      </div>
      <section className="pad" style={{ paddingTop: 18 }}>
        {!list.length ? <p className="muted" style={{ fontSize: 15, lineHeight: 1.6 }}>{t.vaultEmpty}</p> : (
          <div className="card list-card" style={{ borderColor: 'rgba(255,138,61,.35)' }}>
            {list.map((it) => (
              <ItemRow key={it.id} it={it} onOpen={() => openPlayer(it.id)}
                trailing={<span role="button" tabIndex={0} aria-label={t.removeFromVault} className="icon-btn"
                  onClick={(e) => { e.stopPropagation(); Downloader.vault({ id: it.id, in: false }).catch((er) => toast(String(er?.message || er))); }}>
                  <span><Icon name="unlock" size={16} color="var(--tint-ink)" /></span></span>} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
