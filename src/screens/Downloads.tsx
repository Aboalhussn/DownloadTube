import { useRef, useState } from 'react';
import { useApp } from '../store';
import { Downloader, type DownloadItem } from '../native';
import { Icon } from '../icons';
import { fmtMB, fmtTime, sourceName } from '../i18n';

type Filter = 'all' | 'running' | 'done';

export default function Downloads({ items, refresh }: { items: DownloadItem[]; refresh: () => void }) {
  const { t, s, openPlayer, openSheet } = useApp();
  const [f, setF] = useState<Filter>('all');
  const active = items.filter((x) => x.status !== 'done');
  const done = items.filter((x) => x.status === 'done');

  return (
    <main className="screen">
      <header className="pad" style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 30 }}>
        <h1 className="large-title">{t.downloads}</h1>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={f === 'all'} onClick={() => setF('all')}>{t.all}</button>
          <button role="tab" aria-selected={f === 'running'} onClick={() => setF('running')}>{t.running}{active.length > 0 && <span className="n"> {active.length}</span>}</button>
          <button role="tab" aria-selected={f === 'done'} onClick={() => setF('done')}>{t.done}</button>
        </div>
      </header>

      {!items.length && (
        <div className="pad" style={{ marginTop: 80, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 72, height: 72, borderRadius: 36, background: 'var(--tint-bg)', color: 'var(--tint-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="down" size={32} /></span>
          <h2 style={{ margin: '8px 0 0', fontSize: 20 }}>{t.emptyTitle}</h2>
          <p className="muted" style={{ margin: 0, fontSize: 15 }}>{t.emptySub}</p>
          <button className="btn-primary" style={{ width: 220, marginTop: 12 }} onClick={() => openSheet('', true)}>{t.downloadVideo}</button>
        </div>
      )}

      <section className="pad" style={{ paddingTop: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {f !== 'done' && active.length > 0 && (
          <>
            <h2 className="section-h">{t.downloading}</h2>
            <div className="card">
              {active.map((it) => <ActiveRow key={it.id} it={it} refresh={refresh} />)}
            </div>
          </>
        )}
        {f !== 'running' && done.length > 0 && (
          <>
            <h2 className="section-h" style={{ marginTop: 12 }}>{t.done}</h2>
            <div className="card">
              {done.map((it) => <DoneRow key={it.id} it={it} lang={s.lang} onOpen={() => openPlayer(it.id)} refresh={refresh} />)}
            </div>
            <p className="footnote">{t.savedInGallery} <span className="n">DownloadTube</span></p>
          </>
        )}
      </section>
    </main>
  );
}

function Thumb({ it }: { it: DownloadItem }) {
  const audio = it.kind === 'audio';
  return (
    <span style={{ flex: 'none', width: 64, height: 44, borderRadius: 9, background: audio ? 'rgba(255,138,61,.18)' : 'var(--thumb)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', color: audio ? 'var(--accent-ink)' : 'var(--tint-ink)' }}>
      {it.thumbnail && !audio ? <img src={it.thumbnail} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Icon name={audio ? 'music' : 'film'} size={18} />}
    </span>
  );
}

function ActiveRow({ it, refresh }: { it: DownloadItem; refresh: () => void }) {
  const { t } = useApp();
  const paused = it.status === 'paused';
  const failed = it.status === 'failed';
  const swipe = useSwipe(() => Downloader.cancel({ id: it.id }).then(refresh));
  const meta = failed ? '' : `${Math.round(it.progress)}%${it.totalBytes ? ` · ${fmtMB(it.doneBytes)} / ${fmtMB(it.totalBytes)}` : ''}${!paused && it.speed ? ` · ${it.speed}` : ''}`;
  return (
    <div className="swipe-wrap" style={{ position: 'relative', overflow: 'hidden' }}>
      <button className="swipe-action" onClick={() => Downloader.cancel({ id: it.id }).then(refresh)} aria-label={t.cancel}>{t.cancel}</button>
      <div {...swipe.bind} style={{ ...swipe.style, padding: '12px 14px', display: 'flex', gap: 12, alignItems: 'center', background: 'var(--card)', position: 'relative' }}>
        <Thumb it={it} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ fontSize: 17, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
          {!failed && <div className={'bar' + (paused ? ' paused' : '')}><div style={{ width: it.progress + '%' }} /></div>}
          <div className="muted" style={{ fontSize: 13, display: 'flex', gap: 4, alignItems: 'center' }}>
            {paused && <span style={{ color: 'var(--accent-ink)' }}>{t.paused} ·</span>}
            {it.status === 'queued' && <span>{t.queued}</span>}
            {failed ? <span style={{ color: 'var(--bad)' }}>{t.failed}{it.error ? ` · ${it.error.slice(0, 60)}` : ''}</span> : <span className="n">{meta}</span>}
          </div>
        </div>
        {failed ? (
          <button className="icon-btn" aria-label={t.retry} onClick={() => Downloader.resume({ id: it.id }).then(refresh)}><span><Icon name="refresh" size={16} /></span></button>
        ) : (
          <button className="icon-btn" aria-label={paused ? t.resume : t.pause} onClick={() => (paused ? Downloader.resume({ id: it.id }) : Downloader.pause({ id: it.id })).then(refresh)}>
            <span><Icon name={paused ? 'play' : 'pause'} size={14} /></span>
          </button>
        )}
      </div>
    </div>
  );
}

function DoneRow({ it, lang, onOpen, refresh }: { it: DownloadItem; lang: 'ar' | 'en'; onOpen: () => void; refresh: () => void }) {
  const { t } = useApp();
  const [ask, setAsk] = useState(false);
  const swipe = useSwipe(() => setAsk(true));
  const q = it.kind === 'audio' ? `MP3 · ${it.audioKbps}k` : it.height ? `${it.height}p` : 'MP4';
  const clip = it.start !== undefined && it.end !== undefined && it.start !== null ? ` · ${t.clip}` : '';
  const len = it.start != null && it.end != null ? it.end - it.start : it.duration;
  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <button className="swipe-action" onClick={() => setAsk(true)} aria-label={t.delete}>{t.delete}</button>
      <button {...swipe.bind} onClick={() => !swipe.moved() && onOpen()} style={{ ...swipe.style, width: '100%', padding: '10px 14px', display: 'flex', gap: 12, alignItems: 'center', background: 'var(--card)', textAlign: 'start', position: 'relative' }}>
        <Thumb it={it} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
          <div className="muted" style={{ fontSize: 13 }}>{sourceName(it.extractor, lang)}{clip} · <span className="n">{q} · {fmtMB(it.totalBytes)}{len ? ` · ${fmtTime(len)}` : ''}</span></div>
        </div>
        <span className="dir-icon" style={{ color: 'var(--faint)' }}><Icon name="chevEnd" size={16} /></span>
      </button>
      {ask && (
        <div role="alertdialog" style={{ position: 'absolute', inset: 0, background: 'var(--card)', display: 'flex', alignItems: 'center', gap: 8, padding: '0 14px' }}>
          <span style={{ flex: 1, fontSize: 15 }}>{t.deleteConfirm}</span>
          <button onClick={() => setAsk(false)} style={{ minHeight: 44, padding: '0 12px', color: 'var(--muted)' }}>{t.no}</button>
          <button onClick={() => Downloader.remove({ id: it.id, deleteFile: true }).then(refresh)} style={{ minHeight: 44, padding: '0 14px', borderRadius: 12, background: 'var(--bad-bg)', color: 'var(--bad)', fontWeight: 700 }}>{t.yesDelete}</button>
        </div>
      )}
    </div>
  );
}

/** iOS-style swipe toward the end side reveals an action. */
function useSwipe(onFull: () => void) {
  const x0 = useRef<number | null>(null);
  const [dx, setDx] = useState(0);
  const movedRef = useRef(false);
  const rtl = document.documentElement.dir === 'rtl';
  const sign = rtl ? 1 : -1; // RTL: swipe right reveals the action on the left... keep action on the end side
  return {
    moved: () => movedRef.current,
    style: { transform: `translateX(${dx}px)`, transition: x0.current === null ? 'transform .2s' : 'none', touchAction: 'pan-y' as const },
    bind: {
      onPointerDown: (e: React.PointerEvent) => { x0.current = e.clientX; movedRef.current = false; },
      onPointerMove: (e: React.PointerEvent) => {
        if (x0.current === null) return;
        const d = (e.clientX - x0.current) * sign;
        if (Math.abs(d) > 8) movedRef.current = true;
        setDx(Math.max(0, Math.min(110, d)) * sign);
      },
      onPointerUp: () => {
        if (x0.current === null) return;
        const d = Math.abs(dx);
        x0.current = null;
        if (d > 100) { setDx(0); onFull(); } else setDx(d > 40 ? 90 * sign : 0);
        setTimeout(() => (movedRef.current = false), 50);
      },
      onPointerCancel: () => { x0.current = null; setDx(0); },
    },
  };
}
