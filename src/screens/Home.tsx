import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../store';
import { Downloader, type DownloadItem, type FeedItem, type FeedKind } from '../native';
import { Icon, Logo } from '../icons';
import { fmtTime } from '../i18n';
import { Confirm } from '../components';

type Section = 'dl' | 'yt' | 'mu';

// results survive switching tabs/sections
const cache: Record<string, FeedItem[]> = {};

export default function Home({ items, signedIn, onAccount }: { items: DownloadItem[]; signedIn: boolean; onAccount: () => void }) {
  const { t, s } = useApp();
  const [sec, setSec] = useState<Section>('dl');
  return (
    <main className="screen">
      <header className="pad" dir="ltr" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', paddingTop: 30 }}>
        <h1 className="large-title n" style={{ fontSize: 32, lineHeight: 1.2 }}>DownloadTube</h1>
        {signedIn ? (
          <button className="icon-btn" aria-label={t.youtube} onClick={onAccount}><span style={{ width: 36, height: 36, borderRadius: 18, background: '#e5352b', color: '#fff' }}><Icon name="user" size={18} color="#fff" /></span></button>
        ) : <span style={{ width: 44 }} />}
      </header>
      <div className="pad" style={{ marginTop: 14 }}>
        <div className="seg home-seg" role="tablist">
          <button role="tab" aria-selected={sec === 'dl'} onClick={() => setSec('dl')}><Icon name="down" size={16} />{t.secDownload}</button>
          <button role="tab" aria-selected={sec === 'yt'} onClick={() => setSec('yt')}><Icon name="film" size={16} />{t.secYouTube}</button>
          <button role="tab" aria-selected={sec === 'mu'} onClick={() => setSec('mu')}><Icon name="music" size={16} />{t.secMusic}</button>
        </div>
      </div>
      {sec === 'dl' && <DownloadSection items={items} />}
      {sec === 'yt' && <YouTubeSection signedIn={signedIn} lang={s.lang} />}
      {sec === 'mu' && <MusicSection signedIn={signedIn} />}
    </main>
  );
}

/* ---------------- Download ---------------- */

function DownloadSection({ items }: { items: DownloadItem[] }) {
  const { t, s, set, openSheet, openPlayer, toast } = useApp();
  const running = items.filter((x) => x.status === 'running' || x.status === 'queued' || x.status === 'paused' || x.status === 'failed');
  const last = items.find((x) => x.status === 'done' && !x.vault);
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState(false);


  const toggleBubble = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const want = !s.bubble;
      if (want) {
        const p = await Downloader.permissions();
        if (!p.overlay && !(await Downloader.requestOverlay()).overlay) { toast(t.overlayNeeded); return; }
      }
      set({ bubble: want });
      Downloader.setBubble({ enabled: want }).catch(() => {});
    } finally { setBusy(false); }
  };

  const first = running.find((x) => x.status === 'running') || running[0];
  return (
    <>
      <section style={{ marginTop: 22, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <button className="hero" style={{ width: 210, height: 210 }} aria-label={t.downloadVideo} onClick={() => openSheet('', true)}>
          <span><Logo size={128} /></span>
        </button>
        <div style={{ textAlign: 'center' }} className="pad">
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{t.tapCircle}</h2>
          <p className="muted" style={{ margin: '2px 0 0', fontSize: 15 }}>{t.tapCircleSub}</p>
        </div>
      </section>
      <section className="pad" style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--tint-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--tint-ink)' }}><Icon name="layers" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 600 }}>{t.bubble}</div>
            <div className="muted" style={{ fontSize: 13 }}>{t.bubbleSub}</div>
          </div>
          <button className="switch" role="switch" aria-checked={s.bubble} aria-label={t.bubble} onClick={toggleBubble} />
        </div>
        {first ? (
          <button className="card" onClick={() => setList(true)} style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'start', width: '100%' }}>
            <span style={{ flex: 'none', width: 56, height: 40, borderRadius: 10, background: 'var(--thumb)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--tint-ink)' }}><Icon name="down" size={18} sw={2.4} /></span>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span className="muted" style={{ fontSize: 13 }}>{t.runningNow} · <span className="n">{running.length}</span></span>
                <span className="n" style={{ fontSize: 13, color: first.status === 'failed' ? 'var(--bad)' : 'var(--tint-ink)' }}>{first.status === 'failed' ? t.failed : `${Math.round(first.progress)}%`}</span>
              </div>
              <div dir="auto" style={{ fontSize: 16, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{first.title}</div>
              <div className={'bar' + (first.status === 'paused' ? ' paused' : '')} style={{ height: 4 }}><div style={{ width: first.progress + '%' }} /></div>
            </div>
            <span className="dir-icon" style={{ color: 'var(--faint)' }}><Icon name="chevEnd" size={16} /></span>
          </button>
        ) : last && (
          <button className="card" onClick={() => openPlayer(last.id)} style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'start', width: '100%' }}>
            <span className="thumb" style={{ width: 56, height: 40, borderRadius: 10, background: 'var(--thumb)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--tint-ink)', overflow: 'hidden', flex: 'none' }}>
              {last.thumbnail && last.kind !== 'audio' ? <img src={last.thumbnail} alt="" /> : <Icon name={last.kind === 'audio' ? 'music' : 'play'} size={16} />}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="muted" style={{ fontSize: 13 }}>{t.lastDownload}</div>
              <div dir="auto" style={{ fontSize: 17, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{last.title}</div>
            </div>
            <span className="dir-icon" style={{ color: 'var(--faint)' }}><Icon name="chevEnd" size={18} /></span>
          </button>
        )}
      </section>
      {list && <RunningSheet items={running} onClose={() => setList(false)} />}
    </>
  );
}

