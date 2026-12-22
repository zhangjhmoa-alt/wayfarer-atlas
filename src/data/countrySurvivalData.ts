export type SurvivalScenarioKey =
  | 'transit'
  | 'dining'
  | 'hotel'
  | 'shopping'
  | 'emergency'
  | 'tickets';

export interface SurvivalScenarioMeta {
  key: SurvivalScenarioKey;
  label: string;
}

export const SURVIVAL_SCENARIOS: SurvivalScenarioMeta[] = [
  { key: 'transit', label: '交通问路' },
  { key: 'dining', label: '点餐饮食' },
  { key: 'hotel', label: '酒店入住' },
  { key: 'shopping', label: '购物退税' },
  { key: 'emergency', label: '紧急求助' },
  { key: 'tickets', label: '买票预约' },
];

export interface SurvivalPhrase {
  scenario: SurvivalScenarioKey;
  zh: string;
  local: string;
  pronunciation?: string;
}

export interface CountrySurvivalProfile {
  policyId: string;
  countryZh: string;
  langCode: string;
  langLabel: string;
  emergency: {
    police: string;
    ambulance: string;
    fire?: string;
    touristHotline?: string;
    embassyHotline: string;
    embassyName: string;
  };
  paymentMix: {
    cashPercent: number;
    cardPercent: number;
    mobilePercent: number;
    note: string;
  };
  tippingRule: string;
  transitCardGuide: string;
  plugType: string;
  localTips: string[];
  phrases: SurvivalPhrase[];
}

export const GLOBAL_12308_HOTLINE = '+86-10-12308';

// 通用英语 6 场景 × 6 句（用于新加坡、美、英、澳、加、阿联酋、欧洲通用）
const EN_PHRASES: SurvivalPhrase[] = [
  // transit
  { scenario: 'transit', zh: '请问最近的地铁站/车站怎么走？', local: 'Excuse me, how do I get to the nearest subway or train station?' },
  { scenario: 'transit', zh: '这趟车去市中心吗？', local: 'Does this train or bus go to the city center?' },
  { scenario: 'transit', zh: '请问去这个地址大概需要多久？', local: 'Could you tell me how long it takes to get to this address?' },
  { scenario: 'transit', zh: '请带我去这个地址，谢谢。', local: 'Please take me to this address. Thank you.' },
  { scenario: 'transit', zh: '请问哪个出口有直梯？（我有大件行李）', local: 'Which exit has an elevator? I have large luggage.' },
  { scenario: 'transit', zh: '请在这一站提醒我下车，谢谢。', local: 'Could you let me know when we reach this stop, please?' },
  // dining
  { scenario: 'dining', zh: '我们有两位，请问现在有空位吗？', local: 'A table for two, please. Do you have any availability right now?' },
  { scenario: 'dining', zh: '请问有英文或带图片的菜单吗？', local: 'Do you have an English menu or a menu with pictures?' },
  { scenario: 'dining', zh: '请推荐你们的招牌菜。', local: 'Could you recommend your signature dish?' },
  { scenario: 'dining', zh: '我对坚果/海鲜过敏，请不要放。', local: 'I am allergic to nuts and seafood. Please leave them out.' },
  { scenario: 'dining', zh: '请不要太辣，谢谢。', local: 'Not too spicy, please. Thank you.' },
  { scenario: 'dining', zh: '麻烦结账，请问可以刷信用卡吗？', local: 'Check, please. Do you accept credit cards?' },
  // hotel
  { scenario: 'hotel', zh: '你好，我要办理入住，这是我的护照和预订单。', local: 'Hello, I would like to check in. Here is my passport and booking confirmation.' },
  { scenario: 'hotel', zh: '入住前/退房后可以免费寄存行李吗？', local: 'Can I store my luggage here before check-in or after check-out?' },
  { scenario: 'hotel', zh: '请问房间 Wi-Fi 密码和早餐时间是？', local: 'What is the Wi-Fi password and what time is breakfast served?' },
  { scenario: 'hotel', zh: '请问可以帮我多拿一床被子/两条毛巾吗？', local: 'Could I have an extra blanket and two more towels, please?' },
  { scenario: 'hotel', zh: '可以延迟一小时退房吗？', local: 'Would it be possible to have a late check-out by one hour?' },
  { scenario: 'hotel', zh: '请帮我叫一辆去机场的出租车。', local: 'Could you please help me call a taxi to the airport?' },
  // shopping
  { scenario: 'shopping', zh: '请问这家店支持游客免税/退税吗？', local: 'Do you offer tax-free shopping or VAT refund for tourists?' },
  { scenario: 'shopping', zh: '请问退税需要满多少金额？', local: 'What is the minimum spend required for a tax refund?' },
  { scenario: 'shopping', zh: '请问这件有全新的/其他尺码吗？', local: 'Do you have a brand-new one or another size in stock?' },
  { scenario: 'shopping', zh: '请问可以用支付宝/微信或 Visa 刷卡吗？', local: 'Can I pay with Visa, Mastercard, or mobile payment?' },
  { scenario: 'shopping', zh: '请帮我按当地货币结算，不要换算成人民币。', local: 'Please charge me in the local currency, not in CNY.' },
  { scenario: 'shopping', zh: '麻烦帮我开具退税单并打包，谢谢。', local: 'Could you please issue the tax refund form and pack this for me?' },
  // emergency
  { scenario: 'emergency', zh: '请帮帮我，我迷路了 / 需要帮助！', local: 'Please help me, I am lost and need assistance!' },
  { scenario: 'emergency', zh: '我的护照/钱包丢了，请帮我报警。', local: 'I lost my passport and wallet. Please help me call the police.' },
  { scenario: 'emergency', zh: '我身体不舒服，请帮我叫救护车或去最近医院。', local: 'I am not feeling well. Please call an ambulance or show me the nearest hospital.' },
  { scenario: 'emergency', zh: '请帮我联系中国大使馆/领事馆。', local: 'Please help me contact the Chinese Embassy or Consulate.' },
  { scenario: 'emergency', zh: '我的手机没电了，可以借用一下充电或电话吗？', local: 'My phone battery died. May I borrow a charger or make an urgent call?' },
  { scenario: 'emergency', zh: '我需要能说中文的翻译协助。', local: 'I need a Chinese-speaking interpreter if possible.' },
  // tickets
  { scenario: 'tickets', zh: '请问两张成人票多少钱？', local: 'How much are two adult tickets, please?' },
  { scenario: 'tickets', zh: '我已经在线预约好了，这是确认二维码。', local: 'I have an online reservation. Here is my confirmation QR code.' },
  { scenario: 'tickets', zh: '请问最晚入场时间和闭馆时间是几点？', local: 'What is the last entry time and closing time today?' },
  { scenario: 'tickets', zh: '请问有中文语音导览器租借吗？', local: 'Do you have a Chinese audio guide available for rent?' },
  { scenario: 'tickets', zh: '请问学生票或儿童票需要出示什么证件？', local: 'What ID is required for a student or child discount ticket?' },
  { scenario: 'tickets', zh: '请问里面可以拍照吗？', local: 'Is photography allowed inside?' },
];

