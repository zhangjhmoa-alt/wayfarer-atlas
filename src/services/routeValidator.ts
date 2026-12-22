import type {
  CurrencyCode,
  GeoPoint,
  POI,
  TimeValidationWarning,
  TransitLineDetail,
  TransitOption,
  TurnStep,
} from '../types';

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function validateTransitOption(
  option: Omit<TransitOption, 'warnings'>,
  departureTime: string,
  withLargeLuggage: boolean
): TimeValidationWarning[] {
  const warnings: TimeValidationWarning[] = [];
  const depMin = parseTimeToMinutes(departureTime);
  const arrMin = depMin + option.durationMin;
  const firstMin = parseTimeToMinutes(option.firstDeparture);
  const lastMin = parseTimeToMinutes(option.lastDeparture);

  if (option.mode !== 'walk' && option.mode !== 'bike' && option.mode !== 'taxi_drive') {
    if (depMin < firstMin) {
      warnings.push({
        severity: 'warning',
        code: 'BEFORE_FIRST_TRAIN',
        message: `早于首班车（首班 ${option.firstDeparture}），需等待或改乘打车`,
      });
    }
    if (depMin > lastMin || arrMin > lastMin + 25) {
      warnings.push({
        severity: 'danger',
        code: 'PAST_LAST_TRAIN',
        message: `风险：出发或换乘时已过末班车（末班 ${option.lastDeparture}），请改乘打车/夜间巴士`,
      });
    }
  }

  if (option.minTransferBufferMin !== undefined && option.minTransferBufferMin < 5) {
    warnings.push({
      severity: 'warning',
      code: 'TIGHT_TRANSFER',
      message: `换乘缓冲仅 ${option.minTransferBufferMin} 分钟（不足 5 分钟），不熟悉站台易误车`,
    });
  }

  if (withLargeLuggage && !option.hasElevatorAccess) {
    warnings.push({
      severity: 'warning',
      code: 'NO_ELEVATOR_LUGGAGE',
      message: '携带大件行李建议避开此路线（部分出入口/公交无电梯或空间狭窄）',
    });
  }

  if (
    (option.mode === 'bus' || option.mode === 'taxi_drive') &&
    ((depMin >= 465 && depMin <= 555) || (depMin >= 1035 && depMin <= 1140))
  ) {
    warnings.push({
      severity: 'info',
      code: 'PEAK_CONGESTION',
      message: '当前处于早晚高峰拥堵时段，地面交通耗时可能增加 20%-35%',
    });
  }

  return warnings;
}

interface OsrmRawStep {
  name?: string;
  ref?: string;
  distance: number;
  duration: number;
  maneuver: {
    type: string;
    modifier?: string;
    exit?: number;
    location: [number, number];
  };
}

interface OsrmRouteResult {
  distanceKm: number;
  durationMin: number;
  polyline: [number, number][];
  turnSteps: TurnStep[];
}

function formatDistanceZh(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} 公里`;
  return `${Math.max(10, Math.round(meters))} 米`;
}

function formatOsrmStepZh(step: OsrmRawStep, modeLabel: string): TurnStep {
  const street = step.name?.trim() || step.ref?.trim() || '前方道路';
  const dist = Math.round(step.distance);
  const distText = formatDistanceZh(dist);
  const { type, modifier, exit } = step.maneuver;

  const modMap: Record<string, string> = {
    left: '左转',
    right: '右转',
    'sharp left': '向左急转',
    'sharp right': '向右急转',
    'slight left': '向左前方微转',
    'slight right': '向右前方微转',
    straight: '直行',
    uturn: '掉头',
  };
  const turnText = modifier ? modMap[modifier] || '继续前行' : '直行';

  let instruction = '';
  if (type === 'depart') {
    instruction = `从起点沿 ${street} ${modeLabel} ${distText}`;
  } else if (type === 'arrive') {
    instruction = `抵达目的地（${street === '前方道路' ? '终点就在前方' : street}）`;
  } else if (type === 'roundabout' || type === 'rotary') {
    const exitNo = exit ? `第 ${exit} 出口` : '出口';
    instruction = `进入环岛，从${exitNo}驶出进入 ${street}，前行 ${distText}`;
  } else if (type === 'fork') {
    instruction = `在岔路口${turnText}进入 ${street}，前行 ${distText}`;
  } else if (type === 'merge') {
    instruction = `并入 ${street}，前行 ${distText}`;
  } else if (type === 'new name' || type === 'continue') {
    instruction = `沿 ${street} 继续${modeLabel} ${distText}`;
  } else {
    instruction = `在路口${turnText}进入 ${street}，${modeLabel} ${distText}`;
  }

  return {
    instruction,
    streetName: street,
    distanceMeters: dist,
    durationSec: Math.round(step.duration),
    maneuverType: type,
    modifier,
    location: [step.maneuver.location[1], step.maneuver.location[0]],
  };
}

async function fetchOsrmProfile(
  origin: GeoPoint,
  dest: GeoPoint,
  profile: 'driving' | 'foot' | 'cycling'
): Promise<OsrmRouteResult | null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/${profile}/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson&steps=true`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
        legs?: Array<{ steps?: OsrmRawStep[] }>;
      }>;
    };
    const route = data.routes?.[0];
    if (!route) return null;
    const modeVerb = profile === 'foot' ? '步行' : profile === 'cycling' ? '骑行' : '行驶';
    const rawSteps = route.legs?.[0]?.steps ?? [];
    const turnSteps = rawSteps
      .filter((s) => s.distance >= 8 || s.maneuver.type === 'arrive' || s.maneuver.type === 'depart')
      .map((s) => formatOsrmStepZh(s, modeVerb));

    return {
      distanceKm: Number((route.distance / 1000).toFixed(2)),
      durationMin: Math.max(2, Math.round(route.duration / 60)),
      polyline: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      turnSteps,
    };
  } catch {
    return null;
  }
}

