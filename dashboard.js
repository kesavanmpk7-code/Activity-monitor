x
/* =========================================================
   STANDARD PLANNER - UPDATED DASHBOARD
   KPI + 7/14/28 DAY GANTT + ACTIVITY UPDATE POPUP
========================================================= */

window.dashboardRange = window.dashboardRange || 14;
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
  if (isNaN(d)) return "-";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "2-digit"
  }).replace(/ /g, "-");
}

function dbDay(v) {
  const d = new Date(v);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function dbToday() {
  return dbDay(new Date());
}

function dbSameDay(a, b) {
  return dbDay(a).getTime() === dbDay(b).getTime();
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
  return Math.max(0, Math.min(100, Number(a.progress || 0)));
}

/* =========================================================
   MAIN DASHBOARD
========================================================= */

async function renderDashboard() {
  const root = el("dashboard");
  if (!root) return;

  root.innerHTML = `
    <h2>Dashboard</h2>
    <div class="card">Loading dashboard...</div>
  `;

  const uid = currentUser?.id;

  if (!uid) {
    root.innerHTML = `<div class="card">Please login again.</div>`;
    return;
  }

  const { data, error } = await db
    .from("activities")
    .select(`
      id,
      title,
      description,
      status,
      progress,
      created_at,
      updated_at,
      target_completion,
      actual_completion,
      assigned_to,
      created_by,
      assigned_by,
      priority,
      action_taken,
      remarks
    `)
    .order("created_at", { ascending: false });

  if (error) {
    root.innerHTML = `
      <h2>Dashboard</h2>
      <div class="card">${dbEsc(error.message)}</div>
    `;
    return;
  }

  const { data: clarifications } = await db
    .from("activity_clarifications")
    .select("id,status,assignee_id");

  const all = data || [];
  window.dashboardActivities = all;

  const mine = all.filter(a =>
    a.created_by === uid && a.assigned_to === uid
  );

  const assignedToMe = all.filter(a =>
    a.assigned_to === uid && a.created_by !== uid
  );

  const assignedByMe = all.filter(a =>
    a.assigned_by === uid && a.assigned_to !== uid
  );

  const myActivities = all.filter(a =>
    a.created_by === uid ||
    a.assigned_to === uid ||
    a.assigned_by === uid
  );

  const pending = myActivities.filter(a => !dbIsCompleted(a));

  const inProgress = pending.filter(dbIsInProgress);

  const overdue = pending.filter(a =>
    a.target_completion &&
    dbDay(a.target_completion) < dbToday()
  );

  const pendingClarification = (clarifications || []).filter(c =>
    c.status === "Open" && c.assignee_id === uid
  );

  const overall = myActivities.length
    ? Math.round(
        myActivities.reduce((sum, a) => sum + dbProgress(a), 0) /
        myActivities.length
      )
    : 0;

  const today = dbToday();

  const todayTargets = pending.filter(a =>
    a.target_completion &&
    dbSameDay(a.target_completion, today)
  );

  const completedToday = myActivities.filter(a => {
    if (!dbIsCompleted(a)) return false;
    return a.actual_completion &&
      dbSameDay(a.actual_completion, today);
  });

  /* SORT ACTIVITIES */

  todayTargets.sort((a, b) =>
    new Date(a.target_completion) - new Date(b.target_completion)
  );

  pending.sort((a, b) =>
    new Date(a.target_completion || "9999-12-31") -
    new Date(b.target_completion || "9999-12-31")
  );

  completedToday.sort((a, b) =>
    new Date(b.actual_completion) - new Date(a.actual_completion)
  );

  /* DASHBOARD HTML */

  root.innerHTML = `
    <h2>Dashboard</h2>

    <div class="grid">

      <div class="card">
        <div class="muted">Own Activities</div>
        <div class="kpi">${mine.length}</div>
      </div>

      <div class="card">
        <div class="muted">Assigned to Me</div>
        <div class="kpi">${assignedToMe.length}</div>
      </div>

      <div class="card">
        <div class="muted">Assigned by Me</div>
        <div class="kpi">${assignedByMe.length}</div>
      </div>

      <div class="card">
        <div class="muted">In Progress</div>
        <div class="kpi">${inProgress.length}</div>
      </div>

      <div class="card">
        <div class="muted">Overdue</div>
        <div class="kpi danger">${overdue.length}</div>
      </div>

      <div class="card">
        <div class="muted">Pending Clarification</div>
        <div class="kpi warning">${pendingClarification.length}</div>
      </div>

      <div class="card">
        <div class="muted">Overall Activity Completion</div>
        <div class="kpi">${overall}%</div>
        <div style="height:9px;background:#e5e7eb;border-radius:10px;overflow:hidden">
          <div style="height:100%;width:${overall}%;background:#16a34a"></div>
        </div>
      </div>

    </div>

    <div class="card">
      <h3>Quick Actions</h3>
      <div class="row">
        <button class="primary" onclick="loadPage('assign')">Assign Work</button>
        <button class="primary" onclick="loadPage('assigned')">Assigned to Me</button>
        <button class="primary" onclick="loadPage('clarifications')">Clarifications</button>
      </div>
    </div>

    <div class="card" style="border-left:5px solid #d97706">
      <h3>Today's Target Activities</h3>
      <p class="muted">Activities to complete today: ${todayTargets.length}</p>
      ${dbActivityTable(todayTargets, false)}
    </div>

    <div class="card">
      <h3>Pending Activities - Gantt Chart</h3>

      <div class="row" style="gap:8px;margin:12px 0">
        <button class="primary" onclick="dashboardSetRange(7)">7 Days</button>
        <button class="primary" onclick="dashboardSetRange(14)">14 Days</button>
        <button class="primary" onclick="dashboardSetRange(28)">28 Days</button>
      </div>

      <div id="dashboardGantt"></div>
    </div>

    <div class="card" style="border-left:5px solid #15803d">
      <h3>Today's Completed Activities</h3>
      <p class="muted">Completed today: ${completedToday.length}</p>
      ${dbActivityTable(completedToday, false)}
    </div>

    <div id="dashboardActivityModal"></div>
  `;

  dashboardRenderGantt(pending);
}

/* =========================================================
   ACTIVITY TABLE
========================================================= */

function dbActivityTable(rows, showStatus) {
  if (!rows.length) {
    return `<p class="muted">No activities available.</p>`;
  }

  return `
    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        <thead>
          <tr style="background:#f1f5f9;text-align:left">
            <th style="padding:10px">Activity / Description</th>
            <th style="padding:10px">Created Date</th>
            <th style="padding:10px">Target Date</th>
            <th style="padding:10px">Progress</th>
            <th style="padding:10px">Status</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(a => `
            <tr>
              <td style="padding:10px;min-width:220px">
                <a href="javascript:void(0)"
                   onclick="dashboardOpenActivity('${a.id}')"
                   style="font-weight:bold;color:#2563eb;text-decoration:underline">
                  ${dbEsc(a.title)}
                </a>
                <div style="font-size:12px;color:#64748b;margin-top:5px">
                  ${dbEsc(a.description || "No description")}
                </div>
              </td>
              <td style="padding:10px;white-space:nowrap">${dbDate(a.created_at)}</td>
              <td style="padding:10px;white-space:nowrap">${dbDate(a.target_completion)}</td>
              <td style="padding:10px">${dbProgress(a)}%</td>
              <td style="padding:10px">${dbEsc(a.status)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* =========================================================
   7 / 14 / 28 DAY GANTT CHART
========================================================= */

function dashboardSetRange(days) {
  window.dashboardRange = days;

  const uid = currentUser.id;
  const pending = window.dashboardActivities.filter(a =>
    (a.created_by === uid ||
     a.assigned_to === uid ||
     a.assigned_by === uid) &&
    !dbIsCompleted(a)
  );

  dashboardRenderGantt(pending);
}

function dashboardRenderGantt(rows) {
  const box = el("dashboardGantt");
  if (!box) return;

  const days = window.dashboardRange || 14;
  const start = dbToday();

  const dates = [];

  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    dates.push(d);
  }

  if (!rows.length) {
    box.innerHTML = `<p class="muted">No pending activities in Gantt chart.</p>`;
    return;
  }

  const columns = dates.map(d => {
    const todayFlag = dbSameDay(d, start);
    return `
      <th style="
        min-width:43px;
        padding:6px 2px;
        text-align:center;
        background:${todayFlag ? "#dbeafe" : "#f1f5f9"};
        font-size:11px
      ">
        ${d.getDate()}<br>
        ${d.toLocaleDateString("en-GB", {month:"short"})}
      </th>
    `;
  }).join("");

  const body = rows.map(a => {
    const created = dbDay(a.created_at);
    const target = a.target_completion
      ? dbDay(a.target_completion)
      : null;

    const startOffset = Math.max(
      0,
      Math.floor((created - start) / 86400000)
    );

    const endOffset = target
      ? Math.floor((target - start) / 86400000)
      : startOffset;

    const visibleStart = Math.max(0, startOffset);
    const visibleEnd = Math.min(days - 1, endOffset);

    const barVisible = visibleEnd >= visibleStart;

    const cells = dates.map((d, i) => {
      const isToday = dbSameDay(d, start);
      const isTarget = target && dbSameDay(d, target);

      let content = "";
      let background = isToday ? "#eff6ff" : "#fff";

      if (barVisible && i >= visibleStart && i <= visibleEnd) {
        content = i === visibleStart ? "🏃‍♂️‍➡️" : "━";
        background = "#bfdbfe";
      }

      if (isTarget) {
        content = "🎯";
        background = "#fef3c7";
      }

      return `
        <td style="
          text-align:center;
          min-width:43px;
          padding:7px 1px;
          border-bottom:1px solid #e5e7eb;
          background:${background};
          font-size:12px
        ">${content}</td>
      `;
    }).join("");

    return `
      <tr>
        <td style="
          padding:9px;
          min-width:190px;
          border-bottom:1px solid #e5e7eb
        ">
          <a href="javascript:void(0)"
             onclick="dashboardOpenActivity('${a.id}')"
             style="font-weight:bold;color:#2563eb">
            ${dbEsc(a.title)}
          </a>
          <div style="font-size:11px;color:#64748b;margin-top:4px">
            ${dbEsc(a.description || "No description")}
          </div>
          <div style="font-size:11px;color:#64748b;margin-top:4px">
            Created: ${dbDate(a.created_at)}
            | Target: ${dbDate(a.target_completion)}
          </div>
        </td>
        ${cells}
        <td style="padding:8px;white-space:nowrap">
          ${dbProgress(a)}%
          <br><small>${dbEsc(a.status)}</small>
        </td>
      </tr>
    `;
  }).join("");

  box.innerHTML = `
    <div style="overflow-x:auto">
      <table style="border-collapse:collapse;width:100%;font-size:12px">
        <thead>
          <tr>
            <th style="
              min-width:190px;
              padding:9px;
              text-align:left;
              background:#f1f5f9
            ">Activity / Description</th>
            ${columns}
            <th style="padding:8px;background:#f1f5f9">Progress</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>
    </div>

    <div style="font-size:12px;margin-top:10px;color:#64748b">
      🏃‍♂️‍➡️ Activity marker &nbsp; | &nbsp;
      🎯 Target completion date &nbsp; | &nbsp;
      Blue line = planned activity period
    </div>
  `;
}

/* =========================================================
   CLICK ACTIVITY - OPEN UPDATE POPUP
========================================================= */

async function dashboardOpenActivity(id) {
  const a = window.dashboardActivities.find(x => x.id === id);

  if (!a) {
    toast("Activity not found. Refresh dashboard.");
    return;
  }

  const modal = el("dashboardActivityModal");
  if (!modal) return;

  modal.innerHTML = `
    <div style="
      position:fixed;
      inset:0;
      background:rgba(0,0,0,.55);
      z-index:9999;
      display:flex;
      align-items:center;
      justify-content:center;
      padding:15px;
    ">
      <div style="
        background:white;
        width:100%;
        max-width:600px;
        max-height:90vh;
        overflow-y:auto;
        border-radius:10px;
        padding:22px;
      ">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h3>Update Activity</h3>
          <button onclick="dashboardCloseModal()">✕</button>
        </div>

        <h4>${dbEsc(a.title)}</h4>

        <p style="color:#64748b;font-size:13px">
          ${dbEsc(a.description || "No description")}
        </p>

        <p><b>Created:</b> ${dbDate(a.created_at)}</p>
        <p><b>Target:</b> ${dbDate(a.target_completion)}</p>

        <div style="margin:15px 0">
          <label><b>Status</b></label>
          <select id="dbEditStatus" style="width:100%;padding:10px;margin-top:6px">
            ${[
              "Not Started",
              "In Progress",
              "Completed",
              "On Hold",
              "Completed – Awaiting Review",
              "Closed/Approved"
            ].map(s => `
              <option value="${s}" ${a.status === s ? "selected" : ""}>
                ${s}
              </option>
            `).join("")}
          </select>
        </div>

        <div style="margin:15px 0">
          <label><b>Progress (%)</b></label>
          <input
            id="dbEditProgress"
            type="number"
            min="0"
            max="100"
            value="${dbProgress(a)}"
            style="width:100%;padding:10px;margin-top:6px"
          >
        </div>

        <div style="margin:15px 0">
          <label><b>Action Taken</b></label>
          <textarea id="dbEditAction"
            style="width:100%;min-height:75px;padding:10px;margin-top:6px"
          >${dbEsc(a.action_taken || "")}</textarea>
        </div>

        <div style="margin:15px 0">
          <label><b>Remarks</b></label>
          <textarea id="dbEditRemarks"
            style="width:100%;min-height:65px;padding:10px;margin-top:6px"
          >${dbEsc(a.remarks || "")}</textarea>
        </div>

        <div class="row" style="justify-content:flex-end;gap:10px">
          <button onclick="dashboardCloseModal()">Cancel</button>
          <button class="primary"
            id="dbSaveActivity"
            onclick="dashboardSaveActivity('${a.id}')">
            Save Update
          </button>
        </div>
      </div>
    </div>
  `;
}

function dashboardCloseModal() {
  const modal = el("dashboardActivityModal");
  if (modal) modal.innerHTML = "";
}

/* =========================================================
   SAVE ACTIVITY STATUS / PROGRESS
========================================================= */

async function dashboardSaveActivity(id) {
  const status = el("dbEditStatus").value;
  let progress = Number(el("dbEditProgress").value);

  if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
    toast("Progress must be between 0 and 100.");
    return;
  }

  if (status === "Completed" ||
      status === "Closed/Approved" ||
      status === "Completed – Awaiting Review") {
    progress = 100;
  }

  if (status === "Not Started" && progress > 0) {
    toast("For Not Started status, progress should be 0%.");
    return;
  }

  if (status === "In Progress" && progress === 0) {
    toast("For In Progress status, enter progress above 0%.");
    return;
  }

  const old = window.dashboardActivities.find(a => a.id === id);

  const updateData = {
    status: status,
    progress: progress,
    action_taken: el("dbEditAction").value.trim(),
    remarks: el("dbEditRemarks").value.trim(),
    updated_at: new Date().toISOString()
  };

  if (progress === 100 || status === "Completed") {
    updateData.actual_completion = new Date().toISOString();
  } else if (old && dbIsCompleted(old)) {
    updateData.actual_completion = null;
  }

  const saveButton = el("dbSaveActivity");
  if (saveButton) {
    saveButton.disabled = true;
    saveButton.textContent = "Saving...";
  }

  const { error } = await db
    .from("activities")
    .update(updateData)
    .eq("id", id);

  if (error) {
    toast("Update failed: " + error.message);
    if (saveButton) {
      saveButton.disabled = false;
      saveButton.textContent = "Save Update";
    }
    return;
  }

  toast("Activity updated successfully.");

  dashboardCloseModal();
  await renderDashboard();
}
