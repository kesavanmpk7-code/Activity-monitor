async function renderReports() {
  const [{ data, error }, { data: profs }] = await Promise.all([
    db
      .from("activities")
      .select("*")
      .or(`assigned_to.eq.${currentUser.id},created_by.eq.${currentUser.id}`)
      .order("created_at", { ascending: false }),
    currentProfile?.organization_id
      ? db.from("profiles").select("id,full_name,email,department").eq("organization_id", currentProfile.organization_id)
      : Promise.resolve({ data: [] })
  ]);

  if (error) {
    el("reports").innerHTML = `<div class="card">⚠️ ${esc(error.message)}</div>`;
    return;
  }

  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  const rows = data || [];
  const count = (s) => rows.filter((x) => x.status === s).length;

  const summaryRows = rows
    .map((r, idx) => {
      const isOwn = r.assigned_by === currentUser.id && r.assigned_to === currentUser.id;
      const assigner = userMap[r.assigned_by];
      const assignerText = isOwn
        ? "🙋 Own"
        : `👤 ${esc(assigner?.full_name || assigner?.email || "Other")}${
            assigner?.department || r.department ? ` (${esc(assigner?.department || r.department)})` : ""
          }`;

      return `<tr>
        <td>${idx + 1}</td>
        <td>${fmtShortDate(r.created_at)}</td>
        <td>${esc(r.activity_type || "-")}</td>
        <td><strong>${esc(r.title)}</strong></td>
        <td>${assignerText}</td>
        <td>${statusBadge(r.status)}</td>
      </tr>`;
    })
    .join("");

  el("reports").innerHTML = `<h2>📈 Summary Report (Own & Assigned by Others)</h2>
  <div class="grid">
    <div class="card"><div class="muted">📋 Total</div><div class="kpi">${rows.length}</div></div>
    <div class="card"><div class="muted">🔴 Not Started</div><div class="kpi">${count("Not Started")}</div></div>
    <div class="card"><div class="muted">🟡 In Progress</div><div class="kpi">${count("In Progress")}</div></div>
    <div class="card"><div class="muted">🔵 Awaiting Review</div><div class="kpi">${count("Completed – Awaiting Review")}</div></div>
    <div class="card"><div class="muted">🟢 Closed / Approved</div><div class="kpi">${count("Closed/Approved")}</div></div>
  </div>
  <div class="card tablewrap">
    <h3>📊 Activity Summary</h3>
    <table>
      <thead><tr>
        <th>S.No</th>
        <th>📅 Initial Date</th>
        <th>📂 Category</th>
        <th>📝 Activity</th>
        <th>👤 Assign By (Own / Department)</th>
        <th>🚦 Current Status</th>
      </tr></thead>
      <tbody>${summaryRows || '<tr><td colspan="6">📭 No activities found</td></tr>'}</tbody>
    </table>
  </div>`;
}

