/* Standard Planner - Activities module
 * Compatible with the supplied multi-organization schema and assignments.js.
 * Activity types are loaded from the organization Activity Type Master.
 */

(function () {
  if (document.getElementById("standardPlannerActivitiesStyles")) return;
  const style = document.createElement("style");
  style.id = "standardPlannerActivitiesStyles";
  style.textContent = `
    .act-card { box-sizing: border-box; width: 100%; max-width: 100%; overflow: hidden; }
    .act-filters {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(155px, 1fr));
      gap: 10px;
      margin-bottom: 12px;
      align-items: end;
    }
    .act-filters .field { margin: 0; min-width: 0; }
    .act-filters input, .act-filters select {
      width: 100%;
      box-sizing: border-box;
      min-width: 0;
    }
    .act-meta-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 10px;
    }
    .act-table-scroll {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      border: 1px solid var(--border, #e5e7eb);
      border-radius: 8px;
    }
    .act-table-scroll table {
      width: 100%;
      min-width: 720px;
      border-collapse: collapse;
    }
    .act-table-scroll th, .act-table-scroll td {
      padding: 10px 10px;
      text-align: left;
      vertical-align: top;
      border-bottom: 1px solid var(--border, #e5e7eb);
    }
    .act-table-scroll th {
      white-space: nowrap;
      background: var(--surface, #f8fafc);
    }
    .act-main-cell { min-width: 210px; max-width: 320px; }
    .act-title { font-weight: 600; color: var(--text, #111827); line-height: 1.35; }
    .act-desc {
      font-size: 12.5px;
      color: var(--muted, #4b5563);
      margin-top: 3px;
      line-height: 1.35;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      word-break: break-word;
    }
    .act-dept {
      display: inline-block;
      margin-top: 5px;
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--surface, #f1f5f9);
      color: var(--muted, #475569);
    }
    .act-prio {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
      white-space: nowrap;
    }
    .act-prio-critical { background: #fee2e2; color: #b91c1c; }
    .act-prio-high { background: #ffedd5; color: #c2410c; }
    .act-prio-medium { background: #e0f2fe; color: #0369a1; }
    .act-prio-low { background: #f1f5f9; color: #475569; }
    .act-actions { display: flex; flex-wrap: wrap; gap: 5px; white-space: nowrap; }
    .act-actions button { padding: 4px 8px; font-size: 12px; }
    @media (max-width: 640px) {
      .act-filters { grid-template-columns: 1fr 1fr; }
      .act-filters .act-search-field { grid-column: 1 / -1; }
    }
  `;
  document.head.appendChild(style);
})();

function activityCanManage(row) {
  const role = String(currentProfile?.role || '').toLowerCase();
  return row.assigned_by === currentUser?.id || row.created_by === currentUser?.id ||
    ['master', 'organization_admin', 'manager'].includes(role);
}

function activityCanUpdateProgress(row) {
  const role = String(currentProfile?.role || '').toLowerCase();
  return row.assigned_to === currentUser?.id ||
    ['master', 'organization_admin', 'manager'].includes(role);
}

function activityBadge(value) {
  const v = String(value || 'Not Started');
  return `<span class="badge">${esc(v)}</span>`;
}

function activityPriorityBadge(value) {
  const v = String(value || 'Medium');
  const key = v.toLowerCase();
  const cls = key === 'critical' ? 'act-prio-critical'
    : key === 'high' ? 'act-prio-high'
    : key === 'low' ? 'act-prio-low'
    : 'act-prio-medium';
  return `<span class="act-prio ${cls}">${esc(v)}</span>`;
}

function activityDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

async function renderOwn() {
  window._lastActivityReturnPage = 'own';
  el('own').innerHTML = `<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
    <h2 style="margin:0">My Own Activities</h2><button class="primary" onclick="newOwnActivity()">+ New Activity</button></div>
    <div id="ownList"><div class="card">Loading activities...</div></div>`;
  const { data, error } = await db.from('activities').select('*')
    .eq('organization_id', currentProfile.organization_id)
    .eq('created_by', currentUser.id).eq('assigned_to', currentUser.id)
    .order('created_at', { ascending: false });
  if (error) { el('ownList').innerHTML = `<div class="card">${esc(error.message)}</div>`; return; }
  el('ownList').innerHTML = activityTable(data || [], 'own');
}

