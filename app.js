/* =====================================================
   苏州灵猴机器人 — 生产运营看板  app.js
   ===================================================== */

// ===== WORKSHOPS CONFIG =====
const PRODUCTS = {
  '动定子':   { name: '动定子组件',     unitPrice: 5,   planPerShift: 20, headcount: 12, color: '#1a56db' },
  '工业机器人':{ name: '工业机器人整机', unitPrice: 30,  planPerShift: 3,  headcount: 15, color: '#057a55' },
  '关节模组': { name: '关节模组',       unitPrice: 8,   planPerShift: 12, headcount: 10, color: '#7e3af2' },
  '模组班组': { name: '模组装配',       unitPrice: 6,   planPerShift: 15, headcount: 10, color: '#c27803' },
  '视觉班组': { name: '视觉检测系统',   unitPrice: 12,  planPerShift: 8,  headcount: 8,  color: '#0694a2' },
  '通用打样': { name: '通用打样件',     unitPrice: 3,   planPerShift: 10, headcount: 6,  color: '#6b7280' },
  '通用机器人':{ name: '通用机器人整机', unitPrice: 20,  planPerShift: 4,  headcount: 12, color: '#e02424' },
  '移动机器人':{ name: '移动机器人(AMR)',unitPrice: 15,  planPerShift: 5,  headcount: 10, color: '#9333ea' },
};
const LINES   = ['动定子','工业机器人','关节模组','模组班组','视觉班组','通用打样','通用机器人','移动机器人'];
const SHIFTS  = ['早班', '晚班'];  // 两班制：早班 08:00-20:00，晚班 20:00-08:00
const DEFECT_TYPES = ['装配偏差', '焊接缺陷', '视觉误判', '零件损伤', '程序异常', '其他'];
const DOWNTIME_REASONS = ['计划维护', '设备故障', '换型调试', '物料等待', '质量停线', '人员不足'];

// ===== SEED RANDOM (reproducible data) =====
let seed = 42;
function seededRand() {
  seed = (seed * 1664525 + 1013904223) & 0xffffffff;
  return (seed >>> 0) / 0xffffffff;
}
function randBetween(min, max) { return min + seededRand() * (max - min); }
function randInt(min, max) { return Math.floor(randBetween(min, max + 1)); }

// ===== GENERATE 30 DAYS OF DATA =====
function generateData() {
  const data = [];
  const today = new Date('2026-06-14');

  for (let d = 0; d < 30; d++) {
    const date = new Date(today);
    date.setDate(today.getDate() - d);
    const dateStr = date.toISOString().slice(0, 10);
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;

    for (const line of LINES) {
      const prod = PRODUCTS[line];
      for (const shift of SHIFTS) {
        // OEE components — C线 slightly worse
        const baseAvail = line === 'C线' ? 0.88 : 0.92;
        const basePerf  = line === 'C线' ? 0.87 : 0.91;
        const baseQual  = line === 'C线' ? 0.96 : 0.98;

        const availability = Math.min(0.99, baseAvail + randBetween(-0.04, 0.06));
        const performance  = Math.min(0.99, basePerf  + randBetween(-0.04, 0.06));
        const quality      = Math.min(0.999, baseQual + randBetween(-0.02, 0.015));
        const oee          = availability * performance * quality;

        const planOutput   = prod.planPerShift;
        const actualOutput = Math.max(0, Math.round(planOutput * performance + randBetween(-0.5, 0.5)));
        const goodOutput   = Math.round(actualOutput * quality);
        const defects      = actualOutput - goodOutput;

        const planHeadcount   = prod.headcount;
        const absentCount     = isWeekend ? randInt(1, 3) : randInt(0, 2);
        const actualHeadcount = Math.max(planHeadcount - absentCount, planHeadcount - 3);
        const overtimeCount   = actualOutput < planOutput ? randInt(0, 2) : 0;

        const planHours   = 8;
        const actualHours = planHours + randBetween(-0.5, 1.5);

        const downtime = Math.round((1 - availability) * 480); // minutes in 8h shift

        data.push({
          date: dateStr,
          line,
          shift,
          product: prod.name,
          unitPrice: prod.unitPrice,
          plan: {
            output:    planOutput,
            headcount: planHeadcount,
            hours:     planHours,
            value:     +(planOutput * prod.unitPrice).toFixed(2),
          },
          actual: {
            output:    actualOutput,
            goodOutput,
            defects,
            headcount: actualHeadcount,
            absent:    absentCount,
            overtime:  overtimeCount,
            hours:     +actualHours.toFixed(1),
            value:     +(goodOutput * prod.unitPrice).toFixed(2),
          },
          oee: {
            availability: +(availability * 100).toFixed(1),
            performance:  +(performance  * 100).toFixed(1),
            quality:      +(quality      * 100).toFixed(1),
            overall:      +(oee          * 100).toFixed(1),
          },
          downtime,
        });
      }
    }
  }
  return data;
}

// ===== USE REAL WORK ORDER DATA =====
// Build from real Excel work orders (defined in workorders.js)
// Fall back to generated data if workorders.js not loaded
const ALL_DATA = (typeof buildDashboardDataFromWorkOrders === 'function')
  ? buildDashboardDataFromWorkOrders()
  : generateData();

// ===== FILTER HELPERS =====
function getFilteredData() {
  const date  = document.getElementById('dateFilter').value;
  const shift = document.getElementById('shiftFilter').value;
  const line  = document.getElementById('lineFilter').value;
  return ALL_DATA.filter(r =>
    (!date  || r.date  === date)  &&
    // '全天' records (from real work orders) always pass the shift filter
    (shift === 'all' || r.shift === shift || r.shift === '全天') &&
    (line  === 'all' || r.line  === line)
  );
}

function getTodayData() {
  const date = document.getElementById('dateFilter').value || '2026-06-14';
  return ALL_DATA.filter(r => r.date === date);
}

function getLast30Days() {
  const dates = [...new Set(ALL_DATA.map(r => r.date))].sort();
  return dates;
}

function avg(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0; }
function sum(arr) { return arr.reduce((a, b) => a + b, 0); }
function fmt1(n)  { return n.toFixed(1); }
function fmt2(n)  { return n.toFixed(2); }

// ===== NAVIGATION =====
const PAGE_CONFIG = {
  overview:  { title: '总览仪表盘',   breadcrumb: '生产运营 / 总览仪表盘' },
  io:        { title: '投入产出',     breadcrumb: '生产运营 / 投入产出' },
  personnel: { title: '人员管理',     breadcrumb: '生产运营 / 人员管理' },
  oee:       { title: 'OEE 分析',    breadcrumb: '生产运营 / OEE 分析' },
  quality:   { title: '质量管理',     breadcrumb: '生产运营 / 质量管理' },
  value:     { title: '产值分析',     breadcrumb: '生产运营 / 产值分析' },
};

function navigateTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + page).classList.add('active');
  document.querySelector(`.nav-item[data-page="${page}"]`).classList.add('active');
  const cfg = PAGE_CONFIG[page];
  document.getElementById('pageTitle').textContent = cfg.title;
  document.getElementById('breadcrumb').textContent = cfg.breadcrumb;
  renderPage(page);
}

