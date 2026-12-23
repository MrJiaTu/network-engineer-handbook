// 2027 上半年目标考期与按剩余天数划分的备考阶段（纯函数，无 DOM/时钟副作用）

export const DEFAULT_EXAM_DAY = '2027-05-22';
export const DEFAULT_EXAM_ISO = '2027-05-22T14:30:00+08:00';

export const PHASE_STAGES = [
  { key: 'foundation', name: '基础筑基', range: '距考期 120 天以上' },
  { key: 'reinforce', name: '强化突破', range: '45–120 天' },
  { key: 'sprint', name: '真题案例', range: '15–45 天' },
  { key: 'final', name: '考前收口', range: '1–14 天' },
];

function cstDayNumber(ts) {
  const d = new Date(ts + 8 * 3600 * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function isProvisionalExamDate(ts) {
  if (!Number.isFinite(ts)) return false;
  return cstDayNumber(ts) === cstDayNumber(Date.parse(DEFAULT_EXAM_ISO));
}

export function studyPhase(daysLeft) {
  const d = Math.floor(Number(daysLeft));
  const n = Number.isFinite(d) ? d : 0;
  if (n > 120) {
    return {
      key: 'foundation',
      name: '基础筑基期',
      range: '距考期 120 天以上',
      summary: `距目标考期约 ${n} 天，不急着背冲刺口诀。按 16 个模块系统过一遍 92 个考点，配合基础题建立知识框架，同时每周动手敲一次案例命令。`,
      tasks: [
        { label: '在知识图谱按模块过考点，标记掌握/模糊状态', minutes: 20, route: 'graph', params: {} },
        { label: '高频四选一 20 题，错题当场复述考点', minutes: 25, route: 'practice', mode: 'high' },
        { label: '12 题快速摸底，定位薄弱模块', minutes: 10, route: 'diagnostic', mode: 'quick' },
        { label: '案例套路看一套并手敲一遍关键命令', minutes: 20, route: 'cases', params: {} },
      ],
    };
  }
  if (n > 45) {
    return {
      key: 'reinforce',
      name: '强化突破期',
      range: '距考期 45–120 天',
      summary: `剩约 ${n} 天进入提分主战场：以高频题与错题闭环为主，科二 6 大案例套路开始闭卷默写，每两周做一次完整摸底校准方向。`,
      tasks: [
        { label: '高频 20 题限时训练，追求稳定正确率', minutes: 25, route: 'practice', mode: 'high' },
        { label: '错题重刷（含 SM-2 到期题）清欠账', minutes: 20, route: 'practice', mode: 'wrong' },
        { label: '案例闭卷默写 1 套，不看模板', minutes: 25, route: 'cases', params: {} },
        { label: '36 题完整诊断核对模块短板', minutes: 35, route: 'diagnostic', mode: 'full' },
      ],
    };
  }
  if (n > 14) {
    return {
      key: 'sprint',
      name: '真题案例期',
      range: '距考期 15–45 天',
      summary: `剩约 ${n} 天以实战得分为主：全真模拟练连考节奏与涂卡式选题速度，案例死磕闭卷命中率，错题本按日清零。`,
      tasks: [
        { label: '科一全真模拟一套（120 分钟真计时）', minutes: 120, route: 'exam', params: {} },
        { label: '案例闭卷默写 2 套，核对未命中命令', minutes: 40, route: 'cases', params: {} },
        { label: '弱项 20 题定点突破低分模块', minutes: 25, route: 'practice', mode: 'weak' },
        { label: '错题重刷至错题本清零', minutes: 20, route: 'practice', mode: 'wrong' },
      ],
    };
  }
  if (n > 0) {
    return {
      key: 'final',
      name: '考前收口期',
      range: '距考期 1–14 天',
      summary: `只剩 ${n} 天，不再铺新内容：背熟命令速查与高频陷阱，错题每天过一遍，最后几天可做全套模拟找手感、调整作息。`,
      tasks: [
        { label: '错题本与收藏书签快速复盘', minutes: 20, route: 'practice', mode: 'wrong' },
        { label: '案例高频套路闭卷过一遍', minutes: 30, route: 'cases', params: {} },
        { label: '弱项高频题保温手感', minutes: 20, route: 'practice', mode: 'high' },
      ],
    };
  }
  return {
    key: 'review',
    name: '考后复盘期',
    range: '考期已过',
    summary: '当前设定考期已结束，可录入真实两科成绩做复盘，或在「同步与设置」改成下一次考试日期。',
    tasks: [
      { label: '录入真实成绩并查看复盘', minutes: 5, route: 'me', params: { focus: 'realExam' } },
      { label: '错题本整理与薄弱模块重刷', minutes: 20, route: 'practice', mode: 'wrong' },
      { label: '案例保持手感', minutes: 20, route: 'cases', params: {} },
    ],
  };
}
