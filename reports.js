window._reportRows = [];
window._reportUserMap = {};

async function renderReports() {
  const [{ data, error }, { data: profs }] = await Promise.all([
    db
      .from("activities")
      .select("*")
      .or(`assigned_to.eq.${currentUser.id},created_by.eq.${currentUser.id}`)
      .order("created_at", { ascending: false }),
    currentProfile?.organization_id
      ? db
          .from("profiles")
          .select("id,full_name,email,department")
          .eq("organization_id", currentProfile.organization_id)
      : Promise.resolve({ data: [] })
  ]);

  if (error) {
    el("reports").innerHTML = `<div class="card">⚠️ ${esc(error.message)}</div>`;
    return;
  }

  window._reportUserMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  window._reportRows = (data || []).map((r) => {
    const isOwn = r.assigned_by === currentUser.id && r.assigned_to === currentUser.id;
    const assigner = window._reportUserMap[r.assigned_by];
    const assignerPlain = isOwn
      ? "Own"
      : `${assigner?.full_name || assigner?.email || "Other"}${
          assigner?.department || r.department ? ` (${assigner?.department || r.department})` : ""
        }`;
    const assignerDisplay = isOwn
      ? "🙋 Own"
      : `👤 ${esc(assigner?.full_name || assigner?.email || "Other")}${
          assigner?.department || r.department ? ` (${esc(assigner?.department || r.department)})` : ""
        }`;
    const initDateISO = r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : "";

    return {
      ...r,
      _initDateISO: initDateISO,
      _assignerPlain: assignerPlain,
      _assignerDisplay: assignerDisplay
    };
  });

  const categories = [...new Set(window._reportRows.map((r) => r.activity_type).filter(Boolean))].sort();
  const assigners = [...new Set(window._reportRows.map((r) => r._assignerPlain).filter(Boolean))].sort();
  const statuses = [
    "Not Started",
    "Acknowledged",
    "In Progress",
    "On Hold",
    "Completed – Awaiting Review",
    "Closed/Approved"
  ];

  el("reports").innerHTML = `<h2>📈 Summary Report (Own & Assigned by Others)</h2>
  <div id="reportKpis" class="grid"></div>
  <div class="card tablewrap">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
      <h3 style="margin:0;">📊 Activity Summary</h3>
      <button onclick="resetReportFilters()">🔄 Reset Filters</button>
    </div>
    <table>
      <thead>
        <tr>
          <th>S.No</th>
          <th>📅 Initial Date</th>
          <th>📂 Category</th>
          <th>📝 Activity</th>
          <th>👤 Assign By (Own / Department)</th>
          <th>🚦 Current Status</th>
        </tr>
        <tr style="background:#f1f5f9;">
          <th>🔍</th>
          <th><input id="rf_date" type="date" onchange="applyReportFilters()" title="Filter by Initial Date"></th>
          <th>
            <select id="rf_category" onchange="applyReportFilters()">
              <option value="">All Categories</option>
              ${categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
            </select>
          </th>
          <th><input id="rf_activity" type="text" oninput="applyReportFilters()" placeholder="Search activity..."></th>
          <th>
            <select id="rf_assigner" onchange="applyReportFilters()">
              <option value="">All Assigners / Own</option>
              ${assigners.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join("")}
            </select>
          </th>
          <th>
            <select id="rf_status" onchange="applyReportFilters()">
              <option value="">All Statuses</option>
              ${statuses.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}
            </select>
          </th>
        </tr>
      </thead>
      <tbody id="reportTableBody"></tbody>
    </table>
  </div>`;

  applyReportFilters();
}

function applyReportFilters() {
  const fDate = el("rf_date")?.value || "";
  const fCat = el("rf_category")?.value || "";
  const fAct = (el("rf_activity")?.value || "").trim().toLowerCase();
  const fAssign = el("rf_assigner")?.value || "";
  const fStatus = el("rf_status")?.value || "";

  const filtered = (window._reportRows || []).filter((r) => {
    if (fDate && r._initDateISO !== fDate) return false;
    if (fCat && (r.activity_type || "") !== fCat) return false;
    if (fAct && !(r.title || "").toLowerCase().includes(fAct)) return false;
    if (fAssign && r._assignerPlain !== fAssign) return false;
    if (fStatus && (r.status || "") !== fStatus) return false;
    return true;
  });

  const count = (s) => filtered.filter((x) => x.status === s).length;
  el("reportKpis").innerHTML = `
    <div class="card"><div class="muted">📋 Total</div><div class="kpi">${filtered.length}</div></div>
    <div class="card"><div class="muted">🔴 Not Started</div><div class="kpi">${count("Not Started")}</div></div>
    <div class="card"><div class="muted">🟡 In Progress</div><div class="kpi">${count("In Progress")}</div></div>
    <div class="card"><div class="muted">🔵 Awaiting Review</div><div class="kpi">${count("Completed – Awaiting Review")}</div></div>
    <div class="card"><div class="muted">🟢 Closed / Approved</div><div class="kpi">${count("Closed/Approved")}</div></div>
  `;

  el("reportTableBody").innerHTML =
    filtered
      .map(
        (r, idx) => `<tr>
          <td>${idx + 1}</td>
          <td>${fmtShortDate(r.created_at)}</td>
          <td>${esc(r.activity_type || "-")}</td>
          <td><strong>${esc(r.title)}</strong></td>
          <td>${r._assignerDisplay}</td>
          <td>${statusBadge(r.status)}</td>
        </tr>`
      )
      .join("") || '<tr><td colspan="6">📭 No matching activities found</td></tr>';
}

function resetReportFilters() {
  if (el("rf_date")) el("rf_date").value = "";
  if (el("rf_category")) el("rf_category").value = "";
  if (el("rf_activity")) el("rf_activity").value = "";
  if (el("rf_assigner")) el("rf_assigner").value = "";
  if (el("rf_status")) el("rf_status").value = "";
  applyReportFilters();
}
