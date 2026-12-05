/* Filterable organization activity summary */
window.__activitySummaryRows = [];

async function renderReports() {
  const host = el("reports");
  host.innerHTML = `<h2>Activity Reports & Summary</h2>
    <div class="card"><b>Default view:</b> Only activities I created, assigned, or am assigned to are included by default. Other users' activities are excluded.</div>
    <div class="card"><div class="formgrid">
      <div class="field"><label>Activity Type</label><select id="sum_type" onchange="applyActivitySummaryFilters()"><option value="">All Types</option></select></div>
      <div class="field"><label>Status</label><select id="sum_status" onchange="applyActivitySummaryFilters()"><option value="">All Statuses</option></select></div>
      <div class="field"><label>Priority</label><select id="sum_priority" onchange="applyActivitySummaryFilters()"><option value="">All Priorities</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select></div>
      <div class="field"><label>Department</label><input id="sum_department" placeholder="Department" oninput="applyActivitySummaryFilters()"></div>
      <div class="field"><label>Assigned User</label><select id="sum_assignee" onchange="applyActivitySummaryFilters()"><option value="">All Users</option></select></div>
      <div class="field"><label>Target From</label><input id="sum_from" type="date" onchange="applyActivitySummaryFilters()"></div>
      <div class="field"><label>Target To</label><input id="sum_to" type="date" onchange="applyActivitySummaryFilters()"></div>
    </div><div class="row" style="margin-top:10px"><button onclick="resetActivitySummaryFilters()">Clear Filters</button><button onclick="renderReports()">Refresh</button></div></div>
    <div id="activitySummaryResults"></div>`;
  const [{ data, error }, { data: people, error: peopleError }] = await Promise.all([
    db.from("activities").select("id,activity_id,title,activity_type,status,progress,priority,target_completion,department,assigned_to,assigned_by,created_by")
      .eq("organization_id", currentProfile.organization_id).order("target_completion"),
    db.from("profiles").select("id,full_name,login_id").eq("organization_id", currentProfile.organization_id).order("full_name")
  ]);
  if (error) { el("activitySummaryResults").innerHTML = `<div class="card">${esc(error.message)}</div>`; return; }
  window.__activitySummaryRows = (data || []).filter(row => activityVisibleToCurrentUser(row));
  const types = [...new Set(window.__activitySummaryRows.map(x => x.activity_type).filter(Boolean))].sort();
  const statuses = [...new Set(window.__activitySummaryRows.map(x => x.status).filter(Boolean))].sort();
  types.forEach(x => el("sum_type").insertAdjacentHTML("beforeend", `<option value="${esc(x)}">${esc(x)}</option>`));
  statuses.forEach(x => el("sum_status").insertAdjacentHTML("beforeend", `<option value="${esc(x)}">${esc(x)}</option>`));
  if (!peopleError) (people || []).forEach(p => el("sum_assignee").insertAdjacentHTML("beforeend",
    `<option value="${esc(p.id)}">${esc(p.full_name || p.login_id || p.id)}</option>`));
  applyActivitySummaryFilters();
}

function applyActivitySummaryFilters() {
  const rows = window.__activitySummaryRows || [];
  const type = el("sum_type")?.value || "";
  const status = el("sum_status")?.value || "";
  const priority = el("sum_priority")?.value || "";
  const dept = (el("sum_department")?.value || "").trim().toLowerCase();
  const assignee = el("sum_assignee")?.value || "";
  const from = el("sum_from")?.value || "", to = el("sum_to")?.value || "";
  const filtered = rows.filter(x => {
    const day = x.target_completion ? new Date(x.target_completion).toISOString().slice(0,10) : "";
    return (!type || x.activity_type === type) && (!status || x.status === status) &&
      (!priority || x.priority === priority) && (!dept || String(x.department || "").toLowerCase().includes(dept)) &&
      (!assignee || x.assigned_to === assignee) && (!from || (day && day >= from)) && (!to || (day && day <= to));
  });
  const total = filtered.length;
  const avg = total ? Math.round(filtered.reduce((n,x) => n + Math.max(0,Math.min(100,Number(x.progress)||0)),0) / total) : 0;
  const statusCounts = {}, byType = {}, byDept = {};
  filtered.forEach(x => {
    const st = x.status || "Unspecified"; statusCounts[st] = (statusCounts[st] || 0) + 1;
    const t = x.activity_type || "Unspecified";
    if (!byType[t]) byType[t] = {total:0,progress:0,statuses:{}};
    byType[t].total++; byType[t].progress += Math.max(0,Math.min(100,Number(x.progress)||0));
    byType[t].statuses[st] = (byType[t].statuses[st] || 0) + 1;
    const d = x.department || "Unspecified"; byDept[d] = (byDept[d] || 0) + 1;
  });
  const cards = Object.entries(statusCounts).map(([s,n]) => `<div class="card"><div class="muted">${esc(s)}</div><div class="kpi">${n}</div></div>`).join("");
  const typeRows = Object.entries(byType).sort(([a],[b])=>a.localeCompare(b)).map(([t,v]) =>
    `<tr><td>${esc(t)}</td><td>${v.total}</td><td>${Math.round(v.progress/v.total)}%</td><td>${Object.entries(v.statuses).map(([s,n])=>`${esc(s)} (${n})`).join(", ")}</td></tr>`).join("");
  const deptRows = Object.entries(byDept).sort(([a],[b])=>a.localeCompare(b)).map(([d,n])=>`<tr><td>${esc(d)}</td><td>${n}</td></tr>`).join("");
  const details = filtered.map(x=>`<tr><td>${esc(x.activity_id || "")}</td><td>${esc(x.title || "")}</td><td>${esc(x.activity_type || "")}</td><td>${esc(x.department || "")}</td><td>${esc(x.priority || "")}</td><td>${esc(x.status || "")}</td><td>${Math.max(0,Math.min(100,Number(x.progress)||0))}%</td><td>${fmtDate(x.target_completion)}</td></tr>`).join("");
  el("activitySummaryResults").innerHTML = `<div class="grid">
    <div class="card"><div class="muted">Filtered Activities</div><div class="kpi">${total}</div></div>
    <div class="card"><div class="muted">Average Progress</div><div class="kpi">${avg}%</div></div>${cards}</div>
    <div class="card tablewrap"><h3>Activity Type-wise Status & Progress</h3><table><thead><tr><th>Type</th><th>Total</th><th>Average Progress</th><th>Status-wise Count</th></tr></thead><tbody>${typeRows || '<tr><td colspan="4">No matching activities</td></tr>'}</tbody></table></div>
    <div class="card tablewrap"><h3>Department-wise Activity Count</h3><table><thead><tr><th>Department</th><th>Total Activities</th></tr></thead><tbody>${deptRows || '<tr><td colspan="2">No matching activities</td></tr>'}</tbody></table></div>
    <div class="card tablewrap"><h3>Filtered Activity Details</h3><table><thead><tr><th>ID</th><th>Activity</th><th>Type</th><th>Department</th><th>Priority</th><th>Status</th><th>Progress</th><th>Target</th></tr></thead><tbody>${details || '<tr><td colspan="8">No matching activities</td></tr>'}</tbody></table></div>`;
}
function resetActivitySummaryFilters() {
  ["sum_type","sum_status","sum_priority","sum_department","sum_assignee","sum_from","sum_to"].forEach(id => { if (el(id)) el(id).value = ""; });
  applyActivitySummaryFilters();
}
