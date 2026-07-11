// ─── DATA LAYER ─────────────────────────────────────────────────
const STORAGE_KEY = 'waterside_triage_v1';
const CUSTOM_CATS_KEY = 'waterside_triage_custom_cats_v1';
let entries = [];
let customCats = [];
let editingId = null;
let charts = {};

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    entries = raw ? JSON.parse(raw) : [];
  } catch {
    entries = [];
  }
  try {
    const rawCats = localStorage.getItem(CUSTOM_CATS_KEY);
    customCats = rawCats ? JSON.parse(rawCats) : [];
  } catch {
    customCats = [];
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function saveCustomCats() {
  localStorage.setItem(CUSTOM_CATS_KEY, JSON.stringify(customCats));
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ─── TAB SWITCHING ──────────────────────────────────────────────
function switchTab(name, el) {
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  el.classList.add('active');

  if (name === 'entries') renderEntries();
  if (name === 'insights') renderInsights();
}

// ─── CATEGORY MANAGEMENT ────────────────────────────────────────
function renderCustomCategoriesInDropdowns() {
  // Populate the form dropdown's custom optgroup
  const formGroup = document.getElementById('custom-cats-group');
  const filterGroup = document.getElementById('filter-custom-cats-group');

  if (customCats.length === 0) {
    formGroup.style.display = 'none';
    formGroup.innerHTML = '';
    filterGroup.style.display = 'none';
    filterGroup.innerHTML = '';
    return;
  }

  const optionsHtml = customCats.map(c => `<option>${escapeHtml(c)}</option>`).join('');
  formGroup.innerHTML = optionsHtml;
  formGroup.style.display = '';
  filterGroup.innerHTML = optionsHtml;
  filterGroup.style.display = '';
}

function handleCategoryChange(sel) {
  if (sel.value === '__add_new__') {
    sel.value = '';
    openCategoryManager();
  }
}

function openCategoryManager() {
  document.getElementById('cat-modal').style.display = 'flex';
  document.getElementById('new-cat-input').value = '';
  renderCustomCategoryList();
  setTimeout(() => document.getElementById('new-cat-input').focus(), 100);
}

function closeCategoryManager() {
  document.getElementById('cat-modal').style.display = 'none';
}

function addCustomCategory() {
  const input = document.getElementById('new-cat-input');
  const name = input.value.trim();
  if (!name) return;

  // Check for duplicates (including against built-in categories)
  const allExisting = [...customCats, ...getBuiltInCategories()].map(c => c.toLowerCase());
  if (allExisting.includes(name.toLowerCase())) {
    showToast('That category already exists.');
    return;
  }

  customCats.push(name);
  customCats.sort();
  saveCustomCats();
  renderCustomCategoriesInDropdowns();
  renderCustomCategoryList();
  input.value = '';
  input.focus();
  showToast(`Added "${name}".`);
}

function removeCustomCategory(name) {
  // Check if any entries are using this category
  const usedBy = entries.filter(e => e.category === name).length;
  const msg = usedBy > 0
    ? `Delete "${name}"? ${usedBy} entr${usedBy === 1 ? 'y is' : 'ies are'} using it and will keep the label but you won't be able to pick it for new entries.`
    : `Delete "${name}"?`;
  if (!confirm(msg)) return;

  customCats = customCats.filter(c => c !== name);
  saveCustomCats();
  renderCustomCategoriesInDropdowns();
  renderCustomCategoryList();
  showToast('Category deleted.');
}

function renderCustomCategoryList() {
  const list = document.getElementById('custom-cat-list');
  if (customCats.length === 0) {
    list.innerHTML = '<div class="custom-cat-empty">No custom categories yet. Add one above to get started.</div>';
    return;
  }
  list.innerHTML = customCats.map(c => `
    <div class="custom-cat-item">
      <span>${escapeHtml(c)}</span>
      <button class="icon-btn danger" onclick="removeCustomCategory('${escapeHtml(c).replace(/'/g, "\\'")}')" title="Delete">
        <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
      </button>
    </div>
  `).join('');
}

function getBuiltInCategories() {
  // Collect all built-in options from the form select (excluding "__add_new__" and empty)
  const sel = document.getElementById('f-category');
  const opts = [];
  sel.querySelectorAll('optgroup').forEach(og => {
    if (og.id === 'custom-cats-group') return;
    og.querySelectorAll('option').forEach(o => opts.push(o.value));
  });
  return opts;
}

// ─── SEGMENTED CONTROLS ─────────────────────────────────────────
function setSegmented(groupId, value, btn) {
  const group = document.getElementById(groupId);
  group.dataset.value = value;
  group.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

// ─── FORM ───────────────────────────────────────────────────────
function initForm() {
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById('f-received-date').value = today;
}

function resetForm() {
  document.getElementById('entry-form').reset();
  document.getElementById('f-received-date').value = new Date().toISOString().slice(0, 10);
  setSegmentedById('f-confidence', 'clear');
  editingId = null;
  updateSubmitLabel();
}

function setSegmentedById(groupId, value) {
  const group = document.getElementById(groupId);
  group.dataset.value = value;
  group.querySelectorAll('.seg-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.value === value);
  });
}

function updateSubmitLabel() {
  const btn = document.querySelector('#entry-form button[type=submit]');
  btn.textContent = editingId ? 'Update entry' : 'Save entry';
}

function saveEntry(event) {
  event.preventDefault();

  const category = document.getElementById('f-category').value;
  const date = document.getElementById('f-received-date').value;
  if (!category || !date) {
    showToast('Please fill in the date and category.');
    return false;
  }

  const gaps = [];
  document.querySelectorAll('#f-gaps input:checked').forEach(cb => gaps.push(cb.value));

  const entry = {
    id: editingId || uid(),
    receivedDate: date,
    receivedTime: document.getElementById('f-received-time').value || '',
    category,
    confidence: document.getElementById('f-confidence').dataset.value,
    keywords: document.getElementById('f-keywords').value.trim(),
    status: document.getElementById('f-status').value,
    resolvedDate: document.getElementById('f-resolved-date').value || '',
    gaps,
    notes: document.getElementById('f-notes').value.trim(),
    createdAt: editingId ? entries.find(e => e.id === editingId)?.createdAt || Date.now() : Date.now(),
  };

  if (editingId) {
    const idx = entries.findIndex(e => e.id === editingId);
    if (idx >= 0) entries[idx] = entry;
    showToast('Entry updated.');
  } else {
    entries.unshift(entry);
    showToast('Entry saved.');
  }

  saveData();
  resetForm();
  updateHeaderStats();
  updateCategoryFilter();
  return false;
}

function editEntry(id) {
  const e = entries.find(x => x.id === id);
  if (!e) return;

  editingId = id;
  document.getElementById('f-received-date').value = e.receivedDate;
  document.getElementById('f-received-time').value = e.receivedTime || '';
  document.getElementById('f-category').value = e.category;
  setSegmentedById('f-confidence', e.confidence || 'clear');
  document.getElementById('f-keywords').value = e.keywords || '';
  document.getElementById('f-status').value = e.status || 'open';
  document.getElementById('f-resolved-date').value = e.resolvedDate || '';
  document.getElementById('f-notes').value = e.notes || '';
  document.querySelectorAll('#f-gaps input').forEach(cb => {
    cb.checked = (e.gaps || []).includes(cb.value);
  });

  document.querySelector('.tab[data-tab=log]').click();
  updateSubmitLabel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteEntry(id) {
  const e = entries.find(x => x.id === id);
  if (!e) return;
  if (!confirm(`Delete this entry (${e.category} — ${e.receivedDate})?`)) return;

  entries = entries.filter(x => x.id !== id);
  saveData();
  renderEntries();
  updateHeaderStats();
  updateCategoryFilter();
  showToast('Entry deleted.');
}

// ─── HEADER STATS ───────────────────────────────────────────────
function updateHeaderStats() {
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById('total-count').textContent = entries.length;
  document.getElementById('today-count').textContent = entries.filter(e => e.receivedDate === today).length;
  document.getElementById('open-count').textContent = entries.filter(e => e.status !== 'resolved').length;
  document.getElementById('tab-entries-count').textContent = entries.length;
}

// ─── ENTRIES LIST ───────────────────────────────────────────────
function updateCategoryFilter() {
  // Filter is now hardcoded with grouped categories in HTML.
  // This function is kept as a no-op for compatibility.
}

function renderEntries() {
  const q = (document.getElementById('search-input').value || '').toLowerCase();
  const catFilter = document.getElementById('filter-category').value;
  const statusFilter = document.getElementById('filter-status').value;

  let filtered = entries.filter(e => {
    if (catFilter && e.category !== catFilter) return false;
    if (statusFilter && e.status !== statusFilter) return false;
    if (q) {
      const hay = `${e.category} ${e.keywords} ${e.notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => (b.receivedDate + (b.receivedTime || '')).localeCompare(a.receivedDate + (a.receivedTime || '')));

  const list = document.getElementById('entries-list');

  if (!entries.length) {
    list.innerHTML = `
      <div class="empty-state">
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
          <rect x="8" y="10" width="32" height="28" rx="3" stroke="var(--teal)" stroke-width="2"/>
          <path d="M8 14l16 12L40 14" stroke="var(--teal)" stroke-width="2" fill="none" stroke-linejoin="round"/>
        </svg>
        <h3>No entries yet</h3>
        <p>Head to "Log an email" and start with your first entry.</p>
      </div>`;
    return;
  }

  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state"><h3>Nothing matches</h3><p>Try clearing the filters.</p></div>`;
    return;
  }

  list.innerHTML = filtered.map(e => {
    const d = new Date(e.receivedDate + 'T00:00:00');
    const dateStr = d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
    const timeStr = e.receivedTime || '';

    const statusLabel = { 'open': 'Open', 'in-progress': 'In progress', 'resolved': 'Resolved' }[e.status] || e.status;
    const confBadge = e.confidence === 'unsure'
      ? '<span class="badge badge-confidence-unsure">Unclear</span>'
      : e.confidence === 'ambiguous'
      ? '<span class="badge badge-confidence-ambiguous">Ambiguous</span>'
      : '';
    const gapsBadge = (e.gaps && e.gaps.length)
      ? `<span class="badge badge-gap">${e.gaps.length} gap${e.gaps.length > 1 ? 's' : ''}</span>`
      : '';

    return `
      <div class="entry">
        <div class="entry-date">
          <div class="date-day">${dateStr}</div>
          ${timeStr ? `<div>${timeStr}</div>` : ''}
        </div>
        <div class="entry-main">
          <div class="entry-category">${escapeHtml(e.category)}</div>
          ${e.keywords ? `<div class="entry-keywords">Keywords: ${escapeHtml(e.keywords)}</div>` : ''}
          ${e.notes ? `<div class="entry-notes">${escapeHtml(e.notes)}</div>` : ''}
        </div>
        <div class="entry-badges">
          <span class="badge badge-status-${e.status}">${statusLabel}</span>
          ${confBadge}
          ${gapsBadge}
        </div>
        <div class="entry-actions">
          <button class="icon-btn" onclick="editEntry('${e.id}')" title="Edit">
            <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
          </button>
          <button class="icon-btn danger" onclick="deleteEntry('${e.id}')" title="Delete">
            <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// ─── INSIGHTS / CHARTS ──────────────────────────────────────────
const CHART_COLORS = {
  teal: '#2a9d97',
  tealLight: 'rgba(42, 157, 151, 0.15)',
  coral: '#d97757',
  coralLight: 'rgba(217, 119, 87, 0.15)',
  amber: '#d4941a',
  amberLight: 'rgba(212, 148, 26, 0.15)',
  border: '#e6e3db',
  text: '#6b6a63',
};

const CHART_DEFAULTS = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: '#2a2a28',
      titleFont: { family: 'Inter', size: 12, weight: '600' },
      bodyFont: { family: 'Inter', size: 12 },
      padding: 10,
      cornerRadius: 6,
      displayColors: false,
    },
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: { color: CHART_COLORS.text, font: { family: 'Inter', size: 11 } },
    },
    y: {
      beginAtZero: true,
      grid: { color: CHART_COLORS.border, drawBorder: false },
      ticks: { color: CHART_COLORS.text, font: { family: 'Inter', size: 11 }, precision: 0 },
    },
  },
};

function renderInsights() {
  const empty = document.getElementById('empty-insights');
  const content = document.getElementById('insights-content');

  if (entries.length === 0) {
    empty.style.display = 'block';
    content.style.display = 'none';
    return;
  }

  empty.style.display = 'none';
  content.style.display = 'block';

  Object.values(charts).forEach(c => c && c.destroy && c.destroy());
  charts = {};

  renderVolumeChart();
  renderCategoriesChart();
  renderHoursChart();
  renderAmbiguityChart();
  renderResponseChart();
  renderGapsSummary();
}

function renderVolumeChart() {
  // Group by date
  const byDate = {};
  entries.forEach(e => {
    byDate[e.receivedDate] = (byDate[e.receivedDate] || 0) + 1;
  });

  // Fill in every day between earliest and today, so gaps are visible
  const dates = Object.keys(byDate).sort();
  if (!dates.length) return;
  const start = new Date(dates[0]);
  const end = new Date();
  const allDates = [];
  const counts = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const iso = cursor.toISOString().slice(0, 10);
    allDates.push(iso);
    counts.push(byDate[iso] || 0);
    cursor.setDate(cursor.getDate() + 1);
  }

  const labels = allDates.map(d => {
    const dt = new Date(d + 'T00:00:00');
    return dt.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  });

  charts.volume = new Chart(document.getElementById('chart-volume'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: counts,
        borderColor: CHART_COLORS.teal,
        backgroundColor: CHART_COLORS.tealLight,
        fill: true,
        tension: 0.3,
        pointBackgroundColor: CHART_COLORS.teal,
        pointRadius: 3,
        pointHoverRadius: 5,
        borderWidth: 2,
      }],
    },
    options: {
      ...CHART_DEFAULTS,
      plugins: {
        ...CHART_DEFAULTS.plugins,
        tooltip: {
          ...CHART_DEFAULTS.plugins.tooltip,
          callbacks: { label: ctx => `${ctx.parsed.y} email${ctx.parsed.y === 1 ? '' : 's'}` },
        },
      },
    },
  });
}

function renderCategoriesChart() {
  const byCat = {};
  entries.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + 1; });

  const sorted = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const labels = sorted.map(([k]) => k);
  const counts = sorted.map(([, v]) => v);

  charts.categories = new Chart(document.getElementById('chart-categories'), {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: counts,
        backgroundColor: CHART_COLORS.teal,
        borderRadius: 4,
        barThickness: 'flex',
        maxBarThickness: 24,
      }],
    },
    options: {
      ...CHART_DEFAULTS,
      indexAxis: 'y',
      scales: {
        x: { ...CHART_DEFAULTS.scales.y, ticks: { ...CHART_DEFAULTS.scales.y.ticks, precision: 0 } },
        y: {
          ...CHART_DEFAULTS.scales.x,
          ticks: { ...CHART_DEFAULTS.scales.x.ticks, autoSkip: false, font: { family: 'Inter', size: 12 } },
        },
      },
      plugins: {
        ...CHART_DEFAULTS.plugins,
        tooltip: {
          ...CHART_DEFAULTS.plugins.tooltip,
          callbacks: { label: ctx => `${ctx.parsed.x} email${ctx.parsed.x === 1 ? '' : 's'}` },
        },
      },
    },
  });
}

function renderHoursChart() {
  const buckets = new Array(24).fill(0);
  entries.forEach(e => {
    if (e.receivedTime) {
      const h = parseInt(e.receivedTime.split(':')[0], 10);
      if (!isNaN(h)) buckets[h]++;
    }
  });

  const labels = buckets.map((_, i) => {
    if (i === 0) return '12 AM';
    if (i === 12) return '12 PM';
    return i < 12 ? `${i} AM` : `${i - 12} PM`;
  });

  charts.hours = new Chart(document.getElementById('chart-hours'), {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: buckets,
        backgroundColor: CHART_COLORS.coral,
        borderRadius: 3,
      }],
    },
    options: {
      ...CHART_DEFAULTS,
      scales: {
        ...CHART_DEFAULTS.scales,
        x: {
          ...CHART_DEFAULTS.scales.x,
          ticks: {
            ...CHART_DEFAULTS.scales.x.ticks,
            callback: function (val, i) { return i % 3 === 0 ? this.getLabelForValue(val) : ''; },
          },
        },
      },
      plugins: {
        ...CHART_DEFAULTS.plugins,
        tooltip: {
          ...CHART_DEFAULTS.plugins.tooltip,
          callbacks: { label: ctx => `${ctx.parsed.y} email${ctx.parsed.y === 1 ? '' : 's'}` },
        },
      },
    },
  });
}

function renderAmbiguityChart() {
  // % of each category flagged unsure or ambiguous
  const byCat = {};
  entries.forEach(e => {
    if (!byCat[e.category]) byCat[e.category] = { total: 0, unclear: 0 };
    byCat[e.category].total++;
    if (e.confidence === 'unsure' || e.confidence === 'ambiguous') byCat[e.category].unclear++;
  });

  const rows = Object.entries(byCat)
    .filter(([, v]) => v.total >= 1)
    .map(([k, v]) => [k, Math.round((v.unclear / v.total) * 100), v.total])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  charts.ambiguity = new Chart(document.getElementById('chart-ambiguity'), {
    type: 'bar',
    data: {
      labels: rows.map(r => r[0]),
      datasets: [{
        data: rows.map(r => r[1]),
        backgroundColor: rows.map(r => r[1] >= 50 ? CHART_COLORS.coral : r[1] >= 25 ? CHART_COLORS.amber : CHART_COLORS.teal),
        borderRadius: 4,
        maxBarThickness: 24,
      }],
    },
    options: {
      ...CHART_DEFAULTS,
      indexAxis: 'y',
      scales: {
        x: { ...CHART_DEFAULTS.scales.y, max: 100, ticks: { ...CHART_DEFAULTS.scales.y.ticks, callback: v => v + '%' } },
        y: { ...CHART_DEFAULTS.scales.x, ticks: { ...CHART_DEFAULTS.scales.x.ticks, autoSkip: false } },
      },
      plugins: {
        ...CHART_DEFAULTS.plugins,
        tooltip: {
          ...CHART_DEFAULTS.plugins.tooltip,
          callbacks: {
            label: ctx => `${ctx.parsed.x}% unclear (${rows[ctx.dataIndex][2]} email${rows[ctx.dataIndex][2] === 1 ? '' : 's'})`,
          },
        },
      },
    },
  });
}

function renderResponseChart() {
  // Average days from received to resolved, by category
  const byCat = {};
  entries.forEach(e => {
    if (e.status === 'resolved' && e.resolvedDate && e.receivedDate) {
      const days = daysBetween(e.receivedDate, e.resolvedDate);
      if (days >= 0) {
        if (!byCat[e.category]) byCat[e.category] = [];
        byCat[e.category].push(days);
      }
    }
  });

  const rows = Object.entries(byCat)
    .map(([k, arr]) => [k, avg(arr), arr.length])
    .sort((a, b) => b[1] - a[1]);

  const canvas = document.getElementById('chart-response');
  if (!rows.length) {
    // Show a friendly note instead of an empty chart
    const parent = canvas.parentElement;
    parent.innerHTML = '<div style="height:100%;display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:13px;text-align:center;padding:20px;">Response time will appear once you have entries marked "resolved" with a resolved date.</div>';
    return;
  }

  charts.response = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: rows.map(r => r[0]),
      datasets: [{
        data: rows.map(r => r[1]),
        backgroundColor: rows.map(r => r[1] >= 3 ? CHART_COLORS.coral : r[1] >= 1 ? CHART_COLORS.amber : CHART_COLORS.teal),
        borderRadius: 4,
        maxBarThickness: 24,
      }],
    },
    options: {
      ...CHART_DEFAULTS,
      indexAxis: 'y',
      scales: {
        x: {
          ...CHART_DEFAULTS.scales.y,
          ticks: { ...CHART_DEFAULTS.scales.y.ticks, callback: v => v + 'd' },
        },
        y: { ...CHART_DEFAULTS.scales.x, ticks: { ...CHART_DEFAULTS.scales.x.ticks, autoSkip: false } },
      },
      plugins: {
        ...CHART_DEFAULTS.plugins,
        tooltip: {
          ...CHART_DEFAULTS.plugins.tooltip,
          callbacks: {
            label: ctx => {
              const d = ctx.parsed.x;
              const n = rows[ctx.dataIndex][2];
              return `Avg ${d.toFixed(1)} day${d === 1 ? '' : 's'} (${n} resolved)`;
            },
          },
        },
      },
    },
  });
}

function renderGapsSummary() {
  const counts = {
    'delayed': { label: 'Delayed response', count: 0 },
    'no-fit': { label: 'No matching category', count: 0 },
    'wrong-person': { label: 'Wrong person / bounced', count: 0 },
    'repeat': { label: 'Multiple follow-ups', count: 0 },
    'missed': { label: 'Nearly missed', count: 0 },
    'unclear-answer': { label: 'Reply didn\'t answer', count: 0 },
    'phone-issue': { label: 'Couldn\'t reach by phone', count: 0 },
    'clinical-risk': { label: 'Clinical urgency', count: 0 },
  };

  entries.forEach(e => {
    (e.gaps || []).forEach(g => {
      if (counts[g]) counts[g].count++;
    });
  });

  const total = Object.values(counts).reduce((s, x) => s + x.count, 0);
  const container = document.getElementById('gaps-summary');

  if (total === 0) {
    container.innerHTML = '<div style="grid-column:1/-1;color:var(--text-muted);font-size:13px;">No gaps flagged yet. Add gap flags on entries to see patterns here.</div>';
    return;
  }

  container.innerHTML = Object.entries(counts)
    .sort((a, b) => b[1].count - a[1].count)
    .map(([, v]) => `
      <div class="gap-item">
        <div class="gap-count">${v.count}</div>
        <div class="gap-label">${v.label}</div>
      </div>
    `).join('');
}

// ─── EXPORT ─────────────────────────────────────────────────────
function exportCSV() {
  if (!entries.length) {
    showToast('No entries to export yet.');
    return;
  }

  const headers = ['Received Date', 'Received Time', 'Category', 'Confidence', 'Keywords', 'Status', 'Resolved Date', 'Gap Flags', 'Notes'];
  const rows = entries.map(e => [
    e.receivedDate,
    e.receivedTime || '',
    e.category,
    e.confidence || '',
    e.keywords || '',
    e.status,
    e.resolvedDate || '',
    (e.gaps || []).join('; '),
    e.notes || '',
  ]);

  const csv = [headers, ...rows].map(row =>
    row.map(cell => {
      const s = String(cell).replace(/"/g, '""');
      return /[",\n]/.test(s) ? `"${s}"` : s;
    }).join(',')
  ).join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `waterside-triage-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('CSV downloaded.');
}

async function copyJSON() {
  if (!entries.length) {
    showToast('No entries to copy yet.');
    return;
  }
  try {
    await navigator.clipboard.writeText(JSON.stringify(entries, null, 2));
    showToast('Data copied to clipboard.');
  } catch {
    showToast('Copy failed. Try the CSV instead.');
  }
}

function clearAll() {
  if (!entries.length) {
    showToast('Already empty.');
    return;
  }
  if (!confirm(`Delete all ${entries.length} entries? This cannot be undone.`)) return;
  entries = [];
  saveData();
  updateHeaderStats();
  updateCategoryFilter();
  renderEntries();
  showToast('All entries deleted.');
}

// ─── HELPERS ────────────────────────────────────────────────────
function escapeHtml(s) {
  if (s == null) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function daysBetween(startISO, endISO) {
  const a = new Date(startISO + 'T00:00:00');
  const b = new Date(endISO + 'T00:00:00');
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function avg(arr) {
  if (!arr.length) return 0;
  return arr.reduce((s, x) => s + x, 0) / arr.length;
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.remove('show'), 2400);
}

// ─── INIT ────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadData();
  initForm();
  renderCustomCategoriesInDropdowns();
  updateHeaderStats();
  updateCategoryFilter();
});
