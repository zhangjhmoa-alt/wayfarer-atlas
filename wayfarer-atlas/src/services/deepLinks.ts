import type { GeoPoint, MultiLangName } from '../types';

const enc = (v: string | number) => encodeURIComponent(String(v));

export interface DeepLinkItem {
  id: string;
  label: string;
  url: string;
  badge?: string;
  accent?: string;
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
      label: 'Google Maps 接力导航',
      url: `https://www.google.com/maps/dir/?api=1&origin=${start.lat},${start.lng}&destination=${end.lat},${end.lng}&travelmode=${mode}`,
      badge: '实时公交/路况',
    },
    {
      id: 'apple_maps',
      label: 'Apple Maps 导航',
      url: `https://maps.apple.com/?saddr=${start.lat},${start.lng}&daddr=${end.lat},${end.lng}&dirflg=${appleDirFlg}`,
      badge: 'iOS 原生',
    },
    {
      id: 'amap',
      label: '高德地图',
      url: `https://uri.amap.com/navigation?from=${start.lng},${start.lat},${enc(startName)}&to=${end.lng},${end.lat},${enc(endName)}&mode=${amapMode}`,
      badge: '中文语音',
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
      label: 'Grab',
      url: `https://grab.onelink.me/2695613898?af_dp=grab%3A%2F%2Fopen%3FscreenType%3DBOOK_RIDE`,
      badge: '东南亚首选',
    },
    {
      id: 'bolt',
      label: 'Bolt',
      url: `https://bolt.eu/`,
      badge: '欧洲高性价比',
    },
    {
      id: 'lyft',
      label: 'Lyft',
      url: `https://lyft.com/ride?id=lyft&pickup[latitude]=${start.lat}&pickup[longitude]=${start.lng}&destination[latitude]=${end.lat}&destination[longitude]=${end.lng}`,
      badge: '北美',
    },
    {
      id: 'didi',
      label: '滴滴出行',
      url: `https://common.diditaxi.com.cn/general/webEntry?tolat=${end.lat}&tolng=${end.lng}&toname=${enc(endName.zh)}`,
      badge: '中国/日本合作',
    },
    {
      id: 'amap_taxi',
      label: '高德打车',
      url: `https://uri.amap.com/navigation?from=${start.lng},${start.lat},Origin&to=${end.lng},${end.lat},${enc(endName.zh)}&mode=car`,
      badge: '比价聚合',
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
      id: 'jr_west',
      label: 'JR West / East 官网',
      url: 'https://www.westjr.co.jp/global/en/ticket/',
      badge: '日本官方价',
    },
    {
      id: 'trip',
      label: 'Trip.com / 携程',
      url: `https://www.trip.com/trains/list?departurestation=${enc(originEn)}&arrivalstation=${enc(destEn)}&departdate=${enc(date)}`,
      badge: '中文购票',
    },
    {
      id: 'rome2rio',
      label: 'Rome2Rio',
      url: `https://www.rome2rio.com/map/${enc(originEn)}/${enc(destEn)}`,
      badge: '全方式比价',
    },
    {
      id: 'omio',
      label: 'Omio',
      url: `https://www.omio.com/search?departure=${enc(originEn)}&arrival=${enc(destEn)}&date=${enc(date)}`,
      badge: '欧美铁路大巴',
    },
    {
      id: 'raileurope',
      label: 'Rail Europe',
      url: `https://www.raileurope.com/en/search?origin=${enc(originEn)}&destination=${enc(destEn)}&date=${enc(date)}`,
      badge: '欧铁通票',
    },
    {
      id: '12306',
      label: '铁路 12306',
      url: 'https://kyfw.12306.cn/otn/leftTicket/init',
      badge: '国内高铁',
    },
    {
      id: 'google_flights',
      label: 'Google Flights',
      url: `https://www.google.com/travel/flights?q=${enc(`Flights from ${originEn} to ${destEn} on ${date}`)}`,
      badge: '机票日历',
    },
    {
      id: 'skyscanner',
      label: 'Skyscanner 天巡',
      url: `https://www.skyscanner.com/transport/flights-from/cn/`,
      badge: '低价机票',
    },
  ];
}

