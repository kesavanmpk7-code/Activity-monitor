/* =========================================================
   STANDARD PLANNER - DASHBOARD
   Corrected dashboard.js
   ========================================================= */

(function () {
  "use strict";

  const DASHBOARD_STYLE_ID = "standardPlannerDashboardStyles";

  function dashEl(id) {
    return document.getElementById(id);
  }

  function dashEnsureContainer() {
    let container = dashEl("dashboard");
    if (!container) {
      const host =
        document.querySelector("main.content") ||
        document.querySelector(".layout") ||
        dashEl("appView");
      if (host) {
        container = document.createElement("section");
        container.id = "dashboard";
        container.className = "page";
        host.appendChild(container);
      }
    }
    return container;
  }

  function dashUser() {
    if (typeof currentUser !== "undefined" && currentUser) {
      return currentUser;
    }
    return window.currentUser || window.loggedInUser || null;
  }

  function dashEscape(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (ch) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[ch];
    });
  }

  function dashDate(value) {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function dashDateKey(value) {
    const d = dashDate(value);
    if (!d) return "";
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0")
    ].join("-");
  }

  function dashTodayKey() {
    return dashDateKey(new Date());
  }

  function dashFormatDate(value) {
    const d = dashDate(value);
    if (!d) return "-";
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "2-digit"
    });
  }

  function dashIsCompleted(activity) {
    const status = String(activity.status || "").toLowerCase();
    return status.includes("completed") ||
      status.includes("closed") ||
      Number(activity.progress || 0) >= 100;
  }

  function dashProgress(activity) {
    let p = Number(activity.progress || 0);
    if (dashIsCompleted(activity)) p = 100;
    return Math.max(0, Math.min(100, p));
  }

  function dashStatus(activity) {
    return activity.status || "Not Started";
  }

  function dashActivityName(activity) {
    return activity.title || activity.description || "Untitled Activity";
  }

  function dashActivityKey(activity) {
    return activity.id ?? activity.activity_id ?? "";
  }

  function dashInjectStyles() {
    if (dashEl(DASHBOARD_STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = DASHBOARD_STYLE_ID;
    style.textContent = `
      .db-wrap { display:flex; flex-direction:column; gap:16px; }
      .db-heading { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; }
      .db-heading h2 { margin:0; }
      .db-muted { color:var(--muted,#777); font-size:13px; }
      .db-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:12px; }
      .db-kpi { background:var(--card,#fff); border:1px solid var(--border,#ddd); border-radius:10px; padding:15px; }
      .db-kpi-label { font-size:13px; color:var(--muted,#777); }
      .db-kpi-value { font-size:27px; font-weight:700; margin-top:7px; }
      .db-danger { color:#dc2626; }
      .db-warning { color:#d97706; }
      .db-success { color:#16803c; }
      .db-card { background:var(--card,#fff); border:1px solid var(--border,#ddd); border-radius:10px; padding:15px; min-width:0; }
      .db-card h3 { margin:0 0 12px; font-size:17px; }
      .db-table-wrap { width:100%; overflow-x:auto; }
      .db-table { width:100%; border-collapse:collapse; min-width:650px; font-size:13px; }
      .db-table th,.db-table td { padding:10px 9px; border-bottom:1px solid var(--border,#ddd); text-align:left; vertical-align:middle; }
      .db-table th { background:var(--surface,#f5f5f5); font-weight:600; white-space:nowrap; }
      .db-link { border:0; background:none; padding:0; color:var(--primary,#2563eb); cursor:pointer; text-align:left; font-weight:600; }
      .db-btn { border:1px solid var(--border,#ccc); border-radius:6px; padding:7px 12px; background:var(--card,#fff); cursor:pointer; }
      .db-btn.active { background:var(--primary,#2563eb); color:white; border-color:var(--primary,#2563eb); }
      .db-btn-row { display:flex; flex-wrap:wrap; gap:7px; margin-bottom:12px; }
      .db-progress { height:9px; background:#e5e7eb; border-radius:20px; overflow:hidden; min-width:65px; }
      .db-progress > span { display:block; height:100%; background:#16a34a; border-radius:20px; }
      .db-tag { display:inline-block; padding:3px 7px; border-radius:5px; background:#eef2ff; font-size:11px; }
      .db-gantt-row { display:grid; grid-template-columns:minmax(180px,240px) minmax(250px,1fr); gap:12px; align-items:center; padding:10px 0; border-bottom:1px solid var(--border,#ddd); }
      .db-gantt-name { font-size:13px; }
      .db-gantt-track { height:28px; background:#f1f5f9; border-radius:7px; position:relative; overflow:hidden; }
      .db-gantt-bar { position:absolute; top:4px; height:20px; min-width:8px; border-radius:6px; background:#60a5fa; }
      .db-gantt-bar.overdue { background:#ef4444; }
      .db-runner { position:absolute; top:-5px; right:-5px; font-size:20px; animation:dbRunnerMove 1.1s ease-in-out infinite alternate; }
      @keyframes dbRunnerMove { from { transform:translateX(-5px); } to { transform:translateX(5px); } }
      .db-chart { display:grid; grid-template-columns:repeat(7,minmax(45px,1fr)); gap:9px; align-items:end; min-height:180px; }
      .db-chart-day { text-align:center; min-width:0; }
      .db-chart-bars { height:135px; display:flex; justify-content:center; align-items:end; gap:4px; border-bottom:1px solid #aaa; }
      .db-chart-bar { width:18px; min-height:2px; border-radius:4px 4px 0 0; position:relative; }
      .db-chart-bar.created { background:#3b82f6; }
      .db-chart-bar.assigned { background:#f59e0b; }
      .db-chart-bar.completed { background:#16a34a; }
      .db-chart-count { font-size:11px; margin-bottom:3px; }
      .db-chart-label { font-size:11px; margin-top:6px; }
      .db-legend { display:flex; flex-wrap:wrap; gap:14px; font-size:12px; margin-bottom:10px; }
      .db-legend span:before { content:""; display:inline-block; width:9px; height:9px; margin-right:5px; border-radius:2px; background:currentColor; }
      .db-kpi { transition:transform .22s ease,box-shadow .22s ease; animation:dbFadeUp .45s both; }
      .db-kpi:hover { transform:translateY(-4px); box-shadow:0 9px 24px #00000012; }
      .db-kpi:nth-child(2) { animation-delay:.04s } .db-kpi:nth-child(3) { animation-delay:.08s }
      .db-kpi:nth-child(4) { animation-delay:.12s } .db-kpi:nth-child(5) { animation-delay:.16s }
      .db-kpi:nth-child(6) { animation-delay:.20s } .db-kpi:nth-child(7) { animation-delay:.24s }
      .db-kpi:nth-child(8) { animation-delay:.28s }
      @keyframes dbFadeUp { from { opacity:0; transform:translateY(9px) } to { opacity:1; transform:translateY(0) } }
      .db-progress > span { width:0; transition:width .9s cubic-bezier(.2,.75,.25,1); }
      .db-gantt-shell { overflow-x:auto; border:1px solid var(--border,#ddd); border-radius:8px; }
      .db-gantt-grid { min-width:max-content; }
      .db-gantt-head,.db-gantt-line { display:grid; align-items:stretch; }
      .db-gantt-head { position:sticky; top:0; z-index:2; background:var(--surface,#f5f5f5); }
      .db-gantt-label-head,.db-gantt-label { width:270px; min-width:270px; box-sizing:border-box; padding:10px; border-right:1px solid var(--border,#ddd); }
      .db-gantt-date { width:42px; min-width:42px; box-sizing:border-box; text-align:center; padding:7px 1px; border-right:1px solid var(--border,#e5e7eb); font-size:10px; color:var(--muted,#777); }
      .db-gantt-date strong { display:block; font-size:12px; color:var(--text,inherit); }
      .db-gantt-date.today { background:#dbeafe; color:#1d4ed8; font-weight:700; }
      .db-gantt-line { min-height:58px; border-top:1px solid var(--border,#eee); }
      .db-gantt-label { display:flex; flex-direction:column; justify-content:center; gap:3px; position:sticky; left:0; z-index:1; background:var(--card,#fff); }
      .db-gantt-timeline { display:grid; position:relative; min-height:58px; }
      .db-gantt-cell { border-right:1px solid var(--border,#edf0f3); min-height:58px; }
      .db-gantt-cell.today { background:#eff6ff; }
      .db-gantt-span { position:absolute; top:18px; height:22px; border-radius:7px; background:linear-gradient(90deg,#2563eb,#60a5fa); box-shadow:0 2px 5px #2563eb33; min-width:5px; overflow:visible; animation:dbBarIn .65s ease both; }
      .db-gantt-span.overdue { background:linear-gradient(90deg,#dc2626,#fb7185); }
      .db-gantt-span-fill { height:100%; border-radius:7px; background:#16a34a; opacity:.85; }
      .db-gantt-today-line { position:absolute; top:0; bottom:0; width:2px; background:#2563eb; z-index:1; pointer-events:none; }
      @keyframes dbBarIn { from { transform:scaleX(.05); opacity:.4 } to { transform:scaleX(1); opacity:1 } }
      .db-gantt-legend { display:flex; gap:14px; flex-wrap:wrap; font-size:11px; padding:9px 2px; color:var(--muted,#777); }
      .db-gantt-dot { display:inline-block; width:9px; height:9px; border-radius:3px; margin-right:5px; background:#3b82f6; }
      .db-gantt-dot.done { background:#16a34a; } .db-gantt-dot.late { background:#ef4444; }
      .db-card { animation:dbFadeUp .35s ease both; }
      .db-modal-backdrop { position:fixed; inset:0; background:#0008; z-index:9999; display:flex; align-items:center; justify-content:center; padding:15px; }
      .db-modal { width:min(550px,100%); max-height:90vh; overflow:auto; background:var(--card,#fff); color:var(--text,inherit); border-radius:12px; padding:20px; }
      .db-field { display:flex; flex-direction:column; gap:5px; margin:12px 0; }
      .db-field input,.db-field select,.db-field textarea { width:100%; padding:9px; border:1px solid var(--border,#ccc); border-radius:6px; background:var(--card,#fff); color:inherit; box-sizing:border-box; }
      .db-modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:15px; }
      @media(max-width:650px) {
        .db-gantt-row { grid-template-columns:1fr; gap:5px; }
        .db-chart { gap:3px; }
        .db-chart-bar { width:12px; }
      }
    `;
    document.head.appendChild(style);
  }

  function dashTable(headers, rows, emptyMessage) {
    if (!rows.length) return `<p class="db-muted">${dashEscape(emptyMessage || "No records found.")}</p>`;
    return `
      <div class="db-table-wrap">
        <table class="db-table">
          <thead><tr>${headers.map(h => `<th>${dashEscape(h)}</th>`).join("")}</tr></thead>
          <tbody>${rows.join("")}</tbody>
        </table>
      </div>`;
  }

  function dashActivityButton(activity) {
    return `<button class="db-link" onclick="dashboardOpenActivity('${dashEscape(dashActivityKey(activity))}')">${dashEscape(dashActivityName(activity))}</button>`;
  }

  function dashIsOverdue(activity) {
    if (dashIsCompleted(activity)) return false;
    const target = dashDate(activity.target_completion);
    return !!target && dashDateKey(target) < dashTodayKey();
  }

  function dashAddDays(date, days) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  }

  function dashKpi(label, value, extraClass) {
    return `<div class="db-kpi"><div class="db-kpi-label">${dashEscape(label)}</div><div class="db-kpi-value ${extraClass || ""}">${value}</div></div>`;
  }

  function dashBuildChart(activities) {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = dashAddDays(new Date(), -i);
      days.push({
        key: dashDateKey(d),
        label: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
        created: 0,
        assigned: 0,
        completed: 0
      });
    }

    activities.forEach(a => {
      const createdDay = dashDateKey(a.created_at);
      const assignedDay = dashDateKey(a.assignment_acknowledged_at || a.created_at);
      const completedDay = dashDateKey(a.actual_completion);
      const c = days.find(x => x.key === createdDay);
      const as = days.find(x => x.key === assignedDay);
      const co = days.find(x => x.key === completedDay);
      if (c) c.created++;
      if (as && a.assigned_by) as.assigned++;
      if (co) co.completed++;
    });

    const maxValue = Math.max(1, ...days.map(d => Math.max(d.created, d.assigned, d.completed)));

    return `
      <div class="db-legend">
        <span style="color:#3b82f6">Created</span>
        <span style="color:#f59e0b">Assigned</span>
        <span style="color:#16a34a">Completed</span>
      </div>
      <div class="db-chart">
        ${days.map(d => `
          <div class="db-chart-day">
            <div class="db-chart-bars">
              <div class="db-chart-bar created" style="height:${Math.max(2, d.created / maxValue * 125)}px"><div class="db-chart-count">${d.created}</div></div>
              <div class="db-chart-bar assigned" style="height:${Math.max(2, d.assigned / maxValue * 125)}px"><div class="db-chart-count">${d.assigned}</div></div>
              <div class="db-chart-bar completed" style="height:${Math.max(2, d.completed / maxValue * 125)}px"><div class="db-chart-count">${d.completed}</div></div>
            </div>
            <div class="db-chart-label">${dashEscape(d.label)}</div>
          </div>`).join("")}
      </div>`;
  }

  function dashBuildGantt(activities, days) {
    const today = new Date(); today.setHours(0,0,0,0);
    const dates = Array.from({length:days}, (_,i) => dashAddDays(today,i));
    const todayKey = dashDateKey(today);
    const list = activities.filter(a => !dashIsCompleted(a))
      .filter(a => dashDate(a.target_completion))
      .sort((a,b) => new Date(a.target_completion)-new Date(b.target_completion));
    if (!list.length) return `<p class="db-muted">No pending activities with a target date.</p>`;
    const cols = `270px repeat(${days},42px)`;
    const head = `<div class="db-gantt-head" style="grid-template-columns:${cols}">
      <div class="db-gantt-label-head"><strong>Activity / Description</strong><div class="db-muted">Created date • Start date • Target date</div></div>
      ${dates.map(d => { const key=dashDateKey(d); return `<div class="db-gantt-date ${key===todayKey?'today':''}">${d.toLocaleDateString('en-GB',{weekday:'short'})}<strong>${String(d.getDate()).padStart(2,'0')}</strong><span>${d.toLocaleDateString('en-GB',{month:'short'})}</span></div>`; }).join('')}
    </div>`;
    const rows = list.map(a => {
      const start = dashDate(a.planned_start || a.actual_start || a.created_at) || today;
      const target = dashDate(a.target_completion);
      start.setHours(0,0,0,0); target.setHours(0,0,0,0);
      const visibleStart = start < today ? today : start;
      const visibleEnd = target > dates[days-1] ? dates[days-1] : target;
      const startIndex = Math.max(0, Math.floor((visibleStart-today)/86400000));
      const endIndex = Math.min(days-1, Math.floor((visibleEnd-today)/86400000));

      const overdue = dashIsOverdue(a);
      const visible = overdue || (visibleEnd >= today && visibleStart <= dates[days-1]);
      const ganttStartIndex = overdue ? 0 : startIndex;
      const width = overdue ? 34 : (visible ? Math.max(5,(endIndex-startIndex+1)*42-8) : 0);

      return `<div class="db-gantt-line" style="grid-template-columns:${cols}">
        <div class="db-gantt-label">
          ${dashActivityButton(a)}
          <div class="db-muted">${dashEscape(a.description || 'No description')}</div>
          <div class="db-muted">Created: ${dashFormatDate(a.created_at)} | Start: ${dashFormatDate(a.planned_start || a.actual_start)} | Target: ${dashFormatDate(a.target_completion)}</div>
        </div>
        <div class="db-gantt-timeline" style="grid-column:2 / span ${days};grid-template-columns:repeat(${days},42px)">
          ${dates.map(d=>`<div class="db-gantt-cell ${dashDateKey(d)===todayKey?'today':''}"></div>`).join('')}
          ${todayKey ? `<div class="db-gantt-today-line" style="left:0"></div>` : ''}
          ${visible ? `<div class="db-gantt-span ${overdue?'overdue':''}" style="left:${ganttStartIndex*42+4}px;width:${width}px" title="${dashEscape(dashActivityName(a))} — ${dashProgress(a)}%"><div class="db-gantt-span-fill" style="width:${dashProgress(a)}%"></div></div>` : ''}
        </div>
      </div>`;
    }).join('');

    return `<div class="db-gantt-legend"><span><i class="db-gantt-dot"></i> Planned period</span><span><i class="db-gantt-dot done"></i> Completed progress</span><span><i class="db-gantt-dot late"></i> Overdue</span><span>Blue date column = Today</span></div><div class="db-gantt-shell"><div class="db-gantt-grid">${head}${rows}</div></div>`;
  }

  function dashBuildFollowup(activities, mode) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let days = mode === "today" ? 0 : mode === "d1" ? 1 : mode === "d2" ? 2 : Number(mode) || 7;
    const end = dashAddDays(today, days);

    const list = activities.filter(a => {
      if (dashIsCompleted(a)) return false;
      const target = dashDate(a.target_completion);
      if (!target) return false;
      target.setHours(0, 0, 0, 0);
      return target >= today && target <= end;
    }).sort((a, b) => new Date(a.target_completion) - new Date(b.target_completion));

    const rows = list.map(a => `
      <tr>
        <td>${dashActivityButton(a)}<div class="db-muted">${dashEscape(a.description || "")}</div></td>
        <td>${dashEscape(a.activity_type || "-")}</td>
        <td>${dashFormatDate(a.planned_start || a.actual_start)}</td>
        <td>${dashFormatDate(a.target_completion)}</td>
        <td>${dashEscape(dashStatus(a))}</td>
        <td>${dashProgress(a)}%</td>
        <td>${dashEscape(a.remarks || "-")}</td>
      </tr>`);

    return dashTable(
      ["Activity / Description", "Type", "Start Date", "Target Date", "Current Status", "Progress", "Own Comment"],
      rows,
      "No activities due in this selected period."
    );
  }

  function dashBuildTodayCompleted(activities) {
    const today = dashTodayKey();
    const list = activities.filter(a =>
      dashIsCompleted(a) && dashDateKey(a.actual_completion || a.updated_at) === today
    );

    const rows = list.map(a => `
      <tr>
        <td>${dashActivityButton(a)}</td>
        <td>${dashFormatDate(a.created_at)}</td>
        <td>${dashFormatDate(a.actual_start || a.planned_start)}</td>
        <td>${dashFormatDate(a.target_completion)}</td>
        <td>${dashFormatDate(a.actual_completion || a.updated_at)}</td>
        <td>${dashProgress(a)}%</td>
        <td>${dashEscape(dashStatus(a))}</td>
      </tr>`);

    return dashTable(
      ["Activity", "Created Date", "Start Date", "Target Date", "End Date", "Progress", "Status"],
      rows,
      "No activities completed today."
    );
  }

  function dashBuildTodayTargets(activities) {
    const today = dashTodayKey();
    const list = activities.filter(a =>
      !dashIsCompleted(a) && dashDateKey(a.target_completion) === today
    );

    const rows = list.map(a => `
      <tr>
        <td>${dashActivityButton(a)}</td>
        <td>${dashEscape(a.description || "-")}</td>
        <td>${dashEscape(dashStatus(a))}</td>
        <td>${dashProgress(a)}%</td>
        <td>${dashEscape(a.remarks || "-")}</td>
      </tr>`);

    return dashTable(
      ["Activity", "Description", "Status", "Progress", "Own Comment"],
      rows,
      "No activities have a target date today."
    );
  }

  function dashRenderPage(activities, clarifications) {
    const container = dashEnsureContainer();
    const user = dashUser();
    const uid = user && user.id;

    if (!container) {
      console.error("Dashboard container #dashboard was not found.");
      return;
    }
    container.classList.remove("hidden");

    if (!uid) {
      container.innerHTML = `<div class="db-card"><h3>Dashboard</h3><p>Unable to identify the logged-in user. Please log out and log in again.</p></div>`;
      return;
    }

    const all = activities || [];
    const completed = all.filter(dashIsCompleted);
    const pending = all.filter(a => !dashIsCompleted(a));
    const own = all.filter(a => a.created_by === uid);
    const assignedToMe = all.filter(a => a.assigned_to === uid);
    const assignedByMe = all.filter(a => a.created_by === uid && a.assigned_to !== uid);
    const inProgress = pending.filter(a => String(a.status || "").toLowerCase().includes("progress"));
    const overdue = pending.filter(dashIsOverdue);
    const pendingClarification = (clarifications || []).filter(c => c.status === "Open" && c.assignee_id === uid);
    const avgProgress = all.length
      ? Math.round(all.reduce((sum, a) => sum + dashProgress(a), 0) / all.length)
      : 0;

    container.innerHTML = `
      <div class="db-wrap">
        <div class="db-heading">
          <div><h2>Dashboard</h2><div class="db-muted">Activity overview and follow-up planner</div></div>
          <button class="db-btn" onclick="renderDashboard()">↻ Refresh Dashboard</button>
        </div>

        <div class="db-kpis">
          ${dashKpi("My Own Activities", own.length)}
          ${dashKpi("Assigned to Me", assignedToMe.length)}
          ${dashKpi("Assigned by Me", assignedByMe.length)}
          ${dashKpi("In Progress", inProgress.length)}
          ${dashKpi("Overdue", overdue.length, "db-danger")}
          ${dashKpi("Pending Clarification", pendingClarification.length, "db-warning")}
          ${dashKpi("Completed", completed.length, "db-success")}
          ${dashKpi("Overall Completion", avgProgress + "%")}
        </div>

        <div class="db-card"><h3>Today's Target Activities</h3>${dashBuildTodayTargets(all)}</div>

        <div class="db-card">
          <div class="db-heading">
            <h3>Pending Activities - Gantt Chart</h3>
            <div class="db-btn-row">
              <button class="db-btn" onclick="dashboardSetGantt(7)">7 Days</button>
              <button class="db-btn active" onclick="dashboardSetGantt(14)">14 Days</button>
              <button class="db-btn" onclick="dashboardSetGantt(28)">28 Days</button>
            </div>
          </div>
          <div id="dashboardGantt">${dashBuildGantt(pending, 14)}</div>
        </div>

        <div class="db-card">
          <h3>Follow-up Planner</h3>
          <div class="db-btn-row">
            <button class="db-btn active" onclick="dashboardSetFollowup('today')">Today</button>
            <button class="db-btn" onclick="dashboardSetFollowup('d1')">D+1</button>
            <button class="db-btn" onclick="dashboardSetFollowup('d2')">D+2</button>
            <button class="db-btn" onclick="dashboardSetFollowup('7')">7 Days</button>
            <button class="db-btn" onclick="dashboardSetFollowup('14')">14 Days</button>
            <button class="db-btn" onclick="dashboardSetFollowup('28')">28 Days</button>
          </div>
          <div id="dashboardFollowup">${dashBuildFollowup(all, "today")}</div>
        </div>

        <div class="db-card"><h3>Today's Completed Activities</h3><div id="dashboardCompleted">${dashBuildTodayCompleted(all)}</div></div>
        <div class="db-card"><h3>Activity Trend - Last 7 Days</h3>${dashBuildChart(all)}</div>
      </div>`;

    window._dashboardActivities = all;
    window._dashboardGanttDays = 14;
    window._dashboardFollowupMode = "today";

    requestAnimationFrame(() => {
      container.querySelectorAll(".db-kpi-value").forEach(node => {
        const raw = node.textContent.trim();
        const match = raw.match(/^(\d+)(%)?$/);
        if (!match) return;

        const target = Number(match[1]);
        const suffix = match[2] || "";
        const startAt = performance.now();
        const duration = 650;

        function tick(now) {
          const t = Math.min(1, (now - startAt) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          node.textContent = Math.round(target * eased) + suffix;
          if (t < 1) requestAnimationFrame(tick);
        }

        requestAnimationFrame(tick);
      });

      container.querySelectorAll(".db-progress > span").forEach(bar => {
        const width = bar.getAttribute("data-progress") || bar.style.width;
        bar.style.width = width;
      });
    });
  }

  window.renderDashboard = async function () {
    const container = dashEnsureContainer();

    if (!container) {
      console.error("Dashboard element with id='dashboard' is missing.");
      return;
    }
    container.classList.remove("hidden");

    const dbClient = window.db || (typeof db !== "undefined" ? db : null);
    if (!dbClient) {
      container.innerHTML = "<div class='db-card'>Database connection is not ready. Please refresh the page.</div>";
      console.error("Supabase database variable 'db' is not available.");
      return;
    }

    const user = dashUser();

    if (!user || !user.id) {
      container.innerHTML = "<div class='db-card'>Login session not found. Please log in again.</div>";
      return;
    }

    dashInjectStyles();

    container.innerHTML = `<div class="db-card"><h3>Loading Dashboard...</h3><p class="db-muted">Please wait while activities are retrieved.</p></div>`;

    try {
      const activityResult = await dbClient.from("activities").select("*").order("created_at", { ascending: false });

      if (activityResult.error) throw activityResult.error;

      const clarificationResult = await dbClient.from("activity_clarifications").select("*");
      let clarificationData = [];

      if (clarificationResult.error) {
        console.warn("Clarifications could not be loaded:", clarificationResult.error.message);
      } else {
        clarificationData = clarificationResult.data || [];
      }

      dashRenderPage(activityResult.data || [], clarificationData);

    } catch (error) {
      console.error("Dashboard loading error:", error);

      container.innerHTML = `
        <div class="db-card">
          <h3>Dashboard Loading Error</h3>
          <p>${dashEscape(error.message || "Unknown database error")}</p>
          <button class="db-btn" onclick="renderDashboard()">Try Again</button>
        </div>`;
    }
  };

  window.dashboardSetGantt = function (days) {
    const target = dashEl("dashboardGantt");
    if (!target) return;

    window._dashboardGanttDays = Number(days) || 14;

    target.innerHTML = dashBuildGantt(
      (window._dashboardActivities || []).filter(a => !dashIsCompleted(a)),
      window._dashboardGanttDays
    );

    const buttons = target.parentElement.querySelectorAll(".db-btn");
    buttons.forEach(button =>
      button.classList.toggle("active", button.textContent.trim() === `${days} Days`)
    );
  };

  window.dashboardSetFollowup = function (mode) {
    const target = dashEl("dashboardFollowup");
    if (!target) return;

    window._dashboardFollowupMode = mode;
    target.innerHTML = dashBuildFollowup(window._dashboardActivities || [], mode);

    const buttons = target.parentElement.querySelectorAll(".db-btn");

    buttons.forEach(button => {
      const label = button.textContent.trim();

      const selected =
        (mode === "today" && label === "Today") ||
        (mode === "d1" && label === "D+1") ||
        (mode === "d2" && label === "D+2") ||
        (mode === "7" && label === "7 Days") ||
        (mode === "14" && label === "14 Days") ||
        (mode === "28" && label === "28 Days");

      button.classList.toggle("active", selected);
    });
  };

  window.dashboardOpenActivity = function (activityId) {
    const activity = (window._dashboardActivities || []).find(
      a => String(dashActivityKey(a)) === String(activityId)
    );

    if (!activity) {
      alert("Activity not found. Please refresh the dashboard.");
      return;
    }

    const existing = dashEl("dashboardActivityModal");
    if (existing) existing.remove();

    const modal = document.createElement("div");
    modal.id = "dashboardActivityModal";
    modal.className = "db-modal-backdrop";

    modal.innerHTML = `
      <div class="db-modal">
        <h3>Update Activity</h3>
        <div class="db-muted">${dashEscape(activity.activity_id || "")}</div>

        <div class="db-field">
          <label>Activity</label>
          <input value="${dashEscape(dashActivityName(activity))}" disabled>
        </div>

        <div class="db-field">
          <label>Status</label>
          <select id="dbEditStatus">
            ${["Not Started","In Progress","Completed","Completed – Awaiting Review","Closed/Approved","On Hold","Pending Clarification"].map(status =>
              `<option value="${dashEscape(status)}" ${activity.status === status ? "selected" : ""}>${dashEscape(status)}</option>`
            ).join("")}
          </select>
        </div>

        <div class="db-field">
          <label>Progress (%)</label>
          <input id="dbEditProgress" type="number" min="0" max="100" value="${dashProgress(activity)}">
        </div>

        <div class="db-field">
          <label>Action Taken</label>
          <textarea id="dbEditAction" rows="3">${dashEscape(activity.action_taken || "")}</textarea>
        </div>

        <div class="db-field">
          <label>Own Comment / Remarks</label>
          <textarea id="dbEditRemarks" rows="3">${dashEscape(activity.remarks || "")}</textarea>
        </div>

        <div class="db-modal-actions">
          <button class="db-btn" onclick="dashboardCloseActivity()">Cancel</button>
          <button class="db-btn active" id="dbSaveActivity" onclick="dashboardSaveActivity('${dashEscape(dashActivityKey(activity))}')">Save Update</button>
        </div>
      </div>`;

    modal.addEventListener("click", event => {
      if (event.target === modal) window.dashboardCloseActivity();
    });

    document.body.appendChild(modal);
  };

  window.dashboardCloseActivity = function () {
    const modal = dashEl("dashboardActivityModal");
    if (modal) modal.remove();
  };

  window.dashboardSaveActivity = async function (activityId) {
    const statusEl = dashEl("dbEditStatus");
    const progressEl = dashEl("dbEditProgress");
    const actionEl = dashEl("dbEditAction");
    const remarksEl = dashEl("dbEditRemarks");
    const saveButton = dashEl("dbSaveActivity");

    if (!statusEl || !progressEl || !actionEl || !remarksEl) {
      alert("Update form is incomplete. Please close and reopen it.");
      return;
    }

    const status = statusEl.value;
    let progress = Number(progressEl.value);

    if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
      alert("Progress must be between 0 and 100.");
      return;
    }

    const isComplete =
      status.toLowerCase().includes("completed") ||
      status.toLowerCase().includes("closed");

    if (isComplete) progress = 100;

    const oldActivity = (window._dashboardActivities || []).find(
      a => String(dashActivityKey(a)) === String(activityId)
    );

    const updateData = {
      status,
      progress,
      action_taken: actionEl.value.trim(),
      remarks: remarksEl.value.trim(),
      updated_at: new Date().toISOString()
    };

    if (status.toLowerCase().includes("progress") && oldActivity && !oldActivity.actual_start) {
      updateData.actual_start = new Date().toISOString();
    }

    if (isComplete) {
      updateData.actual_completion = oldActivity && oldActivity.actual_completion
        ? oldActivity.actual_completion
        : new Date().toISOString();
    } else {
      updateData.actual_completion = null;
    }

    try {
      if (saveButton) {
        saveButton.disabled = true;
        saveButton.textContent = "Saving...";
      }

      const dbClient = window.db || (typeof db !== "undefined" ? db : null);
      const keyColumn = oldActivity && oldActivity.id != null ? "id" : "activity_id";

      const result = await dbClient.from("activities")
        .update(updateData)
        .eq(keyColumn, activityId);

      if (result.error) throw result.error;

      window.dashboardCloseActivity();
      await window.renderDashboard();

      alert("Activity updated successfully.");

    } catch (error) {
      console.error("Activity update error:", error);

      alert("Activity update failed: " + (error.message || "Unknown error"));

      if (saveButton) {
        saveButton.disabled = false;
        saveButton.textContent = "Save Update";
      }
    }
  };

})();
