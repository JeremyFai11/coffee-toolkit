export const referenceLibraryMeta = {
  version: '1.0.0',
  updatedAt: '2026-07-28',
  note: '產地、品種與處理法只提供背景及常見傾向；實際杯中表現亦受微氣候、批次、處理細節、烘焙、用水及沖煮影響。'
};

export const referenceSources = {
  ico: {
    name: 'International Coffee Organization',
    shortName: 'ICO',
    url: 'https://ico.org/resources/about-economics-and-statistics/'
  },
  wcr: {
    name: 'World Coffee Research Coffee Varieties Catalog',
    shortName: 'WCR 品種目錄',
    url: 'https://varieties.worldcoffeeresearch.org/'
  },
  cqi: {
    name: 'Coffee Quality Institute Post-Harvest Processing',
    shortName: 'CQI 處理法資源',
    url: 'https://www.coffeeinstitute.org/education/processing'
  },
  sca: {
    name: 'Specialty Coffee Association — The Fermentation Effect',
    shortName: 'SCA 發酵文章',
    url: 'https://sca.coffee/sca-news/25-magazine/issue-10/english/the-fermentation-effect-25-magazine-issue-10-bw558'
  }
};

function makeOrigin({
  id,
  title,
  englishName,
  regions,
  varieties,
  processes,
  description,
  tendencies,
  caution = '同一國家內不同產區、海拔、品種與批次可以有很大差異。'
}) {
  return {
    id: `origin-${id}`,
    category: 'origin',
    categoryLabel: '產地',
    title,
    subtitle: englishName,
    formValue: englishName,
    description,
    facts: [
      { label: '常見產區', value: regions.join('、') },
      { label: '常見品種', value: varieties.join('、') },
      { label: '常見處理', value: processes.join('、') }
    ],
    tendencies,
    caution,
    sourceIds: ['ico', 'wcr']
  };
}

function makeVariety({
  id,
  title,
  subtitle,
  found,
  description,
  tendencies,
  caution = '品種不是風味保證；種植環境、處理、烘焙及沖煮同樣重要。'
}) {
  return {
    id: `variety-${id}`,
    category: 'variety',
    categoryLabel: '品種',
    title,
    subtitle,
    formValue: title,
    description,
    facts: [{ label: '常見地區', value: found }],
    tendencies,
    caution,
    sourceIds: ['wcr']
  };
}

function makeProcess({
  id,
  title,
  englishName,
  description,
  steps,
  tendencies,
  caution
}) {
  return {
    id: `process-${id}`,
    category: 'process',
    categoryLabel: '處理法',
    title,
    subtitle: englishName,
    formValue: englishName,
    description,
    facts: [{ label: '概略流程', value: steps }],
    tendencies,
    caution,
    sourceIds: ['cqi', 'sca']
  };
}

