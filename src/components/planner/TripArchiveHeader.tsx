import React, { useState } from 'react';
import {
  CalendarDays,
  Footprints,
  FolderPlus,
  Luggage,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';
import { addDaysIso, getDefaultFutureDate } from '../../services/plannerEngine';
import { inferCurrencyByCountryOrCity } from '../../services/exchangeRateService';
import type { PackingItem, Trip, TripDay } from '../../types';

interface TripArchiveHeaderProps {
  trips: Trip[];
  activeTrip?: Trip;
  footprintCount: number;
  packingItems: PackingItem[];
}

export const TripArchiveHeader: React.FC<TripArchiveHeaderProps> = ({
  trips,
  activeTrip,
  footprintCount,
  packingItems,
}) => {
  const {
    tripsSubTab,
    setTripsSubTab,
    setActiveTripId,
    setSelectedDayIndex,
  } = useAppStore();

  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCity, setNewCity] = useState('大阪');
  const [newStart, setNewStart] = useState(() => getDefaultFutureDate(14));
  const [newDaysCount, setNewDaysCount] = useState(3);
  const [newTravelers, setNewTravelers] = useState(2);

  if (!activeTrip) return null;

  const totalStops = activeTrip.days.reduce((sum, d) => sum + d.items.length, 0);
  const checkedPacking = packingItems.filter((p) => p.checked).length;
  const packingPct = packingItems.length ? Math.round((checkedPacking / packingItems.length) * 100) : 0;

  const handleCreateArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    const city = newCity.trim() || '自由探索';
    const count = Math.max(1, Math.min(21, newDaysCount));
    const start = newStart || getDefaultFutureDate(14);
    const id = `trip-archive-${Date.now()}`;
    const days: TripDay[] = Array.from({ length: count }).map((_, idx) => ({
      dayIndex: idx,
      date: addDaysIso(start, idx),
      city,
      themeTitle: `${city} 第 ${idx + 1} 天 · 自由安排`,
      items: [],
    }));
    const newTrip: Trip = {
      id,
      title: newTitle.trim() || `${city} ${count} 日自由行档案`,
      startDate: start,
      endDate: addDaysIso(start, count - 1),
      travelers: Math.max(1, newTravelers),
      baseCurrency: 'CNY',
      localCurrency: inferCurrencyByCountryOrCity(city),
      intercityOptions: [],
      recommendedHotelIds: [],
      days,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.trips.put(newTrip);
    setActiveTripId(id);
    setSelectedDayIndex(0);
    setTripsSubTab('planner');
    setNewTitle('');
    setCreating(false);
  };

  const handleDeleteArchive = async () => {
    if (trips.length <= 1) return;
    const deletingId = activeTrip.id;
    const fallback = trips.find((t) => t.id !== deletingId);
    await db.trips.delete(deletingId);
    await db.footprints.where('tripId').equals(deletingId).delete();
    await db.expenses.where('tripId').equals(deletingId).delete();
    await db.tickets.where('tripId').equals(deletingId).delete();
    await db.packingItems.where('tripId').equals(deletingId).delete();
    if (fallback) {
      setActiveTripId(fallback.id);
      setSelectedDayIndex(0);
    }
    setConfirmDelete(false);
  };

  return (
    <div className="space-y-2.5">
      {/* 旅行档案容器总控栏 */}
      <div className="p-3 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-2 pr-8">
        <div className="flex items-center gap-1.5">
          <select
            value={activeTrip.id}
            onChange={(e) => {
              setActiveTripId(e.target.value);
              setSelectedDayIndex(0);
              setConfirmDelete(false);
            }}
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-900 truncate"
          >
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                📁 {t.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setCreating((v) => !v);
              setConfirmDelete(false);
            }}
            className={`p-1.5 rounded-xl border transition shrink-0 ${
              creating
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-indigo-600 border-slate-200 hover:bg-indigo-50'
            }`}
            title="新建独立旅行档案"
          >
            <FolderPlus className="w-4 h-4" />
          </button>
          {trips.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setConfirmDelete((v) => !v);
                setCreating(false);
              }}
              className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-rose-600 transition shrink-0"
              title="删除当前旅行档案"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200/80 font-medium text-slate-700">
            {activeTrip.startDate} ~ {activeTrip.endDate}
          </span>
          <span>{activeTrip.days.length} 天</span>
          <span>·</span>
          <span>{totalStops} 站计划</span>
          <span>·</span>
          <span>{footprintCount} 条足迹</span>
          <span>·</span>
          <span>行李 {packingPct}%</span>
        </div>

        {confirmDelete && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs">
            <span className="text-rose-800 font-semibold">
              确认删除「{activeTrip.title}」及其足迹与行李？
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleDeleteArchive}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
              >
                确认删除
              </button>
            </div>
          </div>
        )}

        {creating && (
          <form
            onSubmit={handleCreateArchive}
            className="p-2.5 rounded-xl bg-white border border-indigo-200 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-indigo-900">新建单次旅行档案</span>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="档案名称（如：日本大阪游 / 云南大理慢游）"
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-medium"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <input
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="主目的地城市"
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
              />
              <input
                type="date"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                <span className="text-[11px] text-slate-500">天数</span>
                <input
                  type="number"
                  min={1}
                  max={21}
                  value={newDaysCount}
                  onChange={(e) => setNewDaysCount(Number(e.target.value) || 1)}
                  className="w-full bg-transparent font-bold text-right outline-none"
                />
              </label>
              <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                <span className="text-[11px] text-slate-500">人数</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={newTravelers}
                  onChange={(e) => setNewTravelers(Number(e.target.value) || 1)}
                  className="w-full bg-transparent font-bold text-right outline-none"
                />
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-1.5 rounded-lg bg-indigo-600 text-white font-bold"
            >
              创建并进入此档案
            </button>
          </form>
        )}
      </div>

      {/* 三合一档案子标签：行程规划 / 真实足迹 / 行李清单 */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-2xl">
        <button
          type="button"
          onClick={() => setTripsSubTab('planner')}
          className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
            tripsSubTab === 'planner' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" /> 行程规划
        </button>
        <button
          type="button"
          onClick={() => setTripsSubTab('footprint')}
          className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
            tripsSubTab === 'footprint' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Footprints className="w-3.5 h-3.5" /> 足迹 ({footprintCount})
        </button>
        <button
          type="button"
          onClick={() => setTripsSubTab('packing')}
          className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
            tripsSubTab === 'packing' ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Luggage className="w-3.5 h-3.5" /> 行李 {packingPct}%
        </button>
      </div>
    </div>
  );
};