document.querySelectorAll('.nav-item[data-page]').forEach(item => {
  item.addEventListener('click', e => { e.preventDefault(); navigateTo(item.dataset.page); });
});

// ===== REFRESH =====
function refreshData() {
  const icon = document.getElementById('refreshIcon');
  icon.style.animation = 'spin 0.6s linear';
  setTimeout(() => { icon.style.animation = ''; }, 600);
  const page = document.querySelector('.nav-item.active')?.dataset.page || 'overview';
  renderPage(page);
  showToast('数据已刷新', 'success');
  document.getElementById('lastUpdate').textContent = '最后更新：' + new Date().toLocaleTimeString('zh-CN');
}

// Add spin animation
const style = document.createElement('style');
style.textContent = '@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }';
document.head.appendChild(style);

// Filter change
['dateFilter','shiftFilter','lineFilter','periodFilter'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('change', () => {
    const page = document.querySelector('.nav-item.active')?.dataset.page || 'overview';
    renderPage(page);
  });
});

// ===== PERIOD-AWARE DATA HELPER =====
function getDataForPeriod(period, baseDate) {
  const date  = baseDate || document.getElementById('dateFilter').value || getLast30Days().slice(-1)[0];
  const shift = document.getElementById('shiftFilter').value;
  const line  = document.getElementById('lineFilter').value;
  let startDate, endDate;

  if (period === 'day') {
    startDate = endDate = date;
  } else if (period === 'week') {
    endDate = date;
    const d = new Date(date);
    d.setDate(d.getDate() - 6);
    startDate = d.toISOString().slice(0, 10);
  } else if (period === 'month') {
    startDate = date.slice(0, 7) + '-01';
    endDate = date;
  } else {
    // all
    startDate = null; endDate = null;
  }

  return ALL_DATA.filter(r =>
    (!startDate || r.date >= startDate) &&
    (!endDate   || r.date <= endDate)   &&
    (shift === 'all' || r.shift === shift || r.shift === '全天') &&
    (line  === 'all' || r.line  === line)
  );
}

// ===== RENDER DISPATCHER =====
function renderPage(page) {
  if (page === 'overview')  renderOverview();
  if (page === 'io')        renderIO();
  if (page === 'personnel') renderPersonnel();
  if (page === 'oee')       renderOEE();
  if (page === 'quality')   renderQuality();
  if (page === 'value')     renderValue();
}

// ===== CHART REGISTRY =====
const charts = {};
function destroyChart(id) { if (charts[id]) { charts[id].destroy(); delete charts[id]; } }
function createChart(id, config) {
  destroyChart(id);
  const ctx = document.getElementById(id);
  if (!ctx) return null;
  charts[id] = new Chart(ctx, config);
  return charts[id];
}

const CHART_DEFAULTS = {
  font: { family: "'Inter', sans-serif", size: 12 },
  gridColor: '#F3F4F6',
  tickColor: '#9CA3AF',
};

// ===== BADGE HELPER =====
function rateBadge(rate, goodThreshold = 95, warnThreshold = 85) {
  if (rate >= goodThreshold) return 'good';
  if (rate >= warnThreshold) return 'warn';
  return 'bad';
}
function rateText(rate, goodThreshold = 95, warnThreshold = 85) {
  if (rate >= goodThreshold) return '✓ 达标';
  if (rate >= warnThreshold) return '⚠ 偏低';
  return '✗ 未达标';
}

// ===== ANOMALY DETECTION ENGINE =====
function analyzeAnomalies() {
  const todayStr  = document.getElementById('dateFilter').value || '2026-06-14';
  const todayData = ALL_DATA.filter(r => r.date === todayStr);
  // Use 7 days before today as baseline
  const dates7 = getLast30Days().filter(d => d < todayStr).slice(-7);
  const anomalies = [];

  LINES.forEach(line => {
    const todayLine = todayData.filter(r => r.line === line);
    if (!todayLine.length) return;
    const histData = ALL_DATA.filter(r => dates7.includes(r.date) && r.line === line);
    if (!histData.length) return;

    const histOEE    = avg(histData.map(r => r.oee.overall));
    const histYield  = avg(histData.map(r => r.oee.quality));
    const histAvail  = avg(histData.map(r => r.oee.availability));
    const histPerf   = avg(histData.map(r => r.oee.performance));
    const histOutput = avg(histData.map(r => r.actual.output / r.plan.output * 100));
    const histValue  = avg(histData.map(r => r.actual.value));

    const todayOEE    = avg(todayLine.map(r => r.oee.overall));
    const todayYield  = avg(todayLine.map(r => r.oee.quality));
    const todayAvail  = avg(todayLine.map(r => r.oee.availability));
    const todayPerf   = avg(todayLine.map(r => r.oee.performance));
    const todayOutput = avg(todayLine.map(r => r.actual.output / r.plan.output * 100));
    const todayValue  = avg(todayLine.map(r => r.actual.value));

    const issues = [];

    // ① OEE 异常
    if (todayOEE < histOEE - 2.5) {
      let rootCause = '';
      let rootDetail = '';
      if (todayAvail < histAvail - 2) {
        rootCause = '⏱ 可用率下降';
        rootDetail = `设备停机时间增加，可用率 ${todayAvail.toFixed(1)}% vs 均值 ${histAvail.toFixed(1)}%。建议检查设备故障记录和计划外停机原因。`;
      } else if (todayPerf < histPerf - 2) {
        rootCause = '⚡ 性能率下降';
        rootDetail = `设备运行速度不足，性能率 ${todayPerf.toFixed(1)}% vs 均值 ${histPerf.toFixed(1)}%。建议检查设备参数设置、刀具磨损或物料供给节拍。`;
      } else if (todayYield < histYield - 1) {
        rootCause = '🔴 质量率下降';
        rootDetail = `不良品增加导致OEE下降，质量率 ${todayYield.toFixed(1)}% vs 均值 ${histYield.toFixed(1)}%。建议检查工艺参数和来料质量。`;
      } else {
        rootCause = '📉 综合效率下降';
        rootDetail = `OEE各分项均有轻微下降，建议全面排查设备状态、人员操作规范和物料质量。`;
      }
      issues.push({
        type: 'oee', severity: todayOEE < histOEE - 6 ? 'high' : 'medium',
        metric: 'OEE', today: todayOEE.toFixed(1), avg: histOEE.toFixed(1),
        diff: (todayOEE - histOEE).toFixed(1), rootCause, rootDetail,
      });
    }

    // ② 良率异常
    if (todayYield < histYield - 0.8 && !issues.find(i => i.type === 'oee' && i.rootCause.includes('质量'))) {
      issues.push({
        type: 'yield', severity: todayYield < histYield - 1.5 ? 'high' : 'medium',
        metric: '良率', today: todayYield.toFixed(1), avg: histYield.toFixed(1),
        diff: (todayYield - histYield).toFixed(1),
        rootCause: '🔴 良率异常下降',
        rootDetail: `不良品率上升，建议检查：① 工艺参数是否漂移 ② 来料批次质量 ③ 操作人员是否更换 ④ 设备精度是否下降。`,
      });
    }

    // ③ 产量达成率异常
    if (todayOutput < histOutput - 5) {
      let rootDetail = '';
      const absentRate = avg(todayLine.map(r => r.actual.absent / r.plan.headcount * 100));
      if (absentRate > 15) {
        rootDetail = `人员缺勤率 ${absentRate.toFixed(0)}% 偏高，导致产能不足。建议安排备用人员或调整排班。`;
      } else if (todayAvail < histAvail - 3) {
        rootDetail = `设备停机导致产量损失，可用率仅 ${todayAvail.toFixed(1)}%。建议优先恢复设备运行。`;
      } else {
        rootDetail = `产量低于历史均值 ${(histOutput - todayOutput).toFixed(1)}%，可能原因：物料短缺、换型时间过长或计划变更。`;
      }
      issues.push({
        type: 'output', severity: todayOutput < histOutput - 10 ? 'high' : 'medium',
        metric: '产量达成率', today: todayOutput.toFixed(1) + '%', avg: histOutput.toFixed(1) + '%',
        diff: (todayOutput - histOutput).toFixed(1),
        rootCause: '📦 产量达成率偏低',
        rootDetail,
      });
    }

    // ④ 产值异常
    if (todayValue < histValue * 0.92 && !issues.find(i => i.type === 'output')) {
      issues.push({
        type: 'value', severity: 'medium',
        metric: '产值', today: fmt2(todayValue) + '万', avg: fmt2(histValue) + '万',
        diff: fmt2(todayValue - histValue),
        rootCause: '💰 产值低于历史均值',
        rootDetail: `今日产值 ${fmt2(todayValue)} 万，低于近7日均值 ${fmt2(histValue)} 万（差异 ${fmt2(todayValue - histValue)} 万）。建议核查产量和良率情况。`,
      });
    }

    if (issues.length > 0) {
      anomalies.push({ line, product: PRODUCTS[line].name, color: PRODUCTS[line].color, issues });
    }
  });

  return anomalies;
}