async function newOwnActivity() {
  try {
    const types = await activityTypesForSelect();
    if (!types.length) { toast('Please ask your Organization Admin to create an active Activity Type first.'); return; }
    el('own').innerHTML = `<h2>New Own Activity</h2>${activityForm('', 'own', '', activityTypeOptions(types))}`;
  } catch (e) { toast(e.message || 'Unable to load activity form'); }
}

// Keep this signature because assignments.js calls activityForm(projectOpts, mode, usersHtml, typeOpts).
function activityForm(projectOpts, mode, usersHtml = '', typeOpts = '') {
  const today = new Date();
  const startDefault = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const deptDefault = currentProfile?.department || '';
  return `<div class="card"><div class="formgrid">
    <div class="field"><label>Activity Title*</label><input id="f_title" maxlength="200" required></div>
    <div class="field"><label>Activity Type*</label><select id="f_type" required>${typeOpts}</select></div>
    
    <div class="field"><label>Department</label><input id="f_dept" value="${esc(deptDefault)}" maxlength="120"></div>
    <div class="field"><label>Priority</label><select id="f_priority"><option>Critical</option><option>High</option><option selected>Medium</option><option>Low</option></select></div>
    <div class="field"><label>Planned Start</label><input id="f_start" type="datetime-local" value="${startDefault}"></div>
    <div class="field"><label>Target Completion*</label><input id="f_target" type="datetime-local" required></div>
    <div class="field"><label>Planned Hours</label><input id="f_hours" type="number" min="0" step="0.25" value="0"></div>
    <div class="field"><label>Dependencies</label><input id="f_dep" maxlength="500"></div>
    ${usersHtml}
    <div class="field full"><label>Description</label><textarea id="f_desc"></textarea></div>
    <div class="field full"><label>Instructions / Initial Remarks</label><textarea id="f_rem"></textarea></div>
  </div><br><button type="button" class="primary" onclick="saveActivity('${mode}')">Save Activity</button>
  <button type="button" onclick="loadPage('${mode === 'assign' ? 'assign' : 'own'}')">Cancel</button></div>`;
}

async function saveActivity(mode) {
  if (!currentProfile?.organization_id || !currentUser?.id) { toast('Organization or login context missing'); return; }
  const title = el('f_title')?.value.trim() || '';
  const type = el('f_type')?.value || '';
  const targetRaw = el('f_target')?.value || '';
  const startRaw = el('f_start')?.value || '';
  const assignedTo = mode === 'assign' ? (el('f_assigned')?.value || '') : currentUser.id;
  if (!title || !type || !targetRaw) { toast('Activity title, Activity Type and Target Completion are required'); return; }
  if (mode === 'assign' && !assignedTo) { toast('Please select an employee to assign this activity'); return; }
  const target = new Date(targetRaw);
  const start = startRaw ? new Date(startRaw) : null;
  if (Number.isNaN(target.getTime()) || (start && Number.isNaN(start.getTime()))) { toast('Please enter valid dates'); return; }
  if (start && target < start) { toast('Target Completion cannot be earlier than Planned Start'); return; }
  const payload = {
    organization_id: currentProfile.organization_id,
    title,
    description: el('f_desc')?.value || '',
    activity_type: type,
    department: el('f_dept')?.value.trim() || null,
    created_by: currentUser.id,
    assigned_by: currentUser.id,
    assigned_to: assignedTo,
    planned_start: start ? start.toISOString() : null,
    target_completion: target.toISOString(),
    priority: el('f_priority')?.value || 'Medium',
    planned_hours: Number(el('f_hours')?.value || 0),
    dependencies: el('f_dep')?.value || '',
    instructions: el('f_rem')?.value || '',
    status: 'Not Started',
    progress: 0,
    remarks: el('f_rem')?.value || ''
  };
  const { data, error } = await db.from('activities').insert(payload).select().single();
  if (error) { toast(`Unable to save: ${error.message}`); return; }
  await logHistory(data.id, mode === 'assign' ? 'Activity Assigned' : 'Own Activity Created', '', JSON.stringify({ title, activity_type: type, assigned_to: assignedTo }), payload.instructions);
  toast(mode === 'assign' ? 'Activity assigned successfully' : 'Own activity saved successfully');
  loadPage(mode === 'assign' ? 'assign' : 'own');
}

