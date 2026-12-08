window._ganttDays = window._ganttDays || 28;
window._ganttRows = window._ganttRows || [];
window._ganttUserMap = window._ganttUserMap || {};

function setGanttRange(days) {
  window._ganttDays = days;
  renderGanttSection();
}

function setGanttFilter(filter) {
  window._ganttFilter = filter || "total";
  renderGanttSection();
}

function renderGanttSection() {
  const container = el("ganttContainer");
  if (!container) return;

  const daysCount = window._ganttDays || 14;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const allRows = window._ganttRows || [];
  const todayKeyForFilter = `${todayMidnight.getFullYear()}-${String(todayMidnight.getMonth() + 1).padStart(2, "0")}-${String(todayMidnight.getDate()).padStart(2, "0")}`;
  const isCompletedRow = activity => {
    const st = String(activity.status || "").toLowerCase();
    return st.includes("completed") || st.includes("closed") || Number(activity.progress || 0) >= 100 || !!activity.actual_completion;
  };
  const isOverdueRow = activity => !!activity.target_completion && String(activity.target_completion).slice(0, 10) < todayKeyForFilter && !isCompletedRow(activity);
  const isInProgressRow = activity => {
    if (isCompletedRow(activity) || isOverdueRow(activity)) return false;
    const st = String(activity.status || "").toLowerCase();
    const progress = Number(activity.progress || 0);
    return st.includes("progress") || st.includes("working") || st.includes("started") || (progress > 0 && progress < 100);
  };
  const isOpenRow = activity => !isCompletedRow(activity) && !isOverdueRow(activity) && !isInProgressRow(activity);
  const filter = window._ganttFilter || "total";
  const rows = filter === "completed" ? allRows.filter(isCompletedRow)
    : filter === "open" ? allRows.filter(isOpenRow)
    : filter === "inprogress" ? allRows.filter(isInProgressRow)
    : filter === "overdue" ? allRows.filter(isOverdueRow) : allRows;
  const windowStart = new Date(todayMidnight);
  windowStart.setDate(windowStart.getDate() - 2);

  const dayColumns = [];
  for (let i = 0; i < daysCount; i++) {
    const date = new Date(windowStart);
    date.setDate(date.getDate() + i);
    const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const holidayValue = (window._ganttHolidayMap || {})[dateKey] || null;
    const holiday = typeof holidayValue === "string"
      ? { name: holidayValue, type: "Company Holiday" }
      : holidayValue;
    const isPublicHoliday = !!holiday && String(holiday.type || "").toLowerCase().includes("public");
    dayColumns.push({
      date,
      dateKey,
      isToday: date.getTime() === todayMidnight.getTime(),
      label: date.toLocaleDateString(undefined, { day: "2-digit", month: "short" }),
      weekday: date.toLocaleDateString(undefined, { weekday: "short" }),
      isSunday: date.getDay() === 0,
      holiday,
      isPublicHoliday
    });
  }

  const ganttRowsHtml = rows.map(activity => {
    const startRaw = activity.planned_start || activity.created_at;
    const targetRaw = activity.target_completion || startRaw;
    if (!startRaw) return "";

    const startDate = new Date(startRaw);
    const targetDate = new Date(targetRaw);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(targetDate.getTime())) return "";
    const startMid = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const targetMid = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
    const completionDate = activity.actual_completion ? new Date(activity.actual_completion) : null;
    const completionMid = completionDate && !Number.isNaN(completionDate.getTime())
      ? new Date(completionDate.getFullYear(), completionDate.getMonth(), completionDate.getDate())
      : null;
    const completed = !!completionMid;
    // Completed activities stop at the actual completion date; unfinished activities keep their target-date span.
    const timelineEnd = completed ? completionMid : targetMid;
    const totalSpanDays = Math.max(1, Math.round((timelineEnd - startMid) / 86400000) + 1);
    const status = String(activity.status || "").toLowerCase();

    let runnerEmoji = "🏃";
    if (status.includes("closed")) runnerEmoji = "🏁";
    else if (status.includes("completed")) runnerEmoji = "🔵";
    else if (status.includes("hold")) runnerEmoji = "⏸️";
    else if (todayMidnight > targetMid) runnerEmoji = "🚨";

    let activeEmojiDate = todayMidnight.getTime();
    if (completed) activeEmojiDate = completionMid.getTime();
    else if (todayMidnight < startMid) activeEmojiDate = startMid.getTime();
    else if (todayMidnight > targetMid) activeEmojiDate = todayMidnight.getTime();

    const cellsHtml = dayColumns.map(column => {
      const columnMid = column.date.getTime();
      const beforeCompletion = completed && columnMid >= startMid.getTime() && columnMid < completionMid.getTime();
      const onCompletion = completed && columnMid === completionMid.getTime();
      const inRange = completed
        ? beforeCompletion || onCompletion
        : columnMid >= startMid.getTime() && columnMid <= targetMid.getTime();
      const afterCompletion = completed && columnMid > completionMid.getTime();
      const isOverdueCell = !completed && columnMid > targetMid.getTime() && columnMid <= todayMidnight.getTime() && !status.includes("closed") && !status.includes("completed");
      const showEmoji = !completed && columnMid === activeEmojiDate;
      // Keep the original target-date marker visible even when completion happened earlier.
      const isTargetDay = !!activity.target_completion && column.dateKey === String(activity.target_completion).slice(0, 10);
      const dayIndex = Math.round((columnMid - startMid.getTime()) / 86400000) + 1;

      let bg = "#ffffff";
      let border = "1px solid #e2e8f0";
      if (inRange) {
        bg = completed && onCompletion ? "#dcfce7" : status.includes("hold") ? "#fef3c7" : "#dbeafe";
        border = completed && onCompletion ? "2px solid #16a34a" : status.includes("hold") ? "1px solid #f59e0b" : "1px solid #93c5fd";
      } else if (isOverdueCell) {
        bg = "#fee2e2";
        border = "1px solid #fca5a5";
      }

      // Keep Calendar weekend / holiday markings visible on the Gantt timeline.
      if (column.isSunday) { bg = "#fff7cc"; border = "1px solid #eab308"; }
      if (column.holiday && column.isPublicHoliday) { bg = "#dbeafe"; border = "2px solid #2563eb"; }
      else if (column.holiday) { bg = "#ffe4e6"; border = "1px solid #fb7185"; }
      if (isTargetDay && !onCompletion) { bg = "#f3e8ff"; border = "2px solid #9333ea"; }
      if (onCompletion) { bg = "#dcfce7"; border = "2px solid #16a34a"; }
      if (column.isToday) border = "2px solid #2563eb";

      let cellLabel = "";
      if (onCompletion && isTargetDay) cellLabel = "<span style=\"font-size:17px;line-height:1;\" aria-label=\"Target date and actual completion date\">🎯✅</span>";
      else if (onCompletion) cellLabel = "<span style=\"font-size:18px;line-height:1;\" aria-label=\"Completed date\">✅</span>";
      else if (isTargetDay) cellLabel = "<span style=\"font-size:19px;line-height:1;\" aria-label=\"Target date\">🎯</span>";
      else if (showEmoji) cellLabel = `<span style="display:inline-block;transform:scaleX(-1);font-size:18px;line-height:1;animation:bounceEmoji 1.6s infinite;">${runnerEmoji}</span>`;
      else if (inRange) cellLabel = `<span style="color:${onCompletion ? "#166534" : "#475569"};font-size:10px;">D${dayIndex}</span>`;
      else if (column.holiday) cellLabel = `<span style="font-size:10px;">${column.isPublicHoliday ? "🏛️" : "🏖️"}</span>`;
      else if (column.isSunday) cellLabel = "<span style=\"font-size:10px;\">☀️</span>";

      const tooltip = onCompletion && isTargetDay
        ? `${activity.title} | Target date and actual completion date`
        : onCompletion
          ? `${activity.title} | Actual completion date`
          : isTargetDay
            ? `${activity.title} | Target date`
          : column.holiday
            ? `${column.holiday.type}: ${column.holiday.name}`
            : column.isSunday ? "Sunday" : inRange ? `Day ${dayIndex} of ${totalSpanDays}` : "";

      return `<td style="padding:4px;text-align:center;min-width:46px;background:${column.isToday ? "#eff6ff" : "#fff"};border-left:${column.isToday ? "2px solid #2563eb" : ""};">
        <div style="height:32px;border-radius:6px;background:${bg};border:${border};display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;" title="${String(tooltip).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[ch]))}">${cellLabel}</div>
      </td>`;
    }).join("");

    return `<tr>
      <td style="min-width:190px;position:sticky;left:0;background:#fff;z-index:2;border-right:2px solid #e2e8f0;">
        <a href="javascript:void(0)" onclick="openUpdate('${activity.id}')" style="color:#0f172a;text-decoration:none;font-weight:600;">${String(activity.title || "Untitled").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[ch]))}</a>
        ${activity.description ? `<div class="small" style="white-space:normal;max-width:240px;">${String(activity.description).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[ch]))}</div>` : ""}
        <div class="small">${totalSpanDays}d span</div>
      </td>
      ${cellsHtml}
    </tr>`;
  }).join("");

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
      <div>
        <h3 style="margin:0;">&#128202; Activity Timeline &amp; Daily Moving Gantt Chart</h3>
        <span class="small">🎯 Target date &nbsp; ✅ Actual completion date (green) &nbsp; 🏛️ Public holiday (blue) &nbsp; 🏖️ Company holiday (pink) &nbsp; ☀️ Sunday &nbsp; 🏃 Active (faces left) &nbsp; ⏸️ On hold &nbsp; 🚨 Overdue</span>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:7px;">
        <div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end;">
          <button type="button" onclick="setGanttFilter('total')" style="background:${filter === "total" ? "#334155" : "#f1f5f9"};color:${filter === "total" ? "#fff" : "#334155"};border:1px solid #64748b;font-weight:600;">All Details (${allRows.length})</button>
          <button type="button" onclick="setGanttFilter('open')" style="background:${filter === "open" ? "#fef3c7" : "#fffbeb"};color:#92400e;border:1px solid #f59e0b;font-weight:600;">Open (${allRows.filter(isOpenRow).length})</button>
          <button type="button" onclick="setGanttFilter('inprogress')" style="background:${filter === "inprogress" ? "#dbeafe" : "#eff6ff"};color:#1d4ed8;border:1px solid #3b82f6;font-weight:600;">In Progress (${allRows.filter(isInProgressRow).length})</button>
          <button type="button" onclick="setGanttFilter('completed')" style="background:${filter === "completed" ? "#dcfce7" : "#f0fdf4"};color:#166534;border:1px solid #22c55e;font-weight:600;">Completed (${allRows.filter(isCompletedRow).length})</button>
          <button type="button" onclick="setGanttFilter('overdue')" style="background:${filter === "overdue" ? "#fee2e2" : "#fef2f2"};color:#991b1b;border:1px solid #ef4444;font-weight:600;">Overdue (${allRows.filter(isOverdueRow).length})</button>
        </div>
        <div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end;">
          <button type="button" onclick="exportGanttExcel()">⬇ Download Gantt Excel</button>
          <button type="button" class="${daysCount === 7 ? "primary" : ""}" onclick="setGanttRange(7)">7 Days</button>
          <button type="button" class="${daysCount === 14 ? "primary" : ""}" onclick="setGanttRange(14)">14 Days</button>
          <button type="button" class="${daysCount === 28 ? "primary" : ""}" onclick="setGanttRange(28)">28 Days</button>
        </div>
      </div>
    </div>
    <div class="tablewrap"><table>
      <thead><tr><th style="position:sticky;left:0;background:#f8fafc;z-index:3;">&#128221; Activity</th>
        ${dayColumns.map(column => `<th style="text-align:center;min-width:46px;padding:6px 4px;${column.isToday ? "background:#2563eb;color:#fff;" : column.isPublicHoliday ? "background:#dbeafe;color:#1e40af;" : column.holiday ? "background:#ffe4e6;color:#9f1239;" : column.isSunday ? "background:#fff7cc;color:#854d0e;" : ""}"><div style="font-size:10px;">${column.isToday ? "TODAY" : column.weekday}</div><div style="font-size:11px;">${column.label}</div></th>`).join("")}
      </tr></thead>
      <tbody>${ganttRowsHtml || `<tr><td colspan="${daysCount + 1}">&#128237; No scheduled activities to display on Gantt chart.</td></tr>`}</tbody>
    </table></div>`;
}


window.exportGanttExcel = function () {
  const table = document.querySelector("#ganttContainer .tablewrap table");
  if (!table) { alert("Gantt chart is not available to export."); return; }
  const today = new Date().toISOString().slice(0, 10);
  const filterName = ({ total: "All_Details", open: "Open", inprogress: "In_Progress", completed: "Completed", overdue: "Overdue" })[window._ganttFilter || "total"] || "All_Details";
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"><style>table{border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:10pt}th{background:#1e293b;color:#fff;border:1px solid #cbd5e1;padding:7px}td{border:1px solid #cbd5e1;padding:6px;text-align:center;vertical-align:middle}td:first-child{text-align:left}</style></head><body><h3>Activity Timeline &amp; Gantt Chart - ${today}</h3><p>Status filter: ${filterName.replace(/_/g, " ")} | Timeline: ${window._ganttDays || 28} Days</p>${table.outerHTML}</body></html>`;
  const blob = new Blob(["\uFEFF" + html], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = `Activity_Gantt_${filterName}_${today}.xls`;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
};


