import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type Kind = 'video' | 'audio';
export type Status = 'queued' | 'running' | 'paused' | 'done' | 'failed';

export interface Quality { height: number; bytes: number }
export interface PlaylistEntry { id: string; title: string; url: string; duration: number }

export interface MediaInfo {
  url: string;
  title: string;
  uploader: string;
  duration: number; // seconds
  thumbnail: string;
  extractor: string; // youtube, instagram, tiktok, generic...
  isPlaylist: boolean;
  entries: PlaylistEntry[];
  qualities: Quality[]; // video heights, sorted desc
  audioBytes: number;
  watermarkable: boolean; // TikTok
}

export interface StartOptions {
  url: string;
  title: string;
  thumbnail: string;
  extractor: string;
  duration: number;
  kind: Kind;
  height: number; // video height, 0 = best
  audioKbps: number; // 320 / 192 / 128
  start?: number; // trim start (s)
  end?: number; // trim end (s)
  noWatermark?: boolean;
}

export interface DownloadItem extends StartOptions {
  id: string;
  status: Status;
  progress: number; // 0..100
  speed: string;
  eta: string;
  totalBytes: number;
  doneBytes: number;
  fileUri: string; // content:// or file://
  mime: string;
  error: string;
  createdAt: number;
  vault?: boolean;
}

export type Site = 'instagram' | 'youtube';
export type FeedKind = 'rec' | 'subs' | 'wl' | 'liked' | 'music' | 'search';
export interface FeedItem { id: string; url: string; title: string; channel: string; duration: number; views: number; thumbnail: string }

export interface Incoming { url: string; source: 'share' | 'bubble' | 'notification'; openId?: string }

interface DownloaderPlugin {
  getInfo(o: { url: string }): Promise<MediaInfo>;
  start(o: StartOptions): Promise<{ id: string }>;
  pause(o: { id: string }): Promise<void>;
  resume(o: { id: string }): Promise<void>;
  cancel(o: { id: string }): Promise<void>;
  remove(o: { id: string; deleteFile: boolean }): Promise<void>;
  list(): Promise<{ items: DownloadItem[] }>;
  share(o: { id: string }): Promise<void>;
  openInGallery(o: { id: string }): Promise<void>;
  consumeIncoming(): Promise<{ incoming?: Incoming }>;
  setBubble(o: { enabled: boolean }): Promise<{ enabled: boolean; needsPermission: boolean }>;
  permissions(): Promise<{ overlay: boolean; notifications: boolean }>;
  requestOverlay(): Promise<{ overlay: boolean }>;
  requestNotifications(): Promise<{ notifications: boolean }>;
  engineVersion(): Promise<{ version: string; ready: boolean }>;
  updateEngine(): Promise<{ status: string; version: string }>;
  bubbleState(): Promise<{ enabled: boolean }>;
  accountStatus(): Promise<{ instagram: boolean; youtube: boolean }>;
  accountLogin(o: { site: Site }): Promise<{ loggedIn: boolean }>;
  accountLogout(o: { site: Site }): Promise<void>;
  feed(o: { kind: FeedKind; query?: string }): Promise<{ items: FeedItem[] }>;
  streamUrl(o: { url: string }): Promise<{ url: string }>;
  vault(o: { id: string; in: boolean }): Promise<void>;
  biometric(o: { title?: string; cancel?: string }): Promise<{ ok: boolean; available: boolean }>;
  addListener(ev: 'changed', fn: (i: DownloadItem) => void): Promise<PluginListenerHandle>;
  addListener(ev: 'incoming', fn: (i: Incoming) => void): Promise<PluginListenerHandle>;
  addListener(ev: 'bubbleClosed', fn: () => void): Promise<PluginListenerHandle>;
}

export const isNative = Capacitor.isNativePlatform();

