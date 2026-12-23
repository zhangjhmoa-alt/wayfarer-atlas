import type { GeoPoint, POI, TransitLineDetail, TransitOption, TransitStop } from '../types';
import { SHANGHAI_RAIL_GRAPH, type CityRailGraph, type RailLineDef, type RailStationNode } from '../data/transitGraphs/shanghaiGraph';
import { KL_RAIL_GRAPH } from '../data/transitGraphs/klGraph';
import { KYOTO_RAIL_GRAPH, OSAKA_RAIL_GRAPH } from '../data/transitGraphs/japanGraph';

const ALL_GRAPHS: CityRailGraph[] = [
  SHANGHAI_RAIL_GRAPH,
  KL_RAIL_GRAPH,
  OSAKA_RAIL_GRAPH,
  KYOTO_RAIL_GRAPH,
];

function distKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function isInGraphBounds(p: GeoPoint, g: CityRailGraph): boolean {
  return (
    p.lat >= g.bounds.minLat &&
    p.lat <= g.bounds.maxLat &&
    p.lng >= g.bounds.minLng &&
    p.lng <= g.bounds.maxLng
  );
}

function findNearestStation(
  p: GeoPoint,
  graph: CityRailGraph
): { station: RailStationNode; distanceKm: number } | null {
  let best: RailStationNode | null = null;
  let bestDist = Infinity;
  for (const st of Object.values(graph.stations)) {
    const d = distKm(p, { lat: st.lat, lng: st.lng });
    if (d < bestDist) {
      bestDist = d;
      best = st;
    }
  }
  return best ? { station: best, distanceKm: bestDist } : null;
}

interface Edge {
  to: string;
  line: RailLineDef;
  costMin: number;
}

