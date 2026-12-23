import type { CurrencyCode } from '../../types';

export interface RailStationNode {
  id: string;
  nameZh: string;
  nameEn: string;
  lat: number;
  lng: number;
  lines: string[];
  exitHint?: string;
}

export interface RailLineDef {
  id: string;
  nameZh: string;
  nameEn: string;
  color: string;
  stations: string[];
  avgMinPerStop: number;
  peakHeadwayMin: string;
  offPeakHeadwayMin: string;
  firstTrain: string;
  lastTrain: string;
}

export interface CityRailGraph {
  cityKey: string;
  cityNameZh: string;
  cityNameEn: string;
  currency: CurrencyCode;
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  fareFormula: (distanceKm: number, stops: number) => number;
  fareNote: string;
  stations: Record<string, RailStationNode>;
  lines: RailLineDef[];
}

export const SHANGHAI_RAIL_GRAPH: CityRailGraph = {
  cityKey: 'shanghai',
  cityNameZh: '上海',
  cityNameEn: 'Shanghai',
  currency: 'CNY',
  bounds: { minLat: 30.9, maxLat: 31.5, minLng: 120.95, maxLng: 121.9 },
  fareFormula: (km) => {
    if (km <= 6) return 3;
    if (km <= 16) return 4;
    if (km <= 26) return 5;
    if (km <= 36) return 6;
    return 7;
  },
  fareNote: '上海地铁官方阶梯票价（0-6km ¥3，每增 10km +¥1）',
  stations: {
    sh_psq: { id: 'sh_psq', nameZh: '人民广场站', nameEn: "People's Square", lat: 31.2328, lng: 121.4751, lines: ['L1', 'L2'], exitHint: '1/2/8号线三线换乘，往上海博物馆走 1 号口' },
    sh_nanjing_e: { id: 'sh_nanjing_e', nameZh: '南京东路站', nameEn: 'East Nanjing Road', lat: 31.2381, lng: 121.4847, lines: ['L2', 'L10'], exitHint: '2/7 号口步行约 8 分钟达外滩' },
    sh_lujiazui: { id: 'sh_lujiazui', nameZh: '陆家嘴站', nameEn: 'Lujiazui', lat: 31.2382, lng: 121.5015, lines: ['L2'], exitHint: '6 号口地下通道直连上海中心/国金中心' },
    sh_century_ave: { id: 'sh_century_ave', nameZh: '世纪大道站', nameEn: 'Century Avenue', lat: 31.2291, lng: 121.5270, lines: ['L2'], exitHint: '浦东四线枢纽' },
    sh_sci_tech: { id: 'sh_sci_tech', nameZh: '上海科技馆站', nameEn: 'Shanghai Science & Tech Museum', lat: 31.2191, lng: 121.5446, lines: ['L2'], exitHint: '步行约 7 分钟达上海博物馆东馆' },
    sh_nanjing_w: { id: 'sh_nanjing_w', nameZh: '南京西路站', nameEn: 'West Nanjing Road', lat: 31.2300, lng: 121.4599, lines: ['L2'], exitHint: '直连兴业太古汇与张园' },
    sh_jingan: { id: 'sh_jingan', nameZh: '静安寺站', nameEn: "Jing'an Temple", lat: 31.2236, lng: 121.4465, lines: ['L2', 'L7'], exitHint: '出站即达静安寺与嘉里中心' },
    sh_zhongshan_pk: { id: 'sh_zhongshan_pk', nameZh: '中山公园站', nameEn: 'Zhongshan Park', lat: 31.2182, lng: 121.4163, lines: ['L2'], exitHint: '愚园路/定西路步行可达' },
    sh_huangpi_s: { id: 'sh_huangpi_s', nameZh: '一大会址·黄陂南路站', nameEn: 'Site of First CPC Congress · South Huangpi Rd', lat: 31.2225, lng: 121.4733, lines: ['L1'], exitHint: '2 号口步行 3 分钟达新天地' },
    sh_shaanxi_s: { id: 'sh_shaanxi_s', nameZh: '陕西南路站', nameEn: 'South Shaanxi Road', lat: 31.2156, lng: 121.4588, lines: ['L1', 'L10'], exitHint: '直连环贸 iAPM 与淮海中路' },
    sh_changshu: { id: 'sh_changshu', nameZh: '常熟路站', nameEn: 'Changshu Road', lat: 31.2136, lng: 121.4494, lines: ['L1', 'L7'], exitHint: '步行可达安福路/五原路街区' },
    sh_xujiahui: { id: 'sh_xujiahui', nameZh: '徐家汇站', nameEn: 'Xujiahui', lat: 31.1942, lng: 121.4375, lines: ['L1', 'L11'], exitHint: '换乘 11 号线往迪士尼/交通大学' },
    sh_yuyuan: { id: 'sh_yuyuan', nameZh: '豫园站', nameEn: 'Yuyuan Garden', lat: 31.2280, lng: 121.4877, lines: ['L10'], exitHint: '1/7 号口步行 6 分钟达豫园九曲桥' },
    sh_xintiandi: { id: 'sh_xintiandi', nameZh: '一大会址·新天地站', nameEn: 'Xintiandi', lat: 31.2165, lng: 121.4754, lines: ['L10'], exitHint: '6 号口出站即达新天地南里' },
    sh_jiaoda: { id: 'sh_jiaoda', nameZh: '交通大学站', nameEn: 'Jiaotong University', lat: 31.2022, lng: 121.4352, lines: ['L10', 'L11'], exitHint: '7 号口步行约 6 分钟达武康大楼' },
    sh_hailun: { id: 'sh_hailun', nameZh: '海伦路站', nameEn: 'Hailun Road', lat: 31.2587, lng: 121.4888, lines: ['L10'], exitHint: '步行约 10 分钟达 1933 老场坊' },
    sh_longhua_m: { id: 'sh_longhua_m', nameZh: '龙华中路站', nameEn: 'Middle Longhua Road', lat: 31.1846, lng: 121.4567, lines: ['L7'], exitHint: '步行约 12 分钟达西岸美术馆与龙美术馆' },
    sh_yunjin: { id: 'sh_yunjin', nameZh: '云锦路站', nameEn: 'Yunjin Road', lat: 31.1665, lng: 121.4586, lines: ['L11'], exitHint: '西岸美高梅与徐汇滨江南段' },
    sh_dongti: { id: 'sh_dongti', nameZh: '东方体育中心站', nameEn: 'Oriental Sports Center', lat: 31.1534, lng: 121.4803, lines: ['L11'], exitHint: '4 号口直连前滩太古里' },
    sh_disney: { id: 'sh_disney', nameZh: '迪士尼站', nameEn: 'Disney Resort', lat: 31.1413, lng: 121.6678, lines: ['L11'], exitHint: '1 号口步行 8 分钟达迪士尼小镇与正门' },
  },
  lines: [
    {
      id: 'L2',
      nameZh: '上海地铁 2 号线',
      nameEn: 'Shanghai Metro Line 2',
      color: '#82B926',
      stations: ['sh_zhongshan_pk', 'sh_jingan', 'sh_nanjing_w', 'sh_psq', 'sh_nanjing_e', 'sh_lujiazui', 'sh_century_ave', 'sh_sci_tech'],
      avgMinPerStop: 3,
      peakHeadwayMin: '2.5-3.5 分钟',
      offPeakHeadwayMin: '5-6 分钟',
      firstTrain: '05:30',
      lastTrain: '22:50',
    },
    {
      id: 'L1',
      nameZh: '上海地铁 1 号线',
      nameEn: 'Shanghai Metro Line 1',
      color: '#E4002B',
      stations: ['sh_psq', 'sh_huangpi_s', 'sh_shaanxi_s', 'sh_changshu', 'sh_xujiahui'],
      avgMinPerStop: 3,
      peakHeadwayMin: '2.5-3 分钟',
      offPeakHeadwayMin: '5-6 分钟',
      firstTrain: '05:30',
      lastTrain: '22:45',
    },
    {
      id: 'L10',
      nameZh: '上海地铁 10 号线',
      nameEn: 'Shanghai Metro Line 10',
      color: '#C7A1D3',
      stations: ['sh_hailun', 'sh_nanjing_e', 'sh_yuyuan', 'sh_xintiandi', 'sh_shaanxi_s', 'sh_jiaoda'],
      avgMinPerStop: 3,
      peakHeadwayMin: '3-4 分钟',
      offPeakHeadwayMin: '5-7 分钟',
      firstTrain: '05:30',
      lastTrain: '22:45',
    },
    {
      id: 'L7',
      nameZh: '上海地铁 7 号线',
      nameEn: 'Shanghai Metro Line 7',
      color: '#F37021',
      stations: ['sh_jingan', 'sh_changshu', 'sh_longhua_m'],
      avgMinPerStop: 3.5,
      peakHeadwayMin: '3-4 分钟',
      offPeakHeadwayMin: '6-7 分钟',
      firstTrain: '05:30',
      lastTrain: '22:35',
    },
    {
      id: 'L11',
      nameZh: '上海地铁 11 号线',
      nameEn: 'Shanghai Metro Line 11',
      color: '#76232F',
      stations: ['sh_jiaoda', 'sh_xujiahui', 'sh_yunjin', 'sh_dongti', 'sh_disney'],
      avgMinPerStop: 6,
      peakHeadwayMin: '3-5 分钟',
      offPeakHeadwayMin: '6-8 分钟',
      firstTrain: '05:30',
      lastTrain: '22:30',
    },
  ],
};