function renderAnomalyPanel() {
  const panel = document.getElementById('anomalyPanel');
  if (!panel) return;
  const anomalies = analyzeAnomalies();
  const totalIssues = anomalies.reduce((s, a) => s + a.issues.length, 0);
  const highCount   = anomalies.reduce((s, a) => s + a.issues.filter(i => i.severity === 'high').length, 0);

  if (anomalies.length === 0) {
    panel.innerHTML = `
      <div class="anomaly-panel">
        <div class="anomaly-empty">
          <i class="fas fa-check-circle" style="color:#057a55;font-size:16px;"></i>
          今日各车间运营指标正常，无异常预警
        </div>
      </div>`;
    return;
  }

  const todayStr = document.getElementById('dateFilter').value || '2026-06-14';
  panel.innerHTML = `
    <div class="anomaly-panel">
      <div class="anomaly-header">
        <div class="anomaly-header-left">
          <i class="fas fa-exclamation-triangle"></i>
          异常预警 — 发现 ${anomalies.length} 个车间存在问题
          <span class="anomaly-count">${totalIssues} 项</span>
          ${highCount > 0 ? `<span style="background:#7f1d1d;color:#fff;font-size:10px;font-weight:700;padding:1px 7px;border-radius:10px;">${highCount} 高危</span>` : ''}
        </div>
        <div class="anomaly-header-right">对比基准：近7日均值 | ${todayStr}</div>
      </div>
      <div class="anomaly-items">
        ${anomalies.map(a => `
          ${a.issues.map(issue => `
            <div class="anomaly-item severity-${issue.severity}">
              <div class="anomaly-workshop">
                <div class="anomaly-workshop-name" style="color:${a.color}">${a.line}</div>
                <div class="anomaly-workshop-product">${a.product}</div>
              </div>
              <div class="anomaly-issues">
                <div class="anomaly-issue-row">
                  <span class="anomaly-metric-badge ${issue.severity}">${issue.rootCause}</span>
                  <span class="anomaly-metric-text">${issue.rootDetail}</span>
                </div>
              </div>
              <div class="anomaly-values">
                <div class="anomaly-val-today">${issue.today}</div>
                <div class="anomaly-val-avg">均值 ${issue.avg}</div>
                <div class="anomaly-val-diff">${parseFloat(issue.diff) >= 0 ? '+' : ''}${issue.diff}</div>
              </div>
              <div class="anomaly-action">
                <button class="btn-investigate" onclick="navigateTo('${issue.type === 'oee' ? 'oee' : issue.type === 'yield' ? 'quality' : issue.type === 'output' ? 'io' : 'value'}')">
                  <i class="fas fa-search"></i> 排查
                </button>
              </div>
            </div>`).join('')}
        `).join('')}
      </div>
    </div>`;
}

// ===== OVERVIEW =====
function renderOverview() {
  const period = document.getElementById('periodFilter')?.value || 'day';
  const today  = period === 'day' ? getTodayData() : getDataForPeriod(period);
  if (!today.length) return;

  // Update KPI label based on period
  const periodLabel = { day: '今日', week: '近7天', month: '本月', all: '全部' }[period] || '今日';
  const kpiLabel = document.querySelector('.kpi-card.kpi-blue .kpi-label');
  if (kpiLabel) kpiLabel.textContent = periodLabel + '实际产量';
  const valLabel = document.querySelector('.kpi-card.kpi-amber .kpi-label');
  if (valLabel) valLabel.textContent = periodLabel + '产值（万元）';

  // Aggregate
  const planOutput   = sum(today.map(r => r.plan.output));
  const actualOutput = sum(today.map(r => r.actual.output));
  const goodOutput   = sum(today.map(r => r.actual.goodOutput));
  const defects      = sum(today.map(r => r.actual.defects));
  const planValue    = sum(today.map(r => r.plan.value));
  const actualValue  = sum(today.map(r => r.actual.value));
  const planHead     = sum(today.map(r => r.plan.headcount));
  const actualHead   = sum(today.map(r => r.actual.headcount));
  const absent       = sum(today.map(r => r.actual.absent));
  const oeeAvg       = +avg(today.map(r => r.oee.overall)).toFixed(1);
  const availAvg     = +avg(today.map(r => r.oee.availability)).toFixed(1);
  const perfAvg      = +avg(today.map(r => r.oee.performance)).toFixed(1);
  const qualAvg      = +avg(today.map(r => r.oee.quality)).toFixed(1);
  const yieldRate    = actualOutput > 0 ? +(goodOutput / actualOutput * 100).toFixed(1) : 0;
  const outputRate   = planOutput > 0 ? +(actualOutput / planOutput * 100).toFixed(1) : 0;
  const valueRate    = planValue > 0 ? +(actualValue / planValue * 100).toFixed(1) : 0;
  const attendance   = planHead > 0 ? +(actualHead / planHead * 100).toFixed(1) : 0;
  const perCapita    = actualHead > 0 ? +(actualValue / actualHead).toFixed(2) : 0;

  // KPI Cards
  setText('ov-output', actualOutput + ' 台');
  setText('ov-output-plan', '计划 ' + planOutput + ' 台');
  setBadge('ov-output-rate', outputRate + '%', rateBadge(outputRate));

  setText('ov-oee', oeeAvg + '%');
  setBadge('ov-oee-badge', rateText(oeeAvg, 85, 75), rateBadge(oeeAvg, 85, 75));

  setText('ov-yield', yieldRate + '%');
  setBadge('ov-yield-badge', rateText(yieldRate, 98, 95), rateBadge(yieldRate, 98, 95));

  setText('ov-percapita', perCapita + ' 万');
  setText('ov-percapita-sub', '在岗 ' + actualHead + ' 人');
  setBadge('ov-percapita-badge', perCapita >= 2 ? '✓ 良好' : '⚠ 偏低', perCapita >= 2 ? 'good' : 'warn');

  setText('ov-value', fmt2(actualValue) + ' 万');
  setText('ov-value-plan', '计划 ' + fmt2(planValue) + ' 万');
  setBadge('ov-value-rate', valueRate + '%', rateBadge(valueRate));

  setText('ov-headcount', actualHead + ' 人');
  setText('ov-absent', '缺勤 ' + absent + ' 人');
  setBadge('ov-attendance', attendance + '%', rateBadge(attendance, 95, 85));

  // OEE Gauges
  setGauge('gauge-avail', 'val-avail', availAvg);
  setGauge('gauge-perf',  'val-perf',  perfAvg);
  setGauge('gauge-qual',  'val-qual',  qualAvg);
  setGauge('gauge-oee',   'val-oee',   oeeAvg);

  // IO Bar Chart
  const lineData = LINES.map(line => {
    const ld = today.filter(r => r.line === line);
    return {
      plan:   sum(ld.map(r => r.plan.output)),
      actual: sum(ld.map(r => r.actual.output)),
    };
  });
  createChart('ioBarChart', {
    type: 'bar',
    data: {
      labels: LINES,
      datasets: [
        { label: '计划产量', data: lineData.map(d => d.plan),   backgroundColor: 'rgba(26,86,219,.2)',  borderColor: '#1a56db', borderWidth: 2, borderRadius: 4 },
        { label: '实际产量', data: lineData.map(d => d.actual), backgroundColor: 'rgba(5,122,85,.75)',  borderColor: '#057a55', borderWidth: 2, borderRadius: 4 },
      ]
    },
    options: chartOptions({ yTitle: '产量（台）' })
  });

  // OEE Trend (30 days)
  renderOEETrend('oeeTrendChart');
  renderYieldTrend('yieldTrendChart');

  // Line Status
  renderLineStatus(today);

  // Anomaly Panel
  renderAnomalyPanel();
}

