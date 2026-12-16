import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../store';
import { Downloader } from '../native';
import { Icon } from '../icons';

function Row({ icon, tint, label, value, onClick, sw, onToggle }: { icon: string; tint: string; label: string; value?: ReactNode; onClick?: () => void; sw?: boolean; onToggle?: () => void }) {
  const inner = (
    <>
      <span className="tile" style={{ background: tint }}><Icon name={icon} size={17} color="#fff" /></span>
      <span className="label">{label}</span>
      {sw !== undefined ? (
        <button className="switch" role="switch" aria-checked={sw} aria-label={label} onClick={onToggle} />
      ) : (
        <>
          {value !== undefined && <span className="value">{value}</span>}
          <span className="dir-icon" style={{ color: 'var(--faint)' }}><Icon name="chevEnd" size={16} /></span>
        </>
      )}
    </>
  );
  return sw !== undefined ? <div className="row">{inner}</div> : <button className="row" onClick={onClick}>{inner}</button>;
}

function Picker<T extends string | number>({ title, options, value, onPick, onClose, fmt, cancel }: { cancel: string; title: string; options: T[]; value: T; onPick: (v: T) => void; onClose: () => void; fmt: (v: T) => ReactNode }) {
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div role="dialog" aria-label={title} style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)', zIndex: 31, display: 'flex', flexDirection: 'column', gap: 8, animation: 'up .2s ease' }}>
        <div className="group" style={{ borderRadius: 16 }}>
          <div className="muted" style={{ textAlign: 'center', fontSize: 13, padding: '12px 0 6px' }}>{title}</div>
          {options.map((o) => (
            <button key={String(o)} className="row" style={{ justifyContent: 'center', minHeight: 52 }} onClick={() => { onPick(o); onClose(); }}>
              <span style={{ fontSize: 18, color: 'var(--tint)', fontWeight: o === value ? 700 : 400 }}>{fmt(o)}</span>
              {o === value && <span style={{ position: 'absolute', insetInlineEnd: 18 }}><Icon name="check" size={18} color="var(--tint)" sw={2.6} /></span>}
            </button>
          ))}
        </div>
        <button className="group" style={{ minHeight: 56, borderRadius: 16, fontSize: 18, fontWeight: 700, color: 'var(--tint)' }} onClick={onClose}>{cancel}</button>
      </div>
    </>
  );
}

export default function Settings() {
  const { t, s, set, toast } = useApp();
  const [engine, setEngine] = useState('');
  const [updating, setUpdating] = useState(false);
  const [insta, setInsta] = useState(false);
  const [pick, setPick] = useState<'q' | 'a' | 'l' | null>(null);

  useEffect(() => {
    Downloader.engineVersion().then((r) => setEngine(r.version)).catch(() => {});
    Downloader.instagramStatus().then((r) => setInsta(r.loggedIn)).catch(() => {});
  }, []);

  const update = async () => {
    if (updating) return;
    setUpdating(true);
    try {
      const r = await Downloader.updateEngine();
      setEngine(r.version);
      toast(r.status === 'DONE' ? t.updated : t.upToDate);
    } catch (e) { toast(String((e as Error)?.message || e)); } finally { setUpdating(false); }
  };

  const toggleBubble = async () => {
    const want = !s.bubble;
    if (want) {
      const p = await Downloader.permissions();
      if (!p.overlay && !(await Downloader.requestOverlay()).overlay) { toast(t.overlayNeeded); return; }
    }
    set({ bubble: want });
  };

  const instaTap = async () => {
    if (insta) { await Downloader.instagramLogout(); setInsta(false); }
    else { const r = await Downloader.instagramLogin(); setInsta(r.loggedIn); }
  };

  return (
    <main className="screen">
      <header className="pad" style={{ paddingTop: 30 }}><h1 className="large-title">{t.settings}</h1></header>
      <div style={{ padding: '14px 16px 0', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <section>
          <h2 className="section-h" style={{ margin: '0 14px 6px' }}>{t.sDownload}</h2>
          <div className="group">
            <Row icon="film" tint="#4d86ff" label={t.defQuality} value={<span className="n">{s.defHeight}p</span>} onClick={() => setPick('q')} />
            <Row icon="music" tint="#ff8a3d" label={t.audioQuality} value={<span className="n">{s.audioKbps}k</span>} onClick={() => setPick('a')} />
            <Row icon="photo" tint="#22a06b" label={t.saveTo} value={t.gallery} onClick={() => toast(`${t.savedInGallery} DownloadTube`)} />
          </div>
        </section>
        <section>
          <h2 className="section-h" style={{ margin: '0 14px 6px' }}>{t.sBubble}</h2>
          <div className="group">
            <Row icon="layers" tint="#4d86ff" label={t.bubbleOn} sw={s.bubble} onToggle={toggleBubble} />
            <Row icon="clip" tint="#7b61ff" label={t.autoPaste} sw={s.autoPaste} onToggle={() => set({ autoPaste: !s.autoPaste })} />
          </div>
        </section>
        <section>
          <h2 className="section-h" style={{ margin: '0 14px 6px' }}>{t.accounts}</h2>
          <div className="group">
            <Row icon="user" tint="#d6336c" label={t.instagram} value={insta ? `${t.logged} · ${t.logout}` : t.notLogged} onClick={instaTap} />
          </div>
          <p className="footnote">{t.instaNote}</p>
        </section>
        <section>
          <h2 className="section-h" style={{ margin: '0 14px 6px' }}>{t.appearance}</h2>
          <div className="group">
            <Row icon="moon" tint="#3b4a7a" label={t.darkMode} sw={s.dark} onToggle={() => set({ dark: !s.dark })} />
            <Row icon="globe" tint="#0e9f9a" label={t.language} value={s.lang === 'ar' ? 'العربية' : 'English'} onClick={() => setPick('l')} />
          </div>
        </section>
        <section>
          <h2 className="section-h" style={{ margin: '0 14px 6px' }}>{t.engine}</h2>
          <div className="group">
            <Row icon="refresh" tint="#4d86ff" label={t.updateEngine} value={updating ? t.updating : <span className="n">{engine || '—'}</span>} onClick={update} />
          </div>
          <p className="footnote"><span className="n">DownloadTube</span> · {t.version} <span className="n">1.0.0</span></p>
        </section>
      </div>
      {pick === 'q' && <Picker cancel={t.cancel} title={t.defQuality} options={[1080, 720, 480, 360]} value={s.defHeight} onPick={(v) => set({ defHeight: v })} onClose={() => setPick(null)} fmt={(v) => <span className="n">{v}p</span>} />}
      {pick === 'a' && <Picker cancel={t.cancel} title={t.audioQuality} options={[320, 192, 128]} value={s.audioKbps} onPick={(v) => set({ audioKbps: v })} onClose={() => setPick(null)} fmt={(v) => <span className="n">{v}k</span>} />}
      {pick === 'l' && <Picker cancel={t.cancel} title={t.language} options={['ar', 'en'] as ('ar' | 'en')[]} value={s.lang} onPick={(v) => set({ lang: v })} onClose={() => setPick(null)} fmt={(v) => (v === 'ar' ? 'العربية' : 'English')} />}
    </main>
  );
}