export const coffeeOrigins = [
  makeOrigin({
    id: 'ethiopia',
    title: '埃塞俄比亞',
    englishName: 'Ethiopia',
    regions: ['Sidama', 'Yirgacheffe', 'Guji', 'Limu'],
    varieties: ['Ethiopian landraces', 'JARC 74110', 'JARC 74112'],
    processes: ['Washed', 'Natural'],
    description: '擁有非常多樣的地方品種與產區。批次名稱有時來自產區、合作社、處理站或村落，閱讀標籤時宜一併理解。',
    tendencies: ['花香', '柑橘', '核果', '茶感']
  }),
  makeOrigin({
    id: 'kenya',
    title: '肯尼亞',
    englishName: 'Kenya',
    regions: ['Nyeri', 'Kirinyaga', 'Embu', 'Murang’a'],
    varieties: ['SL28', 'SL34', 'Ruiru 11', 'Batian'],
    processes: ['Washed', 'Natural（較少見）'],
    description: '小農常把咖啡果送到集中處理站。標籤上的工廠、合作社及郡名，都可能是理解批次的重要線索。',
    tendencies: ['明亮酸質', '黑加侖子', '柑橘', '多汁感']
  }),
  makeOrigin({
    id: 'colombia',
    title: '哥倫比亞',
    englishName: 'Colombia',
    regions: ['Huila', 'Nariño', 'Cauca', 'Tolima', 'Antioquia'],
    varieties: ['Caturra', 'Castillo', 'Colombia', 'Bourbon'],
    processes: ['Washed', 'Natural', 'Experimental fermentation'],
    description: '跨越多個山區與收成期，產地差異很大。傳統水洗與各式控制發酵批次並存。',
    tendencies: ['焦糖甜感', '紅色水果', '柑橘', '朱古力']
  }),
  makeOrigin({
    id: 'brazil',
    title: '巴西',
    englishName: 'Brazil',
    regions: ['Minas Gerais', 'Cerrado Mineiro', 'Mogiana', 'Espírito Santo'],
    varieties: ['Mundo Novo', 'Catuaí', 'Yellow Bourbon', 'Arara'],
    processes: ['Natural', 'Pulped Natural', 'Washed'],
    description: '產區規模與栽培系統非常多元，既有大型機械化農場，也有小型特色批次。',
    tendencies: ['堅果', '朱古力', '焦糖', '圓潤口感']
  }),
  makeOrigin({
    id: 'guatemala',
    title: '危地馬拉',
    englishName: 'Guatemala',
    regions: ['Huehuetenango', 'Antigua', 'Atitlán', 'Cobán'],
    varieties: ['Bourbon', 'Caturra', 'Catuaí', 'Pache'],
    processes: ['Washed', 'Natural', 'Honey'],
    description: '火山、高原與不同降雨環境形成多種產區風格；水洗仍是常見標示。',
    tendencies: ['可可', '柑橘', '香料', '焦糖']
  }),
  makeOrigin({
    id: 'costa-rica',
    title: '哥斯達黎加',
    englishName: 'Costa Rica',
    regions: ['Tarrazú', 'West Valley', 'Central Valley', 'Brunca'],
    varieties: ['Caturra', 'Catuaí', 'Villa Sarchi', 'SL28'],
    processes: ['Honey', 'Washed', 'Natural'],
    description: '微型處理廠常以不同蜜處理與乾燥方式建立批次特色；蜜處理顏色名稱並非全球統一標準。',
    tendencies: ['甜橙', '核果', '蜂蜜感', '乾淨甜感']
  }),
  makeOrigin({
    id: 'panama',
    title: '巴拿馬',
    englishName: 'Panama',
    regions: ['Boquete', 'Volcán', 'Renacimiento'],
    varieties: ['Gesha', 'Caturra', 'Catuaí', 'Pacamara'],
    processes: ['Washed', 'Natural', 'Anaerobic'],
    description: '西部高地有多個精品咖啡產區；Gesha 令當地廣為人知，但並非所有巴拿馬咖啡都是同一風格。',
    tendencies: ['花香', '柑橘', '熱帶水果', '細緻茶感']
  }),
  makeOrigin({
    id: 'rwanda',
    title: '盧旺達',
    englishName: 'Rwanda',
    regions: ['Western Province', 'Southern Province', 'Northern Province', 'Lake Kivu'],
    varieties: ['Red Bourbon'],
    processes: ['Washed', 'Natural', 'Honey'],
    description: '小農與水洗站構成重要生產模式，批次可按處理站、區域或合作社識別。',
    tendencies: ['紅色水果', '柑橘', '茶感', '焦糖甜感']
  }),
  makeOrigin({
    id: 'burundi',
    title: '布隆迪',
    englishName: 'Burundi',
    regions: ['Kayanza', 'Ngozi', 'Muyinga', 'Gitega'],
    varieties: ['Bourbon'],
    processes: ['Washed', 'Natural'],
    description: '咖啡常由小農送往集中水洗站；處理站與丘陵名稱有助追蹤批次背景。',
    tendencies: ['柑橘', '紅色水果', '茶感', '柔和香料']
  }),
  makeOrigin({
    id: 'indonesia',
    title: '印尼',
    englishName: 'Indonesia',
    regions: ['Sumatra', 'Java', 'Sulawesi', 'Bali', 'Flores'],
    varieties: ['Typica groups', 'Catimor groups', 'S795'],
    processes: ['Wet Hulled', 'Washed', 'Natural'],
    description: '群島內的氣候、品種與處理差異很大。濕刨法常見於蘇門答臘，但不能代表所有印尼咖啡。',
    tendencies: ['香料', '草本', '深色水果', '厚實口感']
  }),
  makeOrigin({
    id: 'yemen',
    title: '也門',
    englishName: 'Yemen',
    regions: ['Haraz', 'Bani Matar', 'Hayma', 'Ibb'],
    varieties: ['Yemeni landraces'],
    processes: ['Natural'],
    description: '傳統山區梯田與日曬處理具有悠久歷史；地方品種命名及批次追溯方式可因供應鏈而異。',
    tendencies: ['乾果', '香料', '可可', '酒香感']
  }),
  makeOrigin({
    id: 'taiwan',
    title: '台灣',
    englishName: 'Taiwan',
    regions: ['Alishan', 'Gukeng', 'Nantou', 'Taitung'],
    varieties: ['Typica', 'SL34', 'Gesha', 'Catuaí'],
    processes: ['Washed', 'Natural', 'Honey'],
    description: '產量相對有限，但種植區與處理實驗多樣。選購時可留意莊園、海拔、品種及處理批次。',
    tendencies: ['花香', '茶感', '柑橘', '細緻甜感']
  })
];

