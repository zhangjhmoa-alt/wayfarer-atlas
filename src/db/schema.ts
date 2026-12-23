import Dexie, { type Table } from 'dexie';
import { addDaysIso, calcDurationMinutes } from '../services/plannerEngine';
import type {
  POI,
  Trip,
  FootprintRecord,
  MediaAsset,
  ExpenseEntry,
  OfflineTicket,
  PackingItem,
  CitySurvivalCard,
  MemoryAnchor,
} from '../types';
import {
  SEED_POIS,
  SEED_TRIP,
  SEED_FOOTPRINTS,
  SEED_EXPENSES,
  SEED_TICKETS,
  SEED_PACKING,
  SEED_SURVIVAL_CARDS,
} from './seedKansai';
import { SHANGHAI_POIS } from '../data/poisShanghai';
import { MALAYSIA_POIS } from '../data/poisMalaysia';

export class WayfarerDB extends Dexie {
  trips!: Table<Trip, string>;
  pois!: Table<POI, string>;
  footprints!: Table<FootprintRecord, string>;
  mediaAssets!: Table<MediaAsset, string>;
  expenses!: Table<ExpenseEntry, string>;
  tickets!: Table<OfflineTicket, string>;
  packingItems!: Table<PackingItem, string>;
  survivalCards!: Table<CitySurvivalCard, string>;
  memoryAnchors!: Table<MemoryAnchor, string>;

  constructor() {
    super('WayfarerAtlasDB');
    this.version(1).stores({
      trips: 'id, updatedAt, startDate',
      pois: 'id, city, category, isBookmarked, [city+category]',
      footprints: 'id, tripId, dayIndex, timestamp, [tripId+dayIndex]',
      mediaAssets: 'id, footprintId, kind, createdAt',
      expenses: 'id, tripId, category, date, footprintId',
      tickets: 'id, tripId, type, validDate',
      packingItems: 'id, tripId, group, checked',
      survivalCards: 'id, city, country',
    });
    this.version(2).stores({
      trips: 'id, updatedAt, startDate',
      pois: 'id, city, category, isBookmarked, [city+category]',
      footprints: 'id, tripId, dayIndex, timestamp, [tripId+dayIndex]',
      mediaAssets: 'id, footprintId, kind, createdAt',
      expenses: 'id, tripId, category, date, footprintId',
      tickets: 'id, tripId, type, validDate',
      packingItems: 'id, tripId, group, checked',
      survivalCards: 'id, city, country',
      memoryAnchors: 'id, tripId, categoryId, createdAt',
    });
  }
}

export const db = new WayfarerDB();

const ALL_SEED_POIS: POI[] = [...SEED_POIS, ...SHANGHAI_POIS, ...MALAYSIA_POIS];

export async function seedDatabaseIfEmpty(): Promise<void> {
  const tripCount = await db.trips.count();
  if (tripCount > 0) {
    // V3 阶段 1 无损数据修正
    const migKey = 'wayfarer_v3_stage1_p0_migrated';
    try {
      if (!localStorage.getItem(migKey)) {
        const osakaPoi = SEED_POIS.find((p) => p.id === 'poi-osaka-castle');
        if (osakaPoi && (await db.pois.get('poi-osaka-castle'))) {
          await db.pois.update('poi-osaka-castle', {
            images: osakaPoi.images,
            attractionInfo: osakaPoi.attractionInfo,
            dataProvenance: osakaPoi.dataProvenance,
          });
        }
        const existingSeedTrip = await db.trips.get(SEED_TRIP.id);
        if (existingSeedTrip) {
          await db.trips.update(SEED_TRIP.id, {
            title: SEED_TRIP.title,
            isDemo: true,
            startDate: SEED_TRIP.startDate,
            endDate: SEED_TRIP.endDate,
            days: existingSeedTrip.days.map((d, idx) => ({
              ...d,
              date: addDaysIso(SEED_TRIP.startDate, idx),
              items: d.items.map((it) => ({
                ...it,
                durationMin: calcDurationMinutes(it.startTime, it.endTime),
              })),
            })),
          });
        }
        localStorage.setItem(migKey, '1');
      }
    } catch {
      // 忽略存储受限
    }

    // V4 无损扩充：自动合并上海 36 个 + 马来西亚 36 个核验 POI，绝不覆盖用户自建行程与足迹
    const v4PoiMigKey = 'wayfarer_v4_poi_pack_migrated_v1';
    try {
      if (!localStorage.getItem(v4PoiMigKey)) {
        const existingIds = new Set((await db.pois.toCollection().primaryKeys()) as string[]);
        const toInsert = [...SHANGHAI_POIS, ...MALAYSIA_POIS].filter((p) => !existingIds.has(p.id));
        if (toInsert.length > 0) {
          await db.pois.bulkPut(toInsert);
        }
        localStorage.setItem(v4PoiMigKey, '1');
      }
    } catch {
      // 忽略存储受限
    }
    return;
  }

  await db.transaction(
    'rw',
    [
      db.trips,
      db.pois,
      db.footprints,
      db.expenses,
      db.tickets,
      db.packingItems,
      db.survivalCards,
    ],
    async () => {
      await db.pois.bulkPut(ALL_SEED_POIS);
      await db.trips.put(SEED_TRIP);
      await db.footprints.bulkPut(SEED_FOOTPRINTS);
      await db.expenses.bulkPut(SEED_EXPENSES);
      await db.tickets.bulkPut(SEED_TICKETS);
      await db.packingItems.bulkPut(SEED_PACKING);
      await db.survivalCards.bulkPut(SEED_SURVIVAL_CARDS);
    }
  );
}
