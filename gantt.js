window._ganttDays = window._ganttDays || 28;
window._ganttRows = window._ganttRows || [];
window._ganttUserMap = window._ganttUserMap || {};

function setGanttRange(days) {
  window._ganttDays = days;
  renderGanttSection();
}

function renderGanttSection() {
  const container = el("ganttContainer");
  if (!container) return;

  const daysCount = window._ganttDays || 14;
  const rows = window._ganttRows || [];
  const userMap = window._ganttUserMap || {};

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const windowStart = new Date(todayMidnight);
  windowStart.setDate(windowStart.getDate() - 2);

  const dayColumns = [];
  for (let i = 0; i < daysCount; i++) {
    const d = new Date(windowStart);
    d.setDate(d.getDate() + i);
    const isToday = d.getTime() === todayMidnight.getTime();
    const dateKey = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
    const holidayValue = (window._ganttHolidayMap || {})[dateKey] || null;
    // Support both the typed format and older string-only holiday maps.
    const holiday = typeof holidayValue === "string"
      ? { name: holidayValue, type: "Company Holiday" }
      : holidayValue;
    const holidayType = String(holiday?.type || "Company Holiday").toLowerCase();
    const isPublicHoliday = !!holiday && holidayType.includes("public");

    dayColumns.push({
      date: d,
      isToday,
      label: d.toLocaleDateString(undefined, { day: "2-digit", month: "short" }),
      weekday: d.toLocaleDateString(undefined, { weekday: "short" }),
      dateKey,
      isSunday: d.getDay() === 0,
      holiday,
      isPublicHoliday
    });
  }

  const ganttRowsHtml = rows.map((r) => {
    const startRaw = r.planned_start || r.created_at;
    const endRaw = r.target_completion || startRaw;
    if (!startRaw) return "";

    const sDate = new Date(startRaw);
    const eDate = new Date(endRaw);
    const sMid = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate());
    const eMid = new Date(eDate.getFullYear(), eDate.getMonth(), eDate.getDate());
    const totalSpanDays = Math.max(1, Math.round((eMid - sMid) / 86400000) + 1);

    let runnerEmoji = "🏃"; // runner is mirrored below to face the opposite direction
    if (r.status === "Closed/Approved") runnerEmoji = "&#127937;";
    else if (r.status === "Completed - Awaiting Review" || r.status === "Completed \u2013 Awaiting Review") runnerEmoji = "&#128309;";
    else if (r.status === "On Hold") runnerEmoji = "&#9208;&#65039;";
    else if (todayMidnight > eMid) runnerEmoji = "&#128680;";
    else if (r.status === "Not Started") runnerEmoji = "🏃";

    let activeEmojiDateMid = todayMidnight.getTime();
    if (r.status === "Closed/Approved" || r.status === "Completed - Awaiting Review" || r.status === "Completed \u2013 Awaiting Review") {
      activeEmojiDateMid = eMid.getTime();
    } else if (todayMidnight < sMid) {
      activeEmojiDateMid = sMid.getTime();
    } else if (todayMidnight > eMid) {
      activeEmojiDateMid = todayMidnight.getTime();
    }

    const assignee = userMap[r.assigned_to];
    const ownerLabel = r.department
      ? esc(r.department)
      : (r.assigned_to === currentUser.id ? "Me" : esc(assignee?.full_name || assignee?.login_id || "Team"));

    const cellsHtml = dayColumns.map((col) => {
      const colMid = col.date.getTime();
      const inRange = colMid >= sMid.getTime() && colMid <= eMid.getTime();
      const isOverdueCell = colMid > eMid.getTime() && colMid <= todayMidnight.getTime() && !["Closed/Approved", "Completed - Awaiting Review", "Completed \u2013 Awaiting Review"].includes(r.status);
      const showEmoji = colMid === activeEmojiDateMid;
      const isTargetDay = r.target_completion && col.dateKey === String(r.target_completion).slice(0,10);
      const dayIndex = Math.round((colMid - sMid.getTime()) / 86400000) + 1;

      let bg = "transparent";
      let border = "1px solid #e2e8f0";
      if (inRange) {
        bg = r.status === "Closed/Approved" ? "#dcfce7" : r.status === "On Hold" ? "#fef3c7" : "#dbeafe";
        border = r.status === "Closed/Approved" ? "1px solid #86efac" : "1px solid #93c5fd";
      } else if (isOverdueCell) {
        bg = "#fee2e2"; border = "1px solid #fca5a5";
      }
      if (col.isSunday) { bg = "#fff7cc"; border = "1px solid #eab308"; }
      if (col.holiday && col.isPublicHoliday) { bg = "#dbeafe"; border = "2px solid #2563eb"; }
      else if (col.holiday) { bg = "#ffe4e6"; border = "1px solid #fb7185"; }
      if (isTargetDay) { bg = "#f3e8ff"; border = "2px solid #9333ea"; }
      if (col.isToday) border = "2px solid #2563eb";

      return `<td style="padding:4px;text-align:center;min-width:46px;background:${col.isToday ? "#eff6ff" : "#fff"};border-left:${col.isToday ? "2px solid #2563eb" : ""};">
        <div style="height:32px;border-radius:6px;background:${bg};border:${border};display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;"
             title="${esc(r.title)} | ${isTargetDay ? "Target date" : col.holiday ? `${esc(col.holiday.type)}: ${esc(col.holiday.name)}` : col.isSunday ? "Sunday" : `Day ${dayIndex} of ${totalSpanDays}`}" >
          ${isTargetDay ? `<span style="font-size:19px;line-height:1;" aria-label="Target date">🎯</span>` : showEmoji ? `<span style="display:inline-block;transform:scaleX(-1);font-size:18px;line-height:1;animation:bounceEmoji 1.6s infinite;">${runnerEmoji}</span>` : inRange ? `<span style="color:#475569;font-size:10px;">D${dayIndex}</span>` : col.holiday ? `<span style="font-size:10px;">${col.isPublicHoliday ? "🏛️" : "🏖️"}</span>` : col.isSunday ? `<span style="font-size:10px;">☀️</span>` : ""}
        </div>
      </td>`;
    }).join("");

    return `<tr>
      <td style="min-width:190px;position:sticky;left:0;background:#fff;z-index:2;border-right:2px solid #e2e8f0;">
        <a href="javascript:void(0)" onclick="openUpdate('${r.id}')" style="color:#0f172a;text-decoration:none;font-weight:600;">${esc(r.title)}</a>
        <div class="small">&#127981; ${ownerLabel} &bull; ${totalSpanDays}d span</div>
      </td>
      ${cellsHtml}
    </tr>`;
  }).join("");

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
      <div>
        <h3 style="margin:0;">&#128202; Activity Timeline &amp; Daily Moving Gantt Chart</h3>
        <span class="small">🎯 Target date &nbsp; 🏛️ Public holiday (blue) &nbsp; 🏖️ Company holiday (pink) &nbsp; ☀️ Sunday &nbsp; 🏃 Active (faces left) &nbsp; ⏸️ On hold &nbsp; 🚨 Overdue</span>
      </div>
      <div class="row">
        <button type="button" class="${daysCount === 7 ? "primary" : ""}" onclick="setGanttRange(7)">7 Days</button>
        <button type="button" class="${daysCount === 14 ? "primary" : ""}" onclick="setGanttRange(14)">14 Days</button>
        <button type="button" class="${daysCount === 28 ? "primary" : ""}" onclick="setGanttRange(28)">28 Days</button>
      </div>
    </div>
    <div class="tablewrap">
      <table>
        <thead>
          <tr>
            <th style="position:sticky;left:0;background:#f8fafc;z-index:3;">&#128221; Activity</th>
            ${dayColumns.map((c) => `
              <th style="text-align:center;min-width:46px;padding:6px 4px;${c.isToday ? "background:#2563eb;color:#fff;" : c.isPublicHoliday ? "background:#dbeafe;color:#1e40af;" : c.holiday ? "background:#ffe4e6;color:#9f1239;" : c.isSunday ? "background:#fff7cc;color:#854d0e;" : ""}">
                <div style="font-size:10px;">${c.isToday ? "TODAY" : c.weekday}</div>
                <div style="font-size:11px;">${c.label}</div>
              </th>
            `).join("")}
          </tr>
        </thead>
        <tbody>
          ${ganttRowsHtml || `<tr><td colspan="${daysCount + 1}">&#128237; No scheduled activities to display on Gantt chart.</td></tr>`}
        </tbody>
      </table>
    </div>`;
}
