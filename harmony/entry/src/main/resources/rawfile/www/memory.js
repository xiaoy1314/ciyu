/* SSP-MMC 记忆模型与最优复习策略
   论文：Ye, Su & Cao, "A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling", KDD 2022
   开源实现参考：https://github.com/maimemo/SSP-MMC （MIT License）
   - 记忆状态：难度 d ∈ [1,18]、记忆半衰期/稳定性 h（天）
   - 回忆概率（遗忘曲线）：R(t) = 2^(-t / h)
   - 复习成功：h' = h * (1 + exp(3.81) * d^-0.534 * h^-0.127 * (1-R)^0.97)
   - 复习失败：h' = exp(-0.041) * d^-0.041 * h^0.377 * (1-R)^-0.227，同时 d = min(18, d+2)
   - 下次间隔：由本文件下方按论文 MDP 求解得到的最优策略表 SSPMMC_POLICY 查得（半衰期按 1.05 倍离散）
*/
var SSPMMC_BASE = 1.05, SSPMMC_MIN_INDEX = -30;
var SSPMMC_POLICY = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,3,3,3,3,3,3,3,3,3,3,3,3,3,3,4,3,4,4,5,4,4,4,4,4,4,4,4,4,4,6,4,5,5,4,17,17,17,17,17,16,16,16,16,16,15,15,15,15,14,14,14,13,13,13,12,12,11,11,10,10,9,9,8,7,7,6,5,5,4,3,2,1,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,4,5,5,5,5,5,6,6,5,5,6,6,5,5,6,6,8,8,6,7,7,7,7,8,6,7,8,7,7,8,25,24,24,24,23,23,22,22,22,21,21,20,20,19,18,18,17,17,16,15,14,13,13,12,11,10,9,8,6,5,4,3,1,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,3,2,3,3,3,3,3,3,3,3,3,3,4,3,6,7,9,9,7,7,8,9,7,8,9,7,8,10,9,8,10,9,8,10,9,8,9,8,7,10,30,30,29,28,28,27,27,26,25,25,24,23,22,22,21,20,19,18,17,16,15,13,12,11,9,8,6,5,3,1,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,3,3,2,2,3,3,3,3,3,3,3,3,3,3,4,3,4,3,4,4,4,5,6,5,5,4,5,8,8,9,8,10,9,8,10,9,8,10,9,9,10,10,12,11,11,11,12,11,13,10,34,33,32,32,31,30,29,28,27,26,25,24,23,22,21,20,18,17,16,14,13,11,9,7,6,4,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,1,2,2,2,2,2,2,2,2,2,2,3,4,4,3,4,4,3,3,4,4,5,4,5,5,6,5,4,6,5,5,5,7,11,10,10,12,10,9,12,11,11,12,12,15,12,14,10,13,13,12,13,12,14,12,13,37,36,35,34,33,32,31,30,29,28,26,25,24,22,21,19,18,16,14,12,10,8,6,4,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,1,2,2,2,2,2,2,2,2,2,2,2,2,2,3,3,3,3,2,5,5,5,4,5,5,6,6,4,6,5,7,5,7,8,6,7,6,7,7,12,11,15,12,14,14,13,13,16,13,15,13,14,16,14,15,14,12,13,12,11,39,38,37,36,35,33,32,31,29,28,26,25,23,21,20,18,16,14,11,9,7,4,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,3,2,3,3,3,3,3,4,3,5,6,5,5,4,5,6,6,7,7,6,7,8,6,7,6,7,8,7,6,16,12,13,15,13,15,16,14,15,13,15,16,14,13,17,13,19,15,14,13,42,41,39,38,36,35,34,32,30,29,27,25,23,21,19,17,15,12,10,7,5,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,2,2,2,2,2,2,2,2,2,2,2,3,3,3,3,2,4,3,3,4,3,4,6,5,4,6,7,7,6,7,8,6,7,8,7,9,8,9,8,7,8,7,9,14,16,13,15,13,14,16,17,18,14,20,16,15,16,15,14,15,16,17,44,42,41,39,38,36,35,33,31,29,27,25,23,21,18,16,13,11,8,5,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,1,2,2,1,2,2,2,2,3,3,2,3,3,4,3,3,3,3,4,4,4,3,4,3,4,5,4,7,7,7,6,7,8,8,9,8,7,8,7,9,8,10,7,8,11,17,16,17,18,19,20,16,17,16,17,16,17,16,19,18,21,20,19,46,44,42,41,39,37,35,33,31,29,27,24,22,20,17,14,11,8,5,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,2,1,2,2,2,2,2,2,3,3,2,3,3,4,3,3,4,3,3,4,4,4,4,4,4,5,4,4,6,7,6,7,9,8,7,8,7,9,7,9,7,8,9,10,12,13,12,17,18,19,17,16,17,16,19,16,19,20,19,18,17,20,19,20,21,47,45,43,41,39,37,35,33,31,28,26,23,21,18,15,12,9,6,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,2,2,2,2,2,2,2,3,2,3,2,4,3,2,4,3,3,4,4,4,4,5,4,5,4,5,6,7,5,5,5,6,10,8,7,9,7,9,9,9,8,9,12,12,11,12,11,13,11,16,19,22,21,22,21,20,19,20,17,20,19,20,21,17,18,48,46,44,42,39,37,35,32,30,27,25,22,19,16,13,9,6,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,2,2,2,2,2,2,2,3,2,3,3,3,3,2,4,3,3,4,4,4,4,5,4,5,4,6,6,6,5,6,5,6,5,6,7,9,9,9,8,11,11,10,10,13,12,13,11,8,10,9,11,18,17,20,19,20,21,20,19,20,21,20,21,17,18,19,50,48,46,44,42,39,37,34,32,29,26,23,20,17,13,10,6,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,3,2,4,2,3,3,3,4,3,5,3,4,3,4,5,5,6,6,3,5,6,5,6,5,6,7,6,7,9,7,9,12,12,13,13,12,14,12,9,12,10,12,16,15,20,19,22,19,20,21,20,21,22,21,22,21,19,20,18,51,48,46,44,41,38,36,33,30,27,24,21,17,14,10,6,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,1,2,2,2,2,2,2,2,3,3,3,2,2,3,3,4,4,2,3,5,4,4,6,6,5,6,6,6,7,6,7,5,6,7,6,7,8,7,11,6,11,13,10,13,10,12,13,12,14,12,14,12,11,10,24,23,22,21,20,26,22,23,22,20,19,20,21,19,20,51,48,45,43,40,37,34,31,28,25,22,18,14,11,7,3,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,1,2,2,2,2,2,2,3,3,2,3,3,3,3,3,3,3,4,3,5,4,5,4,4,5,4,5,7,7,6,7,6,7,6,7,6,8,6,8,6,8,14,11,13,11,13,14,13,11,12,11,13,14,13,12,11,24,23,22,23,19,23,24,23,24,22,27,25,23,24,53,50,47,45,42,39,36,33,29,26,22,19,15,11,7,3,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,3,2,2,3,3,3,3,4,3,3,3,3,3,4,4,3,3,4,4,5,6,5,7,5,6,7,8,7,6,7,6,7,6,7,5,12,14,11,13,11,13,11,13,17,16,12,16,17,16,15,25,24,25,24,25,21,22,24,22,23,28,26,24,22,55,52,49,46,43,40,37,34,30,27,23,19,15,11,7,3,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,2,2,2,2,2,2,2,3,3,3,2,3,3,3,4,4,4,3,5,4,4,3,4,5,4,4,5,7,6,7,5,6,7,8,7,8,7,9,7,9,6,9,12,14,12,10,12,16,15,16,15,14,15,14,13,12,17,22,26,25,26,25,23,28,26,27,22,20,21,19,20,54,51,48,45,42,38,35,32,28,24,20,16,12,7,3,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,1,2,2,2,2,2,2,2,2,2,3,3,4,3,3,3,3,3,3,5,4,4,4,4,4,4,5,7,5,6,7,6,7,6,7,6,8,6,8,6,8,7,10,10,10,13,14,13,14,13,14,13,14,13,12,11,10,16,15,14,27,29,27,26,24,25,30,28,26,24,22,23,21,56,53,50,46,43,40,36,33,29,25,21,16,12,7,3,1]
];

