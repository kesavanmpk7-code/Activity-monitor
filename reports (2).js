/* =========================================================
   STANDARD PLANNER - ACTIVITY REPORTS & SUMMARY
   Filterable organization activity summary with full activity data
   and formatted Excel export (excluding audit history log).
   ========================================================= */

window.__activitySummaryRows = [];
window.__activityFilteredRows = [];
window.__activityPeopleMap = {};

function repUserLabel(userId) {
  if (!userId) return "-";
  return window.__activityPeopleMap[userId] || String(userId);
}

function repFormatDate(value) {
  if (!value) return "-";
  if (typeof fmtDate === "function") {
    const formatted = fmtDate(value);
    if (formatted) return formatted;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "2-digit"
  });
}

function repProgress(value) {
  return Math.max(0, Math.min(100, Number(value) || 0));
}

function repIsOverdue(row) {
  if (!row || !row.target_completion) return false;
  const st = String(row.status || "").toLowerCase();
  if (st.includes("completed") || st.includes("closed") || repProgress(row.progress) >= 100) {
    return false;
  }
  const target = new Date(row.target_completion);
  return !Number.isNaN(target.getTime()) && target < new Date();
}

function repDetailHeaders() {
  return [
    "Activity ID",
    "Activity Title",
    "Description",
    "Activity Type",
    "Department",
    "Priority",
    "Created By",
    "Assigned By",
    "Assigned To",
    "Created Date",
    "Planned Start",
    "Actual Start",
    "Target Completion",
    "Actual Completion",
    "Planned Hours",
    "Dependencies",
    "Instructions",
    "Status",
    "Progress (%)",
    "Action Taken",
    "Remarks"
  ];
}

function repBuildDetailCells(x, forExcel = false) {
  const overdue = repIsOverdue(x);
  const progress = repProgress(x);
  const targetText = repFormatDate(x.target_completion) + (overdue ? " (Overdue)" : "");
  const values = [
    x.activity_id || "",
    x.title || "",
    x.description || "-",
    x.activity_type || "-",
    x.department || "-",
    x.priority || "-",
    repUserLabel(x.created_by),
    repUserLabel(x.assigned_by),
    repUserLabel(x.assigned_to),
    repFormatDate(x.created_at),
    repFormatDate(x.planned_start),
    repFormatDate(x.actual_start),
    targetText,
    repFormatDate(x.actual_completion),
    x.planned_hours != null ? String(x.planned_hours) : "0",
    x.dependencies || "-",
    x.instructions || "-",
    x.status || "Not Started",
    `${progress}%`,
    x.action_taken || "-",
    x.remarks || "-"
  ];

  return values.map((val, idx) => {
    const safeVal = esc(String(val));
    if (forExcel) {
      let extraStyle = "";
      if (idx === 1) extraStyle = "font-weight:bold;";
      if (idx === 12 && overdue) extraStyle = "color:#dc2626;font-weight:bold;";
      if (idx === 17) {
        const stLower = String(val).toLowerCase();
        if (stLower.includes("completed") || stLower.includes("closed")) {
          extraStyle = "color:#16803c;font-weight:bold;background:#dcfce7;";
        } else if (stLower.includes("progress")) {
          extraStyle = "color:#1d4ed8;font-weight:bold;background:#dbeafe;";
        }
      }
      return `<td style="border:1px solid #cbd5e1;padding:6px 8px;vertical-align:top;mso-number-format:\\@;${extraStyle}">${safeVal}</td>`;
    }

    if (idx === 1) {
      return `<td><b>${safeVal}</b></td>`;
    }
    if (idx === 2 || idx === 16 || idx === 19 || idx === 20) {
      return `<td style="min-width:160px;max-width:260px;white-space:normal">${safeVal}</td>`;
    }
    if (idx === 12 && overdue) {
      return `<td style="white-space:nowrap">${esc(repFormatDate(x.target_completion))} <span class="danger">Overdue</span></td>`;
    }
    if (idx === 17) {
      return `<td style="white-space:nowrap"><span class="badge">${safeVal}</span></td>`;
    }
    if (idx === 18) {
      return `<td style="white-space:nowrap"><progress value="${progress}" max="100" style="width:65px"></progress> ${progress}%</td>`;
    }
    return `<td style="white-space:nowrap">${safeVal}</td>`;
  }).join("");
}

