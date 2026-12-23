import { create } from 'zustand';
import type { CurrencyCode } from '../types';

export type ThemeSkin = 'song_ink' | 'celadon_jade' | 'ink_lacquer';

export type LlmProviderId =
  | 'gemini'
  | 'deepseek'
  | 'qwen'
  | 'zhipu'
  | 'openai'
  | 'openrouter'
  | 'custom';

export interface UserSettings {
  themeSkin: ThemeSkin;
  googleMapsApiKey: string;
  amapApiKey: string;
  hereApiKey: string;
  llmProvider: LlmProviderId;
  llmApiKey: string;
  llmModel: string;
  llmBaseUrl: string;
  llmAuthHeader: 'bearer' | 'x-api-key';
  githubGistToken: string;
  githubGistId: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  defaultCurrency: CurrencyCode;
}

const STORAGE_KEY = 'wayfarer_settings_v1';

const DEFAULT_SETTINGS: UserSettings = {
  themeSkin: 'song_ink',
  googleMapsApiKey: '',
  amapApiKey: '',
  hereApiKey: '',
  llmProvider: 'deepseek',
  llmApiKey: '',
  llmModel: 'deepseek-chat',
  llmBaseUrl: '',
  llmAuthHeader: 'bearer',
  githubGistToken: '',
  githubGistId: '',
  supabaseUrl: '',
  supabaseAnonKey: '',
  defaultCurrency: 'CNY',
};

export function applyThemeSkinToDocument(skin: ThemeSkin) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = skin;
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    const colorMap: Record<ThemeSkin, string> = {
      song_ink: '#1B3B4B',
      celadon_jade: '#2A6B62',
      ink_lacquer: '#151D26',
    };
    themeColorMeta.setAttribute('content', colorMap[skin]);
  }
}

function loadInitialSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const merged: UserSettings = raw
      ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
      : DEFAULT_SETTINGS;
    applyThemeSkinToDocument(merged.themeSkin);
    return merged;
  } catch {
    applyThemeSkinToDocument(DEFAULT_SETTINGS.themeSkin);
    return DEFAULT_SETTINGS;
  }
}

interface SettingsState {
  settings: UserSettings;
  updateSettings: (patch: Partial<UserSettings>) => void;
  resetSettings: () => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  settings: loadInitialSettings(),
  updateSettings: (patch) =>
    set((state) => {
      const next = { ...state.settings, ...patch };
      if (patch.themeSkin) {
        applyThemeSkinToDocument(patch.themeSkin);
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return { settings: next };
    }),
  resetSettings: () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    applyThemeSkinToDocument(DEFAULT_SETTINGS.themeSkin);
    set({ settings: DEFAULT_SETTINGS });
  },
}));