var MMC_THETA_DEFAULT = { ra: 3.81, rb: -0.534, rc: -0.127, rd: 0.97, fa: -0.041, fb: -0.041, fc: 0.377, fd: -0.227, dInc: 2 };
function mmcStartHalfLife(d) {
  var p = Math.max(0.925 - 0.05 * d, 0.025);
  return -1 / Math.log2(p);
}
/* 回忆概率：R(t) = 2^(-α·t/h)，α 为个人记忆校准系数（默认 1，由本机复习记录拟合） */
function mmcRecallProbability(h, elapsedDays, alpha) {
  if (!h || h <= 0) return 0;
  var a = (typeof alpha === 'number' && alpha > 0) ? alpha : 1;
  return Math.pow(2, -a * Math.max(0, elapsedDays) / h);
}
/* 记忆状态转移（SSP-MMC / SSP-MMC-Plus DHP 模型 + 可学习参数 θ） */
function mmcNextHalfLife(h, p, d, recalled, theta) {
  var t = Object.assign({}, MMC_THETA_DEFAULT, theta || {});
  d = Math.max(1, Math.min(18, d));
  h = Math.max(0.1, h);
  p = Math.min(0.995, Math.max(0.01, p));
  if (recalled) {
    return h * (1 + Math.exp(t.ra) * Math.pow(d, t.rb) * Math.pow(h, t.rc) * Math.pow(1 - p, t.rd));
  }
  return Math.exp(t.fa) * Math.pow(d, t.fb) * Math.pow(h, t.fc) * Math.pow(1 - p, t.fd);
}
/* 按最优策略表（半衰期按 1.05 倍离散、索引偏移 30）查询下次复习间隔（天） */
function mmcNextInterval(h, d, policy) {
  d = Math.max(1, Math.min(18, Math.round(d || 5)));
  var table = policy && policy.length === 18 ? policy : SSPMMC_POLICY;
  var hc = Math.max(0.1, Math.min(h, 360));
  var k = Math.floor(Math.log(hc) / Math.log(SSPMMC_BASE)) - SSPMMC_MIN_INDEX;
  k = Math.max(0, Math.min(table[d - 1].length - 1, k));
  var ivl = table[d - 1][k] || 1;
  return Math.max(1, Math.min(365, Math.round(ivl)));
}
/* ===== SSP-MMC-Plus 框架：交替进行「记忆预测校准」与「调度策略优化」 =====
   1) 收集本机复习日志（间隔、实际回忆概率、记住/遗忘），拟合个人记忆校准系数 α；
   2) 用 θ 与 α 通过值迭代重新求解随机最短路径 MDP，得到个性化最优间隔策略；
   3) 后续复习按最新策略表安排下次间隔，并在积累新日志后再次迭代。 */
