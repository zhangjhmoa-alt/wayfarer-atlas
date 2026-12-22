import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';

interface BottomSheetProps {
  children: React.ReactNode;
}

const SNAP_HEIGHTS = {
  collapsed: 22,
  half: 56,
  full: 88,
};

export const BottomSheet: React.FC<BottomSheetProps> = ({ children }) => {
  const { isDrawerOpen, setDrawerOpen, sheetSnap, setSheetSnap } = useAppStore();
  const [dragDeltaY, setDragDeltaY] = useState(0);
  const startYRef = useRef<number | null>(null);

  if (!isDrawerOpen) return null;

  const baseVh = SNAP_HEIGHTS[sheetSnap];

  const handleTouchStart = (e: React.TouchEvent) => {
    startYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null) return;
    setDragDeltaY(e.touches[0].clientY - startYRef.current);
  };

  const handleTouchEnd = () => {
    if (startYRef.current === null) return;
    if (dragDeltaY < -45) {
      setSheetSnap(sheetSnap === 'collapsed' ? 'half' : 'full');
    } else if (dragDeltaY > 85 && sheetSnap === 'collapsed') {
      setDrawerOpen(false);
    } else if (dragDeltaY > 45) {
      setSheetSnap(sheetSnap === 'full' ? 'half' : 'collapsed');
    }
    startYRef.current = null;
    setDragDeltaY(0);
  };

  const cycleSnap = () => {
    if (sheetSnap === 'collapsed') setSheetSnap('half');
    else if (sheetSnap === 'half') setSheetSnap('full');
    else setSheetSnap('half');
  };

  return (
    <div
      style={{
        height: `calc(${baseVh}dvh - ${dragDeltaY}px)`,
        transition:
          dragDeltaY === 0 ? 'height 0.34s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
      }}
      className="fixed left-0 right-0 bottom-[64px] z-[600] bg-white/95 backdrop-blur-2xl rounded-t-[28px] shadow-[0_-12px_40px_rgba(15,23,42,0.16)] border-t border-slate-200/80 flex flex-col overflow-hidden"
    >
      <div className="relative flex items-center justify-center shrink-0">
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onClick={cycleSnap}
          className="w-full py-3 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
        >
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="absolute right-3.5 top-2 p-1.5 rounded-full bg-slate-100/90 hover:bg-slate-200 text-slate-500 transition"
          aria-label="收起面板看全屏地图"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-6 overscroll-contain">{children}</div>
    </div>
  );
};