async function renderReports() {
  const host = el("reports");
  if (!host) return;

  host.innerHTML = `<h2>Activity Reports &amp; Summary</h2>
    <div class="card"><b>Default view:</b> Only activities I created, assigned, or am assigned to are included by default. Other users' activities are excluded.</div>
    <div class="card">
      <div class="formgrid">
        <div class="field"><label>Activity Type</label><select id="sum_type" onchange="applyActivitySummaryFilters()"><option value="">All Types</option></select></div>
        <div class="field"><label>Status</label><select id="sum_status" onchange="applyActivitySummaryFilters()"><option value="">All Statuses</option></select></div>
        <div class="field"><label>Priority</label><select id="sum_priority" onchange="applyActivitySummaryFilters()"><option value="">All Priorities</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select></div>
        <div class="field"><label>Department</label><input id="sum_department" placeholder="Department" oninput="applyActivitySummaryFilters()"></div>
        <div class="field"><label>Assigned User</label><select id="sum_assignee" onchange="applyActivitySummaryFilters()"><option value="">All Users</option></select></div>
        <div class="field"><label>Target From</label><input id="sum_from" type="date" onchange="applyActivitySummaryFilters()"></div>
        <div class="field"><label>Target To</label><input id="sum_to" type="date" onchange="applyActivitySummaryFilters()"></div>
      </div>
      <div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap">
        <button type="button" onclick="resetActivitySummaryFilters()">Clear Filters</button>
        <button type="button" onclick="renderReports()">Refresh</button>
      </div>
    </div>
    <div id="activitySummaryResults"><div class="card">Loading summary report...</div></div>`;

  const [{ data, error }, { data: people, error: peopleError }] = await Promise.all([
    db.from("activities")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
      .order("target_completion", { ascending: true }),
    db.from("profiles")
      .select("id,full_name,login_id")
      .eq("organization_id", currentProfile.organization_id)
      .order("full_name", { ascending: true })
  ]);

  if (error) {
    el("activitySummaryResults").innerHTML = `<div class="card">${esc(error.message)}</div>`;
    return;
  }

  window.__activityPeopleMap = {};
  if (!peopleError && Array.isArray(people)) {
    people.forEach(p => {
      const label = p.full_name
        ? (p.login_id ? `${p.full_name} (${p.login_id})` : p.full_name)
        : (p.login_id || p.id);
      window.__activityPeopleMap[p.id] = label;
    });
  }

  window.__activitySummaryRows = (data || []).filter(row =>
    typeof activityVisibleToCurrentUser === "function"
      ? activityVisibleToCurrentUser(row)
      : (row.created_by === currentUser?.id || row.assigned_by === currentUser?.id || row.assigned_to === currentUser?.id)
  );

  const types = [...new Set(window.__activitySummaryRows.map(x => x.activity_type).filter(Boolean))].sort();
  const statuses = [...new Set(window.__activitySummaryRows.map(x => x.status).filter(Boolean))].sort();

  types.forEach(x => el("sum_type").insertAdjacentHTML("beforeend", `<option value="${esc(x)}">${esc(x)}</option>`));
  statuses.forEach(x => el("sum_status").insertAdjacentHTML("beforeend", `<option value="${esc(x)}">${esc(x)}</option>`));

  if (!peopleError && Array.isArray(people)) {
    people.forEach(p => {
      el("sum_assignee").insertAdjacentHTML(
        "beforeend",
        `<option value="${esc(p.id)}">${esc(p.full_name || p.login_id || p.id)}</option>`
      );
    });
  }

  applyActivitySummaryFilters();
}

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
    return (!type || x.activity_type === type) &&
      (!status || x.status === status) &&
      (!priority || x.priority === priority) &&
      (!dept || String(x.department || "").toLowerCase().includes(dept)) &&
      (!assignee || x.assigned_to === assignee) &&
      (!from || (day && day >= from)) &&
      (!to || (day && day <= to));
  });

  window.__activityFilteredRows = filtered;

  const total = filtered.length;
  const avg = total
    ? Math.round(filtered.reduce((n, x) => n + repProgress(x.progress), 0) / total)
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
    byType[t].progress += repProgress(x.progress);
    byType[t].statuses[st] = (byType[t].statuses[st] || 0) + 1;

    const d = x.department || "Unspecified";
    byDept[d] = (byDept[d] || 0) + 1;
  });

  const cards = Object.entries(statusCounts)
    .map(([s, n]) => `<div class="card"><div class="muted">${esc(s)}</div><div class="kpi">${n}</div></div>`)
    .join("");

  const typeRows = Object.entries(byType)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([t, v]) => `<tr><td>${esc(t)}</td><td>${v.total}</td><td>${Math.round(v.progress / v.total)}%</td><td>${Object.entries(v.statuses).map(([s, n]) => `${esc(s)} (${n})`).join(", ")}</td></tr>`)
    .join("");

  const deptRows = Object.entries(byDept)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([d, n]) => `<tr><td>${esc(d)}</td><td>${n}</td></tr>`)
    .join("");

  const headersHtml = repDetailHeaders()
    .map(h => `<th style="white-space:nowrap">${esc(h)}</th>`)
    .join("");

  const details = filtered
    .map(x => `<tr>${repBuildDetailCells(x, false)}</tr>`)
    .join("");

  el("activitySummaryResults").innerHTML = `
    <div class="grid">
      <div class="card"><div class="muted">Filtered Activities</div><div class="kpi">${total}</div></div>
      <div class="card"><div class="muted">Average Progress</div><div class="kpi">${avg}%</div></div>
      ${cards}
    </div>

    <div class="card tablewrap">
      <h3>Activity Type-wise Status &amp; Progress</h3>
      <div style="overflow-x:auto">
        <table>
          <thead><tr><th>Type</th><th>Total</th><th>Average Progress</th><th>Status-wise Count</th></tr></thead>
          <tbody>${typeRows || '<tr><td colspan="4">No matching activities</td></tr>'}</tbody>
        </table>
      </div>
    </div>

    <div class="card tablewrap">
      <h3>Department-wise Activity Count</h3>
      <div style="overflow-x:auto">
        <table>
          <thead><tr><th>Department</th><th>Total Activities</th></tr></thead>
          <tbody>${deptRows || '<tr><td colspan="2">No matching activities</td></tr>'}</tbody>
        </table>
      </div>
    </div>

    <div class="card tablewrap">
      <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px">
        <h3 style="margin:0">Filtered Activity Details (${total})</h3>
        <button type="button" class="primary" onclick="exportFilteredSummaryExcel()">&#11015; Export Excel</button>
      </div>
      <div style="overflow-x:auto;width:100%">
        <table>
          <thead><tr>${headersHtml}</tr></thead>
          <tbody>${details || `<tr><td colspan="${repDetailHeaders().length}">No matching activities</td></tr>`}</tbody>
        </table>
      </div>
    </div>`;
}

