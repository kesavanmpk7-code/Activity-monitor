window._reportRows = [];
window._reportUserMap = {};

async function renderReports() {
  const [{ data, error }, { data: profs }] = await Promise.all([
    db
      .from("activities")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
      .order("created_at", { ascending: false }),
    currentProfile?.organization_id
      ? db
          .from("profiles")
          .select("id,full_name,login_id,email,department")
          .eq("organization_id", currentProfile.organization_id)
      : Promise.resolve({ data: [] })
  ]);

  if (error) {
    el("reports").innerHTML = `<div class="card">&#9888;&#65039; ${esc(error.message)}</div>`;
    return;
  }

  window._reportUserMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  window._reportRows = (data || []).map((r) => {
    const isOwn = r.assigned_by === currentUser.id && r.assigned_to === currentUser.id;
    const assigner = window._reportUserMap[r.assigned_by];
    const assignee = window._reportUserMap[r.assigned_to];

    const assignerPlain = isOwn
      ? "Own"
      : `${assigner?.full_name || assigner?.login_id || "Other"}${
          assigner?.department || r.department ? ` (${assigner?.department || r.department})` : ""
        }`;

    const assignerDisplay = isOwn
      ? "&#128587; Own"
      : `&#128100; ${esc(assigner?.full_name || assigner?.login_id || "Other")}${
          assigner?.department || r.department ? ` (${esc(assigner?.department || r.department)})` : ""
        }`;

    const assigneeDisplay =
      r.assigned_to === currentUser.id
        ? "&#128587; Me"
        : `&#128119; ${esc(assignee?.full_name || assignee?.login_id || "-")}`;

    const initDateISO = (r.planned_start || r.created_at)
      ? new Date(r.planned_start || r.created_at).toISOString().slice(0, 10)
      : "";

    return {
      ...r,
      _initDateISO: initDateISO,
      _assignerPlain: assignerPlain,
      _assignerDisplay: assignerDisplay,
      _assigneeDisplay: assigneeDisplay
    };
  });

  const categories = [...new Set(window._reportRows.map((r) => r.activity_type).filter(Boolean))].sort();
  const assigners = [...new Set(window._reportRows.map((r) => r._assignerPlain).filter(Boolean))].sort();
  const statuses = [
    "Not Started",
    "Acknowledged",
    "In Progress",
    "On Hold",
    "Completed - Awaiting Review",
    "Closed/Approved"
  ];

  el("reports").innerHTML = `
    <h2>&#128200; Summary Report (Own &amp; Team Activities)</h2>
    <div id="reportKpis" class="grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;"></div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <h3 style="margin:0;">&#128202; Activity Summary</h3>
        <div class="row" style="gap:8px;">
          <button type="button" onclick="resetReportFilters()">&#128260; Reset Filters</button>
          <button type="button" class="primary" onclick="exportReportCSV()">&#128229; Export CSV</button>
        </div>
      </div>

      <!-- COMPACT DESKTOP-FITTED FILTER BAR -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;margin-bottom:12px;">
        <input id="rf_activity" type="text" oninput="applyReportFilters()" placeholder="&#128269; Search activity..." style="padding:7px 9px;font-size:0.85rem;">
        <input id="rf_date" type="date" onchange="applyReportFilters()" title="Filter by Start Date" style="padding:7px 9px;font-size:0.85rem;">
        <select id="rf_category" onchange="applyReportFilters()" style="padding:7px 9px;font-size:0.85rem;">
          <option value="">All Categories</option>
          ${categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
        </select>
        <select id="rf_assigner" onchange="applyReportFilters()" style="padding:7px 9px;font-size:0.85rem;">
          <option value="">All Assigners / Own</option>
          ${assigners.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join("")}
        </select>
        <select id="rf_status" onchange="applyReportFilters()" style="padding:7px 9px;font-size:0.85rem;">
          <option value="">All Statuses</option>
          ${statuses.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}
        </select>
      </div>

      <!-- DESKTOP-ALIGNED COMPACT TABLE -->
      <div class="tablewrap">
        <table id="summaryReportTable" style="width:100%;font-size:0.84rem;">
          <thead>
            <tr>
              <th onclick="sortDynamicTable('summaryReportTable',0)" style="cursor:pointer;width:48px;padding:8px 6px;"># &#8645;</th>
              <th onclick="sortDynamicTable('summaryReportTable',1)" style="cursor:pointer;width:96px;padding:8px 6px;">&#128197; Start &#8645;</th>
              <th onclick="sortDynamicTable('summaryReportTable',2)" style="cursor:pointer;width:96px;padding:8px 6px;">&#127919; End &#8645;</th>
              <th onclick="sortDynamicTable('summaryReportTable',3)" style="cursor:pointer;width:115px;padding:8px 6px;">&#128194; Category &#8645;</th>
              <th onclick="sortDynamicTable('summaryReportTable',4)" style="cursor:pointer;padding:8px 6px;">&#128221; Activity &amp; Notes &#8645;</th>
              <th style="width:130px;padding:8px 6px;">&#128100; Assign By</th>
              <th style="width:115px;padding:8px 6px;">&#128119; Assignee</th>
              <th style="width:135px;padding:8px 6px;">&#128678; Status</th>
            </tr>
          </thead>
          <tbody id="reportTableBody"></tbody>
        </table>
      </div>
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
    if (fStatus && (r.status || "").replace(/\u2013/g, "-") !== fStatus) return false;
    return true;
  });

  const count = (s) => filtered.filter((x) => (x.status || "").replace(/\u2013/g, "-") === s).length;
  el("reportKpis").innerHTML = `
    <div class="card" style="padding:12px;"><div class="muted">&#128203; Total</div><div class="kpi" style="font-size:1.5rem;">${filtered.length}</div></div>
    <div class="card" style="padding:12px;"><div class="muted">&#128308; Not Started</div><div class="kpi" style="font-size:1.5rem;">${count("Not Started")}</div></div>
    <div class="card" style="padding:12px;"><div class="muted">&#128993; In Progress</div><div class="kpi" style="font-size:1.5rem;">${count("In Progress")}</div></div>
    <div class="card" style="padding:12px;"><div class="muted">&#9208;&#65039; Temp. Hold</div><div class="kpi" style="font-size:1.5rem;">${count("On Hold")}</div></div>
    <div class="card" style="padding:12px;"><div class="muted">&#128309; Review</div><div class="kpi" style="font-size:1.5rem;">${count("Completed - Awaiting Review")}</div></div>
    <div class="card" style="padding:12px;"><div class="muted">&#128994; Closed</div><div class="kpi" style="font-size:1.5rem;">${count("Closed/Approved")}</div></div>
  `;

  el("reportTableBody").innerHTML =
    filtered
      .map(
        (r, idx) => `<tr>
          <td style="padding:8px 6px;">${idx + 1}</td>
          <td style="padding:8px 6px;white-space:nowrap;">${fmtShortDate(r.planned_start || r.created_at)}</td>
          <td style="padding:8px 6px;white-space:nowrap;">${fmtShortDate(r.target_completion)}</td>
          <td style="padding:8px 6px;word-break:break-word;">${esc(r.activity_type || "-")}</td>
          <td style="padding:8px 6px;word-break:break-word;">
            <a href="javascript:void(0)" onclick="openUpdate('${r.id}')" style="color:#0f172a;text-decoration:none;font-weight:600;">${esc(r.title)}</a>
            ${r.remarks ? `<div class="small" style="margin-top:2px;"><em>${esc(r.remarks)}</em></div>` : ""}
          </td>
          <td style="padding:8px 6px;word-break:break-word;">${r._assignerDisplay}</td>
          <td style="padding:8px 6px;word-break:break-word;">${r._assigneeDisplay}</td>
          <td style="padding:8px 6px;">${statusBadge(r.status)}</td>
        </tr>`
      )
      .join("") || '<tr><td colspan="8" style="padding:12px;">&#128237; No matching activities found</td></tr>';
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
  const tbody = el("reportTableBody");
  if (!tbody) return;
  const headers = ["S.No", "Start Date", "End Date", "Category", "Activity", "Assign By", "Assigned To", "Status"];
  const rows = Array.from(tbody.querySelectorAll("tr")).map((tr) =>
    Array.from(tr.querySelectorAll("td"))
      .map((td) => `"${td.textContent.replace(/\s+/g, " ").trim().replace(/"/g, '""')}"`)
      .join(",")
  );
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "activity_summary_report.csv";
  link.click();
}
