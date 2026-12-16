import { useEffect, useState } from 'react';
import { useApp } from '../store';
import { Downloader, type DownloadItem } from '../native';
import { Icon, Logo } from '../icons';

export default function Home({ items }: { items: DownloadItem[] }) {
  const { t, s, set, openSheet, openPlayer, go, toast } = useApp();
  const running = items.filter((x) => x.status === 'running' || x.status === 'queued' || x.status === 'paused').length;
  const last = items.find((x) => x.status === 'done');
  const [busy, setBusy] = useState(false);

  // keep the native bubble in step with the setting
  useEffect(() => { Downloader.setBubble({ enabled: s.bubble }).catch(() => {}); }, [s.bubble]);

  const toggleBubble = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const want = !s.bubble;
      if (want) {
        const p = await Downloader.permissions();
        if (!p.overlay) {
          const r = await Downloader.requestOverlay();
          if (!r.overlay) { toast(t.overlayNeeded); return; }
        }
      }
      set({ bubble: want });
    } finally { setBusy(false); }
  };

  return (
    <main className="screen">
      <header className="pad" style={{ display: 'flex', flexDirection: s.lang === 'ar' ? 'row-reverse' : 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingTop: 30 }}>
        <div dir="ltr" style={{ textAlign: 'left' }}>
          <h1 className="large-title n" style={{ fontSize: 32, lineHeight: 1.2 }}>DownloadTube</h1>
          <p className="muted" style={{ margin: 0, fontSize: 15, direction: s.lang === 'ar' ? 'rtl' : 'ltr' }}>{t.tagline}</p>
        </div>
        <button className="icon-btn" aria-label={`${t.downloads}: ${running}`} onClick={() => go('downloads')} style={{ position: 'relative' }}>
          <span style={{ width: 44, height: 44, borderRadius: 22, background: 'var(--card)', border: '1px solid var(--line)' }}><Icon name="down" /></span>
          {running > 0 && (
            <b className="n" style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, background: 'var(--accent)', color: '#1a0d03', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px' }}>{running}</b>
          )}
        </button>
      </header>

      <section style={{ marginTop: 40, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 }}>
        <button className="hero" aria-label={t.downloadVideo} onClick={() => openSheet('', true)}>
          <span><Logo size={132} /></span>
        </button>
        <div style={{ textAlign: 'center' }} className="pad">
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{t.tapCircle}</h2>
          <p className="muted" style={{ margin: '2px 0 0', fontSize: 15 }}>{t.tapCircleSub}</p>
        </div>
      </section>

      <section className="pad" style={{ marginTop: 34, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--tint-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--tint-ink)' }}><Icon name="layers" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 600 }}>{t.bubble}</div>
            <div className="muted" style={{ fontSize: 13 }}>{t.bubbleSub}</div>
          </div>
          <button className="switch" role="switch" aria-checked={s.bubble} aria-label={t.bubble} onClick={toggleBubble} />
        </div>
        {last && (
          <button className="card" onClick={() => openPlayer(last.id)} style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'start', width: '100%' }}>
            <span style={{ width: 56, height: 40, borderRadius: 10, background: 'var(--thumb)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--tint-ink)', overflow: 'hidden', flex: 'none' }}>
              {last.thumbnail ? <img src={last.thumbnail} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Icon name={last.kind === 'audio' ? 'music' : 'play'} size={16} />}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="muted" style={{ fontSize: 13 }}>{t.lastDownload}</div>
              <div style={{ fontSize: 17, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{last.title}</div>
            </div>
            <span className="dir-icon" style={{ color: 'var(--faint)' }}><Icon name="chevEnd" size={18} /></span>
          </button>
        )}
      </section>
    </main>
  );
}