/** Layer 1：基于真实城市轨交拓扑图的 Dijkstra 最短换乘寻路 */
export function findLayer1RailOption(
  origin: POI,
  dest: POI,
  departureTime: string
): Omit<TransitOption, 'warnings'> | null {
  const graph = ALL_GRAPHS.find(
    (g) => isInGraphBounds(origin.coords, g) && isInGraphBounds(dest.coords, g)
  );
  if (!graph) return null;

  const nearStart = findNearestStation(origin.coords, graph);
  const nearEnd = findNearestStation(dest.coords, graph);
  if (!nearStart || !nearEnd) return null;
  if (nearStart.station.id === nearEnd.station.id) return null;
  // 若任一端距最近地铁站超过 4km，改走地面交通或 Layer 2
  if (nearStart.distanceKm > 4 || nearEnd.distanceKm > 4) return null;

  // 构建邻接表
  const adj = new Map<string, Edge[]>();
  for (const line of graph.lines) {
    for (let i = 0; i < line.stations.length - 1; i++) {
      const u = line.stations[i];
      const v = line.stations[i + 1];
      if (!adj.has(u)) adj.set(u, []);
      if (!adj.has(v)) adj.set(v, []);
      adj.get(u)!.push({ to: v, line, costMin: line.avgMinPerStop });
      adj.get(v)!.push({ to: u, line, costMin: line.avgMinPerStop });
    }
  }

  // Dijkstra（状态为 stationId|lineId，换乘加罚 6 分钟）
  interface State {
    key: string;
    stationId: string;
    lineId: string;
    cost: number;
  }

  const distMap = new Map<string, number>();
  const prevMap = new Map<string, { prevKey: string; edge: Edge; fromStation: string }>();
  const queue: State[] = [];

  for (const lId of nearStart.station.lines) {
    const k = `${nearStart.station.id}|${lId}`;
    distMap.set(k, 0);
    queue.push({ key: k, stationId: nearStart.station.id, lineId: lId, cost: 0 });
  }

  let bestEndKey: string | null = null;
  let bestEndCost = Infinity;

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift()!;
    if (cur.cost > (distMap.get(cur.key) ?? Infinity)) continue;
    if (cur.stationId === nearEnd.station.id && cur.cost < bestEndCost) {
      bestEndCost = cur.cost;
      bestEndKey = cur.key;
    }

    const edges = adj.get(cur.stationId) ?? [];
    for (const edge of edges) {
      const transferPenalty = edge.line.id === cur.lineId ? 0 : 6;
      const nextCost = cur.cost + edge.costMin + transferPenalty;
      const nextKey = `${edge.to}|${edge.line.id}`;
      if (nextCost < (distMap.get(nextKey) ?? Infinity)) {
        distMap.set(nextKey, nextCost);
        prevMap.set(nextKey, { prevKey: cur.key, edge, fromStation: cur.stationId });
        queue.push({ key: nextKey, stationId: edge.to, lineId: edge.line.id, cost: nextCost });
      }
    }
  }

  if (!bestEndKey) return null;

  // 回溯路径
  const pathEdges: Array<{ from: string; to: string; line: RailLineDef }> = [];
  let cursor = bestEndKey;
  while (prevMap.has(cursor)) {
    const step = prevMap.get(cursor)!;
    pathEdges.unshift({ from: step.fromStation, to: step.edge.to, line: step.edge.line });
    cursor = step.prevKey;
  }
  if (pathEdges.length === 0) return null;

  const usedLines: RailLineDef[] = [];
  const transferStations: string[] = [];
  const stationIds: string[] = [pathEdges[0].from];

  for (const e of pathEdges) {
    if (usedLines.length === 0 || usedLines[usedLines.length - 1].id !== e.line.id) {
      if (usedLines.length > 0) {
        transferStations.push(graph.stations[e.from].nameZh);
      }
      usedLines.push(e.line);
    }
    stationIds.push(e.to);
  }

  const walkStartM = Math.max(80, Math.round(nearStart.distanceKm * 1000 * 1.18));
  const walkEndM = Math.max(80, Math.round(nearEnd.distanceKm * 1000 * 1.18));
  const walkTotalM = walkStartM + walkEndM;
  const walkMin = Math.round(walkTotalM / 75);
  const totalDurationMin = Math.max(8, Math.round(bestEndCost + walkMin + 4));
  const straightKm = distKm(origin.coords, dest.coords);
  const fare = graph.fareFormula(straightKm, pathEdges.length);

  const [depH] = departureTime.split(':').map(Number);
  const isPeak = (depH >= 7 && depH <= 9) || (depH >= 17 && depH <= 19);
  const firstLine = usedLines[0];
  const headwayText = isPeak
    ? `高峰约 ${firstLine.peakHeadwayMin}/班`
    : `平峰约 ${firstLine.offPeakHeadwayMin}/班`;

  const boardNode = graph.stations[stationIds[0]];
  const alightNode = graph.stations[stationIds[stationIds.length - 1]];
  const intermediateStops: TransitStop[] = stationIds.slice(1, -1).map((id) => {
    const st = graph.stations[id];
    const isTransfer = transferStations.includes(st.nameZh);
    return {
      nameZh: isTransfer ? `${st.nameZh}（站内换乘）` : st.nameZh,
      nameEn: isTransfer ? `${st.nameEn} (Transfer)` : st.nameEn,
    };
  });

  const lineNameZh = usedLines.map((l) => l.nameZh).join(' → ');
  const lineNameEn = usedLines.map((l) => l.nameEn).join(' → ');

  const polyline: [number, number][] = [
    [origin.coords.lat, origin.coords.lng],
    ...stationIds.map((id) => [graph.stations[id].lat, graph.stations[id].lng] as [number, number]),
    [dest.coords.lat, dest.coords.lng],
  ];

  const lineDetail: TransitLineDetail = {
    lineNameZh,
    lineNameEn,
    lineColor: firstLine.color,
    directionZh: `往 ${alightNode.nameZh} 方向`,
    directionEn: `Towards ${alightNode.nameEn}`,
    boardStop: {
      nameZh: boardNode.nameZh,
      nameEn: boardNode.nameEn,
      exitHint: boardNode.exitHint,
    },
    alightStop: {
      nameZh: alightNode.nameZh,
      nameEn: alightNode.nameEn,
      exitHint: alightNode.exitHint,
    },
    intermediateStops,
    totalStops: pathEdges.length,
    transferStation: transferStations.join(' / ') || undefined,
    headwayText,
  };

  const isChina = graph.cityKey === 'shanghai';
  const officialQueryUrl = isChina
    ? `https://uri.amap.com/navigation?from=${origin.coords.lng},${origin.coords.lat},${encodeURIComponent(origin.name.zh)}&to=${dest.coords.lng},${dest.coords.lat},${encodeURIComponent(dest.name.zh)}&mode=bus&coordinate=wgs84&callnative=1`
    : `https://www.google.com/maps/dir/?api=1&origin=${origin.coords.lat},${origin.coords.lng}&destination=${dest.coords.lat},${dest.coords.lng}&travelmode=transit`;

  return {
    id: 'opt-subway-graph',
    mode: 'subway',
    modeLabel: `${lineNameZh}（${pathEdges.length} 站）`,
    durationMin: totalDurationMin,
    distanceKm: Number((straightKm * 1.16).toFixed(2)),
    walkDistanceMeters: walkTotalM,
    transfers: Math.max(0, usedLines.length - 1),
    estimatedCost: { amount: fare, currency: graph.currency },
    frequencyMin: isPeak ? 3 : 6,
    nextDepartureText: `${headwayText} · ${graph.fareNote}`,
    firstDeparture: firstLine.firstTrain,
    lastDeparture: firstLine.lastTrain,
    hasElevatorAccess: true,
    minTransferBufferMin: usedLines.length > 1 ? 6 : undefined,
    polyline,
    lineDetail,
    credibility: 'official',
    sourceLabel: '官方轨交拓扑 + 实路接驳',
    updatedAt: '2026-04 核验',
    officialQueryUrl,
    steps: [
      `从 ${origin.name.zh} 步行约 ${walkStartM} 米至 ${boardNode.nameZh}`,
      `搭乘 ${lineNameZh}（共 ${pathEdges.length} 站${transferStations.length ? `，于 ${transferStations.join('、')} 换乘` : '，直达免换乘'}）`,
      `在 ${alightNode.nameZh} 下车，${alightNode.exitHint ? `${alightNode.exitHint}，` : ''}步行约 ${walkEndM} 米抵达 ${dest.name.zh}`,
    ],
    turnSteps: [
      {
        instruction: `步行约 ${walkStartM} 米前往 ${boardNode.nameZh}`,
        streetName: boardNode.nameZh,
        distanceMeters: walkStartM,
        durationSec: Math.round((walkStartM / 75) * 60),
        maneuverType: 'depart',
        location: [origin.coords.lat, origin.coords.lng],
      },
      {
        instruction: `乘 ${lineNameZh} 共 ${pathEdges.length} 站至 ${alightNode.nameZh}`,
        streetName: lineNameZh,
        distanceMeters: Math.round(straightKm * 1000),
        durationSec: Math.round(bestEndCost * 60),
        maneuverType: 'continue',
        location: [boardNode.lat, boardNode.lng],
      },
      {
        instruction: `${alightNode.nameZh} 出站步行约 ${walkEndM} 米至 ${dest.name.zh}`,
        streetName: alightNode.nameZh,
        distanceMeters: walkEndM,
        durationSec: Math.round((walkEndM / 75) * 60),
        maneuverType: 'arrive',
        location: [dest.coords.lat, dest.coords.lng],
      },
    ],
  };
}

