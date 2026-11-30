const regions = [
  { id: 'china', label: '中国' },
  { id: 'mesopotamia', label: '两河流域与伊拉克' },
  { id: 'egypt', label: '埃及' },
  { id: 'west-asia', label: '西亚' },
  { id: 'south-asia', label: '南亚' },
  { id: 'greece', label: '希腊与爱琴海' },
  { id: 'rome', label: '罗马与意大利' },
  { id: 'islamic-world', label: '伊斯兰世界' },
  { id: 'europe', label: '欧洲' },
  { id: 'africa', label: '非洲' },
  { id: 'north-africa', label: '北非' },
  { id: 'east-africa', label: '东非' },
  { id: 'central-asia', label: '中亚' },
  { id: 'east-asia', label: '东亚' },
  { id: 'southeast-asia', label: '东南亚' },
  { id: 'west-africa', label: '西非' },
  { id: 'southern-africa', label: '南部非洲' },
  { id: 'americas', label: '美洲' },
  { id: 'global', label: '全球' }
];

const regionByEventId = {
  'pc-sumer-writing': 'mesopotamia',
  hammurabi: 'mesopotamia',
  'pc-persia': 'west-asia',
  'pc-hijra': 'islamic-world',
  'ancient-egypt-unification': 'egypt',
  'indus-cities': 'south-asia',
  'pc-maurya': 'south-asia',
  'indian-independence': 'south-asia',
  'pc-olympics': 'greece',
  'athens-reform': 'greece',
  alexander: 'greece',
  'rome-republic': 'rome',
  'pc-roman-empire': 'rome',
  'pc-constantine': 'rome',
  'western-rome': 'rome',
  'pc-constantinople': 'rome',
  'pc-crusade': 'west-asia',
  'pc-viking': 'europe',
  'pc-charlemagne': 'europe',
  'pc-black-death': 'europe',
  'pc-gutenberg': 'europe',
  'pc-reformation': 'europe',
  'pc-industrial': 'europe',
  'pc-french-rev': 'europe',
  'pc-wwi': 'global',
  'pc-wwi-armistice': 'global',
  'pc-russian-revolution': 'europe',
  'pc-wwii-end': 'global',
  'pc-mongol': 'central-asia',
  'pc-meiji': 'east-asia',
  'curriculum-book-05-l06-13': 'europe',
  'curriculum-book-05-l07-02': 'europe',
  'curriculum-book-08-l03-07': 'europe',
  'curriculum-book-08-l08-04': 'europe',
  'curriculum-book-11-l06-10': 'global',
  'curriculum-book-06-l12-07': 'north-africa',
  'curriculum-book-06-l19-07': 'africa',
  'curriculum-book-05-l12-03': 'islamic-world',
  'curriculum-book-08-l17-02': 'global',
  'curriculum-book-08-l12-04': 'global',
  'curriculum-book-05-l03-11': 'global',
  'curriculum-book-05-l03-07': 'global',
  'curriculum-book-06-l08-05': 'global',
  'add-world-aksum': 'east-africa',
  'add-world-swahili-coast': 'east-africa',
  'add-world-kilwa': 'east-africa',
  'add-world-carthage': 'north-africa',
  'add-world-fatimid-cairo': 'north-africa',
  'add-world-funan': 'southeast-asia',
  'add-world-srivijaya': 'southeast-asia',
  'add-world-angkor': 'southeast-asia',
  'add-world-majapahit': 'southeast-asia',
  'add-world-benin': 'west-africa',
  'add-world-pompeii': 'rome',
  'mali-trans-saharan-trade': 'west-africa',
  'great-zimbabwe': 'southern-africa',
  'pc-columbus': 'americas',
  'pc-us-independence': 'americas',
  'maya-civilization': 'americas',
  'add-world-hatshepsut-punt': 'egypt',
  'add-world-amarna': 'egypt',
  'add-world-fatimid-cairo': 'egypt',
  'exp-r3-ottoman-egypt': 'egypt',
  'add-world-baghdad-foundation': 'mesopotamia',
  'exp-r2-mongol-baghdad': 'mesopotamia',
  'exp-r5-fourth-crusade-constantinople': 'greece'
};

const parentRegions = {
  egypt: ['north-africa', 'africa'],
  'north-africa': ['africa'],
  'east-africa': ['africa'],
  'west-africa': ['africa'],
  'southern-africa': ['africa'],
  mesopotamia: ['west-asia'],
  greece: ['europe'],
  rome: ['europe']
};

