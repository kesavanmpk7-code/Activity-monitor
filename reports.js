/* Activity reports and filterable Activity Type / Status / Progress summary */
async function renderReports() {
  const host = el('reports');
  host.innerHTML = `<h2>Activity Reports & Summary</h2>
    <div class="card"><div class="formgrid">
      <div class="field"><label>Activity Type</label><select id="sum_type" onchange="applyActivitySummaryFilters()"><option value="">All Types</option></select></div>
      <div class="field"><label>Status</label><select id="sum_status" onchange="applyActivitySummaryFilters()"><option value="">All Statuses</option></select></div>
      <div class="field"><label>Priority</label><select id="sum_priority" onchange="applyActivitySummaryFilters()"><option value="">All Priorities</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select></div>
      <div class="field"><label>Department</label><input id="sum_department" placeholder="Department" oninput="applyActivitySummaryFilters()"></div>
      <div class="field"><label>Target From</label><input id="sum_from" type="date" onchange="applyActivitySummaryFilters()"></div>
      <div class="field"><label>Target To</label><input id="sum_to" type="date" onchange="applyActivitySummaryFilters()"></div>
    </div><div class="row" style="margin-top:10px"><button onclick="resetActivitySummaryFilters()">Clear Filters</button><button onclick="renderReports()">Refresh</button></div></div>
    <div id="activitySummaryResults"></div>`;
  const { data, error } = await db.from('activities').select('id,activity_id,title,activity_type,status,progress,priority,target_completion,department,assigned_to,created_by').eq('organization_id', currentProfile.organization_id).order('target_completion');
  if (error) { el('activitySummaryResults').innerHTML = `<div class="card">${esc(error.message)}</div>`; return; }
  window.__activitySummaryRows = data || [];
  const typeSelect = el('sum_type'), statusSelect = el('sum_status');
  [...new Set(window.__activitySummaryRows.map(x => x.activity_type).filter(Boolean))].sort().forEach(x => typeSelect.insertAdjacentHTML('beforeend', `<option value="${esc(x)}">${esc(x)}</option>`));
  [...new Set(window.__activitySummaryRows.map(x => x.status).filter(Boolean))].sort().forEach(x => statusSelect.insertAdjacentHTML('beforeend', `<option value="${esc(x)}">${esc(x)}</option>`));
  applyActivitySummaryFilters();
}

function applyActivitySummaryFilters() {
  const rows = window.__activitySummaryRows || [];
  const type = el('sum_type')?.value || '', status = el('sum_status')?.value || '', priority = el('sum_priority')?.value || '';
  const dept = (el('sum_department')?.value || '').trim().toLowerCase();
  const from = el('sum_from')?.value || '', to = el('sum_to')?.value || '';
  const filtered = rows.filter(x => {
    const day = x.target_completion ? new Date(x.target_completion).toISOString().slice(0, 10) : '';
    return (!type || x.activity_type === type) && (!status || x.status === status) && (!priority || x.priority === priority) &&
      (!dept || String(x.department || '').toLowerCase().includes(dept)) && (!from || day >= from) && (!to || day <= to);
  });
  const total = filtered.length;
  const avg = total ? Math.round(filtered.reduce((s, x) => s + Number(x.progress || 0), 0) / total) : 0;
  const statusCounts = {};
  filtered.forEach(x => { const s = x.status || 'Unspecified'; statusCounts[s] = (statusCounts[s] || 0) + 1; });
  const byType = {};
  filtered.forEach(x => {
    const t = x.activity_type || 'Unspecified';
    if (!byType[t]) byType[t] = { total: 0, progress: 0, statuses: {} };
    byType[t].total++; byType[t].progress += Number(x.progress || 0);
    const s = x.status || 'Unspecified'; byType[t].statuses[s] = (byType[t].statuses[s] || 0) + 1;
  });
  const statusCards = Object.entries(statusCounts).map(([s, n]) => `<div class="card"><div class="muted">${esc(s)}</div><div class="kpi">${n}</div></div>`).join('');
  const typeRows = Object.entries(byType).sort(([a], [b]) => a.localeCompare(b)).map(([t, v]) => `<tr><td>${esc(t)}</td><td>${v.total}</td><td>${Math.round(v.progress / v.total)}%</td><td>${Object.entries(v.statuses).map(([s, n]) => `${esc(s)} (${n})`).join(', ')}</td></tr>`).join('');
  const detailRows = filtered.map(x => `<tr><td>${esc(x.activity_id)}</td><td>${esc(x.title)}</td><td>${esc(x.activity_type)}</td><td>${esc(x.department)}</td><td>${esc(x.priority)}</td><td>${esc(x.status)}</td><td>${Number(x.progress || 0)}%</td><td>${fmtDate(x.target_completion)}</td></tr>`).join('');
  el('activitySummaryResults').innerHTML = `<div class="grid">
    <div class="card"><div class="muted">Filtered Activities</div><div class="kpi">${total}</div></div>
    <div class="card"><div class="muted">Average Progress</div><div class="kpi">${avg}%</div></div>
    ${statusCards}
    </div>
    <div class="card tablewrap"><h3>Activity Type-wise Status & Progress Summary</h3><table><thead><tr><th>Activity Type</th><th>Total</th><th>Average Progress</th><th>Status-wise Count</th></tr></thead><tbody>${typeRows || '<tr><td colspan="4">No activities match the selected filters</td></tr>'}</tbody></table></div>
    <div class="card tablewrap"><h3>Filtered Activity Details</h3><table><thead><tr><th>Activity ID</th><th>Activity</th><th>Type</th><th>Department</th><th>Priority</th><th>Status</th><th>Progress</th><th>Target</th></tr></thead><tbody>${detailRows || '<tr><td colspan="8">No activities</td></tr>'}</tbody></table></div>`;
}

function resetActivitySummaryFilters() {
  ['sum_type','sum_status','sum_priority','sum_department','sum_from','sum_to'].forEach(id => { if (el(id)) el(id).value = ''; });
  applyActivitySummaryFilters();
}