const JP_PHRASES: SurvivalPhrase[] = [
  // transit
  { scenario: 'transit', zh: '请问最近的地铁/电车站怎么走？', local: 'すみません、一番近い駅はどこですか？', pronunciation: 'Sumimasen, ichiban chikai eki wa doko desu ka?' },
  { scenario: 'transit', zh: '这趟电车去大阪站/京都站吗？', local: 'この電車は目的地に行きますか？', pronunciation: 'Kono densha wa mokutekichi ni ikimasu ka?' },
  { scenario: 'transit', zh: '请问哪个出口有电梯？（我有大件行李）', local: 'エレベーターがある出口はどこですか？', pronunciation: 'Erebētā ga aru deguchi wa doko desu ka?' },
  { scenario: 'transit', zh: '请帮我给交通卡（ICOCA/Suica）充值。', local: '交通系ICカードにチャージしたいです。', pronunciation: 'Kōtsū-kei IC kādo ni chāji shitai desu.' },
  { scenario: 'transit', zh: '请带我去这个地址，谢谢。', local: 'この住所までお願いします。', pronunciation: 'Kono jūsho made onegaishimasu.' },
  { scenario: 'transit', zh: '请问有投币行李寄存柜吗？', local: 'コインロッカーはどこにありますか？', pronunciation: 'Koin rokkā wa doko ni arimasu ka?' },
  // dining
  { scenario: 'dining', zh: '我们两位，请问有空位吗？', local: '2名ですが、席は空いていますか？', pronunciation: 'Ni-mei desu ga, seki wa aite imasu ka?' },
  { scenario: 'dining', zh: '请问有中文或带图片的菜单吗？', local: '中国語または写真付きのメニューはありますか？', pronunciation: 'Chūgokugo mata wa shashin-tsuki no menyū wa arimasu ka?' },
  { scenario: 'dining', zh: '请给我推荐这家店的招牌菜。', local: 'おすすめの人気メニューは何ですか？', pronunciation: 'Osusume no ninki menyū wa nan desu ka?' },
  { scenario: 'dining', zh: '请不要放生食/葱/香菜，谢谢。', local: '生もの・ネギ・パクチー抜きでお願いします。', pronunciation: 'Namamono / negi / pakuchī nuki de onegaishimasu.' },
  { scenario: 'dining', zh: '请给我一杯冰水/热茶。', local: 'お水（温かいお茶）をいただけますか？', pronunciation: 'Omizu (atatakai ocha) o itadakemasu ka?' },
  { scenario: 'dining', zh: '麻烦结账，可以刷卡或用交通卡吗？', local: 'お会計お願いします。カードは使えますか？', pronunciation: 'Okaikei onegaishimasu. Kādo wa tsukaemasu ka?' },
  // hotel
  { scenario: 'hotel', zh: '你好，我要办理入住，这是我的护照。', local: 'チェックインをお願いします。パスポートです。', pronunciation: 'Chekku-in o onegaishimasu. Pasupōto desu.' },
  { scenario: 'hotel', zh: '请问可以寄存行李吗？', local: '荷物を預かっていただけますか？', pronunciation: 'Nimotsu o azukatte itadakemasu ka?' },
  { scenario: 'hotel', zh: '请问 Wi-Fi 密码和早餐地点在哪？', local: 'Wi-Fiのパスワードと朝食会場を教えてください。', pronunciation: 'Waifai no pasuwādo to chōshoku kaijō o oshiete kudasai.' },
  { scenario: 'hotel', zh: '可以帮我把行李宅急便寄到下一家酒店吗？', local: '次のホテルへ荷物を宅配便で送れますか？', pronunciation: 'Tsugi no hoteru e nimotsu o takuhaibin de okuremasu ka?' },
  { scenario: 'hotel', zh: '请问明天可以延迟退房吗？', local: 'レイトチェックアウトは可能ですか？', pronunciation: 'Reito chekku-auto wa kanō desu ka?' },
  { scenario: 'hotel', zh: '请帮我叫一辆出租车，谢谢。', local: 'タクシーを呼んでいただけますか？', pronunciation: 'Takushī o yonde itadakemasu ka?' },
  // shopping
  { scenario: 'shopping', zh: '请问可以办理免税（Tax-Free）吗？', local: '免税（タックスフリー）はできますか？', pronunciation: 'Menzei (Takkusu Furī) wa dekimasu ka?' },
  { scenario: 'shopping', zh: '这是我的护照，请帮我办理免税。', local: 'パスポートです。免税手続きをお願いします。', pronunciation: 'Pasupōto desu. Menzei tetsuzuki o onegaishimasu.' },
  { scenario: 'shopping', zh: '请问有这个颜色或更大一码的吗？', local: '他の色や大きいサイズはありますか？', pronunciation: 'Hoka no iro ya ōkii saizu wa arimasu ka?' },
  { scenario: 'shopping', zh: '请问可以用支付宝/微信或银联卡吗？', local: 'Alipay・WeChat Pay・銀聯カードは使えますか？', pronunciation: 'Aripē / Wīchatto Pē / Ginren kādo wa tsukaemasu ka?' },
  { scenario: 'shopping', zh: '请用日元（当地货币）刷卡结算。', local: '日本円での決済をお願いします。', pronunciation: 'Nihon-en de no kessai o onegaishimasu.' },
  { scenario: 'shopping', zh: '需要一个购物袋，谢谢。', local: '袋を一つお願いします。', pronunciation: 'Fukuro o hitotsu onegaishimasu.' },
  // emergency
  { scenario: 'emergency', zh: '请帮帮我！我遇到紧急情况。', local: '助けてください！緊急事態です。', pronunciation: 'Tasukete kudasai! Kinkyū jitai desu.' },
  { scenario: 'emergency', zh: '我的护照/钱包丢了，请告诉我最近的交番（派出所）。', local: 'パスポートを無くしました。一番近い交番はどこですか？', pronunciation: 'Pasupōto o nakushimashita. Ichiban chikai kōban wa doko desu ka?' },
  { scenario: 'emergency', zh: '我身体很不舒服，请帮我叫救护车（119）。', local: '具合が悪いです。救急車（119）を呼んでください。', pronunciation: 'Guai ga warui desu. Kyūkyūsha o yonde kudasai.' },
  { scenario: 'emergency', zh: '我把东西落在电车/出租车上了。', local: '電車（タクシー）に忘れ物をしました。', pronunciation: 'Densha (Takushī) ni wasuremono o shimashita.' },
  { scenario: 'emergency', zh: '请帮我联系中国大使馆/总领事馆。', local: '中国大使館（総領事館）に連絡したいです。', pronunciation: 'Chūgoku taishikan ni renraku shitai desu.' },
  { scenario: 'emergency', zh: '我听不懂日语，请用翻译软件或英文沟通。', local: '日本語がわかりません。翻訳アプリを使ってもいいですか？', pronunciation: 'Nihongo ga wakarimasen. Hon’yaku apuri o tsukatte mo ii desu ka?' },
  // tickets
  { scenario: 'tickets', zh: '请给我两张成人门票。', local: '大人のチケットを2枚お願いします。', pronunciation: 'Otona no chiketto o ni-mai onegaishimasu.' },
  { scenario: 'tickets', zh: '我已经在网上买好票了，这是二维码。', local: 'オンラインで予約済みです。こちらがQRコードです。', pronunciation: 'Onrain de yoyaku-zumi desu. Kochira ga QR kōdo desu.' },
  { scenario: 'tickets', zh: '请问今天的最后入场时间是几点？', local: '本日の最終入場時間は何時ですか？', pronunciation: 'Honjitsu no saishū nyūjō jikan wa nanji desu ka?' },
  { scenario: 'tickets', zh: '请问有中文语音导览可以租吗？', local: '中国語の音声ガイドは借りられますか？', pronunciation: 'Chūgokugo no onsei gaido wa kariraremasu ka?' },
  { scenario: 'tickets', zh: '请问这里需要提前预约吗？', local: 'ここは事前予約が必要ですか？', pronunciation: 'Koko wa jizen yoyaku ga hitsuyō desu ka?' },
  { scenario: 'tickets', zh: '请问室内可以拍照吗？', local: '中で写真を撮ってもいいですか？', pronunciation: 'Naka de shashin o totte mo ii desu ka?' },
];