function mmcFitRecallCalibration(logs) {
  var pts = [];
  (logs || []).forEach(function (l) {
    if (l && l.t > 0 && l.h > 0 && (l.r === 0 || l.r === 1)) pts.push(l);
  });
  if (pts.length < 8) return null;
  pts = pts.slice(-300);
  var bestA = 1, bestLoss = Infinity, i, a;
  for (a = 0.6; a <= 1.6001; a += 0.05) {
    var loss = 0;
    for (i = 0; i < pts.length; i++) {
      var p = Math.pow(2, -a * pts[i].t / pts[i].h);
      p = Math.min(0.99, Math.max(0.01, p));
      var r = pts[i].r ? 1 : 0;
      loss += -(r * Math.log(p) + (1 - r) * Math.log(1 - p));
    }
    if (loss < bestLoss) { bestLoss = loss; bestA = a; }
  }
  var alpha = Math.round(bestA * 100) / 100;
  var brier = 0;
  for (i = 0; i < pts.length; i++) {
    var pp = Math.pow(2, -alpha * pts[i].t / pts[i].h);
    brier += Math.pow((pts[i].r ? 1 : 0) - pp, 2);
  }
  return { alpha: alpha, brier: brier / pts.length, n: pts.length };
}
/* 值迭代求解 SSP-MMC 最优策略（与论文 MDP 一致：复习成本 3、遗忘成本 9、目标半衰期≈360 天） */
function mmcSolvePolicy(theta, alpha) {
  var t = Object.assign({}, MMC_THETA_DEFAULT, theta || {});
  var a = (typeof alpha === 'number' && alpha > 0) ? alpha : 1;
  var LEN = 152, DLEN = 18, BASE = 1.05, logBase = Math.log(BASE);
  var hlist = new Float64Array(LEN);
  for (var i = 0; i < LEN; i++) hlist[i] = Math.pow(BASE, i - 30);
  var costs = [], used = [];
  for (var di = 0; di < DLEN; di++) {
    var c = new Float64Array(LEN);
    for (var j = 0; j < LEN - 1; j++) c[j] = 2000;
    c[LEN - 1] = 0;
    costs.push(c);
    var u = new Uint16Array(LEN);
    for (var j2 = 0; j2 < LEN; j2++) u[j2] = 1;
    used.push(u);
  }
  var lnRatio = Math.log(0.3) / Math.log(0.5);
  var expRa = Math.exp(t.ra), expFa = Math.exp(t.fa);
  for (var d = 18; d >= 1; d--) {
    var dIdx = d - 1, dFail = Math.min(dIdx + (t.dInc || 2), DLEN - 1);
    var dPowRb = Math.pow(d, t.rb), dPowFb = Math.pow(d, t.fb);
    for (var iter = 0; iter < 80; iter++) {
      var maxdiff = 0;
      for (var k = LEN - 2; k >= 0; k--) {
        var h = hlist[k];
        var best = costs[dIdx][k], bestIvl = used[dIdx][k];
        var ivlMax = Math.max(1, Math.round(h * lnRatio));
        var hPowRc = Math.pow(h, t.rc), hPowFc = Math.pow(h, t.fc);
        for (var ivl = ivlMax; ivl >= 1; ivl--) {
          var p = Math.pow(2, -a * ivl / h);
          var pc = p < 0.01 ? 0.01 : (p > 0.995 ? 0.995 : p);
          var oneMinus = 1 - pc;
          var rh = h * (1 + expRa * dPowRb * hPowRc * Math.pow(oneMinus, t.rd));
          var fh = expFa * dPowFb * hPowFc * Math.pow(oneMinus, t.fd);
          var kr = rh >= hlist[LEN - 1] ? LEN - 1 : Math.round(Math.log(Math.max(0.1, rh)) / logBase) + 30;
          if (kr < 0) kr = 0; else if (kr > LEN - 1) kr = LEN - 1;
          var kf = Math.round(Math.log(Math.max(0.1, fh)) / logBase) + 30;
          if (kf < 0) kf = 0; else if (kf > LEN - 1) kf = LEN - 1;
          var cc = p * (costs[dIdx][kr] + 3) + (1 - p) * (costs[dFail][kf] + 9);
          if (cc < best) { best = cc; bestIvl = ivl; }
        }
        if (costs[dIdx][k] - best > maxdiff) maxdiff = costs[dIdx][k] - best;
        costs[dIdx][k] = best;
        used[dIdx][k] = bestIvl;
      }
      if (maxdiff < 1e-3) break;
    }
  }
  return used.map(function (u) { return Array.prototype.slice.call(u); });
}


