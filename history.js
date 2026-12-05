/* Activity History / Audit Trail with filters */
async function renderHistory() {
  const host = el('history');
  host.innerHTML = `<h2>Activity History / Audit Trail</h2>
    <div class="card"><b>Default view:</b> Only activities you created, assigned, or are assigned to are shown. Other users' activities are excluded.</div>
    <div class="card"><div class="formgrid">
      <div class="field"><label>Search</label><input id="audit_search" placeholder="Activity ID, title, action, remarks..." oninput="filterAuditTrail()"></div>
      <div class="field"><label>Action</label><select id="audit_action" onchange="filterAuditTrail()"><option value="">All Actions</option></select></div>
      <div class="field"><label>Changed By</label><select id="audit_user" onchange="filterAuditTrail()"><option value="">All Users</option></select></div>
      <div class="field"><label>Changed From</label><input id="audit_from" type="date" onchange="filterAuditTrail()"></div>
      <div class="field"><label>Changed To</label><input id="audit_to" type="date" onchange="filterAuditTrail()"></div>
    </div><div class="row" style="margin-top:10px"><button onclick="resetAuditFilters()">Clear Filters</button><button onclick="renderHistory()">Refresh</button></div></div>
    <div id="auditResults"></div>`;

  const [{ data: logs, error }, { data: activities }, { data: profiles }] = await Promise.all([
    db.from('activity_history').select('*').eq('organization_id', currentProfile.organization_id).order('changed_at', { ascending: false }).limit(1000),
    db.from('activities').select('id,activity_id,title,activity_type,created_by,assigned_by,assigned_to,department').eq('organization_id', currentProfile.organization_id),
    db.from('profiles').select('id,full_name,email').eq('organization_id', currentProfile.organization_id)
  ]);
  if (error) { el('auditResults').innerHTML = `<div class="card">${esc(error.message)}</div>`; return; }
  const activityMap = Object.fromEntries((activities || []).map(a => [a.id, a]));
  const visibleActivityIds = new Set((activities || []).filter(a => activityVisibleToCurrentUser(a)).map(a => a.id));
  const profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p.full_name || p.email || p.id]));
  window.__auditRows = (logs || []).filter(x => visibleActivityIds.has(x.activity_id) || (!activityMap[x.activity_id] && x.changed_by === currentUser.id))
    .map(x => ({ ...x, activity: activityMap[x.activity_id] || {}, changedByName: profileMap[x.changed_by] || x.changed_by }));
  const actionSelect = el('audit_action');
  const userSelect = el('audit_user');
  [...new Set(window.__auditRows.map(x => x.changed_by).filter(Boolean))].forEach(id => {
    userSelect.insertAdjacentHTML('beforeend', `<option value="${esc(id)}">${esc(profileMap[id] || id)}</option>`);
  });
  [...new Set(window.__auditRows.map(x => x.action).filter(Boolean))].sort().forEach(a => actionSelect.insertAdjacentHTML('beforeend', `<option value="${esc(a)}">${esc(a)}</option>`));
  filterAuditTrail();
}

function filterAuditTrail() {
  const rows = window.__auditRows || [];
  const q = (el('audit_search')?.value || '').trim().toLowerCase();
  const action = el('audit_action')?.value || '';
  const user = el('audit_user')?.value || '';
  const from = el('audit_from')?.value || '';
  const to = el('audit_to')?.value || '';
  const filtered = rows.filter(x => {
    const a = x.activity || {};
    const searchable = [a.activity_id, a.title, a.activity_type, x.action, x.old_value, x.new_value, x.remarks, x.changedByName].join(' ').toLowerCase();
    const day = x.changed_at ? new Date(x.changed_at).toISOString().slice(0, 10) : '';
    return (!q || searchable.includes(q)) && (!action || x.action === action) && (!user || x.changed_by === user) && (!from || day >= from) && (!to || day <= to);
  });
  el('auditResults').innerHTML = `<div class="card tablewrap"><div class="muted">Showing ${filtered.length} of ${rows.length} audit records (latest 1,000 loaded)</div>
    <table><thead><tr><th>Date / Time</th><th>Activity ID</th><th>Activity</th><th>Changed By</th><th>Action</th><th>Old Value</th><th>New Value</th><th>Remarks</th></tr></thead><tbody>
    ${filtered.map(x => `<tr><td>${fmtDate(x.changed_at)}</td><td>${esc(x.activity?.activity_id || 'Activity removed')}</td><td>${esc(x.activity?.title || '')}<div class="muted">${esc(x.activity?.activity_type || '')}</div></td><td>${esc(x.changedByName)}</td><td>${esc(x.action)}</td><td>${esc(x.old_value)}</td><td>${esc(x.new_value)}</td><td>${esc(x.remarks)}</td></tr>`).join('') || '<tr><td colspan="8">No matching audit records</td></tr>'}
    </tbody></table></div>`;
}

function resetAuditFilters() {
  ['audit_search','audit_action','audit_user','audit_from','audit_to'].forEach(id => { if (el(id)) el(id).value = ''; });
  filterAuditTrail();
}
