/* 公开词库目录：不内置任何词条数据，只接入开源词库链接与原始文件下载地址。
   用户在词库页点击下载后，才从开源仓库实时拉取词表并保存到本地。 */
var PUBLIC_BOOK_META = [
  { id: 'junior', name: '初中英语', sub: '初中', desc: '初中英语基础词汇，覆盖中考核心词，打牢入门基础。', color: '#E06C9F', count: 1987, size: '约 200 KB', sample: 'boat · group · clean',
    repo: 'KyleBing/english-vocabulary', page: 'https://github.com/KyleBing/english-vocabulary', license: 'BSD-3-Clause', path: '1 初中-乱序.txt' },
  { id: 'highschool', name: '高中英语', sub: '高中', desc: '高中英语高频词汇，打牢基础、衔接四六级。', color: '#F09A5B', count: 3743, size: '约 330 KB', sample: 'currency · satisfy · intend',
    repo: 'KyleBing/english-vocabulary', page: 'https://github.com/KyleBing/english-vocabulary', license: 'BSD-3-Clause', path: '2 高中-乱序.txt' },
  { id: 'kaoyan', name: '考研英语', sub: '考研', desc: '考研英语核心词汇，适合考研复习与冲刺。', color: '#5B8DEF', count: 5047, size: '约 520 KB', sample: 'revolt · specialist · carpet',
    repo: 'KyleBing/english-vocabulary', page: 'https://github.com/KyleBing/english-vocabulary', license: 'BSD-3-Clause', path: '5 考研-乱序.txt' },
  { id: 'toefl', name: '托福 TOEFL', sub: '托福', desc: '托福高频学术词汇，覆盖阅读与听力核心词。', color: '#8B7CE8', count: 10367, size: '约 500 KB', sample: 'significant · back · pharmacy',
    repo: 'KyleBing/english-vocabulary', page: 'https://github.com/KyleBing/english-vocabulary', license: 'BSD-3-Clause', path: '6 托福-乱序.txt' },
  { id: 'sat', name: 'SAT 核心词', sub: 'SAT', desc: 'SAT 核心词汇，适合出国考试与高级阅读积累。', color: '#38BFA7', count: 4464, size: '约 420 KB', sample: 'pharmacy · toilsome · efface',
    repo: 'KyleBing/english-vocabulary', page: 'https://github.com/KyleBing/english-vocabulary', license: 'BSD-3-Clause', path: '7 SAT-乱序.txt' }
];
function publicBookUrls(m) {
  var p = encodeURIComponent(m.path).replace(/%2F/g, '/');
  // 多个镜像依次回退：jsDelivr 国内访问较稳，raw.githubusercontent 作为后备
  return [
    'https://cdn.jsdelivr.net/gh/KyleBing/english-vocabulary@master/' + p,
    'https://fastly.jsdelivr.net/gh/KyleBing/english-vocabulary@master/' + p,
    'https://raw.githubusercontent.com/KyleBing/english-vocabulary/master/' + p
  ];
}
var PUBLIC_BOOKS_CACHE = null;
function getPublicBooks() {
  if (PUBLIC_BOOKS_CACHE) return PUBLIC_BOOKS_CACHE;
  PUBLIC_BOOKS_CACHE = PUBLIC_BOOK_META.map(function (m) {
    return {
      id: m.id, name: m.name, sub: m.sub, desc: m.desc, color: m.color, count: m.count,
      size: m.size, sample: m.sample, repo: m.repo, page: m.page, license: m.license,
      source: m.repo + ' · ' + m.license, urls: publicBookUrls(m)
    };
  });
  return PUBLIC_BOOKS_CACHE;
}