function activityTable(rows, tableKey = 'activities') {
  const safeKey = String(tableKey).replace(/[^a-z0-9_-]/gi, '_');
  const types = [...new Set(rows.map(r => r.activity_type).filter(Boolean))].sort();
  const statuses = [...new Set(rows.map(r => r.status).filter(Boolean))].sort();
  const priorities = ['Critical', 'High', 'Medium', 'Low'];
  const body = rows.map(r => {
    const manager = activityCanManage(r);
    const updater = activityCanUpdateProgress(r);
    const haystack = [r.activity_id, r.title, r.description, r.activity_type, r.department, r.status, r.priority].join(' ').toLowerCase();
    const overdue = r.target_completion && new Date(r.target_completion) < new Date() && !['Closed/Approved', 'Completed – Awaiting Review', 'Completed - Awaiting Review'].includes(r.status);
    const descText = (r.description || '').trim();
    return `<tr class="activity-filter-row" data-table="${safeKey}" data-search="${esc(haystack)}" data-type="${esc(r.activity_type || '')}" data-status="${esc(r.status || '')}" data-priority="${esc(r.priority || '')}" data-department="${esc(r.department || '')}">
      <td class="act-main-cell">
        <div class="act-title">${esc(r.title)}</div>
        ${descText ? `<div class="act-desc" title="${esc(descText)}">${esc(descText)}</div>` : ''}
        ${r.department ? `<span class="act-dept">${esc(r.department)}</span>` : ''}
      </td>
      <td>${esc(r.activity_type || '-')}</td>
      <td>${activityPriorityBadge(r.priority)}</td>
      <td style="white-space:nowrap">${fmtDate(r.target_completion)} ${overdue ? '<div><span class="danger" style="font-size:11px;font-weight:600">Overdue</span></div>' : ''}</td>
      <td>${activityBadge(r.status)}</td>
      <td><div style="min-width:95px"><progress value="${Number(r.progress || 0)}" max="100" style="width:65px"></progress> ${Number(r.progress || 0)}%</div></td>
      <td><div class="act-actions">${updater ? `<button type="button" onclick="openUpdate('${r.id}')">Progress</button>` : ''}${manager ? `<button type="button" onclick="editActivity('${r.id}')">Edit</button><button type="button" onclick="deleteActivity('${r.id}')">Delete</button>` : ''}</div></td>
    </tr>`;
  }).join('');
  return `<div class="card act-card">
    <div class="act-filters">
      <div class="field act-search-field"><label>Search</label><input id="${safeKey}_search" placeholder="Title, description, department..." oninput="filterActivityTable('${safeKey}')"></div>
      <div class="field"><label>Activity Type</label><select id="${safeKey}_type" onchange="filterActivityTable('${safeKey}')"><option value="">All Types</option>${types.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></div>
      <div class="field"><label>Status</label><select id="${safeKey}_status" onchange="filterActivityTable('${safeKey}')"><option value="">All Statuses</option>${statuses.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></div>
      <div class="field"><label>Priority</label><select id="${safeKey}_priority" onchange="filterActivityTable('${safeKey}')"><option value="">All Priorities</option>${priorities.map(x => `<option>${x}</option>`).join('')}</select></div>
      <div class="field"><label>Department</label><input id="${safeKey}_dept" placeholder="Department" oninput="filterActivityTable('${safeKey}')"></div>
    </div>
    <div class="act-meta-bar">
      <div class="muted" id="${safeKey}_count">Showing ${rows.length} activities</div>
      <button type="button" style="padding:4px 10px;font-size:12px" onclick="resetActivityFilters('${safeKey}')">Reset Filters</button>
    </div>
    <div class="act-table-scroll">
      <table><thead><tr><th>Activity</th><th>Type</th><th>Priority</th><th>Target</th><th>Status</th><th>Progress</th><th>Actions</th></tr></thead>
      <tbody>${body || '<tr><td colspan="7">No activities found</td></tr>'}</tbody></table>
    </div>
  </div>`;
}

function resetActivityFilters(key) {
  if (el(`${key}_search`)) el(`${key}_search`).value = '';
  if (el(`${key}_type`)) el(`${key}_type`).value = '';
  if (el(`${key}_status`)) el(`${key}_status`).value = '';
  if (el(`${key}_priority`)) el(`${key}_priority`).value = '';
  if (el(`${key}_dept`)) el(`${key}_dept`).value = '';
  filterActivityTable(key);
}