function setGauge(barId, valId, value) {
  const bar = document.getElementById(barId);
  const val = document.getElementById(valId);
  if (bar) bar.style.width = Math.min(value, 100) + '%';
  if (val) val.textContent = value + '%';
  if (val) val.style.color = value >= 85 ? '#057a55' : value >= 75 ? '#c27803' : '#e02424';
}

function renderLineStatus(today) {
  const grid = document.getElementById('lineStatusGrid');
  if (!grid) return;
  grid.innerHTML = LINES.map(line => {
    const ld = today.filter(r => r.line === line);
    if (!ld.length) return '';
    const prod = PRODUCTS[line];
    const oee  = +avg(ld.map(r => r.oee.overall)).toFixed(1);
    const yld  = +avg(ld.map(r => r.oee.quality)).toFixed(1);
    const actualOut = sum(ld.map(r => r.actual.output));
    const planOut   = sum(ld.map(r => r.plan.output));
    const progress  = Math.min(100, Math.round(actualOut / planOut * 100));
    const statusClass = oee >= 85 ? 'running' : oee >= 75 ? 'warning' : 'stopped';
    const statusText  = oee >= 85 ? '正常运行' : oee >= 75 ? '效率偏低' : '异常停机';
    const oeeColor = oee >= 85 ? '#057a55' : oee >= 75 ? '#c27803' : '#e02424';
    const progressColor = progress >= 95 ? '#057a55' : progress >= 80 ? '#c27803' : '#e02424';
    return `
      <div class="line-status-card">
        <div class="line-status-header">
          <div>
            <div class="line-name">${line}</div>
            <div class="line-product">${prod.name}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="font-size:11px;color:${oeeColor};font-weight:600;">${statusText}</span>
            <div class="status-dot ${statusClass}"></div>
          </div>
        </div>
        <div class="line-metrics">
          <div class="line-metric">
            <div class="line-metric-val" style="color:${oeeColor}">${oee}%</div>
            <div class="line-metric-lbl">OEE</div>
          </div>
          <div class="line-metric">
            <div class="line-metric-val" style="color:#057a55">${yld}%</div>
            <div class="line-metric-lbl">良率</div>
          </div>
          <div class="line-metric">
            <div class="line-metric-val" style="color:${progressColor}">${actualOut}/${planOut}</div>
            <div class="line-metric-lbl">实际/计划</div>
          </div>
        </div>
        <div class="line-progress-wrap">
          <div class="line-progress" style="width:${progress}%;background:${progressColor};"></div>
        </div>
        <div style="font-size:11px;color:#9CA3AF;margin-top:4px;text-align:right;">产量达成率 ${progress}%</div>
      </div>`;
  }).join('');
}

function renderOEETrend(canvasId) {
  const dates = getLast30Days().slice(-14);
  const lineDatasets = LINES.map(line => ({
    label: line,
    data: dates.map(d => {
      const rows = ALL_DATA.filter(r => r.date === d && r.line === line);
      return rows.length ? +avg(rows.map(r => r.oee.overall)).toFixed(1) : null;
    }),
    borderColor: PRODUCTS[line].color,
    backgroundColor: PRODUCTS[line].color + '15',
    tension: 0.4, fill: false, pointRadius: 3,
  }));
  createChart(canvasId, {
    type: 'line',
    data: { labels: dates.map(d => d.slice(5)), datasets: lineDatasets },
    options: { ...chartOptions({ yTitle: 'OEE %', yMin: 70, yMax: 100 }), plugins: { legend: { position: 'top', labels: { font: { size: 11 }, usePointStyle: true } } } }
  });
}

function renderYieldTrend(canvasId) {
  const dates = getLast30Days().slice(-14);
  const lineDatasets = LINES.map(line => ({
    label: line,
    data: dates.map(d => {
      const rows = ALL_DATA.filter(r => r.date === d && r.line === line);
      return rows.length ? +avg(rows.map(r => r.oee.quality)).toFixed(1) : null;
    }),
    borderColor: PRODUCTS[line].color,
    backgroundColor: PRODUCTS[line].color + '15',
    tension: 0.4, fill: false, pointRadius: 3,
  }));
  createChart(canvasId, {
    type: 'line',
    data: { labels: dates.map(d => d.slice(5)), datasets: lineDatasets },
    options: { ...chartOptions({ yTitle: '良率 %', yMin: 90, yMax: 100 }), plugins: { legend: { position: 'top', labels: { font: { size: 11 }, usePointStyle: true } } } }
  });
}

// ===== IO PAGE =====
let ioTab = 'daily';
function switchIOTab(tab) {
  ioTab = tab;
  document.querySelectorAll('#ioTabs .tab-btn').forEach((b, i) => {
    b.classList.toggle('active', ['daily','weekly','monthly'][i] === tab);
  });
  renderIO();
}

