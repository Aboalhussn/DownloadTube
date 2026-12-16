import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clipboard } from '@capacitor/clipboard';
import { useApp } from '../store';
import { Downloader, type Kind, type MediaInfo } from '../native';
import { Icon } from '../icons';
import { fmtMB, fmtTime, sourceName } from '../i18n';

const URL_RE = /https?:\/\/[^\s]+/i;
const pickUrl = (txt: string) => (txt.match(URL_RE)?.[0] || '').replace(/[)\]>"'،,]+$/, '');
const AUDIO = [320, 192, 128];

function parseTime(v: string): number | null {
  const parts = v.trim().split(':').map((x) => Number(x));
  if (!parts.length || parts.some((x) => Number.isNaN(x) || x < 0)) return null;
  return parts.reduce((a, x) => a * 60 + x, 0);
}

export default function DownloadSheet({ initialUrl, autoPaste, onClose, onStarted }: { initialUrl: string; autoPaste: boolean; onClose: () => void; onStarted: () => void }) {
  const { t, s, toast } = useApp();
  const [url, setUrl] = useState(initialUrl);
  const [pasted, setPasted] = useState(false);
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [kind, setKind] = useState<Kind>('video');
  const [height, setHeight] = useState(s.defHeight);
  const [kbps, setKbps] = useState(s.audioKbps);
  const [trim, setTrim] = useState(false);
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [noWm, setNoWm] = useState(true);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [starting, setStarting] = useState(false);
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
        setRange([0, inf.duration || 0]);
        setPicked(new Set(inf.entries.map((_, i) => i)));
        const hs = inf.qualities.map((q) => q.height);
        if (hs.length && !hs.includes(height)) {
          const best = hs.reduce((a, h) => (Math.abs(h - s.defHeight) < Math.abs(a - s.defHeight) ? h : a), hs[0]);
          setHeight(best);
        }
      }).catch((e: Error) => {
        if (id !== reqId.current) return;
        setErr(/login|private|cookies|sign in/i.test(String(e?.message)) ? t.needLogin : t.badLink);
      }).finally(() => { if (id === reqId.current) setLoading(false); });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const dur = info?.duration || 0;
  const canTrim = !!info && !info.isPlaylist && dur > 2;
  const ratio = trim && canTrim && dur ? (range[1] - range[0]) / dur : 1;

  const qualities = useMemo(() => {
    if (!info) return [];
    const std = [1080, 720, 480, 360];
    const qs = info.qualities.filter((q) => std.includes(q.height));
    const list = qs.length ? qs : info.qualities.slice(0, 4);
    return list.map((q) => ({ ...q, bytes: q.bytes ? q.bytes + info.audioBytes : 0 }));
  }, [info]);

  const audioSize = (k: number) => (dur ? (k * 1000 * dur) / 8 : 0);
  const selBytes = kind === 'video' ? qualities.find((q) => q.height === height)?.bytes || 0 : audioSize(kbps);
  const sizeTxt = selBytes ? fmtMB(selBytes * ratio) : '';
  const label = kind === 'video' ? (height ? `${height}p` : 'Best') : `MP3 ${kbps}k`;

  const start = async () => {
    if (!info || starting) return;
    setStarting(true);
    try {
      const base = {
        extractor: info.extractor, kind, height: kind === 'video' ? height : 0, audioKbps: kbps,
        noWatermark: info.watermarkable ? noWm : undefined,
      };
      if (info.isPlaylist) {
        const idx = [...picked].sort((a, b) => a - b);
        for (const i of idx) {
          const e = info.entries[i];
          await Downloader.start({ ...base, url: e.url, title: e.title, thumbnail: '', duration: e.duration });
        }
      } else {
        await Downloader.start({
          ...base, url: info.url, title: info.title, thumbnail: info.thumbnail, duration: dur,
          start: trim && canTrim ? Math.floor(range[0]) : undefined,
          end: trim && canTrim ? Math.ceil(range[1]) : undefined,
        });
      }
      toast(t.started);
      onStarted();
    } catch (e) {
      toast(String((e as Error)?.message || t.badLink));
    } finally { setStarting(false); }
  };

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
                  <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{info.title}</div>
                  <div className="muted" style={{ fontSize: 13 }}>{info.uploader}</div>
                </div>
              </div>

              <div className="seg" role="tablist" aria-label={t.quality}>
                <button role="tab" aria-selected={kind === 'video'} onClick={() => setKind('video')}><Icon name="film" size={16} />{t.video}</button>
                <button role="tab" aria-selected={kind === 'audio'} onClick={() => setKind('audio')}><Icon name="music" size={16} />{t.audio} <span className="n">MP3</span></button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="muted" style={{ fontSize: 14 }}>{t.quality}</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {kind === 'video'
                    ? qualities.map((q) => (
                      <button key={q.height} className="chip-q" aria-pressed={q.height === height} onClick={() => setHeight(q.height)}>
                        <span className="n" style={{ fontSize: 15, fontWeight: 700 }}>{q.height}p</span>
                        <span className="n muted" style={{ fontSize: 11 }}>{q.bytes ? fmtMB(q.bytes * ratio) : '—'}</span>
                      </button>
                    ))
                    : AUDIO.map((k) => (
                      <button key={k} className="chip-q" aria-pressed={k === kbps} onClick={() => setKbps(k)}>
                        <span className="n" style={{ fontSize: 15, fontWeight: 700 }}>{k}k</span>
                        <span className="n muted" style={{ fontSize: 11 }}>{fmtMB(audioSize(k) * ratio)}</span>
                      </button>
                    ))}
                  {kind === 'video' && !qualities.length && (
                    <button className="chip-q" aria-pressed="true"><span style={{ fontSize: 15, fontWeight: 700 }}>Best</span></button>
                  )}
                </div>
              </div>

              {info.watermarkable && (
                <div style={{ background: 'var(--field)', borderRadius: 16, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ flex: 1, fontSize: 17, fontWeight: 600 }}>{t.noWatermark}</span>
                  <button className="switch" role="switch" aria-checked={noWm} aria-label={t.noWatermark} onClick={() => setNoWm(!noWm)} />
                </div>
              )}

              {canTrim && (
                <div style={{ background: 'var(--field)', borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Icon name="scissors" size={20} color="var(--tint-ink)" />
                    <span style={{ flex: 1, fontSize: 17, fontWeight: 600 }}>{t.trimOnly}</span>
                    <button className="switch" role="switch" aria-checked={trim} aria-label={t.trimOnly} onClick={() => setTrim(!trim)} />
                  </div>
                  {trim && <TrimRange dur={dur} value={range} onChange={setRange} />}
                </div>
              )}

              {info.isPlaylist && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="muted" style={{ fontSize: 14 }}>{t.chooseItems}</span>
                    <button className="btn-text" style={{ fontSize: 15 }} onClick={() => setPicked(picked.size === info.entries.length ? new Set() : new Set(info.entries.map((_, i) => i)))}>{t.selectAll}</button>
                  </div>
                  <div className="group">
                    {info.entries.map((e, i) => (
                      <button key={e.id + i} className="row" role="checkbox" aria-checked={picked.has(i)} onClick={() => { const n = new Set(picked); if (n.has(i)) n.delete(i); else n.add(i); setPicked(n); }}>
                        <span style={{ width: 24, height: 24, borderRadius: 12, border: '2px solid ' + (picked.has(i) ? 'var(--tint)' : 'var(--line2)'), background: picked.has(i) ? 'var(--tint)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{picked.has(i) && <Icon name="check" size={14} color="#fff" sw={3} />}</span>
                        <span className="label" style={{ fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.title}</span>
                        {e.duration > 0 && <span className="value n" style={{ fontSize: 13 }}>{fmtTime(e.duration)}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        <div className="sheet-foot">
          <button className="btn-primary" disabled={!info || starting || (info.isPlaylist && picked.size === 0)} onClick={start}>
            <Icon name="down" size={20} color="#fff" sw={2.4} />
            {t.download}{info && <> · <span className="n">{label}{sizeTxt ? ` · ${sizeTxt}` : ''}</span></>}
          </button>
        </div>
      </section>
    </>
  );
}

function TrimRange({ dur, value, onChange }: { dur: number; value: [number, number]; onChange: (v: [number, number]) => void }) {
  const { t } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<0 | 1 | null>(null);
  const [a, b] = value;
  const pct = (x: number) => (dur ? (x / dur) * 100 : 0);

  const move = useCallback((clientX: number) => {
    const el = ref.current; if (!el || drag.current === null) return;
    const r = el.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * dur;
    if (drag.current === 0) onChange([Math.min(x, b - 1), b]);
    else onChange([a, Math.max(x, a + 1)]);
  }, [a, b, dur, onChange]);

  const down = (which: 0 | 1) => (e: React.PointerEvent) => {
    drag.current = which; (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const key = (which: 0 | 1) => (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    if (which === 0) onChange([Math.max(0, Math.min(a + step, b - 1)), b]);
    else onChange([a, Math.min(dur, Math.max(b + step, a + 1))]);
  };

  const [ea, setEa] = useState(fmtTime(a));
  const [eb, setEb] = useState(fmtTime(b));
  useEffect(() => setEa(fmtTime(a)), [a]);
  useEffect(() => setEb(fmtTime(b)), [b]);

  return (
    <>
      <div className="range" ref={ref} onPointerMove={(e) => move(e.clientX)} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
        <div className="track" />
        <div className="fill" style={{ left: pct(a) + '%', width: pct(b - a) + '%' }} />
        <span className="knob" role="slider" tabIndex={0} aria-label={t.from} aria-valuemin={0} aria-valuemax={dur} aria-valuenow={Math.round(a)} aria-valuetext={fmtTime(a)} style={{ left: pct(a) + '%' }} onPointerDown={down(0)} onKeyDown={key(0)} />
        <span className="knob" role="slider" tabIndex={0} aria-label={t.to} aria-valuemin={0} aria-valuemax={dur} aria-valuenow={Math.round(b)} aria-valuetext={fmtTime(b)} style={{ left: pct(b) + '%' }} onPointerDown={down(1)} onKeyDown={key(1)} />
      </div>
      <div dir="ltr" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <label className="timebox" dir="rtl">{t.from}
          <input className="n" value={ea} inputMode="numeric" onChange={(e) => setEa(e.target.value)} onBlur={() => { const v = parseTime(ea); if (v !== null) onChange([Math.max(0, Math.min(v, b - 1)), b]); else setEa(fmtTime(a)); }} />
        </label>
        <label className="timebox" dir="rtl">{t.to}
          <input className="n" value={eb} inputMode="numeric" onChange={(e) => setEb(e.target.value)} onBlur={() => { const v = parseTime(eb); if (v !== null) onChange([a, Math.min(dur, Math.max(v, a + 1))]); else setEb(fmtTime(b)); }} />
        </label>
        <span dir="rtl" className="muted" style={{ fontSize: 13 }}>{t.length} <span className="n">{fmtTime(b - a)}</span></span>
      </div>
    </>
  );
}
