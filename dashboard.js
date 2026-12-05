function isActivityVisibleToUser(r) {
  const isPersonalOwn = r.created_by === r.assigned_to;
  // Hide another user's private "Own" activity
  if (isPersonalOwn && r.created_by !== currentUser.id) {
    return false;
  }

  const myDept = (currentProfile?.department || "").trim().toLowerCase();
  const actDept = (r.department || "").trim().toLowerCase();

  return (
    r.created_by === currentUser.id ||
    r.assigned_by === currentUser.id ||
    r.assigned_to === currentUser.id ||
    (myDept && actDept === myDept) ||
    actDept === "common" ||
    actDept === "all"
  );
}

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
    el("dashboard").innerHTML = `<div class="card">&#9888;&#65039; ${esc(error.message)}</div>`;
    return;
  }

  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  const rows = (data || []).filter(isActivityVisibleToUser);
  const count = (fn) => rows.filter(fn).length;
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);

  const overdue = count(
    (x) =>
      x.target_completion &&
      new Date(x.target_completion) < now &&
      !["Closed/Approved", "Completed â€“ Awaiting Review", "Completed - Awaiting Review"].includes(x.status)
  );

  const todayList = rows.filter((x) => {
    const targetDay = x.target_completion ? new Date(x.target_completion).toISOString().slice(0, 10) : "";
    const startDay = x.planned_start ? new Date(x.planned_start).toISOString().slice(0, 10) : "";
    return targetDay === todayKey || startDay === todayKey;
  });

  window._ganttRows = rows;
  window._ganttUserMap = userMap;

  el("dashboard").innerHTML = `<h2>&#128202; Dashboard</h2>
    <div class="grid">
      <div class="card"><div class="muted">&#128203; Total Visible</div><div class="kpi">${rows.length}</div></div>
      <div class="card"><div class="muted">&#128308; Not Started</div><div class="kpi">${count((x) => x.status === "Not Started")}</div></div>
      <div class="card"><div class="muted">&#128993; In Progress</div><div class="kpi">${count((x) => x.status === "In Progress")}</div></div>
      <div class="card"><div class="muted">&#9208;&#65039; Temp. Hold</div><div class="kpi">${count((x) => x.status === "On Hold")}</div></div>
      <div class="card"><div class="muted">&#128680; Overdue</div><div class="kpi danger">${overdue}</div></div>
      <div class="card"><div class="muted">&#128994; Closed / Approved</div><div class="kpi">${count((x) => x.status === "Closed/Approved")}</div></div>
    </div>

    <div class="card"><h3>&#9889; Quick Actions</h3><div class="row">
      <button type="button" class="primary" onclick="loadPage('own');newOwnActivity()">&#10133; New Own Activity</button>
      <button type="button" onclick="loadPage('assign')">&#128228; Assign Work</button>
      <button type="button" onclick="loadPage('assigned')">&#128229; Assigned to Me</button>
      <button type="button" onclick="loadPage('reports')">&#128200; Summary Report</button>
    </div></div>

    <div class="card" id="ganttContainer"></div>

    <div class="card">
      <h3>&#128197; Today's Focus (${fmtShortDate(now)})</h3>
      ${
        todayList.length
          ? `<div class="tablewrap"><table id="todayFocusTable">
              <thead><tr>
                <th>S.No</th>
                <th>&#128194; Category</th>
                <th>&#128221; Activity</th>
                <th>&#128172; Latest Comment</th>
                <th>&#9889; Action</th>
              </tr></thead>
              <tbody>${todayList
                .map(
                  (r, idx) => `<tr>
                    <td>${idx + 1}</td>
                    <td>${esc(r.activity_type)}</td>
                    <td><strong>${esc(r.title)}</strong> ${statusBadge(r.status)}</td>
                    <td>${esc(r.remarks || "-")}</td>
                    <td><button type="button" class="primary" onclick="openUpdate('${r.id}')">&#9999;&#65039; Update / Chat</button></td>
                  </tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : `<p class="muted">&#127881; No activities due or starting specifically today.</p>`
      }
    </div>`;

  if (typeof renderGanttSection === "function") {
    renderGanttSection();
  }
}
