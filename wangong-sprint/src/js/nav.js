// 路由辅助
export function go(route, params = {}) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') q.set(k, v); });
  const suffix = q.toString() ? `?${q.toString()}` : '';
  const hash = `#/${route}${suffix}`;
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}
export function openPoint(id) { go('graph', { point: id }); }
