/* =========================================================
   STANDARD PLANNER - SUMMARY REPORTS MODULE
   reports.js (Section 1 of 4)
   ========================================================= */

window.__activitySummaryRows = [];
window.__activitySummaryFiltered = [];
window.__activityUserMap = {};
window.__departmentUpdatedMap = {};

function repPersonName(uid) {
  if (!uid) return "-";
  return window.__activityUserMap[uid] || uid;
}

function repFormatDateTime(val) {
  if (!val) return "-";
  if (typeof fmtDate === "function") return fmtDate(val);
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "-" : fmtDate(val);
}

async function renderReports() {
  const host = el("reports");
  host.innerHTML = `<div class="report-heading"><h2 class="module-title">📊 Activity Reports &amp; Summary</h2><button type="button" class="primary" onclick="toggleSummaryPresentation()">📺 Presentation View</button></div>
    <div class="card report-note"><b>ℹ️ Default view:</b> Only activities I created, assigned, or am assigned to are included by default. Audit change logs are excluded from this summary.</div>
    <div class="card"><div class="formgrid">
      <div class="field"><label>🏷️ Activity Type</label><select id="sum_type" onchange="applyActivitySummaryFilters()"><option value="">All Types</option></select></div>
      <div class="field"><label>📍 Status</label><select id="sum_status" onchange="applyActivitySummaryFilters()"><option value="">All Statuses</option></select></div>
      <div class="field"><label>⚑ Priority</label><select id="sum_priority" onchange="applyActivitySummaryFilters()"><option value="">All Priorities</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select></div>
      <div class="field"><label>🏢 Department</label><input id="sum_department" placeholder="Department" oninput="applyActivitySummaryFilters()"></div>
      <div class="field"><label>👤 Assigned User</label><select id="sum_assignee" onchange="applyActivitySummaryFilters()"><option value="">All Users</option></select></div>
      <div class="field"><label>📅 Target From</label><input id="sum_from" type="date" onchange="applyActivitySummaryFilters()"></div>
      <div class="field"><label>📅 Target To</label><input id="sum_to" type="date" onchange="applyActivitySummaryFilters()"></div>
    </div><div class="row" style="margin-top:10px;gap:8px;"><button onclick="resetActivitySummaryFilters()">✖ Clear Filters</button><button onclick="renderReports()">↻ Refresh</button></div></div>
    <div id="activitySummaryResults"></div>`;

  const [{ data, error }, { data: people, error: peopleError }, { data: departments }] = await Promise.all([
    db.from("activities").select("*").eq("organization_id", currentProfile.organization_id).order("target_completion"),
    db.from("profiles").select("id,full_name,login_id").eq("organization_id", currentProfile.organization_id).order("full_name"),
    db.from("departments").select("name,created_at,updated_at").eq("organization_id", currentProfile.organization_id)
  ]);

  if (error) {
    el("activitySummaryResults").innerHTML = `<div class="card">${esc(error.message)}</div>`;
    return;
  }

  window.__activityUserMap = {};
  window.__departmentUpdatedMap = {};
  (departments || []).forEach(d => { window.__departmentUpdatedMap[d.name] = d.updated_at || d.created_at || null; });
  if (!peopleError && people) {
    people.forEach(p => {
      const label = p.full_name ? `${p.full_name} (${p.login_id || ""})` : p.login_id || p.id;
      window.__activityUserMap[p.id] = label;
      el("sum_assignee").insertAdjacentHTML("beforeend", `<option value="${esc(p.id)}">${esc(label)}</option>`);
    });
  }

  window.__activitySummaryRows = (data || []).filter(row =>
    typeof activityVisibleToCurrentUser === "function"
      ? activityVisibleToCurrentUser(row)
      : row.created_by === currentUser?.id || row.assigned_to === currentUser?.id || row.assigned_by === currentUser?.id
  );

  const types = [...new Set(window.__activitySummaryRows.map(x => x.activity_type).filter(Boolean))].sort();
  const statuses = [...new Set(window.__activitySummaryRows.map(x => x.status).filter(Boolean))].sort();
  types.forEach(x => el("sum_type").insertAdjacentHTML("beforeend", `<option value="${esc(x)}">${esc(x)}</option>`));
  statuses.forEach(x => el("sum_status").insertAdjacentHTML("beforeend", `<option value="${esc(x)}">${esc(x)}</option>`));

  applyActivitySummaryFilters();
}
/* reports.js (Section 2 of 4) */