export const coffeeVarieties = [
  makeVariety({ id: 'typica', title: 'Typica', subtitle: '鐵皮卡品種群', found: '拉丁美洲、亞洲及其他產區', description: '歷史悠久、分布廣泛的阿拉比卡品種群，亦衍生出多個地方選拔或相關品種。', tendencies: ['乾淨', '甜感', '細緻酸質'] }),
  makeVariety({ id: 'bourbon', title: 'Bourbon', subtitle: '波旁品種群', found: '拉丁美洲、東非及其他產區', description: '重要的阿拉比卡品種群，常見紅果、黃果等名稱；多個現代品種與其有親緣關係。', tendencies: ['甜感', '圓潤', '果香'] }),
  makeVariety({ id: 'caturra', title: 'Caturra', subtitle: 'Bourbon 自然突變', found: '哥倫比亞、中美洲、巴西', description: '株型較矮，曾廣泛用於拉丁美洲栽培與育種。', tendencies: ['明亮酸質', '焦糖', '平衡'] }),
  makeVariety({ id: 'catuai', title: 'Catuaí', subtitle: 'Mundo Novo × Caturra', found: '巴西、中美洲', description: '株型緊湊並有多個選系，常見紅果與黃果名稱。', tendencies: ['甜感', '堅果', '溫和果酸'] }),
  makeVariety({ id: 'mundo-novo', title: 'Mundo Novo', subtitle: 'Typica × Bourbon 自然雜交後代', found: '巴西及拉丁美洲', description: '在巴西廣泛種植，植株較高、具多個選系。', tendencies: ['朱古力', '堅果', '厚實甜感'] }),
  makeVariety({ id: 'gesha', title: 'Gesha', subtitle: '亦常拼作 Geisha', found: '埃塞俄比亞來源；巴拿馬、哥倫比亞及多國栽培', description: '名稱下可能包含不同材料；巴拿馬精品批次令其中部分選系廣受注意。', tendencies: ['花香', '柑橘', '茶感'], caution: '「Gesha」名稱本身不能確認遺傳身份或杯中質素，仍需查看來源與批次。' }),
  makeVariety({ id: 'sl28', title: 'SL28', subtitle: '肯尼亞選拔品種', found: '肯尼亞、東非及部分新興產區', description: '由肯尼亞育種歷史中的選拔工作而來，現亦見於其他精品產區。', tendencies: ['黑加侖子', '柑橘', '多汁酸質'] }),
  makeVariety({ id: 'sl34', title: 'SL34', subtitle: '肯尼亞選拔品種', found: '肯尼亞及部分其他產區', description: '在肯尼亞常與 SL28 同時出現，兩者是不同品種，不能只以「SL」概括。', tendencies: ['深色水果', '甜感', '厚實口感'] }),
  makeVariety({ id: 'pacamara', title: 'Pacamara', subtitle: 'Pacas × Maragogipe', found: '薩爾瓦多、中美洲及其他產區', description: '由薩爾瓦多育成，豆粒常較大，但外觀大小不能單獨確認品種。', tendencies: ['熱帶水果', '香料', '飽滿口感'] }),
  makeVariety({ id: 'pacas', title: 'Pacas', subtitle: 'Bourbon 自然突變', found: '薩爾瓦多及中美洲', description: '株型較矮，是 Pacamara 的親本之一。', tendencies: ['甜感', '柑橘', '平衡'] }),
  makeVariety({ id: 'maragogipe', title: 'Maragogipe', subtitle: 'Typica 自然突變', found: '拉丁美洲', description: '常以大豆粒外觀聞名，亦是 Pacamara 的親本之一。', tendencies: ['花香', '柔和酸質', '茶感'] }),
  makeVariety({ id: 'villa-sarchi', title: 'Villa Sarchi', subtitle: 'Bourbon 自然突變', found: '哥斯達黎加及中美洲', description: '在哥斯達黎加發現的矮生材料，亦用於後續育種。', tendencies: ['甜感', '柑橘', '柔和果香'] }),
  makeVariety({ id: 'pache', title: 'Pache', subtitle: 'Typica 自然突變', found: '危地馬拉及中美洲', description: '矮生品種，常見於危地馬拉部分產區。', tendencies: ['溫和酸質', '可可', '焦糖'] }),
  makeVariety({ id: 'ruiru-11', title: 'Ruiru 11', subtitle: '肯尼亞複合雜交品種', found: '肯尼亞', description: '為抗病與農藝需要而育成，遺傳背景較複雜。', tendencies: ['柑橘', '紅色水果', '平衡'] }),
  makeVariety({ id: 'batian', title: 'Batian', subtitle: '肯尼亞育成品種', found: '肯尼亞', description: '較新一代的肯尼亞育成品種，目標包括農藝表現與杯中品質。', tendencies: ['明亮酸質', '果香', '甜感'] }),
  makeVariety({ id: 'castillo', title: 'Castillo', subtitle: '哥倫比亞育成品種', found: '哥倫比亞', description: '包含多個區域選系，育種目標包括咖啡葉鏽病抗性與生產表現。', tendencies: ['焦糖', '果香', '平衡'] }),
  makeVariety({ id: 'colombia', title: 'Colombia', subtitle: '哥倫比亞育成品種', found: '哥倫比亞', description: '具複合遺傳背景的抗鏽病品種群，早於 Castillo 推出。', tendencies: ['柑橘', '焦糖', '中等醇厚度'] }),
  makeVariety({ id: 'catimor', title: 'Catimor', subtitle: '常指 Caturra × Timor Hybrid 後代群', found: '亞洲、拉丁美洲及非洲多國', description: '是一組廣泛稱呼，不是單一完全一致的品種；不同選系可有很大差異。', tendencies: ['可可', '香料', '厚實口感'], caution: 'Catimor 是品種群稱呼，不能以名稱推定杯中品質或確切血統。' }),
  makeVariety({ id: 's795', title: 'S795', subtitle: '印度育成品種', found: '印度、印尼及亞洲其他地區', description: '在南亞與東南亞具有重要栽培歷史。', tendencies: ['香料', '甜感', '厚實口感'] }),
  makeVariety({ id: 'ethiopian-landraces', title: 'Ethiopian landraces', subtitle: '埃塞俄比亞地方品種群', found: '埃塞俄比亞', description: '概括多樣的地方材料；「Heirloom」在商業標籤上往往未能指出確切品種。', tendencies: ['花香', '柑橘', '核果'], caution: '「Heirloom／Landrace」是寬泛標示，應避免當作單一品種。' }),
  makeVariety({ id: 'jarc-74110', title: 'JARC 74110', subtitle: '埃塞俄比亞選拔品種', found: '埃塞俄比亞', description: '由埃塞俄比亞研究與選拔工作推出，常見於現代精品批次標示。', tendencies: ['花香', '柑橘', '茶感'] }),
  makeVariety({ id: 'jarc-74112', title: 'JARC 74112', subtitle: '埃塞俄比亞選拔品種', found: '埃塞俄比亞', description: '與 74110 同樣常見於埃塞俄比亞批次，但兩者不是同一品種。', tendencies: ['花香', '核果', '甜感'] })
];

