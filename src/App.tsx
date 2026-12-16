import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar, Style } from '@capacitor/status-bar';
import { AppCtx, loadSettings, saveSettings, strings, type Settings } from './store';
import { Downloader, isNative, type DownloadItem } from './native';
import { Icon } from './icons';
import Home from './screens/Home';
import Downloads from './screens/Downloads';
import SettingsScreen from './screens/Settings';
import Onboarding from './screens/Onboarding';
import DownloadSheet from './screens/DownloadSheet';
import Player from './screens/Player';

type Tab = 'home' | 'downloads' | 'settings';

export default function App() {
  const [s, setS] = useState<Settings>(loadSettings);
  const [tab, setTab] = useState<Tab>('home');
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [sheet, setSheet] = useState<{ url: string; auto: boolean } | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef<number>(0);
  const t = strings(s.lang);

  const set = useCallback((p: Partial<Settings>) => setS((o) => { const n = { ...o, ...p }; saveSettings(n); return n; }), []);
  const toast = useCallback((m: string) => {
    setToastMsg(m); window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(''), 2600);
  }, []);

  // theme + direction
  useEffect(() => {
    const d = document.documentElement;
    d.dataset.theme = s.dark ? 'dark' : 'light';
    d.lang = s.lang; d.dir = s.lang === 'ar' ? 'rtl' : 'ltr';
    if (isNative) {
      StatusBar.setStyle({ style: s.dark ? Style.Dark : Style.Light }).catch(() => {});
    }
  }, [s.dark, s.lang]);

  // lock portrait outside the fullscreen player
  useEffect(() => { if (isNative) ScreenOrientation.lock({ orientation: 'portrait' }).catch(() => {}); }, []);

  // downloads list + live updates
  const refresh = useCallback(() => Downloader.list().then((r) => setItems(r.items)).catch(() => {}), []);
  useEffect(() => {
    refresh();
    const h = Downloader.addListener('changed', (it) => {
      setItems((old) => {
        const i = old.findIndex((x) => x.id === it.id);
        if (it.status === 'failed' && it.error === 'canceled') return old.filter((x) => x.id !== it.id);
        if (i < 0) return [it, ...old];
        const n = old.slice(); n[i] = it; return n;
      });
    });
    return () => { h.then((x) => x.remove()); };
  }, [refresh]);

  const openSheet = useCallback((url = '', auto = false) => setSheet({ url, auto }), []);
  const openPlayer = useCallback((id: string) => setPlayerId(id), []);
  const go = useCallback((x: Tab) => { setTab(x); setPlayerId(null); }, []);

  // shared links, bubble taps and notification taps
  useEffect(() => {
    const handle = (inc?: { url: string; source: string; openId?: string }) => {
      if (!inc) return;
      if (inc.openId) { setTab('downloads'); setPlayerId(inc.openId); return; }
      setSheet({ url: inc.url || '', auto: inc.source === 'bubble' });
    };
    Downloader.consumeIncoming().then((r) => handle(r.incoming)).catch(() => {});
    const h = Downloader.addListener('incoming', handle);
    const hb = Downloader.addListener('bubbleClosed', () => set({ bubble: false }));
    const r = CapApp.addListener('resume', () => { refresh(); Downloader.consumeIncoming().then((x) => handle(x.incoming)).catch(() => {}); });
    return () => { h.then((x) => x.remove()); hb.then((x) => x.remove()); r.then((x) => x.remove()); };
  }, [refresh, set]);

  // Android back button
  useEffect(() => {
    if (!isNative) return;
    const h = CapApp.addListener('backButton', () => {
      if (sheet) setSheet(null);
      else if (playerId) setPlayerId(null);
      else if (tab !== 'home') setTab('home');
      else CapApp.minimizeApp();
    });
    return () => { h.then((x) => x.remove()); };
  }, [sheet, playerId, tab]);

  const ctx = useMemo(() => ({ s, set, t, toast, openSheet, openPlayer, go }), [s, set, t, toast, openSheet, openPlayer, go]);
  const playerItem = items.find((x) => x.id === playerId);

  if (!s.onboarded) {
    return <AppCtx.Provider value={ctx}><Onboarding /></AppCtx.Provider>;
  }

  return (
    <AppCtx.Provider value={ctx}>
      {tab === 'home' && <Home items={items} />}
      {tab === 'downloads' && <Downloads items={items} refresh={refresh} />}
      {tab === 'settings' && <SettingsScreen />}
      {playerItem && <Player item={playerItem} onClose={() => setPlayerId(null)} />}
      {!playerItem && (
        <nav className="tabbar" aria-label="Tabs">
          {([['home', 'home', t.tabHome], ['downloads', 'down', t.tabDownloads], ['settings', 'gear', t.tabSettings]] as const).map(([k, ic, label]) => (
            <button key={k} className={'tab' + (tab === k ? ' on' : '')} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
              <Icon name={ic} size={22} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
      {sheet && <DownloadSheet initialUrl={sheet.url} autoPaste={sheet.auto || s.autoPaste} onClose={() => setSheet(null)} onStarted={() => { setSheet(null); setTab('downloads'); refresh(); }} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </AppCtx.Provider>
  );
}
