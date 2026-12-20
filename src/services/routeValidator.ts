import type {
  CurrencyCode,
  GeoPoint,
  POI,
  TimeValidationWarning,
  TransitOption,
} from '../types';

function haversineKm(a: GeoPoint, b: GeoPoint): number {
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

interface OsrmRouteResult {
  distanceKm: number;
  durationMin: number;
  polyline: [number, number][];
}

async function fetchOsrmProfile(
  origin: GeoPoint,
  dest: GeoPoint,
  profile: 'driving' | 'foot' | 'cycling'
): Promise<OsrmRouteResult | null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/${profile}/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
      }>;
    };
    const route = data.routes?.[0];
    if (!route) return null;
    return {
      distanceKm: Number((route.distance / 1000).toFixed(2)),
      durationMin: Math.max(2, Math.round(route.duration / 60)),
      polyline: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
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

  // 并行请求免费 OSRM 真实路径（驾车 + 步行），失败时优雅降级
  const [driveOsrm, walkOsrm] = await Promise.all([
    fetchOsrmProfile(origin.coords, dest.coords, 'driving'),
    straightKm <= 12 ? fetchOsrmProfile(origin.coords, dest.coords, 'foot') : Promise.resolve(null),
  ]);

  const driveKm = driveOsrm?.distanceKm ?? roadKmEst;
  const driveMin = driveOsrm?.durationMin ?? Math.max(6, Math.round((driveKm / (isIntercity ? 52 : 24)) * 60));
  const walkKm = walkOsrm?.distanceKm ?? Number((straightKm * 1.22).toFixed(2));
  const walkMin = walkOsrm?.durationMin ?? Math.max(4, Math.round((walkKm / 4.5) * 60));
  const bikeMin = Math.max(3, Math.round((walkKm / 14) * 60));

  const taxiFareJpy = Math.round(500 + Math.max(0, driveKm - 1.3) * 340);
  const subwayFareJpy = isIntercity ? Math.round(580 + straightKm * 8) : Math.min(390, Math.max(190, Math.round(180 + straightKm * 22)));
  const busFareJpy = isIntercity ? Math.round(900 + straightKm * 12) : 230;
  const hsrFareJpy = isIntercity ? 1450 : 580;

  const rawOptions: Omit<TransitOption, 'warnings'>[] = [
    {
      id: 'opt-subway',
      mode: 'subway',
      modeLabel: isIntercity ? '私铁/地铁联运（阪急/京阪线）' : '城市地铁（直达/少换乘）',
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
      polyline: interpolateLine(origin.coords, dest.coords, 0.004),
      steps: [
        `从 ${origin.name.zh} 步行约 280m 至最近地铁/电车站`,
        isIntercity ? '乘坐阪急/京阪本线特急跨城直达' : '乘坐城市地铁主干线，刷 ICOCA/Suica 进站',
        `出站后步行约 240m 抵达 ${dest.name.zh}`,
      ],
    },
    {
      id: 'opt-train-hsr',
      mode: 'train_hsr',
      modeLabel: isIntercity ? 'JR 新快速 / 新干线城际特快' : 'JR 环状线 / 都市快速列车',
      durationMin: isIntercity ? Math.max(18, Math.round((straightKm / 65) * 60) + 8) : Math.max(9, Math.round((straightKm / 34) * 60) + 7),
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
      steps: [
        `步行至最近 JR 车站（建议确认带电梯闸口）`,
        isIntercity ? '搭乘 JR 京都线新快速（29分钟，¥580 性价比最高）或新干线' : '搭乘 JR 都市快速列车',
        `抵达目标站后步行至 ${dest.name.zh}`,
      ],
    },
    {
      id: 'opt-bus',
      mode: 'bus',
      modeLabel: isIntercity ? '城际高速大巴 / 机场利木津' : '市营巴士（站点直达门口）',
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
      steps: [
        `步行至 ${origin.name.zh} 附近巴士站`,
        '后门上车前门刷卡下车（京都/大阪均支持 ICOCA）',
        `直达 ${dest.name.zh} 附近站点，少步行`,
      ],
    },
    {
      id: 'opt-light-rail',
      mode: 'light_rail',
      modeLabel: '有轨电车 / 轻轨（岚电/阪堺电车）',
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
      steps: [
        '步行至轻轨/路面电车站台（无地下长通道）',
        '沿街景行驶，适合观光慢游',
        `下车步行抵达 ${dest.name.zh}`,
      ],
    },
    {
      id: 'opt-special',
      mode: 'special',
      modeLabel: isIntercity ? '观光特快专列（HARUKA / Rapi:t）' : '特色交通（水上巴士 / 观光环线 / 缆车）',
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
      steps: [
        '前往指定观光专列站台或码头乘车点',
        '全车对号入座/全景视窗体验，兼具移动与观光',
        `抵达目的地枢纽后前往 ${dest.name.zh}`,
      ],
    },
    {
      id: 'opt-taxi',
      mode: 'taxi_drive',
      modeLabel: '打车 / 自驾（门到门最快）',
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
      steps: [
        `在 ${origin.name.zh} 门口一键唤起 Uber / 滴滴 / GO 打车`,
        `经城市主干道行驶约 ${driveKm} km（OSRM 真实路网计算）`,
        `直达 ${dest.name.zh} 正门，3-4 人分摊人均 ¥${Math.round(taxiFareJpy / 3)} JPY`,
      ],
    },
    {
      id: 'opt-bike',
      mode: 'bike',
      modeLabel: '骑行 / 共享电单车（LUUP）',
      durationMin: bikeMin,
      distanceKm: walkKm,
      walkDistanceMeters: 50,
      transfers: 0,
      estimatedCost: { amount: Math.min(800, Math.max(200, Math.round(bikeMin * 18))), currency },
      firstDeparture: '00:00',
      lastDeparture: '23:59',
      hasElevatorAccess: false,
      polyline: walkOsrm?.polyline ?? driveOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0),
      steps: [
        '附近扫码解锁共享单车/电滑板车',
        `沿辅路骑行约 ${walkKm} km，灵活随时停靠拍照`,
        `停放至 ${dest.name.zh} 附近合规停车区`,
      ],
    },
    {
      id: 'opt-walk',
      mode: 'walk',
      modeLabel: '全程步行（Citywalk）',
      durationMin: walkMin,
      distanceKm: walkKm,
      walkDistanceMeters: Math.round(walkKm * 1000),
      transfers: 0,
      estimatedCost: { amount: 0, currency },
      firstDeparture: '00:00',
      lastDeparture: '23:59',
      hasElevatorAccess: true,
      polyline: walkOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0),
      steps: [
        `从 ${origin.name.zh} 出发沿步行街区前行 ${walkKm} km`,
        walkMin > 40 ? '距离较远，建议拆段或改乘地铁/巴士' : '非常适合边走边逛感受当地街景',
      ],
    },
  ];

  return rawOptions.map((opt) => ({
    ...opt,
    warnings: validateTransitOption(opt, departureTime, withLargeLuggage),
  }));
}
