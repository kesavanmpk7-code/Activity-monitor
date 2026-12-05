async function renderHistory() {
  const [{ data, error }, { data: acts }, { data: profs }] = await Promise.all([
    db.from("activity_history")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
      .order("changed_at", { ascending: false })
      .limit(300),
    db.from("activities")
      .select("id,activity_id,title")
      .eq("organization_id", currentProfile.organization_id),
    db.from("profiles")
      .select("id,full_name,login_id")
      .eq("organization_id", currentProfile.organization_id)
  ]);

  if (error) {
    el("history").innerHTML = `<div class="card">âš ï¸ ${esc(error.message)}</div>`;
    return;
  }

  const actMap = Object.fromEntries((acts || []).map((a) => [a.id, `${a.activity_id || ""} - ${a.title}`]));
  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u.full_name || u.login_id || "User"]));

  el("history").innerHTML = `<h2>ðŸ“œ Activity History & Audit Trail</h2>
    <div class="card tablewrap">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <input type="text" placeholder="ðŸ” Search history, activity, action, user..." oninput="filterDynamicTable('historyTable', this.value)" style="max-width:340px;">
        <button onclick="exportTableCSV('historyTable', 'audit_history.csv')">ðŸ“¥ Export CSV</button>
      </div>
      <table id="historyTable">
        <thead>
          <tr>
            <th onclick="sortDynamicTable('historyTable',0)" style="cursor:pointer;">ðŸ•’ Date/Time â‡…</th>
            <th onclick="sortDynamicTable('historyTable',1)" style="cursor:pointer;">ðŸ“ Activity â‡…</th>
            <th onclick="sortDynamicTable('historyTable',2)" style="cursor:pointer;">âš¡ Action â‡…</th>
            <th>ðŸ”„ Old Value</th>
            <th>âœ… New Value</th>
            <th>ðŸ’¬ Remarks</th>
            <th>ðŸ‘¤ Changed By</th>
          </tr>
        </thead>
        <tbody>${
          (data || [])
            .map(
              (x) => `<tr>
                <td>${fmtDate(x.changed_at)}</td>
                <td><strong>${esc(actMap[x.activity_id] || x.activity_id)}</strong></td>
                <td>${esc(x.action)}</td>
                <td>${esc(x.old_value || "-")}</td>
                <td>${esc(x.new_value || "-")}</td>
                <td>${esc(x.remarks || "-")}</td>
                <td>${esc(userMap[x.changed_by] || "-")}</td>
              </tr>`
            )
            .join("") || `<tr><td colspan="7">ðŸ“­ No audit history records yet.</td></tr>`
        }</tbody>
      </table>
    </div>`;
}
