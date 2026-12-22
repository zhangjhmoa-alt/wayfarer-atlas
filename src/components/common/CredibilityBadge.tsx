import React from 'react';
import { Radio, Calculator, Sparkles } from 'lucide-react';
import type { DataCredibility } from '../../types';

interface CredibilityBadgeProps {
  level: DataCredibility;
  source?: string;
  updatedAt?: string;
  compact?: boolean;
  className?: string;
}

const META: Record<
  DataCredibility,
  {
    label: string;
    cls: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  live: {
    label: '实时',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: Radio,
  },
  estimated: {
    label: '估算',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: Calculator,
  },
  demo: {
    label: '演示样例',
    cls: 'bg-violet-50 text-violet-700 border-violet-200',
    Icon: Sparkles,
  },
};

export const CredibilityBadge: React.FC<CredibilityBadgeProps> = ({
  level,
  source,
  updatedAt,
  compact = false,
  className = '',
}) => {
  const { label, cls, Icon } = META[level];
  const tooltip = [label, source ? `来源：${source}` : '', updatedAt ? `更新：${updatedAt}` : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold leading-none whitespace-nowrap ${cls} ${className}`}
    >
      <Icon className="w-2.5 h-2.5 shrink-0" />
      <span>{label}</span>
      {!compact && source && <span className="font-medium opacity-80">· {source}</span>}
      {!compact && updatedAt && <span className="font-mono font-normal opacity-75">({updatedAt})</span>}
    </span>
  );
};