function getIOData() {
  const date  = document.getElementById('dateFilter').value || getLast30Days().slice(-1)[0];
  const shift = document.getElementById('shiftFilter').value;
  const line  = document.getElementById('lineFilter').value;
  const shiftFn = r => shift === 'all' || r.shift === shift || r.shift === '全天';
  const lineFn  = r => line  === 'all' || r.line  === line;

  if (ioTab === 'daily') {
    return ALL_DATA.filter(r => r.date === date && shiftFn(r) && lineFn(r));
  } else if (ioTab === 'weekly') {
    const endDate = date;
    const d = new Date(date); d.setDate(d.getDate() - 6);
    const startDate = d.toISOString().slice(0, 10);
    return ALL_DATA.filter(r => r.date >= startDate && r.date <= endDate && shiftFn(r) && lineFn(r));
  } else {
    // monthly
    const monthPrefix = date.slice(0, 7);
    return ALL_DATA.filter(r => r.date.startsWith(monthPrefix) && shiftFn(r) && lineFn(r));
  }
}

function renderIO() {
  const data = getIOData();
  const planTotal   = sum(data.map(r => r.plan.output));
  const actualTotal = sum(data.map(r => r.actual.output));
  const achieveRate = planTotal > 0 ? +(actualTotal / planTotal * 100).toFixed(1) : 0;
  const diff = actualTotal - planTotal;

  setText('io-plan-total',   planTotal + ' 台');
  setText('io-actual-total', actualTotal + ' 台');
  setText('io-achieve-rate', achieveRate + '%');
  const diffEl = document.getElementById('io-diff');
  if (diffEl) {
    diffEl.textContent = (diff >= 0 ? '+' : '') + diff + ' 台';
    diffEl.style.color = diff >= 0 ? '#057a55' : '#e02424';
  }

  // Plan vs Actual by line
  const lineStats = LINES.map(line => {
    const ld = data.filter(r => r.line === line);
    return { plan: sum(ld.map(r => r.plan.output)), actual: sum(ld.map(r => r.actual.output)) };
  });
  createChart('ioPlanActualChart', {
    type: 'bar',
    data: {
      labels: LINES,
      datasets: [
        { label: '计划产量', data: lineStats.map(d => d.plan),   backgroundColor: 'rgba(26,86,219,.25)', borderColor: '#1a56db', borderWidth: 2, borderRadius: 4 },
        { label: '实际产量', data: lineStats.map(d => d.actual), backgroundColor: 'rgba(5,122,85,.7)',   borderColor: '#057a55', borderWidth: 2, borderRadius: 4 },
      ]
    },
    options: chartOptions({ yTitle: '产量（台）' })
  });

  // Hours by shift (早班 vs 晚班)
  const shiftHours = SHIFTS.map(shift => {
    const sd = data.filter(r => r.shift === shift);
    return {
      plan:   sd.length > 0 ? +avg(sd.map(r => r.plan.hours)).toFixed(1) : 0,
      actual: sd.length > 0 ? +avg(sd.map(r => r.actual.hours)).toFixed(1) : 0,
    };
  });
  const shiftLabels = SHIFTS.map(s => s === '早班' ? '早班 08:00-20:00' : '晚班 20:00-08:00');
  createChart('ioHoursChart', {
    type: 'bar',
    data: {
      labels: shiftLabels,
      datasets: [
        { label: '计划工时(h)', data: shiftHours.map(d => d.plan),   backgroundColor: 'rgba(126,58,242,.2)', borderColor: '#7e3af2', borderWidth: 2, borderRadius: 4 },
        { label: '实际工时(h)', data: shiftHours.map(d => d.actual), backgroundColor: 'rgba(6,148,162,.7)',  borderColor: '#0694a2', borderWidth: 2, borderRadius: 4 },
      ]
    },
    options: chartOptions({ yTitle: '工时（小时）' })
  });

  // Table
  const tableData = data.slice(0, 50);
  setText('ioTableCount', `共 ${data.length} 条记录`);
  document.getElementById('ioTableBody').innerHTML = tableData.map(r => {
    const rate = r.plan.output > 0 ? +(r.actual.output / r.plan.output * 100).toFixed(1) : 0;
    const badgeClass = rate >= 95 ? 'badge-green' : rate >= 80 ? 'badge-amber' : 'badge-red';
    const statusText = rate >= 95 ? '达标' : rate >= 80 ? '偏低' : '未达标';
    return `<tr>
      <td>${r.date}</td>
      <td><strong>${r.line}</strong></td>
      <td>${r.shift}</td>
      <td>${r.product}</td>
      <td>${r.plan.output}</td>
      <td><strong>${r.actual.output}</strong></td>
      <td><span style="color:${rate>=95?'#057a55':rate>=80?'#c27803':'#e02424'};font-weight:700;">${rate}%</span></td>
      <td>${r.plan.hours}h</td>
      <td>${r.actual.hours}h</td>
      <td>${fmt2(r.plan.value)}</td>
      <td>${fmt2(r.actual.value)}</td>
      <td><span class="badge ${badgeClass}">${statusText}</span></td>
    </tr>`;
  }).join('');
}

// ===== PERSONNEL PAGE =====
function renderPersonnel() {
  const data = getFilteredData();
  const planHead   = sum(data.map(r => r.plan.headcount));
  const actualHead = sum(data.map(r => r.actual.headcount));
  const absent     = sum(data.map(r => r.actual.absent));
  const attendance = planHead > 0 ? +(actualHead / planHead * 100).toFixed(1) : 0;

  setText('per-plan',   planHead + ' 人次');
  setText('per-actual', actualHead + ' 人次');
  setText('per-absent', absent + ' 人次');
  const rateEl = document.getElementById('per-rate');
  if (rateEl) { rateEl.textContent = attendance + '%'; rateEl.style.color = attendance >= 95 ? '#057a55' : attendance >= 85 ? '#c27803' : '#e02424'; }

  // Line headcount
  const lineStats = LINES.map(line => {
    const ld = data.filter(r => r.line === line);
    return { plan: sum(ld.map(r => r.plan.headcount)), actual: sum(ld.map(r => r.actual.headcount)) };
  });
  createChart('perLineChart', {
    type: 'bar',
    data: {
      labels: LINES,
      datasets: [
        { label: '计划人数', data: lineStats.map(d => d.plan),   backgroundColor: 'rgba(26,86,219,.2)', borderColor: '#1a56db', borderWidth: 2, borderRadius: 4 },
        { label: '实际在岗', data: lineStats.map(d => d.actual), backgroundColor: 'rgba(5,122,85,.7)',  borderColor: '#057a55', borderWidth: 2, borderRadius: 4 },
      ]
    },
    options: chartOptions({ yTitle: '人数' })
  });

  // Attendance trend
  const dates = getLast30Days().slice(-14);
  const attendanceTrend = dates.map(d => {
    const rows = ALL_DATA.filter(r => r.date === d);
    const p = sum(rows.map(r => r.plan.headcount));
    const a = sum(rows.map(r => r.actual.headcount));
    return p > 0 ? +(a / p * 100).toFixed(1) : 0;
  });
  createChart('perTrendChart', {
    type: 'line',
    data: {
      labels: dates.map(d => d.slice(5)),
      datasets: [{ label: '出勤率', data: attendanceTrend, borderColor: '#1a56db', backgroundColor: 'rgba(26,86,219,.1)', tension: 0.4, fill: true, pointRadius: 3 }]
    },
    options: chartOptions({ yTitle: '出勤率 %', yMin: 70, yMax: 100 })
  });

  // Per-capita value trend
  const perCapitaTrend = dates.map(d => {
    const rows = ALL_DATA.filter(r => r.date === d);
    const v = sum(rows.map(r => r.actual.value));
    const h = sum(rows.map(r => r.actual.headcount));
    return h > 0 ? +(v / h).toFixed(2) : 0;
  });
  createChart('perValueChart', {
    type: 'line',
    data: {
      labels: dates.map(d => d.slice(5)),
      datasets: [{ label: '人均产值(万/人)', data: perCapitaTrend, borderColor: '#7e3af2', backgroundColor: 'rgba(126,58,242,.1)', tension: 0.4, fill: true, pointRadius: 3 }]
    },
    options: chartOptions({ yTitle: '万元/人' })
  });

  // Personnel detail
  const detail = document.getElementById('personnelDetail');
  if (detail) {
    detail.innerHTML = LINES.map(line => {
      const ld = data.filter(r => r.line === line);
      const p = sum(ld.map(r => r.plan.headcount));
      const a = sum(ld.map(r => r.actual.headcount));
      const ab = sum(ld.map(r => r.actual.absent));
      const ot = sum(ld.map(r => r.actual.overtime));
      const rate = p > 0 ? Math.round(a / p * 100) : 0;
      return `<div class="pers-line-item">
        <div class="pers-line-name">${line}</div>
        <div class="pers-bar-wrap"><div class="pers-bar" style="width:${rate}%"></div></div>
        <div class="pers-stats">在岗 ${a}人 | 缺勤 ${ab}人 | 加班 ${ot}人 | 出勤率 ${rate}%</div>
      </div>`;
    }).join('');
  }
}

