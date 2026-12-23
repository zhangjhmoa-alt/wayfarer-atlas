export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface MultiLangName {
  zh: string;
  en: string;
  local?: string;
}

export type CurrencyCode =
  | 'CNY'
  | 'JPY'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'KRW'
  | 'THB'
  | 'HKD'
  | 'SGD'
  | 'MYR';

export type DataCredibility =
  | 'official'
  | 'live'
  | 'estimated'
  | 'user'
  | 'demo'
  | 'unverified';

export type ContextSourceKind = 'active_trip' | 'map_viewport' | 'manual_select';

export interface DataProvenance {
  credibility: DataCredibility;
  sourceLabel: string;
  updatedAt: string;
  note?: string;
}

export interface MoneyAmount {
  amount: number;
  currency: CurrencyCode;
}

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type PoiCategory = 'attraction' | 'shop' | 'food' | 'hotel' | 'transit_hub';

export interface PlatformScore {
  platform:
    | 'google'
    | 'tripadvisor'
    | 'michelin'
    | 'bib_gourmand'
    | 'tabelog'
    | 'naver'
    | 'xiaohongshu'
    | 'dianping';
  label: string;
  score?: number;
  maxScore?: number;
  reviewCount?: number;
  badge?: string;
  isLocalBias: boolean;
}

export interface SocialPostCard {
  id: string;
  platform: 'xiaohongshu' | 'instagram' | 'youtube' | 'blog';
  title: string;
  author: string;
  summary: string;
  recommendReason: string;
  coverUrl?: string;
  originalUrl: string;
  likesText?: string;
}

export interface MenuItem {
  nameZh: string;
  nameLocal?: string;
  price: MoneyAmount;
  isSignature?: boolean;
  note?: string;
}

export interface HotelPriceQuote {
  platform: 'booking' | 'agoda' | 'trip' | 'airbnb' | 'google_hotels';
  pricePerNight: MoneyAmount;
  updatedAt: string;
  deepLinkUrl?: string;
}

export interface HotelAmenities {
  elevator: boolean;
  laundry: boolean;
  luggageStorage: boolean;
  airConditioning: boolean;
  nearestSubwayMeters: number;
  nearestSubwayName: string;
  checkInTime: string;
  checkOutTime: string;
}

export interface POI {
  id: string;
  city: string;
  country: string;
  category: PoiCategory;
  name: MultiLangName;
  coords: GeoPoint;
  address: string;
  images: string[];
  tags: string[];
  isBookmarked: boolean;
  openingHoursText: string;
  closedDays: DayOfWeek[];
  closedNote?: string;
  ratings: PlatformScore[];
  highlights: string[];
  pitfallWarnings: string[];
  dataProvenance?: DataProvenance;
  attractionInfo?: {
    ticketPrice: MoneyAmount;
    bookingDifficulty: 'walk_in' | 'recommended' | 'must_book_weeks_ahead';
    suggestedDurationMin: number;
    officialUrl?: string;
    ticketNote?: string;
    verifiedAt?: string;
  };
  shopInfo?: {
    mustBuyList: string[];
    taxFreeThreshold?: MoneyAmount;
  };
  foodInfo?: {
    avgCostPerPerson: MoneyAmount;
    avgQueueMinutes: number;
    reservationUrl?: string;
    menu: MenuItem[];
    socialPosts: SocialPostCard[];
  };
  hotelInfo?: {
    amenities: HotelAmenities;
    quotes: HotelPriceQuote[];
    avgCommuteMinutes?: number;
    smartTag?: string;
  };
}

export type TransportMode =
  | 'walk'
  | 'bike'
  | 'bus'
  | 'subway'
  | 'light_rail'
  | 'train_hsr'
  | 'special'
  | 'taxi_drive';

export interface TimeValidationWarning {
  severity: 'info' | 'warning' | 'danger';
  code:
    | 'PAST_LAST_TRAIN'
    | 'TIGHT_TRANSFER'
    | 'NO_ELEVATOR_LUGGAGE'
    | 'PEAK_CONGESTION'
    | 'BEFORE_FIRST_TRAIN';
  message: string;
}

export interface TransitOption {
  id: string;
  mode: TransportMode;
  modeLabel: string;
  durationMin: number;
  distanceKm: number;
  walkDistanceMeters: number;
  transfers: number;
  estimatedCost: MoneyAmount;
  frequencyMin?: number;
  nextDepartureText?: string;
  firstDeparture: string;
  lastDeparture: string;
  hasElevatorAccess: boolean;
  minTransferBufferMin?: number;
  polyline?: [number, number][];
  steps: string[];
  turnSteps?: TurnStep[];
  lineDetail?: TransitLineDetail;
  warnings: TimeValidationWarning[];
  credibility: DataCredibility;
  sourceLabel: string;
  updatedAt: string;
  fallbackReason?: string;
  officialQueryUrl?: string;
}