const KR_PHRASES: SurvivalPhrase[] = [
  // transit
  { scenario: 'transit', zh: '请问最近的地铁站在哪？', local: '가장 가까운 지하철역이 어디예요?', pronunciation: 'Gajang gakkaun jihacheol-yeogi eodiyeyo?' },
  { scenario: 'transit', zh: '请带我去这个地址。', local: '이 주소로 가 주세요.', pronunciation: 'I jusoro ga juseyo.' },
  { scenario: 'transit', zh: '请问哪个出口有电梯？', local: '엘리베이터가 있는 출구가 어디예요?', pronunciation: 'Ellibeiteoga inneun chulguga eodiyeyo?' },
  { scenario: 'transit', zh: '请帮我给 T-money 交通卡充值。', local: '티머니 카드 충전해 주세요.', pronunciation: 'Timeoni kadeu chungjeonhae juseyo.' },
  { scenario: 'transit', zh: '这趟车去明洞/弘大吗？', local: '이 버스(열차)는 목적지에 가나요?', pronunciation: 'I beoseu-neun mokjeokjie ganayo?' },
  { scenario: 'transit', zh: '请问行李寄存柜在哪里？', local: '물품 보관함이 어디에 있어요?', pronunciation: 'Mulpum bogwanhami eodie isseoyo?' },
  // dining
  { scenario: 'dining', zh: '我们两位，请问有空位吗？', local: '두 명인데 자리 있나요?', pronunciation: 'Du myeong-inde jari innayo?' },
  { scenario: 'dining', zh: '请问有中文菜单吗？', local: '중국어 메뉴판 있나요?', pronunciation: 'Junggugeo menyupan innayo?' },
  { scenario: 'dining', zh: '请推荐你们的招牌菜。', local: '가장 인기 있는 메뉴 추천해 주세요.', pronunciation: 'Gajang ingi inneun menyu chucheonhae juseyo.' },
  { scenario: 'dining', zh: '请不要放太辣，谢谢。', local: '안 맵게 해 주세요.', pronunciation: 'An maepge hae juseyo.' },
  { scenario: 'dining', zh: '麻烦结账，谢谢。', local: '계산해 주세요.', pronunciation: 'Gyesanhae juseyo.' },
  { scenario: 'dining', zh: '可以打包带走吗？', local: '포장해 주실 수 있나요?', pronunciation: 'Pojanghae jusil su innayo?' },
  // hotel
  { scenario: 'hotel', zh: '我要办理入住，这是护照。', local: '체크인 부탁드립니다. 여권 여기 있습니다.', pronunciation: 'Chekeu-in butakdeurimnida.' },
  { scenario: 'hotel', zh: '可以免费寄存行李吗？', local: '짐을 맡길 수 있나요?', pronunciation: 'Jimeul matgil su innayo?' },
  { scenario: 'hotel', zh: '请问 Wi-Fi 密码是多少？', local: '와이파이 비밀번호가 뭐예요?', pronunciation: 'Waipai bimilbeonhoga mwoyeyo?' },
  { scenario: 'hotel', zh: '请帮我多拿两条毛巾。', local: '수건 두 장만 더 주세요.', pronunciation: 'Sugeon du jangman deo juseyo.' },
  { scenario: 'hotel', zh: '请帮我叫一辆去机场的出租车。', local: '공항 가는 택시 불러 주실 수 있나요?', pronunciation: 'Gonghang ganeun taeksi bulleo jusil su innayo?' },
  { scenario: 'hotel', zh: '可以延迟退房吗？', local: '레이트 체크아웃 가능한가요?', pronunciation: 'Reiteu chekeu-aut ganeunghangayo?' },
  // shopping
  { scenario: 'shopping', zh: '请问可以当场退税（Tax Refund）吗？', local: '즉시 환급(택스 리펀) 되나요?', pronunciation: 'Jeuksi hwangeup doenayo?' },
  { scenario: 'shopping', zh: '这是护照，请帮我开退税单。', local: '여권입니다. 택스 리펀 영수증 부탁드려요.', pronunciation: 'Yeogwon-imnida. Taekseu ripeon butakdeuryeoyo.' },
  { scenario: 'shopping', zh: '有其他尺码或新的吗？', local: '다른 사이즈나 새 상품 있나요?', pronunciation: 'Dareun saijeuna sae sangpum innayo?' },
  { scenario: 'shopping', zh: '可以用支付宝/微信支付吗？', local: '알리페이나 위챗페이 결제 되나요?', pronunciation: 'Allipeina Wichaetpei gyeolje doenayo?' },
  { scenario: 'shopping', zh: '请按韩元直接刷卡。', local: '원화로 결제해 주세요.', pronunciation: 'Wonhwaro gyeoljehae juseyo.' },
  { scenario: 'shopping', zh: '请给我一个袋子。', local: '봉투 하나 주세요.', pronunciation: 'Bongtu hana juseyo.' },
  // emergency
  { scenario: 'emergency', zh: '请帮帮我！', local: '도와주세요!', pronunciation: 'Dowajuseyo!' },
  { scenario: 'emergency', zh: '我的护照丢了，请帮我报警。', local: '여권을 잃어버렸어요. 경찰에 신고해 주세요.', pronunciation: 'Yeogwoneul ireobeoryeosseoyo.' },
  { scenario: 'emergency', zh: '我身体不舒服，需要去医院。', local: '몸이 너무 아파요. 병원에 가야 해요.', pronunciation: 'Momi neomu apayo. Byeongwone gaya haeyo.' },
  { scenario: 'emergency', zh: '请帮我拨打 1330 韩国旅游中文热线。', local: '1330 관광안내전화(중국어) 연결 부탁드려요.', pronunciation: '1330 gwangwang annae jeonhwa.' },
  { scenario: 'emergency', zh: '请帮我联系中国大使馆。', local: '중국 대사관에 연락하고 싶어요.', pronunciation: 'Jungguk daesagwane yeollakhago sipeoyo.' },
  { scenario: 'emergency', zh: '我把东西落下了。', local: '물건을 놓고 내렸어요.', pronunciation: 'Mulgeoneul noko naeryeosseoyo.' },
  // tickets
  { scenario: 'tickets', zh: '请给我两张成人票。', local: '성인 티켓 두 장 주세요.', pronunciation: 'Seongin tiket du jang juseyo.' },
  { scenario: 'tickets', zh: '我已在线预约，这是二维码。', local: '온라인으로 예약했습니다. QR코드 여기 있어요.', pronunciation: 'Ollaineuro yeyakhaetseumnida.' },
  { scenario: 'tickets', zh: '请问最晚几点入场？', local: '마지막 입장 시간이 몇 시예요?', pronunciation: 'Majimak ipjang sigani myeot siyeyo?' },
  { scenario: 'tickets', zh: '有中文语音导览吗？', local: '중국어 오디오 가이드 있나요?', pronunciation: 'Junggugeo odio gaideu innayo?' },
  { scenario: 'tickets', zh: '请问可以拍照吗？', local: '사진 찍어도 되나요?', pronunciation: 'Sajin jjigeodo doenayo?' },
  { scenario: 'tickets', zh: '请问门票可以刷卡吗？', local: '카드로 결제 가능한가요?', pronunciation: 'Kadeuro gyeolje ganeunghangayo?' },
];