function exportFilteredSummaryExcel() {
  const rows = window.__activityFilteredRows || [];
  if (!rows.length) {
    if (typeof toast === "function") {
      toast("No filtered activities available to export.");
    } else {
      alert("No filtered activities available to export.");
    }
    return;
  }

  const headers = repDetailHeaders();
  const headerHtml = headers
    .map(h => `<th style="background:#1e3a8a;color:#ffffff;font-weight:bold;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;white-space:nowrap;">${esc(h)}</th>`)
    .join("");

  const bodyHtml = rows
    .map((row, idx) => {
      const bg = idx % 2 === 1 ? "background:#f8fafc;" : "background:#ffffff;";
      return `<tr style="${bg}">${repBuildDetailCells(row, true)}</tr>`;
    })
    .join("");

  const todayStamp = new Date().toISOString().slice(0, 10);
  const orgTitle = currentProfile?.organizations?.name || "Standard Planner";

  const excelHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="UTF-8">
      <!--[if gte mso 9]>
      <xml>
        <x:ExcelWorkbook>
          <x:ExcelWorksheets>
            <x:ExcelWorksheet>
              <x:Name>Filtered Activities</x:Name>
              <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
            </x:ExcelWorksheet>
          </x:ExcelWorksheets>
        </x:ExcelWorkbook>
      </xml>
      <![endif]-->
    </head>
    <body>
      <table style="border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt;">
        <tr>
          <td colspan="${headers.length}" style="font-size:14pt;font-weight:bold;padding:8px 4px;">
            ${esc(orgTitle)} - Filtered Activity Summary Details (${todayStamp})
          </td>
        </tr>
        <tr>${headerHtml}</tr>
        ${bodyHtml}
      </table>
    </body>
    </html>`;

  const blob = new Blob(["\uFEFF", excelHtml], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Filtered_Activity_Details_${todayStamp}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function resetActivitySummaryFilters() {
  ["sum_type", "sum_status", "sum_priority", "sum_department", "sum_assignee", "sum_from", "sum_to"].forEach(id => {
    if (el(id)) el(id).value = "";
  });
  applyActivitySummaryFilters();
}
