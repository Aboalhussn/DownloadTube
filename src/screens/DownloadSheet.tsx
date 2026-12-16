import { useEffect, useRef, useState } from 'react';
import { Clipboard } from '@capacitor/clipboard';
import { useApp } from '../store';
import { Downloader, type MediaInfo } from '../native';
import { useOptions } from './Options';
import { Icon } from '../icons';
import { fmtMB, fmtTime, sourceName } from '../i18n';

const URL_RE = /https?:\/\/[^\s]+/i;
const pickUrl = (txt: string) => (txt.match(URL_RE)?.[0] || '').replace(/[)\]>"'،,]+$/, '');

export default function DownloadSheet({ initialUrl, autoPaste, onClose, onStarted }: { initialUrl: string; autoPaste: boolean; onClose: () => void; onStarted: () => void }) {
  const { t, s, openPreview } = useApp();
  const [url, setUrl] = useState(initialUrl);
  const [pasted, setPasted] = useState(false);
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const reqId = useRef(0);

  // auto paste from the clipboard when the sheet opens
  useEffect(() => {
    if (initialUrl || !autoPaste) return;
    // Android only lets an app read the clipboard once its window has focus,
    // which can lag a moment behind a tap on the floating bubble: try twice.
    let done = false;
    const tryRead = () => Clipboard.read().then((r) => {
      const u = pickUrl(r.value || '');
      if (u && !done) { done = true; setUrl(u); setPasted(true); }
    }).catch(() => {});
    tryRead();
    const timer = setTimeout(() => { if (!done) tryRead(); }, 700);
    return () => { done = true; clearTimeout(timer); };
  }, [initialUrl, autoPaste]);

  const paste = async () => {
    try {
      const r = await Clipboard.read();
      const u = pickUrl(r.value || '');
      if (u) { setUrl(u); setPasted(true); }
    } catch { /* clipboard unavailable */ }
  };

  // fetch info whenever the link changes
  useEffect(() => {
    const u = pickUrl(url);
    setInfo(null); setErr('');
    if (!u) return;
    const id = ++reqId.current;
    setLoading(true);
    const timer = setTimeout(() => {
      Downloader.getInfo({ url: u }).then((inf) => {
        if (id !== reqId.current) return;
        setInfo(inf);
      }).catch((e: Error) => {
        if (id !== reqId.current) return;
        setErr(/login|private|cookies|sign in/i.test(String(e?.message)) ? t.needLogin : t.badLink);
      }).finally(() => { if (id === reqId.current) setLoading(false); });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const dur = info?.duration || 0;
  const o = useOptions(info, onStarted);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className="sheet" role="dialog" aria-modal="true" aria-label={t.downloadVideo}>
        <div className="grabber" aria-hidden="true" />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', height: 40, margin: '0 20px 4px' }}>
          <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{t.downloadVideo}</h1>
          <button aria-label={t.close} onClick={onClose} className="icon-btn" style={{ position: 'absolute', insetInlineEnd: -10, top: -2 }}>
            <span style={{ width: 30, height: 30, borderRadius: 15, background: 'var(--field)', color: 'var(--muted)' }}><Icon name="x" size={14} sw={2.8} /></span>
          </button>
        </div>
        <div className="sheet-body">
          <label className="field">
            <Icon name="link" size={20} color="var(--muted)" />
            <span className="sr">{t.linkLabel}</span>
            <input value={url} onChange={(e) => { setUrl(e.target.value); setPasted(false); }} placeholder={t.linkPlaceholder} inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            {url ? (
              <button className="icon-btn" aria-label={t.close} onClick={() => { setUrl(''); setPasted(false); }} style={{ width: 36 }}><Icon name="x" size={14} color="var(--muted)" sw={2.6} /></button>
            ) : (
              <button onClick={paste} style={{ height: 36, padding: '0 14px', borderRadius: 10, background: 'var(--tint-bg)', color: 'var(--tint-ink)', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}><Icon name="clip" size={16} />{t.paste}</button>
            )}
          </label>

          {(pasted || info) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: -2 }}>
              {pasted && <span className="pill ok">{t.autoPasted}</span>}
              {info && <span className="pill">{sourceName(info.extractor, s.lang)} · {info.isPlaylist ? `${t.playlist} · ${info.entries.length} ${t.items}` : t.single}</span>}
            </div>
          )}

          {loading && (
            <div role="status" style={{ display: 'flex', gap: 12, alignItems: 'center', background: 'var(--field)', borderRadius: 16, padding: 8 }}>
              <div style={{ width: 112, height: 64, borderRadius: 10, background: 'var(--line2)', opacity: 0.6 }} />
              <span className="muted" style={{ fontSize: 15 }}>{t.fetching}</span>
            </div>
          )}
          {err && (
            <div role="alert" style={{ display: 'flex', gap: 10, alignItems: 'center', background: 'var(--bad-bg)', color: 'var(--bad)', borderRadius: 14, padding: '10px 12px', fontSize: 15 }}>
              <Icon name="alert" size={20} />{err}
            </div>
          )}

          {info && (
            <>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', background: 'var(--field)', borderRadius: 16, padding: 8 }}>
                <div style={{ position: 'relative', flex: 'none', width: 112, height: 64, borderRadius: 10, background: 'var(--thumb)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', color: 'var(--tint-ink)' }}>
                  {info.thumbnail ? <img src={info.thumbnail} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Icon name="play" size={20} />}
                  {dur > 0 && <span className="n" style={{ position: 'absolute', bottom: 4, left: 4, padding: '0 5px', borderRadius: 5, background: 'rgba(0,0,0,.65)', color: '#fff', fontSize: 11, fontWeight: 600 }}>{fmtTime(dur)}</span>}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div dir="auto" style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{info.title}</div>
                  <div className="muted" style={{ fontSize: 13 }}>{info.uploader}</div>
                  {!info.isPlaylist && <button onClick={() => openPreview(info.url)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 32, color: 'var(--tint)', fontSize: 13, fontWeight: 700 }}><Icon name="play" size={12} />{t.watchFirst}</button>}
                </div>
              </div>

              {o.panel}
            </>
          )}
        </div>
        <div className="sheet-foot">
          {o.button}
        </div>
      </section>
    </>
  );
}

