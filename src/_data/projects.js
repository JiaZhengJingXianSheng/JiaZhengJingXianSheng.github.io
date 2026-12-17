// 每新增一个网页作品：把文件夹放进 public/projects/<slug>/（入口是 index.html），
// 然后在下面的 raw 数组里加一条记录。卡片会自动按日期从新到旧排序。
//
// 字段说明：
//   slug        对应 public/projects/ 下的文件夹名，也是访问地址 /projects/<slug>/
//   title       卡片标题
//   description 卡片上的一两句话介绍
//   tags        标签，首页的筛选按钮由它们自动生成
//   date        形如 2026-12，用于卡片角标和排序
//   cover       封面图，放在 public/covers/ 下，写 /covers/xxx.jpg
//               可用 `node scripts/make-cover.mjs` 自动截取文章首屏生成；不写则用色块+序号
const raw = [
  {
    slug: 'wan-li-shi-wu-nian',
    title: '万历十五年 · 30 分钟精读',
    description: '公元 1587 年，四海升平，没有大事发生；但正是在这平淡的一年，一个帝国露出了全部的裂缝。黄仁宇「大历史观」的入门导读。',
    tags: ['电子书', '历史'],
    date: '2026-12',
    cover: '/covers/wan-li-shi-wu-nian.jpg',
  },
  {
    slug: 'ke-xue-huang-jin-shi-dai',
    title: '科学：一个新的黄金时代 · 速读版',
    description: '白宫科技政策办公室报告速读版：8 分钟读懂 90 页《科学：一个新的黄金时代》的核心论点与改革清单。',
    tags: ['电子书', '科技'],
    date: '2026-12',
    cover: '/covers/ke-xue-huang-jin-shi-dai.jpg',
  },
  {
    slug: 'yi-ri-wei-jian',
    title: '以日为鉴 · 30 分钟精华版',
    description: '《以日为鉴：衰退时代生存指南》全书精简：日本失去的三十年，是一本写满答案的人生参考书。',
    tags: ['电子书', '社科'],
    date: '2026-12',
    cover: '/covers/yi-ri-wei-jian.jpg',
  },
  {
    slug: 'da-li-yi',
    title: '大礼议：嘉靖帝的礼制改革与皇权重塑',
    description: '尤淑君《大礼议》在线阅读，手机版排版：从嘉靖初年的礼制之争，看皇权如何被重新塑造。',
    tags: ['电子书', '历史'],
    date: '2026-12',
    cover: '/covers/da-li-yi.jpg',
  },
];

const sorted = [...raw].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

// 自动补上模板要用的字段，模板里直接取就行。
export default sorted.map((project, index) => ({
  ...project,
  href: `/projects/${project.slug}/`,
  num: String(index + 1).padStart(2, '0'),
  tint: `tint-${index % 3}`,
  dateLabel: project.date.replace('-', '.'),
  tagsAttr: project.tags.join('|'),
}));