const TH_PHRASES: SurvivalPhrase[] = [
  // transit
  { scenario: 'transit', zh: '请问最近的轻轨/地铁站怎么走？', local: 'สถานีรถไฟฟ้า (BTS/MRT) ที่ใกล้ที่สุดไปทางไหนครับ/คะ?', pronunciation: 'Sathani rotfaifa thi klai thisut pai thang nai?' },
  { scenario: 'transit', zh: '请打表计费，谢谢。', local: 'กรุณากดมิเตอร์ด้วยครับ/คะ', pronunciation: 'Karuna kot miter duai khrap/kha.' },
  { scenario: 'transit', zh: '请送我去这个地址。', local: 'ไปตามที่อยู่นี้ครับ/คะ', pronunciation: 'Pai tam thi-yu ni khrap/kha.' },
  { scenario: 'transit', zh: '去机场走高速吗？过路费多少钱？', local: 'ไปสนามบินขึ้นทางด่วนไหม ค่าทางด่วนเท่าไหร่?', pronunciation: 'Pai sanambin khuen thangduan mai?' },
  { scenario: 'transit', zh: '请在这里停车，谢谢。', local: 'จอดตรงนี้ได้เลยครับ/คะ ขอบคุณ', pronunciation: 'Chot trong ni dai loei, khopkhun.' },
  { scenario: 'transit', zh: '请问哪个出口有电梯？', local: 'ทางออกไหนมีลิฟต์ครับ/คะ?', pronunciation: 'Thang-ok nai mi lift?' },
  // dining
  { scenario: 'dining', zh: '我们两位，请问有座位吗？', local: 'มา 2 คน มีโต๊ะว่างไหมครับ/คะ?', pronunciation: 'Ma song khon, mi to wang mai?' },
  { scenario: 'dining', zh: '不要放辣 / 微辣，谢谢。', local: 'ไม่เผ็ด / เผ็ดน้อยครับ/คะ', pronunciation: 'Mai phet / Phet noi khrap/kha.' },
  { scenario: 'dining', zh: '不要香菜，谢谢。', local: 'ไม่ใส่ผักชีครับ/คะ', pronunciation: 'Mai sai phakchi khrap/kha.' },
  { scenario: 'dining', zh: '请推荐你们的招牌菜。', local: 'ช่วยแนะนำเมนูเด็ดของร้านหน่อยครับ/คะ', pronunciation: 'Chuai naenam menu det khong ran noi.' },
  { scenario: 'dining', zh: '麻烦买单，谢谢。', local: 'เช็คบิลด้วยครับ/คะ', pronunciation: 'Check bin duai khrap/kha.' },
  { scenario: 'dining', zh: '请问有中文或图片菜单吗？', local: 'มีเมนูภาษาจีนหรือเมนูรูปภาพไหมครับ/คะ?', pronunciation: 'Mi menu phasa chin rue rupphap mai?' },
  // hotel
  { scenario: 'hotel', zh: '你好，我要办理入住。', local: 'สวัสดีครับ/คะ มาเช็คอินครับ/คะ', pronunciation: 'Sawatdi, ma check-in khrap/kha.' },
  { scenario: 'hotel', zh: '可以免费寄存行李吗？', local: 'ฝากกระเป๋าไว้ได้ไหมครับ/คะ?', pronunciation: 'Fak krapao wai dai mai?' },
  { scenario: 'hotel', zh: '请问 Wi-Fi 密码是多少？', local: 'รหัส Wi-Fi คืออะไรครับ/คะ?', pronunciation: 'Rahat Wi-Fi khue arai?' },
  { scenario: 'hotel', zh: '请帮我多送两瓶饮用水。', local: 'ขอน้ำดื่มเพิ่ม 2 ขวดครับ/คะ', pronunciation: 'Kho namduem phoem song khuat.' },
  { scenario: 'hotel', zh: '可以帮我叫一辆 Grab 或出租车吗？', local: 'ช่วยเรียกแท็กซี่ไปสนามบินให้หน่อยได้ไหม?', pronunciation: 'Chuai riak taxi pai sanambin hai noi dai mai?' },
  { scenario: 'hotel', zh: '可以延迟一小时退房吗？', local: 'ขอเช็คเอาท์ช้ากว่ากำหนด 1 ชั่วโมงได้ไหม?', pronunciation: 'Kho check-out cha kwa kamnot nueng chuamong dai mai?' },
  // shopping
  { scenario: 'shopping', zh: '请问支持游客退税（VAT Refund）吗？', local: 'ร้านนี้ทำคืนภาษี (VAT Refund) ได้ไหมครับ/คะ?', pronunciation: 'Ran ni tham khuen phasi dai mai?' },
  { scenario: 'shopping', zh: '请问这个多少钱？可以便宜一点吗？', local: 'อันนี้เท่าไหร่ครับ/คะ ลดได้ไหม?', pronunciation: 'An ni thaorai? Lot dai mai?' },
  { scenario: 'shopping', zh: '可以用支付宝/微信或刷卡吗？', local: 'จ่ายด้วย Alipay หรือบัตรเครดิตได้ไหม?', pronunciation: 'Chai duai Alipay rue bat credit dai mai?' },
  { scenario: 'shopping', zh: '请按泰铢刷卡结算。', local: 'กรุณาตัดบัตรเป็นเงินบาทไทย', pronunciation: 'Karuna tat bat pen ngoen bat Thai.' },
  { scenario: 'shopping', zh: '有其他尺码吗？', local: 'มีไซส์อื่นไหมครับ/คะ?', pronunciation: 'Mi size uen mai?' },
  { scenario: 'shopping', zh: '请帮我打包好，谢谢。', local: 'ช่วยห่อให้เรียบร้อยหน่อยครับ/คะ', pronunciation: 'Chuai ho hai riaproi noi.' },
  // emergency
  { scenario: 'emergency', zh: '请帮帮我！', local: 'ช่วยด้วยครับ/คะ!', pronunciation: 'Chuai duai khrap/kha!' },
  { scenario: 'emergency', zh: '请帮我拨打泰国旅游警察 1155（有中文）。', local: 'ช่วยโทรแจ้งตำรวจท่องเที่ยว 1155 ให้หน่อย', pronunciation: 'Chuai tho chaeng tamruat thongthiao 1155.' },
  { scenario: 'emergency', zh: '我的护照丢了，需要报警。', local: 'พาสปอร์ตหายครับ/คะ ต้องไปแจ้งความ', pronunciation: 'Passport hai, tong pai chaeng khwam.' },
  { scenario: 'emergency', zh: '我身体不舒服，请送我去医院。', local: 'ไม่สบายมาก ช่วยพาไปโรงพยาบาลหน่อย', pronunciation: 'Mai sabai mak, chuai pha pai rongphayaban noi.' },
  { scenario: 'emergency', zh: '请帮我联系中国大使馆。', local: 'ช่วยติดต่อสถานทูตจีนให้หน่อยครับ/คะ', pronunciation: 'Chuai titto sathanthut Chin hai noi.' },
  { scenario: 'emergency', zh: '我把包落在车上了。', local: 'ลืมกระเป๋าไว้บนรถครับ/คะ', pronunciation: 'Luem krapao wai bon rot.' },
  // tickets
  { scenario: 'tickets', zh: '请给我两张成人门票。', local: 'ขอซื้อตั๋วผู้ใหญ่ 2 ใบครับ/คะ', pronunciation: 'Kho sue tua phuyai song bai.' },
  { scenario: 'tickets', zh: '我已经在网上订好票了。', local: 'จองตั๋วออนไลน์ไว้แล้ว นี่คือ QR Code', pronunciation: 'Chong tua online wai laeo, ni khue QR Code.' },
  { scenario: 'tickets', zh: '请问最晚几点入场？', local: 'เปิดให้เข้าชมรอบสุดท้ายกี่โมงครับ/คะ?', pronunciation: 'Poet hai khao chom rop sutthai ki mong?' },
  { scenario: 'tickets', zh: '请问有中文导览吗？', local: 'มีเครื่องบรรยายภาษาจีนไหมครับ/คะ?', pronunciation: 'Mi khrueang banyai phasa Chin mai?' },
  { scenario: 'tickets', zh: '请问着装有要求吗（如进寺庙）？', local: 'เข้าไปข้างในต้องแต่งกายอย่างไรครับ/คะ?', pronunciation: 'Khao pai khang nai tong taengkai yangrai?' },
  { scenario: 'tickets', zh: '请问里面可以拍照吗？', local: 'ข้างในถ่ายรูปได้ไหมครับ/คะ?', pronunciation: 'Khang nai thai rup dai mai?' },
];

