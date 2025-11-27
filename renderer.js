const API_BASE = 'https://his.ppchat.vip';
// 默认测试 token（用户提供），仅在本地未保存任何 token 时用于快速演示
const DEFAULT_TOKEN = '';

const els = {
  tokenInput: document.getElementById('tokenKey'),
  saveBtn: document.getElementById('saveBtn'),
  refreshBtn: document.getElementById('refreshBtn'),
  topBtn: document.getElementById('topBtn'),
  hideBtn: document.getElementById('hideBtn'),
  intervalSelect: document.getElementById('intervalSelect'),
  toggleMaskBtn: document.getElementById('toggleMaskBtn'),
  statusBar: document.getElementById('statusBar'),
  card: document.getElementById('card'),
  errorBox: document.getElementById('errorBox'),
  fields: {
    tokenName: document.getElementById('tokenName'),
    planName: document.getElementById('planName'),
    expiry: document.getElementById('expiry'),
    remain: document.getElementById('remain'),
    usedToday: document.getElementById('usedToday'),
    addedToday: document.getElementById('addedToday'),
    usageCount: document.getElementById('usageCount'),
    opusUsage: document.getElementById('opusUsage'),
    bigToken: document.getElementById('bigToken')
  }
};

let timerId = null;
let currentTokenKey = '';
let masked = true;
const charts = { hourly: null };
const MAX_LOGS = 20000;
let logCache = [];
let lastFetchTs = 0;
let lastNewestLogTs = 0;

function formatNumber(val) {
  const num = Number(val || 0);
  return Number.isNaN(num) ? '--' : num.toLocaleString();
}

function persistTokenKey(key) {
  if (!key) return;
  localStorage.setItem('ppchat_token_key', key.trim());
}

function readTokenKey() {
  return localStorage.getItem('ppchat_token_key') || '';
}

function persistInterval(sec) {
  localStorage.setItem('ppchat_refresh_interval', String(sec));
}

function readInterval() {
  const raw = localStorage.getItem('ppchat_refresh_interval');
  return raw ? Number(raw) : 60;
}

function setStatus(msg, type = 'info') {
  els.statusBar.textContent = msg;
  els.statusBar.className = `status ${type}`;
}

function showError(msg) {
  els.errorBox.textContent = msg;
  els.errorBox.classList.remove('hidden');
}

function hideError() {
  els.errorBox.classList.add('hidden');
}

function setLoading(loading) {
  if (loading) {
    setStatus('正在获取数据...', 'info');
  }
}

function ensureChart(id) {
  if (!charts[id]) {
    const el = document.getElementById('hourlyChart');
    if (!el || typeof echarts === 'undefined') return null;
    charts[id] = echarts.init(el);
  }
  return charts[id];
}

function applyMask(apply) {
  masked = apply;
  els.tokenInput.type = apply ? 'password' : 'text';
  els.tokenInput.value = currentTokenKey;
  els.toggleMaskBtn.textContent = apply ? '显示' : '隐藏';
}

async function fetchTokenStats(tokenKey) {
  const url = `${API_BASE}/api/token-stats?token_key=${encodeURIComponent(tokenKey)}`;
  const resp = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!resp.ok) {
    throw new Error(`接口返回 ${resp.status}`);
  }
  const json = await resp.json();
  if (!json.success) {
    throw new Error(json.message || '接口返回失败');
  }
  return json.data;
}

async function fetchTokenLogs(tokenKey) {
  let page = 1;
  const pageSize = 500;
  const logs = [];
  while (true) {
    const url = `${API_BASE}/api/token-logs?token_key=${encodeURIComponent(tokenKey)}&page=${page}&page_size=${pageSize}`;
    const resp = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!resp.ok) throw new Error(`日志接口返回 ${resp.status}`);
    const json = await resp.json();
    if (!json.success) throw new Error(json.message || '日志接口失败');
    const chunk = json.data?.logs || [];
    logs.push(...chunk);
    if (!json.data?.pagination || chunk.length < pageSize) {
      break;
    }
    page += 1;
  }
  return logs;
}

