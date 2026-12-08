/* =========================================================
   STANDARD PLANNER - ACTIVITIES MODULE
   activities.js (Section 1 of 4)
   ========================================================= */

function activityCanManage(row) {
  const role = String(currentProfile?.role || "").toLowerCase();
  return (
    row.assigned_by === currentUser?.id ||
    row.created_by === currentUser?.id ||
    ["master", "organization_admin", "manager"].includes(role)
  );
}

function activityCanUpdateProgress(row) {
  const role = String(currentProfile?.role || "").toLowerCase();
  return (
    row.assigned_to === currentUser?.id ||
    (!row.assigned_to && String(row.department || "").trim().toLowerCase() === String(currentProfile?.department || "").trim().toLowerCase() && !!currentProfile?.department) ||
    ["master", "organization_admin", "manager"].includes(role)
  );
}

function activityBadge(value) {
  const v = String(value || "Not Started");
  return `<span class="badge">${esc(v)}</span>`;
}

function activityDateInput(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function ensureActivityStyles() {
  if (document.getElementById("spActivityStyles")) return;
  const s = document.createElement("style");
  s.id = "spActivityStyles";
  s.textContent = `
    .act-card { background:var(--card,#fff); border:1px solid var(--border,#cbd5e1); border-radius:10px; padding:14px; max-width:100%; box-sizing:border-box; }
    .act-filters { display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:10px; margin-bottom:12px; }
    .act-filters .field { margin:0; min-width:0; }
    .act-filters input, .act-filters select { width:100%; box-sizing:border-box; }
    .act-table-scroll { width:100%; overflow-x:auto; -webkit-overflow-scrolling:touch; border:1px solid var(--border,#e2e8f0); border-radius:8px; }
    .act-table { width:100%; min-width:720px; border-collapse:collapse; font-size:13px; }
    .act-table th, .act-table td { padding:10px 9px; border-bottom:1px solid var(--border,#e2e8f0); text-align:left; vertical-align:top; }
    .act-table th { background:var(--surface,#f8fafc); white-space:nowrap; font-weight:600; }
    .act-desc-sub { font-size:12px; color:var(--muted,#64748b); margin-top:3px; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
    .act-dept-pill { display:inline-block; margin-top:4px; font-size:11px; padding:1px 7px; border-radius:999px; background:#f1f5f9; color:#334155; }
    .act-actions { display:flex; flex-wrap:wrap; gap:5px; }
  `;
  document.head.appendChild(s);
}
/* activities.js (Section 2 of 4) */

async function renderOwn() {
  ensureActivityStyles();
  el("own").innerHTML = `<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
    <h2 class="module-title" style="margin:0;">🎯 My Own Activities</h2>
    <button class="primary" onclick="newOwnActivity()">＋ New Activity</button>
  </div>
  <div id="ownList"></div>`;

  const { data, error } = await db
    .from("activities")
    .select("*")
    .eq("organization_id", currentProfile.organization_id)
    .or(`created_by.eq.${currentUser.id},assigned_to.eq.${currentUser.id}`)
    .order("created_at", { ascending: false });

  if (error) {
    el("ownList").innerHTML = `<div class="card">${esc(error.message)}</div>`;
    return;
  }
  el("ownList").innerHTML = activityTable(data || [], "own");
}

async function newOwnActivity() {
  try {
    const types = await activityTypesForSelect();
    if (!types.length) {
      toast("Please ask your Organization Admin to create an active Activity Type first.");
      return;
    }
    el("own").innerHTML = `<h2 class="module-title">➕ New Own Activity</h2>${activityForm("", "own", "", activityTypeOptions(types))}`;
  } catch (e) {
    toast(e.message || "Unable to load activity form");
  }
}

function activityForm(projectOpts, mode, usersHtml = "", typeOpts = "") {
  const today = new Date();
  const startDefault = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const deptDefault = currentProfile?.department || "";
  return `<div class="card"><div class="formgrid">
    <div class="field"><label>Activity Title*</label><input id="f_title" maxlength="200" required></div>
    <div class="field"><label>Activity Type*</label><select id="f_type" required>${typeOpts}</select></div>
    <div class="field"><label>Department</label><input id="f_dept" value="${esc(deptDefault)}" maxlength="120"></div>
    <div class="field"><label>Priority</label><select id="f_priority"><option>Critical</option><option>High</option><option selected>Medium</option><option>Low</option></select></div>
    <div class="field"><label>Planned Start</label><input id="f_start" type="datetime-local" value="${startDefault}"></div>
    <div class="field"><label>Target Completion*</label><input id="f_target" type="datetime-local" required></div>
    <div class="field"><label>Planned Hours</label><input id="f_hours" type="number" min="0" step="0.25" value="0"></div>
    <div class="field"><label>Dependencies</label><input id="f_dep" maxlength="500"></div>
    ${usersHtml}
    <div class="field full"><label>Description</label><textarea id="f_desc"></textarea></div>
    <div class="field full"><label>Instructions / Initial Remarks</label><textarea id="f_rem"></textarea></div>
  </div><br><button type="button" class="primary" onclick="saveActivity('${mode}')">Save Activity</button>
  <button type="button" onclick="loadPage('${mode === "assign" ? "assign" : "own"}')">Cancel</button></div>`;
}

async function saveActivity(mode) {
  if (!currentProfile?.organization_id || !currentUser?.id) {
    toast("Organization or login context missing");
    return;
  }
  const title = el("f_title")?.value.trim() || "";
  const type = el("f_type")?.value || "";
  const targetRaw = el("f_target")?.value || "";
  const startRaw = el("f_start")?.value || "";
  const assignedTo = mode === "assign" ? el("f_assigned")?.value || "" : currentUser.id;
  if (!title || !type || !targetRaw) {
    toast("Activity title, Activity Type and Target Completion are required");
    return;
  }
  const target = new Date(targetRaw);
  const start = startRaw ? new Date(startRaw) : null;
  if (Number.isNaN(target.getTime()) || (start && Number.isNaN(start.getTime()))) {
    toast("Please enter valid dates");
    return;
  }
  if (start && target < start) {
    toast("Target Completion cannot be earlier than Planned Start");
    return;
  }
  const payload = {
    organization_id: currentProfile.organization_id,
    title,
    description: el("f_desc")?.value || "",
    activity_type: type,
    department: el("f_dept")?.value.trim() || null,
    created_by: currentUser.id,
    assigned_by: currentUser.id,
    assigned_to: assignedTo || null,
    planned_start: start ? start.toISOString() : null,
    target_completion: target.toISOString(),
    priority: el("f_priority")?.value || "Medium",
    planned_hours: Number(el("f_hours")?.value || 0),
    dependencies: el("f_dep")?.value || "",
    instructions: el("f_rem")?.value || "",
    status: "Not Started",
    progress: 0,
    remarks: el("f_rem")?.value || ""
  };
  const { data, error } = await db.from("activities").insert(payload).select().single();
  if (error) {
    toast(`Unable to save: ${error.message}`);
    return;
  }
  await logHistory(
    data.id,
    mode === "assign" ? "Activity Assigned" : "Own Activity Created",
    "",
    JSON.stringify({ title, activity_type: type, assigned_to: assignedTo }),
    payload.instructions
  );
  toast(mode === "assign" ? "Activity assigned successfully" : "Own activity saved successfully");
  loadPage(mode === "assign" ? "assign" : "own");
    }
/* activities.js (Section 3 of 4) */

function activityTable(rows, tableKey = "activities") {
  ensureActivityStyles();
  const safeKey = String(tableKey).replace(/[^a-z0-9_-]/gi, "_");
  const types = [...new Set(rows.map(r => r.activity_type).filter(Boolean))].sort();
  const statuses = [...new Set(rows.map(r => r.status).filter(Boolean))].sort();
  const priorities = ["Critical", "High", "Medium", "Low"];

  const body = rows
    .map(r => {
      const manager = activityCanManage(r);
      const updater = activityCanUpdateProgress(r);
      const haystack = [r.activity_id, r.title, r.description, r.activity_type, r.department, r.status, r.priority]
        .join(" ")
        .toLowerCase();
      const overdue =
        r.target_completion &&
        new Date(r.target_completion) < new Date() &&
        !["Closed/Approved", "Completed – Awaiting Review", "Completed - Awaiting Review"].includes(r.status);

      return `<tr class="activity-filter-row" data-table="${safeKey}" data-search="${esc(haystack)}" data-type="${esc(r.activity_type || "")}" data-status="${esc(r.status || "")}" data-priority="${esc(r.priority || "")}" data-department="${esc(r.department || "")}">
        <td style="min-width:210px;">
          <b>${esc(r.title)}</b>
          ${r.description ? `<div class="act-desc-sub" title="${esc(r.description)}">${esc(r.description)}</div>` : ""}
          ${r.department ? `<span class="act-dept-pill">${esc(r.department)}</span>` : ""}
        </td>
        <td>${esc(r.activity_type || "")}</td>
        <td>${esc(r.priority || "")}</td>
        <td style="white-space:nowrap;">${fmtDate(r.target_completion)} ${overdue ? '<div class="danger">Overdue</div>' : ""}</td>
        <td>${activityBadge(r.status)}</td>
        <td><div style="min-width:95px;"><progress value="${Number(r.progress || 0)}" max="100" style="width:65px"></progress> ${Number(r.progress || 0)}%</div></td>
        <td>
          <div class="act-actions">
            ${updater ? `<button type="button" onclick="openUpdate('${r.id}')">Progress</button>` : ""}
            ${manager ? `<button type="button" onclick="editActivity('${r.id}')">Edit</button><button type="button" onclick="deleteActivity('${r.id}')">Delete</button>` : ""}
          </div>
        </td>
      </tr>`;
    })
    .join("");

  return `<div class="act-card">
    <div class="act-table-heading"><strong>📋 Activity Register</strong><span class="muted">Search, filter and update your activities</span></div>
    <div class="act-filters">
      <div class="field"><label>Search</label><input id="${safeKey}_search" placeholder="Title, description, dept..." oninput="filterActivityTable('${safeKey}')"></div>
      <div class="field"><label>Activity Type</label><select id="${safeKey}_type" onchange="filterActivityTable('${safeKey}')"><option value="">All Types</option>${types.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select></div>
      <div class="field"><label>Status</label><select id="${safeKey}_status" onchange="filterActivityTable('${safeKey}')"><option value="">All Statuses</option>${statuses.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select></div>
      <div class="field"><label>Priority</label><select id="${safeKey}_priority" onchange="filterActivityTable('${safeKey}')"><option value="">All Priorities</option>${priorities.map(x => `<option>${x}</option>`).join("")}</select></div>
      <div class="field"><label>Department</label><input id="${safeKey}_dept" placeholder="Department" oninput="filterActivityTable('${safeKey}')"></div>
    </div>
    <div class="muted" id="${safeKey}_count" style="margin-bottom:8px;">Showing ${rows.length} activities</div>
    <div class="act-table-scroll">
      <table class="act-table">
        <thead><tr><th>📌 Activity &amp; Description</th><th>🏷️ Type</th><th>⚑ Priority</th><th>🎯 Target</th><th>📍 Status</th><th>📊 Progress</th><th>⚙️ Actions</th></tr></thead>
        <tbody>${body || '<tr><td colspan="7">No activities found</td></tr>'}</tbody>
      </table>
    </div>
  </div>`;
                                                                                  }
/* activities.js (Section 3 of 4) */

function activityTable(rows, tableKey = "activities") {
  ensureActivityStyles();
  const safeKey = String(tableKey).replace(/[^a-z0-9_-]/gi, "_");
  const types = [...new Set(rows.map(r => r.activity_type).filter(Boolean))].sort();
  const statuses = [...new Set(rows.map(r => r.status).filter(Boolean))].sort();
  const priorities = ["Critical", "High", "Medium", "Low"];

  const body = rows
    .map(r => {
      const manager = activityCanManage(r);
      const updater = activityCanUpdateProgress(r);
      const haystack = [r.activity_id, r.title, r.description, r.activity_type, r.department, r.status, r.priority]
        .join(" ")
        .toLowerCase();
      const overdue =
        r.target_completion &&
        new Date(r.target_completion) < new Date() &&
        !["Closed/Approved", "Completed – Awaiting Review", "Completed - Awaiting Review"].includes(r.status);

      return `<tr class="activity-filter-row" data-table="${safeKey}" data-search="${esc(haystack)}" data-type="${esc(r.activity_type || "")}" data-status="${esc(r.status || "")}" data-priority="${esc(r.priority || "")}" data-department="${esc(r.department || "")}">
        <td style="min-width:210px;">
          <b>${esc(r.title)}</b>
          ${r.description ? `<div class="act-desc-sub" title="${esc(r.description)}">${esc(r.description)}</div>` : ""}
          ${r.department ? `<span class="act-dept-pill">${esc(r.department)}</span>` : ""}
        </td>
        <td>${esc(r.activity_type || "")}</td>
        <td>${esc(r.priority || "")}</td>
        <td style="white-space:nowrap;">${fmtDate(r.target_completion)} ${overdue ? '<div class="danger">Overdue</div>' : ""}</td>
        <td>${activityBadge(r.status)}</td>
        <td><div style="min-width:95px;"><progress value="${Number(r.progress || 0)}" max="100" style="width:65px"></progress> ${Number(r.progress || 0)}%</div></td>
        <td>
          <div class="act-actions">
            ${updater ? `<button type="button" onclick="openUpdate('${r.id}')">Progress</button>` : ""}
            ${manager ? `<button type="button" onclick="editActivity('${r.id}')">Edit</button><button type="button" onclick="deleteActivity('${r.id}')">Delete</button>` : ""}
          </div>
        </td>
      </tr>`;
    })
    .join("");

  return `<div class="act-card">
    <div class="act-table-heading"><strong>📋 Activity Register</strong><span class="muted">Search, filter and update your activities</span></div>
    <div class="act-filters">
      <div class="field"><label>Search</label><input id="${safeKey}_search" placeholder="Title, description, dept..." oninput="filterActivityTable('${safeKey}')"></div>
      <div class="field"><label>Activity Type</label><select id="${safeKey}_type" onchange="filterActivityTable('${safeKey}')"><option value="">All Types</option>${types.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select></div>
      <div class="field"><label>Status</label><select id="${safeKey}_status" onchange="filterActivityTable('${safeKey}')"><option value="">All Statuses</option>${statuses.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select></div>
      <div class="field"><label>Priority</label><select id="${safeKey}_priority" onchange="filterActivityTable('${safeKey}')"><option value="">All Priorities</option>${priorities.map(x => `<option>${x}</option>`).join("")}</select></div>
      <div class="field"><label>Department</label><input id="${safeKey}_dept" placeholder="Department" oninput="filterActivityTable('${safeKey}')"></div>
    </div>
    <div class="muted" id="${safeKey}_count" style="margin-bottom:8px;">Showing ${rows.length} activities</div>
    <div class="act-table-scroll">
      <table class="act-table">
        <thead><tr><th>📌 Activity &amp; Description</th><th>🏷️ Type</th><th>⚑ Priority</th><th>🎯 Target</th><th>📍 Status</th><th>📊 Progress</th><th>⚙️ Actions</th></tr></thead>
        <tbody>${body || '<tr><td colspan="7">No activities found</td></tr>'}</tbody>
      </table>
    </div>
  </div>`;
}
/* activities.js (Section 4 of 4) */

function filterActivityTable(key) {
  const search = (el(`${key}_search`)?.value || "").trim().toLowerCase();
  const type = el(`${key}_type`)?.value || "";
  const status = el(`${key}_status`)?.value || "";
  const priority = el(`${key}_priority`)?.value || "";
  const dept = (el(`${key}_dept`)?.value || "").trim().toLowerCase();
  const rows = document.querySelectorAll(`tr.activity-filter-row[data-table="${key}"]`);
  let shown = 0;
  rows.forEach(row => {
    const ok =
      (!search || row.dataset.search.includes(search)) &&
      (!type || row.dataset.type === type) &&
      (!status || row.dataset.status === status) &&
      (!priority || row.dataset.priority === priority) &&
      (!dept || row.dataset.department.toLowerCase().includes(dept));
    row.style.display = ok ? "" : "none";
    if (ok) shown++;
  });
  if (el(`${key}_count`)) {
    el(`${key}_count`).textContent = `Showing ${shown} of ${rows.length} activities`;
  }
}

async function editActivity(id) {
  const { data: r, error } = await db.from("activities").select("*").eq("id", id).single();
  if (error) {
    toast(error.message);
    return;
  }
  if (!activityCanManage(r)) {
    toast("Only the assigner/creator or authorized manager can edit this activity");
    return;
  }
  const returnPage = window.currentPage && window.currentPage !== "assigned" ? window.currentPage : "own";
  try {
    const [types, us] = await Promise.all([activityTypesForSelect(), usersForSelect()]);
    document.querySelectorAll(".page").forEach(p => p.classList.add("hidden"));
    const targetBox = el(returnPage) || el("own");
    targetBox.classList.remove("hidden");
    targetBox.innerHTML = `<div class="card"><h3>Edit ${esc(r.activity_id || r.title)}</h3><div class="formgrid">
      <div class="field"><label>Activity Title*</label><input id="e_title" value="${esc(r.title)}"></div>
      <div class="field"><label>Activity Type*</label><select id="e_type">${activityTypeOptions(types, r.activity_type)}</select></div>
      <div class="field"><label>Assigned To (Optional)</label><select id="e_assigned"><option value="">-- Department-only / Unassigned --</option>${us.map(u => `<option value="${esc(u.id)}" ${u.id===r.assigned_to?'selected':''}>${esc(u.full_name||u.login_id)} (${esc(u.login_id||'')})</option>`).join('')}</select></div>
      <div class="field"><label>Department</label><select id="e_dept"><option value="">-- Select department --</option>${(await departmentsForSelect()).map(d=>`<option value="${esc(d.name)}" ${d.name===r.department?'selected':''}>${esc(d.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Priority</label><select id="e_priority">${["Critical", "High", "Medium", "Low"].map(x => `<option ${x === r.priority ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      <div class="field"><label>Planned Start</label><input id="e_start" type="datetime-local" value="${activityDateInput(r.planned_start)}"></div>
      <div class="field"><label>Target Completion*</label><input id="e_target" type="datetime-local" value="${activityDateInput(r.target_completion)}"></div>
      <div class="field full"><label>Description</label><textarea id="e_desc">${esc(r.description || "")}</textarea></div>
      <div class="field full"><label>Instructions</label><textarea id="e_instr">${esc(r.instructions || "")}</textarea></div>
    </div><br><button class="primary" onclick="saveActivityEdit('${id}', '${returnPage}')">Save Changes</button> <button onclick="loadPage('${returnPage}')">Cancel</button></div>`;
  } catch (e) {
    toast(e.message || "Unable to load edit form");
  }
}

async function saveActivityEdit(id, returnPage = "own") {
  const patch = {
    title: el("e_title").value.trim(),
    activity_type: el("e_type").value,
    assigned_to: el("e_assigned").value || null,
    department: el("e_dept").value.trim(),
    priority: el("e_priority").value,
    planned_start: el("e_start").value ? new Date(el("e_start").value).toISOString() : null,
    target_completion: el("e_target").value ? new Date(el("e_target").value).toISOString() : null,
    description: el("e_desc").value,
    instructions: el("e_instr").value
  };
  if (!patch.title || !patch.activity_type || !patch.target_completion) {
    toast("Title, type and target completion are required");
    return;
  }
  const { data: before } = await db.from("activities").select("*").eq("id", id).single();
  const { error } = await db.from("activities").update(patch).eq("id", id);
  if (error) {
    toast(error.message);
    return;
  }
  await logHistory(id, "Activity Edited", JSON.stringify(before || {}), JSON.stringify(patch), "Activity details updated");
  toast("Activity updated");
  loadPage(returnPage);
}

async function deleteActivity(id) {
  const { data: r, error } = await db
    .from("activities")
    .select("id,activity_id,title,assigned_by,created_by")
    .eq("id", id)
    .single();
  if (error) {
    toast(error.message);
    return;
  }
  if (!activityCanManage(r)) {
    toast("Only the assigner/creator or authorized manager can delete this activity");
    return;
  }
  if (!confirm(`Delete ${r.activity_id || ""} - ${r.title}? This cannot be undone.`)) return;
  const { error: delError } = await db.from("activities").delete().eq("id", id);
  if (delError) {
    toast(delError.message);
    return;
  }
  toast("Activity deleted");
  const activePage = document.querySelector(".page:not(.hidden)")?.id || "own";
  loadPage(activePage);
}