/** Layer 2：免费 OpenStreetMap Overpass 实时查询任意城市起终点周边 800m 真实公交/轨交站点 */
export async function fetchLayer2OverpassTransitStops(
  origin: GeoPoint,
  dest: GeoPoint
): Promise<{
  originStopName?: string;
  destStopName?: string;
  routeRefs: string[];
} | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const query = `[out:json][timeout:6];
(
  node["railway"~"station|subway_entrance|tram_stop"]["name"](around:800,${origin.lat},${origin.lng});
  node["highway"="bus_stop"]["name"](around:500,${origin.lat},${origin.lng});
  node["railway"~"station|subway_entrance|tram_stop"]["name"](around:800,${dest.lat},${dest.lng});
  node["highway"="bus_stop"]["name"](around:500,${dest.lat},${dest.lng});
);
out body 16;`;

    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      elements?: Array<{ lat?: number; lon?: number; tags?: Record<string, string> }>;
    };
    const elements = data.elements ?? [];
    if (!elements.length) return null;

    let originStopName: string | undefined;
    let bestO = Infinity;
    let destStopName: string | undefined;
    let bestD = Infinity;
    const refs = new Set<string>();

    for (const el of elements) {
      if (!el.lat || !el.lon || !el.tags?.name) continue;
      const name = el.tags['name:zh'] || el.tags.name;
      if (el.tags.route_ref) {
        el.tags.route_ref.split(';').forEach((r) => refs.add(r.trim()));
      }
      const dO = distKm(origin, { lat: el.lat, lng: el.lon });
      if (dO < bestO) {
        bestO = dO;
        originStopName = name;
      }
      const dD = distKm(dest, { lat: el.lat, lng: el.lon });
      if (dD < bestD) {
        bestD = dD;
        destStopName = name;
      }
    }

    return {
      originStopName,
      destStopName,
      routeRefs: Array.from(refs).slice(0, 6),
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}
