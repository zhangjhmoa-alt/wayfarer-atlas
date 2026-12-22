import { useEffect, useState } from 'react';

export function useDeviceLayout() {
  const [isSplitScreen, setIsSplitScreen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px)');
    const handler = (e: MediaQueryListEvent) => setIsSplitScreen(e.matches);
    setIsSplitScreen(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return { isSplitScreen };
}
