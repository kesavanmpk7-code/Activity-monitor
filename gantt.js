
async function renderGantt() {
  const container = el("gantt");

  container.innerHTML = `
    <h2>Gantt / Roadmap</h2>
    <div class="card">Loading activities...</div>
  `;

  const { data, error } = await db
    .from("activities")
    .select(`
      activity_id,
      title,
      description,
      planned_start,
      target_completion,
      progress
    `)
    .order("planned_start", { ascending: true });

  if (error) {
    container.innerHTML = `
      <h2>Gantt / Roadmap</h2>
      <div class="card">
        Unable to load activities: ${esc(error.message)}
      </div>
    `;
    return;
  }

  const rows = data || [];

  container.innerHTML = `
    <h2>Gantt / Roadmap</h2>

    <div class="card tablewrap">
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Activity / Description</th>
            <th>Start</th>
            <th>Target</th>
            <th>Progress</th>
          </tr>
        </thead>

        <tbody>
          ${
            rows.length
              ? rows.map(x => `
                <tr>
                  <td>${esc(x.activity_id || "")}</td>

                  <td style="min-width:280px; white-space:normal;">
                    <div style="font-weight:600;">
                      ${esc(x.title || "")}
                    </div>

                    <div style="
                      margin-top:5px;
                      color:#64748b;
                      font-size:13px;
                      white-space:pre-wrap;
                      overflow-wrap:anywhere;
                    ">
                      ${esc(x.description || "No description provided")}
                    </div>
                  </td>

                  <td>${fmtDate(x.planned_start)}</td>

                  <td>${fmtDate(x.target_completion)}</td>

                  <td>${Number(x.progress || 0)}%</td>
                </tr>
              `).join("")
              : `<tr>
                   <td colspan="5">No activities available.</td>
                 </tr>`
          }
        </tbody>
      </table>
    </div>
  `;
}
