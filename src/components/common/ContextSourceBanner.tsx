import React from 'react';
import { Compass, Hand, MapPin, RotateCcw } from 'lucide-react';
import type { ContextSourceKind } from '../../types';

interface Props {
  source: ContextSourceKind;
  label: string;
  sublabel?: string;
  mismatchNotice?: string;
  onSyncAction?: () => void;
  syncActionLabel?: string;
  compact?: boolean;
}

const SOURCE_STYLE: Record<
  ContextSourceKind,
  { tag: string; cls: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  active_trip: {
    tag: '当前行程',
    cls: 'bg-[#1E3A4C]/10 text-[#1E3A4C] border-[#1E3A4C]/20',
    Icon: Compass,
  },
  map_viewport: {
    tag: '地图视野',
    cls: 'bg-[#2E6F68]/10 text-[#2E6F68] border-[#2E6F68]/25',
    Icon: MapPin,
  },
  manual_select: {
    tag: '手动选择',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: Hand,
  },
};

export const ContextSourceBanner: React.FC<Props> = ({
  source,
  label,
  sublabel,
  mismatchNotice,
  onSyncAction,
  syncActionLabel,
  compact = false,
}) => {
  const meta = SOURCE_STYLE[source];
  const Icon = meta.Icon;

  return (
    <div
      className={`rounded-2xl border border-[#1E3A4C]/10 bg-white/80 ${
        compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
      } space-y-1.5`}
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold shrink-0 ${meta.cls}`}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" />
          <span>{meta.tag}</span>
        </span>
        <span className="text-[13px] font-semibold text-slate-800 truncate min-w-0 flex-1">
          {label}
        </span>
        {sublabel && (
          <span className="text-xs text-slate-500 shrink-0 tabular-nums-cn">{sublabel}</span>
        )}
      </div>
      {mismatchNotice && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-2.5 py-1.5 text-xs text-amber-900">
          <span className="min-w-0 flex-1 leading-relaxed">{mismatchNotice}</span>
          {onSyncAction && syncActionLabel && (
            <button
              type="button"
              onClick={onSyncAction}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A4C] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#162d3b] shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              {syncActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
