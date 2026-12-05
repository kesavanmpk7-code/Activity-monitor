async function renderHistory() {
  const [{ data, error }, { data: acts }, { data: profs }] = await Promise.all([
    db
      .from("activity_history")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
      .order("changed_at", { ascending: false })
      .limit(300),
    db
      .from("activities")
      .select("id,activity_id,title")
      .eq("organization_id", currentProfile.organization_id),
    db
      .from("profiles")
      .select("id,full_name,login_id")
      .eq("organization_id", currentProfile.organization_id)
  ]);

  if (error) {
    el("history").innerHTML = `<div class="card">&#9888;&#65039; ${esc(error.message)}</div>`;
    return;
  }

  const actMap = Object.fromEntries(
    (acts || []).map((a) => [a.id, `${a.activity_id ? a.activity_id + " - " : ""}${a.title}`])
  );
  const userMap = Object.fromEntries(
    (profs || []).map((u) => [u.id, u.full_name || u.login_id || "User"])
  );

  el("history").innerHTML = `<h2>&#128220; Activity History / Audit Trail</h2>
    <div class="card tablewrap">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <input type="text" placeholder="&#128269; Search activity, action, user, remarks..." oninput="filterDynamicTable('auditHistoryTable', this.value)" style="max-width:340px;">
        <button type="button" class="primary" onclick="exportHistoryCSV()">&#128229; Export Audit CSV</button>
      </div>
      <table id="auditHistoryTable" style="width:100%;font-size:0.84rem;">
        <thead>
          <tr>
            <th onclick="sortDynamicTable('auditHistoryTable',0)" style="cursor:pointer;width:145px;padding:8px 6px;">&#128197; Date/Time &#8645;</th>
            <th onclick="sortDynamicTable('auditHistoryTable',1)" style="cursor:pointer;padding:8px 6px;">&#128221; Activity &#8645;</th>
            <th onclick="sortDynamicTable('auditHistoryTable',2)" style="cursor:pointer;width:130px;padding:8px 6px;">&#9889; Action &#8645;</th>
            <th style="width:120px;padding:8px 6px;">&#128100; Changed By</th>
            <th style="width:110px;padding:8px 6px;">&#128260; Old</th>
            <th style="width:110px;padding:8px 6px;">&#10024; New</th>
            <th style="padding:8px 6px;">&#128172; Remarks</th>
          </tr>
        </thead>
        <tbody>
          ${
            (data || [])
              .map(
                (x) => `<tr>
                  <td style="padding:8px 6px;white-space:nowrap;">${fmtDate(x.changed_at)}</td>
                  <td style="padding:8px 6px;word-break:break-word;"><strong>${esc(actMap[x.activity_id] || x.activity_id || "-")}</strong></td>
                  <td style="padding:8px 6px;">${esc(x.action)}</td>
                  <td style="padding:8px 6px;">${esc(userMap[x.changed_by] || "-")}</td>
                  <td style="padding:8px 6px;word-break:break-word;">${esc(x.old_value || "-")}</td>
                  <td style="padding:8px 6px;word-break:break-word;">${esc(x.new_value || "-")}</td>
                  <td style="padding:8px 6px;word-break:break-word;">${esc(x.remarks || "-")}</td>
                </tr>`
              )
              .join("") || `<tr><td colspan="7" style="padding:12px;">&#128237; No audit history records yet.</td></tr>`
          }
        </tbody>
      </table>
    </div>`;
}

function exportHistoryCSV() {
  const table = el("auditHistoryTable");
  if (!table) return;
  const csv = Array.from(table.querySelectorAll("tr"))
    .filter((tr) => tr.style.display !== "none")
    .map((tr) =>
      Array.from(tr.querySelectorAll("th,td"))
        .map((cell) => `"${cell.textContent.replace(/\s+/g, " ").trim().replace(/"/g, '""')}"`)
        .join(",")
    )
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "audit_history_export.csv";
  link.click();
}