async function fetchTokenLogsCached(tokenKey, force = false) {
  const now = Date.now();
  if (!force && logCache.length > 0 && now - lastFetchTs < 10 * 60 * 1000) {
    return logCache;
  }

  let page = 1;
  const pageSize = 500;
  const newLogs = [];
  let totalFetched = 0;
  let shouldStop = false;

  while (!shouldStop && totalFetched < MAX_LOGS) {
    const url = `${API_BASE}/api/token-logs?token_key=${encodeURIComponent(tokenKey)}&page=${page}&page_size=${pageSize}`;
    const resp = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!resp.ok) throw new Error(`日志接口返回 ${resp.status}`);
    const json = await resp.json();
    if (!json.success) throw new Error(json.message || '日志接口失败');
    const chunk = json.data?.logs || [];
    if (chunk.length === 0) break;

    for (const log of chunk) {
      const t = parseLogTime(log.created_time);
      if (Number.isNaN(t)) continue;
      // 如果已有最新时间且该日志时间不比已有新，停止继续往前翻
      if (lastNewestLogTs && t <= lastNewestLogTs) {
        shouldStop = true;
        break;
      }
      newLogs.push(log);
      totalFetched += 1;
      if (logCache.length + newLogs.length >= MAX_LOGS) {
        shouldStop = true;
        break;
      }
    }

    if (chunk.length < pageSize) break;
    page += 1;
  }

  if (newLogs.length > 0) {
    // 假设接口按时间倒序，新日志放前面
    logCache = newLogs.concat(logCache).slice(0, MAX_LOGS);
    lastNewestLogTs = Math.max(lastNewestLogTs, ...newLogs.map((l) => parseLogTime(l.created_time) || 0));
  }
  lastFetchTs = now;
  return logCache;
}

function render(data) {
  const info = data.token_info || {};
  const stats = data.today_stats || {};

  els.fields.tokenName.textContent = info.name || '--';
  els.fields.planName.textContent = info.plan_display || info.plan_name || '--';
  els.fields.expiry.textContent = (info.expiry && info.expiry.time) || info.expired_time_formatted || '未知';

  els.fields.remain.textContent = formatNumber(info.remain_quota_display);
  els.fields.usedToday.textContent = formatNumber(stats.used_quota);
  els.fields.addedToday.textContent = formatNumber(stats.added_quota);
  els.fields.usageCount.textContent = formatNumber(stats.usage_count);
  els.fields.opusUsage.textContent = formatNumber(stats.opus_usage_count || stats.opus_usage || info.today_opus_usage);
  els.fields.bigToken.textContent = formatNumber(stats.big_token_requests || info.today_big_token_requests);

  els.card.classList.remove('hidden');
  const chartsCard = document.getElementById('chartsCard');
  if (chartsCard) chartsCard.classList.remove('hidden');

  const expiry = info.expiry || {};
  if (expiry.status === 'expired') {
    setStatus('Token 已过期，请更换 key。', 'warn');
  } else {
    setStatus('数据已更新', 'success');
  }

  // 更新托盘百分比：剩余 / 今日新增（回退为已用+剩余）
  const remain = Number(info.remain_quota_display || 0);
  const added = Number(stats.added_quota || 0);
  const used = Number(info.used_quota_display || 0);
  const fallbackTotal = used + remain;
  const total = added > 0 ? added : fallbackTotal;
  let pct = 0;
  if (total > 0) {
    if (Math.abs(remain - total) <= 1 && used === 0) {
      pct = 100;
    } else {
      pct = Math.min(100, Math.max(0, (remain / total) * 100));
    }
  }
  window.electronAPI?.updateTrayPercent?.(pct, remain);
}

async function refresh() {
  const inputVal = els.tokenInput.value.trim();
  const tokenKey = inputVal || currentTokenKey;

  if (!tokenKey) {
    setStatus('请先填写 token key。', 'danger');
    showError('缺少 token key，无法查询。');
    els.card.classList.add('hidden');
    return;
  }

  hideError();
  setLoading(true);

  try {
    const data = await fetchTokenStats(tokenKey);
    render(data);
    currentTokenKey = tokenKey;
    persistTokenKey(tokenKey);
    applyMask(true);
    refreshCharts(tokenKey, true);
  } catch (err) {
    console.error(err);
    showError(`请求失败：${err.message}`);
    setStatus('获取失败，请稍后重试。', 'danger');
  }
}

