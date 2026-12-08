/* STANDARD PLANNER - ENHANCED DASHBOARD */
(function () {
  "use strict";

  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
  const isDone = activity => {
    const status = String(activity.status || "").toLowerCase();
    return status.includes("completed") || status.includes("closed") || Number(activity.progress || 0) >= 100 || !!activity.actual_completion;
  };
  const dateOnly = value => {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : new Date(date.getFullYear(), date.getMonth(), date.getDate());
  };
  const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const dayText = value => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : (typeof fmtShortDate === "function" ? fmtShortDate(date) : date.toLocaleDateString("en-GB"));
  };
  const todayRange = () => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start, end, key: dateKey(start) };
  };

  function hostNode() {
    let node = document.getElementById("dashboard");
    if (!node) {
      const main = document.querySelector("main.content") || document.getElementById("appView");
      if (!main) return null;
      node = document.createElement("section");
      node.id = "dashboard";
      node.className = "page";
      main.appendChild(node);
    }
    return node;
  }

  window.setDashboardWindow = function (days) {
    window._dashboardDays = Number(days) || 7;
    renderDashboardActivityWindow();
  };

  window.setDashboardPendingFilter = function (filter) {
    window._dashboardPendingFilter = filter || "all";
    renderDashboardActivityWindow();
  };

  function isOverdue(activity, today) {
    const target = dateOnly(activity.target_completion);
    return !!target && target < today && !isDone(activity);
  }

  function renderDashboardActivityWindow() {
    const upcomingBox = document.getElementById("dbWindowList");
    const pendingBox = document.getElementById("dbPendingList");
    const rows = window._dashboardRows || [];
    const filter = window._dashboardPendingFilter || "all";
    const today = dateOnly(new Date());
    const end = new Date(today);
    end.setDate(end.getDate() + (window._dashboardDays || 7));
    const days = window._dashboardDays || 7;
    const upcoming = rows.filter(activity => {
      if (!activity.target_completion || isDone(activity)) return false;
      const target = dateOnly(activity.target_completion);
      return target && target >= today && target < end;
    }).sort((a, b) => new Date(a.target_completion) - new Date(b.target_completion));
    if (upcomingBox) upcomingBox.innerHTML = `
      <div class="db-section-heading db-upcoming-heading">
        <h3 style="margin:0"><span class="db-section-icon">📅</span> Upcoming ${days}-day Activities <span class="db-count">${upcoming.length}</span></h3>
        <div class="row">
          <button type="button" onclick="setDashboardWindow(7)" class="${days === 7 ? "primary" : ""}">7 Days</button>
          <button type="button" onclick="setDashboardWindow(14)" class="${days === 14 ? "primary" : ""}">14 Days</button>
          <button type="button" onclick="setDashboardWindow(28)" class="${days === 28 ? "primary" : ""}">28 Days</button>
        </div>
      </div>
      <div class="tablewrap db-table-frame"><table class="db-data-table db-upcoming-table"><thead><tr><th>📌 Activity</th><th>🏢 Department</th><th>📝 Description</th><th>🔖 Status</th><th>📊 Progress</th><th>🎯 Target Date</th></tr></thead>
      <tbody>${upcoming.map(activity => { const progress = Math.max(0, Math.min(100, Number(activity.progress) || 0)); return `<tr><td>${esc(activity.title || "Untitled")}</td><td>${esc(activity.department || "—")}</td><td>${esc(activity.description || "—")}</td><td>${esc(activity.status || "Not Started")}</td><td><div class="db-progress"><span style="width:${progress}%"></span></div>${progress}%</td><td>${dayText(activity.target_completion)}</td></tr>`; }).join("") || `<tr><td colspan="6">No activities have a target date in the next ${days} days.</td></tr>`}</tbody></table></div>`;
    if (!pendingBox) return;
    let pending = rows.filter(activity => !isDone(activity));
    if (filter === "open") pending = pending.filter(activity => !isOverdue(activity, today));
    if (filter === "overdue") pending = pending.filter(activity => isOverdue(activity, today));
    if (filter === "7days") pending = pending.filter(activity => {
      const target = dateOnly(activity.target_completion);
      return target && target >= today && target < end;
    });
    pending.sort((a, b) => {
      const ad = a.target_completion ? new Date(a.target_completion).getTime() : Number.MAX_SAFE_INTEGER;
      const bd = b.target_completion ? new Date(b.target_completion).getTime() : Number.MAX_SAFE_INTEGER;
      return ad - bd;
    });
    const filters = [["all", "All Pending"], ["open", "Open"], ["overdue", "Overdue"], ["7days", "Due in Range"]];
    pendingBox.innerHTML = `
      <div class="db-section-heading db-pending-heading">
        <h3 style="margin:0"><span class="db-section-icon">⏳</span> Pending Activities <span class="db-count">${pending.length}</span></h3>
        <div class="row" style="gap:6px;flex-wrap:wrap;">
          <button type="button" onclick="exportPendingActivitiesExcel()">⬇ Download Pending Excel</button>
          ${filters.map(([key, label]) => `<button type="button" onclick="setDashboardPendingFilter('${key}')" class="${filter === key ? "primary" : ""}">${label}</button>`).join("")}
        </div>
      </div>
      <div class="tablewrap db-table-frame"><table class="db-data-table db-pending-table">
        <thead><tr><th>📌 Activity</th><th>🏢 Department</th><th>📝 Description</th><th>📊 Progress</th><th>🎯 Target Date</th></tr></thead>
        <tbody>${pending.map(activity => {
          const progress = Math.max(0, Math.min(100, Number(activity.progress) || 0));
          return `<tr>
            <td><a href="javascript:void(0)" onclick="openUpdate('${esc(activity.id)}')">${esc(activity.title || "Untitled")}</a></td>
            <td>${esc(activity.department || "—")}</td>
            <td>${esc(activity.description || "—")}</td>
            <td><div class="db-progress"><span style="width:${progress}%"></span></div>${progress}%</td>
            <td>${dayText(activity.target_completion)}</td>
          </tr>`;
        }).join("") || '<tr><td colspan="5">No activities match this filter.</td></tr>'}</tbody>
      </table></div>`;
  }

  window.showTodayAgendaPopup = async function () {
    const profile = window.currentProfile;
    const user = window.currentUser;
    if (!window.db || !profile?.organization_id || !user?.id) return;
    // Show once per successful login, not merely once per calendar day.
    if (window._todayAgendaShownForLogin) return;

    const { start, end, key } = todayRange();
    try {
      const [{ data: targets, error: targetError }, { data: completedRows, error: completedError }, { data: notes, error: noteError }] = await Promise.all([
        db.from("activities").select("id,title,department,status,target_completion,assigned_to")
          .eq("organization_id", profile.organization_id)
          .gte("target_completion", start.toISOString()).lt("target_completion", end.toISOString()),
        db.from("activities").select("id,title,department,description,created_at,actual_completion,status,progress")
          .eq("organization_id", profile.organization_id)
          .gte("actual_completion", start.toISOString()).lt("actual_completion", end.toISOString()),
        db.from("calendar_notes").select("id,title,note,result,note_date,entry_type,status,created_at,updated_at")
          .eq("organization_id", profile.organization_id).eq("note_date", key).order("created_at", { ascending: true })
      ]);
      if (targetError) throw targetError;
      if (completedError) throw completedError;
      if (noteError) throw noteError;

      const canSee = activity => typeof activityVisibleToCurrentUser !== "function" || activityVisibleToCurrentUser(activity);
      const due = (targets || []).filter(canSee);
      const completed = (completedRows || []).filter(activity => isDone(activity) && canSee(activity));
      const reminders = notes || [];
      window._todayAgendaShownForLogin = true;

      document.getElementById("todayAgendaModal")?.remove();
      const modal = document.createElement("div");
      modal.id = "todayAgendaModal";
      modal.style.cssText = "position:fixed;inset:0;background:#0f172a99;z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px;";
      modal.innerHTML = `
        <div style="background:var(--card,#fff);color:var(--text,#0f172a);width:min(760px,100%);max-height:88vh;overflow:auto;border-radius:14px;padding:22px;box-shadow:0 20px 60px #0004">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
            <div><h2 style="margin:0">📌 Today’s Notes, Reminders & Activities</h2><div class="muted">${start.toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}</div></div>
            <button type="button" onclick="document.getElementById('todayAgendaModal')?.remove()" aria-label="Close" style="font-size:22px;border:0;background:transparent;cursor:pointer">×</button>
          </div>
          <h3 style="margin:18px 0 8px">🎯 Activities with target date today (${due.length})</h3>
          ${due.map(activity => `<div style="padding:10px;border:1px solid #bfdbfe;background:#eff6ff;border-radius:8px;margin:6px 0"><strong>${esc(activity.title || "Untitled activity")}</strong><div class="muted">${esc(activity.department || "No department")} · ${esc(activity.status || "Not Started")}</div></div>`).join("") || '<p class="muted">No activities have a target date today.</p>'}
          <h3 style="margin:18px 0 8px">✅ Activities completed today (${completed.length})</h3>
          ${completed.map(activity => `<div style="padding:10px;border:1px solid #bbf7d0;background:#f0fdf4;border-radius:8px;margin:6px 0"><strong>${esc(activity.title || "Untitled activity")}</strong><div>${esc(activity.description || "No description")}</div><div class="muted">${esc(activity.department || "No department")} · Created: ${dayText(activity.created_at)} · Completed: ${dayText(activity.actual_completion)}</div></div>`).join("") || '<p class="muted">No activities completed today.</p>'}
          <h3 style="margin:18px 0 8px">🔔 Today’s Notes & Reminders (${reminders.length})</h3>
          ${reminders.map(note => `<div style="padding:10px;border:1px solid #fcd34d;background:#fffbeb;border-radius:8px;margin:6px 0"><strong>${note.entry_type === "Note" ? "📝 Note" : "🔔 Reminder"}: ${esc(note.title)}</strong><span style="margin-left:8px;font-size:12px;">[${esc(note.status || "Open")}]</span><div>${esc(note.note || "")}</div>${note.result ? `<div style="margin-top:5px"><strong>Result / Update:</strong> ${esc(note.result)}</div>` : ""}</div>`).join("") || '<p class="muted">No notes or reminders scheduled for today.</p>'}
          <div style="display:flex;justify-content:flex-end;margin-top:18px;gap:8px"><button type="button" onclick="document.getElementById('todayAgendaModal')?.remove();loadPage('notesReminders')">Open Notes & Reminders</button><button class="primary" type="button" onclick="document.getElementById('todayAgendaModal')?.remove()">Got it</button></div>
        </div>`;
      modal.addEventListener("click", event => { if (event.target === modal) modal.remove(); });
      document.body.appendChild(modal);
    } catch (error) {
      console.warn("Today agenda popup could not load:", error.message || error);
    }
  };

  window.renderDashboard = async function () {
    const host = hostNode();
    if (!host) return;
    host.classList.remove("hidden");
    if (!window.db || !window.currentUser || !window.currentProfile?.organization_id) {
      host.innerHTML = '<div class="card">Session or database is not ready. Please sign in again.</div>';
      return;
    }
    host.innerHTML = '<div class="card">Loading dashboard…</div>';
    try {
      const profile = window.currentProfile;
      const role = String(profile.role || "").toLowerCase();
      const [{ data, error }, { data: people }, { data: holidayRows, error: holidayError }, { data: noteRows, error: notesError }] = await Promise.all([
        db.from("activities").select("*").eq("organization_id", profile.organization_id).order("created_at", { ascending: false }),
        db.from("profiles").select("id,full_name,login_id").eq("organization_id", profile.organization_id),
        db.from("calendar_holidays").select("holiday_date,start_date,end_date,name,type").eq("organization_id", profile.organization_id),
        db.from("calendar_notes").select("id,title,note,note_date,entry_type,status,created_at").eq("organization_id", profile.organization_id).order("note_date", { ascending: true })
      ]);
      if (error) throw error;
      if (holidayError) throw holidayError;
      if (notesError) throw notesError;
      window._dashboardCalendarNotes = noteRows || [];

      const fetched = data || [];
      const rows = ["master", "organization_admin", "manager"].includes(role)
        ? fetched
        : fetched.filter(activity => typeof activityVisibleToCurrentUser !== "function" || activityVisibleToCurrentUser(activity));
      window._dashboardRows = rows;
      window._dashboardDays = window._dashboardDays || 7;
      window._dashboardPendingFilter = window._dashboardPendingFilter || "all";

      const today = dateOnly(new Date());
      const todayDone = rows.filter(activity => isDone(activity) && activity.actual_completion && dateOnly(activity.actual_completion)?.getTime() === today.getTime());
      const countDone = rows.filter(isDone).length;
      const overdue = rows.filter(activity => activity.target_completion && !isDone(activity) && dateOnly(activity.target_completion) < today).length;
      const inProgress = rows.filter(activity => String(activity.status || "").toLowerCase().includes("progress") && !isOverdue(activity, today)).length;
      const notStarted = rows.filter(activity => String(activity.status || "").toLowerCase().includes("not started") && !isOverdue(activity, today)).length;
      const avg = rows.length ? Math.round(rows.reduce((total, activity) => total + Math.max(0, Math.min(100, Number(activity.progress) || 0)), 0) / rows.length) : 0;
      const statusGroups = [["Completed", countDone, "#16a34a"], ["In Progress", inProgress, "#2563eb"], ["Not Started", notStarted, "#94a3b8"], ["Overdue", overdue, "#dc2626"]];
      const max = Math.max(1, ...statusGroups.map(item => item[1]));

      window._ganttRows = rows;
      window._ganttUserMap = {};
      (people || []).forEach(person => { window._ganttUserMap[person.id] = person; });
      window._ganttHolidayMap = {};
      (holidayRows || []).forEach(holiday => {
        const startDate = holiday.start_date || holiday.holiday_date;
        const endDate = holiday.end_date || holiday.holiday_date;
        if (!startDate || !endDate) return;
        const cursor = new Date(`${startDate}T00:00:00`);
        const last = new Date(`${endDate}T00:00:00`);
        while (cursor <= last) {
          const key = dateKey(cursor);
          window._ganttHolidayMap[key] = { name: holiday.name || "Holiday", type: holiday.type || "Company Holiday" };
          cursor.setDate(cursor.getDate() + 1);
        }
      });

      host.innerHTML = `
        <div class="db-wrap">
          <section class="db-hero">
            <div class="db-hero-art" aria-hidden="true"><span>📋</span><span>📈</span><span>🎯</span></div>
            <div class="db-hero-copy"><div class="db-eyebrow">WORKSPACE OVERVIEW</div><h2>✨ Activity Dashboard</h2><div class="db-hero-subtitle">Organization-wide progress and schedule overview</div></div>
            <div class="db-hero-actions"><button class="db-action-calendar" onclick="loadPage('calendar')">🗓️ Open Calendar</button><button class="db-action-notes" onclick="loadPage('notesReminders')">🔔 Notes & Reminders</button><button class="db-action-reports" onclick="loadPage('reports')">📊 Summary Reports</button></div>
          </section>
          <section class="db-kpi-section"><div class="db-section-label">AT A GLANCE <span>✦</span></div><div class="grid db-kpis">
            <div class="card db-kpi-card db-kpi-total"><div class="db-kpi-top"><span class="db-kpi-icon">📋</span><span class="db-kpi-caption">WORKLOAD</span></div><div class="muted">Total Activities</div><div class="kpi">${rows.length}</div><div class="db-kpi-foot">All visible activities</div></div>
            <div class="card db-kpi-card db-kpi-completed"><div class="db-kpi-top"><span class="db-kpi-icon">✅</span><span class="db-kpi-caption">FINISHED</span></div><div class="muted">Completed</div><div class="kpi">${countDone}</div><div class="db-kpi-foot">Successfully completed</div></div>
            <div class="card db-kpi-card db-kpi-progress"><div class="db-kpi-top"><span class="db-kpi-icon">🚀</span><span class="db-kpi-caption">ACTIVE</span></div><div class="muted">In Progress</div><div class="kpi">${inProgress}</div><div class="db-kpi-foot">Currently moving forward</div></div>
            <div class="card db-kpi-card db-kpi-overdue"><div class="db-kpi-top"><span class="db-kpi-icon">⚠️</span><span class="db-kpi-caption">ATTENTION</span></div><div class="muted">Overdue</div><div class="kpi">${overdue}</div><div class="db-kpi-foot">Needs follow-up</div></div>
            <div class="card db-kpi-card db-kpi-average"><div class="db-kpi-top"><span class="db-kpi-icon">🏆</span><span class="db-kpi-caption">PERFORMANCE</span></div><div class="muted">Average Progress</div><div class="kpi">${avg}%</div><div class="db-progress"><span style="width:${avg}%"></span></div><div class="db-kpi-foot">Across ${rows.length} activities</div></div>
          </div></section>
          <section class="db-distribution-section"><div class="db-section-label">PROGRESS & PERFORMANCE <span>✦</span></div><div class="grid db-visuals">
            <div class="card db-panel db-distribution-panel"><div class="db-panel-heading"><span class="db-panel-icon">📊</span><div><h3>Overall Status Distribution</h3><p>Activity status breakdown</p></div></div>${statusGroups.map(([label, count, color], index) => `<div class="db-bar-row db-status-row db-status-${index}"><span>${label}</span><div class="db-bar"><i style="width:${Math.round(count / max * 100)}%;background:${color};"></i></div><b>${count}</b></div>`).join("")}</div>
            <div class="card db-panel db-completion-panel"><div class="db-panel-heading"><span class="db-panel-icon">🎯</span><div><h3>Completion Overview</h3><p>Average progress achieved</p></div></div><div class="db-ring" style="--pct:${avg * 3.6}deg"><div><strong>${avg}%</strong><small>Average progress</small></div></div><div class="muted db-completion-caption">Based on ${rows.length} activities</div></div>
          </div></section>
          <section class="db-gantt-section"><div class="card db-gantt-card"><div id="ganttContainer"></div></div></section>
          <section class="db-gantt-section db-notes-gantt-section"><div class="card db-gantt-card"><div id="notesRemindersGanttContainer"></div></div></section>
          <section class="card db-today-card"><div class="db-section-heading"><h3><span class="db-section-icon">🏅</span> Today’s Completed Activities <span class="db-count">${todayDone.length}</span></h3><span class="badge badge-green">📅 ${today.toLocaleDateString("en-GB")}</span></div>
            <div class="tablewrap db-table-frame"><table class="db-data-table"><thead><tr><th>📌 Activity</th><th>📝 Description</th><th>🏢 Department</th><th>🗓️ Created Date</th><th>✅ Completed Date</th></tr></thead>
              <tbody>${todayDone.map(activity => `<tr><td>${esc(activity.title || "Untitled")}</td><td>${esc(activity.description || "—")}</td><td>${esc(activity.department || "—")}</td><td>${dayText(activity.created_at)}</td><td>${dayText(activity.actual_completion)}</td></tr>`).join("") || '<tr><td colspan="5">No activities marked completed today.</td></tr>'}</tbody>
            </table></div>
          </section>
          <section class="card db-list-card db-upcoming-card" id="dbWindowList"></section>
          <section class="card db-list-card db-pending-card" id="dbPendingList"></section>
        </div>`;

      renderDashboardActivityWindow();
      if (typeof renderGanttSection === "function") {
        window._ganttDays = 28;
        renderGanttSection();
      }
      renderNotesRemindersGantt();
      await window.showTodayAgendaPopup?.();
    } catch (error) {
      console.error("Dashboard load error:", error);
      host.innerHTML = `<div class="card">Unable to load dashboard: ${esc(error.message || error)}</div>`;
    }
  };
})();