const matrixRegionAliases = {
  'add-world-baghdad-foundation': ['islamic-world'],
  'exp-r2-european-community': ['rome'],
  'exp-justinian-code': ['greece'],
  'exp-r2-baghdad-house-wisdom': ['mesopotamia'],
  'exp-r2-mongol-baghdad': ['islamic-world'],
  'exp-r4-seljuk-baghdad': ['mesopotamia', 'islamic-world'],
  'exp-r4-ain-jalut': ['islamic-world'],
  'exp-r4-safavid-foundation': ['islamic-world'],
  'exp-r3-ottoman-egypt': ['islamic-world'],
  'exp-r4-mamluk-egypt': ['islamic-world'],
  'exp-r2-ottoman-vienna': ['islamic-world'],
  'exp-mughal-empire-foundation': ['islamic-world'],
  'exp-r2-aceh-sultanate': ['islamic-world'],
  'exp-malacca-sultanate': ['islamic-world'],
  'add-world-swahili-coast': ['islamic-world'],
  'add-world-kilwa': ['islamic-world'],
  'exp-r5-chalcedon-egypt': ['west-asia'],
  'exp-r5-ctesiphon-campaign': ['west-asia', 'islamic-world'],
  'exp-r5-fourth-crusade-constantinople': ['west-asia'],
  'exp-r5-algiers-ottoman': ['islamic-world'],
  'exp-r5-baghdad-ottoman-1534': ['islamic-world'],
  'exp-r5-lepanto': ['west-asia'],
  'exp-r5-safavid-isfahan': ['islamic-world'],
  'exp-r5-fort-jesus': ['islamic-world'],
  'exp-r5-baghdad-ottoman-1638': ['islamic-world'],
  'exp-r5-cretan-war': ['islamic-world'],
  'exp-r5-mombasa-oman-1698': ['islamic-world'],
  'exp-r5-qajar-iran': ['islamic-world'],
  'exp-r5-egypt-muhammad-ali': ['islamic-world'],
  'exp-r5-iraq-ottoman-reassertion': ['islamic-world'],
  'exp-r5-iraq-independence': ['islamic-world'],
  'exp-r5-iran-revolution': ['islamic-world'],
  'exp-r5-iraq-republic-1958': ['islamic-world'],
  'exp-r5-iraq-war-2003': ['islamic-world']
};

function regionFromText(value) {
  const text = String(value || '');
  if (/美国|北美|南美|美洲|拉丁美洲|拉美|加勒比|墨西哥|巴西|海地|秘鲁|安第斯|阿兹特克|玛雅|印加|波士顿|莱克星顿|哥伦布/.test(text)) return 'americas';
  if (/宗教改革|罗马教廷|格列高利历|格列高利改革|法兰克|克洛维|西罗马灭亡后|封君封臣|中世纪欧洲/.test(text)) return 'europe';
  if (/苏美尔|两河流域|美索不达米亚|汉谟拉比|巴比伦|亚述|乌尔纳姆/.test(text)) return 'mesopotamia';
  if (/古埃及|法老|尼罗河文明|托勒密埃及|吉萨金字塔|埃及金字塔/.test(text)) return 'egypt';
  if (/埃及|开罗|摩洛哥|阿尔及利亚|突尼斯|利比亚|迦太基|马格里布|北非/.test(text)) return 'north-africa';
  if (/埃塞俄比亚|阿比西尼亚|阿克苏姆|斯瓦希里|基尔瓦|蒙巴萨|桑给巴尔|东非/.test(text)) return 'east-africa';
  if (/西非|马里帝国|加纳帝国|桑海|廷巴克图|曼萨·穆萨|尼日尔河|贝宁王国/.test(text)) return 'west-africa';
  if (/里夫共和国|里夫战争/.test(text)) return 'north-africa';
  if (/大津巴布韦|南部非洲|南非|津巴布韦|纳米比亚|博茨瓦纳|祖鲁|索韦托|沙佩维尔/.test(text)) return 'southern-africa';
  if (/非洲/.test(text)) return 'africa';
  if (/柬埔寨|高棉|吴哥|占婆|扶南|真腊|室利佛逝|三佛齐|满者伯夷|马六甲|爪哇|印尼|越南|缅甸|泰国|东南亚/.test(text)) return 'southeast-asia';
  if (/印度河|哈拉帕|摩亨佐|孔雀王朝|阿育王|印度|南亚|恒河|德里苏丹|莫卧儿|孟加拉/.test(text)) return 'south-asia';
  if (/蒙古|中亚|撒马尔罕|帖木儿|粟特|花剌子模|突厥汗国|怛罗斯/.test(text)) return 'central-asia';
  if (/阿拉伯半岛|麦加|麦地那|伊斯兰|穆罕默德|哈里发|阿拔斯|大马士革/.test(text)) return 'islamic-world';
  if (/波斯|伊朗|安纳托利亚|拜占庭|君士坦丁堡|奥斯曼|塞尔柱|十字军|腓尼基|以色列王国/.test(text)) return 'west-asia';
  if (/希腊|雅典|斯巴达|马其顿|亚历山大/.test(text)) return 'greece';
  if (/罗马|庞贝|迦太基战争|奥古斯都|西罗马/.test(text)) return 'rome';
  if (/日本|明治|朝鲜|韩国|新罗|高句丽|百济|东亚/.test(text)) return 'east-asia';
  if (/欧洲|英国|法国|德国|意大利|西班牙|俄国|俄罗斯|维京|查理曼|文艺复兴|宗教改革/.test(text)) return 'europe';
  return null;
}

function regionForEvent(event) {
  if (event && event.line === 'china') return 'china';
  const override = regionByEventId[event && event.id];
  if (override) return override;
  if (event && regions.some((region) => region.id === event.civilization)) return event.civilization;
  const inferred = [event && event.title, event && event.summary, event && event.period]
    .map(regionFromText)
    .find(Boolean);
  if (inferred) return inferred;
  return (event && event.civilization) || 'global';
}

function regionsForEvent(event) {
  const primary = regionForEvent(event);
  const related = [...(parentRegions[primary] || []), ...((matrixRegionAliases[event && event.id]) || [])];
  return Array.from(new Set([primary, ...related]));
}

module.exports = { regions, regionFromText, regionForEvent, regionsForEvent };
