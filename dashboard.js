
/* =========================================================
   STANDARD PLANNER - DASHBOARD
   Today's Targets + Pending Gantt + Today's Completed
========================================================= */

function dashboardEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, function (c) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c];
  });
}

function dashboardDate(value) {
  if (!value) return "-";

  const d = new Date(value);
  if (isNaN(d.getTime())) return "-";

  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "2-digit"
  }).replace(/ /g, "-");
}

function dashboardLocalDate(value) {
  if (!value) return "";

  const d = new Date(value);
  if (isNaN(d.getTime())) return "";

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function dashboardToday() {
  return dashboardLocalDate(new Date());
}

function dashboardIsCompleted(activity) {
  const status = String(activity.status || "").toLowerCase().trim();

  return (
    status === "completed" ||
    status === "closed/approved" ||
    status === "completed – awaiting review" ||
    status === "completed - awaiting review" ||
    Number(activity.progress) >= 100
  );
}

function dashboardCompletedDate(activity) {
  return (
    activity.actual_completion ||
    activity.updated_at ||
    activity.created_at
  );
}

function dashboardProgress(activity) {
  if (dashboardIsCompleted(activity)) return 100;

  const p = Number(activity.progress || 0);
  return Math.max(0, Math.min(100, p));
}

/* =========================================================
   MAIN DASHBOARD
========================================================= */

async function renderDashboard() {
  const container = el("dashboard");
  if (!container) return;

  container.innerHTML = `
    <h2>Dashboard</h2>
    <div class="card">Loading dashboard...</div>
  `;

  const userId = currentUser?.id;

  if (!userId) {
    container.innerHTML = `
      <div class="card">User session not available. Please login again.</div>
    `;
    return;
  }

  /* FETCH ACTIVITIES */

  const { data: activities, error: activityError } = await db
    .from("activities")
    .select(`
      id,
      title,
      description,
      status,
      progress,
      created_at,
      updated_at,
      planned_start,
      target_completion,
      actual_completion,
      assigned_to,
      created_by,
      assigned_by,
      priority
    `)
    .order("created_at", { ascending: false });

  if (activityError) {
    container.innerHTML = `
      <h2>Dashboard</h2>
      <div class="card">
        Unable to load activities:
        ${dashboardEscape(activityError.message)}
      </div>
    `;
    return;
  }

  /* FETCH CLARIFICATIONS */

  const { data: clarifications, error: clarificationError } = await db
    .from("activity_clarifications")
    .select("id,status,raised_by,assignee_id");

  const all = activities || [];
  const today = dashboardToday();

  /* KPI CALCULATIONS */

  const mine = all.filter(
    a => a.created_by === userId
  ).length;

  const assigned = all.filter(
    a => a.assigned_to === userId
  ).length;

  const byme = all.filter(
    a => a.created_by === userId &&
         a.assigned_to !== userId
  ).length;

  const overdue = all.filter(a =>
    a.target_completion &&
    dashboardLocalDate(a.target_completion) < today &&
    !dashboardIsCompleted(a)
  ).length;

  const pendingClar = clarificationError
    ? 0
    : (clarifications || []).filter(c =>
        c.status === "Open" &&
        c.assignee_id === userId
      ).length;

  /* USER-RELATED ACTIVITIES */

  const myActivities = all.filter(a =>
    a.created_by === userId ||
    a.assigned_to === userId
  );

  /* TODAY'S TARGET ACTIVITIES */

  const todayTargets = myActivities.filter(a =>
    !dashboardIsCompleted(a) &&
    a.target_completion &&
    dashboardLocalDate(a.target_completion) === today
  );

  /* PENDING ACTIVITIES FOR GANTT */

  const pendingActivities = myActivities.filter(a =>
    !dashboardIsCompleted(a)
  );

  /* TODAY'S COMPLETED ACTIVITIES */

  const completedToday = myActivities.filter(a =>
    dashboardIsCompleted(a) &&
    dashboardLocalDate(dashboardCompletedDate(a)) === today
  );

  /* SORTING */

  todayTargets.sort((a, b) =>
    new Date(a.target_completion) - new Date(b.target_completion)
  );

  pendingActivities.sort((a, b) =>
    new Date(a.target_completion || "9999-12-31") -
    new Date(b.target_completion || "9999-12-31")
  );

  completedToday.sort((a, b) =>
    new Date(dashboardCompletedDate(b)) -
    new Date(dashboardCompletedDate(a))
  );

  /* GANTT BAR DATE RANGE */

  const dateValues = [];

  pendingActivities.forEach(a => {
    if (a.planned_start) dateValues.push(new Date(a.planned_start));
    if (a.target_completion) dateValues.push(new Date(a.target_completion));
  });

  let minDate = new Date(today + "T00:00:00");
  let maxDate = new Date(today + "T00:00:00");

  if (dateValues.length) {
    minDate = new Date(Math.min(...dateValues.map(d => d.getTime())));
    maxDate = new Date(Math.max(...dateValues.map(d => d.getTime())));
  }

  const totalDays = Math.max(
    1,
    Math.ceil((maxDate - minDate) / 86400000) + 1
  );

  function ganttBar(a) {
    const start = a.planned_start
      ? new Date(a.planned_start)
      : new Date(a.created_at);

    const end = a.target_completion
      ? new Date(a.target_completion)
      : start;

    const startDay = Math.max(
      0,
      Math.floor((start - minDate) / 86400000)
    );

    const duration = Math.max(
      1,
      Math.ceil((end - start) / 86400000) + 1
    );

    const left = Math.min(100, startDay / totalDays * 100);
    const width = Math.max(
      1.5,
      Math.min(100 - left, duration / totalDays * 100)
    );

    const progress = dashboardProgress(a);

    return `
      <div style="
        position:relative;
        height:22px;
        background:#e9edf2;
        border-radius:5px;
        overflow:hidden;
        min-width:100px;
      ">
        <div style="
          position:absolute;
          left:${left}%;
          width:${width}%;
          height:100%;
          background:#2563eb;
          border-radius:5px;
          opacity:.85;
        "></div>
        <div style="
          position:absolute;
          left:${left}%;
          width:${width * progress / 100}%;
          height:100%;
          background:#15803d;
          border-radius:5px;
        "></div>
      </div>
    `;
  }

  /* ACTIVITY TABLE ROW */

  function activityRow(a, showGantt) {
    const progress = dashboardProgress(a);

    const status = dashboardEscape(a.status || "Not Started");
    const title = dashboardEscape(a.title || "Untitled Activity");
    const description = dashboardEscape(a.description || "No description provided");

    return `
      <tr>
        <td style="min-width:230px">
          <strong>${title}</strong>
          <div style="
            font-size:12px;
            color:#64748b;
            margin-top:5px;
            white-space:normal;
          ">${description}</div>
        </td>

        <td style="white-space:nowrap">
          ${dashboardDate(a.created_at)}
        </td>

        <td style="white-space:nowrap">
          ${dashboardDate(a.planned_start)}
        </td>

        <td style="white-space:nowrap">
          ${dashboardDate(a.target_completion)}
        </td>

        ${showGantt ? `
          <td style="min-width:150px">
            ${ganttBar(a)}
            <small>${progress}%</small>
          </td>
        ` : ""}

        <td style="white-space:nowrap">
          ${status}
        </td>
      </tr>
    `;
  }

  /* TABLE GENERATOR */

  function activityTable(list, showGantt) {
    if (!list.length) {
      return `
        <div class="card" style="color:#64748b">
          No activities available.
        </div>
      `;
    }

    return `
      <div style="overflow-x:auto">
        <table style="
          width:100%;
          border-collapse:collapse;
          font-size:13px;
        ">
          <thead>
            <tr style="background:#f1f5f9;text-align:left">
              <th style="padding:12px">Activity / Description</th>
              <th style="padding:12px">Created Date</th>
              <th style="padding:12px">Planned Start</th>
              <th style="padding:12px">Target Date</th>
              ${showGantt ? `<th style="padding:12px">Gantt / Progress</th>` : ""}
              <th style="padding:12px">Status</th>
            </tr>
          </thead>

          <tbody>
            ${list.map(a => activityRow(a, showGantt)).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =====================================================
     DISPLAY DASHBOARD
  ===================================================== */

  container.innerHTML = `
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

    <!-- QUICK ACTIONS -->

    <div class="card">
      <h3>Quick Actions</h3>
      <div class="row">
        <button class="primary" onclick="loadPage('assign')">Assign Work</button>
        <button class="primary" onclick="loadPage('assigned')">Assigned to Me</button>
        <button class="primary" onclick="loadPage('clarifications')">Clarifications</button>
      </div>
    </div>

    <!-- TODAY'S TARGET -->

    <div class="card" style="border-left:5px solid #d97706">
      <h3>Today's Target Activities</h3>
      <p class="muted">
        Activities that must be completed today: ${todayTargets.length}
      </p>

      ${todayTargets.length
        ? activityTable(todayTargets, false)
        : `<p style="color:#15803d">No activities due today.</p>`
      }
    </div>

    <!-- PENDING GANTT -->

    <div class="card">
      <h3>Pending Activities – Gantt Chart</h3>
      <p class="muted">
        Pending and in-progress activities: ${pendingActivities.length}
      </p>

      ${activityTable(pendingActivities, true)}
    </div>

    <!-- COMPLETED TODAY -->

    <div class="card" style="border-left:5px solid #15803d">
      <h3>Today's Completed Activities</h3>
      <p class="muted">
        Activities completed today: ${completedToday.length}
      </p>

      ${completedToday.length
        ? activityTable(completedToday, false)
        : `<p style="color:#64748b">No activities completed today yet.</p>`
      }
    </div>
  `;
}
