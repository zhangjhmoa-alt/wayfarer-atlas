import { create } from 'zustand';
import type { CurrencyCode } from '../types';

export interface UserSettings {
  googleMapsApiKey: string;
  amapApiKey: string;
  llmProvider: 'gemini' | 'openai' | 'deepseek';
  llmApiKey: string;
  llmModel: string;
  githubGistToken: string;
  githubGistId: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  defaultCurrency: CurrencyCode;
}

const STORAGE_KEY = 'wayfarer_settings_v1';

const DEFAULT_SETTINGS: UserSettings = {
  googleMapsApiKey: '',
  amapApiKey: '',
  llmProvider: 'gemini',
  llmApiKey: '',
  llmModel: 'gemini-2.0-flash',
  githubGistToken: '',
  githubGistId: '',
  supabaseUrl: '',
  supabaseAnonKey: '',
  defaultCurrency: 'CNY',
};

function loadInitialSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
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
    set({ settings: DEFAULT_SETTINGS });
  },
}));