function filterActivityTable(key) {
  const search = (el(`${key}_search`)?.value || '').trim().toLowerCase();
  const type = el(`${key}_type`)?.value || '';
  const status = el(`${key}_status`)?.value || '';
  const priority = el(`${key}_priority`)?.value || '';
  const dept = (el(`${key}_dept`)?.value || '').trim().toLowerCase();
  const rows = document.querySelectorAll(`tr.activity-filter-row[data-table="${key}"]`);
  let shown = 0;
  rows.forEach(row => {
    const ok = (!search || row.dataset.search.includes(search)) && (!type || row.dataset.type === type) &&
      (!status || row.dataset.status === status) && (!priority || row.dataset.priority === priority) &&
      (!dept || row.dataset.department.toLowerCase().includes(dept));
    row.style.display = ok ? '' : 'none'; if (ok) shown++;
  });
  if (el(`${key}_count`)) el(`${key}_count`).textContent = `Showing ${shown} of ${rows.length} activities`;
}

async function editActivity(id) {
  const { data: r, error } = await db.from('activities').select('*').eq('id', id).single();
  if (error) { toast(error.message); return; }
  if (!activityCanManage(r)) { toast('Only the assigner/creator or authorized manager can edit this activity'); return; }
  const activePage = document.querySelector('.page:not(.hidden)')?.id || window.currentPage || 'byme';
  window._lastActivityReturnPage = activePage;
  try {
    const [types, us] = await Promise.all([activityTypesForSelect(), usersForSelect()]);
    document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
    const host = el(activePage) || el('assigned');
    host.classList.remove('hidden');
    host.innerHTML = `<div class="card"><h3>Edit ${esc(r.activity_id || r.title)}</h3><div class="formgrid">
      <div class="field"><label>Activity Title*</label><input id="e_title" value="${esc(r.title)}"></div>
      <div class="field"><label>Activity Type*</label><select id="e_type">${activityTypeOptions(types, r.activity_type)}</select></div>
      
      <div class="field"><label>Assigned To</label><select id="e_assigned">${userOptions(us, r.assigned_to)}</select></div>
      <div class="field"><label>Department</label><input id="e_dept" value="${esc(r.department || '')}"></div>
      <div class="field"><label>Priority</label><select id="e_priority">${['Critical','High','Medium','Low'].map(x => `<option ${x === r.priority ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="field"><label>Planned Start</label><input id="e_start" type="datetime-local" value="${activityDateInput(r.planned_start)}"></div>
      <div class="field"><label>Target Completion*</label><input id="e_target" type="datetime-local" value="${activityDateInput(r.target_completion)}"></div>
      <div class="field full"><label>Description</label><textarea id="e_desc">${esc(r.description || '')}</textarea></div>
      <div class="field full"><label>Instructions</label><textarea id="e_instr">${esc(r.instructions || '')}</textarea></div>
    </div><br><button class="primary" onclick="saveActivityEdit('${id}')">Save Changes</button> <button onclick="loadPage('${esc(activePage)}')">Cancel</button></div>`;
  } catch (e) { toast(e.message || 'Unable to load edit form'); }
}

async function saveActivityEdit(id) {
  const patch = { title: el('e_title').value.trim(), activity_type: el('e_type').value,
    assigned_to: el('e_assigned').value,
    department: el('e_dept').value.trim(), priority: el('e_priority').value,
    planned_start: el('e_start').value ? new Date(el('e_start').value).toISOString() : null,
    target_completion: el('e_target').value ? new Date(el('e_target').value).toISOString() : null,
    description: el('e_desc').value, instructions: el('e_instr').value };
  if (!patch.title || !patch.activity_type || !patch.target_completion || !patch.assigned_to) { toast('Title, type, target completion and assignee are required'); return; }
  const { data: before } = await db.from('activities').select('*').eq('id', id).single();
  const { error } = await db.from('activities').update(patch).eq('id', id);
  if (error) { toast(error.message); return; }
  await logHistory(id, 'Activity Edited', JSON.stringify(before || {}), JSON.stringify(patch), 'Activity details updated');
  toast('Activity updated');
  loadPage(window._lastActivityReturnPage || 'byme');
}

async function deleteActivity(id) {
  const { data: r, error } = await db.from('activities').select('id,activity_id,title,assigned_by,created_by').eq('id', id).single();
  if (error) { toast(error.message); return; }
  if (!activityCanManage(r)) { toast('Only the assigner/creator or authorized manager can delete this activity'); return; }
  if (!confirm(`Delete ${r.activity_id || ''} - ${r.title}? This cannot be undone.`)) return;
  const { error: delError } = await db.from('activities').delete().eq('id', id);
  if (delError) { toast(delError.message); return; }
  toast('Activity deleted');
  const activePage = document.querySelector('.page:not(.hidden)')?.id || 'byme';
  loadPage(activePage);
}