function applyInterval() {
  const sec = Number(els.intervalSelect.value);
  persistInterval(sec);
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  if (sec > 0) {
    timerId = setInterval(refresh, sec * 1000);
  }
}

function parseLogTime(ts) {
  if (!ts) return NaN;
  const iso = ts.replace(' ', 'T');
  let t = Date.parse(iso); // 优先按本地时区解析
  if (Number.isNaN(t)) {
    t = Date.parse(iso + 'Z'); // 回退按 UTC
  }
  return t;
}

function renderCharts(logs) {
  if (!Array.isArray(logs)) return;
  const now = Date.now();
  const start = now - 23 * 3600000; // 包含当前小时在内的近24小时

  // 近 24 小时（按小时，按时间轴顺序累加）
  const hourlyBuckets = Array(24).fill(0);
  const hourlyLabels = Array.from({ length: 24 }).map((_, i) => {
    const d = new Date(start + i * 3600000);
    const h = d.getHours().toString().padStart(2, '0');
    return `${h}:00`;
  });

  logs.forEach((log) => {
    const t = parseLogTime(log.created_time);
    if (Number.isNaN(t)) return;
    if (t < start || t > now) return;
    const bucket = Math.floor((t - start) / 3600000);
    if (bucket >= 0 && bucket < 24) {
      hourlyBuckets[bucket] += (log.quota || 0) / 500000;
    }
  });

  const hourlyChart = ensureChart('hourly');
  if (hourlyChart) {
    hourlyChart.setOption({
      grid: { left: 40, right: 10, top: 20, bottom: 40 },
      xAxis: { type: 'category', data: hourlyLabels, axisLabel: { color: '#94a3b8', rotate: 45 } },
      yAxis: { type: 'value', axisLabel: { color: '#94a3b8' } },
      tooltip: { trigger: 'axis' },
      series: [{
        name: 'quota',
        type: 'bar',
        data: hourlyBuckets,
        itemStyle: { color: '#60a5fa' },
        barWidth: '60%'
      }]
    });
  }

  const errEl = document.getElementById('chartError');
  if (errEl) errEl.classList.add('hidden');
}

async function refreshCharts(tokenKey, force = false) {
  try {
    const logs = await fetchTokenLogsCached(tokenKey, force);
    renderCharts(logs);
  } catch (err) {
    console.error(err);
    const el = document.getElementById('chartError');
    if (el) {
      el.textContent = `趋势图加载失败：${err.message}`;
      el.classList.remove('hidden');
    }
  }
}

function bootstrap() {
  const cachedKey = readTokenKey();
  if (cachedKey) {
    currentTokenKey = cachedKey;
    applyMask(true);
  } else if (DEFAULT_TOKEN) {
    currentTokenKey = DEFAULT_TOKEN;
    persistTokenKey(DEFAULT_TOKEN);
    applyMask(true);
  } else {
    applyMask(false);
  }

  const cachedInterval = readInterval();
  const option = Array.from(els.intervalSelect.options).find(o => Number(o.value) === cachedInterval);
  if (option) option.selected = true;

  els.saveBtn.addEventListener('click', refresh);
  els.refreshBtn.addEventListener('click', refresh);
  els.intervalSelect.addEventListener('change', applyInterval);
  els.toggleMaskBtn.addEventListener('click', () => applyMask(!masked));
  els.tokenInput.addEventListener('focus', () => applyMask(false));
  els.hideBtn.addEventListener('click', () => {
    window.electronAPI?.toggleVisibility();
  });
  els.topBtn.addEventListener('click', async () => {
    const currentlyTop = els.topBtn.dataset.top === 'true';
    const result = await window.electronAPI?.toggleAlwaysOnTop(!currentlyTop);
    els.topBtn.dataset.top = result ? 'true' : 'false';
    els.topBtn.textContent = result ? '📌' : '📍';
  });

  applyInterval();

  if (currentTokenKey) {
    refresh();
  } else {
    setStatus('请粘贴 token key 后点击 “保存并刷新”。', 'info');
  }
}

window.addEventListener('DOMContentLoaded', bootstrap);
