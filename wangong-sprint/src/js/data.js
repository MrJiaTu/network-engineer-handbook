// 数据装载
import { DEFAULT_EXAM_ISO } from './core/study-plan.js';

export const DB = {
  knowledge: null, modules: [], moduleMap: {}, points: [], pointMap: {}, moduleEdges: [],
  questions: [], qMap: {}, diag: null, plan: null, audio: [], cases: [],
  examTs: 0, ready: false
};

const FILES = ['knowledge', 'questions', 'diagnostic', 'plan', 'audio', 'cases'];

async function fetchJSON(name) {
  try {
    const r = await fetch(`data/${name}.json`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${name} ${r.status}`);
    return await r.json();
  } catch (e) {
    try {
      const cached = localStorage.getItem(`wg-data-${name}`);
      if (cached) return JSON.parse(cached);
    } catch {}
    throw e;
  }
}

export async function loadAll() {
  const results = await Promise.allSettled(FILES.map(fetchJSON));
  const data = {};
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      data[FILES[i]] = r.value;
      try { localStorage.setItem(`wg-data-${FILES[i]}`, JSON.stringify(r.value)); } catch {}
    }
  });
  if (!data.knowledge || !data.questions) throw new Error('核心数据加载失败');
  DB.knowledge = data.knowledge;
  DB.modules = data.knowledge.modules || [];
  DB.moduleMap = Object.fromEntries(DB.modules.map(m => [m.id, m]));
  DB.points = data.knowledge.points || [];
  DB.pointMap = Object.fromEntries(DB.points.map(p => [p.id, p]));
  DB.moduleEdges = data.knowledge.moduleEdges || [];
  DB.examTs = Date.parse(data.knowledge.meta?.examDate || DEFAULT_EXAM_ISO);

  DB.questions = data.questions.items || [];
  DB.qMap = Object.fromEntries(DB.questions.map(q => [q.id, q]));
  DB.questionMeta = data.questions.meta || {};
  // 考试型题库分层
  DB.mcq = DB.questions.filter(q => q.kind === 'mcq');
  DB.cards = DB.questions.filter(q => q.kind === 'card');
  DB.scenarios = DB.questions.filter(q => q.kind === 'scenario');
  DB.clozes = DB.questions.filter(q => q.kind === 'cloze');
  DB.caseMothers = DB.questions.filter(q => q.kind === 'case');
  DB.drills = DB.questions.filter(q => q.kind === 'drill');
  DB.mcqMap = Object.fromEntries(DB.mcq.map(q => [q.id, q]));
  DB.diag = data.diagnostic || null;
  DB.plan = data.plan || null;
  DB.audio = data.audio?.items || [];
  DB.audioMeta = data.audio?.meta || {};
  DB.cases = data.cases?.items || [];
  DB.casesMeta = data.cases?.meta || {};

  // 补全题目所属模块名
  DB.questions.forEach(q => {
    const p = DB.pointMap[q.point];
    if (p) { q.module = p.module; q.freq = p.freq; q.moduleName = p.moduleName; }
  });
  DB.ready = true;
  return DB;
}

export function getPoint(id) { return DB.pointMap[id] || null; }
export function getQuestion(id) { return DB.qMap[id] || null; }
export function getModule(id) { return DB.moduleMap[id] || null; }
export function modulePoints(mid) { return DB.points.filter(p => p.module === mid); }
export function moduleQuestionCount(mid) { return DB.mcq.filter(q => q.module === mid).length; }
export function searchPoints(query = '') {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return DB.points.filter(p =>
    p.name.toLowerCase().includes(q) ||
    p.one.toLowerCase().includes(q) ||
    p.id.toLowerCase().includes(q) ||
    p.moduleName.toLowerCase().includes(q) ||
    (p.mnemonic || '').toLowerCase().includes(q) ||
    (p.keys || []).some(k => k.toLowerCase().includes(q))
  ).slice(0, 30);
}
export function pointQuestions(pid) { return DB.mcq.filter(q => q.point === pid); }
export function moduleColor(mid) { return DB.moduleMap[mid]?.color || '#3ce0b0'; }
export function priorityRank(p) { return p.priority === 'P0' ? 0 : p.priority === 'P1' ? 1 : 2; }
export function subjectModules(subject) { return DB.modules.filter(m => m.subject === subject); }
export function audioById(id) { return DB.audio.find(a => a.id === id); }
export function caseById(id) { return DB.cases.find(c => c.id === id); }
