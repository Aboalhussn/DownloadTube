import { useEffect, useRef, useState } from 'react';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar } from '@capacitor/status-bar';
import { useApp } from '../store';
import { Downloader, fileSrc, isNative, type DownloadItem } from '../native';
import { Icon } from '../icons';
import { fmtMB, fmtTime, sourceName } from '../i18n';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export default function Player({ item, onClose }: { item: DownloadItem; onClose: () => void }) {
  const { t, s, openSheet } = useApp();
  const v = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState(1);
  const [fs, setFs] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const [panel, setPanel] = useState(false);
  const [chrome, setChrome] = useState(true);
  const [ask, setAsk] = useState(false);
  const hideTimer = useRef<number>(0);
  const audio = item.kind === 'audio';
  const src = fileSrc(item.fileUri);

  useEffect(() => { if (v.current) v.current.playbackRate = rate; }, [rate]);

  // orientation follows fullscreen state
  useEffect(() => {
    if (!isNative) return;
    if (fs) {
      StatusBar.hide().catch(() => {});
      ScreenOrientation.lock({ orientation: landscape ? 'landscape' : 'portrait' }).catch(() => {});
    } else {
      StatusBar.show().catch(() => {});
      ScreenOrientation.lock({ orientation: 'portrait' }).catch(() => {});
    }
  }, [fs, landscape]);
  useEffect(() => () => { if (isNative) { StatusBar.show().catch(() => {}); ScreenOrientation.lock({ orientation: 'portrait' }).catch(() => {}); } }, []);

  const poke = () => {
    setChrome(true); window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => { if (!panel) setChrome(false); }, 3500);
  };
  const toggle = () => { const el = v.current; if (!el) return; if (el.paused) el.play().catch(() => {}); else el.pause(); poke(); };
  // taps on the picture: one tap shows/hides the controls (fullscreen) or plays/pauses (inline);
  // two quick taps on the right jump +5 s, on the left -5 s.
  const lastTap = useRef<{ t: number; side: 'L' | 'R' } | null>(null);
  const tapTimer = useRef<number>(0);
  const [ripple, setRipple] = useState<{ side: 'L' | 'R'; n: number } | null>(null);
  const rippleTimer = useRef<number>(0);
  const onTap = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const side: 'L' | 'R' = e.clientX - r.left < r.width / 2 ? 'L' : 'R';
    const now = Date.now();
    const prev = lastTap.current;
    if (prev && now - prev.t < 300 && prev.side === side) {
      window.clearTimeout(tapTimer.current);
      lastTap.current = { t: now, side };
      const el = v.current;
      if (el) el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + (side === 'R' ? 5 : -5)));
      setRipple((o) => ({ side, n: o && o.side === side ? o.n + 5 : 5 }));
      window.clearTimeout(rippleTimer.current);
      rippleTimer.current = window.setTimeout(() => setRipple(null), 650);
      return;
    }
    lastTap.current = { t: now, side };
    window.clearTimeout(tapTimer.current);
    tapTimer.current = window.setTimeout(() => {
      lastTap.current = null;
      if (fs) { if (panel) setPanel(false); else { setChrome((c) => !c); window.clearTimeout(hideTimer.current); } }
      else toggle();
    }, 300);
  };
  const skip = (d: number) => { const el = v.current; if (el) el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + d)); poke(); };
  const enterFs = () => {
    const el = v.current;
    setLandscape(!!el && el.videoWidth > el.videoHeight);
    setFs(true); poke();
  };

  const seekRef = useRef<HTMLDivElement>(null);
  const seeking = useRef(false);
  const seekTo = (clientX: number) => {
    const el = seekRef.current, vid = v.current; if (!el || !vid || !vid.duration) return;
    const r = el.getBoundingClientRect();
    vid.currentTime = Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * vid.duration;
  };
  const pct = dur ? (cur / dur) * 100 : 0;

  const scrub = (
    <div dir="ltr" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span className="n" style={{ fontSize: 12, opacity: 0.8 }}>{fmtTime(cur)}</span>
      <div className="scrub" ref={seekRef} role="slider" tabIndex={0} aria-label={t.play} aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(cur)} aria-valuetext={fmtTime(cur)}
        onPointerDown={(e) => { seeking.current = true; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); seekTo(e.clientX); poke(); }}
        onPointerMove={(e) => seeking.current && seekTo(e.clientX)}
        onPointerUp={() => (seeking.current = false)}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') skip(5); if (e.key === 'ArrowLeft') skip(-5); }}>
        <div><div style={{ width: pct + '%' }} /></div>
      </div>
      <span className="n" style={{ fontSize: 12, opacity: 0.8 }}>-{fmtTime(dur - cur)}</span>
    </div>
  );

  const transport = (big: number, color: string, bg: string) => (
    <div dir="ltr" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 40 }}>
      <button aria-label={t.back10} onClick={() => skip(-10)} className="glass-btn" style={{ width: 48, height: 48, color }}><Icon name="rewind" size={28} color={color} /></button>
      <button aria-label={playing ? t.pause : t.play} onClick={toggle} style={{ width: big, height: big, borderRadius: big / 2, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: bg === '#ffffff' || bg === 'var(--text)' ? 'var(--page)' : '#fff' }}>
        <Icon name={playing ? 'pause' : 'play'} size={28} />
      </button>
      <button aria-label={t.fwd10} onClick={() => skip(10)} className="glass-btn" style={{ width: 48, height: 48, color }}><Icon name="ffwd" size={28} color={color} /></button>
    </div>
  );

  const settingsPanel = (
    <div className="panel" role="dialog" aria-label={t.speedQuality} onClick={(e) => e.stopPropagation()}>
      <span style={{ fontSize: 13, color: '#a3b2d6' }}>{t.speed}</span>
      <div className="speed-grid">
        {SPEEDS.map((x) => <button key={x} aria-pressed={x === rate} onClick={() => setRate(x)}>{x}x</button>)}
      </div>
      {!audio && (
        <>
          <div aria-hidden="true" style={{ height: 1, background: 'rgba(157,188,255,.16)' }} />
          <span style={{ fontSize: 13, color: '#a3b2d6' }}>{t.quality}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 36 }}>
            <Icon name="check" size={18} color="#4d86ff" sw={2.6} />
            <span className="n" style={{ fontSize: 16, fontWeight: 700 }}>{item.height ? `${item.height}p` : 'MP4'}</span>
            <span style={{ flex: 1, fontSize: 13, color: '#a3b2d6' }}>{t.downloaded}</span>
          </div>
          <button onClick={() => { setFs(false); onClose(); openSheet(item.url); }} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 36, color: '#9dbcff', fontSize: 15, textAlign: 'start' }}>
            <Icon name="down" size={18} color="#9dbcff" />{t.redownloadAt} <span className="n">{item.height >= 1080 ? '720p' : '1080p'}</span>
          </button>
        </>
      )}
    </div>
  );

  const speedPill = (
    <button aria-label={t.speedQuality} aria-expanded={panel} onClick={(e) => { e.stopPropagation(); setPanel(!panel); poke(); }} style={{ height: 44, display: 'flex', alignItems: 'center' }}>
      <span style={{ height: 34, padding: '0 12px', borderRadius: 17, background: 'rgba(77,134,255,.3)', border: '1px solid #4d86ff', color: '#fff', display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700 }}>
        <Icon name="sliders" size={16} color="#fff" /><span className="n">{rate}x{!audio && item.height ? ` · ${item.height}p` : ''}</span>
      </span>
    </button>
  );

  const len = item.start != null && item.end != null ? `${t.clip} ${t.from} ${fmtTime(item.start)} ${t.to} ${fmtTime(item.end)}` : '';

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'var(--page)', overflowY: 'auto', paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <header style={{ height: 52, padding: '0 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button onClick={onClose} style={{ height: 44, display: 'flex', alignItems: 'center', gap: 2, color: 'var(--tint)', fontSize: 17 }}>
          <span className="dir-icon"><Icon name="chevStart" size={24} sw={2.6} /></span>{t.completed}
        </button>
        <button className="icon-btn" aria-label={t.share} onClick={() => Downloader.share({ id: item.id })}><Icon name="share" /></button>
      </header>

      <div className={fs ? 'fs' : 'player-video'} style={fs ? undefined : { marginTop: 24 }} onClick={onTap}>
        {ripple && (
          <div className="ripple" style={ripple.side === 'R' ? { right: '-20%' } : { left: '-20%' }}>
            <div dir="ltr" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, color: '#fff', [ripple.side === 'R' ? 'marginRight' : 'marginLeft']: '30%' }}>
              <Icon name={ripple.side === 'R' ? 'ffwd' : 'rewind'} size={26} color="#fff" />
              <span style={{ fontSize: 14, fontWeight: 700 }}>{ripple.side === 'R' ? '+' : '-'}{ripple.n} {s.lang === 'ar' ? 'ثواني' : 's'}</span>
            </div>
          </div>
        )}
        {audio && !fs && (
          <div aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'radial-gradient(circle at 50% 45%, #3a2a1d, #0a0f22 70%)', color: '#ffb37f' }}><Icon name="music" size={56} /></div>
        )}
        <video
          ref={v} src={src} playsInline preload="metadata" poster={audio ? undefined : item.thumbnail || undefined}
          style={audio && !fs ? { opacity: 0 } : undefined}
          onPlay={() => { setPlaying(true); poke(); }} onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
        />
        {!fs && (
          <div style={{ position: 'absolute', bottom: 6, right: 6, display: 'flex', alignItems: 'center' }} dir="ltr">
            <button aria-label={t.speedQuality} onClick={() => { enterFs(); setPanel(true); }} style={{ height: 44, display: 'flex', alignItems: 'center' }}>
              <span style={{ height: 34, padding: '0 10px', borderRadius: 17, background: 'rgba(0,0,0,.5)', color: '#fff', display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 700 }}><Icon name="sliders" size={15} color="#fff" /><span className="n">{rate}x</span></span>
            </button>
            {!audio && (
              <button aria-label={t.fullscreen} onClick={enterFs} className="glass-btn"><span style={{ width: 34, height: 34, background: 'rgba(0,0,0,.5)' }}><Icon name="expand" size={18} color="#fff" sw={2.2} /></span></button>
            )}
          </div>
        )}

        {fs && chrome && (
          <>
            <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(0,0,0,.55), rgba(0,0,0,0) 28%, rgba(0,0,0,0) 65%, rgba(0,0,0,.65))', pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: landscape ? 12 : 'calc(env(safe-area-inset-top, 0px) + 10px)', left: landscape ? 48 : 12, right: landscape ? 48 : 12, display: 'flex', alignItems: 'center', gap: 8 }}>
              <button className="glass-btn" aria-label={t.exitFullscreen} onClick={(e) => { e.stopPropagation(); setFs(false); setPanel(false); }}><span><Icon name="shrink" size={18} color="#fff" sw={2.2} /></span></button>
              <span dir="auto" style={{ flex: 1, fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</span>
              <button className="glass-btn" aria-label={t.rotate} onClick={(e) => { e.stopPropagation(); setLandscape(!landscape); poke(); }}><span><Icon name="rotate" size={20} color="#fff" /></span></button>
            </div>
            <div style={{ position: 'absolute', top: landscape ? '50%' : '42%', left: '50%', transform: 'translate(-50%, -50%)' }} onClick={(e) => e.stopPropagation()}>
              {transport(landscape ? 64 : 72, '#fff', 'rgba(255,255,255,.18)')}
            </div>
            <div onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', bottom: landscape ? 14 : 'calc(env(safe-area-inset-bottom, 0px) + 24px)', left: landscape ? 48 : 16, right: landscape ? 48 : 16, display: 'flex', flexDirection: landscape ? 'row' : 'column', alignItems: landscape ? 'center' : 'stretch', gap: 10 }}>
              {landscape ? <>{speedPill}<div style={{ flex: 1 }}>{scrub}</div></> : <>{scrub}<div style={{ display: 'flex' }}>{speedPill}</div></>}
            </div>
            {panel && (
              <div style={{ position: 'absolute', ...(landscape ? { top: 62, insetInlineStart: 56 } : { bottom: 'calc(env(safe-area-inset-bottom, 0px) + 130px)', insetInlineStart: 16 }) }}>{settingsPanel}</div>
            )}
          </>
        )}
      </div>

      {!fs && (
        <>
          <div className="pad" style={{ paddingTop: 16 }}>{scrub}</div>
          <div style={{ marginTop: 10 }}>{transport(72, 'var(--text)', 'var(--text)')}</div>
          <section className="pad" style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h1 dir="auto" style={{ margin: 0, fontSize: 20, fontWeight: 800, lineHeight: 1.35 }}>{item.title}</h1>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>{sourceName(item.extractor, s.lang)}{len ? ` · ${len}` : ''} · <span className="n">{fmtMB(item.totalBytes)}</span></p>
          </section>
          <div className="pad" style={{ marginTop: 20, display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
            <button onClick={() => Downloader.share({ id: item.id })} className="card" style={{ height: 64, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, fontSize: 13 }}><Icon name="share" size={20} color="var(--tint-ink)" />{t.share}</button>
            <button onClick={() => Downloader.openInGallery({ id: item.id })} className="card" style={{ height: 64, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, fontSize: 13 }}><Icon name="photo" size={20} color="var(--tint-ink)" />{t.inGallery}</button>
            <button onClick={() => setAsk(true)} className="card" style={{ height: 64, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, fontSize: 13, color: 'var(--bad)' }}><Icon name="trash" size={20} />{t.delete}</button>
          </div>
          {ask && (
            <div className="pad" style={{ marginTop: 12 }}>
              <div className="card" role="alertdialog" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ flex: 1, fontSize: 15 }}>{t.deleteConfirm}</span>
                <button onClick={() => setAsk(false)} style={{ minHeight: 44, padding: '0 12px', color: 'var(--muted)' }}>{t.no}</button>
                <button onClick={() => Downloader.remove({ id: item.id, deleteFile: true }).then(onClose)} style={{ minHeight: 44, padding: '0 14px', borderRadius: 12, background: 'var(--bad-bg)', color: 'var(--bad)', fontWeight: 700 }}>{t.yesDelete}</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