export const coffeeProcesses = [
  makeProcess({
    id: 'washed',
    title: '水洗',
    englishName: 'Washed / Fully Washed',
    description: '通常先去除果皮果肉，再以發酵及／或機械方式移除果膠，清洗後乾燥。',
    steps: '去果皮 → 去果膠／發酵 → 清洗 → 乾燥',
    tendencies: ['清晰度', '明亮酸質', '較易辨認產地差異'],
    caution: '發酵時間、是否浸泡、用水與乾燥方式都會影響結果；「水洗」不是單一固定流程。'
  }),
  makeProcess({
    id: 'natural',
    title: '日曬',
    englishName: 'Natural / Dry Process',
    description: '咖啡果通常以完整果實狀態乾燥，之後才脫去乾果皮及其他外層。',
    steps: '挑選咖啡果 → 完整果實乾燥 → 脫殼',
    tendencies: ['成熟水果', '較厚口感', '發酵感可能較明顯'],
    caution: '乾燥環境、翻動與分選會大幅影響乾淨度；日曬不等於一定較甜或一定帶酒香。'
  }),
  makeProcess({
    id: 'honey',
    title: '蜜處理',
    englishName: 'Honey / Pulped Natural',
    description: '去除果皮後保留部分果膠乾燥；保留量、乾燥速度及地方命名方式可以不同。',
    steps: '去果皮 → 保留部分果膠 → 乾燥 → 脫殼',
    tendencies: ['甜感', '圓潤口感', '果香與清晰度之間的變化'],
    caution: '白、黃、紅、黑蜜等顏色分類並非全球統一，不能只靠顏色名稱判斷果膠比例或味道。'
  }),
  makeProcess({
    id: 'mechanical-demucilage',
    title: '機械去果膠',
    englishName: 'Mechanically Demucilaged',
    description: '利用設備摩擦或擠壓去除果膠，再進行清洗及乾燥，可減少對傳統發酵去膠的依賴。',
    steps: '去果皮 → 機械去果膠 → 清洗 → 乾燥',
    tendencies: ['乾淨', '穩定', '較輕發酵感'],
    caution: '設備設定、殘留果膠與乾燥管理仍會影響品質。'
  }),
  makeProcess({
    id: 'wet-hulled',
    title: '濕刨',
    englishName: 'Wet Hulled / Giling Basah',
    description: '常見於印尼部分地區；咖啡在含水率仍較高時先脫去羊皮層，再繼續乾燥。',
    steps: '去果皮及初步處理 → 初乾 → 高含水率脫羊皮 → 再乾燥',
    tendencies: ['厚實口感', '香料', '草本或泥土調性'],
    caution: '產區、分選與乾燥管理可令杯中表現差異很大，不能代表所有印尼咖啡。'
  }),
  makeProcess({
    id: 'anaerobic-washed',
    title: '低氧發酵水洗',
    englishName: 'Anaerobic Washed',
    description: '在密閉或限制氧氣的環境中發酵，之後去除果膠、清洗及乾燥；實際氧氣控制方式因生產者而異。',
    steps: '咖啡果／去果皮豆密閉發酵 → 清洗 → 乾燥',
    tendencies: ['強烈果香', '香料', '乳酸或發酵調性'],
    caution: '「Anaerobic」不代表完全無氧，也沒有單一業界配方；應查看時間、溫度、容器與原料狀態。'
  }),
  makeProcess({
    id: 'anaerobic-natural',
    title: '低氧發酵日曬',
    englishName: 'Anaerobic Natural',
    description: '完整咖啡果先在限制氧氣的環境發酵，之後以完整果實狀態乾燥。',
    steps: '完整咖啡果密閉發酵 → 日曬／機械乾燥 → 脫殼',
    tendencies: ['熱帶水果', '酒香感', '飽滿甜感'],
    caution: '發酵與乾燥的衛生和控制十分重要；名稱本身不能保證強度、乾淨度或品質。'
  }),
  makeProcess({
    id: 'carbonic-maceration',
    title: '二氧化碳浸漬',
    englishName: 'Carbonic Maceration',
    description: '借鑑葡萄酒概念，把完整咖啡果置於富二氧化碳環境；咖啡生產中的設備與流程並未完全標準化。',
    steps: '完整咖啡果入槽 → 注入／累積二氧化碳 → 控制發酵 → 後續水洗或日曬',
    tendencies: ['高強度果香', '香料', '發酵調性'],
    caution: '應同時閱讀後續乾燥或水洗方法；只寫「CM」不足以完整描述處理。'
  }),
  makeProcess({
    id: 'yeast-inoculated',
    title: '酵母接種發酵',
    englishName: 'Yeast-Inoculated Fermentation',
    description: '加入選定酵母菌株並控制發酵條件，目標可以是提高一致性或引導特定發酵路徑。',
    steps: '準備原料 → 接種酵母 → 控制發酵 → 水洗／日曬及乾燥',
    tendencies: ['較聚焦香氣', '果香', '批次一致性'],
    caution: '杯中效果仍取決於菌株、衛生、溫度、時間、品種及後續乾燥，並非接種便一定更好。'
  }),
  makeProcess({
    id: 'co-fermentation',
    title: '共同發酵',
    englishName: 'Co-fermentation',
    description: '發酵時加入水果、香料、果汁、微生物培養物或其他基質；「共同發酵」在市場上的用法並不一致。',
    steps: '咖啡原料與額外基質／培養物共同發酵 → 後續處理與乾燥',
    tendencies: ['高辨識度香氣', '額外水果或香料聯想', '強烈發酵表現'],
    caution: '透明標示加入物及流程非常重要；不應與只靠咖啡本身發酵的批次混為一談。'
  })
];

export const coffeeReferenceItems = [
  ...coffeeOrigins,
  ...coffeeVarieties,
  ...coffeeProcesses
];

export function referenceCounts() {
  return coffeeReferenceItems.reduce((counts, item) => {
    counts[item.category] += 1;
    return counts;
  }, { origin: 0, variety: 0, process: 0 });
}

function normalizeSearchText(value) {
  return String(value ?? '').normalize('NFKC').toLocaleLowerCase();
}

function referenceSearchText(item) {
  return normalizeSearchText([
    item.title,
    item.subtitle,
    item.formValue,
    item.description,
    item.caution,
    ...item.tendencies,
    ...item.facts.flatMap((fact) => [fact.label, fact.value])
  ].join(' '));
}

export function filterReferenceItems(query = '', category = 'all') {
  const terms = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean);
  return coffeeReferenceItems.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!terms.length) return true;
    const searchable = referenceSearchText(item);
    return terms.every((term) => searchable.includes(term));
  });
}
