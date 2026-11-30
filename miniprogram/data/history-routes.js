// Guided, multi-part reading routes assembled from existing history entries.
// Each step links to a source-backed topic, archaeological case, or timeline item.
module.exports = [
  {
    id: 'route-civilization-evidence',
    title: '文明留下了哪些证据？',
    subtitle: '从工程、城市到文字，练习判断遗址能说明什么。',
    audience: '从遗址入门',
    minutes: 18,
    takeaway: '把考古发现、文字材料和后世解释分开看，才能知道结论的边界。',
    steps: [
      { kind: 'topic', collection: 'archaeology', id: 'arch-liangzhu-waterworks', title: '大型工程能说明什么？', note: '从良渚水利系统观察早期社会组织。' },
      { kind: 'topic', collection: 'archaeology', id: 'arch-mohenjo-daro', title: '城市规划能说明什么？', note: '从印度河城市排水设施看工程与治理的证据边界。' },
      { kind: 'topic', collection: 'questions', id: 'topic-indus-script', title: '文字无法释读时怎么办？', note: '区分已知的城市物证和仍未知的制度信息。' },
      { kind: 'topic', collection: 'archaeology', id: 'arch-giza', title: '工程由谁完成？', note: '从吉萨工人聚落与墓地重新看金字塔劳作。' },
      { kind: 'topic', collection: 'archaeology', id: 'arch-great-zimbabwe', title: '贸易品能证明谁建造城市吗？', note: '把本地建筑传统与远距离贸易放在一起看。' },
      { kind: 'topic', collection: 'archaeology', id: 'arch-pompeii', title: '一座城市能代表整个帝国吗？', note: '通过庞贝思考考古保存带来的样本偏差。' }
    ]
  },
  {
    id: 'route-power-and-governance',
    title: '权力怎样组织社会？',
    subtitle: '比较法典、改革与统一国家，不把制度只写成君主故事。',
    audience: '从制度入门',
    minutes: 16,
    takeaway: '制度会改变国家动员方式，也会影响地方社会和普通人的生活。',
    steps: [
      { kind: 'topic', collection: 'questions', id: 'topic-hammurabi-law', title: '法典如何呈现王权？', note: '从法典文本理解立法者如何描述秩序。' },
      { kind: 'event', id: 'hammurabi', title: '把法典放回两河流域', note: '查看汉谟拉比时期的历史背景与来源线索。' },
      { kind: 'event', id: 'shangyang-reforms', title: '改革怎样增强国家能力？', note: '观察战国竞争中的户籍、军功与地方治理。' },
      { kind: 'event', id: 'qin-unification', title: '统一后如何管理广阔疆域？', note: '从秦的制度整合，也看到征发和法律带来的代价。' },
      { kind: 'topic', collection: 'archaeology', id: 'arch-qin-mausoleum', title: '大型国家工程留下什么？', note: '用陵园考古观察组织能力与劳动证据。' }
    ]
  },
  {
    id: 'route-trade-and-contact',
    title: '贸易如何连接远方？',
    subtitle: '沿着陆路、海路与港口，看人员、商品和知识如何流动。',
    audience: '从交流网络入门',
    minutes: 15,
    takeaway: '交流网络由许多地方社群共同建立，不能简化成单向的“开辟”或传播。',
    steps: [
      { kind: 'topic', collection: 'questions', id: 'topic-timbuktu', title: '沙漠城市怎样参与贸易？', note: '从廷巴克图观察商路、学术与城市生活。' },
      { kind: 'topic', collection: 'days', id: 'day-kilwa-trader', title: '季风如何影响港口生活？', note: '从东非港市的季节航行理解印度洋网络。' },
      { kind: 'event', id: 'zheng-he-voyages', title: '郑和航行属于怎样的海上交往？', note: '把国家外交、贸易往来和航海网络区分开。' },
      { kind: 'topic', collection: 'questions', id: 'topic-talas-paper', title: '技术传播会在一场战役后立刻发生吗？', note: '沿着造纸术传播线索检查年代和证据。' },
      { kind: 'topic', collection: 'archaeology', id: 'arch-great-zimbabwe', title: '远方商品怎样进入本地社会？', note: '从大津巴布韦考古看贸易与地方发展。' }
    ]
  },
  {
    id: 'route-who-writes-history',
    title: '谁在书写历史？',
    subtitle: '从甲骨、史书到考古材料，了解历史记录如何形成。',
    audience: '从史料入门',
    minutes: 14,
    takeaway: '每种材料都有形成背景和观察范围；互证比简单贴“真”或“假”的标签可靠。',
    steps: [
      { kind: 'topic', collection: 'questions', id: 'topic-official-vs-unofficial-history', title: '正史与野史如何判断？', note: '先看作者、年代、材料来源和彼此关系。' },
      { kind: 'event', id: 'oracle-bones', title: '同时代文字能告诉我们什么？', note: '从殷墟甲骨卜辞了解晚商王室和占卜记录。' },
      { kind: 'person', id: 'sima-qian', title: '史家如何整理过去？', note: '认识《史记》的编纂方式与历史影响。' },
      { kind: 'topic', collection: 'questions', id: 'topic-indus-script', title: '没有释读的文字怎么研究？', note: '区分可观察的符号和无法确认的语义。' },
      { kind: 'topic', collection: 'archaeology', id: 'arch-pompeii', title: '没有留下文字的人如何进入历史？', note: '从日常遗物补充文献较少记录的生活。' }
    ]
  },
  {
    id: 'route-reading-ancient-cities',
    title: '古城留下了哪些证据？',
    subtitle: '从西亚、东亚到非洲，用遗址和器物读懂城市生活的不同路径。',
    audience: '从遗址入门',
    minutes: 17,
    takeaway: '城市不是同一种模式的复制；把建筑、器物、环境和年代放在一起，才能读出地方差异。',
    steps: [
      { kind: 'topic', collection: 'archaeology', id: 'arch-gobekli-tepe', title: '大型石柱说明了什么？', note: '从前陶新石器时代的公共建筑讨论协作证据和推断边界。' },
      { kind: 'topic', collection: 'archaeology', id: 'arch-jomon-sites', title: '陶器与贝冢留下什么日常线索？', note: '观察日本列岛的聚落、食物和环境材料。' },
      { kind: 'topic', collection: 'archaeology', id: 'arch-jenne-jenno', title: '西非城市生活何时出现？', note: '从尼日尔河内三角洲的聚落与手工业理解城市史。' },
      { kind: 'topic', collection: 'archaeology', id: 'arch-mapungubwe', title: '黄金遗物能证明什么？', note: '区分本地社会发展与远距离贸易证据。' },
      { kind: 'topic', collection: 'questions', id: 'topic-archaeology-dating', title: '这些遗址的年代怎样确定？', note: '了解地层、器物和测年方法各自能回答什么。' }
    ]
  },
  {
    id: 'route-empire-and-frontier',
    title: '边界与帝国如何变化？',
    subtitle: '从长城到罗马，比较边防工程、政权更替和制度延续。',
    audience: '从比较历史入门',
    minutes: 12,
    takeaway: '政权变化、边界变化和社会生活变化不是同一件事，读历史时要分别追踪。',
    steps: [
      { kind: 'topic', collection: 'questions', id: 'topic-great-wall-before-qin', title: '长城是一次建成的吗？', note: '把战国、秦汉和后世工程分开理解。' },
      { kind: 'event', id: 'qin-unification', title: '秦统一后怎样经营边疆？', note: '把工程放回统一国家形成和北方边防背景。' },
      { kind: 'topic', collection: 'questions', id: 'topic-rome-476', title: '476年后罗马传统还在吗？', note: '对照西部皇位变化与东罗马帝国延续。' },
      { kind: 'event', id: 'western-rome', title: '查看西罗马政权更替', note: '追踪一个标志性年份如何被后世用来划分时代。' }
    ]
  }
];
