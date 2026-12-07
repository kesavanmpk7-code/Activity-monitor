
/* =========================================================
   STANDARD PLANNER - DYNAMIC DASHBOARD
   KPI + ANIMATED GANTT + FOLLOW-UP + CHART + UPDATE POPUP
========================================================= */

window.dashboardRange = window.dashboardRange || 14;
window.dashboardFollowupRange = window.dashboardFollowupRange || 7;
window.dashboardFollowupFilter = window.dashboardFollowupFilter || "range";
window.dashboardActivities = window.dashboardActivities || [];

function dbEsc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[c]);
}

function dbDate(v) {
  if (!v) return "-";
  const d = new Date(v);
  if (isNaN(d.getTime())) return "-";

  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "2-digit"
  }).replace(/ /g, "-");
}

function dbDay(v) {
  if (!v) return null;

  const d = new Date(v);
  if (isNaN(d.getTime())) return null;

  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function dbToday() {
  return dbDay(new Date());
}

function dbAddDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function dbDayDiff(a, b) {
  if (!a || !b) return null;
  return Math.round((dbDay(a) - dbDay(b)) / 86400000);
}

function dbSameDay(a, b) {
  const da = dbDay(a);
  const db = dbDay(b);
  return !!da && !!db && da.getTime() === db.getTime();
}

function dbIsCompleted(a) {
  const s = String(a.status || "").toLowerCase().trim();

  return [
    "completed",
    "completed – awaiting review",
    "completed - awaiting review",
    "closed/approved"
  ].includes(s);
}

function dbIsInProgress(a) {
  return String(a.status || "").toLowerCase().trim() === "in progress";
}

function dbProgress(a) {
  if (dbIsCompleted(a)) return 100;

  return Math.max(
    0,
    Math.min(100, Number(a.progress || 0))
  );
}

function dbStartDate(a) {
  return a.actual_start || a.planned_start || null;
}

function dbEndDate(a) {
  return a.actual_completion || null;
}

function dbType(a) {
  return a.activity_type || "Own";
}

function dbOwnComment(a) {
  return a.remarks || "";
}

/* =========================================================
   ANIMATION STYLE
========================================================= */

function dashboardAddStyles() {
  if (document.getElementById("dashboardDynamicStyles")) return;

  const style = document.createElement("style");
  style.id = "dashboardDynamicStyles";

  style.textContent = `
    @keyframes dashboardRunnerMove {
      0%   { transform:translateX(0); }
      50%  { transform:translateX(16px); }
      100% { transform:translateX(0); }
    }

    @keyframes dashboardRunnerBounce {
      0%,100% { margin-top:0; }
      50% { margin-top:-4px; }
    }

    .dashboard-runner {
      display:inline-block;
      position:relative;
      z-index:2;
      animation:
        dashboardRunnerMove 1.2s ease-in-out infinite,
        dashboardRunnerBounce .35s ease-in-out infinite;
      font-size:19px;
      line-height:20px;
    }

    .dashboard-chart-column {
      display:flex;
      flex-direction:column;
      align-items:center;
      justify-content:flex-end;
      height:150px;
      min-width:30px;
      flex:1;
      gap:4px;
    }

    .dashboard-chart-bar {
      width:70%;
      min-height:2px;
      border-radius:5px 5px 0 0;
      transition:height .4s ease;
    }

    .dashboard-clickable {
      color:#2563eb;
      cursor:pointer;
      text-decoration:underline;
      font-weight:600;
    }

    .dashboard-filter-active {
      background:#1d4ed8 !important;
      color:white !important;
    }

    .dashboard-table-wrap {
      overflow-x:auto;
      width:100%;
    }

    .dashboard-table {
      width:100%;
      border-collapse:collapse;
      font-size:13px;
    }

    .dashboard-table th {
      background:#f1f5f9;
      text-align:left;
      padding:10px;
      white-space:nowrap;
    }

    .dashboard-table td {
      padding:10px;
      border-bottom:1px solid #e5e7eb;
      vertical-align:top;
    }

    .dashboard-muted {
      color:#64748b;
      font-size:12px;
    }

    .dashboard-kpi-card {
      min-width:130px;
    }

    .dashboard-modal-overlay {
      position:fixed;
      inset:0;
      z-index:9999;
      background:rgba(0,0,0,.55);
      display:flex;
      justify-content:center;
      align-items:center;
      padding:15px;
    }

    .dashboard-modal {
      width:100%;
      max-width:620px;
      max-height:90vh;
      overflow-y:auto;
      background:white;
      color:#111827;
      border-radius:12px;
      padding:22px;
    }
  `;

  document.head.appendChild(style);
}

/* =========================================================
   MAIN DASHBOARD
========================================================= */

async function renderDashboard() {
  const root = el("dashboard");
  if (!root) return;

  dashboardAddStyles();

  root.innerHTML = `
    <h2>Dashboard</h2>
    <div class="card">Loading dashboard...</div>
  `;

  const uid = currentUser?.id;

  if (!uid) {
    root.innerHTML = `<div class="card">Please login again.</div>`;
    return;
  }

  /* SELECT * USES EXISTING DATABASE COLUMNS */

  const { data, error } = await db
    .from("activities")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    root.innerHTML = `
      <h2>Dashboard</h2>
      <div class="card">
        Unable to load activities: ${dbEsc(error.message)}
      </div>
    `;
    return;
  }

  const { data: clarifications, error: clarificationError } = await db
    .from("activity_clarifications")
    .select("id,status,assignee_id");

  const all = data || [];
  window.dashboardActivities = all;

  /* ACTIVITY COUNTS */

  const myActivities = all.filter(a =>
    a.created_by === uid ||
    a.assigned_to === uid ||
    a.assigned_by === uid
  );

  const ownActivities = all.filter(a =>
    a.created_by === uid &&
    a.assigned_to === uid
  );

  const assignedToMe = all.filter(a =>
    a.assigned_to === uid &&
    a.created_by !== uid
  );

  const assignedByMe = all.filter(a =>
    a.assigned_by === uid &&
    a.assigned_to !== uid
  );

  const pending = myActivities.filter(a =>
    !dbIsCompleted(a)
  );

  const inProgress = pending.filter(dbIsInProgress);

  const completed = myActivities.filter(dbIsCompleted);

  const overdue = pending.filter(a =>
    a.target_completion &&
    dbDay(a.target_completion) < dbToday()
  );

  const pendingClarification = clarificationError
    ? []
    : (clarifications || []).filter(c =>
        c.status === "Open" &&
        c.assignee_id === uid
      );

  const overall = myActivities.length
    ? Math.round(
        myActivities.reduce(
          (sum, a) => sum + dbProgress(a), 0
        ) / myActivities.length
      )
    : 0;

  /* TODAY'S ACTIVITIES */

  const today = dbToday();

  const todayTargets = pending.filter(a =>
    a.target_completion &&
    dbSameDay(a.target_completion, today)
  );

  const completedToday = myActivities.filter(a =>
    dbIsCompleted(a) &&
    a.actual_completion &&
    dbSameDay(a.actual_completion, today)
  );

  todayTargets.sort((a, b) =>
    new Date(a.target_completion) -
    new Date(b.target_completion)
  );

  pending.sort((a, b) =>
    new Date(a.target_completion || "9999-12-31") -
    new Date(b.target_completion || "9999-12-31")
  );

  completedToday.sort((a, b) =>
    new Date(b.actual_completion) -
    new Date(a.actual_completion)
  );

  /* DASHBOARD HTML */

  root.innerHTML = `
    <div style="
      display:flex;
      justify-content:space-between;
      align-items:center;
      flex-wrap:wrap;
      gap:10px
    ">
      <h2>Dashboard</h2>
      <button class="primary" onclick="renderDashboard()">
        ↻ Refresh Dashboard
      </button>
    </div>

    <!-- KPI CARDS -->

    <div class="grid">

      <div class="card dashboard-kpi-card">
        <div class="muted">Own Activities</div>
        <div class="kpi">${ownActivities.length}</div>
      </div>

      <div class="card dashboard-kpi-card">
        <div class="muted">Assigned to Me</div>
        <div class="kpi">${assignedToMe.length}</div>
      </div>

      <div class="card dashboard-kpi-card">
        <div class="muted">Assigned by Me</div>
        <div class="kpi">${assignedByMe.length}</div>
      </div>

      <div class="card dashboard-kpi-card">
        <div class="muted">In Progress</div>
        <div class="kpi">${inProgress.length}</div>
      </div>

      <div class="card dashboard-kpi-card">
        <div class="muted">Overdue</div>
        <div class="kpi danger">${overdue.length}</div>
      </div>

      <div class="card dashboard-kpi-card">
        <div class="muted">Pending Clarification</div>
        <div class="kpi warning">${pendingClarification.length}</div>
      </div>

      <div class="card dashboard-kpi-card">
        <div class="muted">Completed</div>
        <div class="kpi" style="color:#15803d">
          ${completed.length}
        </div>
      </div>

      <div class="card dashboard-kpi-card">
        <div class="muted">Overall Completion</div>
        <div class="kpi">${overall}%</div>
        <div style="
          height:9px;
          background:#e5e7eb;
          border-radius:10px;
          overflow:hidden
        ">
          <div style="
            height:100%;
            width:${overall}%;
            background:#16a34a;
            transition:width .5s
          "></div>
        </div>
      </div>

    </div>

    <!-- QUICK ACTIONS -->

    <div class="card">
      <h3>Quick Actions</h3>
      <div class="row">
        <button class="primary" onclick="loadPage('own')">
          My Own Activities
        </button>
        <button class="primary" onclick="loadPage('assign')">
          Assign Work
        </button>
        <button class="primary" onclick="loadPage('assigned')">
          Assigned to Me
        </button>
        <button class="primary" onclick="loadPage('clarifications')">
          Clarifications
        </button>
      </div>
    </div>

    <!-- TODAY'S TARGET -->

    <div class="card" style="border-left:5px solid #d97706">
      <h3>Today's Target Activities</h3>
      <p class="muted">
        Activities due today: ${todayTargets.length}
      </p>
      ${dbActivityTable(todayTargets, "target")}
    </div>

    <!-- GANTT -->

    <div class="card">
      <h3>Pending Activities - Gantt Chart</h3>

      <p class="muted">
        Pending activities: ${pending.length}
      </p>

      <div class="row" style="gap:8px;margin:12px 0">
        <button class="primary" onclick="dashboardSetRange(7)">7 Days</button>
        <button class="primary" onclick="dashboardSetRange(14)">14 Days</button>
        <button class="primary" onclick="dashboardSetRange(28)">28 Days</button>
      </div>

      <div id="dashboardGantt"></div>
    </div>

    <!-- FOLLOW UP -->

    <div class="card">
      <h3>Activity Follow-up Planner</h3>

      <p class="muted">
        Review upcoming activities and update progress or comments.
      </p>

      <div class="row" style="gap:7px;margin:12px 0;flex-wrap:wrap">
        <button class="primary" onclick="dashboardFollowupFilter('today')">
          Today
        </button>
        <button class="primary" onclick="dashboardFollowupFilter('d1')">
          D+1
        </button>
        <button class="primary" onclick="dashboardFollowupFilter('d2')">
          D+2
        </button>
        <button class="primary" onclick="dashboardFollowupFilter('range',7)">
          7 Days
        </button>
        <button class="primary" onclick="dashboardFollowupFilter('range',14)">
          14 Days
        </button>
        <button class="primary" onclick="dashboardFollowupFilter('range',28)">
          28 Days
        </button>
      </div>

      <div id="dashboardFollowupList"></div>
    </div>

    <!-- COMPLETED TODAY -->

    <div class="card" style="border-left:5px solid #15803d">
      <h3>Today's Completed Activities</h3>

      <p class="muted">
        Completed today: ${completedToday.length}
      </p>

      ${dbCompletedTable(completedToday)}
    </div>

    <!-- ACTIVITY CHART -->

    <div class="card">
      <h3>Activity Performance Chart</h3>
      <p class="muted">
        Daily comparison of activities created, assigned and completed
        during the last 7 days.
      </p>
      <div id="dashboardActivityChart"></div>
    </div>

    <div id="dashboardActivityModal"></div>
  `;

  dashboardRenderGantt(pending);
  dashboardRenderFollowups(myActivities);
  dashboardRenderChart(myActivities);
}