/* ---------- Browser mock: lets the UI run and be tested on a computer ---------- */
const mockItems: DownloadItem[] = [];
const mockTicks = new Map<string, () => void>();
const mockAcc: Record<Site, boolean> = { instagram: false, youtube: false };
const listeners: Record<string, ((x: any) => void)[]> = {};
const emit = (ev: string, x: unknown) => (listeners[ev] || []).forEach((f) => f(x));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const mock: DownloaderPlugin = {
  async getInfo({ url }) {
    await wait(500);
    if (!/^https?:\/\/\S+\.\S+/.test(url)) throw new Error('unsupported');
    const tiktok = /tiktok\./.test(url);
    const insta = /instagram\./.test(url);
    const list = /[?&]list=/.test(url);
    return {
      url,
      title: tiktok ? 'ترند الرقصة الجديدة' : insta ? 'ريل: غروب على دجلة' : 'طريقة عمل القهوة المختصة بالبيت بدون مكينة',
      uploader: tiktok ? '@dancer.iq' : insta ? '@baghdad.views' : 'قناة بن وهيل',
      duration: tiktok ? 31 : insta ? 28 : 768,
      thumbnail: '',
      extractor: tiktok ? 'tiktok' : insta ? 'instagram' : 'youtube',
      isPlaylist: list,
      entries: list ? [1, 2, 3, 4].map((n) => ({ id: 'e' + n, title: 'الحلقة ' + n, url: url + '#' + n, duration: 300 + n * 40 })) : [],
      qualities: [
        { height: 1080, bytes: 86e6 }, { height: 720, bytes: 42e6 }, { height: 480, bytes: 21e6 }, { height: 360, bytes: 12e6 },
      ],
      audioBytes: 17.6e6,
      watermarkable: tiktok,
    };
  },
  async start(o) {
    const it: DownloadItem = {
      ...o, id: 'm' + Date.now(), status: 'running', progress: 0, speed: '', eta: '', totalBytes: 42e6, doneBytes: 0,
      fileUri: '', mime: o.kind === 'audio' ? 'audio/mpeg' : 'video/mp4', error: '', createdAt: Date.now(),
    };
    mockItems.unshift(it);
    const tick = async () => {
      while (it.status === 'running' && it.progress < 100) {
        await wait(400);
        if (it.status !== 'running') return;
        it.progress = Math.min(100, it.progress + 7);
        it.doneBytes = (it.totalBytes * it.progress) / 100;
        it.speed = '1.8 MB/s';
        emit('changed', { ...it });
      }
      if (it.progress >= 100) { it.status = 'done'; emit('changed', { ...it }); }
    };
    mockTicks.set(it.id, tick);
    tick();
    return { id: it.id };
  },
  async pause({ id }) { const it = mockItems.find((x) => x.id === id); if (it) { it.status = 'paused'; emit('changed', { ...it }); } },
  async resume({ id }) { const it = mockItems.find((x) => x.id === id); if (it) { it.status = 'running'; emit('changed', { ...it }); mockTicks.get(id)?.(); } },
  async cancel({ id }) { const i = mockItems.findIndex((x) => x.id === id); if (i >= 0) { const it = mockItems[i]; mockItems.splice(i, 1); emit('changed', { ...it, status: 'failed', error: 'canceled' }); } },
  async remove({ id }) { const i = mockItems.findIndex((x) => x.id === id); if (i >= 0) { const [it] = mockItems.splice(i, 1); emit('changed', { ...it, status: 'failed', error: 'canceled' }); } },
  async list() { return { items: mockItems.map((x) => ({ ...x })) }; },
  async share() {},
  async openInGallery() {},
  async consumeIncoming() { return {}; },
  async setBubble({ enabled }) { return { enabled, needsPermission: false }; },
  async permissions() { return { overlay: true, notifications: false }; },
  async requestOverlay() { return { overlay: true }; },
  async requestNotifications() { return { notifications: true }; },
  async engineVersion() { return { version: '2026.11.20', ready: true }; },
  async updateEngine() { await wait(800); return { status: 'ALREADY_UP_TO_DATE', version: '2026.11.20' }; },
  async bubbleState() { return { enabled: true }; },
  async accountStatus() { return { instagram: mockAcc.instagram, youtube: mockAcc.youtube }; },
  async accountLogin({ site }) { mockAcc[site] = true; return { loggedIn: true }; },
  async accountLogout({ site }) { mockAcc[site] = false; },
  async feed({ kind, query }) {
    await wait(400);
    if (['rec', 'subs', 'wl', 'liked'].includes(kind) && !mockAcc.youtube) throw new Error('LOGIN_REQUIRED');
    const music = kind === 'music' || kind === 'liked';
    const base = music
      ? [['يا طيور الطايرة', 'سعدون جابر', 254], ['فوق النخل', 'ناظم الغزالي', 232], ['ردتك', 'رحمة رياض', 211], ['شط العرب', 'كاظم الساهر', 308]]
      : [['ملخص مباراة الكأس كاملة', 'قناة الملاعب', 612], ['شلون تصمم تطبيق موبايل من الصفر', 'Design Lab', 1445], ['جولة بشارع المتنبي يوم الجمعة', 'بغداد اليوم', 527]];
    return { items: base.map(([t, c, d], i) => ({ id: kind + i, url: 'https://www.youtube.com/watch?v=' + kind + i, title: (query ? query + ' · ' : '') + t, channel: String(c), duration: Number(d), views: 120000 * (i + 1), thumbnail: '' })) };
  },
  async streamUrl() { await wait(300); return { url: '' }; },
  async vault({ id, in: inside }) { const it = mockItems.find((x) => x.id === id); if (it) { it.vault = inside; emit('changed', { ...it }); } },
  async biometric() { return { ok: false, available: false }; },
  async addListener(ev: string, fn: (x: any) => void) {
    (listeners[ev] ||= []).push(fn);
    return { remove: async () => { listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn); } };
  },
} as DownloaderPlugin;

export const Downloader: DownloaderPlugin = isNative ? registerPlugin<DownloaderPlugin>('Downloader') : mock;

export function fileSrc(uri: string): string {
  return uri ? Capacitor.convertFileSrc(uri) : '';
}