// ===== OEE PAGE =====
function renderOEE() {
  const data = getFilteredData();
  const oeeAvg  = +avg(data.map(r => r.oee.overall)).toFixed(1);
  const availAvg = +avg(data.map(r => r.oee.availability)).toFixed(1);
  const perfAvg  = +avg(data.map(r => r.oee.performance)).toFixed(1);
  const qualAvg  = +avg(data.map(r => r.oee.quality)).toFixed(1);

  const setColored = (id, val, good, warn) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = val + '%';
    el.style.color = val >= good ? '#057a55' : val >= warn ? '#c27803' : '#e02424';
  };
  setColored('oee-overall', oeeAvg,  85, 75);
  setColored('oee-avail',   availAvg, 90, 80);
  setColored('oee-perf',    perfAvg,  90, 80);
  setColored('oee-qual',    qualAvg,  98, 95);

  // Line OEE comparison (7-day avg)
  const last7 = getLast30Days().slice(-7);
  const lineOEE = LINES.map(line => {
    const rows = ALL_DATA.filter(r => last7.includes(r.date) && r.line === line);
    return {
      avail: +avg(rows.map(r => r.oee.availability)).toFixed(1),
      perf:  +avg(rows.map(r => r.oee.performance)).toFixed(1),
      qual:  +avg(rows.map(r => r.oee.quality)).toFixed(1),
      oee:   +avg(rows.map(r => r.oee.overall)).toFixed(1),
    };
  });
  createChart('oeeLineChart', {
    type: 'bar',
    data: {
      labels: LINES,
      datasets: [
        { label: '可用率', data: lineOEE.map(d => d.avail), backgroundColor: 'rgba(26,86,219,.7)',  borderRadius: 4 },
        { label: '性能率', data: lineOEE.map(d => d.perf),  backgroundColor: 'rgba(6,148,162,.7)',  borderRadius: 4 },
        { label: '质量率', data: lineOEE.map(d => d.qual),  backgroundColor: 'rgba(5,122,85,.7)',   borderRadius: 4 },
        { label: '综合OEE',data: lineOEE.map(d => d.oee),  backgroundColor: 'rgba(126,58,242,.7)', borderRadius: 4 },
      ]
    },
    options: chartOptions({ yTitle: '%', yMin: 70, yMax: 100 })
  });

  // OEE Loss (donut)
  const totalTime = data.length * 480;
  const availLoss = sum(data.map(r => r.downtime));
  const perfLoss  = Math.round(totalTime * (1 - avg(data.map(r => r.oee.performance / 100))));
  const qualLoss  = sum(data.map(r => r.actual.defects)) * 30;
  createChart('oeeLossChart', {
    type: 'doughnut',
    data: {
      labels: ['可用率损失', '性能率损失', '质量率损失', '有效生产'],
      datasets: [{ data: [availLoss, perfLoss, qualLoss, Math.max(0, totalTime - availLoss - perfLoss - qualLoss)], backgroundColor: ['#e02424','#c27803','#f59e0b','#057a55'], borderWidth: 0, hoverOffset: 6 }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { font: { size: 11 }, usePointStyle: true } } }, cutout: '60%' }
  });

  // OEE 30-day trend
  const dates30 = getLast30Days().slice(-14);
  createChart('oeeTrend30Chart', {
    type: 'line',
    data: {
      labels: dates30.map(d => d.slice(5)),
      datasets: LINES.map(line => ({
        label: line,
        data: dates30.map(d => {
          const rows = ALL_DATA.filter(r => r.date === d && r.line === line);
          return rows.length ? +avg(rows.map(r => r.oee.overall)).toFixed(1) : null;
        }),
        borderColor: PRODUCTS[line].color,
        backgroundColor: PRODUCTS[line].color + '15',
        tension: 0.4, fill: false, pointRadius: 3,
      }))
    },
    options: { ...chartOptions({ yTitle: 'OEE %', yMin: 70, yMax: 100 }), plugins: { legend: { position: 'top', labels: { font: { size: 11 }, usePointStyle: true } } } }
  });

  // Downtime reasons
  const downtimeList = document.getElementById('downtimeList');
  if (downtimeList) {
    seed = 100;
    const reasons = DOWNTIME_REASONS.map((r, i) => ({
      name: r,
      minutes: Math.round(sum(data.map(d => d.downtime)) * [0.28, 0.22, 0.18, 0.14, 0.10, 0.08][i])
    })).sort((a, b) => b.minutes - a.minutes);
    const maxMin = reasons[0].minutes;
    downtimeList.innerHTML = reasons.map((r, i) => `
      <div class="downtime-item">
        <div class="downtime-rank">${i + 1}</div>
        <div class="downtime-name">${r.name}</div>
        <div class="downtime-bar-wrap"><div class="downtime-bar" style="width:${Math.round(r.minutes/maxMin*100)}%"></div></div>
        <div class="downtime-time">${r.minutes} 分钟</div>
      </div>`).join('');
  }
}