function applyActivitySummaryFilters() {
  const rows = window.__activitySummaryRows || [];
  const type = el("sum_type")?.value || "";
  const status = el("sum_status")?.value || "";
  const priority = el("sum_priority")?.value || "";
  const dept = (el("sum_department")?.value || "").trim().toLowerCase();
  const assignee = el("sum_assignee")?.value || "";
  const from = el("sum_from")?.value || "";
  const to = el("sum_to")?.value || "";

  const filtered = rows.filter(x => {
    const day = x.target_completion ? new Date(x.target_completion).toISOString().slice(0, 10) : "";
    return (
      (!type || x.activity_type === type) &&
      (!status || x.status === status) &&
      (!priority || x.priority === priority) &&
      (!dept || String(x.department || "").toLowerCase().includes(dept)) &&
      (!assignee || x.assigned_to === assignee) &&
      (!from || (day && day >= from)) &&
      (!to || (day && day <= to))
    );
  });

  window.__activitySummaryFiltered = filtered;

  const total = filtered.length;
  const avg = total
    ? Math.round(filtered.reduce((n, x) => n + Math.max(0, Math.min(100, Number(x.progress) || 0)), 0) / total)
    : 0;

  const statusCounts = {};
  const byType = {};
  const byDept = {};

  filtered.forEach(x => {
    const st = x.status || "Unspecified";
    statusCounts[st] = (statusCounts[st] || 0) + 1;

    const t = x.activity_type || "Unspecified";
    if (!byType[t]) byType[t] = { total: 0, progress: 0, statuses: {} };
    byType[t].total++;
    byType[t].progress += Math.max(0, Math.min(100, Number(x.progress) || 0));
    byType[t].statuses[st] = (byType[t].statuses[st] || 0) + 1;

    const d = x.department || "Unspecified";
    byDept[d] = (byDept[d] || 0) + 1;
  });

  renderActivitySummaryHtml(filtered, total, avg, statusCounts, byType, byDept);
}
/* reports.js (Section 3 of 4) */

function renderActivitySummaryHtml(filtered, total, avg, statusCounts, byType, byDept) {
  const cards = Object.entries(statusCounts)
    .map(([s, n]) => `<div class="card"><div class="muted">${esc(s)}</div><div class="kpi">${n}</div></div>`)
    .join("");

  const typeRows = Object.entries(byType)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([t, v]) =>
        `<tr><td>${esc(t)}</td><td>${v.total}</td><td>${Math.round(v.progress / v.total)}%</td><td>${Object.entries(v.statuses)
          .map(([s, n]) => `${esc(s)} (${n})`)
          .join(", ")}</td></tr>`
    )
    .join("");

  const deptRows = Object.entries(byDept)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([d, n]) => `<tr><td>${esc(d)}</td><td>${n}</td><td>${esc(repFormatDateTime(window.__departmentUpdatedMap[d]))}</td></tr>`)
    .join("");

  const details = filtered
    .map(x => {
      const prog = Math.max(0, Math.min(100, Number(x.progress) || 0));
      return `<tr>
        <td style="white-space:nowrap;">${esc(x.activity_id || "-")}</td>
        <td><b>${esc(x.title || "-")}</b></td>
        <td style="min-width:180px;">${esc(x.description || "-")}</td>
        <td>${esc(x.activity_type || "-")}</td>
        <td>${esc(x.department || "-")}</td>
        <td>${esc(x.priority || "-")}</td>
        <td style="white-space:nowrap;">${esc(repPersonName(x.created_by))}</td>
        <td style="white-space:nowrap;">${esc(repPersonName(x.assigned_by))}</td>
        <td style="white-space:nowrap;">${esc(repPersonName(x.assigned_to))}</td>
        <td style="white-space:nowrap;">${esc(repFormatDateTime(x.created_at))}</td>
        <td style="white-space:nowrap;">${esc(repFormatDateTime(x.planned_start))}</td>
        <td style="white-space:nowrap;">${esc(repFormatDateTime(x.actual_start))}</td>
        <td style="white-space:nowrap;">${esc(repFormatDateTime(x.target_completion))}</td>
        <td style="white-space:nowrap;">${esc(repFormatDateTime(x.actual_completion))}</td>
        <td style="white-space:nowrap;">${esc(repFormatDateTime(x.updated_at || x.created_at))}</td>
        <td>${Number(x.planned_hours || 0)}</td>
        <td>${esc(x.dependencies || "-")}</td>
        <td style="min-width:160px;">${esc(x.instructions || "-")}</td>
        <td style="white-space:nowrap;">${esc(x.status || "Not Started")}</td>
        <td>${prog}%</td>
        <td style="min-width:160px;">${esc(x.action_taken || "-")}</td>
        <td style="min-width:160px;">${esc(x.remarks || "-")}</td>
      </tr>`;
    })
    .join("");

  const chartMax = Math.max(1, ...Object.values(statusCounts));
  const statusVisual = Object.entries(statusCounts).map(([name,count]) => `<div class="rep-bar-row"><span>${esc(name)}</span><div class="rep-bar"><i style="width:${Math.round(count/chartMax*100)}%"></i></div><b>${count}</b></div>`).join("");
  el("activitySummaryResults").innerHTML = `<div class="grid">
    <div class="card"><div class="muted">📌 Filtered Activities</div><div class="kpi">${total}</div></div>
    <div class="card"><div class="muted">📈 Average Progress</div><div class="kpi">${avg}%</div></div>${cards}</div>

    <div class="card"><h3>📊 Status Distribution</h3>${statusVisual || '<div class="muted">No data to visualize.</div>'}</div>
    <div class="card tablewrap"><h3>🏷️ Activity Type-wise Status &amp; Progress</h3>
      <table><thead><tr><th>Type</th><th>Total</th><th>Average Progress</th><th>Status-wise Count</th></tr></thead>
      <tbody>${typeRows || '<tr><td colspan="4">No matching activities</td></tr>'}</tbody></table>
    </div>

    <div class="card tablewrap"><h3>🏢 Department-wise Activity Count</h3>
      <table><thead><tr><th>Department</th><th>Total Activities</th><th>Department Updated Date</th></tr></thead>
      <tbody>${deptRows || '<tr><td colspan="3">No matching activities</td></tr>'}</tbody></table>
    </div>

    <div class="card tablewrap">
      <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
        <h3 style="margin:0;">📋 Filtered Activity Details (Complete Record)</h3>
        <button type="button" class="primary" onclick="exportFilteredSummaryExcel()">⬇️ Export Excel</button>
      </div>
      <div style="width:100%;overflow-x:auto;">
        <table id="tblSummaryDetails">
          <thead>
            <tr>
              <th>Activity ID</th>
              <th>Activity Title</th>
              <th>Description</th>
              <th>Type</th>
              <th>Department</th>
              <th>Priority</th>
              <th>Created By</th>
              <th>Assigned By</th>
              <th>Assigned To</th>
              <th>Created Date</th>
              <th>Planned Start</th>
              <th>Actual Start</th>
              <th>Target Completion</th>
              <th>Actual Completion</th>
              <th>Last Updated</th>
              <th>Planned Hours</th>
              <th>Dependencies</th>
              <th>Instructions</th>
              <th>Status</th>
              <th>Progress</th>
              <th>Action Taken</th>
              <th>Remarks</th>
            </tr>
          </thead>
          <tbody>${details || '<tr><td colspan="22">No matching activities</td></tr>'}</tbody>
        </table>
      </div>
    </div>`;
}
/* reports.js (Section 4 of 4) */

