export type VisaStatusType = 'visa_free' | 'voa_evisa' | 'visa_required';

export interface OfficialPortalLink {
  label: string;
  url: string;
  badge: string;
}

export interface MainlandPassportPolicy {
  id: string;
  countryZh: string;
  countryEn: string;
  keywords: string[];
  status: VisaStatusType;
  statusLabel: string;
  stayLimit: string;
  conditions: string;
  eArrivalSummary: string;
  tips: string[];
  portals: OfficialPortalLink[];
}

export const MAINLAND_VISA_POLICIES: MainlandPassportPolicy[] = [
  {
    id: 'jp',
    countryZh: '日本',
    countryEn: 'Japan',
    keywords: ['日本', '大阪', '京都', '东京', '奈良', '神户', '札幌', '冲绳', '福冈'],
    status: 'visa_required',
    statusLabel: '需提前办签（电子签/贴纸签）',
    stayLimit: '单次 15 天 / 三年多次 30 天 / 五年多次 90 天',
    conditions: '需通过使领馆指定代办旅行社提交在职/资产材料，单次旅游签普遍签发电子签（eVISA），出境前需在线出示实时电子签页面（截图无效）。',
    eArrivalSummary: '强烈建议起飞前在 Visit Japan Web (VJW) 完成入境审查与海关申报，落地直接扫二维码通关。',
    tips: [
      'Visit Japan Web 完全免费，切勿点击搜索引擎广告付费代填',
      '单次电子签在机场值机柜台须联网打开实时页面核验',
      '退税也可在 VJW 内提前生成免税二维码',
    ],
    portals: [
      {
        label: 'Visit Japan Web 官方申报',
        url: 'https://services.digital.go.jp/zh-cmn-hans/visit-japan-web/',
        badge: '官方免费',
      },
      {
        label: '日本外务省签证指引',
        url: 'https://www.mofa.go.jp/j_info/visit/visa/index.html',
        badge: '政策官网',
      },
    ],
  },
  {
    id: 'sg',
    countryZh: '新加坡',
    countryEn: 'Singapore',
    keywords: ['新加坡', 'singapore'],
    status: 'visa_free',
    statusLabel: '互免签证',
    stayLimit: '单次最长停留 30 天',
    conditions: '持有效期 6 个月以上中国普通护照、往返机票及酒店预订单即可免签入境，可走自助通关闸机。',
    eArrivalSummary: '必须在抵达新加坡前 3 天内（含抵达当天）免费在线提交 SG Arrival Card (SGAC)。',
    tips: [
      'SGAC 仅在 ICA 官网免费提交，凡收费网站均为钓鱼中介',
      '入境时不盖纸质章，电子入境许可 (e-Pass) 会发至填写邮箱',
    ],
    portals: [
      {
        label: 'SG Arrival Card (SGAC) 官网',
        url: 'https://eservices.ica.gov.sg/sgarrivalcard/',
        badge: '抵境前3天必填',
      },
    ],
  },
  {
    id: 'my',
    countryZh: '马来西亚',
    countryEn: 'Malaysia',
    keywords: ['马来西亚', '吉隆坡', '槟城', '亚庇', '沙巴', '仙本那'],
    status: 'visa_free',
    statusLabel: '免签入境',
    stayLimit: '单次最长停留 30 天',
    conditions: '护照有效期 6 个月以上，携带往返机票与住宿证明，吉隆坡 KLIA 支持中国护照走电子自助闸机。',
    eArrivalSummary: '必须在抵达前 3 天内完成马来西亚数字入境卡 (MDAC) 免费在线申报。',
    tips: [
      'MDAC 填报后系统会发 PIN 码至邮箱，建议截图保存 PDF 确认单',
      '走自助闸机前须确保已成功提交 MDAC',
    ],
    portals: [
      {
        label: '马来西亚 MDAC 官方入口',
        url: 'https://imigresen-online.imi.gov.my/mdac/main',
        badge: '抵境前3天必填',
      },
    ],
  },
  {
    id: 'th',
    countryZh: '泰国',
    countryEn: 'Thailand',
    keywords: ['泰国', '曼谷', '清迈', '普吉', '芭提雅', '苏梅'],
    status: 'visa_free',
    statusLabel: '永久互免签证',
    stayLimit: '单次最长 30 天（每 180 天累计不超过 90 天）',
    conditions: '护照有效期 6 个月以上，建议随身携带等值 10,000-20,000 泰铢现金（个人/家庭）与返程机票酒店单以备抽查。',
    eArrivalSummary: '起飞前 72 小时内在线填写泰国数字入境卡 (TDAC) 获取二维码。',
    tips: [
      'TDAC 免费填报，落地快速核验',
      '素万那普/廊曼机场切勿在柜台外轻信“快速通道”黄牛',
    ],
    portals: [
      {
        label: '泰国 TDAC 数字入境卡官网',
        url: 'https://tdac.immigration.go.th/',
        badge: '官方免费',
      },
    ],
  },
  {
    id: 'kr',
    countryZh: '韩国',
    countryEn: 'South Korea',
    keywords: ['韩国', '首尔', '釜山', '济州', '明洞'],
    status: 'visa_required',
    statusLabel: '本土需签 / 济州岛免签 30 天',
    stayLimit: '单次 30-90 天 / 济州岛直飞免签 30 天',
    conditions: '前往首尔/釜山需提前办理旅游签（含五年/十年多次）；直飞济州岛免签 30 天，但不可跨区飞往首尔。',
    eArrivalSummary: '可根据最新检疫/入境通知按需填报 Q-CODE 或韩国电子入境卡，减少落地排队。',
    tips: [
      '韩国签证现普遍为电子签证通知书，需打印 A4 纸随身携带',
      '济州岛免签入境务必准备好纸质往返机票与酒店预订单',
    ],
    portals: [
      {
        label: '韩国签证查询官网 (Korea Visa Portal)',
        url: 'https://www.visa.go.kr/',
        badge: '签证核验',
      },
      {
        label: '韩国 Q-CODE 检疫申报',
        url: 'https://qcode.kdca.go.kr/',
        badge: '官方入口',
      },
    ],
  },
  {
    id: 'id',
    countryZh: '印度尼西亚',
    countryEn: 'Indonesia',
    keywords: ['印尼', '巴厘岛', '雅加达', '日惹', '龙目岛'],
    status: 'voa_evisa',
    statusLabel: '落地签 / 电子落地签 (e-VOA)',
    stayLimit: '30 天（可在线续签一次 30 天）',
    conditions: '强烈建议出发前在线办好 e-VOA（费用 500,000 印尼盾），抵达巴厘岛/雅加达可直接走电子闸机免排长队。',
    eArrivalSummary: '落地前 3 天内须填写印尼电子海关申报单 (ECD)，巴厘岛另需缴纳旅游税。',
    tips: [
      '认准 imigrasi.go.id 官方域名办理 e-VOA',
      '海关申报 ECD 完成后保存二维码截图，出机场大厅扫码放行',
    ],
    portals: [
      {
        label: '印尼官方 e-VOA 电子落地签',
        url: 'https://evisa.imigrasi.go.id/',
        badge: '官方自助',
      },
      {
        label: '印尼电子海关申报 (ECD)',
        url: 'https://ecd.beacukai.go.id/',
        badge: '入境必扫',
      },
    ],
  },
  {
    id: 'ae',
    countryZh: '阿联酋（迪拜/阿布扎比）',
    countryEn: 'UAE',
    keywords: ['阿联酋', '迪拜', '阿布扎比', 'dubai'],
    status: 'visa_free',
    statusLabel: '互免签证',
    stayLimit: '最长停留 30 天（每 180 天累计不超过 90 天）',
    conditions: '持有效期 6 个月以上普通护照直接免签入境，无需提前在线填表。',
    eArrivalSummary: '无强制电子入境卡，迪拜机场落地后常赠送免费游客流量 SIM 卡。',
    tips: ['过境或转机停留同样直接免签出机场'],
    portals: [
      {
        label: '阿联酋 ICP 官方入境信息',
        url: 'https://icp.gov.ae/en/',
        badge: '官方门户',
      },
    ],
  },
  {
    id: 'eu',
    countryZh: '申根区（法/意/德/西/瑞等）',
    countryEn: 'Schengen Area',
    keywords: ['巴黎', '罗马', '米兰', '柏林', '巴塞罗那', '瑞士', '法国', '意大利', '德国', '西班牙', '欧洲'],
    status: 'visa_required',
    statusLabel: '需提前办理申根签',
    stayLimit: '按签证批复天数（任意 180 天内不超过 90 天）',
    conditions: '需向停留天数最长的申根国递签（含录指纹、银行流水、行程单、酒店机票订单及保额 ≥3 万欧元申根医疗险）。',
    eArrivalSummary: '建议提前 1.5 - 3 个月预约签证中心（VFS / TLScontact），旺季号源紧张。',
    tips: [
      '切勿拿到签证后无故取消全部酒店导致被边检质疑',
      '入境时随身携带彩色打印的保单与行程确认单',
    ],
    portals: [
      {
        label: '欧盟申根签证官方说明',
        url: 'https://home-affairs.ec.europa.eu/policies/schengen-borders-and-visa/visa-policy_en',
        badge: '欧盟官网',
      },
    ],
  },
  {
    id: 'us',
    countryZh: '美国',
    countryEn: 'United States',
    keywords: ['美国', '纽约', '洛杉矶', '旧金山', '西雅图', '拉斯维加斯'],
    status: 'visa_required',
    statusLabel: '需办 B1/B2 签 + EVUS 登记',
    stayLimit: '单次入境通常给予 6 个月（由 CBP 边检决定）',
    conditions: '持有效十年 B1/B2 签证者，每次赴美前务必确认 EVUS 电子更新状态为 Enrolled（每两年或换新护照须重新登记）。',
    eArrivalSummary: '起飞前 72 小时以上完成 EVUS 在线登记并打印确认页。',
    tips: ['切记携带新旧两本护照（若十年美签在旧护照上）'],
    portals: [
      {
        label: 'EVUS 官方在线登记',
        url: 'https://www.evus.gov/',
        badge: '赴美必做',
      },
    ],
  },
  {
    id: 'uk',
    countryZh: '英国',
    countryEn: 'United Kingdom',
    keywords: ['英国', '伦敦', '爱丁堡', '曼彻斯特'],
    status: 'visa_required',
    statusLabel: '需提前办标准访问签',
    stayLimit: '单次最长停留 6 个月（常规签发 2 年多次）',
    conditions: '通过 GOV.UK 官网在线填表缴费并预约签证中心采集指纹。',
    eArrivalSummary: '英国正逐步推进 eVisa 数字化，请留意使馆邮件通知并核对护照绑定状态。',
    tips: ['英国签证与申根签不互通，英欧连游需分别办理'],
    portals: [
      {
        label: 'GOV.UK 英国签证官方申请',
        url: 'https://www.gov.uk/standard-visitor',
        badge: '英国官网',
      },
    ],
  },
  {
    id: 'au',
    countryZh: '澳大利亚',
    countryEn: 'Australia',
    keywords: ['澳大利亚', '澳洲', '悉尼', '墨尔本', '布里斯班'],
    status: 'visa_required',
    statusLabel: '需办电子访客签 (600)',
    stayLimit: '单次通常 3 个月（1 年或 3 年多次电子签）',
    conditions: '全程在线通过 ImmiAccount 提交材料，无贴纸，审批通过后直接绑定护照号。',
    eArrivalSummary: '落地机场需如实申报食品/药品/木制品（澳洲检疫极严）。',
    tips: ['任何肉干、水果、中药材未申报将面临高额罚款'],
    portals: [
      {
        label: '澳大利亚 ImmiAccount 官网',
        url: 'https://online.immi.gov.au/',
        badge: '电子签官网',
      },
    ],
  },
  {
    id: 'ca',
    countryZh: '加拿大',
    countryEn: 'Canada',
    keywords: ['加拿大', '温哥华', '多伦多', '班夫', '蒙特利尔'],
    status: 'visa_required',
    statusLabel: '需提前办访问签 (Visitor Visa)',
    stayLimit: '单次通常最长 6 个月',
    conditions: '通过 IRCC 官网在线递交材料并预约采集生物识别指纹（指纹 10 年有效）。',
    eArrivalSummary: '抵达前 72 小时可使用 ArriveCAN 提前提交海关申报以加速通关。',
    tips: ['拥有有效美签可走加签简化材料通道'],
    portals: [
      {
        label: '加拿大 IRCC 签证官网',
        url: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada.html',
        badge: '加拿大官网',
      },
    ],
  },
];

export function matchPolicyForTrip(cityOrTitle: string): MainlandPassportPolicy {
  const lower = cityOrTitle.toLowerCase();
  const hit = MAINLAND_VISA_POLICIES.find((p) =>
    p.keywords.some((kw) => lower.includes(kw.toLowerCase()))
  );
  return hit ?? MAINLAND_VISA_POLICIES[0];
}