function interpolateLine(a: GeoPoint, b: GeoPoint, curveOffset = 0): [number, number][] {
  const midLat = (a.lat + b.lat) / 2 + curveOffset;
  const midLng = (a.lng + b.lng) / 2 - curveOffset * 0.6;
  return [
    [a.lat, a.lng],
    [midLat, midLng],
    [b.lat, b.lng],
  ];
}

function buildFallbackTurnSteps(origin: POI, dest: POI, distKm: number, verb: string): TurnStep[] {
  const halfMeters = Math.max(120, Math.round((distKm * 1000) / 2));
  return [
    {
      instruction: `从 ${origin.name.zh} 出发，沿主干道${verb} ${formatDistanceZh(halfMeters)}`,
      streetName: `${origin.city}主干道`,
      distanceMeters: halfMeters,
      durationSec: Math.round((halfMeters / 80) * 60),
      maneuverType: 'depart',
      modifier: 'straight',
      location: [origin.coords.lat, origin.coords.lng],
    },
    {
      instruction: `继续直行 ${formatDistanceZh(halfMeters)} 朝 ${dest.name.zh} 方向前进`,
      streetName: `${dest.name.zh} 周边道路`,
      distanceMeters: halfMeters,
      durationSec: Math.round((halfMeters / 80) * 60),
      maneuverType: 'continue',
      modifier: 'straight',
      location: [(origin.coords.lat + dest.coords.lat) / 2, (origin.coords.lng + dest.coords.lng) / 2],
    },
    {
      instruction: `抵达目的地 ${dest.name.zh}`,
      streetName: dest.name.zh,
      distanceMeters: 0,
      durationSec: 0,
      maneuverType: 'arrive',
      location: [dest.coords.lat, dest.coords.lng],
    },
  ];
}