/* Separate dashboard timeline for Notes & Reminders. The existing activity Gantt above is untouched. */
window._dashboardNotesGanttDays = window._dashboardNotesGanttDays || 28;
window.setDashboardNotesGanttRange = function (days) {
  const allowed = [7, 14, 28];
  window._dashboardNotesGanttDays = allowed.includes(Number(days)) ? Number(days) : 28;
  renderNotesReminderTimeline();
};
window.showDashboardNotesForDate = function (dateKey, type) {
  const records = (window._dashboardNotes || []).filter(row => String(row.note_date || '').slice(0, 10) === dateKey && String(row.entry_type || 'Reminder').toLowerCase() === String(type).toLowerCase());
  const escText = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const modalId = 'dashboardNotesGanttDetail';
  document.getElementById(modalId)?.remove();
  const modal = document.createElement('div');
  modal.id = modalId;
  modal.style.cssText = 'position:fixed;inset:0;background:#0f172a99;z-index:10060;display:flex;align-items:center;justify-content:center;padding:16px;';
  modal.innerHTML = `<div style="background:var(--card,#fff);color:var(--text,#0f172a);width:min(680px,100%);max-height:85vh;overflow:auto;border-radius:14px;padding:20px;box-shadow:0 20px 60px #0004;">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;"><div><h3 style="margin:0">${type === 'Note' ? '📝 Notes' : '🔔 Reminders'} — ${escText(new Date(dateKey + 'T00:00:00').toLocaleDateString('en-GB'))}</h3><div class="muted">${records.length} entr${records.length === 1 ? 'y' : 'ies'}</div></div><button type="button" onclick="document.getElementById('${modalId}')?.remove()" aria-label="Close">×</button></div>
    ${records.map(row => `<article style="border:1px solid #cbd5e1;border-radius:9px;padding:12px;margin-top:10px;"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;"><strong>${escText(row.title || 'Untitled')}</strong><span class="badge ${String(row.status || 'Open').toLowerCase() === 'completed' ? 'badge-green' : 'badge-blue'}">${escText(row.status || 'Open')}</span></div><div style="white-space:pre-wrap;margin-top:7px;">${escText(row.note || 'No details added.')}</div>${row.result ? `<div style="white-space:pre-wrap;margin-top:8px;"><strong>Result / Update:</strong> ${escText(row.result)}</div>` : ''}</article>`).join('') || '<p class="muted">No entries found for this date.</p>'}
    <div style="display:flex;justify-content:flex-end;margin-top:14px;"><button type="button" onclick="document.getElementById('${modalId}')?.remove();loadPage('notesReminders')">Open Notes &amp; Reminders</button></div>
  </div>`;
  modal.addEventListener('click', event => { if (event.target === modal) modal.remove(); });
  document.body.appendChild(modal);
};
window.renderNotesReminderTimeline = function () {
  const host = document.getElementById('dashboardNotesGanttContainer');
  if (!host) return;
  const days = [7, 14, 28].includes(Number(window._dashboardNotesGanttDays)) ? Number(window._dashboardNotesGanttDays) : 28;
  window._dashboardNotesGanttDays = days;
  const today = new Date(); today.setHours(0,0,0,0);
  const start = new Date(today); start.setDate(start.getDate() - 2);
  const dateKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const dates = Array.from({length:days}, (_, i) => { const d = new Date(start); d.setDate(d.getDate()+i); return {date:d,key:dateKey(d),today:d.getTime()===today.getTime()}; });
  const records = window._dashboardNotes || [];
  const makeRow = (type, icon, label, color, bg) => `<tr><th style="position:sticky;left:0;z-index:2;background:#f8fafc;text-align:left;min-width:190px;">${icon} ${label}</th>${dates.map(day => {
    const count = records.filter(row => String(row.note_date || '').slice(0,10) === day.key && String(row.entry_type || 'Reminder').toLowerCase() === type.toLowerCase()).length;
    const marker = count ? `<button type="button" title="View ${count} ${label.toLowerCase()} for ${day.key}" onclick="showDashboardNotesForDate('${day.key}','${type}')" style="width:100%;min-height:31px;border:1px solid ${color};border-radius:6px;background:${bg};cursor:pointer;font-size:12px;font-weight:700;color:#1e293b;">${icon} ${count > 1 ? count : ''}</button>` : `<div style="height:31px;border:1px solid #e2e8f0;border-radius:6px;background:${day.today ? '#eff6ff' : '#fff'};"></div>`;
    return `<td style="padding:3px;min-width:46px;text-align:center;background:${day.today ? '#eff6ff' : '#fff'};">${marker}</td>`;
  }).join('')}</tr>`;
  host.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;"><div><h3 style="margin:0;">🗓️ Notes &amp; Reminders Timeline</h3><div class="small">Separate from the Activity Gantt chart · Click a marker to view entries for that date</div></div><div class="row" style="gap:6px;flex-wrap:wrap;"><button type="button" class="${days===7?'primary':''}" onclick="setDashboardNotesGanttRange(7)">7 Days</button><button type="button" class="${days===14?'primary':''}" onclick="setDashboardNotesGanttRange(14)">14 Days</button><button type="button" class="${days===28?'primary':''}" onclick="setDashboardNotesGanttRange(28)">28 Days</button></div></div>
  <div class="tablewrap"><table><thead><tr><th style="position:sticky;left:0;background:#f8fafc;z-index:3;min-width:190px;">Type</th>${dates.map(day=>`<th style="text-align:center;min-width:46px;padding:6px 3px;${day.today?'background:#2563eb;color:#fff;':''}"><div style="font-size:10px;">${day.today?'TODAY':day.date.toLocaleDateString(undefined,{weekday:'short'})}</div><div style="font-size:11px;">${day.date.toLocaleDateString(undefined,{day:'2-digit',month:'short'})}</div></th>`).join('')}</tr></thead><tbody>${makeRow('Reminder','🔔','Reminders','#f59e0b','#fffbeb')}${makeRow('Note','📝','Notes','#3b82f6','#eff6ff')}</tbody></table></div>`;
};
