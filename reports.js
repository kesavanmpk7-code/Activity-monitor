window._reportRows = [];
window._reportUserMap = {};

async function renderReports() {
  const [{ data, error }, { data: profs }] = await Promise.all([
    db
      .from("activities")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
      .or(`assigned_to.eq.${currentUser.id},created_by.eq.${currentUser.id}`)
      .order("created_at", { ascending: false }),
    currentProfile?.organization_id
      ? db
          .from("profiles")
          .select("id,full_name,login_id,email,department")
          .eq("organization_id", currentProfile.organization_id)
      : Promise.resolve({ data: [] })
  ]);

  if (error) {
    el("reports").innerHTML = `<div class="card">âš ï¸ ${esc(error.message)}</div>`;
    return;
  }

  window._reportUserMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  window._reportRows = (data || []).map((r) => {
    const isOwn = r.assigned_by === currentUser.id && r.assigned_to === currentUser.id;
    const assigner = window._reportUserMap[r.assigned_by];
    const assignerPlain = isOwn
      ? "Own"
      : `${assigner?.full_name || assigner?.login_id || "Other"}${
          assigner?.department || r.department ? ` (${assigner?.department || r.department})` : ""
        }`;
    const assignerDisplay = isOwn
      ? "ðŸ™‹ Own"
      : `ðŸ‘¤ ${esc(assigner?.full_name || assigner?.login_id || "Other")}${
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
    "Completed â€“ Awaiting Review",
    "Closed/Approved"
  ];

  el("reports").innerHTML = `<h2>ðŸ“ˆ Summary Report (Own & Assigned by Others)</h2>
  <div id="reportKpis" class="grid"></div>
  <div class="card tablewrap">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
      <h3 style="margin:0;">ðŸ“Š Activity Summary</h3>
      <div class="row">
        <button onclick="resetReportFilters()">ðŸ”„ Reset Filters</button>
        <button onclick="exportReportCSV()">ðŸ“¥ Export CSV</button>
      </div>
    </div>
    <table id="summaryReportTable">
      <thead>
        <tr>
          <th onclick="sortDynamicTable('summaryReportTable',0)" style="cursor:pointer;">S.No â‡…</th>
          <th onclick="sortDynamicTable('summaryReportTable',1)" style="cursor:pointer;">ðŸ“… Initial Date â‡…</th>
          <th onclick="sortDynamicTable('summaryReportTable',2)" style="cursor:pointer;">ðŸ“‚ Category â‡…</th>
          <th onclick="sortDynamicTable('summaryReportTable',3)" style="cursor:pointer;">ðŸ“ Activity â‡…</th>
          <th onclick="sortDynamicTable('summaryReportTable',4)" style="cursor:pointer;">ðŸ‘¤ Assign By â‡…</th>
          <th onclick="sortDynamicTable('summaryReportTable',5)" style="cursor:pointer;">ðŸš¦ Current Status â‡…</th>
        </tr>
        <tr style="background:#f1f5f9;">
          <th>ðŸ”</th>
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
    <div class="card"><div class="muted">ðŸ“‹ Total</div><div class="kpi">${filtered.length}</div></div>
    <div class="card"><div class="muted">ðŸ”´ Not Started</div><div class="kpi">${count("Not Started")}</div></div>
    <div class="card"><div class="muted">ðŸŸ¡ In Progress</div><div class="kpi">${count("In Progress")}</div></div>
    <div class="card"><div class="muted">â¸ï¸ Temp. Hold</div><div class="kpi">${count("On Hold")}</div></div>
    <div class="card"><div class="muted">ðŸŸ¢ Closed / Approved</div><div class="kpi">${count("Closed/Approved")}</div></div>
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
      .join("") || '<tr><td colspan="6">ðŸ“­ No matching activities found</td></tr>';
}

function resetReportFilters() {
  if (el("rf_date")) el("rf_date").value = "";
  if (el("rf_category")) el("rf_category").value = "";
  if (el("rf_activity")) el("rf_activity").value = "";
  if (el("rf_assigner")) el("rf_assigner").value = "";
  if (el("rf_status")) el("rf_status").value = "";
  applyReportFilters();
}

function exportReportCSV() {
  const rows = Array.from(document.querySelectorAll("#reportTableBody tr"));
  if (!rows.length) return;
  const header = '"S.No","Initial Date","Category","Activity","Assign By","Current Status"';
  const body = rows.map((tr) =>
    Array.from(tr.querySelectorAll("td"))
      .map((td) => `"${td.textContent.replace(/\s+/g, " ").trim().replace(/"/g, '""')}"`)
      .join(",")
  );
  const blob = new Blob([[header, ...body].join("\n")], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "summary_report.csv";
  link.click();
}