function buildBilingualTransitDetails(
  origin: POI,
  dest: POI,
  isIntercity: boolean
): Record<'subway' | 'train_hsr' | 'bus' | 'light_rail' | 'special', TransitLineDetail> {
  const isKyotoDest = dest.city.includes('京都') || dest.name.en.toLowerCase().includes('kyoto');
  const isNaraDest = dest.city.includes('奈良') || dest.name.en.toLowerCase().includes('nara');

  if (isIntercity) {
    const destHubZh = isKyotoDest ? '京都河原町站' : isNaraDest ? '近铁奈良站' : `${dest.city}中央站`;
    const destHubEn = isKyotoDest ? 'Kyoto-Kawaramachi Station' : isNaraDest ? 'Kintetsu-Nara Station' : `${dest.city} Central Station`;

    return {
      subway: {
        lineNameZh: isNaraDest ? '近铁奈良线（快速急行）' : '阪急京都本线（特急）',
        lineNameEn: isNaraDest ? 'Kintetsu Nara Line (Rapid Express)' : 'Hankyu Kyoto Main Line (Limited Express)',
        trainNumber: isNaraDest ? '近铁快速急行 · 3833' : '阪急特急 · HK-01→HK-86',
        directionZh: `往 ${destHubZh} 方向`,
        directionEn: `Bound for ${destHubEn}`,
        boardStop: { nameZh: '大阪梅田站', nameEn: 'Osaka-Umeda Station', exitHint: '3楼中央改札口 / 3F Central Gate' },
        intermediateStops: isNaraDest
          ? [
              { nameZh: '鹤桥站', nameEn: 'Tsuruhashi Station' },
              { nameZh: '生驹站', nameEn: 'Ikoma Station' },
              { nameZh: '大和西大寺站', nameEn: 'Yamato-Saidaiji Station' },
              { nameZh: '新大宫站', nameEn: 'Shin-Omiya Station' },
            ]
          : [
              { nameZh: '十三站', nameEn: 'Juso Station' },
              { nameZh: '淡路站', nameEn: 'Awaji Station' },
              { nameZh: '茨木市站', nameEn: 'Ibaraki-shi Station' },
              { nameZh: '高槻市站', nameEn: 'Takatsuki-shi Station' },
              { nameZh: '长冈天神站', nameEn: 'Nagaoka-Tenjin Station' },
              { nameZh: '桂站', nameEn: 'Katsura Station' },
              { nameZh: '乌丸站', nameEn: 'Karasuma Station' },
            ],
        alightStop: { nameZh: destHubZh, nameEn: destHubEn, exitHint: '1B 出口（带直梯）/ Exit 1B (Elevator)' },
        totalStops: isNaraDest ? 5 : 8,
      },
      train_hsr: {
        lineNameZh: 'JR 京都线（新快速）',
        lineNameEn: 'JR Kyoto Line (Special Rapid Service)',
        trainNumber: 'JR 新快速 3452M · 8号站台',
        directionZh: '往 京都 / 野洲 方向',
        directionEn: 'Bound for Kyoto / Yasu',
        boardStop: { nameZh: 'JR 大阪站', nameEn: 'JR Osaka Station', exitHint: '中央北口 8号站台 / Track 8' },
        intermediateStops: [
          { nameZh: '新大阪站', nameEn: 'Shin-Osaka Station' },
          { nameZh: '高槻站', nameEn: 'Takatsuki Station' },
        ],
        alightStop: { nameZh: 'JR 京都站', nameEn: 'JR Kyoto Station', exitHint: '中央改札口 / Central Exit' },
        totalStops: 3,
      },
      bus: {
        lineNameZh: '关西城际高速巴士',
        lineNameEn: 'Kansai Highway Express Bus',
        trainNumber: '高速线 KE-102',
        directionZh: `往 ${dest.city}站前 方向`,
        directionEn: `Towards ${dest.city} Station`,
        boardStop: { nameZh: '大阪难波 OCAT 巴士总站', nameEn: 'Osaka Namba OCAT Terminal', exitHint: '2F 6号乘车口 / Gate 6' },
        intermediateStops: [
          { nameZh: '梅田赫比斯广场', nameEn: 'Herbis Osaka' },
          { nameZh: '名神高槻高速站', nameEn: 'Meishin Takatsuki' },
        ],
        alightStop: { nameZh: `${dest.city}八条口巴士站`, nameEn: `${dest.city} Hachijo Bus Terminal`, exitHint: '直达地面出口' },
        totalStops: 3,
      },
      light_rail: {
        lineNameZh: '京阪本线 + 岚电路面电车',
        lineNameEn: 'Keihan Main Line + Randen Tram',
        trainNumber: '京阪特急 KH-01 → 岚电 A1',
        directionZh: '往 三条 / 岚山 方向',
        directionEn: 'Towards Sanjo / Arashiyama',
        boardStop: { nameZh: '淀屋桥站', nameEn: 'Yodoyabashi Station', exitHint: '西改札口 / West Gate' },
        intermediateStops: [
          { nameZh: '京桥站', nameEn: 'Kyobashi Station' },
          { nameZh: '中书岛站', nameEn: 'Chushojima Station' },
          { nameZh: '丹波桥站', nameEn: 'Tambabashi Station' },
          { nameZh: '七条站', nameEn: 'Shichijo Station' },
        ],
        alightStop: { nameZh: '祇园四条站', nameEn: 'Gion-Shijo Station', exitHint: '6号出口 / Exit 6' },
        totalStops: 5,
      },
      special: {
        lineNameZh: 'JR 特急 HARUKA 关空特快',
        lineNameEn: 'JR Limited Express HARUKA',
        trainNumber: 'HARUKA 18号 · 指定席 4号车',
        directionZh: '往 京都 方向',
        directionEn: 'Bound for Kyoto',
        boardStop: { nameZh: '新大阪站', nameEn: 'Shin-Osaka Station', exitHint: '新干线换乘口 / Shinkansen Transfer' },
        intermediateStops: [{ nameZh: '高槻站（部分停靠）', nameEn: 'Takatsuki Station' }],
        alightStop: { nameZh: 'JR 京都站', nameEn: 'JR Kyoto Station', exitHint: '30号专属站台 / Platform 30' },
        totalStops: 2,
      },
    };
  }

  // 同城精细化双语轨道与公交详情
  const inKyoto = origin.city.includes('京都') || dest.city.includes('京都');
  return {
    subway: {
      lineNameZh: inKyoto ? '京都市营地铁 乌丸线' : '大阪 Metro 御堂筋线',
      lineNameEn: inKyoto ? 'Kyoto Subway Karasuma Line' : 'Osaka Metro Midosuji Line',
      trainNumber: inKyoto ? 'K11→K08 · 乌丸线' : 'M20→M16 · 御堂筋线',
      directionZh: inKyoto ? '往 国际会馆 方向' : '往 梅田 / 新大阪 方向',
      directionEn: inKyoto ? 'Bound for Kokusaikaikan' : 'Bound for Umeda / Shin-Osaka',
      boardStop: {
        nameZh: inKyoto ? '四条站' : '难波站',
        nameEn: inKyoto ? 'Shijo Station' : 'Namba Station',
        exitHint: inKyoto ? '北改札口 / North Gate' : '14号出口（带直梯）/ Exit 14',
      },
      intermediateStops: inKyoto
        ? [
            { nameZh: '乌丸御池站', nameEn: 'Karasuma Oike Station' },
            { nameZh: '丸太町站', nameEn: 'Marutamachi Station' },
          ]
        : [
            { nameZh: '心斋桥站', nameEn: 'Shinsaibashi Station' },
            { nameZh: '本町站', nameEn: 'Honmachi Station' },
            { nameZh: '淀屋桥站', nameEn: 'Yodoyabashi Station' },
          ],
      alightStop: {
        nameZh: `${dest.name.zh} 最近地铁站`,
        nameEn: `${dest.name.en} Metro Station`,
        exitHint: '3号出口步行约 3 分钟 / Exit 3',
      },
      totalStops: inKyoto ? 3 : 4,
    },
    train_hsr: {
      lineNameZh: inKyoto ? 'JR 嵯峨野线' : 'JR 大阪环状线',
      lineNameEn: inKyoto ? 'JR Sagano Line' : 'JR Osaka Loop Line',
      trainNumber: inKyoto ? 'JR 普通 229M' : 'JR 外环线 1420',
      directionZh: inKyoto ? '往 嵯峨岚山 / 园部 方向' : '往 大阪城公园 / 京桥 方向',
      directionEn: inKyoto ? 'Towards Saga-Arashiyama' : 'Clockwise via Osakajokoen',
      boardStop: {
        nameZh: inKyoto ? '京都站' : 'JR 难波 / 天王寺站',
        nameEn: inKyoto ? 'Kyoto Station' : 'JR Namba / Tennoji Station',
        exitHint: '32号站台 / Platform 32',
      },
      intermediateStops: inKyoto
        ? [
            { nameZh: '梅小路京都西站', nameEn: 'Umekoji-Kyotonishi Station' },
            { nameZh: '丹波口站', nameEn: 'Tambaguchi Station' },
            { nameZh: '二条站', nameEn: 'Nijo Station' },
          ]
        : [
            { nameZh: '鹤桥站', nameEn: 'Tsuruhashi Station' },
            { nameZh: '森之宫站', nameEn: 'Morinomiya Station' },
          ],
      alightStop: {
        nameZh: inKyoto ? '圆町 / 岚山站' : '大阪城公园站',
        nameEn: inKyoto ? 'Emmachi / Arashiyama Station' : 'Osakajokoen Station',
        exitHint: '南出口直梯 / South Elevator',
      },
      totalStops: inKyoto ? 4 : 3,
    },
    bus: {
      lineNameZh: inKyoto ? '京都市营巴士 207 路' : '大阪 City Bus 62 路',
      lineNameEn: inKyoto ? 'Kyoto City Bus No. 207' : 'Osaka City Bus Route 62',
      trainNumber: inKyoto ? '市营 207 路（环线）' : '市营 62 路',
      directionZh: `往 ${dest.name.zh} 方向`,
      directionEn: `Towards ${dest.name.en}`,
      boardStop: {
        nameZh: `${origin.name.zh} 巴士站`,
        nameEn: `${origin.name.en} Bus Stop`,
        exitHint: '后门上车 / Board Rear Door',
      },
      intermediateStops: inKyoto
        ? [
            { nameZh: '四条高仓站', nameEn: 'Shijo Takakura' },
            { nameZh: '四条河原町站', nameEn: 'Shijo Kawaramachi' },
            { nameZh: '祇园站', nameEn: 'Gion' },
            { nameZh: '东山安井站', nameEn: 'Higashiyama Yasui' },
          ]
        : [
            { nameZh: '道顿堀桥站', nameEn: 'Dotonboribashi' },
            { nameZh: '堺筋本町站', nameEn: 'Sakaisuji Honmachi' },
            { nameZh: '天满桥站', nameEn: 'Temmabashi' },
          ],
      alightStop: {
        nameZh: `${dest.name.zh} 前站`,
        nameEn: `${dest.name.en}-mae Bus Stop`,
        exitHint: '前门刷 IC 卡下车 / Tap Front Door',
      },
      totalStops: inKyoto ? 5 : 4,
    },
    light_rail: {
      lineNameZh: inKyoto ? '岚电（京福电铁岚山本线）' : '阪堺电车（上町线）',
      lineNameEn: inKyoto ? 'Randen Arashiyama Line' : 'Hankai Tramway Uemachi Line',
      trainNumber: inKyoto ? '岚电 A1→A13' : '阪堺 HN01→HN10',
      directionZh: inKyoto ? '往 岚山 方向' : '往 住吉大社 方向',
      directionEn: inKyoto ? 'Bound for Arashiyama' : 'Bound for Sumiyoshi-Taisha',
      boardStop: { nameZh: inKyoto ? '四条大宫站' : '天王寺站前', nameEn: inKyoto ? 'Shijo-Omiya' : 'Tennoji-Ekimae' },
      intermediateStops: inKyoto
        ? [
            { nameZh: '西院站', nameEn: 'Sai' },
            { nameZh: '太秦广隆寺站', nameEn: 'Uzumasa-Koryuji' },
            { nameZh: '帷子之辻站', nameEn: 'Katabiranotsuji' },
          ]
        : [
            { nameZh: '阿倍野站', nameEn: 'Abeno' },
            { nameZh: '松虫站', nameEn: 'Matsumushi' },
          ],
      alightStop: { nameZh: inKyoto ? '岚山站' : '住吉鸟居前站', nameEn: inKyoto ? 'Arashiyama' : 'Sumiyoshi-Toriimae' },
      totalStops: inKyoto ? 4 : 3,
    },
    special: {
      lineNameZh: inKyoto ? '京都观光双层巴士 SKY HOP' : '大阪水上巴士 Aqua-Liner',
      lineNameEn: inKyoto ? 'Kyoto Sky Hop Open-Top Bus' : 'Osaka Aqua-Liner River Cruise',
      trainNumber: inKyoto ? '观光红线 Red Loop' : '水巴 10:00 班次',
      directionZh: '全景环线游览',
      directionEn: 'Scenic Sightseeing Loop',
      boardStop: { nameZh: inKyoto ? '京都站乌丸口' : '大阪城港码头', nameEn: inKyoto ? 'Kyoto Station Karasuma' : 'Osaka Castle Pier' },
      intermediateStops: [{ nameZh: inKyoto ? '二条城前' : '八轩家滨码头', nameEn: inKyoto ? 'Nijo Castle' : 'Hachikenyahama Pier' }],
      alightStop: { nameZh: inKyoto ? '五条坂（清水寺）' : '淀屋桥港码头', nameEn: inKyoto ? 'Gojozaka' : 'Yodoyabashi Pier' },
      totalStops: 2,
    },
  };
}