/* 五能力独立 θ 拟合：
   用“上一次状态转移 -> 本次真实回忆结果”的前瞻样本拟合，
   不用模型自己生成的 h' 当标签，避免循环自证。 */
function mmcFitTheta(logs, alpha, currentTheta) {
  var pts = (logs || []).filter(function (x) {
    return x && x.prev && x.t > 0 && x.prev.h > 0 &&
      x.prev.d >= 1 && x.prev.d <= 18 &&
      (x.prev.known === 0 || x.prev.known === 1) &&
      (x.r === 0 || x.r === 1);
  }).slice(-500);
  var n1 = pts.filter(function (x) { return x.prev.known === 1; }).length;
  var n0 = pts.length - n1;
  var r1 = pts.filter(function (x) { return x.r === 1; }).length;
  var r0 = pts.length - r1;
  if (pts.length < 120 || n1 < 40 || n0 < 40 || r1 < 40 || r0 < 40) return null;
  var base = Object.assign({}, MMC_THETA_DEFAULT, currentTheta || {});
  var split = Math.max(1, Math.floor(pts.length * 0.8));
  var trainPts = pts.slice(0, split), validationPts = pts.slice(split);
  var keys = ['ra','rb','rc','rd','fa','fb','fc','fd'];
  var ranges = {
    ra:[2.8,3.3,3.81,4.3,4.8], rb:[-0.75,-0.65,-0.534,-0.42,-0.32],
    rc:[-0.30,-0.22,-0.127,-0.06,0.02], rd:[0.72,0.84,0.97,1.10,1.22],
    fa:[-0.24,-0.14,-0.041,0.06,0.16], fb:[-0.25,-0.14,-0.041,0.06,0.16],
    fc:[0.20,0.29,0.377,0.46,0.55], fd:[-0.38,-0.30,-0.227,-0.15,-0.08]
  };
  var a = (typeof alpha === 'number' && alpha > 0) ? alpha : 1;
  function loss(th, sample, regularize) {
    sample = sample || pts;
    var total = 0;
    for (var i = 0; i < sample.length; i++) {
      var x = sample[i], q = x.prev;
      var h2 = mmcNextHalfLife(q.h, q.p, q.d, !!q.known, th);
      h2 = Math.max(0.4, Math.min(360, h2));
      var pr = Math.pow(2, -a * x.t / h2);
      pr = Math.max(0.01, Math.min(0.99, pr));
      total += -(x.r * Math.log(pr) + (1 - x.r) * Math.log(1 - pr));
    }
    // 向论文默认参数做轻度正则，降低小样本/共线特征导致的极端漂移。
    var reg = 0;
    keys.forEach(function (k) {
      var span = Math.max(0.05, ranges[k][4] - ranges[k][0]);
      reg += Math.pow((th[k] - MMC_THETA_DEFAULT[k]) / span, 2);
    });
    return total / sample.length + (regularize === false ? 0 : 0.025 * reg);
  }
  var best = Object.assign({}, base), bestLoss = loss(best, trainPts, true);
  for (var pass = 0; pass < 3; pass++) {
    keys.forEach(function (key) {
      var candidates = ranges[key], chosen = best[key], chosenLoss = bestLoss;
      candidates.forEach(function (v) {
        var trial = Object.assign({}, best); trial[key] = v;
        var l = loss(trial, trainPts, true);
        if (l < chosenLoss) { chosenLoss = l; chosen = v; }
      });
      best[key] = chosen; bestLoss = chosenLoss;
    });
    [1,2,3].forEach(function (v) {
      var trial = Object.assign({}, best, { dInc:v }), l = loss(trial, trainPts, true);
      if (l < bestLoss) { best = trial; bestLoss = l; }
    });
  }
  var baseValidationLoss = loss(base, validationPts, false);
  var fittedValidationLoss = loss(best, validationPts, false);
  // 留出最近 20% 的时间样本；若不能改善样本外预测，就不更新 θ。
  if (fittedValidationLoss >= baseValidationLoss - 0.002) return null;
  return { theta: best, loss: bestLoss, validationLoss:fittedValidationLoss,
    baselineValidationLoss:baseValidationLoss, n: pts.length, successN:n1, failureN:n0,
    outcomeSuccessN:r1, outcomeFailureN:r0 };
}
