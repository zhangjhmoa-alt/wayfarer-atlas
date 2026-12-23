import React from 'react';
import { Check, Palette } from 'lucide-react';
import { useSettingsStore, type ThemeSkin } from '../../stores/useSettingsStore';

export const THEME_SKIN_OPTIONS: Array<{
  id: ThemeSkin;
  name: string;
  subtitle: string;
  swatches: [string, string, string];
}> = [
  {
    id: 'song_ink',
    name: '宋韵宣纸',
    subtitle: '宣纸留白 · 墨青朱砂',
    swatches: ['#F7F3EB', '#1B3B4B', '#B83B32'],
  },
  {
    id: 'celadon_jade',
    name: '青绿千里',
    subtitle: '玉瓷青绿 · 雅金细描',
    swatches: ['#FAF8F4', '#2A6B62', '#C69C53'],
  },
  {
    id: 'ink_lacquer',
    name: '黛瓦朱门',
    subtitle: '墨青暗栏 · 朱漆鎏金',
    swatches: ['#151D26', '#C43D33', '#D4A96A'],
  },
];

interface ThemeSkinSwitcherProps {
  compact?: boolean;
}

export const ThemeSkinSwitcher: React.FC<ThemeSkinSwitcherProps> = ({ compact = false }) => {
  const { settings, updateSettings } = useSettingsStore();

  if (compact) {
    const idx = THEME_SKIN_OPTIONS.findIndex((o) => o.id === settings.themeSkin);
    const current = THEME_SKIN_OPTIONS[idx >= 0 ? idx : 0];
    const next = THEME_SKIN_OPTIONS[(idx + 1) % THEME_SKIN_OPTIONS.length];

    return (
      <button
        type="button"
        onClick={() => updateSettings({ themeSkin: next.id })}
        className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl hover:bg-black/10 flex flex-col items-center justify-center gap-0.5 transition"
        title={`当前皮肤：${current.name}（点击切换为「${next.name}」）`}
        aria-label={`切换皮肤，当前：${current.name}`}
      >
        <div className="flex items-center gap-0.5">
          {current.swatches.map((hex) => (
            <span
              key={hex}
              className="w-2.5 h-2.5 rounded-full border border-black/15"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
        <span className="text-[9px] font-bold leading-none opacity-85">皮肤</span>
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
        <Palette className="w-4 h-4 text-[var(--wf-primary)]" />
        <span>新中式风格皮肤（即时切换）</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {THEME_SKIN_OPTIONS.map((opt) => {
          const active = settings.themeSkin === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateSettings({ themeSkin: opt.id })}
              className={`relative p-2.5 rounded-2xl border text-left transition ${
                active
                  ? 'border-[var(--wf-primary)] bg-[var(--wf-surface-soft)] ring-2 ring-[var(--wf-primary)]/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-1 mb-1.5">
                {opt.swatches.map((hex) => (
                  <span
                    key={hex}
                    className="w-4 h-4 rounded-full border border-black/10 shadow-sm"
                    style={{ backgroundColor: hex }}
                  />
                ))}
                {active && (
                  <span className="ml-auto w-4 h-4 rounded-full bg-[var(--wf-primary)] text-white flex items-center justify-center">
                    <Check className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
              <div className="font-serif-cn text-[13px] font-bold text-slate-900 leading-tight">
                {opt.name}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">{opt.subtitle}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
