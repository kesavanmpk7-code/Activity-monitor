async function renderDashboard() {
  const [{ data, error }, { data: profs }] = await Promise.all([
    db.from("activities")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
      .order("target_completion", { ascending: true }),
    db.from("profiles")
      .select("id,full_name,login_id,email,department")
      .eq("organization_id", currentProfile.organization_id)
  ]);

  if (error) {
    el("dashboard").innerHTML = `<div class="card">âš ï¸ ${esc(error.message)}</div>`;
    return;
  }

  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  const rows = data || [];
  const count = (fn) => rows.filter(fn).length;
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);

  const overdue = count(
    (x) =>
      x.target_completion &&
      new Date(x.target_completion) < now &&
      !["Closed/Approved", "Completed â€“ Awaiting Review"].includes(x.status)
  );

  const myRows = rows.filter((x) => x.assigned_to === currentUser.id);
  const todayList = myRows.filter((x) => {
    const targetDay = x.target_completion ? new Date(x.target_completion).toISOString().slice(0, 10) : "";
    const startDay = x.planned_start ? new Date(x.planned_start).toISOString().slice(0, 10) : "";
    return targetDay === todayKey || startDay === todayKey;
  });

  window._ganttRows = rows;
  window._ganttUserMap = userMap;

  el("dashboard").innerHTML = `<h2>ðŸ“Š Dashboard</h2>
    <div class="grid">
      <div class="card"><div class="muted">ðŸ“‹ Total Activities</div><div class="kpi">${rows.length}</div></div>
      <div class="card"><div class="muted">ðŸ”´ Not Started</div><div class="kpi">${count((x) => x.status === "Not Started")}</div></div>
      <div class="card"><div class="muted">ðŸŸ¡ In Progress</div><div class="kpi">${count((x) => x.status === "In Progress")}</div></div>
      <div class="card"><div class="muted">â¸ï¸ Temp. Hold</div><div class="kpi">${count((x) => x.status === "On Hold")}</div></div>
      <div class="card"><div class="muted">ðŸš¨ Overdue</div><div class="kpi danger">${overdue}</div></div>
      <div class="card"><div class="muted">ðŸŸ¢ Closed / Approved</div><div class="kpi">${count((x) => x.status === "Closed/Approved")}</div></div>
    </div>

    <div class="card"><h3>âš¡ Quick Actions</h3><div class="row">
      <button class="primary" onclick="loadPage('own');newOwnActivity()">âž• New Own Activity</button>
      <button onclick="loadPage('assign')">ðŸ“¤ Assign Work</button>
      <button onclick="loadPage('assigned')">ðŸ“¥ Assigned to Me</button>
      <button onclick="loadPage('reports')">ðŸ“ˆ Summary Report</button>
    </div></div>

    <div class="card" id="ganttContainer"></div>

    <div class="card">
      <h3>ðŸ“… My Today's Focus (${fmtShortDate(now)})</h3>
      ${
        todayList.length
          ? `<div class="tablewrap"><table id="todayFocusTable">
              <thead><tr>
                <th>S.No</th>
                <th>ðŸ“‚ Category</th>
                <th>ðŸ“ Activity</th>
                <th>ðŸ’¬ Latest Comment</th>
                <th>âš¡ Action</th>
              </tr></thead>
              <tbody>${todayList
                .map(
                  (r, idx) => `<tr>
                    <td>${idx + 1}</td>
                    <td>${esc(r.activity_type)}</td>
                    <td><strong>${esc(r.title)}</strong> ${statusBadge(r.status)}</td>
                    <td>${esc(r.remarks || "-")}</td>
                    <td><button class="primary" onclick="openUpdate('${r.id}')">âœï¸ Update / Chat</button></td>
                  </tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : `<p class="muted">ðŸŽ‰ No activities due or starting specifically today.</p>`
      }
    </div>`;

  if (typeof renderGanttSection === "function") {
    renderGanttSection();
  }
}
