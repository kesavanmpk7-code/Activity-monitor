window._ganttDays = 14;
window._ganttRows = [];
window._ganttUserMap = {};

function setGanttRange(days) {
  window._ganttDays = days;
  renderGanttSection();
}

function renderGanttSection() {
  const container = el("ganttContainer") || el("gantt");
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
    dayColumns.push({
      date: d,
      isToday,
      label: d.toLocaleDateString(undefined, { day: "2-digit", month: "short" }),
      weekday: d.toLocaleDateString(undefined, { weekday: "short" })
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

    let runnerEmoji = "&#127939;";
    if (r.status === "Closed/Approved") runnerEmoji = "&#127937;";
    else if (r.status === "Completed – Awaiting Review" || r.status === "Completed - Awaiting Review") runnerEmoji = "&#128309;";
    else if (r.status === "On Hold") runnerEmoji = "&#9208;&#65039;";
    else if (todayMidnight > eMid) runnerEmoji = "&#128680;";
    else if (r.status === "Not Started") runnerEmoji = "&#128694;";

    let activeEmojiDateMid = todayMidnight.getTime();
    if (r.status === "Closed/Approved" || r.status === "Completed – Awaiting Review" || r.status === "Completed - Awaiting Review") {
      activeEmojiDateMid = eMid.getTime();
    } else if (todayMidnight < sMid) {
      activeEmojiDateMid = sMid.getTime();
    } else if (todayMidnight > eMid) {
      activeEmojiDateMid = todayMidnight.getTime();
    }

    const assignee = userMap[r.assigned_to];
    const assigneeLabel = r.assigned_to === currentUser.id ? "Me" : (assignee?.full_name || assignee?.login_id || "User");

    const cellsHtml = dayColumns.map((col) => {
      const colMid = col.date.getTime();
      const inRange = colMid >= sMid.getTime() && colMid <= eMid.getTime();
      const isOverdueCell = colMid > eMid.getTime() && colMid <= todayMidnight.getTime() && !["Closed/Approved", "Completed – Awaiting Review", "Completed - Awaiting Review"].includes(r.status);
      const showEmoji = colMid === activeEmojiDateMid;
      const dayIndex = Math.round((colMid - sMid.getTime()) / 86400000) + 1;

      let bg = "transparent";
      let border = "1px solid #e2e8f0";
      if (inRange) {
        bg = r.status === "Closed/Approved" ? "#dcfce7" : r.status === "On Hold" ? "#fef3c7" : "#dbeafe";
        border = r.status === "Closed/Approved" ? "1px solid #86efac" : "1px solid #93c5fd";
      } else if (isOverdueCell) {
        bg = "#fee2e2";
        border = "1px solid #fca5a5";
      }
      if (col.isToday) border = "2px solid #2563eb";

      return `<td style="padding:4px;text-align:center;min-width:46px;background:${col.isToday ? "#eff6ff" : "#fff"};border-left:${col.isToday ? "2px solid #2563eb" : ""};">
        <div style="height:32px;border-radius:6px;background:${bg};border:${border};display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;"
             title="${esc(r.title)} | Day ${dayIndex} of ${totalSpanDays}">
          ${showEmoji ? `<span style="font-size:16px;line-height:1;animation:bounceEmoji 1.6s infinite;">${runnerEmoji}</span>` : inRange ? `<span style="color:#475569;font-size:10px;">D${dayIndex}</span>` : ""}
        </div>
      </td>`;
    }).join("");

    return `<tr>
      <td style="min-width:190px;position:sticky;left:0;background:#fff;z-index:2;border-right:2px solid #e2e8f0;">
        <a href="javascript:void(0)" onclick="openUpdate('${r.id}')" style="color:#0f172a;text-decoration:none;font-weight:600;">${esc(r.title)}</a>
        <div class="small">&#128100; ${esc(assigneeLabel)} &bull; ${totalSpanDays}d span</div>
      </td>
      ${cellsHtml}
    </tr>`;
  }).join("");

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
      <div>
        <h3 style="margin:0;">&#128202; Activity Timeline &amp; Daily Moving Gantt Chart</h3>
        <span class="small">Boxes = Total Days between Start &amp; End Date &bull; Emoji advances daily to <strong>Today</strong> (&#127939; Active, &#9208;&#65039; Hold, &#128680; Overdue, &#127937; Done)</span>
      </div>
      <div class="row">
        <button type="button" class="${daysCount === 7 ? "primary" : ""}" onclick="setGanttRange(7)">7 Days</button>
        <button type="button" class="${daysCount === 14 ? "primary" : ""}" onclick="setGanttRange(14)">14 Days</button>
        <button type="button" class="${daysCount === 30 ? "primary" : ""}" onclick="setGanttRange(30)">30 Days</button>
      </div>
    </div>
    <div class="tablewrap">
      <table>
        <thead>
          <tr>
            <th style="position:sticky;left:0;background:#f8fafc;z-index:3;">&#128221; Activity</th>
            ${dayColumns.map((c) => `
              <th style="text-align:center;min-width:46px;padding:6px 4px;${c.isToday ? "background:#2563eb;color:#fff;" : ""}">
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

async function renderDashboard() {
  const [{ data, error }, { data: profs }] = await Promise.all([
    db.from("activities").select("*").eq("organization_id", currentProfile.organization_id).order("target_completion", { ascending: true }),
    db.from("profiles").select("id,full_name,login_id,email,department").eq("organization_id", currentProfile.organization_id)
  ]);

  if (error) {
    el("dashboard").innerHTML = `<div class="card">&#9888;&#65039; ${esc(error.message)}</div>`;
    return;
  }

  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  const rows = data || [];
  const count = (fn) => rows.filter(fn).length;
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);

  const overdue = count((x) => x.target_completion && new Date(x.target_completion) < now && !["Closed/Approved", "Completed – Awaiting Review", "Completed - Awaiting Review"].includes(x.status));
  const myRows = rows.filter((x) => x.assigned_to === currentUser.id);
  const todayList = myRows.filter((x) => {
    const targetDay = x.target_completion ? new Date(x.target_completion).toISOString().slice(0, 10) : "";
    const startDay = x.planned_start ? new Date(x.planned_start).toISOString().slice(0, 10) : "";
    return targetDay === todayKey || startDay === todayKey;
  });

  window._ganttRows = rows;
  window._ganttUserMap = userMap;

  el("dashboard").innerHTML = `<h2>&#128202; Dashboard</h2>
    <div class="grid">
      <div class="card"><div class="muted">&#128203; Total Activities</div><div class="kpi">${rows.length}</div></div>
      <div class="card"><div class="muted">&#128308; Not Started</div><div class="kpi">${count((x) => x.status === "Not Started")}</div></div>
      <div class="card"><div class="muted">&#128993; In Progress</div><div class="kpi">${count((x) => x.status === "In Progress")}</div></div>
      <div class="card"><div class="muted">&#9208;&#65039; Temp. Hold</div><div class="kpi">${count((x) => x.status === "On Hold")}</div></div>
      <div class="card"><div class="muted">&#128680; Overdue</div><div class="kpi danger">${overdue}</div></div>
      <div class="card"><div class="muted">&#128994; Closed / Approved</div><div class="kpi">${count((x) => x.status === "Closed/Approved")}</div></div>
    </div>

    <div class="card"><h3>&#9889; Quick Actions</h3><div class="row">
      <button type="button" class="primary" onclick="loadPage('own');newOwnActivity()">&#10133; New Own Activity</button>
      <button type="button" onclick="loadPage('assign')">&#128228; Assign Work</button>
      <button type="button" onclick="loadPage('assigned')">&#128229; Assigned to Me</button>
      <button type="button" onclick="loadPage('reports')">&#128200; Summary Report</button>
    </div></div>

    <div class="card" id="ganttContainer"></div>

    <div class="card">
      <h3>&#128197; My Today's Focus (${fmtShortDate(now)})</h3>
      ${todayList.length ? `<div class="tablewrap"><table>
        <thead><tr><th>S.No</th><th>&#128194; Category</th><th>&#128221; Activity</th><th>&#128172; Latest Comment</th><th>&#9889; Action</th></tr></thead>
        <tbody>${todayList.map((r, idx) => `<tr>
          <td>${idx + 1}</td>
          <td>${esc(r.activity_type)}</td>
          <td><strong>${esc(r.title)}</strong> ${statusBadge(r.status)}</td>
          <td>${esc(r.remarks || "-")}</td>
          <td><button type="button" class="primary" onclick="openUpdate('${r.id}')">&#9999;&#65039; Update / Chat</button></td>
        </tr>`).join("")}</tbody>
      </table></div>` : `<p class="muted">&#127881; No activities due or starting specifically today.</p>`}
    </div>`;

  renderGanttSection();
}

async function renderGanttPage() {
el("gantt").innerHTML = <div class="card" id="ganttContainer"></div>;
const [{ data }, { data: profs }] = await Promise.all([
db.from("activities").select("*").eq("organization_id", currentProfile.organization_id).order("target_completion", { ascending: true }),
db.from("profiles").select("id,full_name,login_id,email,department").eq("organization_id", currentProfile.organization_id)
]);
window._ganttRows = data || [];
window._ganttUserMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
renderGanttSection();
}
