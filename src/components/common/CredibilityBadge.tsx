import React from 'react';
import {
  CheckCircle2,
  FlaskConical,
  HelpCircle,
  Radio,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { DataCredibility } from '../../types';

interface Props {
  level: DataCredibility;
  source?: string;
  sourceLabel?: string;
  updatedAt?: string;
  compact?: boolean;
  className?: string;
}

const META: Record<
  DataCredibility,
  {
    label: string;
    bg: string;
    text: string;
    border: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  official: {
    label: '官方核验',
    bg: 'bg-[#2E6F68]/10',
    text: 'text-[#2E6F68]',
    border: 'border-[#2E6F68]/25',
    Icon: ShieldCheck,
  },
  live: {
    label: '实时接口',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    Icon: Radio,
  },
  estimated: {
    label: '规则估算',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    Icon: CheckCircle2,
  },
  user: {
    label: '用户填写',
    bg: 'bg-[#1E3A4C]/10',
    text: 'text-[#1E3A4C]',
    border: 'border-[#1E3A4C]/20',
    Icon: UserCheck,
  },
  demo: {
    label: '演示样例',
    bg: 'bg-violet-50',
    text: 'text-violet-700',
    border: 'border-violet-200',
    Icon: FlaskConical,
  },
  unverified: {
    label: '待核实',
    bg: 'bg-[#B83B32]/10',
    text: 'text-[#B83B32]',
    border: 'border-[#B83B32]/25',
    Icon: HelpCircle,
  },
};

export const CredibilityBadge: React.FC<Props> = ({
  level,
  source,
  sourceLabel,
  updatedAt,
  compact = false,
  className = '',
}) => {
  const m = META[level] ?? META.estimated;
  const Icon = m.Icon;
  const resolvedSource = sourceLabel || source;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-medium leading-none ${m.bg} ${m.text} ${m.border} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${className}`}
      title={
        [
          m.label,
          resolvedSource ? `来源：${resolvedSource}` : '',
          updatedAt ? `核验/更新：${updatedAt}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
      }
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span className="shrink-0">{m.label}</span>
      {!compact && resolvedSource && (
        <span className="max-w-[160px] truncate opacity-80">· {resolvedSource}</span>
      )}
      {!compact && updatedAt && (
        <span className="shrink-0 opacity-70 tabular-nums-cn">({updatedAt})</span>
      )}
    </span>
  );
};
