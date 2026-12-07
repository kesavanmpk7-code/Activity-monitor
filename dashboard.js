
async function renderDashboard() {
  const dashboard = el("dashboard");

  dashboard.innerHTML = `
    <h2>Dashboard</h2>
    <div class="card">Loading dashboard...</div>
  `;

  // Fetch activities visible to the signed-in user
  const { data: activities, error: activityError } = await db
    .from("activities")
    .select(`
      id,
      activity_id,
      title,
      description,
      status,
      planned_start,
      target_completion,
      progress,
      assigned_to,
      created_by
    `)
    .order("planned_start", { ascending: true });

  if (activityError) {
    dashboard.innerHTML = `
      <h2>Dashboard</h2>
      <div class="card">
        Unable to load activities: ${esc(activityError.message)}
      </div>
    `;
    return;
  }

  // Fetch clarification information
  const { data: clarifications, error: clarificationError } = await db
    .from("activity_clarifications")
    .select("id,status,raised_by,assignee_id");

  if (clarificationError) {
    dashboard.innerHTML = `
      <h2>Dashboard</h2>
      <div class="card">
        Unable to load clarifications: ${esc(clarificationError.message)}
      </div>
    `;
    return;
  }

  const arr = activities || [];
  const clarificationRows = clarifications || [];
  const now = new Date();

  // Dashboard KPI calculations
  const mine = arr.filter(
    x => x.created_by === currentUser.id
  ).length;

  const assigned = arr.filter(
    x => x.assigned_to === currentUser.id
  ).length;

  const byme = arr.filter(
    x =>
      x.created_by === currentUser.id &&
      x.assigned_to !== currentUser.id
  ).length;

  const overdue = arr.filter(
    x =>
      x.target_completion &&
      new Date(x.target_completion) < now &&
      ![
        "Completed – Awaiting Review",
        "Closed/Approved"
      ].includes(x.status)
  ).length;

  const pendingClar = clarificationRows.filter(
    x =>
      x.status === "Open" &&
      x.assignee_id === currentUser.id
  ).length;

  // Calculate Gantt chart date range
  const datedActivities = arr.filter(
    x => x.planned_start && x.target_completion
  );

  const allDates = datedActivities.flatMap(x => [
    new Date(x.planned_start).getTime(),
    new Date(x.target_completion).getTime()
  ]).filter(Number.isFinite);

  let minDate = allDates.length ? Math.min(...allDates) : 0;
  let maxDate = allDates.length ? Math.max(...allDates) : 0;

  // Prevent zero-width date range
  if (minDate === maxDate && allDates.length) {
    maxDate = minDate + 86400000;
  }

  const totalRange = maxDate - minDate || 1;

  // Build Gantt activity rows
  const ganttRows = arr.map(x => {
    const start = x.planned_start
      ? new Date(x.planned_start).getTime()
      : null;

    const end = x.target_completion
      ? new Date(x.target_completion).getTime()
      : null;

    let bar = "";

    if (
      start !== null &&
      end !== null &&
      Number.isFinite(start) &&
      Number.isFinite(end)
    ) {
      const left = Math.max(
        0,
        Math.min(100, ((start - minDate) / totalRange) * 100)
      );

      const right = Math.max(
        0,
        Math.min(100, ((end - minDate) / totalRange) * 100)
      );

      const width = Math.max(1, right - left);

      const progress = Math.max(
        0,
        Math.min(100, Number(x.progress || 0))
      );

      bar = `
        <div style="
          position:relative;
          height:18px;
          background:#e5e7eb;
          border-radius:10px;
          overflow:hidden;
          width:100%;
        ">
          <div style="
            position:absolute;
            left:${left}%;
            width:${width}%;
            height:100%;
            background:#93c5fd;
            border-radius:10px;
            overflow:hidden;
          ">
            <div style="
              width:${progress}%;
              height:100%;
              background:#2563eb;
            "></div>
          </div>
        </div>
      `;
    } else {
      bar = `
        <span class="muted">
          Planned start date not set
        </span>
      `;
    }

    return `
      <tr>
        <td style="white-space:nowrap;">
          ${esc(x.activity_id || "")}
        </td>

        <td style="
          min-width:260px;
          white-space:normal;
          overflow-wrap:anywhere;
        ">
          <div style="font-weight:600;">
            ${esc(x.title || "")}
          </div>

          <div style="
            margin-top:5px;
            color:#64748b;
            font-size:13px;
            white-space:pre-wrap;
            overflow-wrap:anywhere;
          ">
            ${esc(x.description || "No description provided")}
          </div>
        </td>

        <td style="white-space:nowrap;">
          ${x.planned_start ? fmtDate(x.planned_start) : "Not set"}
        </td>

        <td style="white-space:nowrap;">
          ${x.target_completion ? fmtDate(x.target_completion) : "Not set"}
        </td>

        <td style="min-width:180px;">
          ${bar}
        </td>

        <td style="white-space:nowrap;">
          ${Math.max(0, Math.min(100, Number(x.progress || 0)))}%
        </td>

        <td style="white-space:nowrap;">
          ${esc(x.status || "Not Started")}
        </td>
      </tr>
    `;
  }).join("");

  // Display dashboard
  dashboard.innerHTML = `
    <h2>Dashboard</h2>

    <!-- KPI CARDS -->
    <div class="grid">

      <div class="card">
        <div class="muted">My Own Activities</div>
        <div class="kpi">${mine}</div>
      </div>

      <div class="card">
        <div class="muted">Assigned to Me</div>
        <div class="kpi">${assigned}</div>
      </div>

      <div class="card">
        <div class="muted">Assigned by Me</div>
        <div class="kpi">${byme}</div>
      </div>

      <div class="card">
        <div class="muted">Overdue</div>
        <div class="kpi danger">${overdue}</div>
      </div>

      <div class="card">
        <div class="muted">Pending Clarification</div>
        <div class="kpi warning">${pendingClar}</div>
      </div>

    </div>

    <!-- GANTT CHART -->
    <div class="card" style="margin-top:18px;">

      <h3>Activity Gantt Chart / Roadmap</h3>

      <div class="muted" style="margin-bottom:12px;">
        Activity title, description, planned dates and completion progress
      </div>

      <div class="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Activity ID</th>
              <th>Activity / Description</th>
              <th>Planned Start</th>
              <th>Target Completion</th>
              <th>Timeline</th>
              <th>Progress</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            ${
              ganttRows ||
              `<tr>
                <td colspan="7">No activities available.</td>
              </tr>`
            }
          </tbody>
        </table>
      </div>

      <div style="
        margin-top:12px;
        font-size:12px;
        color:#64748b;
      ">
        Blue bar: Planned activity duration.
        Darker blue: Completed progress.
      </div>

    </div>

    <!-- QUICK ACTIONS -->
    <div class="card" style="margin-top:18px;">

      <h3>Quick Actions</h3>

      <div class="row">
        <button class="primary"
          onclick="loadPage('assign')">
          Assign Work
        </button>

        <button class="primary"
          onclick="loadPage('assigned')">
          Assigned to Me
        </button>

        <button class="primary"
          onclick="loadPage('clarifications')">
          Clarifications
        </button>
      </div>

    </div>
  `;
}
