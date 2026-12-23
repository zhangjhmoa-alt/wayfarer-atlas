import type { GeoPoint, MultiLangName } from '../types';

const enc = (v: string | number) => encodeURIComponent(String(v));

export interface DeepLinkItem {
  id: string;
  label: string;
  url: string;
  badge?: string;
  accent?: string;
}

/** 所有外链强制携带已编码查询词/坐标/日期，严禁跳转空白首页 */
export function buildPlaceSearchLinks(name: MultiLangName, city: string, coords?: GeoPoint): DeepLinkItem[] {
  const kwZh = `${city} ${name.zh}`.trim();
  const kwEn = `${name.en} ${city}`.trim();
  return [
    {
      id: 'xhs',
      label: '小红书实评攻略',
      url: `https://www.xiaohongshu.com/search_result?keyword=${enc(kwZh)}`,
      badge: '避雷/图文',
    },
    {
      id: 'dianping',
      label: '大众点评',
      url: `https://www.dianping.com/search/keyword/0/0_${enc(kwZh)}`,
      badge: '评分/团购',
    },
    {
      id: 'amap_search',
      label: '高德地图查实时',
      url: `https://uri.amap.com/search?keyword=${enc(kwZh)}&callnative=1`,
      badge: '国内精准',
    },
    {
      id: 'google_maps_search',
      label: 'Google Maps',
      url: coords
        ? `https://www.google.com/maps/search/?api=1&query=${enc(kwEn)}&query_place_id=`
        : `https://www.google.com/maps/search/?api=1&query=${enc(kwEn)}`,
      badge: '海外实时',
    },
  ];
}

export function buildNavigationLinks(
  start: GeoPoint,
  end: GeoPoint,
  startName: string,
  endName: string,
  mode: 'driving' | 'walking' | 'transit' | 'bicycling' = 'transit'
): DeepLinkItem[] {
  const appleDirFlg = mode === 'walking' ? 'w' : mode === 'driving' ? 'd' : 'r';
  const amapMode = mode === 'walking' ? 'walk' : mode === 'driving' ? 'car' : 'bus';

  return [
    {
      id: 'google_maps',
      label: 'Google Maps 实时公交/导航',
      url: `https://www.google.com/maps/dir/?api=1&origin=${start.lat},${start.lng}&destination=${end.lat},${end.lng}&travelmode=${mode}`,
      badge: '全球实时班次',
    },
    {
      id: 'amap',
      label: '高德地图（WGS84直达）',
      url: `https://uri.amap.com/navigation?from=${start.lng},${start.lat},${enc(startName)}&to=${end.lng},${end.lat},${enc(endName)}&mode=${amapMode}&coordinate=wgs84&callnative=1`,
      badge: '国内实时到站',
    },
    {
      id: 'apple_maps',
      label: 'Apple Maps 导航',
      url: `https://maps.apple.com/?saddr=${start.lat},${start.lng}&daddr=${end.lat},${end.lng}&dirflg=${appleDirFlg}`,
      badge: 'iOS 原生',
    },
  ];
}

export function buildRideHailingLinks(
  start: GeoPoint,
  end: GeoPoint,
  endName: MultiLangName
): DeepLinkItem[] {
  return [
    {
      id: 'uber',
      label: 'Uber',
      url: `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${start.lat}&pickup[longitude]=${start.lng}&dropoff[latitude]=${end.lat}&dropoff[longitude]=${end.lng}&dropoff[nickname]=${enc(endName.en)}`,
      badge: '全球通用',
    },
    {
      id: 'grab',
      label: 'Grab 叫车（东南亚）',
      url: `https://www.google.com/maps/dir/?api=1&origin=${start.lat},${start.lng}&destination=${end.lat},${end.lng}&travelmode=driving`,
      badge: '马/新/泰首选',
    },
    {
      id: 'amap_taxi',
      label: '高德打车比价',
      url: `https://uri.amap.com/navigation?from=${start.lng},${start.lat},Origin&to=${end.lng},${end.lat},${enc(endName.zh)}&mode=car&coordinate=wgs84&callnative=1`,
      badge: '国内聚合',
    },
    {
      id: 'didi',
      label: '滴滴出行',
      url: `https://common.diditaxi.com.cn/general/webEntry?tolat=${end.lat}&tolng=${end.lng}&toname=${enc(endName.zh)}`,
      badge: '中国/日本合作',
    },
    {
      id: 'lyft',
      label: 'Lyft',
      url: `https://lyft.com/ride?id=lyft&pickup[latitude]=${start.lat}&pickup[longitude]=${start.lng}&destination[latitude]=${end.lat}&destination[longitude]=${end.lng}`,
      badge: '北美',
    },
  ];
}

