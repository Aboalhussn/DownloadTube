import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store';
import { Downloader, type MediaInfo } from '../native';
import { Icon } from '../icons';
import { useOptions } from './Options';

/** Watch a video (streamed, nothing saved) and download it from the same screen. */
export default function Preview({ url, onClose, onStarted }: { url: string; onClose: () => void; onStarted: () => void }) {
  const { t } = useApp();
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [stream, setStream] = useState('');
  const [err, setErr] = useState('');
  const [streamErr, setStreamErr] = useState(false);
  const v = useRef<HTMLVideoElement>(null);
  const o = useOptions(info, onStarted);

  useEffect(() => {
    let live = true;
    Downloader.getInfo({ url }).then((i) => live && setInfo(i)).catch((e) => live && setErr(String(e?.message || t.badLink)));
    Downloader.streamUrl({ url }).then((r) => live && (r.url ? setStream(r.url) : setStreamErr(true))).catch(() => live && setStreamErr(true));
    return () => { live = false; v.current?.pause(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 42, background: 'var(--page)', overflowY: 'auto', paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <header style={{ height: 52, padding: '0 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button onClick={onClose} style={{ height: 44, display: 'flex', alignItems: 'center', gap: 2, color: 'var(--tint)', fontSize: 17 }}><span className="dir-icon"><Icon name="chevStart" size={24} sw={2.6} /></span>{t.close}</button>
        <span style={{ height: 28, padding: '0 10px', borderRadius: 14, background: 'rgba(255,138,61,.16)', color: 'var(--accent-ink)', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center' }}>{t.preview}</span>
      </header>
      <div className="player-video">
        {stream ? (
          <video ref={v} src={stream} controls autoPlay playsInline poster={info?.thumbnail || undefined} onError={() => setStreamErr(true)} />
        ) : (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', background: info?.thumbnail ? `center / cover no-repeat url("${info.thumbnail}")` : '#000' }}>
            <span style={{ padding: '6px 12px', borderRadius: 12, background: 'rgba(0,0,0,.6)', fontSize: 14 }}>{streamErr ? t.streamError : t.loadingStream}</span>
          </div>
        )}
      </div>
      <section className="pad" style={{ paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {info ? (
          <>
            <h1 dir="auto" style={{ margin: 0, fontSize: 19, fontWeight: 800, lineHeight: 1.35 }}>{info.title}</h1>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>{info.uploader}</p>
          </>
        ) : err ? <p role="alert" style={{ color: 'var(--bad)', margin: 0 }}>{err}</p> : <p className="muted" style={{ margin: 0 }}>{t.fetching}</p>}
      </section>
      <section className="pad" style={{ paddingTop: 12, paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 100px)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {o.panel}
      </section>
      <div style={{ position: 'fixed', left: 20, right: 20, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)', zIndex: 43 }}>{o.button}</div>
    </div>
  );
}
