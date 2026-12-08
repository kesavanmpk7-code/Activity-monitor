/* STANDARD PLANNER - DASHBOARD
   Rebuilt because the uploaded dashboard.js ended mid-module and could not parse. */
(function () {
  "use strict";

  function dashboardHost() {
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

  window.renderDashboard = async function () {
    const host = dashboardHost();
    if (!host) return;
    host.classList.remove("hidden");

    if (!window.db || !window.currentUser || !window.currentProfile?.organization_id) {
      host.innerHTML = '<div class="card">Your session is not ready. Please sign in again.</div>';
      return;
    }

    host.innerHTML = '<div class="card">Loading dashboard…</div>';
    try {
      let query = window.db.from("activities").select("*")
        .eq("organization_id", window.currentProfile.organization_id)
        .order("created_at", { ascending: false });

      const role = String(window.currentProfile.role || "").toLowerCase();
      if (!["master", "organization_admin", "manager"].includes(role)) {
        query = query.or(`created_by.eq.${window.currentUser.id},assigned_by.eq.${window.currentUser.id},assigned_to.eq.${window.currentUser.id}`);
      }
      const { data, error } = await query;
      if (error) throw error;

      const rows = data || [];
      const completed = rows.filter(a => {
        const s = String(a.status || "").toLowerCase();
        return s.includes("completed") || s.includes("closed") || Number(a.progress || 0) >= 100;
      }).length;
      const overdue = rows.filter(a => {
        if (!a.target_completion) return false;
        const done = String(a.status || "").toLowerCase().includes("completed") ||
          String(a.status || "").toLowerCase().includes("closed") || Number(a.progress || 0) >= 100;
        return !done && new Date(a.target_completion) < new Date(new Date().toDateString());
      }).length;
      const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
      const date = v => v ? new Date(v).toLocaleDateString("en-GB") : "—";
      host.innerHTML = `
        <div class="db-wrap">
          <div class="db-heading"><div><h2>Dashboard</h2><div class="muted">Activity overview and recent updates</div></div>
            <button class="btn primary" type="button" onclick="loadPage('calendar')">Open Calendar</button>
          </div>
          <div class="grid db-kpis">
            <div class="card"><div class="muted">Total Activities</div><div class="kpi">${rows.length}</div></div>
            <div class="card"><div class="muted">Completed</div><div class="kpi">${completed}</div></div>
            <div class="card"><div class="muted">In Progress</div><div class="kpi">${rows.filter(a => String(a.status || "").toLowerCase().includes("progress")).length}</div></div>
            <div class="card"><div class="muted">Overdue</div><div class="kpi danger">${overdue}</div></div>
          </div>
          <div class="db-card">
            <div class="db-card-head"><h3>Recent Activities</h3><button  type="button" onclick="loadPage('own')">My Activities</button></div>
            <div class="tablewrap"><table class="activity-table"><thead><tr><th>Activity ID</th><th>Title</th><th>Status</th><th>Progress</th><th>Target Date</th></tr></thead>
            <tbody>${rows.slice(0, 15).map(a => `<tr>
              <td>${esc(a.activity_id || "—")}</td><td>${esc(a.title || "Untitled Activity")}</td>
              <td>${esc(a.status || "Not Started")}</td><td>${Math.max(0,Math.min(100,Number(a.progress || 0)))}%</td>
              <td>${date(a.target_completion)}</td></tr>`).join("") || '<tr><td colspan="5">No activities found.</td></tr>'}</tbody>
            </table></div>
          </div>
        </div>`;
    } catch (err) {
      console.error("Dashboard load error:", err);
      host.innerHTML = `<div class="card">Unable to load dashboard: ${String(err.message || err).replace(/[<>&"]/g, "")}</div>`;
    }
  };
})();