export const COUNTRY_SURVIVAL_MAP: Record<string, CountrySurvivalProfile> = {
  jp: {
    policyId: 'jp',
    countryZh: '日本',
    langCode: 'ja-JP',
    langLabel: '日语',
    emergency: {
      police: '110',
      ambulance: '119',
      touristHotline: '050-3816-2787（JNTO 24h 中文热线）',
      embassyHotline: '+81-3-6450-2195',
      embassyName: '中国驻日本大使馆领事保护',
    },
    paymentMix: {
      cashPercent: 25,
      cardPercent: 45,
      mobilePercent: 30,
      note: '大型商圈与便利店全支持信用卡/支付宝/微信/Apple Pay 西瓜卡，但拉面老店、寺庙门票与部分乡下巴士仍仅收现金。',
    },
    tippingRule: '无需给小费！强行留现金会被店员追出来归还；部分居酒屋按人头收 300-500 日元小菜席位费（お通し）属正常消费。',
    transitCardGuide: 'iPhone 钱包可直接在线开通并充值 Suica / ICOCA，刷闸机与便利店秒过；安卓或实体卡可在车站自动售票机购买。',
    plugType: '双扁脚 A 型（100V / 50-60Hz），国内两脚插头直插无需转换器，三脚插头需带三转二转换头。',
    localTips: [
      '电车内请将手机调至静音并避免通话，优先席附近礼让老人孕妇',
      '街头垃圾桶极少，建议随身带一个小塑料袋装垃圾回酒店或便利店丢弃',
      '单店免税需满 5,000 日元（不含税），消耗品免税密封袋离境前切勿拆封',
    ],
    phrases: JP_PHRASES,
  },
  sg: {
    policyId: 'sg',
    countryZh: '新加坡',
    langCode: 'en-SG',
    langLabel: '英语 / 中文通用',
    emergency: {
      police: '999',
      ambulance: '995',
      touristHotline: '1800-736-2000',
      embassyHotline: '+65-6475-0165',
      embassyName: '中国驻新加坡大使馆领保',
    },
    paymentMix: {
      cashPercent: 10,
      cardPercent: 55,
      mobilePercent: 35,
      note: '全岛高度无现金化，地铁公交直接刷 Visa/Mastercard 芯片卡或 Apple Pay；仅少量小贩中心摊位偏好现金。',
    },
    tippingRule: '无需额外小费，餐厅账单通常已包含 10% 服务费与 9% 消费税（GST）。',
    transitCardGuide: '无需单买交通卡！直接用支持非接（Contactless）的 Visa/Mastercard 或手机钱包轻触进出 MRT 与巴士。',
    plugType: '英标三方脚 G 型（230V / 50Hz），必须携带英标转换插头。',
    localTips: [
      '地铁公交内严禁饮食（含喝水）与携带榴莲，违者面临高额罚款',
      '室内冷气极足，建议随身备一件轻薄长袖防晒衣/外套',
      '食阁用餐完毕后须自行将餐盘放回回收处（Tray Return）',
    ],
    phrases: EN_PHRASES,
  },
  my: {
    policyId: 'my',
    countryZh: '马来西亚',
    langCode: 'en-MY',
    langLabel: '英语 / 马来语（华人区中文畅通）',
    emergency: {
      police: '999',
      ambulance: '999',
      touristHotline: '+60-3-8891-8000',
      embassyHotline: '+60-3-2164-5301',
      embassyName: '中国驻马来西亚大使馆领保',
    },
    paymentMix: {
      cashPercent: 30,
      cardPercent: 40,
      mobilePercent: 30,
      note: '商场与连锁店普遍支持刷卡和支付宝（接入 DuitNow QR）；夜市、海岛船费与茶室建议备马币现金。',
    },
    tippingRule: '无强制小费习惯，餐厅一般已含 10% 服务费与 6% 税费。',
    transitCardGuide: '打车强烈推荐提前下载 Grab 并绑定信用卡/支付宝；吉隆坡地铁可用 Touch ‘n Go 卡或单程代币。',
    plugType: '英标三方脚 G 型（240V / 50Hz），需带英标转换插头。',
    localTips: [
      '进入清真寺需着装得体（长袖长裤/披肩），门口通常提供免费长袍',
      '吉隆坡/槟城华人众多，点餐沟通中文基本无障碍',
      '热带午后常有阵雨，随身带折叠晴雨伞',
    ],
    phrases: EN_PHRASES,
  },
  th: {
    policyId: 'th',
    countryZh: '泰国',
    langCode: 'th-TH',
    langLabel: '泰语',
    emergency: {
      police: '191',
      ambulance: '1669',
      touristHotline: '1155（24小时中文旅游警察）',
      embassyHotline: '+66-2-245-7010',
      embassyName: '中国驻泰国大使馆领保',
    },
    paymentMix: {
      cashPercent: 45,
      cardPercent: 25,
      mobilePercent: 30,
      note: '7-11、商圈与部分餐厅支持支付宝/微信，但夜市小吃、突突车、海岛与小费仍强烈依赖泰铢现金。',
    },
    tippingRule: '非强制但礼貌性小费常见：泰式按摩或酒店行李员可给 20-50 泰铢纸币（切忌给硬币）。',
    transitCardGuide: '曼谷 BTS（Rabbit 卡）与 MRT（可直接刷 Visa/Mastercard 非接卡）分开计费；打车优先用 Grab 或 Bolt 明码标价。',
    plugType: '两扁脚/两圆脚通用（220V / 50Hz），国内两脚插头可直接插，三脚需转换头。',
    localTips: [
      '入境抽查现金规定：建议随身备等值 10,000-20,000 泰铢现金',
      '进入大皇宫与寺庙严禁穿露肩上衣、短裤或拖鞋',
      '路边出租车尽量要求打表（By Meter），避免一口价宰客',
    ],
    phrases: TH_PHRASES,
  },
  kr: {
    policyId: 'kr',
    countryZh: '韩国',
    langCode: 'ko-KR',
    langLabel: '韩语',
    emergency: {
      police: '112',
      ambulance: '119',
      touristHotline: '1330（24h 中文旅游咨询与翻译）',
      embassyHotline: '+82-2-755-0572',
      embassyName: '中国驻韩国大使馆领保',
    },
    paymentMix: {
      cashPercent: 10,
      cardPercent: 65,
      mobilePercent: 25,
      note: '全韩刷卡普及率极高，明洞/弘大/免税店广泛支持支付宝与微信；仅传统市场摊位与 T-money 充值需现金。',
    },
    tippingRule: '完全不需要给小费，账单标价即为实付金额。',
    transitCardGuide: '便利店购买 T-money 或 WOWPASS 卡并用现金充值，地铁与公交刷卡换乘享优惠；导航务必用 Naver Map 或 KakaoMap（Google 步行导航受限）。',
    plugType: '德标两圆脚 C/F 型（220V / 60Hz），需准备德标转换插头。',
    localTips: [
      'Google Maps 在韩国无法规划步行路线，提前安装 Naver Map 并切换中文',
      '退税认准 Tax Free 标志，满 15,000 韩元即可办理（部分门店支持当场退税）',
      '餐厅通常提供免费自助冰水与小菜，部分烤肉店要求两份起订',
    ],
    phrases: KR_PHRASES,
  },
  id: {
    policyId: 'id',
    countryZh: '印度尼西亚',
    langCode: 'en-US',
    langLabel: '英语 / 印尼语（旅游区英语通用）',
    emergency: {
      police: '110',
      ambulance: '118',
      touristHotline: '+62-361-224-111（巴厘岛旅游警务）',
      embassyHotline: '+62-21-576-4135',
      embassyName: '中国驻印尼大使馆领保',
    },
    paymentMix: {
      cashPercent: 50,
      cardPercent: 40,
      mobilePercent: 10,
      note: '酒店与大型餐厅支持信用卡，但包车司机、景点门票、海滩小店与小费需备印尼盾（IDR）现金。',
    },
    tippingRule: '高档餐厅一般含服务费；包车司机与 SPA 技师建议按服务满意度给 20,000-50,000 印尼盾小费。',
    transitCardGuide: '巴厘岛无地铁，强烈推荐下载 Grab / Gojek 叫车或提前预订正规包车；雅加达可用蓝鸟出租车（Bluebird）。',
    plugType: '欧标两圆脚 C/F 型（230V / 50Hz），需带欧标转换插头。',
    localTips: [
      '严禁饮用自来水，刷牙与饮水尽量使用瓶装矿泉水预防“巴厘肚”',
      '换汇请认准正规银行或大型连锁换汇点（Authorized Money Changer），当面点清钞票',
      '巴厘岛乌布/乌鲁瓦图猴子会抢眼镜手机，切勿手持零食',
    ],
    phrases: EN_PHRASES,
  },
  ae: {
    policyId: 'ae',
    countryZh: '阿联酋',
    langCode: 'en-US',
    langLabel: '英语（全境商务旅游畅通）',
    emergency: {
      police: '999',
      ambulance: '998',
      touristHotline: '901（迪拜旅游警务非紧急热线）',
      embassyHotline: '+971-50-417-6589',
      embassyName: '中国驻阿联酋大使馆领保',
    },
    paymentMix: {
      cashPercent: 15,
      cardPercent: 75,
      mobilePercent: 10,
      note: '迪拜与阿布扎比刷卡与 Apple Pay 覆盖率极高，出租车均支持 POS 机刷卡，仅传统市集需少量迪拉姆现金。',
    },
    tippingRule: '非强制，餐厅账单不含服务费时可酌情留 10% 左右。',
    transitCardGuide: '迪拜地铁在车站购买 Nol 银卡（Silver Card）即可通乘地铁、电车与公交；打车推荐 Careem 或 Uber。',
    plugType: '英标三方脚 G 型（230V / 50Hz），需准备英标转换插头。',
    localTips: [
      '尊重当地宗教礼仪，公共场合避免过度亲密举止与酒后失态',
      '拍摄当地人（尤其女性）前务必征得对方同意',
      '夏季室外极热但室内冷气强劲，注意防晒补水与温差',
    ],
    phrases: EN_PHRASES,
  },
  eu: {
    policyId: 'eu',
    countryZh: '申根区（欧洲）',
    langCode: 'en-GB',
    langLabel: '英语（欧洲旅游区通用）',
    emergency: {
      police: '112',
      ambulance: '112',
      touristHotline: '112（全欧盟统一免费紧急求助）',
      embassyHotline: '+33-1-5375-8840',
      embassyName: '中国驻法国大使馆领保（欧盟通用请拨 12308）',
    },
    paymentMix: {
      cashPercent: 20,
      cardPercent: 70,
      mobilePercent: 10,
      note: 'Visa/Mastercard 芯片卡与 Apple Pay 几乎全覆盖；部分德国/意大利小餐馆或投币洗手间仍需备少量欧元零钱。',
    },
    tippingRule: '多数欧洲国家账单已含服务费，若对正餐服务满意可凑整或留 5%-10% 现金小费。',
    transitCardGuide: '跨城高铁优先在各铁路官网/Omio 提前购票；市内地铁务必留意纸质票进站前需打孔检票（Validate），逃票罚款极重。',
    plugType: '欧标两圆脚 C/F 型（230V / 50Hz；瑞士需 J 型转换头），必备欧标转换插头。',
    localTips: [
      '巴黎、罗马、巴塞罗那等热门景区与地铁警惕扒手，背包前背、手机加挂绳',
      '离开欧盟最后一个国家机场时统一办理海关盖章与退税（留足 3 小时以上）',
      '刷卡遇到 DCC 询问是否按人民币结算时，务必选欧元（EUR）避免高额汇率差',
    ],
    phrases: EN_PHRASES,
  },
  us: {
    policyId: 'us',
    countryZh: '美国',
    langCode: 'en-US',
    langLabel: '英语',
    emergency: {
      police: '911',
      ambulance: '911',
      touristHotline: '311（主要城市市政非紧急咨询）',
      embassyHotline: '+1-202-495-2216',
      embassyName: '中国驻美国大使馆领保',
    },
    paymentMix: {
      cashPercent: 10,
      cardPercent: 80,
      mobilePercent: 10,
      note: '信用卡（Visa/Mastercard/Amex）与 Apple Pay 几乎通行所有场景；备少量 1/5 美元小钞用于酒店小费即可。',
    },
    tippingRule: '强小费文化！坐堂正餐通常给税前 15%-20%（晚餐 18%-20%）；酒店搬运行李约 $2-$5/件，快餐柜台自取可不给。',
    transitCardGuide: '纽约地铁可直接刷非接信用卡/Apple Pay（OMNY）；旧金山湾区用 Clipper 卡；跨区出行优先 Uber/Lyft 或租车。',
    plugType: '美标两扁一圆 A/B 型（120V / 60Hz），国内两扁脚插头直插，三脚需带转换头。',
    localTips: [
      '商品标价均不含消费税（Sales Tax），结账时会按州税率另加 0%-10%+',
      '自驾停车务必看清路边标识与咪表时间，车内切勿留任何可见背包或电子设备',
      '赴美医疗费用极高，出发前务必购买足额境外旅游医疗险',
    ],
    phrases: EN_PHRASES,
  },
  uk: {
    policyId: 'uk',
    countryZh: '英国',
    langCode: 'en-GB',
    langLabel: '英语',
    emergency: {
      police: '999',
      ambulance: '999',
      touristHotline: '101（非紧急警务）/ 111（NHS 医疗咨询）',
      embassyHotline: '+44-20-7299-8435',
      embassyName: '中国驻英国大使馆领保',
    },
    paymentMix: {
      cashPercent: 5,
      cardPercent: 80,
      mobilePercent: 15,
      note: '伦敦及大城市几乎全面无现金（Cashless），部分咖啡馆与公交甚至拒收现金，强烈建议准备芯片信用卡与 Apple Pay。',
    },
    tippingRule: '伦敦多数餐厅会自动加收 12.5% 可选服务费（Optional Service Charge），若账单已含则无需另给。',
    transitCardGuide: '伦敦地铁与红巴士无需买 Oyster 卡，直接用非接芯片卡或 Apple Pay 刷卡，自动享每日封顶价（Daily Cap）。',
    plugType: '英标三方脚 G 型（230V / 50Hz），必须带英标转换插头。',
    localTips: [
      '右舵靠左行驶，过马路务必先看右侧来车（地面常印有 LOOK RIGHT 提示）',
      '天气多变阵雨频繁，轻便防风冲锋衣比雨伞更实用',
      '英国已取消面向普通游客的零售 VAT 机场现金退税，购物前可留意最新免税直邮政策',
    ],
    phrases: EN_PHRASES,
  },
  au: {
    policyId: 'au',
    countryZh: '澳大利亚',
    langCode: 'en-AU',
    langLabel: '英语',
    emergency: {
      police: '000',
      ambulance: '000',
      touristHotline: '131 444（非紧急警务）',
      embassyHotline: '+61-2-6228-3948',
      embassyName: '中国驻澳大利亚大使馆领保',
    },
    paymentMix: {
      cashPercent: 10,
      cardPercent: 80,
      mobilePercent: 10,
      note: '信用卡与 Apple Pay 高度普及（部分小店刷卡会加收 1%-1.5% 手续费 Surcharge）。',
    },
    tippingRule: '无强制小费文化，但周末或公共节假日部分餐厅会收 10%-15% 假日附加费（Public Holiday Surcharge）。',
    transitCardGuide: '悉尼地铁/轮渡/公交可直接刷非接信用卡或 Apple Pay（无需另买 Opal 卡）；墨尔本市区免费电车区（Free Tram Zone）免费乘坐，出区需 Myki 卡。',
    plugType: '澳标三扁脚 I 型（230V / 50Hz），与国内三脚插头完全通用，但两脚直插需带转换头。',
    localTips: [
      '澳洲生物安全检疫世界最严，任何肉类、蛋奶、水果、种子、中药材必须如实申报或勿带',
      '紫外线极强，即使阴天也建议涂抹 SPF50+ 防晒霜并戴墨镜',
      '右舵靠左行驶，自驾严禁超速且环岛礼让右侧车辆',
    ],
    phrases: EN_PHRASES,
  },
  ca: {
    policyId: 'ca',
    countryZh: '加拿大',
    langCode: 'en-CA',
    langLabel: '英语（魁北克通用法语/英语）',
    emergency: {
      police: '911',
      ambulance: '911',
      touristHotline: '311（城市市政服务热线）',
      embassyHotline: '+1-613-562-1616',
      embassyName: '中国驻加拿大大使馆领保',
    },
    paymentMix: {
      cashPercent: 10,
      cardPercent: 80,
      mobilePercent: 10,
      note: '刷卡与 Apple Pay 覆盖绝大多数商户；备少量加元现金用于小费或国家公园小摊即可。',
    },
    tippingRule: '餐厅坐堂消费普遍需给税前 15%-18% 小费，POS 机结账界面会直接提示比例选项。',
    transitCardGuide: '温哥华 SkyTrain/公交支持直接刷非接信用卡/Apple Pay（Compass）；多伦多用 Presto 卡或非接刷卡。',
    plugType: '美标两扁一圆 A/B 型（120V / 60Hz），国内两脚插头直插，三脚需转换头。',
    localTips: [
      '标价同样不含消费税（GST/PST/HST，按省份 5%-15% 不等）',
      '班夫/贾斯珀国家公园徒步务必购买 Parks Canada 门票并留意野生动物安全距离',
      '冬季出行温差极大，室内暖气足，采用洋葱式分层穿搭',
    ],
    phrases: EN_PHRASES,
  },
};

export function getCountrySurvivalProfile(policyId: string): CountrySurvivalProfile {
  return COUNTRY_SURVIVAL_MAP[policyId] ?? COUNTRY_SURVIVAL_MAP.jp;
}
