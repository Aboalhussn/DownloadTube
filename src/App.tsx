import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar, Style } from '@capacitor/status-bar';
import { AppCtx, loadSettings, saveSettings, strings, type Settings } from './store';
import { Downloader, isNative, type DownloadItem } from './native';
import { Icon } from './icons';
import Home from './screens/Home';
import Completed from './screens/Completed';
import Preview from './screens/Preview';
import { PinPad, VaultList } from './screens/Vault';
import SettingsScreen from './screens/Settings';
import Onboarding from './screens/Onboarding';
import DownloadSheet from './screens/DownloadSheet';
import Player from './screens/Player';

type Tab = 'home' | 'completed' | 'settings';

export default function App() {
  const [s, setS] = useState<Settings>(loadSettings);
  const [tab, setTab] = useState<Tab>('home');
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [sheet, setSheet] = useState<{ url: string; auto: boolean } | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [vault, setVault] = useState<'pin' | 'open' | null>(null);
  const [ytIn, setYtIn] = useState(false);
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

  // account state (YouTube feed on Home) and the bubble's real on/off state
  const syncNative = useCallback(() => {
    Downloader.accountStatus().then((r) => setYtIn(r.youtube)).catch(() => {});
    Downloader.bubbleState().then((r) => setS((o) => (o.bubble === r.enabled ? o : (() => { const n = { ...o, bubble: r.enabled }; saveSettings(n); return n; })()))).catch(() => {});
  }, []);
  useEffect(() => {
    syncNative();
    window.addEventListener('dt-accounts', syncNative);
    return () => window.removeEventListener('dt-accounts', syncNative);
  }, [syncNative]);

  const openSheet = useCallback((url = '', auto = false) => setSheet({ url, auto }), []);
  const openPreview = useCallback((url: string) => { setSheet(null); setPreviewUrl(url); }, []);
  const openPlayer = useCallback((id: string) => setPlayerId(id), []);
  const go = useCallback((x: Tab) => { setTab(x); setPlayerId(null); setPreviewUrl(null); }, []);

  // shared links, bubble taps and notification taps
  useEffect(() => {
    const handle = (inc?: { url: string; source: string; openId?: string }) => {
      if (!inc) return;
      if (inc.openId) { setTab('completed'); setPlayerId(inc.openId); return; }
      setSheet({ url: inc.url || '', auto: inc.source === 'bubble' });
    };
    Downloader.consumeIncoming().then((r) => handle(r.incoming)).catch(() => {});
    const h = Downloader.addListener('incoming', handle);
    const hb = Downloader.addListener('bubbleClosed', () => set({ bubble: false }));
    const r = CapApp.addListener('resume', () => { refresh(); syncNative(); Downloader.consumeIncoming().then((x) => handle(x.incoming)).catch(() => {}); });
    return () => { h.then((x) => x.remove()); hb.then((x) => x.remove()); r.then((x) => x.remove()); };
  }, [refresh, set, syncNative]);

  // Android back button
  useEffect(() => {
    if (!isNative) return;
    const h = CapApp.addListener('backButton', () => {
      if (sheet) setSheet(null);
      else if (playerId) setPlayerId(null);
      else if (previewUrl) setPreviewUrl(null);
      else if (vault) setVault(null);
      else if (tab !== 'home') setTab('home');
      else CapApp.minimizeApp();
    });
    return () => { h.then((x) => x.remove()); };
  }, [sheet, playerId, previewUrl, vault, tab]);

  const ctx = useMemo(() => ({ s, set, t, toast, openSheet, openPlayer, openPreview, go }), [s, set, t, toast, openSheet, openPlayer, openPreview, go]);
  const playerItem = items.find((x) => x.id === playerId);

  if (!s.onboarded) {
    return <AppCtx.Provider value={ctx}><Onboarding /></AppCtx.Provider>;
  }

  return (
    <AppCtx.Provider value={ctx}>
      {tab === 'home' && <Home items={items} signedIn={ytIn} onAccount={() => setTab('settings')} />}
      {tab === 'completed' && <Completed items={items} openVault={() => setVault('pin')} />}
      {tab === 'settings' && <SettingsScreen />}
      {vault === 'open' && <VaultList items={items} onClose={() => setVault(null)} />}
      {vault === 'pin' && <PinPad mode="unlock" onDone={() => setVault('open')} onCancel={() => setVault(null)} />}
      {previewUrl && <Preview url={previewUrl} onClose={() => setPreviewUrl(null)} onStarted={() => { setPreviewUrl(null); setTab('home'); refresh(); toast(t.started); }} />}
      {playerItem && <Player item={playerItem} onClose={() => setPlayerId(null)} />}
      {!playerItem && !previewUrl && !vault && (
        <nav className="tabbar" aria-label="Tabs">
          {([['home', 'home', t.tabHome], ['completed', 'done', t.tabCompleted], ['settings', 'gear', t.tabSettings]] as const).map(([k, ic, label]) => (
            <button key={k} className={'tab' + (tab === k ? ' on' : '')} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
              <Icon name={ic} size={22} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
      {sheet && <DownloadSheet initialUrl={sheet.url} autoPaste={sheet.auto || s.autoPaste} onClose={() => setSheet(null)} onStarted={() => { setSheet(null); setTab('home'); refresh(); toast(t.started); }} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </AppCtx.Provider>
  );
}