function exportFilteredSummaryExcel() {
  const tbl = el("tblSummaryDetails");
  const rows = window.__activitySummaryFiltered || [];
  if (!tbl || !rows.length) {
    alert("No filtered activities available to export.");
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
    <head><meta charset="UTF-8">
    <style>
      table { border-collapse: collapse; font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
      th { background: #1e293b; color: #ffffff; font-weight: bold; border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
      td { border: 1px solid #cbd5e1; padding: 7px 8px; vertical-align: top; mso-number-format: "\\@"; }
      tr:nth-child(even) td { background: #f8fafc; }
    </style>
    </head>
    <body>
      <h3>Filtered Activity Summary Report (${today})</h3>
      ${tbl.outerHTML}
    </body>
  </html>`;

  const blob = new Blob(["\uFEFF" + html], {
    type: "application/vnd.ms-excel;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Filtered_Activity_Summary_${today}.xls`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function resetActivitySummaryFilters() {
  ["sum_type", "sum_status", "sum_priority", "sum_department", "sum_assignee", "sum_from", "sum_to"].forEach(id => {
    if (el(id)) el(id).value = "";
  });
  applyActivitySummaryFilters();
}


/* Live, filter-aware management presentation mode */
window.toggleSummaryPresentation = function(){
  const root=el("reports"); if(!root)return;
  const active=root.classList.toggle("report-presentation");
  const btn=root.querySelector(".report-heading button");
  if(btn)btn.textContent=active?"🖥️ Exit Presentation":"📺 Presentation View";
  root.querySelector(".report-note")?.classList.toggle("hidden",active);
  root.querySelectorAll(".report-presentation-hide").forEach(x=>x.classList.toggle("hidden",active));
};
(function reportPresentationStyles(){
 if(document.getElementById("reportPresentationStyles"))return;
 const st=document.createElement("style");st.id="reportPresentationStyles";st.textContent=`
 #reports .report-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
 #reports .card{border:1px solid #cbd5e1;border-radius:14px;box-shadow:0 5px 16px #0f172a12}
 #reports table{border-collapse:collapse;width:100%}#reports th{background:#1e3a8a;color:#fff;border:1px solid #94a3b8;padding:9px}#reports td{border:1px solid #cbd5e1;padding:8px}#reports tbody tr:nth-child(even){background:#eff6ff}
 #reports.report-presentation{position:fixed;inset:0;z-index:9998;overflow:auto;background:linear-gradient(135deg,#eef6ff,#fff 55%,#ecfdf5);padding:24px;box-sizing:border-box}
 #reports.report-presentation .report-heading h2{font-size:clamp(24px,3vw,40px);color:#12356b}
 #reports.report-presentation .card{box-shadow:0 8px 25px #1e3a8a18;border:1px solid #9db9df}
 #reports.report-presentation .grid{gap:18px}
 `;document.head.appendChild(st);
})();
