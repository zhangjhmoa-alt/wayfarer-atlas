import Dexie, { type Table } from 'dexie';
import type {
  POI,
  Trip,
  FootprintRecord,
  MediaAsset,
  ExpenseEntry,
  OfflineTicket,
  PackingItem,
  CitySurvivalCard,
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

export class WayfarerDB extends Dexie {
  trips!: Table<Trip, string>;
  pois!: Table<POI, string>;
  footprints!: Table<FootprintRecord, string>;
  mediaAssets!: Table<MediaAsset, string>;
  expenses!: Table<ExpenseEntry, string>;
  tickets!: Table<OfflineTicket, string>;
  packingItems!: Table<PackingItem, string>;
  survivalCards!: Table<CitySurvivalCard, string>;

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
  }
}

export const db = new WayfarerDB();

export async function seedDatabaseIfEmpty(): Promise<void> {
  const tripCount = await db.trips.count();
  if (tripCount > 0) return;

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
      await db.pois.bulkPut(SEED_POIS);
      await db.trips.put(SEED_TRIP);
      await db.footprints.bulkPut(SEED_FOOTPRINTS);
      await db.expenses.bulkPut(SEED_EXPENSES);
      await db.tickets.bulkPut(SEED_TICKETS);
      await db.packingItems.bulkPut(SEED_PACKING);
      await db.survivalCards.bulkPut(SEED_SURVIVAL_CARDS);
    }
  );
}
