/* =========================================================
   STANDARD PLANNER - MONTHLY CALENDAR & HOLIDAY MODULE
   calendar.js (Part 1 of 5)
   ========================================================= */

(function () {
  "use strict";

  const CAL_STYLE_ID = "standardPlannerCalendarStyles";

  function calEl(id) {
    return document.getElementById(id);
  }

  function calDb() {
    if (typeof db !== "undefined" && db) return db;
    return window.db || null;
  }

  function calUser() {
    if (typeof currentUser !== "undefined" && currentUser) return currentUser;
    return window.currentUser || null;
  }

  function calProfile() {
    if (typeof currentProfile !== "undefined" && currentProfile) return currentProfile;
    return window.currentProfile || null;
  }

  function calEsc(value) {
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

  function calDate(value) {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function calDateKey(value) {
    const d = value instanceof Date ? value : calDate(value);
    if (!d) return "";
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0")
    ].join("-");
  }

  function calTodayKey() {
    return calDateKey(new Date());
  }

  function calIsCompleted(a) {
    const st = String(a.status || "").toLowerCase();
    return st.includes("completed") || st.includes("closed") || Number(a.progress || 0) >= 100;
  }

  function calCanManageHolidays() {
    const role = String(calProfile()?.role || "").toLowerCase();
    return ["master", "organization_admin", "manager"].includes(role);
  }

  function calHolidayStorageKey() {
    const orgId = calProfile()?.organization_id || "default";
    return `sp_org_holidays_${orgId}`;
  }

  function calGetCustomHolidays() { return window._calendarState?.customHolidays || []; }
  function calSaveCustomHolidays(list) { if (window._calendarState) window._calendarState.customHolidays = list; }
  async function calLoadOrganizationCalendarData() {
    const client = calDb(); const orgId = calProfile()?.organization_id;
    if (!client || !orgId) return;
    const [holidays, notes] = await Promise.all([
      client.from("calendar_holidays").select("id,holiday_date,start_date,end_date,name,type,created_at").eq("organization_id", orgId).order("start_date"),
      client.from("calendar_notes").select("id,note_date,title,note,result,entry_type,status,created_at,updated_at,created_by").eq("organization_id", orgId).order("note_date")
    ]);
    if (holidays.error) throw holidays.error;
    if (notes.error) throw notes.error;
    window._calendarState.customHolidays = (holidays.data || []).map(h => ({id:h.id,startDate:h.start_date||h.holiday_date,endDate:h.end_date||h.holiday_date,date:h.start_date||h.holiday_date,name:h.name,type:h.type||"Company Holiday",custom:true}));
    window._calendarState.notes = notes.data || [];
  }

  function calGetHolidaysForMonth(year, monthIndex) {
    const map = {};
    const mm = String(monthIndex + 1).padStart(2, "0");

    // Calendar displays only holidays saved by an administrator.
    // Public holidays and company holidays are both stored in calendar_holidays.
    calGetCustomHolidays().forEach((h) => {
      const start = h.startDate || h.date;
      const end = h.endDate || h.date;
      if (!start || !end) return;

      const cursor = new Date(`${start}T00:00:00`);
      const last = new Date(`${end}T00:00:00`);

      while (cursor <= last) {
        const key = calDateKey(cursor);
        if (key.startsWith(`${year}-${mm}-`)) {
          if (!map[key]) map[key] = [];
          map[key].push({
            name: h.name,
            type: h.type || "Company Holiday",
            custom: true,
            id: h.id
          });
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    });

    return map;
  }
    /* calendar.js (Part 2 of 5) */

  function calInjectStyles() {
    if (calEl(CAL_STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = CAL_STYLE_ID;
    style.textContent = `
      .cal-wrap { display:flex; flex-direction:column; gap:16px; }
      .cal-header { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; }
      .cal-header h2 { margin:0; }
      .cal-nav { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
      .cal-month-title { font-size:18px; font-weight:700; min-width:165px; text-align:center; }
      .cal-btn { border:1px solid var(--border,#cbd5e1); background:var(--card,#fff); color:inherit; border-radius:7px; padding:7px 12px; font-size:13px; font-weight:600; cursor:pointer; }
      .cal-btn:hover { background:#f1f5f9; }
      .cal-btn.primary { background:var(--primary,#2563eb); color:#fff; border-color:var(--primary,#2563eb); }
      .cal-btn.primary:hover { opacity:.92; }
      .cal-legend { display:flex; flex-wrap:wrap; gap:12px; font-size:12px; background:var(--card,#fff); border:1px solid var(--border,#e2e8f0); border-radius:10px; padding:10px 14px; }
      .cal-leg-item { display:inline-flex; align-items:center; gap:6px; font-weight:500; }
      .cal-swatch { width:12px; height:12px; border-radius:3px; display:inline-block; border:1px solid #0000001a; }
      .cal-swatch.holiday { background:#fee2e2; border-color:#ef4444; }
      .cal-swatch.weekend { background:#fef9c3; border-color:#eab308; }
      .cal-swatch.planned { background:#dbeafe; border-color:#3b82f6; }
      .cal-swatch.target { background:#f3e8ff; border-color:#9333ea; }
      .cal-swatch.done { background:#dcfce7; border-color:#16a34a; }
      .cal-swatch.overdue { background:#fecaca; border-color:#dc2626; }
      .cal-grid-shell { background:var(--card,#fff); border:1px solid var(--border,#cbd5e1); border-radius:12px; overflow-x:auto; }
      .cal-grid { display:grid; grid-template-columns:repeat(7,minmax(115px,1fr)); min-width:805px; }
      .cal-dow { background:var(--surface,#f8fafc); padding:10px 8px; text-align:center; font-size:12px; font-weight:700; color:#475569; border-bottom:1px solid var(--border,#cbd5e1); border-right:1px solid var(--border,#e2e8f0); }
      .cal-dow.sun { color:#dc2626; background:#fef2f2; }
      .cal-cell { min-height:112px; padding:6px; border-bottom:1px solid var(--border,#e2e8f0); border-right:1px solid var(--border,#e2e8f0); display:flex; flex-direction:column; gap:4px; cursor:pointer; transition:background .15s ease; position:relative; }
      .cal-cell:hover { filter:brightness(0.97); }
      .cal-cell.other-month { background:#f8fafc; opacity:.55; }
      .cal-cell.weekend { background:#fefce8; }
      .cal-cell.holiday-cell { background:#fef2f2; }
      .cal-cell.today { box-shadow:inset 0 0 0 2px #2563eb; }
      /* Audit dates: blue upper-left = planned; green lower-right = actual. */
      .cal-cell.audit-planned-day::before,.cal-cell.audit-actual-day::after,.cal-cell.audit-target-day .cal-day-num::after { content:"";position:absolute;inset:0;pointer-events:none;z-index:0; }
      .cal-cell.audit-planned-day::before { background:#60a5fa55;clip-path:polygon(0 0,100% 0,0 100%); }
      .cal-cell.audit-actual-day::after { background:#4ade8055;clip-path:polygon(100% 0,100% 100%,0 100%); }
      .cal-cell.audit-target-day .cal-day-num::after { content:" 🎯";font-size:10px; }
      .cal-cell.audit-start-day { outline:2px solid #f59e0b;outline-offset:-3px; }
      .cal-day-top,.cal-pill,.cal-more { position:relative;z-index:1; }
      .cal-pill.audit-planned { background:#dbeafe;color:#1e40af;border-left:3px solid #2563eb; }
      .cal-pill.audit-actual { background:#dcfce7;color:#166534;border-left:3px solid #16a34a; }
      .cal-pill.audit-start { background:#fef3c7;color:#92400e;border-left:3px solid #d97706; }
      .cal-cell.selected { box-shadow:inset 0 0 0 2.5px #0f172a; }
      .cal-day-top { display:flex; justify-content:space-between; align-items:center; font-size:12px; font-weight:700; }
      .cal-day-num { width:24px; height:24px; display:inline-flex; align-items:center; justify-content:center; border-radius:50%; }
      .cal-cell.today .cal-day-num { background:#2563eb; color:#fff; }
      .cal-cell.holiday-cell .cal-day-num { color:#dc2626; }
      .cal-pill { font-size:11px; padding:2px 6px; border-radius:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:600; line-height:1.35; }
      .cal-pill.holiday { background:#fee2e2; color:#991b1b; border-left:3px solid #dc2626; }
      .cal-pill.planned { background:#dbeafe; color:#1e40af; border-left:3px solid #2563eb; }
      .cal-pill.target { background:#f3e8ff; color:#6b21a8; border-left:3px solid #9333ea; }
      .cal-pill.done { background:#dcfce7; color:#166534; border-left:3px solid #16a34a; }
      .cal-pill.overdue { background:#fecaca; color:#7f1d1d; border-left:3px solid #b91c1c; }
      .cal-more { font-size:10px; color:#64748b; font-weight:600; padding-left:2px; }
      .cal-detail-card { background:var(--card,#fff); border:1px solid var(--border,#cbd5e1); border-radius:12px; padding:16px; }
      .cal-detail-card h3 { margin:0 0 12px; font-size:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; }
      .cal-detail-list { display:flex; flex-direction:column; gap:8px; }
      .cal-detail-item { padding:10px 12px; border-radius:8px; border:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; }
      .cal-detail-item.holiday { background:#fef2f2; border-color:#fecaca; }
      .cal-detail-item.planned { background:#eff6ff; border-color:#bfdbfe; }
      .cal-detail-item.target { background:#faf5ff; border-color:#e9d5ff; }
      .cal-detail-item.done { background:#f0fdf4; border-color:#bbf7d0; }
      .cal-detail-item.overdue { background:#fef2f2; border-color:#fca5a5; }
      .cal-modal-bg { position:fixed; inset:0; background:#00000075; z-index:9999; display:flex; align-items:center; justify-content:center; padding:16px; }
      .cal-modal { background:var(--card,#fff); width:min(440px,100%); border-radius:12px; padding:20px; box-shadow:0 12px 30px #00000030; }
      .cal-field { display:flex; flex-direction:column; gap:5px; margin:12px 0; }
      .cal-field input, .cal-field select, .cal-field textarea { padding:9px; border:1px solid #cbd5e1; border-radius:6px; font-size:13px; font-family:inherit; }
      .cal-field textarea { min-height:76px; resize:vertical; }
    `;
    document.head.appendChild(style);
  }
    /* calendar.js (Part 3 of 5) */

  function calClassifyActivityOnDay(activity, dayKey, todayKey) {
    const targetKey = calDateKey(activity.target_completion);
    const completedKey = calDateKey(activity.actual_completion);
    const title = activity.title || "Activity";

    // Calendar shows only the two meaningful milestones: target date and actual completion date.
    // It no longer fills every intermediate day with D1 / D2 / D3 follow-up labels.
    if (completedKey && completedKey === dayKey && targetKey === dayKey) {
      return { kind: "done", icon: "✅🎯", label: `${title} (Target & Completed)` };
    }
    if (completedKey && completedKey === dayKey) {
      return { kind: "done", icon: "✅", label: `${title} (Completed)` };
    }
    if (targetKey && targetKey === dayKey) {
      const overdue = !calIsCompleted(activity) && targetKey < todayKey;
      return overdue
        ? { kind: "overdue", icon: "⚠️", label: `Overdue Target: ${title}` }
        : { kind: "target", icon: "🎯", label: `Target: ${title}` };
    }
    return null;
  }

  function calRenderDayDetails(dateKey) {
    const box = calEl("calendarDayDetails");
    if (!box) return;

    const state = window._calendarState || {};
    const activities = state.activities || [];
    const holidaysMap = state.holidaysMap || {};
    const todayKey = calTodayKey();

    const d = calDate(dateKey + "T00:00:00");
    const niceDate = d
      ? d.toLocaleDateString("en-GB", {
          weekday: "long",
          day: "2-digit",
          month: "long",
          year: "numeric"
        })
      : dateKey;

    const dayHolidays = holidaysMap[dateKey] || [];
    const isSunday = d && d.getDay() === 0;

    const dayItems = [];
    const auditItems = [];
    (state.audits || []).forEach(a => {
      const plannedFromKey = calDateKey(a.audit_date);
      const plannedToKey = calDateKey(a.planned_to_date || a.audit_date);
      const actualStartKey = calDateKey(a.actual_start_date);
      const actualKey = calDateKey(a.actual_completed_date);
      if (plannedFromKey && plannedToKey && dateKey >= plannedFromKey && dateKey <= plannedToKey) auditItems.push({ audit:a, kind:"planned" });
      if (actualStartKey === dateKey) auditItems.push({ audit:a, kind:"actual-start" });
      if (actualKey === dateKey) auditItems.push({ audit:a, kind:"actual" });
      if (calDateKey(a.audit_target_date) === dateKey) auditItems.push({ audit:a, kind:"audit-target" });
    });
    activities.forEach(a => {
      const match = calClassifyActivityOnDay(a, dateKey, todayKey);
      if (match) dayItems.push({ activity: a, match });
    });

    let html = `<h3>
      <span>Schedule & Holidays — ${calEsc(niceDate)}</span>
      <span class="row" style="gap:6px;">${calCanManageHolidays() ? `<button class="cal-btn" onclick="calendarOpenAddHoliday('${calEsc(dateKey)}')">+ Add Holiday</button>` : ""}<button class="cal-btn primary" onclick="calendarOpenAddNote('${calEsc(dateKey)}')">+ Add Note / Reminder</button></span>
    </h3><div class="cal-detail-list">`;

    if (isSunday) {
      html += `<div class="cal-detail-item" style="background:#fefce8;border-color:#fde047;">
        <div><strong>☀️ Weekly Off (Sunday)</strong><div style="font-size:12px;color:#713f12;">Standard weekend holiday</div></div>
      </div>`;
    }

    dayHolidays.forEach(h => {
      html += `<div class="cal-detail-item holiday">
        <div><strong>🏖️ ${calEsc(h.name)}</strong><div style="font-size:12px;color:#991b1b;">${calEsc(h.type)}</div></div>
        ${h.custom && calCanManageHolidays() ? `<button class="cal-btn" onclick="calendarDeleteHoliday('${calEsc(h.id)}')">Remove</button>` : ""}
      </div>`;
    });

    (state.notes || []).filter(n => n.note_date === dateKey).forEach(n => {
      const canEdit = n.created_by === calUser()?.id || calCanManageHolidays();
      const createdText = n.created_at ? fmtShortDate(n.created_at) : "—";
      html += `<div class="cal-detail-item" style="background:#fffbeb;border-color:#fcd34d;">
        <div style="min-width:220px;flex:1;">
          <strong>${n.entry_type === "Note" ? "📝 Note" : "🔔 Reminder"}: ${calEsc(n.title)}</strong>
          <div style="font-size:12px;color:#92400e;">Created: ${createdText} | Date: ${calEsc(n.note_date)} | Status: ${calEsc(n.status || "Open")}</div>
          <div style="font-size:13px;margin-top:4px;">${calEsc(n.note || "—")}</div>
          ${n.result ? `<div style="font-size:12px;color:#166534;margin-top:5px;"><strong>Result / Update:</strong> ${calEsc(n.result)}</div>` : `<div style="font-size:12px;color:#64748b;margin-top:5px;">Result / Update: Not entered</div>`}
        </div>
        ${canEdit ? `<div class="row" style="gap:6px;"><button class="cal-btn" onclick="calendarOpenAddNote('${calEsc(dateKey)}','${calEsc(n.id)}')">Update</button><button class="cal-btn" onclick="calendarDeleteNote('${calEsc(n.id)}')">Delete</button></div>` : ""}
      </div>`;
    });

    auditItems.forEach(({ audit, kind }) => {
      const isPlanned = kind === "planned";
      const isActualStart = kind === "actual-start";
      const isTarget = kind === "audit-target";
      const heading = isPlanned ? "🗓️ Planned Audit" : isActualStart ? "🟠 Actual Audit Started" : isTarget ? "🎯 Audit Target Completion" : "✅ Actual Audit Completed";
      const badgeClass = isPlanned ? "badge-blue" : isActualStart ? "badge-amber" : isTarget ? "badge-purple" : "badge-green";
      const badgeText = isPlanned ? "Planned period" : isActualStart ? "Actual start date" : isTarget ? "Audit target date" : "Actual completion date";
      html += `<div class="cal-detail-item ${isPlanned ? "planned" : "done"}">
        <div>
          <strong>${heading}: ${calEsc(audit.audit_title || "Untitled Audit")}</strong>
          <div style="font-size:12px;color:#475569;">Type: ${calEsc(audit.audit_type || "-")} | Status: ${calEsc(audit.audit_status || "Planned")} | Planned: ${calEsc(calDateKey(audit.audit_date))} to ${calEsc(calDateKey(audit.planned_to_date || audit.audit_date))}</div>
        </div>
        <span class="badge ${badgeClass}">${badgeText}</span>
      </div>`;
    });

    dayItems.forEach(({ activity, match }) => {
      const targetTxt = activity.target_completion
        ? fmtShortDate(activity.target_completion)
        : "-";
      const completedTxt = activity.actual_completion
        ? fmtShortDate(activity.actual_completion)
        : "-";
      html += `<div class="cal-detail-item ${match.kind}">
        <div>
          <strong>${match.icon} ${calEsc(activity.title || "Untitled Activity")}</strong>
          <div style="font-size:12px;color:#475569;">
            Type: ${calEsc(activity.activity_type || "-")} | Status: ${calEsc(activity.status || "Not Started")} (${Number(activity.progress || 0)}%) | Target: ${targetTxt} | Completed: ${completedTxt}
          </div>
          ${activity.description ? `<div style="font-size:12px;color:#64748b;margin-top:2px;">${calEsc(activity.description)}</div>` : ""}
        </div>
        ${typeof window.dashboardOpenActivity === "function" ? `<button class="cal-btn" onclick="dashboardOpenActivity('${calEsc(activity.id)}')">Update</button>` : ""}
      </div>`;
    });

    if (!isSunday && !dayHolidays.length && !dayItems.length && !auditItems.length && !(state.notes || []).some(n => n.note_date === dateKey)) {
      html += `<div style="color:#64748b;font-size:13px;">No holidays, target dates, completed activities, notes or reminders for this date.</div>`;
    }

    html += `</div>`;
    box.innerHTML = html;
  }
    /* calendar.js (Part 4 of 5) */

  function calBuildGrid() {
    const state = window._calendarState;
    const { year, month, activities, selectedDate } = state;
    const todayKey = calTodayKey();
    const holidaysMap = calGetHolidaysForMonth(year, month);
    state.holidaysMap = holidaysMap;

    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

    const dows = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
      .map((d, idx) => `<div class="cal-dow ${idx === 0 ? "sun" : ""}">${d}</div>`)
      .join("");

    let cells = "";
    for (let i = 0; i < totalCells; i++) {
      const cellDate = new Date(year, month, 1 - startWeekday + i);
      const cellKey = calDateKey(cellDate);
      const inMonth = cellDate.getMonth() === month;
      const isSunday = cellDate.getDay() === 0;
      const isToday = cellKey === todayKey;
      const isSelected = cellKey === selectedDate;
      const dayHolidays = holidaysMap[cellKey] || [];

      const events = [];
      const plannedAudits = (state.audits || []).filter(a => { const from=calDateKey(a.audit_date), to=calDateKey(a.planned_to_date || a.audit_date); return from && to && cellKey >= from && cellKey <= to; });
      const actualStartAudits = (state.audits || []).filter(a => calDateKey(a.actual_start_date) === cellKey);
      const actualAudits = (state.audits || []).filter(a => calDateKey(a.actual_completed_date) === cellKey);
      const auditTargetDates = (state.audits || []).filter(a => calDateKey(a.audit_target_date) === cellKey);
      dayHolidays.forEach(h => { events.push({ kind: "holiday", text: `🏖️ ${h.name}` }); });
      plannedAudits.forEach(a => events.push({ kind: "audit-planned", text: `🗓️ Planned audit: ${a.audit_title || a.audit_type || "Audit"} (${calDateKey(a.audit_date)} to ${calDateKey(a.planned_to_date || a.audit_date)})` }));
      actualStartAudits.forEach(a => events.push({ kind: "audit-start", text: `🟠 Actual audit started: ${a.audit_title || a.audit_type || "Audit"}` }));
      actualAudits.forEach(a => events.push({ kind: "audit-actual", text: `✅ Audit completed: ${a.audit_title || a.audit_type || "Audit"}` }));
      auditTargetDates.forEach(a => events.push({ kind: "audit-target", text: `🎯 Audit target: ${a.audit_title || a.audit_type || "Audit"}` }));
      (state.notes || []).filter(n => n.note_date === cellKey).forEach(n => events.push({ kind: "target", text: `${n.entry_type === "Note" ? "📝" : "🔔"} ${n.title}` }));

      activities.forEach(a => {
        const match = calClassifyActivityOnDay(a, cellKey, todayKey);
        if (match) {
          events.push({ kind: match.kind, text: `${match.icon} ${match.label}` });
        }
      });

      const visibleEvents = events.slice(0, 3);
      const extraCount = events.length - visibleEvents.length;

      const cls = [
        "cal-cell",
        !inMonth ? "other-month" : "",
        dayHolidays.length ? "holiday-cell" : isSunday ? "weekend" : "",
        isToday ? "today" : "",
        isSelected ? "selected" : "",
        plannedAudits.length ? "audit-planned-day" : "",
        actualStartAudits.length ? "audit-start-day" : "",
        actualAudits.length ? "audit-actual-day" : "",
        auditTargetDates.length ? "audit-target-day" : ""
      ]
        .filter(Boolean)
        .join(" ");

      cells += `<div class="${cls}" onclick="calendarSelectDate('${cellKey}')">
        <div class="cal-day-top">
          <span class="cal-day-num">${cellDate.getDate()}</span>
          ${dayHolidays.length ? `<span style="font-size:10px;color:#dc2626;font-weight:700;">HOLIDAY</span>` : ""}
        </div>
        ${visibleEvents.map(ev => `<div class="cal-pill ${ev.kind}" title="${calEsc(ev.text)}">${calEsc(ev.text)}</div>`).join("")}
        ${extraCount > 0 ? `<div class="cal-more">+${extraCount} more</div>` : ""}
      </div>`;
    }

    const monthLabel = firstDay.toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric"
    });
    const titleNode = calEl("calMonthTitle");
    if (titleNode) titleNode.textContent = monthLabel;

    const gridNode = calEl("calGridContainer");
    if (gridNode) gridNode.innerHTML = `<div class="cal-grid">${dows}${cells}</div>`;

    calRenderDayDetails(selectedDate);
  }

  window.renderCalendar = async function () {
    let container = calEl("calendar");
    if (!container) {
      const mainHost =
        document.querySelector("main.content") ||
        document.querySelector(".layout") ||
        calEl("appView");
      if (!mainHost) return;
      container = document.createElement("section");
      container.id = "calendar";
      container.className = "page";
      mainHost.appendChild(container);
    }
    container.classList.remove("hidden");

    const client = calDb();
    const user = calUser();
    const profile = calProfile();

    if (!client || !user || !profile?.organization_id) {
      container.innerHTML = `<div class="card">Session or database not ready. Please refresh or log in again.</div>`;
      return;
    }

    calInjectStyles();

    const now = new Date();
    if (!window._calendarState) {
      window._calendarState = {
        year: now.getFullYear(),
        month: now.getMonth(),
        selectedDate: calTodayKey(),
        activities: [],
        customHolidays: [],
        notes: [],
        holidaysMap: {}
      };
    }

    container.innerHTML = `<div class="cal-wrap">
      <div class="cal-header">
        <div>
          <h2>Activity & Holiday Calendar</h2>
          <div style="font-size:13px;color:#64748b;">Activity target dates, actual completion dates, notes, reminders and organization holidays</div>
        </div>
        <div class="cal-nav">
          <button class="cal-btn" onclick="calendarChangeMonth(-1)">◀ Prev</button>
          <div class="cal-month-title" id="calMonthTitle">Loading...</div>
          <button class="cal-btn" onclick="calendarChangeMonth(1)">Next ▶</button>
          <button class="cal-btn" onclick="calendarGoToday()">Today</button>
          ${calCanManageHolidays() ? `<button class="cal-btn" onclick="calendarOpenAddHoliday()">+ Add Holiday</button>` : ""}
          <button class="cal-btn primary" onclick="calendarExportExcel()">⬇ Export Excel</button>
        </div>
      </div>

      <div class="cal-legend">
        <span class="cal-leg-item"><i class="cal-swatch planned"></i> Planned Audit (Blue / upper-left)</span>
        <span class="cal-leg-item"><i class="cal-swatch done"></i> Actual Audit Completed (Green / lower-right)</span>
        <span class="cal-leg-item"><i class="cal-swatch holiday"></i> Holiday</span>
        <span class="cal-leg-item"><i class="cal-swatch weekend"></i> Weekend (Sun)</span>
        <span class="cal-leg-item"><i class="cal-swatch target"></i> Target Deadline (🎯)</span>
        <span class="cal-leg-item"><i class="cal-swatch done"></i> Completed (✅)</span>
        <span class="cal-leg-item"><i class="cal-swatch overdue"></i> Overdue (⚠️)</span>
      </div>

      <div class="cal-grid-shell" id="calGridContainer">
        <div style="padding:20px;">Loading calendar schedule...</div>
      </div>

      <div class="cal-detail-card" id="calendarDayDetails"></div>
    </div>`;

    const { data, error } = await client
      .from("activities")
      .select("*")
      .eq("organization_id", profile.organization_id)
      .order("target_completion", { ascending: true });

    if (error) {
      calEl("calGridContainer").innerHTML = `<div style="padding:16px;color:#dc2626;">${calEsc(error.message)}</div>`;
      return;
    }

    try { await calLoadOrganizationCalendarData(); }
    catch (metaError) { console.error("Calendar settings load error", metaError); calEl("calGridContainer").innerHTML = `<div style="padding:16px;color:#b91c1c;">Calendar settings could not be loaded: ${calEsc(metaError.message || metaError)}. Apply the supplied database migration.</div>`; return; }

    window._calendarState.activities = (data || []).filter(row => {
      if (typeof activityVisibleToCurrentUser === "function") {
        return activityVisibleToCurrentUser(row);
      }
      return (
        row.created_by === user.id ||
        row.assigned_to === user.id ||
        row.assigned_by === user.id
      );
    });

    // Audits are an additive calendar layer. If the Audits migration is not
    // installed yet, keep the existing activity/holiday calendar operational.
    try {
      const auditResult = await client.from("audits")
        .select("id,audit_date,planned_to_date,actual_start_date,audit_type,audit_title,actual_completed_date,audit_status")
        .eq("organization_id", profile.organization_id);
      if (auditResult.error) throw auditResult.error;
      window._calendarState.audits = auditResult.data || [];
    } catch (auditError) {
      console.warn("Audit calendar layer is unavailable; existing calendar remains active.", auditError);
      window._calendarState.audits = [];
    }

    calBuildGrid();
  };
    /* calendar.js (Part 5 of 5) */

  window.calendarChangeMonth = function (delta) {
    if (!window._calendarState) return;
    const d = new Date(window._calendarState.year, window._calendarState.month + delta, 1);
    window._calendarState.year = d.getFullYear();
    window._calendarState.month = d.getMonth();
    calBuildGrid();
  };

  window.calendarGoToday = function () {
    const now = new Date();
    if (!window._calendarState) return;
    window._calendarState.year = now.getFullYear();
    window._calendarState.month = now.getMonth();
    window._calendarState.selectedDate = calTodayKey();
    calBuildGrid();
  };

  window.calendarSelectDate = function (dateKey) {
    if (!window._calendarState) return;
    window._calendarState.selectedDate = dateKey;
    calBuildGrid();
  };

  window.calendarOpenAddHoliday = function (defaultDate) {
    const existing = calEl("calHolidayModal");
    if (existing) existing.remove();

    const dateVal = defaultDate || window._calendarState?.selectedDate || calTodayKey();
    const modal = document.createElement("div");
    modal.id = "calHolidayModal";
    modal.className = "cal-modal-bg";
    modal.innerHTML = `<div class="cal-modal">
      <h3 style="margin-top:0;">Add Organization Holiday</h3>
      <div class="cal-field"><label>From Date*</label><input type="date" id="calHolFrom" value="${calEsc(dateVal)}"></div>
      <div class="cal-field"><label>To Date*</label><input type="date" id="calHolTo" value="${calEsc(dateVal)}"></div>
      <div class="cal-field"><label>Holiday Name*</label><input type="text" id="calHolName" placeholder="e.g., Founders Day / Regional Holiday" maxlength="100"></div>
      <div class="cal-field"><label>Category</label>
        <select id="calHolType">
          <option>Company Holiday</option>
          <option>Public Holiday</option>
          <option>Restricted / Optional Holiday</option>
        </select>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
        <button class="cal-btn" onclick="calEl('calHolidayModal')?.remove()">Cancel</button>
        <button class="cal-btn primary" onclick="calendarSaveHoliday()">Save Holiday</button>
      </div>
    </div>`;
    modal.addEventListener("click", e => {
      if (e.target === modal) modal.remove();
    });
    document.body.appendChild(modal);
  };

  window.calendarSaveHoliday = async function () {
    const startDate = calEl("calHolFrom")?.value || "";
    const endDate = calEl("calHolTo")?.value || "";
    const name = (calEl("calHolName")?.value || "").trim();
    const type = calEl("calHolType")?.value || "Company Holiday";
    if (!startDate || !endDate || !name) { alert("Please enter From Date, To Date and Holiday Name."); return; }
    if (endDate < startDate) { alert("To Date cannot be earlier than From Date."); return; }
    const { data, error } = await calDb().from("calendar_holidays").insert({ organization_id: calProfile().organization_id, holiday_date: startDate, start_date:startDate, end_date:endDate, name, type, created_by: calUser().id }).select("id,holiday_date,start_date,end_date,name,type").single();
    if (error) { alert("Unable to save holiday: " + error.message); return; }
    const list = calGetCustomHolidays(); list.push({ id:data.id, date:data.start_date, startDate:data.start_date, endDate:data.end_date, name:data.name, type:data.type, custom:true }); calSaveCustomHolidays(list);
    calEl("calHolidayModal")?.remove(); calBuildGrid();
  };

  window.calendarDeleteHoliday = async function (id) {
    if (!id || !calCanManageHolidays()) return;
    const { error } = await calDb().from("calendar_holidays").delete().eq("id", id).eq("organization_id", calProfile().organization_id);
    if (error) { alert("Unable to remove holiday: " + error.message); return; }
    calSaveCustomHolidays(calGetCustomHolidays().filter(h => h.id !== id)); calBuildGrid();
  };

  window.calendarOpenAddNote = function(defaultDate, noteId) {
    calEl("calNoteModal")?.remove();
    const dateVal = defaultDate || window._calendarState?.selectedDate || calTodayKey();
    const existing = noteId ? (window._calendarState?.notes || []).find(n => n.id === noteId) : null;
    if (noteId && !existing) { alert("Note or reminder could not be found."); return; }
    const modal = document.createElement("div");
    modal.id = "calNoteModal";
    modal.className = "cal-modal-bg";
    modal.innerHTML = `<div class="cal-modal">
      <h3>${existing ? "Update Note / Reminder" : "Add Calendar Note / Reminder"}</h3>
      <div class="cal-field"><label>Date*</label><input id="calNoteDate" type="date" value="${calEsc(existing?.note_date || dateVal)}"></div>
      <div class="cal-field"><label>Type</label><select id="calNoteType"><option ${existing?.entry_type === "Note" ? "selected" : ""}>Note</option><option ${!existing || existing.entry_type !== "Note" ? "selected" : ""}>Reminder</option></select></div>
      <div class="cal-field"><label>Title*</label><input id="calNoteTitle" maxlength="120" placeholder="e.g. Submit monthly report" value="${calEsc(existing?.title || "")}"></div>
      <div class="cal-field"><label>Notes / Reminder</label><textarea id="calNoteText" maxlength="1000" placeholder="Add details or reminder...">${calEsc(existing?.note || "")}</textarea></div>
      <div class="cal-field"><label>Result / Update (optional)</label><textarea id="calNoteResult" maxlength="2000" placeholder="Enter result or latest update...">${calEsc(existing?.result || "")}</textarea></div>
      <div class="cal-field"><label>Status*</label><select id="calNoteStatus"><option value="Open" ${String(existing?.status || "Open").toLowerCase() === "open" ? "selected" : ""}>Open</option><option value="Completed" ${String(existing?.status || "").toLowerCase() === "completed" ? "selected" : ""}>Completed</option></select></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;"><button class="cal-btn" onclick="calEl('calNoteModal')?.remove()">Cancel</button><button class="cal-btn primary" onclick="calendarSaveNote('${calEsc(existing?.id || "")}')">${existing ? "Save Update" : "Save Note / Reminder"}</button></div>
    </div>`;
    modal.addEventListener("click", event => { if (event.target === modal) modal.remove(); });
    document.body.appendChild(modal);
  };

  window.calendarSaveNote = async function(noteId) {
    const date = calEl("calNoteDate")?.value || "";
    const entryType = calEl("calNoteType")?.value || "Reminder";
    const title = (calEl("calNoteTitle")?.value || "").trim();
    const note = (calEl("calNoteText")?.value || "").trim();
    const result = (calEl("calNoteResult")?.value || "").trim();
    const status = calEl("calNoteStatus")?.value || "Open";
    if (!date || !title) { alert("Enter a date and title."); return; }

    const client = calDb();
    const orgId = calProfile().organization_id;
    const payload = { note_date: date, entry_type: entryType, title, note, result, status };
    let response;
    if (noteId) {
      response = await client.from("calendar_notes").update(payload).eq("id", noteId).eq("organization_id", orgId)
        .select("id,note_date,title,note,result,entry_type,status,created_at,updated_at,created_by").single();
    } else {
      response = await client.from("calendar_notes").insert({ ...payload, organization_id: orgId, created_by: calUser().id })
        .select("id,note_date,title,note,result,entry_type,status,created_at,updated_at,created_by").single();
    }
    if (response.error) { alert("Unable to save note / reminder: " + response.error.message); return; }

    const list = window._calendarState.notes || [];
    const index = list.findIndex(item => item.id === response.data.id);
    if (index >= 0) list[index] = response.data;
    else list.push(response.data);
    window._calendarState.notes = list;
    calEl("calNoteModal")?.remove();
    calBuildGrid();
  };
  window.calendarDeleteNote = async function(id){
    if(!id)return;const {error}=await calDb().from("calendar_notes").delete().eq("id",id).eq("organization_id",calProfile().organization_id);
    if(error){alert("Unable to delete note: "+error.message);return;}window._calendarState.notes=(window._calendarState.notes||[]).filter(n=>n.id!==id);calBuildGrid();
  };

  window.calendarExportExcel = function () {
    const state = window._calendarState;
    if (!state) return;
    const { year, month, activities } = state;
    const holidaysMap = calGetHolidaysForMonth(year, month);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayKey = calTodayKey();
    const monthStr = `${year}-${String(month + 1).padStart(2, "0")}`;

    let rowsHtml = "";
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      const key = calDateKey(d);
      const dayName = d.toLocaleDateString("en-GB", { weekday: "short" });
      const isSun = d.getDay() === 0;
      const hols = holidaysMap[key] || [];
      const acts = activities
        .map(a => ({ a, m: calClassifyActivityOnDay(a, key, todayKey) }))
        .filter(x => x.m);

      let bg = "#ffffff";
      if (hols.length) bg = "#fee2e2";
      else if (isSun) bg = "#fef9c3";
      else if (acts.some(x => x.m.kind === "overdue")) bg = "#fecaca";
      else if (acts.some(x => x.m.kind === "target")) bg = "#f3e8ff";
      else if (acts.some(x => x.m.kind === "done")) bg = "#dcfce7";


      const holText =
        hols.map(h => `${h.name} (${h.type})`).join("; ") ||
        (isSun ? "Weekly Off (Sunday)" : "-");
      const actText =
        acts
          .map(
            x =>
              `[${x.m.kind.toUpperCase()}] ${x.a.title} (${x.a.status || "Not Started"} - ${Number(x.a.progress || 0)}%)`
          )
          .join(" | ") || "-";

      rowsHtml += `<tr style="background:${bg};">
        <td style="border:1px solid #cbd5e1;padding:6px;mso-number-format:'\\@';">${key}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${dayName}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${calEsc(holText)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${calEsc(actText)}</td>
      </tr>`;
    }

    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8"></head>
      <body>
        <table>
          <thead>
            <tr style="background:#1e293b;color:#ffffff;font-weight:bold;">
              <th style="border:1px solid #cbd5e1;padding:8px;">Date</th>
              <th style="border:1px solid #cbd5e1;padding:8px;">Day</th>
              <th style="border:1px solid #cbd5e1;padding:8px;">Holiday / Weekend</th>
              <th style="border:1px solid #cbd5e1;padding:8px;">Target / Completed Activities</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </body>
    </html>`;

    const blob = new Blob(["\uFEFF" + html], {
      type: "application/vnd.ms-excel;charset=utf-8;"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Monthly_Calendar_Schedule_${monthStr}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };
})();
