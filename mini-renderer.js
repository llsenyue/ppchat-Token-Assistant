const API_BASE = 'https://his.ppchat.vip';
const DEFAULT_TOKEN = '';

const elsMini = {
  bar: document.getElementById('miniProgress'),
  percent: document.getElementById('miniPercent'),
  remain: document.getElementById('miniRemain'),
  status: document.getElementById('miniStatus')
};

function readTokenKey() {
  return localStorage.getItem('ppchat_token_key') || DEFAULT_TOKEN || '';
}

async function fetchTokenStats(tokenKey) {
  const url = `${API_BASE}/api/token-stats?token_key=${encodeURIComponent(tokenKey)}`;
  const resp = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!resp.ok) throw new Error(`接口返回 ${resp.status}`);
  const json = await resp.json();
  if (!json.success) throw new Error(json.message || '接口返回失败');
  return json.data;
}

function formatNumber(val) {
  const num = Number(val || 0);
  return Number.isNaN(num) ? '--' : num.toLocaleString();
}

function renderMini(data) {
  const info = data.token_info || {};
  const today = data.today_stats || {};
  const remain = Number(info.remain_quota_display || 0);
  const addedToday = Number(today.added_quota || 0);
  const used = Number(info.used_quota_display || 0);
  const fallbackTotal = used + remain;
  const total = addedToday > 0 ? addedToday : fallbackTotal;
  const pct = total > 0 ? Math.min(100, Math.max(0, Math.round((remain / total) * 100))) : 0;

  elsMini.remain.textContent = `${formatNumber(remain)}`;
  elsMini.percent.textContent = `${pct}%`;

  elsMini.bar.style.width = `${pct}%`;
  let color = 'linear-gradient(90deg, #22c55e, #16a34a)'; // green
  if (pct <= 10) {
    color = 'linear-gradient(90deg, #ef4444, #b91c1c)'; // red
  } else if (pct <= 20) {
    color = 'linear-gradient(90deg, #fb923c, #f97316)'; // orange
  } else if (pct <= 40) {
    color = 'linear-gradient(90deg, #f59e0b, #d97706)'; // yellow
  }
  elsMini.bar.style.background = color;

  elsMini.status.textContent = '已更新';

  // 同步托盘图标
  window.electronAPI?.updateTrayPercent?.(pct, remain);
}

async function refreshMini() {
  const tokenKey = readTokenKey().trim();
  if (!tokenKey) {
    elsMini.status.textContent = '缺少 token';
    return;
  }
  try {
    elsMini.status.textContent = '加载中...';
    const data = await fetchTokenStats(tokenKey);
    renderMini(data);
  } catch (e) {
    console.error(e);
    elsMini.status.textContent = `失败：${e.message}`;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  refreshMini();
  setInterval(refreshMini, 30000);

  if (window.electronAPI?.toggleAlwaysOnTop) {
    window.electronAPI.toggleAlwaysOnTop(true);
  }

  const root = document.getElementById('miniRoot');
  if (root) {
    // 鼠标按下时启用拖拽，抬起恢复；双击触发主窗
    const setDrag = () => { root.style.webkitAppRegion = 'drag'; };
    const unsetDrag = () => { root.style.webkitAppRegion = 'no-drag'; };

    unsetDrag();

    document.addEventListener('mousedown', () => {
      setDrag();
      window.electronAPI?.toggleAlwaysOnTop?.(true);
    }, true);

    document.addEventListener('mouseup', () => {
      unsetDrag();
    }, true);

    document.addEventListener('dblclick', (e) => {
      e.preventDefault();
      unsetDrag();
      window.electronAPI?.showMain?.();
      setTimeout(() => unsetDrag(), 50);
    }, true);
  }
});
