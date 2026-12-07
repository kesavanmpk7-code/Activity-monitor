/* =========================================================
   STANDARD PLANNER - DASHBOARD
   Updated dashboard.js:
   - Continuous 7/14/28 day Gantt blocks
   - Target symbol (🎯) at target date
   - Animated running symbol (🏃🏻‍♂️‍➡️) in action motion towards target date
   - Formatted Excel export (.xls) for Gantt & all Dashboard tables
   ========================================================= */

(function () {
  "use strict";

  const DASHBOARD_STYLE_ID = "standardPlannerDashboardStyles";

  function dashEl(id) {
    return document.getElementById(id);
  }

  function dashDb() {
    if (typeof db !== "undefined" && db) return db;
    return window.db || null;
  }

  function dashUser() {
    if (typeof currentUser !== "undefined" && currentUser) {
      return currentUser;
    }
    return window.currentUser || window.loggedInUser || null;
  }

  function dashProfile() {
    if (typeof currentProfile !== "undefined" && currentProfile) {
      return currentProfile;
    }
    return window.currentProfile || null;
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
    return (
      status.includes("completed") ||
      status.includes("closed") ||
      Number(activity.progress || 0) >= 100
    );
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
    const existing = dashEl(DASHBOARD_STYLE_ID);
    if (existing) existing.remove();

    const style = document.createElement("style");
    style.id = DASHBOARD_STYLE_ID;
    style.textContent = `
      .db-wrap { display:flex; flex-direction:column; gap:16px; }
      .db-heading { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; }
      .db-heading h2 { margin:0; }
      .db-card-head { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px; }
      .db-card-head h3 { margin:0; font-size:17px; }
      .db-head-actions { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
      .db-muted { color:var(--muted,#64748b); font-size:13px; }
      .db-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:12px; }
      .db-kpi { background:var(--card,#fff); border:1px solid var(--border,#ddd); border-radius:10px; padding:15px; transition:transform .22s ease,box-shadow .22s ease; animation:dbFadeUp .45s both; }
      .db-kpi:hover { transform:translateY(-4px); box-shadow:0 9px 24px #00000012; }
      .db-kpi:nth-child(2) { animation-delay:.04s } .db-kpi:nth-child(3) { animation-delay:.08s }
      .db-kpi:nth-child(4) { animation-delay:.12s } .db-kpi:nth-child(5) { animation-delay:.16s }
      .db-kpi:nth-child(6) { animation-delay:.20s } .db-kpi:nth-child(7) { animation-delay:.24s }
      .db-kpi:nth-child(8) { animation-delay:.28s }
      .db-kpi-label { font-size:13px; color:var(--muted,#64748b); }
      .db-kpi-value { font-size:27px; font-weight:700; margin-top:7px; }
      .db-danger { color:#dc2626; }
      .db-warning { color:#d97706; }
      .db-success { color:#16803c; }
      .db-card { background:var(--card,#fff); border:1px solid var(--border,#ddd); border-radius:10px; padding:15px; min-width:0; animation:dbFadeUp .35s ease both; }
      .db-card > h3 { margin:0 0 12px; font-size:17px; }
      .db-table-wrap { width:100%; overflow-x:auto; }
      .db-table { width:100%; border-collapse:collapse; min-width:650px; font-size:13px; }
      .db-table th,.db-table td { padding:10px 9px; border-bottom:1px solid var(--border,#ddd); text-align:left; vertical-align:middle; }
      .db-table th { background:var(--surface,#f5f5f5); font-weight:600; white-space:nowrap; }
      .db-link { border:0; background:none; padding:0; color:var(--primary,#2563eb); cursor:pointer; text-align:left; font-weight:600; }
      .db-btn { border:1px solid var(--border,#ccc); border-radius:6px; padding:6px 11px; background:var(--card,#fff); color:var(--text,#1e293b); cursor:pointer; font-size:12.5px; font-weight:500; transition:all .15s ease; }
      .db-btn:hover { background:var(--surface,#f1f5f9); }
      .db-btn.active { background:var(--primary,#2563eb); color:#fff; border-color:var(--primary,#2563eb); }
      .db-btn-excel { border:1px solid #16a34a; border-radius:6px; padding:6px 11px; background:#f0fdf4; color:#15803d; cursor:pointer; font-size:12.5px; font-weight:600; display:inline-flex; align-items:center; gap:5px; transition:all .15s ease; }
      .db-btn-excel:hover { background:#dcfce7; border-color:#15803d; }
      .db-btn-row { display:flex; flex-wrap:wrap; gap:6px; margin:0; }
      .db-progress { height:9px; background:#e5e7eb; border-radius:20px; overflow:hidden; min-width:65px; }
      .db-progress > span { display:block; height:100%; background:#16a34a; border-radius:20px; width:0; transition:width .9s cubic-bezier(.2,.75,.25,1); }
      .db-tag { display:inline-block; padding:3px 7px; border-radius:5px; background:#eef2ff; font-size:11px; }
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
      @keyframes dbFadeUp { from { opacity:0; transform:translateY(9px) } to { opacity:1; transform:translateY(0) } }

      /* Continuous 7 / 14 / 28 Day Gantt Chart with Action Runner & Target Symbol */
      .db-gantt-shell { width:100%; overflow-x:auto; border:1px solid var(--border,#cbd5e1); border-radius:8px; background:var(--card,#fff); }
      .db-gantt-grid { width:100%; min-width:max-content; }
      .db-gantt-head,.db-gantt-line { display:grid; align-items:stretch; }
      .db-gantt-head { position:sticky; top:0; z-index:3; background:var(--surface,#f8fafc); border-bottom:1px solid var(--border,#cbd5e1); }
      .db-gantt-label-head,.db-gantt-label { width:270px; min-width:270px; box-sizing:border-box; padding:10px 12px; border-right:1px solid var(--border,#cbd5e1); }
      .db-gantt-date { box-sizing:border-box; text-align:center; padding:7px 2px; border-right:1px solid var(--border,#e2e8f0); font-size:10px; color:var(--muted,#64748b); }
      .db-gantt-date:last-child { border-right:none; }
      .db-gantt-date strong { display:block; font-size:12px; color:var(--text,#0f172a); margin:1px 0; }
      .db-gantt-date.today { background:#dbeafe; color:#1d4ed8; font-weight:700; }
      .db-gantt-line { min-height:66px; border-top:1px solid var(--border,#e2e8f0); }
      .db-gantt-line:first-of-type { border-top:none; }
      .db-gantt-label { display:flex; flex-direction:column; justify-content:center; gap:3px; position:sticky; left:0; z-index:2; background:var(--card,#fff); }
      .db-gantt-timeline { display:grid; position:relative; min-height:66px; width:100%; }
      .db-gantt-cell { border-right:1px solid var(--border,#f1f5f9); min-height:66px; box-sizing:border-box; }
      .db-gantt-cell:last-child { border-right:none; }
      .db-gantt-cell.today { background:#eff6ff; }
      .db-gantt-today-line { position:absolute; top:0; bottom:0; width:2px; background:#2563eb; z-index:1; pointer-events:none; }

      /* Continuous Block Bar */
      .db-gantt-span {
        position:absolute;
        top:24px;
        height:22px;
        border-radius:11px;
        background:linear-gradient(90deg,#93c5fd 0%,#3b82f6 100%);
        box-shadow:0 2px 6px rgba(37,99,235,0.22);
        box-sizing:border-box;
        overflow:visible;
        z-index:2;
        animation:dbBarIn .55s ease both;
      }
      .db-gantt-span.overdue {
        background:linear-gradient(90deg,#fca5a5 0%,#ef4444 100%);
        box-shadow:0 2px 6px rgba(220,38,38,0.25);
      }
      .db-gantt-span-fill {
        height:100%;
        border-radius:11px;
        background:linear-gradient(90deg,#15803d 0%,#22c55e 100%);
        transition:width .6s ease;
        position:relative;
      }

      /* Running Symbol in Action Motion towards Target Date */
      .db-gantt-runner {
        position:absolute;
        top:-17px;
        transform:translateX(-50%) scaleX(-1);
        font-size:17px;
        line-height:1;
        z-index:4;
        pointer-events:none;
        filter:drop-shadow(0 2px 2px rgba(0,0,0,0.2));
        animation:dbActionSprint 0.65s ease-in-out infinite alternate;
      }
      @keyframes dbActionSprint {
        0%   { transform:translateX(calc(-50% - 3px)) translateY(0px) rotate(-6deg) scaleX(-1); }
        50%  { transform:translateX(-50%) translateY(-3px) rotate(0deg) scaleX(-1); }
        100% { transform:translateX(calc(-50% + 4px)) translateY(0px) rotate(6deg) scaleX(-1); }
      }

      /* Target Symbol at Target Date */
      .db-gantt-target-pin {
        position:absolute;
        right:-8px;
        top:50%;
        transform:translateY(-50%);
        font-size:16px;
        line-height:1;
        z-index:3;
        pointer-events:none;
        filter:drop-shadow(0 1px 2px rgba(0,0,0,0.25));
      }
      .db-gantt-target-beyond {
        position:absolute;
        right:4px;
        top:50%;
        transform:translateY(-50%);
        font-size:11px;
        font-weight:700;
        color:#fff;
        background:rgba(15,23,42,0.45);
        padding:1px 5px;
        border-radius:8px;
        z-index:3;
        pointer-events:none;
      }

      @keyframes dbBarIn { from { transform:scaleX(.05); opacity:.4 } to { transform:scaleX(1); opacity:1 } }
      .db-gantt-legend { display:flex; gap:14px; flex-wrap:wrap; align-items:center; font-size:11.5px; padding:8px 2px; color:var(--muted,#475569); }
      .db-gantt-dot { display:inline-block; width:10px; height:10px; border-radius:3px; margin-right:5px; background:#3b82f6; vertical-align:middle; }
      .db-gantt-dot.done { background:#16a34a; }
      .db-gantt-dot.late { background:#ef4444; }

      .db-modal-backdrop { position:fixed; inset:0; background:#0008; z-index:9999; display:flex; align-items:center; justify-content:center; padding:15px; }
      .db-modal { width:min(550px,100%); max-height:90vh; overflow:auto; background:var(--card,#fff); color:var(--text,inherit); border-radius:12px; padding:20px; }
      .db-field { display:flex; flex-direction:column; gap:5px; margin:12px 0; }
      .db-field input,.db-field select,.db-field textarea { width:100%; padding:9px; border:1px solid var(--border,#ccc); border-radius:6px; background:var(--card,#fff); color:inherit; box-sizing:border-box; }
      .db-modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:15px; }
      @media(max-width:650px) {
        .db-chart { gap:3px; }
        .db-chart-bar { width:12px; }
      }
    `;
    document.head.appendChild(style);
  }

  /* =========================================================
     EXCEL EXPORT HELPERS (PRESERVES TABLE & GANTT FORMATTING)
     ========================================================= */

  function dashDownloadExcelHtml(filename, sheetTitle, headers, rowsHtml, subtitle = "") {
    if (!rowsHtml || !rowsHtml.length) {
      alert("No records available to export.");
      return;
    }

    const profile = dashProfile();
    const orgName = profile?.organizations?.name || profile?.organization_name || "Standard Planner";
    const exportedOn = new Date().toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });

    const thHtml = headers
      .map(
        h =>
          `<th style="background-color:#1e3a8a;color:#ffffff;font-weight:bold;border:1px solid #94a3b8;padding:8px 10px;text-align:left;white-space:nowrap;">${dashEscape(h)}</th>`
      )
      .join("");

    const excelDoc = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:x="urn:schemas-microsoft-com:office:excel"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="UTF-8">
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>${dashEscape(sheetTitle.slice(0, 31))}</x:Name>
                <x:WorksheetOptions>
                  <x:DisplayGridlines/>
                </x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
        <style>
          body, table { font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
          td { border: 1px solid #cbd5e1; padding: 6px 9px; vertical-align: middle; mso-number-format:"\\@"; }
          .title-row { font-size: 14pt; font-weight: bold; color: #0f172a; border: none; padding: 4px 0; }
          .meta-row { font-size: 10pt; color: #475569; border: none; padding: 2px 0 10px 0; }
        </style>
      </head>
      <body>
        <table>
          <tr><td colspan="${headers.length}" class="title-row">${dashEscape(orgName)} — ${dashEscape(sheetTitle)}</td></tr>
          <tr><td colspan="${headers.length}" class="meta-row">${subtitle ? dashEscape(subtitle) + " | " : ""}Exported on: ${dashEscape(exportedOn)}</td></tr>
          <thead><tr>${thHtml}</tr></thead>
          <tbody>${rowsHtml.join("")}</tbody>
        </table>
      </body>
      </html>`;

    const blob = new Blob(["\uFEFF" + excelDoc], {
      type: "application/vnd.ms-excel;charset=utf-8;"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename.endsWith(".xls") ? filename : `${filename}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function dashGetOverdueFollowupList(activities) {
    return (activities || [])
      .filter(dashIsOverdue)
      .sort((a, b) => new Date(a.target_completion) - new Date(b.target_completion));
  }

  function dashGetTodayTargetsList(activities) {
    const today = dashTodayKey();
    return (activities || []).filter(
      a => !dashIsCompleted(a) && dashDateKey(a.target_completion) === today
    );
  }

  function dashGetFollowupPlannerList(activities, mode) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = mode === "today" ? 0 : mode === "d1" ? 1 : mode === "d2" ? 2 : Number(mode) || 7;
    const end = dashAddDays(today, days);

    return (activities || [])
      .filter(a => {
        if (dashIsCompleted(a)) return false;
        const target = dashDate(a.target_completion);
        if (!target) return false;
        target.setHours(0, 0, 0, 0);
        return target >= today && target <= end;
      })
      .sort((a, b) => new Date(a.target_completion) - new Date(b.target_completion));
  }

  function dashGetTodayCompletedList(activities) {
    const today = dashTodayKey();
    return (activities || []).filter(
      a => dashIsCompleted(a) && dashDateKey(a.actual_completion || a.updated_at) === today
    );
  }

  function dashGetPendingGanttList(activities) {
    return (activities || [])
      .filter(a => !dashIsCompleted(a))
      .filter(a => dashDate(a.target_completion))
      .sort((a, b) => new Date(a.target_completion) - new Date(b.target_completion));
  }

  window.dashboardExportExcel = function (sectionKey) {
    const all = window._dashboardActivities || [];
    const dateStamp = dashTodayKey();

    if (sectionKey === "gantt") {
      const days = Number(window._dashboardGanttDays) || 14;
      const list = dashGetPendingGanttList(all);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const dates = Array.from({ length: days }, (_, i) => dashAddDays(today, i));
      const todayKey = dashDateKey(today);

      const dateHeaders = dates.map(d =>
        d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
      );
      const headers = [
        "Activity / Description",
        "Type",
        "Created Date",
        "Start Date",
        "Target Date",
        "Status",
        "Progress",
        ...dateHeaders
      ];

      const rows = list.map((a, idx) => {
        const bg = idx % 2 === 1 ? "#f8fafc" : "#ffffff";
        const overdue = dashIsOverdue(a);
        const start = dashDate(a.planned_start || a.actual_start || a.created_at) || today;
        const target = dashDate(a.target_completion);
        start.setHours(0, 0, 0, 0);
        target.setHours(0, 0, 0, 0);

        const visibleStart = start < today ? today : start;
        const visibleEnd = target > dates[days - 1] ? dates[days - 1] : target;
        const startIndex = Math.max(0, Math.floor((visibleStart - today) / 86400000));
        const endIndex = Math.min(days - 1, Math.floor((visibleEnd - today) / 86400000));
        const targetIndex = Math.floor((target - today) / 86400000);
        const progress = dashProgress(a);

        // Runner position cell index proportional to progress along visible span
        const spanLen = Math.max(1, endIndex - startIndex + 1);
        const runnerIndex = overdue
          ? 0
          : Math.min(endIndex, startIndex + Math.floor((progress / 100) * (spanLen - 1)));

        const dayCells = dates
          .map((d, dIdx) => {
            const key = dashDateKey(d);
            const isTodayCol = key === todayKey;
            let cellBg = isTodayCol ? "#eff6ff" : bg;
            let cellText = "";
            let cellColor = "#0f172a";

            if (overdue && dIdx === 0) {
              cellBg = "#ef4444";
              cellColor = "#ffffff";
              cellText = `🏃🏻‍♂️‍➡️ Overdue 🎯`;
            } else if (!overdue && visibleEnd >= today && visibleStart <= dates[days - 1] && dIdx >= startIndex && dIdx <= endIndex) {
              const isCompletedBlock = dIdx <= runnerIndex && progress > 0;
              cellBg = isCompletedBlock ? "#16a34a" : "#3b82f6";
              cellColor = "#ffffff";
              if (dIdx === targetIndex && dIdx === runnerIndex) {
                cellText = `🏃🏻‍♂️‍➡️🎯`;
              } else if (dIdx === targetIndex) {
                cellText = `🎯`;
              } else if (dIdx === runnerIndex) {
                cellText = `🏃🏻‍♂️‍➡️`;
              } else {
                cellText = `■`;
              }
            }

            return `<td style="background-color:${cellBg};color:${cellColor};text-align:center;font-weight:bold;min-width:44px;">${cellText}</td>`;
          })
          .join("");

        return `
          <tr style="background-color:${bg};">
            <td><strong>${dashEscape(dashActivityName(a))}</strong>${a.description ? `<br><span style="color:#64748b;font-size:10pt;">${dashEscape(a.description)}</span>` : ""}</td>
            <td>${dashEscape(a.activity_type || "-")}</td>
            <td>${dashFormatDate(a.created_at)}</td>
            <td>${dashFormatDate(a.planned_start || a.actual_start)}</td>
            <td style="${overdue ? "color:#dc2626;font-weight:bold;" : ""}">${dashFormatDate(a.target_completion)}${overdue ? " (Overdue)" : " 🎯"}</td>
            <td>${dashEscape(dashStatus(a))}</td>
            <td style="text-align:right;font-weight:bold;">${progress}%</td>
            ${dayCells}
          </tr>`;
      });

      dashDownloadExcelHtml(
        `Pending_Activities_Gantt_${days}Days_${dateStamp}.xls`,
        `Pending Activities - Gantt Chart (${days} Days)`,
        headers,
        rows,
        `Horizon: Next ${days} Days | 🏃🏻‍♂️‍➡️ = Action Progress | 🎯 = Target Date`
      );
      return;
    }

    if (sectionKey === "todayTargets") {
      const list = dashGetTodayTargetsList(all);
      const headers = ["Activity", "Description", "Type", "Status", "Progress", "Own Comment"];
      const rows = list.map((a, idx) => {
        const bg = idx % 2 === 1 ? "#f8fafc" : "#ffffff";
        return `
          <tr style="background-color:${bg};">
            <td><strong>${dashEscape(dashActivityName(a))}</strong></td>
            <td>${dashEscape(a.description || "-")}</td>
            <td>${dashEscape(a.activity_type || "-")}</td>
            <td>${dashEscape(dashStatus(a))}</td>
            <td style="text-align:right;font-weight:bold;">${dashProgress(a)}%</td>
            <td>${dashEscape(a.remarks || "-")}</td>
          </tr>`;
      });
      dashDownloadExcelHtml(
        `Todays_Target_Activities_${dateStamp}.xls`,
        "Today's Target Activities",
        headers,
        rows,
        `Target Date: ${dashFormatDate(new Date())}`
      );
      return;
    }

    if (sectionKey === "overdue") {
      const list = dashGetOverdueFollowupList(all);
      const headers = ["Activity", "Description", "Type", "Start Date", "Target Date", "Status", "Progress", "Own Comment"];
      const rows = list.map((a, idx) => {
        const bg = idx % 2 === 1 ? "#fff5f5" : "#ffffff";
        return `
          <tr style="background-color:${bg};">
            <td><strong>${dashEscape(dashActivityName(a))}</strong></td>
            <td>${dashEscape(a.description || "-")}</td>
            <td>${dashEscape(a.activity_type || "-")}</td>
            <td>${dashFormatDate(a.planned_start || a.actual_start)}</td>
            <td style="color:#dc2626;font-weight:bold;">${dashFormatDate(a.target_completion)}</td>
            <td>${dashEscape(dashStatus(a))}</td>
            <td style="text-align:right;font-weight:bold;">${dashProgress(a)}%</td>
            <td>${dashEscape(a.remarks || "-")}</td>
          </tr>`;
      });
      dashDownloadExcelHtml(
        `Follow_Up_Activities_${dateStamp}.xls`,
        "Follow-up Activities (Overdue)",
        headers,
        rows,
        "Overdue Pending Activities"
      );
      return;
    }

    if (sectionKey === "followup") {
      const mode = window._dashboardFollowupMode || "today";
      const modeLabels = {
        today: "Today",
        d1: "D+1",
        d2: "D+2",
        "7": "Next 7 Days",
        "14": "Next 14 Days",
        "28": "Next 28 Days"
      };
      const periodLabel = modeLabels[String(mode)] || `${mode} Days`;
      const list = dashGetFollowupPlannerList(all, mode);
      const headers = ["Activity", "Description", "Type", "Start Date", "Target Date", "Current Status", "Progress", "Own Comment"];
      const rows = list.map((a, idx) => {
        const bg = idx % 2 === 1 ? "#f8fafc" : "#ffffff";
        return `
          <tr style="background-color:${bg};">
            <td><strong>${dashEscape(dashActivityName(a))}</strong></td>
            <td>${dashEscape(a.description || "-")}</td>
            <td>${dashEscape(a.activity_type || "-")}</td>
            <td>${dashFormatDate(a.planned_start || a.actual_start)}</td>
            <td>${dashFormatDate(a.target_completion)}</td>
            <td>${dashEscape(dashStatus(a))}</td>
            <td style="text-align:right;font-weight:bold;">${dashProgress(a)}%</td>
            <td>${dashEscape(a.remarks || "-")}</td>
          </tr>`;
      });
      dashDownloadExcelHtml(
        `Follow_Up_Planner_${String(mode).toUpperCase()}_${dateStamp}.xls`,
        "Follow-up Planner",
        headers,
        rows,
        `Filter Period: ${periodLabel}`
      );
      return;
    }

    if (sectionKey === "todayCompleted") {
      const list = dashGetTodayCompletedList(all);
      const headers = ["Activity", "Description", "Created Date", "Start Date", "Target Date", "End Date", "Progress", "Status"];
      const rows = list.map((a, idx) => {
        const bg = idx % 2 === 1 ? "#f0fdf4" : "#ffffff";
        return `
          <tr style="background-color:${bg};">
            <td><strong>${dashEscape(dashActivityName(a))}</strong></td>
            <td>${dashEscape(a.description || "-")}</td>
            <td>${dashFormatDate(a.created_at)}</td>
            <td>${dashFormatDate(a.actual_start || a.planned_start)}</td>
            <td>${dashFormatDate(a.target_completion)}</td>
            <td>${dashFormatDate(a.actual_completion || a.updated_at)}</td>
            <td style="text-align:right;color:#15803d;font-weight:bold;">${dashProgress(a)}%</td>
            <td style="color:#15803d;font-weight:bold;">${dashEscape(dashStatus(a))}</td>
          </tr>`;
      });
      dashDownloadExcelHtml(
        `Todays_Completed_Activities_${dateStamp}.xls`,
        "Today's Completed Activities",
        headers,
        rows,
        `Completed Date: ${dashFormatDate(new Date())}`
      );
    }
  };

  /* =========================================================
     TABLE & WIDGET BUILDERS
     ========================================================= */

  function dashTable(headers, rows, emptyMessage) {
    if (!rows.length) {
      return `<p class="db-muted">${dashEscape(emptyMessage || "No records found.")}</p>`;
    }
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
              <div class="db-chart-bar created" style="height:${Math.max(2, (d.created / maxValue) * 125)}px"><div class="db-chart-count">${d.created}</div></div>
              <div class="db-chart-bar assigned" style="height:${Math.max(2, (d.assigned / maxValue) * 125)}px"><div class="db-chart-count">${d.assigned}</div></div>
              <div class="db-chart-bar completed" style="height:${Math.max(2, (d.completed / maxValue) * 125)}px"><div class="db-chart-count">${d.completed}</div></div>
            </div>
            <div class="db-chart-label">${dashEscape(d.label)}</div>
          </div>`).join("")}
      </div>`;
  }

  function dashBuildGantt(activities, days) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dates = Array.from({ length: days }, (_, i) => dashAddDays(today, i));
    const todayKey = dashDateKey(today);
    const list = dashGetPendingGanttList(activities);

    if (!list.length) {
      return `<p class="db-muted">No pending activities with a target date.</p>`;
    }

    // Continuous 7 / 14 / 28 day grid tracks using minmax so blocks connect seamlessly without gaps
    const minColPx = days <= 7 ? 68 : days <= 14 ? 48 : 38;
    const cols = `270px repeat(${days}, minmax(${minColPx}px, 1fr))`;

    const head = `<div class="db-gantt-head" style="grid-template-columns:${cols}">
      <div class="db-gantt-label-head"><strong>Activity / Description</strong><div class="db-muted">Created • Start • Target 🎯</div></div>
      ${dates.map(d => {
        const key = dashDateKey(d);
        return `<div class="db-gantt-date ${key === todayKey ? "today" : ""}">${d.toLocaleDateString("en-GB", { weekday: "short" })}<strong>${String(d.getDate()).padStart(2, "0")}</strong><span>${d.toLocaleDateString("en-GB", { month: "short" })}</span></div>`;
      }).join("")}
    </div>`;

    const rows = list.map(a => {
      const start = dashDate(a.planned_start || a.actual_start || a.created_at) || today;
      const target = dashDate(a.target_completion);
      start.setHours(0, 0, 0, 0);
      target.setHours(0, 0, 0, 0);

      const overdue = dashIsOverdue(a);
      const progress = dashProgress(a);

      // Clamp start and target inside the active 7 / 14 / 28 day window for continuous block rendering
      const clampedStart = start < today ? today : start;
      const clampedEnd = target > dates[days - 1] ? dates[days - 1] : target;

      const startIndex = Math.max(0, Math.floor((clampedStart - today) / 86400000));
      const endIndex = Math.min(days - 1, Math.floor((clampedEnd - today) / 86400000));
      const targetInWindow = !overdue && target >= today && target <= dates[days - 1];

      // Percentage-based continuous block spanning across the full day columns
      let leftPct = 0;
      let widthPct = 0;
      let visible = false;

      if (overdue) {
        visible = true;
        leftPct = 0;
        widthPct = (1 / days) * 100;
      } else if (clampedEnd >= today && clampedStart <= dates[days - 1]) {
        visible = true;
        const spanCols = Math.max(1, endIndex - startIndex + 1);
        leftPct = (startIndex / days) * 100;
        widthPct = (spanCols / days) * 100;
      }

      // Runner position along the continuous block moving towards the target date
      const runnerPct = overdue ? 50 : Math.max(6, Math.min(92, progress));

      const targetBadgeHtml = overdue
        ? `<span class="db-gantt-target-pin" title="Overdue Target: ${dashFormatDate(a.target_completion)}">🎯</span>`
        : targetInWindow
          ? `<span class="db-gantt-target-pin" title="Target Date: ${dashFormatDate(a.target_completion)}">🎯</span>`
          : `<span class="db-gantt-target-beyond" title="Target Date: ${dashFormatDate(a.target_completion)}">🎯 ${dashFormatDate(a.target_completion)}</span>`;

      return `<div class="db-gantt-line" style="grid-template-columns:${cols}">
        <div class="db-gantt-label">
          ${dashActivityButton(a)}
          <div class="db-muted">${dashEscape(a.description || "No description")}</div>
          <div class="db-muted">Start: ${dashFormatDate(a.planned_start || a.actual_start)} | Target: <strong>${dashFormatDate(a.target_completion)}</strong> 🎯</div>
        </div>
        <div class="db-gantt-timeline" style="grid-column:2 / span ${days};grid-template-columns:repeat(${days}, minmax(${minColPx}px, 1fr))">
          ${dates.map(d => `<div class="db-gantt-cell ${dashDateKey(d) === todayKey ? "today" : ""}"></div>`).join("")}
          ${todayKey ? `<div class="db-gantt-today-line" style="left:0"></div>` : ""}
          ${visible ? `
            <div class="db-gantt-span ${overdue ? "overdue" : ""}"
                 style="left:calc(${leftPct}% + 2px);width:calc(${widthPct}% - 4px)"
                 title="${dashEscape(dashActivityName(a))} — ${progress}% (Target: ${dashFormatDate(a.target_completion)})">
              <div class="db-gantt-span-fill" style="width:${progress}%"></div>
              <span class="db-gantt-runner" style="left:${runnerPct}%" title="In Action: ${progress}%">🏃</span>
              ${targetBadgeHtml}
            </div>` : ""}
        </div>
      </div>`;
    }).join("");

    return `
      <div class="db-gantt-legend">
        <span><i class="db-gantt-dot"></i> Continuous Planned Block (${days} Days)</span>
        <span><i class="db-gantt-dot done"></i> Completed Progress</span>
        <span><i class="db-gantt-dot late"></i> Overdue</span>
        <span>🏃🏻‍♂️‍➡️ Action Motion towards Target</span>
        <span>🎯 Target Date</span>
      </div>
      <div class="db-gantt-shell"><div class="db-gantt-grid">${head}${rows}</div></div>`;
  }

  function dashBuildOverdueFollowup(activities) {
    const list = dashGetOverdueFollowupList(activities);
    const rows = list.map(a => `
      <tr>
        <td>${dashActivityButton(a)}<div class="db-muted">${dashEscape(a.description || "")}</div></td>
        <td>${dashEscape(a.activity_type || "-")}</td>
        <td>${dashFormatDate(a.planned_start || a.actual_start)}</td>
        <td class="db-danger"><strong>${dashFormatDate(a.target_completion)}</strong></td>
        <td>${dashEscape(dashStatus(a))}</td>
        <td>${dashProgress(a)}%</td>
        <td>${dashEscape(a.remarks || "-")}</td>
      </tr>`);

    return dashTable(
      ["Activity / Description", "Type", "Start Date", "Target Date", "Status", "Progress", "Own Comment"],
      rows,
      "No overdue follow-up activities."
    );
  }

  function dashBuildFollowup(activities, mode) {
    const list = dashGetFollowupPlannerList(activities, mode);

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
    const list = dashGetTodayCompletedList(activities);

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
    const list = dashGetTodayTargetsList(activities);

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
    const container = dashEl("dashboard");
    const user = dashUser();
    const uid = user && user.id;

    if (!container) {
      console.error("Dashboard container #dashboard was not found.");
      return;
    }
    if (!uid) {
      container.innerHTML = `<div class="db-card"><h3>Dashboard</h3><p>Unable to identify the logged-in user. Please log out and log in again.</p></div>`;
      return;
    }

    const all = activities || [];
    const completed = all.filter(dashIsCompleted);
    const pending = all.filter(a => !dashIsCompleted(a));
    const own = all.filter(a => a.created_by === uid);
    const assignedToMe = all.filter(a => a.assigned_to === uid);
    const assignedByMe = all.filter(a => a.created_by === uid && a.assigned_to && a.assigned_to !== uid);
    const inProgress = pending.filter(a => String(a.status || "").toLowerCase().includes("progress"));
    const overdue = pending.filter(dashIsOverdue);
    const pendingClarification = (clarifications || []).filter(
      c => String(c.status || "").toLowerCase() === "open" && c.assignee_id === uid
    );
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

        <div class="db-card">
          <div class="db-card-head">
            <h3>Today's Target Activities</h3>
            <button class="db-btn-excel" onclick="dashboardExportExcel('todayTargets')">⬇ Export Excel</button>
          </div>
          ${dashBuildTodayTargets(all)}
        </div>

        <div class="db-card">
          <div class="db-card-head">
            <h3>Follow-up Activities (Overdue)</h3>
            <button class="db-btn-excel" onclick="dashboardExportExcel('overdue')">⬇ Export Excel</button>
          </div>
          ${dashBuildOverdueFollowup(all)}
        </div>

        <div class="db-card">
          <div class="db-card-head">
            <h3>Pending Activities - Gantt Chart</h3>
            <div class="db-head-actions">
              <div class="db-btn-row" id="dashboardGanttBtns">
                <button class="db-btn" onclick="dashboardSetGantt(7)">7 Days</button>
                <button class="db-btn active" onclick="dashboardSetGantt(14)">14 Days</button>
                <button class="db-btn" onclick="dashboardSetGantt(28)">28 Days</button>
              </div>
              <button class="db-btn-excel" onclick="dashboardExportExcel('gantt')">⬇ Export Excel</button>
            </div>
          </div>
          <div id="dashboardGantt">${dashBuildGantt(pending, 14)}</div>
        </div>

        <div class="db-card">
          <div class="db-card-head">
            <h3>Follow-up Planner</h3>
            <div class="db-head-actions">
              <div class="db-btn-row" id="dashboardFollowupBtns">
                <button class="db-btn active" onclick="dashboardSetFollowup('today')">Today</button>
                <button class="db-btn" onclick="dashboardSetFollowup('d1')">D+1</button>
                <button class="db-btn" onclick="dashboardSetFollowup('d2')">D+2</button>
                <button class="db-btn" onclick="dashboardSetFollowup('7')">7 Days</button>
                <button class="db-btn" onclick="dashboardSetFollowup('14')">14 Days</button>
                <button class="db-btn" onclick="dashboardSetFollowup('28')">28 Days</button>
              </div>
              <button class="db-btn-excel" onclick="dashboardExportExcel('followup')">⬇ Export Excel</button>
            </div>
          </div>
          <div id="dashboardFollowup">${dashBuildFollowup(all, "today")}</div>
        </div>

        <div class="db-card">
          <div class="db-card-head">
            <h3>Today's Completed Activities</h3>
            <button class="db-btn-excel" onclick="dashboardExportExcel('todayCompleted')">⬇ Export Excel</button>
          </div>
          <div id="dashboardCompleted">${dashBuildTodayCompleted(all)}</div>
        </div>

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
    let container = dashEl("dashboard");

    if (!container) {
      const mainHost =
        document.querySelector("main.content") ||
        document.querySelector(".layout") ||
        dashEl("appView");
      if (mainHost) {
        container = document.createElement("section");
        container.id = "dashboard";
        container.className = "page";
        mainHost.appendChild(container);
      } else {
        console.error("Dashboard element with id='dashboard' is missing.");
        return;
      }
    }

    container.classList.remove("hidden");

    const client = dashDb();
    if (!client) {
      container.innerHTML = "<div class='db-card'>Database connection is not ready. Please refresh the page.</div>";
      console.error("Supabase database client 'db' is not available.");
      return;
    }

    const user = dashUser();
    const profile = dashProfile();

    if (!user || !user.id) {
      container.innerHTML = "<div class='db-card'>Login session not found. Please log in again.</div>";
      return;
    }

    dashInjectStyles();
    container.innerHTML = `<div class="db-card"><h3>Loading Dashboard...</h3><p class="db-muted">Please wait while activities are retrieved.</p></div>`;

    try {
      let activityQuery = client
        .from("activities")
        .select("*")
        .order("created_at", { ascending: false });

      if (profile && profile.organization_id) {
        activityQuery = activityQuery.eq("organization_id", profile.organization_id);
      }

      const activityResult = await activityQuery;
      if (activityResult.error) throw activityResult.error;

      const userActivities = (activityResult.data || []).filter(
        a => a.created_by === user.id || a.assigned_to === user.id
      );

      let clarificationQuery = client.from("activity_clarifications").select("*");
      if (profile && profile.organization_id) {
        clarificationQuery = clarificationQuery.eq("organization_id", profile.organization_id);
      }

      const clarificationResult = await clarificationQuery;
      let clarificationData = [];

      if (clarificationResult.error) {
        console.warn("Clarifications could not be loaded:", clarificationResult.error.message);
      } else {
        clarificationData = clarificationResult.data || [];
      }

      dashRenderPage(userActivities, clarificationData);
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

    const btnContainer = dashEl("dashboardGanttBtns") || target.parentElement;
    btnContainer.querySelectorAll(".db-btn").forEach(button =>
      button.classList.toggle("active", button.textContent.trim() === `${days} Days`)
    );
  };

  window.dashboardSetFollowup = function (mode) {
    const target = dashEl("dashboardFollowup");
    if (!target) return;

    window._dashboardFollowupMode = mode;
    target.innerHTML = dashBuildFollowup(window._dashboardActivities || [], mode);

    const btnContainer = dashEl("dashboardFollowupBtns") || target.parentElement;
    btnContainer.querySelectorAll(".db-btn").forEach(button => {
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
            ${["Not Started", "In Progress", "Completed", "Completed – Awaiting Review", "Closed/Approved", "On Hold", "Pending Clarification"].map(status =>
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
    const client = dashDb();
    const statusEl = dashEl("dbEditStatus");
    const progressEl = dashEl("dbEditProgress");
    const actionEl = dashEl("dbEditAction");
    const remarksEl = dashEl("dbEditRemarks");
    const saveButton = dashEl("dbSaveActivity");

    if (!client) {
      alert("Database connection not ready.");
      return;
    }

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
      updateData.actual_completion =
        oldActivity && oldActivity.actual_completion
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

      const keyColumn = oldActivity && oldActivity.id != null ? "id" : "activity_id";
      const result = await client
        .from("activities")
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