export function buildIntercityLinks(
  originEn: string,
  destEn: string,
  date: string
): DeepLinkItem[] {
  return [
    {
      id: 'trip',
      label: 'Trip.com / 携程铁路',
      url: `https://www.trip.com/trains/list?departurestation=${enc(originEn)}&arrivalstation=${enc(destEn)}&departdate=${enc(date)}`,
      badge: '中文直购',
    },
    {
      id: 'google_flights',
      label: 'Google Flights 机票',
      url: `https://www.google.com/travel/flights?q=${enc(`Flights from ${originEn} to ${destEn} on ${date}`)}`,
      badge: '机票日历',
    },
    {
      id: 'rome2rio',
      label: 'Rome2Rio 全方式比价',
      url: `https://www.rome2rio.com/map/${enc(originEn)}/${enc(destEn)}`,
      badge: '跨城方案',
    },
    {
      id: 'omio',
      label: 'Omio 欧美铁路大巴',
      url: `https://www.omio.com/search?departure=${enc(originEn)}&arrival=${enc(destEn)}&date=${enc(date)}`,
      badge: '欧洲/北美',
    },
    {
      id: 'raileurope',
      label: 'Rail Europe 欧铁',
      url: `https://www.raileurope.com/en/search?origin=${enc(originEn)}&destination=${enc(destEn)}&date=${enc(date)}`,
      badge: '欧铁通票',
    },
    {
      id: '12306',
      label: '12306 / 携程查国内高铁',
      url: `https://www.trip.com/trains/list?departurestation=${enc(originEn)}&arrivalstation=${enc(destEn)}&departdate=${enc(date)}`,
      badge: '带站名日期',
    },
  ];
}

export function buildAttractionTicketLinks(name: MultiLangName, officialUrl?: string): DeepLinkItem[] {
  const list: DeepLinkItem[] = [];
  if (officialUrl) {
    list.push({ id: 'official', label: '官方网站预约', url: officialUrl, badge: '官方原价' });
  }
  list.push(
    {
      id: 'klook',
      label: 'Klook 客路门票',
      url: `https://www.klook.com/zh-CN/search/result/?query=${enc(name.zh || name.en)}`,
      badge: '扫码免排队',
    },
    {
      id: 'ctrip',
      label: '携程门票搜索',
      url: `https://you.ctrip.com/globalsearch/?keyword=${enc(name.zh)}`,
      badge: '支付宝直付',
    },
    {
      id: 'kkday',
      label: 'KKday 门票',
      url: `https://www.kkday.com/zh-cn/product/productlist?keyword=${enc(name.zh)}`,
      badge: '中文套餐',
    },
    {
      id: 'xhs',
      label: '小红书购票攻略',
      url: `https://www.xiaohongshu.com/search_result?keyword=${enc(`${name.zh} 门票 预约`)}`,
      badge: '最新实测',
    }
  );
  return list;
}

export function buildFoodLinks(name: MultiLangName, city: string, reservationUrl?: string): DeepLinkItem[] {
  const list: DeepLinkItem[] = [];
  if (reservationUrl) {
    list.push({ id: 'reserve', label: '官方在线预约', url: reservationUrl, badge: '免排队' });
  }
  const kwZh = `${city} ${name.zh}`.trim();
  list.push(
    {
      id: 'xhs',
      label: '小红书实评',
      url: `https://www.xiaohongshu.com/search_result?keyword=${enc(kwZh)}`,
      badge: '避雷/必点',
    },
    {
      id: 'dianping',
      label: '大众点评',
      url: `https://www.dianping.com/search/keyword/0/0_${enc(kwZh)}`,
      badge: '团购/排号',
    },
    {
      id: 'google_maps',
      label: 'Google 实时评分与营业状态',
      url: `https://www.google.com/maps/search/?api=1&query=${enc(`${name.en} ${city}`)}`,
      badge: '实时营业',
    },
    {
      id: 'tabelog',
      label: 'Tabelog 榜单',
      url: `https://tabelog.com/en/rstLst/?sw=${enc(name.local || name.en)}`,
      badge: '日本本地分',
    },
    {
      id: 'ubereats',
      label: 'UberEats 外卖搜索',
      url: `https://www.ubereats.com/search?q=${enc(name.en)}`,
      badge: '送至酒店',
    }
  );
  return list;
}

export function buildHotelLinks(
  name: MultiLangName,
  city: string,
  checkIn = '2026-05-01',
  checkOut = '2026-05-02',
  adults = 2
): DeepLinkItem[] {
  const queryEn = `${name.en} ${city}`.trim();
  const queryZh = `${name.zh} ${city}`.trim();
  return [
    {
      id: 'booking',
      label: 'Booking.com',
      url: `https://www.booking.com/searchresults.html?ss=${enc(queryEn)}&checkin=${enc(checkIn)}&checkout=${enc(checkOut)}&group_adults=${adults}`,
      badge: '免费取消多',
    },
    {
      id: 'agoda',
      label: 'Agoda',
      url: `https://www.agoda.com/search?textToSearch=${enc(queryEn)}&checkIn=${enc(checkIn)}&los=1&adults=${adults}`,
      badge: '东南亚/日本优价',
    },
    {
      id: 'trip',
      label: 'Trip.com / 携程',
      url: `https://www.trip.com/hotels/list?keyword=${enc(queryZh)}&checkin=${enc(checkIn)}&checkout=${enc(checkOut)}&adult=${adults}`,
      badge: '中文客服',
    },
    {
      id: 'google_hotels',
      label: 'Google Hotels 比价',
      url: `https://www.google.com/travel/hotels?q=${enc(queryEn)}&checkin=${enc(checkIn)}&checkout=${enc(checkOut)}`,
      badge: '全网比价',
    },
    {
      id: 'xhs',
      label: '小红书入住实拍',
      url: `https://www.xiaohongshu.com/search_result?keyword=${enc(`${name.zh} 评测`)}`,
      badge: '避坑参考',
    },
  ];
}