/* =========================================================
   NORMAL ACTIVITY TABLE
========================================================= */

function dbActivityTable(rows) {
  if (!rows.length) {
    return `<p class="muted">No activities available.</p>`;
  }

  return `
    <div class="dashboard-table-wrap">
      <table class="dashboard-table">
        <thead>
          <tr>
            <th>Activity / Description</th>
            <th>Created Date</th>
            <th>Target Date</th>
            <th>Progress</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(a => `
            <tr>
              <td style="min-width:220px">
                <a class="dashboard-clickable"
                   onclick="dashboardOpenActivity('${a.id}')">
                  ${dbEsc(a.title)}
                </a>
                <div class="dashboard-muted" style="margin-top:5px">
                  ${dbEsc(a.description || "No description")}
                </div>
              </td>
              <td>${dbDate(a.created_at)}</td>
              <td>${dbDate(a.target_completion)}</td>
              <td>${dbProgress(a)}%</td>
              <td>${dbEsc(a.status)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* =========================================================
   COMPLETED ACTIVITIES TABLE
========================================================= */

function dbCompletedTable(rows) {
  if (!rows.length) {
    return `<p class="muted">No activities completed today yet.</p>`;
  }

  return `
    <div class="dashboard-table-wrap">
      <table class="dashboard-table">
        <thead>
          <tr>
            <th>Activity / Description</th>
            <th>Created Date</th>
            <th>Start Date</th>
            <th>Target Date</th>
            <th>End Date</th>
            <th>Progress</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(a => `
            <tr>
              <td style="min-width:200px">
                <a class="dashboard-clickable"
                   onclick="dashboardOpenActivity('${a.id}')">
                  ${dbEsc(a.title)}
                </a>
                <div class="dashboard-muted">
                  ${dbEsc(a.description || "")}
                </div>
              </td>
              <td>${dbDate(a.created_at)}</td>
              <td>${dbDate(dbStartDate(a))}</td>
              <td>${dbDate(a.target_completion)}</td>
              <td>${dbDate(dbEndDate(a))}</td>
              <td>${dbProgress(a)}%</td>
              <td>${dbEsc(a.status)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* =========================================================
   ANIMATED 7 / 14 / 28 DAY GANTT
========================================================= */

function dashboardSetRange(days) {
  window.dashboardRange = days;

  const uid = currentUser?.id;

  const pending = window.dashboardActivities.filter(a =>
    (
      a.created_by === uid ||
      a.assigned_to === uid ||
      a.assigned_by === uid
    ) && !dbIsCompleted(a)
  );

  dashboardRenderGantt(pending);
}

function dashboardRenderGantt(rows) {
  const box = el("dashboardGantt");
  if (!box) return;

  const days = window.dashboardRange || 14;
  const today = dbToday();

  const dates = [];

  for (let i = 0; i < days; i++) {
    dates.push(dbAddDays(today, i));
  }

  if (!rows.length) {
    box.innerHTML = `<p class="muted">No pending activities in Gantt chart.</p>`;
    return;
  }

  const headers = dates.map(d => `
    <th style="
      min-width:45px;
      padding:7px 2px;
      text-align:center;
      font-size:11px;
      background:${dbSameDay(d, today) ? "#dbeafe" : "#f1f5f9"}
    ">
      ${d.getDate()}<br>
      ${d.toLocaleDateString("en-GB", {month:"short"})}
    </th>
  `).join("");

  const body = rows.map(a => {
    const target = dbDay(a.target_completion);
    const start = dbDay(a.created_at) || today;

    const startOffset = Math.max(
      0,
      dbDayDiff(start, today)
    );

    const endOffset = target
      ? dbDayDiff(target, today)
      : startOffset;

    const barStart = Math.min(days - 1, startOffset);
    const barEnd = Math.min(days - 1, Math.max(barStart, endOffset));

    const barVisible =
      endOffset >= 0 &&
      startOffset < days;

    const cells = dates.map((d, i) => {
      const isTarget = target && dbSameDay(d, target);
      const isToday = dbSameDay(d, today);

      let content = "";
      let background = isToday ? "#eff6ff" : "#fff";

      if (barVisible && i >= barStart && i <= barEnd) {
        background = "#bfdbfe";

        if (i === barStart) {
          content = `
            <span class="dashboard-runner">🏃‍♂️</span>
          `;
        } else {
          content = "━";
        }
      }

      if (isTarget) {
        content = "🎯";
        background = "#fef3c7";
      }

      return `
        <td style="
          text-align:center;
          min-width:45px;
          padding:7px 1px;
          border-bottom:1px solid #e5e7eb;
          background:${background}
        ">${content}</td>
      `;
    }).join("");

    return `
      <tr>
        <td style="
          padding:9px;
          min-width:210px;
          border-bottom:1px solid #e5e7eb
        ">
          <a class="dashboard-clickable"
             onclick="dashboardOpenActivity('${a.id}')">
            ${dbEsc(a.title)}
          </a>

          <div class="dashboard-muted" style="margin-top:5px">
            ${dbEsc(a.description || "No description")}
          </div>

          <div class="dashboard-muted" style="margin-top:5px">
            Created: ${dbDate(a.created_at)}
            | Target: ${dbDate(a.target_completion)}
          </div>
        </td>

        ${cells}

        <td style="padding:8px;white-space:nowrap">
          ${dbProgress(a)}%
          <br>
          <small>${dbEsc(a.status)}</small>
        </td>
      </tr>
    `;
  }).join("");

  box.innerHTML = `
    <div class="dashboard-table-wrap">
      <table style="border-collapse:collapse;width:100%;font-size:12px">
        <thead>
          <tr>
            <th style="
              min-width:210px;
              text-align:left;
              padding:9px;
              background:#f1f5f9
            ">
              Activity / Description
            </th>
            ${headers}
            <th style="padding:8px;background:#f1f5f9">Progress</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>
    </div>

    <div class="dashboard-muted" style="margin-top:10px">
      🏃‍♂️ Animated running activity
      &nbsp; | &nbsp; 🎯 Target completion date
      &nbsp; | &nbsp; Blue bar = activity period
    </div>
  `;
}

/* =========================================================
   FOLLOW-UP PLANNER
========================================================= */

function dashboardFollowupFilter(mode, days) {
  window.dashboardFollowupFilter = mode;

  if (days) {
    window.dashboardFollowupRange = days;
  }

  const uid = currentUser?.id;

  const activities = window.dashboardActivities.filter(a =>
    (
      a.created_by === uid ||
      a.assigned_to === uid ||
      a.assigned_by 