export function buildAttractionTicketLinks(name: MultiLangName, officialUrl?: string): DeepLinkItem[] {
  const list: DeepLinkItem[] = [];
  if (officialUrl) {
    list.push({ id: 'official', label: '官方网站预约', url: officialUrl, badge: '官方原价' });
  }
  list.push(
    { id: 'klook', label: 'Klook 客路', url: `https://www.klook.com/search/result/?query=${enc(name.en)}`, badge: '扫码免排队' },
    { id: 'kkday', label: 'KKday', url: `https://www.kkday.com/zh-cn/product/productlist?keyword=${enc(name.zh)}`, badge: '中文套餐' },
    { id: 'gyg', label: 'GetYourGuide', url: `https://www.getyourguide.com/s/?q=${enc(name.en)}`, badge: '欧美深度游' },
    { id: 'ctrip', label: '携程门票', url: `https://you.ctrip.com/globalsearch/?keyword=${enc(name.zh)}`, badge: '支付宝直付' }
  );
  return list;
}

export function buildFoodLinks(name: MultiLangName, city: string, reservationUrl?: string): DeepLinkItem[] {
  const list: DeepLinkItem[] = [];
  if (reservationUrl) {
    list.push({ id: 'reserve', label: '官方在线预约', url: reservationUrl, badge: '免排队' });
  }
  list.push(
    { id: 'xhs', label: '小红书实评', url: `https://www.xiaohongshu.com/search_result?keyword=${enc(`${city} ${name.zh}`)}`, badge: '避雷/菜谱' },
    { id: 'tabelog', label: 'Tabelog 榜单', url: `https://tabelog.com/en/rstLst/?sw=${enc(name.local || name.en)}`, badge: '日本本地分' },
    { id: 'dianping', label: '大众点评', url: `https://www.dianping.com/search/keyword/0/0_${enc(name.zh)}`, badge: '团购/实拍' },
    { id: 'ubereats', label: 'UberEats 外卖', url: `https://www.ubereats.com/search?q=${enc(name.en)}`, badge: '送至酒店' },
    { id: 'grabfood', label: 'GrabFood', url: `https://food.grab.com/`, badge: '东南亚外卖' },
    { id: 'deliveroo', label: 'Deliveroo', url: `https://deliveroo.co.uk/restaurants?q=${enc(name.en)}`, badge: '欧洲外卖' }
  );
  return list;
}

export function buildHotelLinks(
  name: MultiLangName,
  city: string,
  checkIn = '2026-04-10',
  checkOut = '2026-04-11',
  adults = 2
): DeepLinkItem[] {
  return [
    {
      id: 'booking',
      label: 'Booking.com',
      url: `https://www.booking.com/searchresults.html?ss=${enc(`${name.en} ${city}`)}&checkin=${checkIn}&checkout=${checkOut}&group_adults=${adults}`,
      badge: '免费取消多',
    },
    {
      id: 'agoda',
      label: 'Agoda',
      url: `https://www.agoda.com/search?textToSearch=${enc(name.en)}&checkIn=${checkIn}&los=1&adults=${adults}`,
      badge: '亚洲常最低',
    },
    {
      id: 'trip',
      label: 'Trip.com / 携程',
      url: `https://www.trip.com/hotels/list?keyword=${enc(name.zh)}&checkin=${checkIn}&checkout=${checkOut}&adult=${adults}`,
      badge: '中文客服',
    },
    {
      id: 'airbnb',
      label: 'Airbnb 民宿',
      url: `https://www.airbnb.com/s/${enc(city)}/homes?checkin=${checkIn}&checkout=${checkOut}&adults=${adults}`,
      badge: '整套/厨房',
    },
    {
      id: 'google_hotels',
      label: 'Google Hotels',
      url: `https://www.google.com/travel/hotels?q=${enc(`${name.en} ${city}`)}&checkin=${checkIn}&checkout=${checkOut}`,
      badge: '全网比价',
    },
  ];
}
