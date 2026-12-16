import { createContext, useContext } from 'react';
import { dict, type Lang, type Strings } from './i18n';

export interface Settings {
  lang: Lang;
  dark: boolean;
  defHeight: number; // 1080/720/480/360
  audioKbps: number; // 320/192/128
  autoPaste: boolean;
  bubble: boolean;
  onboarded: boolean;
  vaultOn: boolean;
  vaultPin: string; // sha-256 of the code
  vaultBio: boolean;
}

const KEY = 'dt.settings.v1';
export const defaults: Settings = { lang: 'ar', dark: true, defHeight: 720, audioKbps: 192, autoPaste: true, bubble: true, onboarded: false, vaultOn: false, vaultPin: '', vaultBio: false };

export function loadSettings(): Settings {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...defaults }; }
}
export function saveSettings(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage off */ }
}

export interface Ctx {
  s: Settings;
  set: (p: Partial<Settings>) => void;
  t: Strings;
  toast: (msg: string) => void;
  openSheet: (url?: string, auto?: boolean) => void;
  openPlayer: (id: string) => void;
  openPreview: (url: string) => void;
  go: (tab: 'home' | 'completed' | 'settings') => void;
}

export const AppCtx = createContext<Ctx>({} as Ctx);
export const useApp = () => useContext(AppCtx);
export const strings = (l: Lang) => dict[l];
