/* 内置词库数据
 * 每条格式：单词|音标|释义|例句|例句翻译
 * 说明：内置词库为精选核心词汇示例，如需完整词表可通过「导入单词」自行上传。
 */
const RAW_BOOKS = [
  {
    id: 'cet4',
    name: '四级词汇',
    sub: 'CET-4',
    desc: '大学英语四级核心词汇',
    color: '#5B8DEF',
    words: `abandon|/əˈbændən/|v. 放弃；抛弃|He had to abandon his plan.|他不得不放弃他的计划。
ability|/əˈbɪləti/|n. 能力；才能|She has the ability to learn quickly.|她有快速学习的能力。
absorb|/əbˈsɔːb/|v. 吸收；使全神贯注|Plants absorb water from the soil.|植物从土壤中吸收水分。
abstract|/ˈæbstrækt/|adj. 抽象的 n. 摘要|This is an abstract concept.|这是一个抽象的概念。
academic|/ˌækəˈdemɪk/|adj. 学术的；学校的|He has a strong academic background.|他有很强的学术背景。
access|/ˈækses/|n. 通道；使用权 v. 访问|Students have free access to the library.|学生可以自由使用图书馆。
accompany|/əˈkʌmpəni/|v. 陪伴；伴随|She accompanied me to the station.|她陪我去了车站。
accomplish|/əˈkʌmplɪʃ/|v. 完成；实现|We accomplished the task on time.|我们按时完成了任务。
account|/əˈkaʊnt/|n. 账户；叙述 v. 解释|I opened a bank account.|我开了一个银行账户。
accurate|/ˈækjərət/|adj. 准确的；精确的|The report is accurate.|这份报告很准确。
achieve|/əˈtʃiːv/|v. 实现；达到|She achieved her goal.|她实现了她的目标。
acquire|/əˈkwaɪə/|v. 获得；学到|He acquired a taste for coffee.|他养成了喝咖啡的爱好。
adapt|/əˈdæpt/|v. 适应；改编|Children adapt to new environments quickly.|孩子们很快适应新环境。
adequate|/ˈædɪkwət/|adj. 足够的；适当的|The room is adequate for two people.|这房间够两个人住。
adjust|/əˈdʒʌst/|v. 调整；适应|Please adjust the volume.|请调整音量。
admit|/ədˈmɪt/|v. 承认；准许进入|He admitted his mistake.|他承认了他的错误。
adopt|/əˈdɒpt/|v. 采用；收养|They decided to adopt a child.|他们决定收养一个孩子。
advantage|/ədˈvɑːntɪdʒ/|n. 优势；有利条件|This method has many advantages.|这个方法有很多优点。
affect|/əˈfekt/|v. 影响；感动|The weather affects my mood.|天气影响我的心情。
afford|/əˈfɔːd/|v. 负担得起|I can't afford a new car.|我买不起新车。
agenda|/əˈdʒendə/|n. 议程；事项列表|What's on the agenda today?|今天议程上有什么？
aggressive|/əˈɡresɪv/|adj. 好斗的；积极进取的|He has an aggressive attitude.|他态度咄咄逼人。
agriculture|/ˈæɡrɪkʌltʃə/|n. 农业|The country relies on agriculture.|这个国家依赖农业。
alternative|/ɔːlˈtɜːnətɪv/|n. 替代方案 adj. 可供选择的|We need an alternative plan.|我们需要一个备选方案。
ambitious|/æmˈbɪʃəs/|adj. 有抱负的；野心勃勃的|She is an ambitious student.|她是个有抱负的学生。
analyze|/ˈænəlaɪz/|v. 分析|Let's analyze the data.|让我们分析一下数据。
ancient|/ˈeɪnʃənt/|adj. 古代的；古老的|This is an ancient temple.|这是一座古老的寺庙。
anxiety|/æŋˈzaɪəti/|n. 焦虑；担忧|He felt anxiety before the exam.|考试前他感到焦虑。
apparent|/əˈpærənt/|adj. 明显的；表面的|It became apparent that he was wrong.|很明显他错了。
appeal|/əˈpiːl/|v./n. 呼吁；有吸引力|The idea appeals to me.|这个想法吸引我。
apply|/əˈplaɪ/|v. 申请；应用|I want to apply for this job.|我想申请这份工作。
appreciate|/əˈpriːʃieɪt/|v. 欣赏；感激|I really appreciate your help.|非常感谢你的帮助。
approach|/əˈprəʊtʃ/|n. 方法 v. 接近|A new approach to teaching.|一种新的教学方法。
appropriate|/əˈprəʊpriət/|adj. 合适的；恰当的|Please wear appropriate clothes.|请穿合适的衣服。
approve|/əˈpruːv/|v. 批准；赞成|The committee approved the plan.|委员会批准了这个计划。
argue|/ˈɑːɡjuː/|v. 争论；主张|They argued about the price.|他们为价格争论。
arise|/əˈraɪz/|v. 出现；产生|New problems may arise.|可能会出现新问题。
arrange|/əˈreɪndʒ/|v. 安排；排列|I arranged a meeting for Monday.|我把会议安排在周一。
artificial|/ˌɑːtɪˈfɪʃl/|adj. 人造的；虚假的|This is artificial intelligence.|这是人工智能。
assemble|/əˈsembl/|v. 集合；组装|The workers assembled the machine.|工人们组装了机器。
assess|/əˈses/|v. 评估；评定|We need to assess the risk.|我们需要评估风险。
assign|/əˈsaɪn/|v. 分配；布置|The teacher assigned homework.|老师布置了作业。
assist|/əˈsɪst/|v. 协助；帮助|She assisted me with my work.|她协助我做工作。
assume|/əˈsjuːm/|v. 假定；认为|I assume you are busy.|我猜你很忙。
attach|/əˈtætʃ/|v. 附上；系上|Please attach the file to the email.|请把文件附在邮件上。
attempt|/əˈtempt/|n./v. 尝试；努力|He made an attempt to escape.|他尝试逃跑。
absent|adj. 缺席的；心不在焉的
absolute|adj. 绝对的；完全的
accent|n. 口音；重音
accident|n. 事故；意外
accuse|v. 指控；指责
addition|n. 增加；加法
address|n. 地址 v. 演讲；处理
admire|v. 钦佩；欣赏
admission|n. 承认；准入
advertise|v. 做广告；宣传
advice|n. 建议；忠告
agent|n. 代理人；中介
alarm|n. 警报；惊恐
album|n. 相册；专辑
alike|adj. 相似的
alive|adj. 活着的；热闹的
allow|v. 允许；给予
alone|adj. 单独的
alter|v. 改变；改动
altogether|adv. 完全；总共
amazing|adj. 令人惊讶的
amount|n. 数量 v. 总计
amuse|v. 使发笑；使愉快
ancestor|n. 祖先
anger|n. 愤怒
angle|n. 角；角度
announce|v. 宣布；通告
annual|adj. 每年的
anxious|adj. 焦虑的；渴望的
apart|adv. 分开；相距
apologize|v. 道歉
appearance|n. 出现；外貌
applause|n. 掌声
appoint|v. 任命；约定
area|n. 地区；面积
arrive|v. 到达
article|n. 文章；物品
ashamed|adj. 羞愧的
aside|adv. 在旁边
aspect|n. 方面；外观
associate|v. 联想；交往
athlete|n. 运动员
atmosphere|n. 大气；气氛
attack|v./n. 攻击
attend|v. 出席；照料
attitude|n. 态度；看法
attract|v. 吸引
author|n. 作者；作家
available|adj. 可获得的；有空的
average|adj. 平均的
avoid|v. 避免
awake|adj. 醒着的
award|n. 奖品 v. 授予
aware|adj. 意识到的
balance|n. 平衡
barrier|n. 障碍；屏障
battery|n. 电池
behave|v. 表现；举止
belief|n. 信念；相信
benefit|n. 益处 v. 受益
blame|v./n. 责备
blank|adj. 空白的
blast|n. 爆炸；一阵
blend|v./n. 混合
blind|adj. 失明的；盲目的
block|n. 街区；块 v. 阻塞
board|n. 木板；董事会 v. 上车
boil|v. 煮沸
border|n. 边界；边缘
bore|v. 使厌烦
borrow|v. 借入
bother|v. 打扰；费心
bottom|n. 底部
bounce|v./n. 弹跳
bound|adj. 受约束的；一定的
brain|n. 大脑；智力
branch|n. 树枝；分支
brand|n. 品牌
breath|n. 呼吸；气息
brief|adj. 简短的
bright|adj. 明亮的；聪明的
broad|adj. 宽的；广泛的
budget|n. 预算
burden|n. 负担；重担
burst|v./n. 爆发；破裂
business|n. 生意；事务
calculate|v. 计算；估计
campaign|n. 运动；战役
campus|n. 校园
cancel|v. 取消
candidate|n. 候选人；应试者
capable|adj. 有能力的
capital|n. 首都；资本
captain|n. 船长；队长
career|n. 职业；生涯
careless|adj. 粗心的
catalog|n. 目录
category|n. 类别
cause|n. 原因；事业 v. 导致
caution|n. 谨慎；警告
ceiling|n. 天花板；上限
celebrate|v. 庆祝
cell|n. 细胞；电池；牢房
center|n. 中心
century|n. 世纪
ceremony|n. 仪式；典礼
certain|adj. 确定的；某些
chain|n. 链；连锁
challenge|n./v. 挑战
champion|n. 冠军`
  },
  {
    id: 'cet6',
    name: '六级词汇',
    sub: 'CET-6',
    desc: '大学英语六级进阶词汇',
    color: '#8B7CE8',
    words: `abolish|/əˈbɒlɪʃ/|v. 废除；取消|The law was abolished last year.|这项法律去年被废除了。
abrupt|/əˈbrʌpt/|adj. 突然的；唐突的|He made an abrupt decision.|他做了一个突然的决定。
absurd|/əbˈsɜːd/|adj. 荒谬的；可笑的|That idea is absurd.|那个想法很荒谬。
abundant|/əˈbʌndənt/|adj. 丰富的；充裕的|The region has abundant rainfall.|这个地区雨量充沛。
accelerate|/əkˈseləreɪt/|v. 加速；促进|The car accelerated quickly.|汽车迅速加速。
accessible|/əkˈsesəbl/|adj. 可接近的；易得到的|The information is accessible online.|这些信息可在网上获取。
accommodate|/əˈkɒmədeɪt/|v. 容纳；为…提供住宿|The hotel can accommodate 200 guests.|这家酒店可容纳200位客人。
acknowledge|/əkˈnɒlɪdʒ/|v. 承认；致谢|He acknowledged his error.|他承认了自己的错误。
adhere|/ədˈhɪə/|v. 坚持；粘附|We must adhere to the rules.|我们必须遵守规则。
adjacent|/əˈdʒeɪsnt/|adj. 相邻的；毗连的|They live in adjacent rooms.|他们住在相邻的房间。
administer|/ədˈmɪnɪstə/|v. 管理；实施|The fund is administered by a committee.|该基金由委员会管理。
adolescent|/ˌædəˈlesnt/|n. 青少年 adj. 青春期的|Adolescents need guidance.|青少年需要引导。
advocate|/ˈædvəkeɪt/|v. 提倡 n. 拥护者|She advocates equal rights.|她提倡平等权利。
aesthetic|/iːsˈθetɪk/|adj. 美的；审美的|The building has aesthetic value.|这座建筑有美学价值。
affiliate|/əˈfɪlieɪt/|v. 使隶属 n. 分支机构|The school is affiliated with the university.|这所学校隶属于该大学。
alert|/əˈlɜːt/|adj. 警觉的 v. 提醒|Be alert for danger.|要警惕危险。
allocate|/ˈæləkeɪt/|v. 分配；拨给|The government allocated funds to education.|政府拨款给教育。
ambiguous|/æmˈbɪɡjuəs/|adj. 模棱两可的|His answer was ambiguous.|他的回答模棱两可。
amend|/əˈmend/|v. 修改；修订|The law was amended recently.|这项法律最近被修订了。
analogy|/əˈnælədʒi/|n. 类比；比喻|He drew an analogy between the two.|他在两者之间作了类比。
anonymous|/əˈnɒnɪməs/|adj. 匿名的|The letter was anonymous.|这封信是匿名的。
anticipate|/ænˈtɪsɪpeɪt/|v. 预期；预料|We anticipate a busy season.|我们预计会有一个繁忙的季节。
apparatus|/ˌæpəˈreɪtəs/|n. 器械；装置|The lab has new apparatus.|实验室有新设备。
appliance|/əˈplaɪəns/|n. 器具；家电|Kitchen appliances are on sale.|厨房电器正在打折。
articulate|/ɑːˈtɪkjuleɪt/|v. 清晰表达 adj. 表达清晰的|She articulated her ideas well.|她把想法表达得很清楚。
ascend|/əˈsend/|v. 上升；攀登|The balloon ascended slowly.|气球缓缓上升。
aspire|/əˈspaɪə/|v. 渴望；追求|He aspires to become a doctor.|他渴望成为一名医生。
assert|/əˈsɜːt/|v. 断言；维护|She asserted her innocence.|她坚称自己无辜。
asset|/ˈæset/|n. 资产；财富|Education is a valuable asset.|教育是一笔宝贵的财富。
attain|/əˈteɪn/|v. 达到；获得|He attained his goal at last.|他最终达到了目标。
attribute|/əˈtrɪbjuːt/|v. 归因于 n. 属性|She attributes her success to hard work.|她把成功归功于努力。
authentic|/ɔːˈθentɪk/|adj. 真实的；正宗的|This is an authentic antique.|这是一件正宗的古董。
authorize|/ˈɔːθəraɪz/|v. 授权；批准|Who authorized this payment?|谁批准了这笔付款？
automatic|/ˌɔːtəˈmætɪk/|adj. 自动的|The door has an automatic closer.|这扇门有自动闭门器。
benevolent|/bəˈnevələnt/|adj. 仁慈的；乐善好施的|He is a benevolent old man.|他是一位仁慈的老人。
bewilder|/bɪˈwɪldə/|v. 使迷惑；使不知所措|The question bewildered me.|这个问题把我弄糊涂了。
bias|/ˈbaɪəs/|n. 偏见；倾向|The report shows a clear bias.|这份报告显示出明显的偏见。
blunder|/ˈblʌndə/|n. 大错 v. 犯大错|It was a serious blunder.|这是个严重的错误。
boost|/buːst/|v./n. 促进；提高|The policy boosted the economy.|这项政策促进了经济。
bureaucracy|/bjʊəˈrɒkrəsi/|n. 官僚机构；官僚主义|The company suffers from bureaucracy.|这家公司苦于官僚主义。
candid|/ˈkændɪd/|adj. 坦率的；直言不讳的|She was candid about her mistakes.|她坦诚地谈了自己的错误。
cease|/siːs/|v. 停止；终止|The fighting ceased at dawn.|战斗在黎明时停止了。
coherent|/kəʊˈhɪərənt/|adj. 连贯的；一致的|He gave a coherent explanation.|他作了一个连贯的解释。
coincide|/ˌkəʊɪnˈsaɪd/|v. 同时发生；一致|The two events coincide.|这两件事同时发生。
commence|/kəˈmens/|v. 开始；着手|The meeting will commence at nine.|会议将于九点开始。
commodity|/kəˈmɒdəti/|n. 商品；日用品|Prices of commodities are rising.|商品价格正在上涨。
compensate|/ˈkɒmpenseɪt/|v. 补偿；赔偿|The company compensated him for the loss.|公司赔偿了他的损失。
competent|/ˈkɒmpɪtənt/|adj. 有能力的；胜任的|She is a competent teacher.|她是一位称职的老师。
comprehensive|/ˌkɒmprɪˈhensɪv/|adj. 全面的；综合的|This is a comprehensive report.|这是一份全面的报告。
compromise|/ˈkɒmprəmaɪz/|n./v. 妥协；折中|We reached a compromise.|我们达成了妥协。
abnormal|adj. 异常的；不正常的
absence|n. 缺席；缺乏
absorption|n. 吸收；全神贯注
accessibility|n. 可访问性；易接近
accordance|n. 一致；依照
acute|adj. 敏锐的；急性的
adjustment|n. 调整；调节
administration|n. 管理；行政部门
affection|n. 喜爱；感情
ailment|n. 小病；不适
allege|v. 断言；宣称
alliance|n. 联盟；同盟
allowance|n. 津贴；允许
ambition|n. 雄心；野心
analysis|n. 分析
animate|adj. 有生命的 v. 使活跃
annex|v. 兼并；附加
antenna|n. 天线；触角
append|v. 附加；增补
appraise|v. 评估；鉴定
apprehend|v. 理解；逮捕；忧虑
apt|adj. 恰当的；易于…的
arbitrary|adj. 任意的；专断的
arena|n. 竞技场；舞台
argument|n. 争论；论点
armament|n. 军备；武器
arouse|v. 唤起；引起
array|n. 排列；一系列
arrogance|n. 傲慢；自大
ascertain|v. 查明；确定
assimilation|n. 同化；吸收
assurance|n. 保证；确信
astonish|v. 使惊讶
auction|n./v. 拍卖
audit|n./v. 审计；审核
augment|v. 增加；增强
authority|n. 权威；当局
autonomy|n. 自治；自主
avail|v. 有利；利用
avenue|n. 途径；大道
aviation|n. 航空
baseline|n. 基准；基线
benchmark|n. 基准；标杆
bilateral|adj. 双边的
blatant|adj. 公然的；明显的
bleak|adj. 荒凉的；黯淡的
blunt|adj. 钝的；直率的
boundary|n. 边界；界限
bracket|n. 括号；支架
breadth|n. 宽度；广度
breakdown|n. 崩溃；故障；细分
breakthrough|n. 突破
brisk|adj. 轻快的；兴隆的
brittle|adj. 易碎的；脆弱的
bulk|n. 大部分；体积
buoyant|adj. 有浮力的；乐观的
calibrate|v. 校准
capability|n. 能力；性能
capacity|n. 容量；能力
caption|n. 标题；字幕
captive|n. 俘虏 adj. 被俘的
casual|adj. 随意的；偶然的
casualty|n. 伤亡人员
catalyst|n. 催化剂；促进因素
caveat|n. 警告；注意事项
census|n. 人口普查
certainty|n. 确定性；必然
certify|v. 证明；认证
channel|n. 频道；渠道 v. 引导
chaos|n. 混乱；无序
characterize|v. 描述…的特征
charitable|adj. 慈善的；宽容的
chronic|adj. 慢性的；积习难改的
circulation|n. 流通；发行量
circumstance|n. 环境；情况
cite|v. 引用；引证
civil|adj. 公民的；文明的
claim|v./n. 声称；索赔
clash|v./n. 冲突；撞击
classic|adj. 经典的 n. 杰作
clause|n. 子句；条款
client|n. 客户；委托人
climate|n. 气候；氛围
climax|n. 高潮；顶点
cluster|n. 群；簇 v. 聚集
collaborate|v. 合作；协作
collapse|v./n. 倒塌；崩溃
colleague|n. 同事
collide|v. 碰撞；冲突
colony|n. 殖民地；群体
combine|v. 结合；联合
commentary|n. 评论；解说
commit|v. 犯（罪）；承诺
communicate|v. 交流；传达
community|n. 社区；群体
commute|v. 通勤
compact|adj. 紧凑的 v. 压缩
comparable|adj. 可比较的
compatible|adj. 兼容的；合得来的
compel|v. 强迫；迫使
complex|adj. 复杂的 n. 综合体
complicate|v. 使复杂化
compliment|n./v. 赞美
comply|v. 遵守；顺从
component|n. 组成部分；部件
compound|n. 化合物 adj. 复合的
comprehend|v. 理解；包含
conceal|v. 隐藏；隐瞒
concede|v. 承认；让步
concise|adj. 简明的
confer|v. 商议；授予
confine|v. 限制；禁闭
conform|v. 遵守；符合
confront|v. 面对；对抗
consent|n./v. 同意；准许
conserve|v. 保护；节约
considerable|adj. 相当大的
consolidate|v. 巩固；合并
conspicuous|adj. 显眼的；突出的
constant|adj. 不断的；恒定的
constraint|n. 约束；限制
consult|v. 咨询；查阅
consume|v. 消耗；消费
contemplate|v. 沉思；考虑
contemporary|adj. 当代的；同时代的
contempt|n. 轻视；蔑视
contend|v. 竞争；主张
contest|n./v. 比赛；争夺
context|n. 上下文；背景
continual|adj. 不断的；频繁的
contract|n. 合同 v. 收缩
contradict|v. 反驳；与…矛盾
contrary|adj. 相反的
contrast|n./v. 对比；对照
contribute|v. 贡献；促成
contrive|v. 设法做到；策划
controversial|adj. 有争议的
convenience|n. 方便；便利
converge|v. 汇聚；趋同
convert|v. 转换；改变信仰
convey|v. 传达；运送
convince|v. 说服；使确信
cooperate|v. 合作
coordinate|v. 协调 n. 坐标
cope|v. 应对；处理
corporate|adj. 公司的；法人的
correlate|v. 关联；相关
correspond|v. 符合；通信
corrupt|adj. 腐败的 v. 腐蚀
credible|adj. 可信的
crucial|adj. 至关重要的
crude|adj. 粗糙的；原油的
cruel|adj. 残忍的
crush|v. 压碎；使失望
crust|n. 外壳；地壳`
  },
  {
    id: 'tem4',
    name: '专四词汇',
    sub: 'TEM-4',
    desc: '英语专业四级高阶词汇',
    color: '#38BFA7',
    words: `abate|/əˈbeɪt/|v. 减轻；减弱|The storm began to abate.|暴风雨开始减弱。
abdicate|/ˈæbdɪkeɪt/|v. 退位；放弃|The king abdicated the throne.|国王退位了。
aberration|/ˌæbəˈreɪʃn/|n. 反常现象；偏差|This is an aberration from the norm.|这是偏离常规的现象。
abhor|/əbˈhɔː/|v. 厌恶；憎恨|She abhors violence.|她厌恶暴力。
abject|/ˈæbdʒekt/|adj. 凄惨的；卑鄙的|They lived in abject poverty.|他们生活在极度贫困中。
ablaze|/əˈbleɪz/|adj. 着火的；闪耀的|The building was ablaze.|大楼着火了。
abound|/əˈbaʊnd/|v. 大量存在；充满|Wildlife abounds in this area.|这个地区野生动物很多。
abridge|/əˈbrɪdʒ/|v. 删节；缩短|The book was abridged for children.|这本书为儿童作了删节。
absolve|/əbˈzɒlv/|v. 免除；赦免|He was absolved of all blame.|他被免除了所有责任。
abstain|/əbˈsteɪn/|v. 戒除；弃权|He abstained from voting.|他投票弃权。
acclaim|/əˈkleɪm/|v./n. 称赞；喝彩|The film was widely acclaimed.|这部电影广受赞誉。
accord|/əˈkɔːd/|n./v. 一致；协议|The two sides reached an accord.|双方达成了协议。
accountable|/əˈkaʊntəbl/|adj. 负有责任的|You are accountable for this mistake.|你要对这个错误负责。
accrue|/əˈkruː/|v. 积累；产生|Interest accrues over time.|利息随时间累积。
accumulate|/əˈkjuːmjuleɪt/|v. 积累；积聚|He accumulated a fortune.|他积累了财富。
acquaint|/əˈkweɪnt/|v. 使熟悉|I am acquainted with the subject.|我熟悉这个主题。
acquiesce|/ˌækwiˈes/|v. 默许；勉强同意|She acquiesced to his demand.|她勉强同意了他的要求。
acquit|/əˈkwɪt/|v. 宣判无罪；免除责任|The jury acquitted him.|陪审团宣判他无罪。
adamant|/ˈædəmənt/|adj. 坚决的；不动摇的|She was adamant about leaving.|她坚决要离开。
adept|/əˈdept/|adj. 熟练的；擅长的|He is adept at negotiation.|他擅长谈判。
adjourn|/əˈdʒɜːn/|v. 休会；延期|The meeting adjourned at noon.|会议在中午休会。
adjudicate|/əˈdʒuːdɪkeɪt/|v. 裁决；判定|The court adjudicated the dispute.|法庭裁决了这起纠纷。
admirable|/ˈædmərəbl/|adj. 令人钦佩的|She did an admirable job.|她做得令人钦佩。
admonish|/ədˈmɒnɪʃ/|v. 告诫；责备|The teacher admonished the student.|老师告诫了那个学生。
adorn|/əˈdɔːn/|v. 装饰；打扮|The room was adorned with flowers.|房间里装饰着鲜花。
adroit|/əˈdrɔɪt/|adj. 熟练的；灵巧的|He is an adroit negotiator.|他是个老练的谈判者。
advent|/ˈædvent/|n. 到来；出现|The advent of technology changed lives.|科技的到来改变了生活。
adversary|/ˈædvəsəri/|n. 对手；敌手|He faced a worthy adversary.|他面对一个势均力敌的对手。
adverse|/ˈædvɜːs/|adj. 不利的；相反的|The weather had an adverse effect.|天气产生了不利影响。
affable|/ˈæfəbl/|adj. 和蔼可亲的|He is an affable host.|他是位和蔼的主人。
afflict|/əˈflɪkt/|v. 折磨；使痛苦|The disease afflicts many people.|这种疾病折磨着许多人。
affluent|/ˈæfluənt/|adj. 富裕的；丰富的|They live in an affluent neighborhood.|他们住在富裕的社区。
aggrandize|/əˈɡrændaɪz/|v. 夸大；增大|He tried to aggrandize his achievements.|他试图夸大自己的成就。
agile|/ˈædʒaɪl/|adj. 敏捷的；灵活的|She has an agile mind.|她思维敏捷。
agitate|/ˈædʒɪteɪt/|v. 搅动；使激动|He was agitated by the news.|这消息使他激动不安。
agony|/ˈæɡəni/|n. 极大的痛苦|She was in agony after the injury.|受伤后她极度痛苦。
alacrity|/əˈlækrəti/|n. 敏捷；乐意|He accepted with alacrity.|他欣然接受。
alienate|/ˈeɪliəneɪt/|v. 使疏远；离间|His behavior alienated his friends.|他的行为使朋友们疏远了他。
alias|/ˈeɪliəs/|n. 别名；化名|The criminal used an alias.|罪犯使用了化名。
alleviate|/əˈliːvieɪt/|v. 减轻；缓解|The medicine alleviated the pain.|药物减轻了疼痛。
allude|/əˈluːd/|v. 暗指；间接提到|Are you alluding to my mistake?|你是在暗指我的错误吗？
allure|/əˈljʊə/|n./v. 诱惑；吸引力|The city has a certain allure.|这座城市有某种吸引力。
aloof|/əˈluːf/|adj. 冷漠的；疏远的|He remained aloof from the group.|他一直置身事外。
amiable|/ˈeɪmiəbl/|adj. 和蔼可亲的|She has an amiable personality.|她性格和蔼。
ample|/ˈæmpl/|adj. 充足的；宽敞的|We have ample time.|我们有充足的时间。
amplify|/ˈæmplɪfaɪ/|v. 放大；增强|The sound was amplified.|声音被放大了。
anecdote|/ˈænɪkdəʊt/|n. 轶事；趣闻|He told a funny anecdote.|他讲了一个有趣的轶事。
anguish|/ˈæŋɡwɪʃ/|n./v. 极度痛苦|She was filled with anguish.|她充满痛苦。
animosity|/ˌænɪˈmɒsəti/|n. 敌意；仇恨|There is animosity between them.|他们之间有敌意。
anomaly|/əˈnɒməli/|n. 异常；反常现象|This is a statistical anomaly.|这是一个统计异常。
abbreviate|v. 缩写；简略
abdication|n. 退位；放弃
aberrant|adj. 反常的
abeyance|n. 中止；搁置
abhorrence|n. 厌恶；憎恨
abiding|adj. 持久的；不变的
aboriginal|adj. 土著的 n. 土著居民
abort|v. 中止；流产
abrasion|n. 磨损；擦伤
abreast|adv. 并排；了解…的
abridgement|n. 删节；缩写
abscond|v. 潜逃；隐匿
absolution|n. 赦免；宽恕
abstinence|n. 节制；禁欲
abstracted|adj. 心不在焉的
abundance|n. 丰富；充裕
abusive|adj. 辱骂的；滥用的
accede|v. 同意；就任
acceptable|adj. 可接受的
accessory|n. 附件；同谋 adj. 附加的
accidental|adj. 意外的
accommodation|n. 住宿；适应
accost|v. 搭讪；接近
accountability|n. 责任；问责
accredited|adj. 公认的；获得认证的
accumulation|n. 积累
accustomed|adj. 习惯的
achievement|n. 成就；完成
acknowledgement|n. 承认；致谢
acquaintance|n. 熟人；了解
acquiescence|n. 默许；勉强同意
acquisition|n. 获得；习得
acquittal|n. 宣判无罪
acrobatic|adj. 杂技的
acronym|n. 首字母缩略词
actuate|v. 驱动；激励
adage|n. 格言；谚语
adamantly|adv. 坚决地
adaptation|n. 适应；改编
addendum|n. 补遗；附录
addicted|adj. 上瘾的
adduce|v. 引证；提出
adherence|n. 坚持；遵守
adjunct|n. 附属物；兼职
adjournment|n. 休会；延期
adjudication|n. 裁决；判定
administrative|adj. 行政的；管理的
admissible|adj. 可接受的；可采纳的
admonition|n. 告诫；警告
adolescence|n. 青春期
adoption|n. 采用；收养
adoration|n. 崇拜；爱慕
adornment|n. 装饰；装饰品
adrenaline|n. 肾上腺素
adroitly|adv. 熟练地；灵巧地
adulation|n. 奉承；谄媚
adventurous|adj. 爱冒险的
adverb|n. 副词
adversarial|adj. 对抗的；敌对的
advocacy|n. 提倡；辩护
aerospace|n. 航空航天
affability|n. 和蔼可亲
affectionate|adj. 深情的；挚爱的
affidavit|n. 宣誓书
affiliation|n. 隶属；附属机构
affinity|n. 亲和力；密切关系
affliction|n. 折磨；痛苦
affluence|n. 富裕；丰富
agglomeration|n. 聚集；团块
aggravate|v. 加重；激怒
aggregate|n. 总计 adj. 合计的
aggression|n. 侵略；攻击性
agility|n. 敏捷；灵活
agitation|n. 骚动；激动
agnostic|n. 不可知论者
agrarian|adj. 农业的；土地的
alcoholism|n. 酒精中毒
alertness|n. 警觉；机敏
alienation|n. 疏远；异化
alignment|n. 结盟；对齐
allay|v. 减轻；平息
allegiance|n. 忠诚；拥护
allegory|n. 寓言；象征
alleviation|n. 减轻；缓解
allot|v. 分配；拨给
alloy|n. 合金
allusion|n. 暗指；典故
aloofness|n. 冷漠；疏远
alteration|n. 改变；改动
altruism|n. 利他主义
amalgamation|n. 融合；合并
amateurish|adj. 业余的；不熟练的
ambivalent|adj. 矛盾的；犹豫不决的
amenable|adj. 顺从的；易接受的
amenity|n. 便利设施；舒适
amiability|n. 和蔼；亲切
amicable|adj. 友好的；和睦的
amnesty|n. 大赦；特赦
amorous|adj. 多情的；恋爱的
amorphous|adj. 无定形的；模糊的
amphibious|adj. 两栖的
analgesic|n. 止痛药
analogous|adj. 类似的；相似的
anarchist|n. 无政府主义者
anatomy|n. 解剖学；结构
ancestral|adj. 祖先的；祖传的
anchor|n. 锚 v. 抛锚；奠定基础
anecdotal|adj. 轶事的；趣闻的
angelic|adj. 天使般的；善良的
annexation|n. 兼并；附加
annihilate|v. 消灭；彻底击败
annoyance|n. 烦恼；恼怒
annuity|n. 年金；养老金
antagonism|n. 敌对；对抗
antagonize|v. 使敌对；惹恼
antarctic|adj. 南极的
anthropology|n. 人类学
antibiotic|n. 抗生素
antisocial|adj. 反社会的；不合群的
aperture|n. 孔；光圈
apex|n. 顶点；尖端
apocalyptic|adj. 启示录的；灾难性的
apology|n. 道歉；辩解
apostle|n. 使徒；倡导者
appalling|adj. 骇人的；极差的
appeasement|n. 绥靖；安抚
appendix|n. 附录；阑尾
applicable|adj. 适用的；合适的
applicant|n. 申请人
appointment|n. 任命；约会
appraisal|n. 评估；鉴定
apprehension|n. 理解；忧虑；逮捕
apprentice|n. 学徒；新手
appropriation|n. 拨款；挪用
approximate|adj. 近似的；大约的
aptitude|n. 天赋；才能
aquatic|adj. 水生的；水中的
arboretum|n. 植物园；树木园
archaeology|n. 考古学
architectural|adj. 建筑的；建筑学的
ardently|adv. 热烈地；热切地
armada|n. 舰队
aroma|n. 香气；芳香
arrogant|adj. 傲慢的；自大的
arsenal|n. 军械库；武器库
artery|n. 动脉；干道
artifact|n. 人工制品；文物
artisan|n. 工匠；手艺人
ascribe|v. 归因于；归咎于
ashore|adv. 在岸上；向岸上
aspiration|n. 渴望；抱负
assail|v. 攻击；困扰
assassinate|v. 暗杀；刺杀
assault|n./v. 袭击；攻击
assembly|n. 集会；装配
assent|n./v. 同意；赞成
assertion|n. 断言；主张
assessment|n. 评估；评定
assistance|n. 帮助；援助
association|n. 协会；关联
assumption|n. 假设；承担
astonishment|n. 惊讶；惊愕
astronaut|n. 宇航员
astronomy|n. 天文学
asylum|n. 避难所；精神病院
attainment|n. 达到；成就
attendance|n. 出席；到场
attendant|n. 服务员 adj. 伴随的
attestation|n. 证明；证实
attic|n. 阁楼；顶楼
attire|n. 服装；盛装
attorney|n. 律师；代理人
attractive|adj. 有吸引力的；迷人的
audience|n. 观众；听众
auditorium|n. 礼堂； auditorium
authenticity|n. 真实性；正宗
authoritative|adj. 权威的；可信的
authorization|n. 授权；批准
autobiography|n. 自传
automaton|n. 机器人；自动机
autonomous|adj. 自治的；自主的
auxiliary|adj. 辅助的；备用的
availability|n. 可获得性；可用性
avalanche|n. 雪崩；大量涌现
avenge|v. 报仇；为…复仇
aversion|n. 厌恶；反感
aviary|n. 鸟舍；鸟笼
avidity|n. 贪婪；热心
avocation|n. 副业；业余爱好
awakening|n. 觉醒；苏醒
awe|n. 敬畏；惊叹
awkward|adj. 尴尬的；笨拙的
axiom|n. 公理；准则`
  },
  {
    id: 'tem8',
    name: '专八词汇',
    sub: 'TEM-8',
    desc: '英语专业八级高难词汇',
    color: '#F09A5B',
    words: `abstruse|/əbˈstruːs/|adj. 深奥的；难懂的|The theory is abstruse.|这个理论很深奥。
acerbic|/əˈsɜːbɪk/|adj. 尖酸的；刻薄的|He made an acerbic remark.|他说了一句刻薄的话。
acrimony|/ˈækrɪməni/|n. 尖刻；愤恨|The dispute ended in acrimony.|争执以恶语收场。
affectation|/ˌæfekˈteɪʃn/|n. 做作；假装|His accent is pure affectation.|他的口音纯属做作。
amalgam|/əˈmælɡəm/|n. 混合物；融合|The band is an amalgam of styles.|这支乐队融合了多种风格。
anachronism|/əˈnækrənɪzəm/|n. 时代错误；不合时宜|The phone in the painting is an anachronism.|画中的手机是个时代错误。
anathema|/əˈnæθəmə/|n. 诅咒；极受厌恶的事物|Dishonesty is anathema to him.|他对不诚实深恶痛绝。
ancillary|/ænˈsɪləri/|adj. 辅助的；附属的|This is ancillary to the main issue.|这是次要问题。
antagonist|/ænˈtæɡənɪst/|n. 对手；敌手|The hero faced his antagonist.|主人公面对他的对手。
antecedent|/ˌæntɪˈsiːdnt/|n. 先例；前情|This event has no antecedent.|这件事没有先例。
anthology|/ænˈθɒlədʒi/|n. 选集；文选|This is an anthology of poems.|这是一本诗歌选集。
antipathy|/ænˈtɪpəθi/|n. 厌恶；反感|She has an antipathy to spiders.|她讨厌蜘蛛。
antithesis|/ænˈtɪθəsɪs/|n. 对立面；对比|Silence is the antithesis of noise.|沉默是噪音的对立面。
apathy|/ˈæpəθi/|n. 冷漠；无兴趣|Voter apathy is a problem.|选民的冷漠是个问题。
apocryphal|/əˈpɒkrɪfl/|adj. 伪造的；可疑的|The story is probably apocryphal.|这个故事可能是虚构的。
apogee|/ˈæpədʒiː/|n. 最高点；巅峰|His career reached its apogee.|他的事业达到了巅峰。
appease|/əˈpiːz/|v. 安抚；绥靖|The government tried to appease the protesters.|政府试图安抚抗议者。
approbation|/ˌæprəˈbeɪʃn/|n. 认可；赞许|He sought his father's approbation.|他寻求父亲的认可。
arbiter|/ˈɑːbɪtə/|n. 仲裁者；裁判|He is the arbiter of taste.|他是品味的仲裁者。
arcane|/ɑːˈkeɪn/|adj. 神秘的；深奥的|The ritual is arcane.|这个仪式很神秘。
archaic|/ɑːˈkeɪɪk/|adj. 古老的；过时的|The law is archaic.|这项法律已过时。
arduous|/ˈɑːdjuəs/|adj. 艰巨的；费力的|It was an arduous journey.|这是一段艰难的旅程。
artifice|/ˈɑːtɪfɪs/|n. 诡计；欺骗|He achieved it by artifice.|他靠诡计达成了此事。
ascetic|/əˈsetɪk/|adj. 苦行的 n. 苦行者|He leads an ascetic life.|他过着苦行生活。
assiduous|/əˈsɪdjuəs/|adj. 勤勉的；专心的|She is assiduous in her studies.|她学习勤勉。
assuage|/əˈsweɪdʒ/|v. 缓和；减轻|Nothing could assuage his grief.|什么都无法减轻他的悲伤。
astute|/əˈstjuːt/|adj. 精明的；敏锐的|He is an astute businessman.|他是精明的商人。
atonement|/əˈtəʊnmənt/|n. 赎罪；补偿|He did it as atonement.|他这样做是为了赎罪。
audacious|/ɔːˈdeɪʃəs/|adj. 大胆的；无畏的|It was an audacious plan.|这是个大胆的计划。
auspicious|/ɔːˈspɪʃəs/|adj. 吉祥的；有希望的|The venture had an auspicious start.|这项事业开局顺利。
austere|/ɒˈstɪə/|adj. 严峻的；简朴的|The room was austere and cold.|房间简朴而寒冷。
avarice|/ˈævərɪs/|n. 贪婪|Avarice is a deadly sin.|贪婪是致命的罪过。
avert|/əˈvɜːt/|v. 避免；转移|Quick action averted a disaster.|迅速行动避免了一场灾难。
avid|/ˈævɪd/|adj. 热切的；酷爱的|She is an avid reader.|她是个热爱阅读的人。
avow|/əˈvaʊ/|v. 公开承认；声明|He avowed his faith.|他公开表明了他的信仰。
behemoth|/bɪˈhiːmɒθ/|n. 庞然大物|The company is a behemoth.|这家公司是个庞然大物。
belligerent|/bɪˈlɪdʒərənt/|adj. 好战的；挑衅的|He took a belligerent stance.|他采取了好战的立场。
bequeath|/bɪˈkwiːð/|v. 遗赠；留下|He bequeathed his fortune to charity.|他把财产遗赠给慈善机构。
bereft|/bɪˈreft/|adj. 被剥夺的；失去的|She was bereft of hope.|她失去了希望。
blithe|/blaɪð/|adj. 无忧无虑的；轻率的|He was blithe about the danger.|他对危险满不在乎。
boon|/buːn/|n. 恩惠；福利|The technology is a boon to humanity.|这项技术造福人类。
bourgeois|/ˈbʊəʒwɑː/|adj. 资产阶级的；庸俗的|He rejected bourgeois values.|他摒弃资产阶级价值观。
brazen|/ˈbreɪzn/|adj. 厚颜无耻的|She made a brazen lie.|她公然撒谎。
bucolic|/bjuːˈkɒlɪk/|adj. 田园的；乡村的|The painting shows a bucolic scene.|这幅画展现了田园风光。
burgeon|/ˈbɜːdʒən/|v. 迅速增长；发芽|The city's population burgeoned.|城市人口迅速增长。
burnish|/ˈbɜːnɪʃ/|v. 擦亮；抛光|He burnished his reputation.|他提升了自己的声誉。
buttress|/ˈbʌtrəs/|n. 扶壁 v. 支持|The evidence buttresses his claim.|证据支持了他的说法。
cajole|/kəˈdʒəʊl/|v. 哄骗；劝诱|She cajoled him into helping.|她哄他帮忙。
callous|/ˈkæləs/|adj. 冷酷无情的|He was callous to her suffering.|他对她的痛苦无动于衷。
abattoir|n. 屠宰场
abdomen|n. 腹部
aberrational|adj. 反常的；偏离常规的
ablution|n. 沐浴；洗手礼
abnegation|n. 放弃；克己
aborigine|n. 土著居民
abortive|adj. 失败的；流产的
abrogation|n. 废除；取消
abscess|n. 脓肿
abstraction|n. 抽象；抽象概念
absurdity|n. 荒谬；荒唐
acrid|adj. 辛辣的；尖刻的
acrimonious|adj. 尖刻的；激烈的
addiction|n. 上瘾；沉溺
addle|v. 使混乱；使糊涂
adherent|n. 追随者 adj. 粘着的
adjuration|n. 恳求；宣誓
adjutant|n. 副官；助手
admiralty|n. 海军部；海事法庭
admonitory|adj. 警告的；劝告的
adoptive|adj. 收养的；采用的
adore|v. 崇拜；爱慕
advancement|n. 进步；晋升
adventitious|adj. 偶然的；外来的
aerial|adj. 空中的；航空的
aerodynamic|adj. 空气动力学的
affair|n. 事务；风流韵事
affront|n./v. 冒犯；侮辱
aggrandizement|n. 扩大；夸大
aggregation|n. 聚集；集合体
alienist|n. 精神病学家
allegation|n. 指控；说法
allotment|n. 分配；份额
altercation|n. 争吵；争论
altruistic|adj. 利他的；无私的
ambivalence|n. 矛盾心理；犹豫不决
amble|v./n. 漫步；缓行
ameliorate|v. 改善；改良
amenities|n. 便利设施；舒适条件
amity|n. 友好；和睦
amphitheater|n. 圆形剧场；露天剧场
amplitude|n. 振幅；广度
amputate|v. 截肢；切除
analects|n. 选集；论集
analog|adj. 类似的 n. 类似物
anarchy|n. 无政府状态；混乱
anatomical|adj. 解剖的；结构的
ancestral|adj. 祖先的；祖传的
annexation|n. 兼并；吞并
annihilation|n. 消灭；彻底毁灭
antagonism|n. 敌对；对抗
anthropocentric|adj. 以人类为中心的
apocalypse|n. 启示录；大灾难
apostasy|n. 叛教；背弃
apothecary|n. 药剂师；药房
aquiline|adj. 鹰钩状的；鹰般的
arbitrator|n. 仲裁者；裁判
archbishop|n. 大主教
archetype|n. 原型；典型
ardor|n. 热情；炽热
arguable|adj. 可论证的；有疑问的
arid|adj. 干旱的；枯燥的
aristocracy|n. 贵族统治；贵族阶层
armistice|n. 停战协定
aromatic|adj. 芳香的；有香气的
arrears|n. 欠款；拖延
arriviste|n. 暴发户；野心家
arterial|adj. 动脉的；干线的
ascendancy|n. 优势；支配地位
askew|adj. 歪斜的；错误的
aspirant|n. 有抱负的人； aspirant
assassination|n. 暗杀；刺杀
assiduity|n. 勤勉；专心
astigmatism|n. 散光
astound|v. 使震惊；使大吃一惊
atavism|n. 返祖现象；复古
atheism|n. 无神论
atone|v. 赎罪；弥补
atrocity|n. 暴行；凶残
atrium|n. 中庭；前庭
attenuate|v. 削弱；使变细
attest|v. 证明；作证
atypical|adj. 非典型的；异常的
audacity|n. 大胆；厚颜无耻
augur|v. 预示；预言
august|adj. 威严的；庄严的
auspice|n. 赞助；预兆
authoritarian|adj. 专制的 n. 权威主义者
autocratic|adj. 独裁的；专制的
autopsy|n. 尸检；事后分析
aversion|n. 厌恶；反感
aviary|n. 鸟舍；大型鸟笼
avowal|n. 公开承认；声明
awry|adj. 歪曲的；出错的
babble|v. 胡言乱语；潺潺声
backbite|v. 背后诽谤；说人坏话
badger|v. 纠缠；设陷阱捕獾
baffle|v. 使困惑；挫败
bagatelle|n. 小事；无价值的东西
bait|v. 引诱 n. 诱饵
bale|n. 捆；包 v. 打包
balk|v. 阻止；犹豫不决
ballad|n. 民谣；叙事诗
ballast|n. 压舱物；镇流器
balmy|adj. 温和的；芳香的
banal|adj. 平庸的；陈腐的
bandy|v. 传播；来回争论
bane|n. 祸根；毒药
banish|v. 放逐；驱逐
banter|n./v. 玩笑；打趣
barbarian|n. 野蛮人 adj. 野蛮的
bard|n. 吟游诗人；诗人
barge|n. 驳船 v. 闯入；笨手笨脚地移动
barometer|n. 气压计；晴雨表
baroque|adj. 巴洛克式的；华丽的
barrage|n. 弹幕；大量
barrister|n. 出庭律师
bashful|adj. 害羞的；羞怯的
bask|v. 晒太阳；享受乐趣
bastion|n. 堡垒；据点
bathos|n. 突降；陈词滥调
baton|n. 指挥棒；警棍
bauble|n. 小玩意；廉价饰品
bazaar|n. 集市；市场
beacon|n. 灯塔；信标
beget|v. 产生；生（子）
begrudge|v. 吝惜；嫉妒
beguile|v. 欺骗；使着迷
benediction|n. 祝福；赐福
benefactor|n. 恩人；捐助者
benevolence|n. 仁慈；善行
benign|adj. 良性的；和蔼的
berate|v. 严厉指责；训斥
bereavement|n. 丧失亲人；悲痛
beseech|v. 恳求；哀求
beset|v. 困扰；包围
besiege|v. 围攻；困扰
bestow|v. 授予；给予
betray|v. 背叛；泄露
beverage|n. 饮料
bicker|v. 争吵；口角
bifurcate|v. 分叉；分支
bigot|n. 偏执者；顽固分子
bilious|adj. 胆汁质的；易怒的
blandish|v. 奉承；哄骗
blasphemy|n. 亵渎；咒骂
blemish|n. 瑕疵 v. 玷污
bloated|adj. 肿胀的；臃肿的
bludgeon|v. 用大头棒打；胁迫
bluff|v. 吓唬 n. 虚张声势
blur|v. 使模糊 n. 模糊
blush|v. 脸红；羞愧
boast|v. 吹嘘；自豪地拥有
bogus|adj. 伪造的；假的
bolster|v. 支持；增强
bombastic|adj. 夸大的；浮夸的
bonanza|n. 富矿；幸运之事
bootless|adj. 无益的；徒劳的
bottleneck|n. 瓶颈；阻碍
bountiful|adj. 慷慨的；丰富的
breach|n. 违反；裂口 v. 突破
breathless|adj. 气喘吁吁的；屏息的
brevity|n. 简洁；短暂
brimming|adj. 满溢的；充满的
broach|v. 提出；开启
bromide|n. 溴化物；陈词滥调
buffer|n. 缓冲器；缓冲区
bulwark|n. 堡垒；防御物
bumptious|adj. 自以为是的；傲慢的
busybody|n. 爱管闲事的人
bylaw|n. 细则；地方法规`
  }
];

function parseWords(raw) {
  return raw.trim().split('\n').map(function (line) {
    var parts = line.split('|');
    var word = (parts[0] || '').trim();
    // 支持两种写法：单词|释义（两列），或 单词|音标|释义|例句|例句翻译（多列）
    if (parts.length <= 2) {
      return { word: word, phonetic: '', meaning: (parts[1] || '').trim(), example: '', exampleTranslation: '' };
    }
    return {
      word: word,
      phonetic: (parts[1] || '').trim(),
      meaning: (parts[2] || '').trim(),
      example: (parts[3] || '').trim(),
      exampleTranslation: (parts[4] || '').trim()
    };
  }).filter(function (w) { return w.word; });
}

var BUILTIN_BOOKS = RAW_BOOKS.map(function (b) {
  return Object.assign({}, b, { words: parseWords(b.words), builtin: true });
});