export interface IntercityOption {
  id: string;
  fromCity: string;
  toCity: string;
  carrier: string;
  mode: 'train_hsr' | 'flight' | 'bus';
  durationMin: number;
  priceRange: { min: MoneyAmount; max: MoneyAmount };
  badge?: 'fastest' | 'best_value';
  credibility?: DataCredibility;
  sourceLabel?: string;
  updatedAt?: string;
  platforms: (
    | '12306'
    | 'trip'
    | 'omio'
    | 'rome2rio'
    | 'raileurope'
    | 'jr_east'
    | 'skyscanner'
    | 'google_flights'
  )[];
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner';

export interface ItineraryItem {
  id: string;
  dayIndex: number;
  order: number;
  startTime: string;
  endTime: string;
  poiId: string;
  customTitle?: string;
  durationMin?: number;
  estimatedCostCny?: number;
  mealSlot?: MealSlot;
  alternativePoiIds?: string[];
  note?: string;
  rationale?: string;
  isLocked?: boolean;
  rainyDayBackupPoiId?: string;
  selectedTransitMode?: TransportMode;
  transitFromPrev?: TransitOption[];
}

export interface TripDay {
  dayIndex: number;
  date: string;
  city: string;
  themeTitle: string;
  items: ItineraryItem[];
}

export type TripPace = 'relaxed' | 'balanced' | 'packed';
export type MobilityPreference =
  | 'standard'
  | 'less_walking'
  | 'family_elderly'
  | 'transit_first'
  | 'taxi_first';
export type TripsSubTab = 'planner' | 'footprint' | 'packing';

export interface AIPlanPreferences {
  cities: { name: string; days: number }[];
  startDate: string;
  travelers: number;
  budgetStyle: 'value_with_must_haves' | 'budget' | 'comfort' | 'luxury';
  budgetCapCny?: number;
  pace?: TripPace;
  mobility?: MobilityPreference;
  interests: string[];
  withLargeLuggage: boolean;
}

export interface Trip {
  id: string;
  title: string;
  coverImage?: string;
  startDate: string;
  endDate: string;
  travelers: number;
  baseCurrency: CurrencyCode;
  localCurrency: CurrencyCode;
  isDemo?: boolean;
  preferences?: AIPlanPreferences;
  intercityOptions: IntercityOption[];
  recommendedHotelIds: string[];
  backupAttractionIds?: string[];
  cityHotelChoices?: Record<string, string[]>;
  selectedCityHotels?: Record<string, string>;
  days: TripDay[];
  createdAt: number;
  updatedAt: number;
}

export type ExpenseCategory = 'transit' | 'hotel' | 'food' | 'ticket' | 'shopping' | 'other';

export interface FootprintRecord {
  id: string;
  tripId: string;
  dayIndex: number;
  plannedItemId?: string;
  title: string;
  coords: GeoPoint;
  timestamp: number;
  category: ExpenseCategory;
  actualTransportMode?: TransportMode;
  actualSpend?: MoneyAmount;
  orderedDishes?: string[];
  personalRating?: 1 | 2 | 3 | 4 | 5;
  verdict?: 'red_list' | 'neutral' | 'black_list';
  quickTags: string[];
  comment: string;
  mediaIds: string[];
  connectionStyle?: 'road' | 'straight' | 'curved';
  routePolyline?: [number, number][];
}

export interface MediaAsset {
  id: string;
  footprintId: string;
  kind: 'photo' | 'video' | 'ticket_screenshot';
  mimeType: string;
  fileBlob: Blob;
  thumbnailBlob: Blob;
  createdAt: number;
}

export interface ExpenseEntry {
  id: string;
  tripId: string;
  footprintId?: string;
  date: string;
  title: string;
  category: ExpenseCategory;
  amount: MoneyAmount;
  cnyEquivalent: number;
  splitCount: number;
  lockedRateToCny?: number;
  rateSource?: string;
  rateLockedAt?: string;
}

export interface OfflineTicket {
  id: string;
  tripId: string;
  type: 'flight' | 'train' | 'hotel' | 'attraction' | 'visa_insurance';
  title: string;
  subtitle: string;
  bookingRef: string;
  qrPayload?: string;
  imageBlob?: Blob;
  validDate: string;
  dateInferredFromTrip?: boolean;
}

export interface PackingItem {
  id: string;
  tripId: string;
  group: 'documents' | 'electronics' | 'clothing' | 'medicine' | 'transit_money';
  label: string;
  checked: boolean;
  reason?: string;
}

export interface BilingualCard {
  scenario: string;
  zh: string;
  local: string;
  pronunciation?: string;
}

export interface CitySurvivalCard {
  id: string;
  city: string;
  country: string;
  emergencyNumbers: { police: string; ambulance: string; touristHotline?: string };
  tippingRule: string;
  paymentMix: { cashPercent: number; cardPercent: number; mobilePercent: number; note: string };
  transitCardGuide: string;
  plugType: string;
  bilingualCards: BilingualCard[];
}

export type MapLayerStyle = 'standard' | 'china_gaode' | 'satellite' | 'terrain' | 'dark';
export type AppTab = 'map' | 'trips' | 'toolbox';
export type MapPanelMode = 'browse' | 'poi' | 'route' | 'memories';

export interface MemoryCategoryPreset {
  id: string;
  label: string;
  color: string;
  emoji: string;
}

export interface MemoryAnchor {
  id: string;
  tripId?: string;
  title: string;
  comment: string;
  coords: GeoPoint;
  categoryId: string;
  categoryLabel: string;
  color: string;
  emoji: string;
  date: string;
  mediaIds: string[];
  createdAt: number;
}

export interface TurnStep {
  instruction: string;
  streetName: string;
  distanceMeters: number;
  durationSec: number;
  maneuverType: string;
  modifier?: string;
  location: [number, number];
}

export interface TransitStop {
  nameZh: string;
  nameEn: string;
  exitHint?: string;
}

export interface TransitLineDetail {
  lineNameZh: string;
  lineNameEn: string;
  lineColor?: string;
  trainNumber?: string;
  directionZh: string;
  directionEn: string;
  boardStop: TransitStop;
  alightStop: TransitStop;
  intermediateStops: TransitStop[];
  totalStops: number;
  transferStation?: string;
  headwayText?: string;
}

export interface ActiveNavigationState {
  option: TransitOption;
  originName: string;
  destName: string;
  destCoords: GeoPoint;
  currentStepIndex: number;
  voiceEnabled: boolean;
}

export interface ExternalPreviewTarget {
  title: string;
  url: string;
  platformId: string;
  badge?: string;
  poiId?: string;
  contextHint?: string;
}