function RunningSheet({ items, onClose }: { items: DownloadItem[]; onClose: () => void }) {
  const { t } = useApp();
  const [ask, setAsk] = useState<DownloadItem | null>(null);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className="sheet" style={{ top: 'auto', maxHeight: '75%' }} role="dialog" aria-modal="true" aria-label={t.runningList}>
        <div className="grabber" aria-hidden="true" />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', height: 40, margin: '0 20px 4px' }}>
          <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{t.runningList}</h1>
          <button aria-label={t.close} onClick={onClose} className="icon-btn" style={{ position: 'absolute', insetInlineEnd: -10, top: -2 }}>
            <span style={{ width: 30, height: 30, borderRadius: 15, background: 'var(--field)', color: 'var(--muted)' }}><Icon name="x" size={14} sw={2.8} /></span>
          </button>
        </div>
        <div style={{ overflowY: 'auto', padding: '0 16px calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
          {!items.length && <p className="muted" style={{ textAlign: 'center', fontSize: 15 }}>{t.noRunning}</p>}
          {items.length > 0 && (
            <div className="card">
              {items.map((it) => {
                const paused = it.status === 'paused', failed = it.status === 'failed';
                return (
                  <div key={it.id} style={{ position: 'relative', padding: '10px 12px', display: 'flex', gap: 10, alignItems: 'center' }}>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div dir="auto" style={{ fontSize: 16, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
                      {!failed && <div className={'bar' + (paused ? ' paused' : '')}><div style={{ width: it.progress + '%' }} /></div>}
                      <div className="muted" style={{ fontSize: 12 }}>
                        {failed ? <span style={{ color: 'var(--bad)' }}>{t.failed}{it.error ? ` · ${it.error.slice(0, 80)}` : ''}</span>
                          : <>{paused && <span style={{ color: 'var(--accent-ink)' }}>{t.paused} · </span>}<span className="n">{Math.round(it.progress)}%{it.speed && !paused ? ` · ${it.speed}` : ''}</span></>}
                      </div>
                    </div>
                    <button className="icon-btn" aria-label={failed ? t.retry : paused ? t.resume : t.pause}
                      onClick={() => (failed || paused ? Downloader.resume({ id: it.id }) : Downloader.pause({ id: it.id }))}>
                      <span><Icon name={failed ? 'refresh' : paused ? 'play' : 'pause'} size={14} /></span>
                    </button>
                    <button className="icon-btn" aria-label={t.cancel} onClick={() => setAsk(it)}><span><Icon name="x" size={14} color="var(--bad)" sw={2.6} /></span></button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      {ask && (
        <Confirm title={t.confirmCancelT} message={t.confirmCancelM.replace('{t}', ask.title)} cancel={t.keepIt} ok={t.yesCancel}
          onCancel={() => setAsk(null)} onOk={() => { Downloader.cancel({ id: ask.id }); setAsk(null); }} />
      )}
    </>
  );
}

/* ---------------- feeds ---------------- */

function useFeed(kind: FeedKind, query: string, enabled: boolean) {
  const key = kind + '|' + query;
  const [items, setItems] = useState<FeedItem[] | null>(cache[key] || null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const req = useRef(0);
  const load = useCallback(() => {
    if (!enabled) return;
    const id = ++req.current;
    setLoading(true); setErr('');
    Downloader.feed({ kind, query }).then((r) => {
      if (id !== req.current) return;
      cache[key] = r.items; setItems(r.items);
    }).catch((e: Error) => { if (id === req.current) setErr(String(e?.message || e)); })
      .finally(() => { if (id === req.current) setLoading(false); });
  }, [kind, query, key, enabled]);
  useEffect(() => { setItems(cache[key] || null); if (!cache[key]) load(); }, [key, load]);
  return { items, err, loading, reload: load };
}

function SearchBox({ placeholder, onSearch }: { placeholder: string; onSearch: (q: string) => void }) {
  const [q, setQ] = useState('');
  return (
    <form className="pad" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); onSearch(q.trim()); (document.activeElement as HTMLElement)?.blur(); }}>
      <label className="field" style={{ height: 44, borderRadius: 12, paddingInlineEnd: 12 }}>
        <Icon name="search" size={18} color="var(--muted)" />
        <span className="sr">{placeholder}</span>
        <input type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} dir="auto" style={{ textAlign: 'start', fontFamily: 'inherit', fontSize: 16 }} />
      </label>
    </form>
  );
}

function Loading({ text }: { text: string }) {
  return <p className="muted" role="status" style={{ textAlign: 'center', fontSize: 15, margin: '28px 20px' }}>{text}</p>;
}

function ErrorBox({ text, onRetry, retry }: { text: string; onRetry: () => void; retry: string }) {
  return (
    <div className="pad" style={{ marginTop: 20, textAlign: 'center' }}>
      <p role="alert" style={{ color: 'var(--bad)', fontSize: 15, margin: 0 }}>{text}</p>
      <button className="btn-text" onClick={onRetry} style={{ margin: '0 auto' }}>{retry}</button>
    </div>
  );
}

function fmtViews(n: number, lang: 'ar' | 'en', word: string) {
  if (!n) return '';
  const v = n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n);
  return lang === 'ar' ? `${v} ${word}` : `${v} ${word}`;
}

function VideoCard({ it, lang }: { it: FeedItem; lang: 'ar' | 'en' }) {
  const { t, openPreview, openSheet } = useApp();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <button className="feed-card" onClick={() => openPreview(it.url)} aria-label={it.title} style={{ position: 'relative', display: 'block', width: '100%', aspectRatio: '16 / 9', borderRadius: 16, background: 'var(--thumb)', overflow: 'hidden' }}>
        {it.thumbnail ? <img src={it.thumbnail} alt="" loading="lazy" /> : <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,.5)' }}><Icon name="play" size={34} /></span>}
        {it.duration > 0 && <span className="n" style={{ position: 'absolute', bottom: 8, left: 8, padding: '1px 6px', borderRadius: 6, background: 'rgba(0,0,0,.7)', color: '#fff', fontSize: 12, fontWeight: 600 }}>{fmtTime(it.duration)}</span>}
      </button>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div dir="auto" style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{it.title}</div>
          <div className="muted" style={{ fontSize: 13 }}>{it.channel}{it.views ? ` · ${fmtViews(it.views, lang, t.views)}` : ''}</div>
        </div>
        <button className="icon-btn" aria-label={t.download} onClick={() => openSheet(it.url)}><span style={{ width: 36, height: 36, borderRadius: 18, background: 'var(--tint-bg)', color: 'var(--tint-ink)' }}><Icon name="down" size={18} sw={2.4} /></span></button>
      </div>
    </div>
  );
}

function YouTubeSection({ signedIn, lang }: { signedIn: boolean; lang: 'ar' | 'en' }) {
  const { t } = useApp();
  const [kind, setKind] = useState<FeedKind>(signedIn ? 'rec' : 'search');
  const [q, setQ] = useState('');
  useEffect(() => { if (!signedIn && kind !== 'search') setKind('search'); }, [signedIn, kind]);
  const f = useFeed(kind, kind === 'search' ? q : '', true);
  const onSearch = (x: string) => { setQ(x); setKind('search'); };
  return (
    <>
      <SearchBox placeholder={t.searchYT} onSearch={onSearch} />
      {signedIn ? (
        <div className="chips" style={{ marginTop: 10 }}>
          {([['rec', t.chipRec], ['subs', t.chipSubs], ['wl', t.chipWL]] as [FeedKind, string][]).map(([k, l]) => (
            <button key={k} className="chip" aria-pressed={kind === k} onClick={() => { setKind(k); setQ(''); }}>{l}</button>
          ))}
          {kind === 'search' && q && <button className="chip" aria-pressed="true">{q}</button>}
        </div>
      ) : <SignInCard />}
      {!signedIn && !q && <h2 className="section-h" style={{ margin: '16px 26px 0' }}>{t.ytOr}</h2>}
      {f.loading && !f.items && <Loading text={t.fetching} />}
      {f.err && !f.items && <ErrorBox text={t.feedError} onRetry={f.reload} retry={t.retry} />}
      <section className="pad" style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {(f.items || []).map((it) => <VideoCard key={it.id + it.url} it={it} lang={lang} />)}
      </section>
    </>
  );
}

function SignInCard() {
  const { t, toast } = useApp();
  const login = async () => {
    const r = await Downloader.accountLogin({ site: 'youtube' }).catch(() => ({ loggedIn: false }));
    if (r.loggedIn) window.dispatchEvent(new Event('dt-accounts'));
    else toast(t.feedError);
  };
  return (
    <section className="pad" style={{ marginTop: 14 }}>
      <div className="card" style={{ padding: '20px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
        <span style={{ width: 56, height: 56, borderRadius: 28, background: 'var(--bad-bg)', color: 'var(--bad)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="film" size={28} /></span>
        <h2 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 800 }}>{t.ytTitle}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>{t.ytSub}</p>
        <button className="btn-primary" style={{ marginTop: 6 }} onClick={login}>{t.ytSignIn}</button>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>{t.ytSignNote}</p>
      </div>
    </section>
  );
}

function MusicSection({ signedIn }: { signedIn: boolean }) {
  const { t, s, toast } = useApp();
  const [q, setQ] = useState('');
  const kind: FeedKind = signedIn && !q ? 'liked' : 'music';
  const f = useFeed(kind, q, true);
  const mp3 = async (it: FeedItem) => {
    try {
      await Downloader.start({ url: it.url, title: it.title, thumbnail: it.thumbnail, extractor: 'youtube', duration: it.duration, kind: 'audio', height: 0, audioKbps: s.audioKbps });
      toast(t.started);
    } catch (e) { toast(String((e as Error)?.message || e)); }
  };
  const all = async () => { for (const it of f.items || []) await mp3(it); };
  return (
    <>
      <SearchBox placeholder={t.searchMusic} onSearch={setQ} />
      <div className="pad" style={{ margin: '18px 0 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ margin: '0 6px', fontSize: 20, fontWeight: 800 }}>{q ? q : kind === 'liked' ? t.likedSongs : t.songs}</h2>
        {!!f.items?.length && <button className="btn-text" style={{ fontSize: 15 }} onClick={all}>{t.downloadAll}</button>}
      </div>
      {f.loading && !f.items && <Loading text={t.fetching} />}
      {f.err && !f.items && <ErrorBox text={t.feedError} onRetry={f.reload} retry={t.retry} />}
      {!!f.items?.length && (
        <section className="pad">
          <div className="card">
            {f.items.map((it) => (
              <div key={it.id + it.url} style={{ position: 'relative', padding: '8px 12px', display: 'flex', gap: 12, alignItems: 'center' }}>
                <span className="thumb" style={{ flex: 'none', width: 48, height: 48, borderRadius: 10, background: 'rgba(255,138,61,.18)', color: 'var(--accent-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                  {it.thumbnail ? <img src={it.thumbnail} alt="" loading="lazy" /> : <Icon name="music" size={18} />}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div dir="auto" style={{ fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
                  <div className="muted" style={{ fontSize: 13 }}>{it.channel}{it.duration ? <> · <span className="n">{fmtTime(it.duration)}</span></> : null}</div>
                </div>
                <button aria-label={`${t.download} MP3`} onClick={() => mp3(it)} style={{ flex: 'none', height: 44, display: 'flex', alignItems: 'center' }}>
                  <span style={{ height: 32, padding: '0 10px', borderRadius: 16, background: 'rgba(255,138,61,.16)', color: 'var(--accent-ink)', display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 700 }}><Icon name="down" size={15} sw={2.4} /><span className="n">MP3</span></span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
