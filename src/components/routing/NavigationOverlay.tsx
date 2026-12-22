import React, { useEffect } from 'react';
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { haversineKm } from '../../services/routeValidator';
import type { TurnStep } from '../../types';

function renderManeuverIcon(step?: TurnStep) {
  if (!step) return <ArrowUp className="w-8 h-8" />;
  if (step.maneuverType === 'arrive') return <Flag className="w-8 h-8" />;
  if (step.modifier?.includes('left')) return <CornerUpLeft className="w-8 h-8" />;
  if (step.modifier?.includes('right')) return <CornerUpRight className="w-8 h-8" />;
  if (step.modifier === 'uturn' || step.maneuverType === 'roundabout') {
    return <RotateCcw className="w-8 h-8" />;
  }
  return <ArrowUp className="w-8 h-8" />;
}

export const NavigationOverlay: React.FC = () => {
  const {
    activeNavigation,
    userLocation,
    stopNavigation,
    setNavStepIndex,
    toggleNavVoice,
  } = useAppStore();

  const steps = activeNavigation?.option.turnSteps ?? [];
  const stepIdx = activeNavigation?.currentStepIndex ?? 0;
  const currentStep = steps[stepIdx];

  // Web Speech API 中文语音播报
  useEffect(() => {
    if (!activeNavigation || !activeNavigation.voiceEnabled || !currentStep) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(currentStep.instruction);
      utter.lang = 'zh-CN';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // 忽略部分浏览器自动播放策略限制
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [activeNavigation?.voiceEnabled, stepIdx, currentStep?.instruction]);

  // 基于实时 GPS 距离自动推进下一步（距离下一步节点 < 35 米）
  useEffect(() => {
    if (!activeNavigation || !userLocation || stepIdx >= steps.length - 1) return;
    const nextStep = steps[stepIdx + 1];
    if (!nextStep) return;
    const distKm = haversineKm(userLocation, {
      lat: nextStep.location[0],
      lng: nextStep.location[1],
    });
    if (distKm < 0.035) {
      setNavStepIndex(stepIdx + 1);
    }
  }, [userLocation, activeNavigation, stepIdx, steps, setNavStepIndex]);

  if (!activeNavigation) return null;

  const remainingMeters = steps
    .slice(stepIdx)
    .reduce((acc, s) => acc + (s.distanceMeters || 0), 0);
  const remainingSec = steps
    .slice(stepIdx)
    .reduce((acc, s) => acc + (s.durationSec || 0), 0);
  const remainingMin = Math.max(
    1,
    remainingSec > 0 ? Math.round(remainingSec / 60) : activeNavigation.option.durationMin
  );
  const distDisplay =
    remainingMeters >= 1000
      ? `${(remainingMeters / 1000).toFixed(1)} km`
      : `${Math.max(0, remainingMeters)} m`;

  return (
    <>
      {/* 顶部大字逐向指引横幅 */}
      <div className="fixed top-3 left-3 right-3 z-[820] max-w-xl mx-auto">
        <div className="rounded-3xl bg-zinc-900/95 backdrop-blur-xl text-white p-4 shadow-2xl border border-white/10">
          <div className="flex items-start gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-lg">
              {renderManeuverIcon(currentStep)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  第 {stepIdx + 1} / {Math.max(1, steps.length)} 步 ·{' '}
                  {currentStep?.distanceMeters
                    ? currentStep.distanceMeters >= 1000
                      ? `${(currentStep.distanceMeters / 1000).toFixed(1)} 公里`
                      : `${currentStep.distanceMeters} 米`
                    : '即将抵达'}
                </span>
                <button
                  onClick={toggleNavVoice}
                  className={`p-1.5 rounded-xl transition ${
                    activeNavigation.voiceEnabled
                      ? 'bg-white/15 text-white'
                      : 'bg-white/5 text-zinc-400'
                  }`}
                  title={activeNavigation.voiceEnabled ? '关闭中文语音播报' : '开启中文语音播报'}
                >
                  {activeNavigation.voiceEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>
              </div>
              <div className="text-base sm:text-lg font-bold leading-snug mt-0.5">
                {currentStep?.instruction ?? `前往 ${activeNavigation.destName}`}
              </div>
              {currentStep?.streetName && (
                <div className="text-xs text-zinc-400 mt-0.5 truncate">
                  当前道路/站点：{currentStep.streetName}
                </div>
              )}
            </div>
          </div>

          {/* 手动切换预览上一步 / 下一步 */}
          {steps.length > 1 && (
            <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-white/10">
              <button
                onClick={() => setNavStepIndex(Math.max(0, stepIdx - 1))}
                disabled={stepIdx === 0}
                className="px-3 py-1 rounded-xl bg-white/10 disabled:opacity-35 text-xs font-semibold flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> 上一步
              </button>
              <span className="text-[11px] text-zinc-400 truncate">
                目的地：{activeNavigation.destName}
              </span>
              <button
                onClick={() => setNavStepIndex(Math.min(steps.length - 1, stepIdx + 1))}
                disabled={stepIdx >= steps.length - 1}
                className="px-3 py-1 rounded-xl bg-emerald-500/90 disabled:opacity-35 text-xs font-semibold flex items-center gap-1"
              >
                下一步 <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 底部剩余时间/距离与退出按钮 */}
      <div className="fixed bottom-5 left-3 right-3 z-[820] max-w-xl mx-auto">
        <div className="glass-panel rounded-3xl px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <div className="text-lg font-black text-slate-900 leading-tight">
              剩余 {remainingMin} 分钟
              <span className="text-xs font-semibold text-slate-500 ml-2">({distDisplay})</span>
            </div>
            <div className="text-[11px] text-slate-500 truncate max-w-[210px]">
              {activeNavigation.option.modeLabel}
            </div>
          </div>
          <button
            onClick={stopNavigation}
            className="px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition"
          >
            <X className="w-4 h-4" />
            退出导航
          </button>
        </div>
      </div>
    </>
  );
};
