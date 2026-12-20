import React, { useRef, useState } from 'react';
import { useAppStore } from '../../stores/useAppStore';

interface BottomSheetProps {
  children: React.ReactNode;
}

const SNAP_HEIGHTS = {
  collapsed: 18,
  half: 52,
  full: 88,
};

export const BottomSheet: React.FC<BottomSheetProps> = ({ children }) => {
  const { sheetSnap, setSheetSnap } = useAppStore();
  const [dragDeltaY, setDragDeltaY] = useState(0);
  const startYRef = useRef<number | null>(null);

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
    } else if (dragDeltaY > 45) {
      setSheetSnap(sheetSnap === 'full' ? 'half' : 'collapsed');
    }
    startYRef.current = null;
    setDragDeltaY(0);
  };

  const cycleSnap = () => {
    if (sheetSnap === 'collapsed') setSheetSnap('half');
    else if (sheetSnap === 'half') setSheetSnap('full');
    else setSheetSnap('collapsed');
  };

  return (
    <div
      style={{
        height: `calc(${baseVh}dvh - ${dragDeltaY}px)`,
        transition: dragDeltaY === 0 ? 'height 0.25s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
      }}
      className="fixed left-0 right-0 bottom-[64px] z-[600] bg-white rounded-t-3xl shadow-[0_-8px_30px_rgba(15,23,42,0.16)] border-t border-slate-200 flex flex-col overflow-hidden"
    >
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={cycleSnap}
        className="w-full py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shrink-0 touch-none"
      >
        <div className="w-11 h-1.5 rounded-full bg-slate-300" />
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-6 overscroll-contain">{children}</div>
    </div>
  );
};
