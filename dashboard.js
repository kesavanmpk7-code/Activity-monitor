async function renderDashboard() {
  const { data, error } = await db.from("activities").select("*");
  if (error) {
    el("dashboard").innerHTML = `<div class="card">${esc(error.message)}</div>`;
    return;
  }
  const rows = data || [];
  const count = (fn) => rows.filter(fn).length;
  const now = new Date();
  const overdue = count(
    (x) =>
      x.target_completion &&
      new Date(x.target_completion) < now &&
      !["Closed/Approved", "Completed – Awaiting Review"].includes(x.status)
  );
  const byType = {};
  rows.forEach((x) => {
    const k = x.activity_type || "Uncategorized";
    byType[k] = (byType[k] || 0) + 1;
  });
  const typeCards = Object.entries(byType)
    .map(
      ([k, v]) =>
        `<div class="card"><div class="muted">${esc(k)}</div><div class="kpi">${v}</div></div>`
    )
    .join("");

  el("dashboard").innerHTML = `<h2>Dashboard</h2>
  <div class="grid">
    <div class="card"><div class="muted">Total Activities</div><div class="kpi">${rows.length}</div></div>
    <div class="card"><div class="muted">Not Started</div><div class="kpi">${count((x) => x.status === "Not Started")}</div></div>
    <div class="card"><div class="muted">In Progress</div><div class="kpi">${count((x) => x.status === "In Progress")}</div></div>
    <div class="card"><div class="muted">Overdue</div><div class="kpi danger">${overdue}</div></div>
    <div class="card"><div class="muted">Awaiting Review</div><div class="kpi warning">${count((x) => x.status === "Completed – Awaiting Review")}</div></div>
    <div class="card"><div class="muted">Closed / Approved</div><div class="kpi">${count((x) => x.status === "Closed/Approved")}</div></div>
  </div>
  ${typeCards ? `<h3>Category-wise Summary</h3><div class="grid">${typeCards}</div>` : ""}
  <div class="card"><h3>Quick Actions</h3><div class="row">
    <button class="primary" onclick="loadPage('own');newOwnActivity()">+ New Activity</button>
    <button onclick="loadPage('assign')">Assign Work</button>
    <button onclick="loadPage('settings')">Master Settings</button>
  </div></div>`;
}
