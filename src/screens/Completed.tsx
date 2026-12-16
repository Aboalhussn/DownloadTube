import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../store';
import { Downloader, type DownloadItem } from '../native';
import { Icon } from '../icons';
import { fmtMB, fmtTime, sourceName } from '../i18n';
import { ActionSheet, Confirm } from '../components';

type Filter = 'all' | 'video' | 'audio';
type Key = 'date' | 'dur' | 'size';
const SORT_KEY = 'dt.sort.v1';

function loadSort(): { key: Key; asc: boolean } {
  try { return { key: 'date', asc: false, ...JSON.parse(localStorage.getItem(SORT_KEY) || '{}') }; } catch { return { key: 'date', asc: false }; }
}

export const lengthOf = (it: DownloadItem) => (it.start != null && it.end != null ? it.end - it.start : it.duration || 0);

export function dateLabel(ts: number, lang: 'ar' | 'en', today: string, yesterday: string) {
  const d = new Date(ts), now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return today;
  if (diff === 1) return yesterday;
  return d.toLocaleDateString(lang === 'ar' ? 'ar-IQ' : 'en-GB', { day: 'numeric', month: 'long' });
}

export function ItemRow({ it, onOpen, onLong, trailing }: { it: DownloadItem; onOpen: () => void; onLong?: () => void; trailing?: React.ReactNode }) {
  const { t, s } = useApp();
  const timer = useRef<number>(0);
  const long = useRef(false);
  const audio = it.kind === 'audio';
  const q = audio ? `MP3 ${it.audioKbps}k` : it.height ? `${it.height}p` : 'MP4';
  const len = lengthOf(it);
  const down = () => { long.current = false; if (onLong) timer.current = window.setTimeout(() => { long.current = true; navigator.vibrate?.(15); onLong(); }, 480); };
  const up = () => window.clearTimeout(timer.current);
  return (
    <div style={{ position: 'relative' }}>
      <button onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}
        onClick={() => { if (!long.current) onOpen(); }}
        style={{ width: '100%', padding: '10px 14px', display: 'flex', gap: 12, alignItems: 'center', textAlign: 'start' }}>
        <span className="thumb" style={{ position: 'relative', flex: 'none', width: 64, height: 44, borderRadius: 9, background: audio ? 'rgba(255,138,61,.18)' : 'var(--thumb)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', color: audio ? 'var(--accent-ink)' : 'var(--tint-ink)' }}>
          {it.thumbnail && !audio ? <img src={it.thumbnail} alt="" loading="lazy" /> : <Icon name={audio ? 'music' : 'film'} size={16} />}
          {len > 0 && <span className="n" style={{ position: 'absolute', bottom: 3, left: 3, padding: '0 4px', borderRadius: 4, background: 'rgba(0,0,0,.6)', color: '#fff', fontSize: 10, fontWeight: 600 }}>{fmtTime(len)}</span>}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div dir="auto" style={{ fontSize: 17, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
          <div className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {dateLabel(it.createdAt, s.lang, t.today, t.yesterday)} · {sourceName(it.extractor, s.lang)}{it.start != null ? ` · ${t.clip}` : ''} · <span className="n">{q} · {fmtMB(it.totalBytes)}</span>
          </div>
        </div>
        {trailing ?? <span className="dir-icon" style={{ color: 'var(--faint)' }}><Icon name="chevEnd" size={16} /></span>}
      </button>
    </div>
  );
}

export default function Completed({ items, openVault }: { items: DownloadItem[]; openVault: () => void }) {
  const { t, s, openPlayer, toast } = useApp();
  const [f, setF] = useState<Filter>('all');
  const [sort, setSort] = useState(loadSort);
  const [menu, setMenu] = useState(false);
  const [act, setAct] = useState<DownloadItem | null>(null);
  const [del, setDel] = useState<DownloadItem | null>(null);
  const [pull, setPull] = useState(0);
  const mainRef = useRef<HTMLElement>(null);
  const y0 = useRef<number | null>(null);

  useEffect(() => { try { localStorage.setItem(SORT_KEY, JSON.stringify(sort)); } catch { /* */ } }, [sort]);

  const list = useMemo(() => {
    const v = (x: DownloadItem) => (sort.key === 'date' ? x.createdAt : sort.key === 'dur' ? lengthOf(x) : x.totalBytes || 0);
    return items
      .filter((x) => x.status === 'done' && !x.vault && (f === 'all' || x.kind === f))
      .sort((a, b) => (v(a) - v(b)) * (sort.asc ? 1 : -1));
  }, [items, f, sort]);

  const names: Record<Key, [string, string]> = { date: [t.oldest, t.newest], dur: [t.shortest, t.longest], size: [t.smallest, t.largest] };
  const keyName: Record<Key, string> = { date: t.sDate, dur: t.sDur, size: t.sSize };
  const sortLabel = names[sort.key][sort.asc ? 0 : 1];

  // pull down at the top of the list reveals the vault (only when it is turned on)
  const onTouchStart = (e: React.TouchEvent) => { if (s.vaultOn && (mainRef.current?.scrollTop || 0) <= 0) y0.current = e.touches[0].clientY; };
  const onTouchMove = (e: React.TouchEvent) => { if (y0.current === null) return; setPull(Math.max(0, Math.min(160, (e.touches[0].clientY - y0.current) * 0.6))); };
  const onTouchEnd = () => { if (y0.current === null) return; y0.current = null; if (pull > 110) openVault(); setPull(0); };

  return (
    <main className="screen" ref={mainRef} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      {pull > 0 && (
        <div aria-hidden="true" style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 20px)', left: 0, right: 0, height: pull, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: Math.min(1, pull / 110) }}>
          <span style={{ width: 52, height: 52, borderRadius: 26, background: 'rgba(255,138,61,.16)', border: '1.5px solid rgba(255,138,61,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-ink)' }}><Icon name="lock" size={24} /></span>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{t.vault}</span>
          <span className="muted" style={{ fontSize: 12 }}>{pull > 110 ? t.releaseToOpen : t.pullForVault}</span>
        </div>
      )}
      <div style={{ transform: `translateY(${pull}px)`, transition: pull ? 'none' : 'transform .2s' }}>
        <header className="pad" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, paddingTop: 30 }}>
          <h1 className="large-title">{t.completed}</h1>
          <button aria-label={t.sortBy} aria-expanded={menu} onClick={() => setMenu(!menu)} style={{ height: 44, display: 'flex', alignItems: 'center' }}>
            <span style={{ height: 34, padding: '0 12px', borderRadius: 17, background: 'var(--field)', color: 'var(--tint-ink)', display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700 }}><Icon name="sort" size={16} />{sortLabel}</span>
          </button>
        </header>
        <div className="pad" style={{ marginTop: 14 }}>
          <div className="seg" role="tablist">
            <button role="tab" aria-selected={f === 'all'} onClick={() => setF('all')}>{t.fAll}</button>
            <button role="tab" aria-selected={f === 'video'} onClick={() => setF('video')}>{t.fVideos}</button>
            <button role="tab" aria-selected={f === 'audio'} onClick={() => setF('audio')}>{t.fAudio}</button>
          </div>
        </div>
        {!list.length ? (
          <div className="pad" style={{ marginTop: 70, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 72, height: 72, borderRadius: 36, background: 'var(--tint-bg)', color: 'var(--tint-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="done" size={32} /></span>
            <h2 style={{ margin: '8px 0 0', fontSize: 20 }}>{t.emptyTitle}</h2>
            <p className="muted" style={{ margin: 0, fontSize: 15 }}>{t.emptySub}</p>
          </div>
        ) : (
          <section className="pad" style={{ paddingTop: 14 }}>
            <div className="card list-card">
              {list.map((it) => <ItemRow key={it.id} it={it} onOpen={() => openPlayer(it.id)} onLong={() => setAct(it)} />)}
            </div>
            <p className="footnote"><span className="n">{list.length}</span> {t.files} · {t.sortedBy} {keyName[sort.key]} · {t.longPressHint}</p>
          </section>
        )}
      </div>

      {menu && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 25, background: 'rgba(3,8,26,.35)' }} onClick={() => setMenu(false)} />
          <div role="menu" aria-label={t.sortBy} style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 92px)', insetInlineEnd: 20, width: 250, zIndex: 26, borderRadius: 16, background: 'var(--glass)', backdropFilter: 'blur(30px)', WebkitBackdropFilter: 'blur(30px)', border: '1px solid var(--glass-line)', boxShadow: '0 16px 40px rgba(0,0,0,.45)', overflow: 'hidden', animation: 'fade .15s ease' }}>
            <div className="muted" style={{ padding: '10px 16px 6px', fontSize: 13 }}>{t.sortBy}</div>
            {(['date', 'dur', 'size'] as Key[]).map((k) => (
              <button key={k} role="menuitemradio" aria-checked={sort.key === k} onClick={() => { setSort({ ...sort, key: k }); setMenu(false); }} style={{ width: '100%', minHeight: 44, display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', fontSize: 16, textAlign: 'start' }}>
                <span style={{ width: 16, display: 'flex', color: 'var(--tint)' }}>{sort.key === k && <Icon name="check" size={16} sw={2.6} />}</span>{keyName[k]}
              </button>
            ))}
            <div aria-hidden="true" style={{ height: 6, background: 'rgba(0,0,0,.2)' }} />
            {[false, true].map((asc) => (
              <button key={String(asc)} role="menuitemradio" aria-checked={sort.asc === asc} onClick={() => { setSort({ ...sort, asc }); setMenu(false); }} style={{ width: '100%', minHeight: 44, display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', fontSize: 16, textAlign: 'start' }}>
                <span style={{ width: 16, display: 'flex', color: 'var(--tint)' }}>{sort.asc === asc && <Icon name="check" size={16} sw={2.6} />}</span>{asc ? t.asc : t.desc} · {names[sort.key][asc ? 0 : 1]}
              </button>
            ))}
          </div>
        </>
      )}

      {act && (
        <ActionSheet
          cancel={t.cancel}
          onClose={() => setAct(null)}
          header={<div dir="auto" style={{ fontSize: 17, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{act.title}</div>}
          actions={[
            { label: t.play2, icon: <Icon name="play" size={18} color="var(--tint-ink)" />, onClick: () => openPlayer(act.id) },
            { label: t.share, icon: <Icon name="share" size={20} color="var(--tint-ink)" />, onClick: () => Downloader.share({ id: act.id }) },
            ...(s.vaultOn ? [{ label: t.moveToVault, note: t.hiddenFromGallery, icon: <Icon name="lock" size={20} color="var(--accent-ink)" />, onClick: () => Downloader.vault({ id: act.id, in: true }).catch((e) => toast(String(e?.message || e).includes('VAULT_GALLERY') ? t.vaultGalleryErr : String(e?.message || e))) }] : []),
            { label: t.delete, danger: true, icon: <Icon name="trash" size={20} />, onClick: () => setDel(act) },
          ]}
        />
      )}
      {del && (
        <Confirm title={t.deleteConfirm} message={del.title} cancel={t.no} ok={t.yesDelete}
          onCancel={() => setDel(null)} onOk={() => { Downloader.remove({ id: del.id, deleteFile: true }); setDel(null); }} />
      )}
    </main>
  );
}