export async function computeAllTransitOptions(
  origin: POI,
  dest: POI,
  departureTime: string,
  withLargeLuggage: boolean,
  currency: CurrencyCode = 'JPY'
): Promise<TransitOption[]> {
  const straightKm = Math.max(0.25, haversineKm(origin.coords, dest.coords));
  const roadKmEst = Number((straightKm * 1.28).toFixed(2));
  const isIntercity = straightKm >= 18;

  // 并行请求 OSRM 真实路网与逐向指引（steps=true）
  const [driveOsrm, walkOsrm, bikeOsrm] = await Promise.all([
    fetchOsrmProfile(origin.coords, dest.coords, 'driving'),
    straightKm <= 15 ? fetchOsrmProfile(origin.coords, dest.coords, 'foot') : Promise.resolve(null),
    straightKm <= 25 ? fetchOsrmProfile(origin.coords, dest.coords, 'cycling') : Promise.resolve(null),
  ]);

  const driveKm = driveOsrm?.distanceKm ?? roadKmEst;
  const driveMin = driveOsrm?.durationMin ?? Math.max(6, Math.round((driveKm / (isIntercity ? 52 : 24)) * 60));
  const walkKm = walkOsrm?.distanceKm ?? Number((straightKm * 1.22).toFixed(2));
  const walkMin = walkOsrm?.durationMin ?? Math.max(4, Math.round((walkKm / 4.5) * 60));
  const bikeKm = bikeOsrm?.distanceKm ?? walkKm;
  const bikeMin = bikeOsrm?.durationMin ?? Math.max(3, Math.round((bikeKm / 14) * 60));

  const taxiFareJpy = Math.round(500 + Math.max(0, driveKm - 1.3) * 340);
  const subwayFareJpy = isIntercity
    ? Math.round(580 + straightKm * 8)
    : Math.min(390, Math.max(190, Math.round(180 + straightKm * 22)));
  const busFareJpy = isIntercity ? Math.round(900 + straightKm * 12) : 230;
  const hsrFareJpy = isIntercity ? 1450 : 580;

  const lines = buildBilingualTransitDetails(origin, dest, isIntercity);
  const driveTurns = driveOsrm?.turnSteps?.length
    ? driveOsrm.turnSteps
    : buildFallbackTurnSteps(origin, dest, driveKm, '行驶');
  const walkTurns = walkOsrm?.turnSteps?.length
    ? walkOsrm.turnSteps
    : buildFallbackTurnSteps(origin, dest, walkKm, '步行');
  const bikeTurns = bikeOsrm?.turnSteps?.length
    ? bikeOsrm.turnSteps
    : buildFallbackTurnSteps(origin, dest, bikeKm, '骑行');

  const rawOptions: Omit<TransitOption, 'warnings'>[] = [
    {
      id: 'opt-subway',
      mode: 'subway',
      modeLabel: `${lines.subway.lineNameZh} (${lines.subway.lineNameEn})`,
      durationMin: Math.max(8, Math.round((straightKm / (isIntercity ? 38 : 26)) * 60) + 9),
      distanceKm: Number((straightKm * 1.15).toFixed(2)),
      walkDistanceMeters: 520,
      transfers: isIntercity ? 1 : straightKm > 5 ? 1 : 0,
      estimatedCost: { amount: subwayFareJpy, currency },
      frequencyMin: 6,
      nextDepartureText: '约 4 分钟后进站',
      firstDeparture: '05:25',
      lastDeparture: '23:45',
      hasElevatorAccess: true,
      minTransferBufferMin: isIntercity ? 6 : 8,
      polyline: driveOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0.004),
      lineDetail: lines.subway,
      turnSteps: [
        {
          instruction: `步行约 280 米前往 ${lines.subway.boardStop.nameZh} (${lines.subway.boardStop.nameEn})`,
          streetName: lines.subway.boardStop.nameZh,
          distanceMeters: 280,
          durationSec: 210,
          maneuverType: 'depart',
          location: [origin.coords.lat, origin.coords.lng],
        },
        {
          instruction: `乘坐 ${lines.subway.lineNameZh} (${lines.subway.lineNameEn})，${lines.subway.directionZh}，共 ${lines.subway.totalStops} 站`,
          streetName: `${lines.subway.lineNameZh} ${lines.subway.trainNumber ?? ''}`,
          distanceMeters: Math.round(straightKm * 1000),
          durationSec: Math.round((straightKm / 30) * 3600),
          maneuverType: 'continue',
          location: [(origin.coords.lat + dest.coords.lat) / 2, (origin.coords.lng + dest.coords.lng) / 2],
        },
        {
          instruction: `在 ${lines.subway.alightStop.nameZh} (${lines.subway.alightStop.nameEn}) 下车，从 ${lines.subway.alightStop.exitHint ?? '主出口'} 出站抵达 ${dest.name.zh}`,
          streetName: lines.subway.alightStop.nameZh,
          distanceMeters: 240,
          durationSec: 180,
          maneuverType: 'arrive',
          location: [dest.coords.lat, dest.coords.lng],
        },
      ],
      steps: [
        `步行 280m 至 ${lines.subway.boardStop.nameZh} (${lines.subway.boardStop.nameEn})`,
        `搭乘 ${lines.subway.lineNameZh} / ${lines.subway.lineNameEn}（${lines.subway.trainNumber}），共 ${lines.subway.totalStops} 站`,
        `${lines.subway.alightStop.nameZh} (${lines.subway.alightStop.nameEn}) 下车，${lines.subway.alightStop.exitHint ?? ''}`,
      ],
    },
    {
      id: 'opt-train-hsr',
      mode: 'train_hsr',
      modeLabel: `${lines.train_hsr.lineNameZh} (${lines.train_hsr.lineNameEn})`,
      durationMin: isIntercity
        ? Math.max(18, Math.round((straightKm / 65) * 60) + 8)
        : Math.max(9, Math.round((straightKm / 34) * 60) + 7),
      distanceKm: Number((straightKm * 1.12).toFixed(2)),
      walkDistanceMeters: 680,
      transfers: isIntercity ? 1 : 0,
      estimatedCost: { amount: isIntercity ? 580 : hsrFareJpy, currency },
      frequencyMin: 12,
      nextDepartureText: '约 8 分钟后发车',
      firstDeparture: '05:30',
      lastDeparture: '23:50',
      hasElevatorAccess: true,
      minTransferBufferMin: 4,
      polyline: interpolateLine(origin.coords, dest.coords, -0.006),
      lineDetail: lines.train_hsr,
      turnSteps: [
        {
          instruction: `前往 ${lines.train_hsr.boardStop.nameZh} (${lines.train_hsr.boardStop.nameEn})，${lines.train_hsr.boardStop.exitHint ?? ''}`,
          streetName: lines.train_hsr.boardStop.nameZh,
          distanceMeters: 350,
          durationSec: 260,
          maneuverType: 'depart',
          location: [origin.coords.lat, origin.coords.lng],
        },
        {
          instruction: `搭乘 ${lines.train_hsr.lineNameZh}（${lines.train_hsr.trainNumber}），${lines.train_hsr.directionZh}，共 ${lines.train_hsr.totalStops} 站`,
          streetName: lines.train_hsr.lineNameZh,
          distanceMeters: Math.round(straightKm * 1000),
          durationSec: Math.round((straightKm / 55) * 3600),
          maneuverType: 'continue',
          location: [(origin.coords.lat + dest.coords.lat) / 2, (origin.coords.lng + dest.coords.lng) / 2],
        },
        {
          instruction: `在 ${lines.train_hsr.alightStop.nameZh} (${lines.train_hsr.alightStop.nameEn}) 下车，前往 ${dest.name.zh}`,
          streetName: lines.train_hsr.alightStop.nameZh,
          distanceMeters: 330,
          durationSec: 240,
          maneuverType: 'arrive',
          location: [dest.coords.lat, dest.coords.lng],
        },
      ],
      steps: [
        `前往 ${lines.train_hsr.boardStop.nameZh} (${lines.train_hsr.boardStop.nameEn})`,
        `搭乘 ${lines.train_hsr.lineNameZh}（${lines.train_hsr.trainNumber}），共 ${lines.train_hsr.totalStops} 站`,
        `${lines.train_hsr.alightStop.nameZh} (${lines.train_hsr.alightStop.nameEn}) 出站步行至 ${dest.name.zh}`,
      ],
    },
    {
      id: 'opt-bus',
      mode: 'bus',
      modeLabel: `${lines.bus.lineNameZh} (${lines.bus.lineNameEn})`,
      durationMin: Math.max(12, Math.round(driveMin * 1.35) + 6),
      distanceKm: driveKm,
      walkDistanceMeters: 260,
      transfers: 0,
      estimatedCost: { amount: busFareJpy, currency },
      frequencyMin: 10,
      nextDepartureText: '约 7 分钟后到站',
      firstDeparture: '06:00',
      lastDeparture: '22:30',
      hasElevatorAccess: false,
      polyline: driveOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0.002),
      lineDetail: lines.bus,
      turnSteps: driveTurns,
      steps: [
        `步行至 ${lines.bus.boardStop.nameZh} (${lines.bus.boardStop.nameEn})`,
        `乘坐 ${lines.bus.lineNameZh}（${lines.bus.trainNumber}），共 ${lines.bus.totalStops} 站，后门上车前门刷卡`,
        `在 ${lines.bus.alightStop.nameZh} (${lines.bus.alightStop.nameEn}) 下车直达门口`,
      ],
    },
    {
      id: 'opt-light-rail',
      mode: 'light_rail',
      modeLabel: `${lines.light_rail.lineNameZh} (${lines.light_rail.lineNameEn})`,
      durationMin: Math.max(14, Math.round((straightKm / 18) * 60) + 10),
      distanceKm: Number((straightKm * 1.2).toFixed(2)),
      walkDistanceMeters: 420,
      transfers: 1,
      estimatedCost: { amount: 250, currency },
      frequencyMin: 12,
      nextDepartureText: '约 9 分钟后发车',
      firstDeparture: '06:10',
      lastDeparture: '23:10',
      hasElevatorAccess: false,
      minTransferBufferMin: 7,
      polyline: interpolateLine(origin.coords, dest.coords, 0.008),
      lineDetail: lines.light_rail,
      turnSteps: walkTurns,
      steps: [
        `步行至 ${lines.light_rail.boardStop.nameZh} (${lines.light_rail.boardStop.nameEn})`,
        `乘坐 ${lines.light_rail.lineNameZh}（${lines.light_rail.trainNumber}），共 ${lines.light_rail.totalStops} 站`,
        `${lines.light_rail.alightStop.nameZh} (${lines.light_rail.alightStop.nameEn}) 下车步行抵达 ${dest.name.zh}`,
      ],
    },
    {
      id: 'opt-special',
      mode: 'special',
      modeLabel: `${lines.special.lineNameZh} (${lines.special.lineNameEn})`,
      durationMin: Math.max(18, Math.round((straightKm / 24) * 60) + 12),
      distanceKm: Number((straightKm * 1.25).toFixed(2)),
      walkDistanceMeters: 480,
      transfers: 0,
      estimatedCost: { amount: isIntercity ? 1450 : 1200, currency },
      frequencyMin: 30,
      nextDepartureText: '每 30 分钟一班',
      firstDeparture: '09:00',
      lastDeparture: '19:30',
      hasElevatorAccess: true,
      polyline: interpolateLine(origin.coords, dest.coords, -0.01),
      lineDetail: lines.special,
      turnSteps: driveTurns,
      steps: [
        `前往 ${lines.special.boardStop.nameZh} (${lines.special.boardStop.nameEn})`,
        `搭乘 ${lines.special.lineNameZh}（${lines.special.trainNumber}），全景视窗观光`,
        `抵达 ${lines.special.alightStop.nameZh} (${lines.special.alightStop.nameEn}) 前往 ${dest.name.zh}`,
      ],
    },
    {
      id: 'opt-taxi',
      mode: 'taxi_drive',
      modeLabel: '打车 / 自驾（OSRM 真实路网）',
      durationMin: driveMin,
      distanceKm: driveKm,
      walkDistanceMeters: 30,
      transfers: 0,
      estimatedCost: { amount: taxiFareJpy, currency },
      frequencyMin: 3,
      nextDepartureText: '约 3 分钟接驾',
      firstDeparture: '00:00',
      lastDeparture: '23:59',
      hasElevatorAccess: true,
      polyline: driveOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0),
      turnSteps: driveTurns,
      steps: driveTurns.map((t) => t.instruction),
    },
    {
      id: 'opt-bike',
      mode: 'bike',
      modeLabel: '骑行 / 共享电单车（OSRM 骑行路网）',
      durationMin: bikeMin,
      distanceKm: bikeKm,
      walkDistanceMeters: 50,
      transfers: 0,
      estimatedCost: { amount: Math.min(800, Math.max(200, Math.round(bikeMin * 18))), currency },
      firstDeparture: '00:00',
      lastDeparture: '23:59',
      hasElevatorAccess: false,
      polyline: bikeOsrm?.polyline ?? walkOsrm?.polyline ?? driveOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0),
      turnSteps: bikeTurns,
      steps: bikeTurns.map((t) => t.instruction),
    },
    {
      id: 'opt-walk',
      mode: 'walk',
      modeLabel: '全程步行（OSRM 步行路网）',
      durationMin: walkMin,
      distanceKm: walkKm,
      walkDistanceMeters: Math.round(walkKm * 1000),
      transfers: 0,
      estimatedCost: { amount: 0, currency },
      firstDeparture: '00:00',
      lastDeparture: '23:59',
      hasElevatorAccess: true,
      polyline: walkOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0),
      turnSteps: walkTurns,
      steps: walkTurns.map((t) => t.instruction),
    },
  ];

  return rawOptions.map((opt) => ({
    ...opt,
    warnings: validateTransitOption(opt, departureTime, withLargeLuggage),
  }));
}