// ===== QUALITY PAGE =====
function renderQuality() {
  const data = getFilteredData();
  const totalOut  = sum(data.map(r => r.actual.output));
  const goodOut   = sum(data.map(r => r.actual.goodOutput));
  const defects   = sum(data.map(r => r.actual.defects));
  const yieldRate = totalOut > 0 ? +(goodOut / totalOut * 100).toFixed(1) : 0;
  const defectRate = totalOut > 0 ? +(defects / totalOut * 100).toFixed(2) : 0;
  const lossValue = sum(data.map(r => r.actual.defects * r.unitPrice));

  const setColored = (id, val, text) => {
    const el = document.getElementById(id);
    if (el) { el.textContent = text || val; el.style.color = val >= 98 ? '#057a55' : val >= 95 ? '#c27803' : '#e02424'; }
  };
  setColored('qual-yield', yieldRate, yieldRate + '%');
  setText('qual-defects', defects + ' 件');
  setText('qual-defect-rate', defectRate + '%');
  setText('qual-loss-value', fmt2(lossValue) + ' 万');

  // Line yield
  const lineYield = LINES.map(line => {
    const ld = data.filter(r => r.line === line);
    const t = sum(ld.map(r => r.actual.output));
    const g = sum(ld.map(r => r.actual.goodOutput));
    return t > 0 ? +(g / t * 100).toFixed(1) : 0;
  });
  createChart('qualLineChart', {
    type: 'bar',
    data: {
      labels: LINES,
      datasets: [{ label: '良率 %', data: lineYield, backgroundColor: LINES.map(l => PRODUCTS[l].color + 'BB'), borderColor: LINES.map(l => PRODUCTS[l].color), borderWidth: 2, borderRadius: 6 }]
    },
    options: chartOptions({ yTitle: '良率 %', yMin: 90, yMax: 100 })
  });

  // Defect types
  seed = 200;
  const defectDist = DEFECT_TYPES.map((t, i) => ({
    type: t,
    count: Math.round(defects * [0.30, 0.22, 0.18, 0.14, 0.10, 0.06][i])
  }));
  createChart('defectTypeChart', {
    type: 'doughnut',
    data: {
      labels: defectDist.map(d => d.type),
      datasets: [{ data: defectDist.map(d => d.count), backgroundColor: ['#e02424','#c27803','#7e3af2','#1a56db','#0694a2','#6b7280'], borderWidth: 0, hoverOffset: 6 }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { font: { size: 11 }, usePointStyle: true } } }, cutout: '55%' }
  });

  // Yield 30-day trend
  const dates30 = getLast30Days().slice(-14);
  createChart('yieldTrend30Chart', {
    type: 'line',
    data: {
      labels: dates30.map(d => d.slice(5)),
      datasets: LINES.map(line => ({
        label: line,
        data: dates30.map(d => {
          const rows = ALL_DATA.filter(r => r.date === d && r.line === line);
          if (!rows.length) return null;
          const t = sum(rows.map(r => r.actual.output));
          const g = sum(rows.map(r => r.actual.goodOutput));
          return t > 0 ? +(g / t * 100).toFixed(1) : null;
        }),
        borderColor: PRODUCTS[line].color,
        backgroundColor: PRODUCTS[line].color + '15',
        tension: 0.4, fill: false, pointRadius: 3,
      }))
    },
    options: { ...chartOptions({ yTitle: '良率 %', yMin: 90, yMax: 100 }), plugins: { legend: { position: 'top', labels: { font: { size: 11 }, usePointStyle: true } } } }
  });
}