window.setNotesRemindersGanttRange = function (days) {
  window._notesGanttDays = Number(days) || 28;
  window.renderNotesRemindersGantt();
};

window.renderNotesRemindersGantt = function () {
  // Self-contained date-key formatter: this function is outside the dashboard IIFE.
  const notesGanttDateKey = value => {
    const date = value instanceof Date ? value : new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  };
  const container = document.getElementById("notesRemindersGanttContainer");
  if (!container) return;
  const daysCount = Number(window._notesGanttDays) || 28;
  window._notesGanttDays = daysCount;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - 2);
  const columns = Array.from({ length: daysCount }, (_, index) => {
    const date = new Date(start); date.setDate(date.getDate() + index);
    return { date, key: notesGanttDateKey(date), today: date.getTime() === today.getTime() };
  });
  const entries = window._dashboardCalendarNotes || [];
  const notes = entries.filter(row => String(row.entry_type || "").toLowerCase() === "note");
  const reminders = entries.filter(row => String(row.entry_type || "").toLowerCase() !== "note");
  const makeRow = (label, icon, rows, tone) => `<tr>
    <th style="position:sticky;left:0;z-index:2;min-width:190px;text-align:left;background:${tone};">${icon} ${label}</th>
    ${columns.map(column => {
      const matches = rows.filter(row => String(row.note_date || "").slice(0, 10) === column.key);
      const count = matches.length;
      return `<td style="min-width:46px;text-align:center;padding:4px;background:${column.today ? "#eff6ff" : "#fff"};">
        ${count ? `<button type="button" title="${count} ${label.toLowerCase()} on ${column.key}. Open Notes & Reminders" onclick="loadPage('notesReminders')" style="width:34px;height:30px;border-radius:8px;border:1px solid ${tone};background:${tone};font-weight:700;cursor:pointer;">${icon}${count > 1 ? `<small style="display:block;font-size:9px;line-height:9px;">${count}</small>` : ""}</button>` : `<span style="display:block;height:30px;border:1px solid #edf2f7;border-radius:7px;background:#fafcff;"></span>`}
      </td>`;
    }).join("")}
  </tr>`;
  container.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
    <div><h3 style="margin:0;">📝 Notes &amp; 🔔 Reminders Timeline</h3><span class="small">Separate rows aligned with the Activity Gantt dates. Select a marker to open the Notes &amp; Reminders module.</span></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><button type="button" onclick="setNotesRemindersGanttRange(7)" class="${daysCount === 7 ? "primary" : ""}">7 Days</button><button type="button" onclick="setNotesRemindersGanttRange(14)" class="${daysCount === 14 ? "primary" : ""}">14 Days</button><button type="button" onclick="setNotesRemindersGanttRange(28)" class="${daysCount === 28 ? "primary" : ""}">28 Days</button><span class="small" style="padding:6px 9px;border:1px solid #cbd5e1;border-radius:7px;background:#f8fafc;">📝 ${notes.length} Notes</span><span class="small" style="padding:6px 9px;border:1px solid #fcd34d;border-radius:7px;background:#fffbeb;">🔔 ${reminders.length} Reminders</span></div>
  </div><div class="tablewrap"><table><thead><tr><th style="position:sticky;left:0;background:#f8fafc;z-index:3;min-width:190px;">Type</th>${columns.map(column => `<th style="text-align:center;min-width:46px;padding:6px 4px;${column.today ? "background:#2563eb;color:#fff;" : ""}"><div style="font-size:10px;">${column.today ? "TODAY" : column.date.toLocaleDateString(undefined,{weekday:"short"})}</div><div style="font-size:11px;">${column.date.toLocaleDateString(undefined,{day:"2-digit",month:"short"})}</div></th>`).join("")}</tr></thead><tbody>${makeRow("Reminders","🔔",reminders,"#fef3c7")}${makeRow("Notes","📝",notes,"#dbeafe")}</tbody></table></div>`;
};


window.exportPendingActivitiesExcel = function () {
  const table = document.querySelector("#dbPendingList .tablewrap table");
  if (!table) { alert("Pending activities table is not available to export."); return; }
  const today = new Date().toISOString().slice(0, 10);
  const filterName = ({ all: "All_Pending", open: "Open", overdue: "Overdue", "7days": "Due_In_Range" })[window._dashboardPendingFilter || "all"] || "All_Pending";
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"><style>table{border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt}th{background:#1e293b;color:#fff;border:1px solid #cbd5e1;padding:8px;text-align:left}td{border:1px solid #cbd5e1;padding:7px;vertical-align:top;mso-number-format:"\@"}</style></head><body><h3>Pending Activities (${today})</h3><p>Filter: ${filterName.replace(/_/g, " ")}</p>${table.outerHTML}</body></html>`;
  const blob = new Blob(["\uFEFF" + html], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = `Pending_Activities_${filterName}_${today}.xls`;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
};
