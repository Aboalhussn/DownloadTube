import { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { useApp } from '../store';
import { Downloader } from '../native';
import { Icon, Logo } from '../icons';

export default function Onboarding() {
  const { t, set } = useApp();
  const [perm, setPerm] = useState({ overlay: false, notifications: false });

  const check = () => Downloader.permissions().then(setPerm).catch(() => {});
  useEffect(() => {
    check();
    const h = CapApp.addListener('resume', check);
    return () => { h.then((x) => x.remove()); };
  }, []);

  const card = (icon: string, title: string, sub: string, ok: boolean, ask: () => void) => (
    <div className="card" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 12 }}>
      <span style={{ flex: 'none', width: 42, height: 42, borderRadius: 12, background: 'var(--tint-bg)', color: 'var(--tint-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>{title}</div>
        <div className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>{sub}</div>
      </div>
      {ok ? (
        <span className="pill ok" style={{ height: 32, padding: '0 12px', fontWeight: 700, fontSize: 14 }}><Icon name="check" size={14} sw={2.6} />{t.allowed}</span>
      ) : (
        <button onClick={ask} style={{ height: 44, display: 'flex', alignItems: 'center' }}>
          <span style={{ height: 32, padding: '0 16px', borderRadius: 16, background: 'var(--btn)', color: '#fff', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center' }}>{t.allow}</span>
        </button>
      )}
    </div>
  );

  return (
    <main style={{ minHeight: '100%', padding: 'calc(env(safe-area-inset-top, 0px) + 60px) 24px calc(env(safe-area-inset-bottom, 0px) + 28px)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ alignSelf: 'center', borderRadius: '50%', boxShadow: '0 16px 40px rgba(29,92,245,.45)' }}><Logo size={112} /></div>
      <h1 style={{ margin: '28px 0 0', textAlign: 'center', fontSize: 34, fontWeight: 800, lineHeight: 1.25 }}>{t.welcome} <span className="n" style={{ fontWeight: 800 }}>DownloadTube</span></h1>
      <p className="muted" style={{ margin: '8px 8px 0', textAlign: 'center', fontSize: 17, lineHeight: 1.55 }}>{t.welcomeSub}</p>
      <div style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {card('layers', t.permOverlay, t.permOverlaySub, perm.overlay, () => Downloader.requestOverlay().then(check))}
        {card('bell', t.permNotif, t.permNotifSub, perm.notifications, () => Downloader.requestNotifications().then(check))}
      </div>
      <div style={{ flex: 1, minHeight: 24 }} />
      <button className="btn-primary" onClick={() => set({ onboarded: true, bubble: perm.overlay })}>{t.start}</button>
      <button className="btn-text" style={{ marginTop: 6 }} onClick={() => set({ onboarded: true, bubble: false })}>{t.later}</button>
    </main>
  );
}