// ===== VALUE PAGE =====
function renderValue() {
  const todayStr  = document.getElementById('dateFilter').value || '2026-06-14';
  const todayData = ALL_DATA.filter(r => r.date === todayStr);
  const monthData = ALL_DATA.filter(r => r.date.startsWith(todayStr.slice(0, 7)));

  const todayValue  = sum(todayData.map(r => r.actual.value));
  const monthValue  = sum(monthData.map(r => r.actual.value));
  const planValue   = sum(todayData.map(r => r.plan.value));
  const headcount   = sum(todayData.map(r => r.actual.headcount));
  const perCapita   = headcount > 0 ? +(todayValue / headcount).toFixed(2) : 0;
  const achieveRate = planValue > 0 ? +(todayValue / planValue * 100).toFixed(1) : 0;

  setText('val-today',     fmt2(todayValue) + ' 万');
  setText('val-month',     fmt2(monthValue) + ' 万');
  setText('val-percapita', perCapita + ' 万');
  const achEl = document.getElementById('val-achieve');
  if (achEl) { achEl.textContent = achieveRate + '%'; achEl.style.color = achieveRate >= 95 ? '#057a55' : achieveRate >= 80 ? '#c27803' : '#e02424'; }

  // ① 各车间产值对比（计划 vs 实际）— 横向分组柱状图
  const lineValues = LINES.map(line => {
    const ld = todayData.filter(r => r.line === line);
    return {
      plan:   +sum(ld.map(r => r.plan.value)).toFixed(2),
      actual: +sum(ld.map(r => r.actual.value)).toFixed(2),
    };
  });
  createChart('workshopValueCompareChart', {
    type: 'bar',
    data: {
      labels: LINES,
      datasets: [
        {
          label: '计划产值(万)',
          data: lineValues.map(d => d.plan),
          backgroundColor: 'rgba(26,86,219,.18)',
          borderColor: '#1a56db',
          borderWidth: 2,
          borderRadius: 4,
        },
        {
          label: '实际产值(万)',
          data: lineValues.map(d => d.actual),
          backgroundColor: LINES.map(l => PRODUCTS[l].color + 'CC'),
          borderColor:     LINES.map(l => PRODUCTS[l].color),
          borderWidth: 2,
          borderRadius: 4,
        },
      ]
    },
    options: {
      ...chartOptions({ yTitle: '产值（万元）' }),
      plugins: {
        legend: { position: 'top', labels: { font: { size: 11 }, usePointStyle: true } },
        tooltip: {
          mode: 'index', intersect: false,
          callbacks: {
            afterBody: (items) => {
              const plan   = items[0]?.raw || 0;
              const actual = items[1]?.raw || 0;
              const rate   = plan > 0 ? (actual / plan * 100).toFixed(1) : 0;
              return [`达成率: ${rate}%`];
            }
          }
        }
      }
    }
  });

  // ② 各车间产值占比（饼图）
  const actualValues = LINES.map(line => +sum(todayData.filter(r => r.line === line).map(r => r.actual.value)).toFixed(2));
  createChart('workshopValuePieChart', {
    type: 'doughnut',
    data: {
      labels: LINES,
      datasets: [{
        data: actualValues,
        backgroundColor: LINES.map(l => PRODUCTS[l].color + 'DD'),
        borderColor: LINES.map(l => PRODUCTS[l].color),
        borderWidth: 2,
        hoverOffset: 8,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { font: { size: 11 }, usePointStyle: true, padding: 12 } },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const total = sum(actualValues);
              const pct = total > 0 ? (ctx.raw / total * 100).toFixed(1) : 0;
              return ` ${ctx.label}: ${ctx.raw} 万 (${pct}%)`;
            }
          }
        }
      },
      cutout: '50%',
    }
  });

  // ③ 各车间人均产值对比（水平柱状图）
  const perCapitaByLine = LINES.map(line => {
    const ld = todayData.filter(r => r.line === line);
    const v  = sum(ld.map(r => r.actual.value));
    const h  = sum(ld.map(r => r.actual.headcount));
    return h > 0 ? +(v / h).toFixed(2) : 0;
  });
  createChart('workshopPerCapitaChart', {
    type: 'bar',
    data: {
      labels: LINES,
      datasets: [{
        label: '人均产值(万/人)',
        data: perCapitaByLine,
        backgroundColor: LINES.map(l => PRODUCTS[l].color + 'BB'),
        borderColor:     LINES.map(l => PRODUCTS[l].color),
        borderWidth: 2,
        borderRadius: 6,
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ` ${ctx.raw} 万/人` } }
      },
      scales: {
        x: { grid: { color: '#F3F4F6' }, ticks: { color: '#9CA3AF', font: { size: 11 } }, title: { display: true, text: '万元/人', color: '#9CA3AF', font: { size: 11 } } },
        y: { grid: { display: false }, ticks: { color: '#374151', font: { size: 12, weight: '600' } } }
      }
    }
  });

  // ④ 人均产值趋势（近14天，全厂）
  const dates14 = getLast30Days().slice(-14);
  const perCapitaTrend = dates14.map(d => {
    const rows = ALL_DATA.filter(r => r.date === d);
    const v = sum(rows.map(r => r.actual.value));
    const h = sum(rows.map(r => r.actual.headcount));
    return h > 0 ? +(v / h).toFixed(2) : 0;
  });
  createChart('perCapitaChart', {
    type: 'line',
    data: {
      labels: dates14.map(d => d.slice(5)),
      datasets: [{ label: '人均产值(万/人)', data: perCapitaTrend, borderColor: '#7e3af2', backgroundColor: 'rgba(126,58,242,.12)', tension: 0.4, fill: true, pointRadius: 3 }]
    },
    options: chartOptions({ yTitle: '万元/人' })
  });

  // ⑤ 产值趋势（近14天，计划 vs 实际）
  const planTrend   = dates14.map(d => +sum(ALL_DATA.filter(r => r.date === d).map(r => r.plan.value)).toFixed(2));
  const actualTrend = dates14.map(d => +sum(ALL_DATA.filter(r => r.date === d).map(r => r.actual.value)).toFixed(2));
  createChart('valueTrendChart', {
    type: 'line',
    data: {
      labels: dates14.map(d => d.slice(5)),
      datasets: [
        { label: '计划产值', data: planTrend,   borderColor: '#1a56db', backgroundColor: 'rgba(26,86,219,.08)', tension: 0.4, fill: true, pointRadius: 2, borderDash: [5, 3] },
        { label: '实际产值', data: actualTrend, borderColor: '#057a55', backgroundColor: 'rgba(5,122,85,.1)',   tension: 0.4, fill: true, pointRadius: 3 },
      ]
    },
    options: { ...chartOptions({ yTitle: '产值（万元）' }), plugins: { legend: { position: 'top', labels: { font: { size: 11 }, usePointStyle: true } } } }
  });

  // ⑥ 各车间产值明细卡片
  const grid = document.getElementById('valueDetailGrid');
  if (grid) {
    grid.innerHTML = LINES.map(line => {
      const ld = todayData.filter(r => r.line === line);
      const pv = +sum(ld.map(r => r.plan.value)).toFixed(2);
      const av = +sum(ld.map(r => r.actual.value)).toFixed(2);
      const hc = sum(ld.map(r => r.actual.headcount));
      const pc = hc > 0 ? +(av / hc).toFixed(2) : 0;
      const ar = pv > 0 ? +(av / pv * 100).toFixed(1) : 0;
      const color = ar >= 95 ? '#057a55' : ar >= 80 ? '#c27803' : '#e02424';
      const borderColor = PRODUCTS[line].color;
      return `<div class="value-detail-card" style="border-top:3px solid ${borderColor};">
        <div class="vd-product" style="color:${borderColor};">${line}</div>
        <div style="font-size:11px;color:#9CA3AF;margin-bottom:6px;">${PRODUCTS[line].name}</div>
        <div class="vd-value" style="color:${borderColor};">${fmt2(av)}</div>
        <div class="vd-unit">万元（今日实际产值）</div>
        <div class="vd-percapita">人均产值：${pc} 万/人</div>
        <div class="vd-achieve" style="color:${color};">达成率 ${ar}%</div>
        <div style="font-size:10px;color:#9CA3AF;margin-top:2px;">计划 ${fmt2(pv)} 万</div>
      </div>`;
    }).join('');
  }
}

// ===== CHART OPTIONS HELPER =====
function chartOptions({ yTitle = '', yMin = undefined, yMax = undefined } = {}) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top', labels: { font: { size: 11 }, usePointStyle: true } },
      tooltip: { mode: 'index', intersect: false }
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#9CA3AF', font: { size: 11 } } },
      y: {
        beginAtZero: yMin === undefined,
        min: yMin, max: yMax,
        grid: { color: '#F3F4F6' },
        ticks: { color: '#9CA3AF', font: { size: 11 } },
        title: yTitle ? { display: true, text: yTitle, color: '#9CA3AF', font: { size: 11 } } : undefined
      }
    }
  };
}

// ===== UTILS =====
function setText(id, text) { const el = document.getElementById(id); if (el) el.textContent = text; }
function setBadge(id, text, cls) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className = 'kpi-badge ' + (cls || '');
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.style.borderLeftColor = type === 'success' ? '#057a55' : type === 'error' ? '#e02424' : '#1a56db';
  toast.innerHTML = `<i class="fas ${type === 'success' ? 'fa-check-circle' : 'fa-info-circle'}" style="color:${type === 'success' ? '#057a55' : '#1a56db'}"></i><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => { toast.style.opacity = '0'; toast.style.transition = 'opacity .3s'; setTimeout(() => toast.remove(), 300); }, 2500);
}

function exportIOData() {
  const data = getFilteredData();
  const headers = ['日期','产线','班次','产品','计划产量','实际产量','达成率%','计划工时','实际工时','计划产值(万)','实际产值(万)'];
  const rows = data.map(r => {
    const rate = r.plan.output > 0 ? (r.actual.output / r.plan.output * 100).toFixed(1) : 0;
    return [r.date, r.line, r.shift, r.product, r.plan.output, r.actual.output, rate, r.plan.hours, r.actual.hours, r.plan.value, r.actual.value];
  });
  const csv = [headers, ...rows].map(row => row.map(c => `"${c}"`).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `production_io_${new Date().toISOString().slice(0,10)}.csv`;
  a.click(); URL.revokeObjectURL(url);
  showToast('CSV 已导出', 'success');
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  // Set default date to latest date in work order data
  const latestDate = getLast30Days().slice(-1)[0] || '2026-06-01';
  document.getElementById('dateFilter').value = latestDate;

  // Update timestamp
  document.getElementById('lastUpdate').textContent = '最后更新：' + new Date().toLocaleTimeString('zh-CN');

  // Render overview
  renderOverview();

  // Auto-refresh every 60 seconds
  setInterval(() => {
    const page = document.querySelector('.nav-item.active')?.dataset.page || 'overview';
    renderPage(page);
    document.getElementById('lastUpdate').textContent = '最后更新：' + new Date().toLocaleTimeString('zh-CN');
  }, 60000);
});