async function renderDashboard() {
  const [{ data, error }, { data: profs }] = await Promise.all([
    db.from("activities").select("*").order("target_completion", { ascending: true }),
    currentProfile?.organization_id
      ? db.from("profiles").select("id,full_name,email,department").eq("organization_id", currentProfile.organization_id)
      : Promise.resolve({ data: [] })
  ]);

  if (error) {
    el("dashboard").innerHTML = `<div class="card">⚠️ ${esc(error.message)}</div>`;
    return;
  }

  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  const rows = data || [];
  const count = (fn) => rows.filter(fn).length;
  const now = new Date();

  const todayKey = now.toISOString().slice(0, 10);
  const tmrw = new Date(now);
  tmrw.setDate(tmrw.getDate() + 1);
  const tomorrowKey = tmrw.toISOString().slice(0, 10);

  const overdue = count(
    (x) =>
      x.target_completion &&
      new Date(x.target_completion) < now &&
      !["Closed/Approved", "Completed – Awaiting Review"].includes(x.status)
  );

  const myRows = rows.filter((x) => x.assigned_to === currentUser.id);
  const todayList = myRows.filter((x) => {
    const targetDay = x.target_completion ? new Date(x.target_completion).toISOString().slice(0, 10) : "";
    const startDay = x.planned_start ? new Date(x.planned_start).toISOString().slice(0, 10) : "";
    return targetDay === todayKey || startDay === todayKey;
  });
  const tomorrowList = myRows.filter((x) => {
    const targetDay = x.target_completion ? new Date(x.target_completion).toISOString().slice(0, 10) : "";
    const startDay = x.planned_start ? new Date(x.planned_start).toISOString().slice(0, 10) : "";
    return targetDay === tomorrowKey || startDay === tomorrowKey;
  });

  const buildScheduleTable = (list, emptyMsg) => {
    if (!list.length) return `<p class="muted">${emptyMsg}</p>`;
    return `<div class="tablewrap"><table>
      <thead><tr>
        <th>S.No</th>
        <th>📅 Date of Assign</th>
        <th>📂 Category</th>
        <th>📝 Activity</th>
        <th>👤 Assigned By</th>
        <th>💬 Remarks by Me for Update</th>
        <th>⚡ Action</th>
      </tr></thead>
      <tbody>${list
        .map((r, idx) => {
          const assigner = userMap[r.assigned_by];
          const assignerLabel =
            r.assigned_by === currentUser.id
              ? "🙋 Own"
              : esc(assigner?.full_name || assigner?.email || "Manager");
          return `<tr>
            <td>${idx + 1}</td>
            <td>${fmtShortDate(r.created_at)}</td>
            <td>${esc(r.activity_type)}</td>
            <td><strong>${esc(r.title)}</strong><br>${statusBadge(r.status)}</td>
            <td>${assignerLabel}</td>
            <td>${esc(r.remarks || "-")}</td>
            <td><button class="primary" onclick="openUpdate('${r.id}')">✏️ Update</button></td>
          </tr>`;
        })
        .join("")}</tbody>
    </table></div>`;
  };

  el("dashboard").innerHTML = `<h2>📊 Dashboard</h2>
  <div class="grid">
    <div class="card"><div class="muted">📋 Total Activities</div><div class="kpi">${rows.length}</div></div>
    <div class="card"><div class="muted">🔴 Not Started</div><div class="kpi">${count((x) => x.status === "Not Started")}</div></div>
    <div class="card"><div class="muted">🟡 In Progress</div><div class="kpi">${count((x) => x.status === "In Progress")}</div></div>
    <div class="card"><div class="muted">🚨 Overdue</div><div class="kpi danger">${overdue}</div></div>
    <div class="card"><div class="muted">🔵 Awaiting Review</div><div class="kpi warning">${count((x) => x.status === "Completed – Awaiting Review")}</div></div>
    <div class="card"><div class="muted">🟢 Closed / Approved</div><div class="kpi">${count((x) => x.status === "Closed/Approved")}</div></div>
  </div>

  <div class="card"><h3>⚡ Quick Actions</h3><div class="row">
    <button class="primary" onclick="loadPage('own');newOwnActivity()">➕ New Activity</button>
    <button onclick="loadPage('assign')">📤 Assign Work</button>
    <button onclick="loadPage('assigned')">📥 Assigned to Me</button>
    <button onclick="loadPage('reports')">📈 Summary Report</button>
  </div></div>

  <div class="card">
    <h3>📅 Today's Activities (Planned / To Complete Today — ${fmtShortDate(now)})</h3>
    ${buildScheduleTable(todayList, "🎉 No activities scheduled or due today.")}
  </div>

  <div class="card">
    <h3>🌅 Tomorrow's Activities (Planned / To Complete Tomorrow — ${fmtShortDate(tmrw)})</h3>
    ${buildScheduleTable(tomorrowList, "📭 No activities scheduled or due tomorrow.")}
  </div>`;
}

