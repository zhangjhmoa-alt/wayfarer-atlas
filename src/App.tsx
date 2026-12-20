import React, { useEffect, useState } from 'react';
import { seedDatabaseIfEmpty } from './db/schema';
import { AppShell } from './components/layout/AppShell';

export default function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    seedDatabaseIfEmpty().then(() => setReady(true));
  }, []);

  if (!ready) {
    return (
      <div className="h-dvh w-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center font-black text-lg animate-pulse">
          WA
        </div>
        <p className="text-sm text-slate-300">正在初始化 Wayfarer Atlas 离线图志...</p>
      </div>
    );
  }

  return <AppShell />;
}
