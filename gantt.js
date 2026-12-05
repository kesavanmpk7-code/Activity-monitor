window._ganttDays = 14;

async function renderGantt(daysRange = window._ganttDays) {
  window._ganttDays = daysRange;
  const [{ data, error }, { data: profs }] = await Promise.all([
    db
      .from("activities")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
      .order("planned_start", { ascending: true }),
    db
      .from("profiles")
      .select("id,full_name,login_id")
      .eq("organization_id", currentProfile.organization_id)
  ]);

  if (error) {
    el("gantt").innerHTML = `<div class="card">⚠️ ${esc(error.message)}</div>`;
    return;
  }

  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  const rows = (data || []).filter(
    (r) => r.assigned_to === currentUser.id || r.created_by === currentUser.id || r.assigned_by === currentUser.id
  );

  // Build timeline window starting 2 days before today
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = toISODate(today);

  const windowStart = new Date(today);
  windowStart.setDate(windowStart.getDate() - 2);

  const days = [];
  for (let i = 0; i < daysRange; i++) {
    const d = new Date(windowStart);
    d.setDate(windowStart.getDate() + i);
    days.push({
      date: d,
      iso: toISODate(d),
      label: d.toLocaleDateString(undefined, { day: "2-digit", month: "short" }),
      weekday: d.toLocaleDateString(undefined, { weekday: "short" }),
      isToday: toISODate(d) === todayStr
    });
  }

  const getRunnerEmoji = (r, isOverdue) => {
    if (["Closed/Approved", "Completed – Awaiting Review"].includes(r.status)) return "🏁";
    if (["Temp. Hold", "On Hold"].includes(r.status)) return "⏸️";
    if (isOverdue) return "🚨";
    return "🏃";
  };

  el("gantt").innerHTML = `
    <h2>📅 Gantt Timeline — Daily Progress Runner</h2>
    <div class="card">
      <div class="table-toolbar">
        <div class="row">
          <button class="${daysRange === 7 ? "primary" : ""}" onclick="renderGantt(7)">7 Days</button>
          <button class="${daysRange === 14 ? "primary" : ""}" onclick="renderGantt(14)">14 Days</button>
          <button class="${daysRange === 30 ? "primary" : ""}" onclick="renderGantt(30)">30 Days</button>
        </div>
        <div class="small">
          🏃 Active Today &nbsp;|&nbsp; ⏸️ Temp. Hold &nbsp;|&nbsp; 🚨 Overdue &nbsp;|&nbsp; 🏁 Completed
        </div>
      </div>

      <div class="gantt-wrap">
        <table class="gantt-table">
          <thead>
            <tr>
              <th class="gantt-task-col">📝 Activity &amp; Window</th>
              ${days.map((d) => `
                <th class="gantt-day-head ${d.isToday ? "is-today" : ""}">
                  <div>${d.weekday}</div>
                  <div>${d.label}</div>
                  ${d.isToday ? "<div>TODAY</div>" : ""}
                </th>
              `).join("")}
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => {
              const sDate = new Date(r.planned_start || r.created_at);
              sDate.setHours(0, 0, 0, 0);
              const eDate = new Date(r.target_completion || sDate);
              eDate.setHours(0, 0, 0, 0);

              const totalDays = Math.max(1, Math.round((eDate - sDate) / 86400000) + 1);
              const isDone = ["Closed/Approved", "Completed – Awaiting Review"].includes(r.status);
              const isHold = ["Temp. Hold", "On Hold"].includes(r.status);
              const isOverdue = !isDone && eDate < today;
              const emoji = getRunnerEmoji(r, isOverdue);

              // Determine which day box displays the moving emoji today
              let activeEmojiISO = todayStr;
              if (today < sDate) activeEmojiISO = toISODate(sDate);
              else if (today > eDate && !isOverdue) activeEmojiISO = toISODate(eDate);

              const assignee = userMap[r.assigned_to];

              return `<tr>
                <td class="gantt-task-col" style="cursor:pointer;" onclick="openActivityDrawer('${r.id}')">
                  <strong>${esc(r.title)}</strong>
                  <div class="small">👤 ${esc(assignee?.full_name || "-")} • ${totalDays} day(s)</div>
                  <div class="small">${fmtShortDate(sDate)} → ${fmtShortDate(eDate)}</div>
                </td>
                ${days.map((d) => {
                  const inSpan = d.date >= sDate && d.date <= eDate;
                  const showEmojiHere = d.iso === activeEmojiISO && (inSpan || isOverdue);

                  if (!inSpan && !showEmojiHere) return `<td></td>`;

                  let boxCls = "in-span";
                  if (isDone) boxCls = "done-span";
                  else if (isHold) boxCls = "hold-span";
                  else if (isOverdue) boxCls = "overdue-span";
                  else if (d.date < today) boxCls = "past-span";

                  const dayIndex = Math.max(1, Math.round((d.date - sDate) / 86400000) + 1);

                  return `<td>
                    <div class="gantt-box ${boxCls} ${showEmojiHere ? "current-runner" : ""}"
                         title="Day ${dayIndex} of ${totalDays} (${d.label}) — ${r.status}"
                         onclick="openActivityDrawer('${r.id}')">
                      ${showEmojiHere ? emoji : `<span class="small">D${dayIndex}</span>`}
                    </div>
                  </td>`;
                }).join("")}
              </tr>`;
            }).join("") || `<tr><td colspan="${days.length + 1}">No activities scheduled in this range.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
