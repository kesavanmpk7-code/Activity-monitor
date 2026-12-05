async function departmentsForSelect() {
  if (!currentProfile?.organization_id) return [];
  const { data, error } = await db
    .from("departments")
    .select("id,name,active")
    .eq("organization_id", currentProfile.organization_id)
    .eq("active", true)
    .order("name", { ascending: true });
  if (error) return [];
  return data || [];
}

function departmentOptions(depts, selected = "") {
  return `<option value="">-- Select Department --</option>` +
    depts.map((d) => `<option value="${esc(d.name)}" ${d.name === selected ? "selected" : ""}>${esc(d.name)}</option>`).join("");
}

async function renderOwn() {
  el("own").innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
      <h2 style="margin:0;">&#128221; My Own Activities</h2>
      <button class="primary" onclick="newOwnActivity()">&#10133; New Activity</button>
    </div>
    <div id="ownFormArea"></div>
    <div id="ownList"></div>`;

  const [{ data, error }, clarMap] = await Promise.all([
    db.from("activities")
      .select("*")
      .eq("created_by", currentUser.id)
      .eq("assigned_to", currentUser.id)
      .order("created_at", { ascending: false }),
    fetchClarificationCounts()
  ]);

  if (error) {
    el("ownList").innerHTML = `<div class="card">&#9888;&#65039; ${esc(error.message)}</div>`;
    return;
  }
  el("ownList").innerHTML = dynamicActivityTable(data || [], "ownTable", clarMap);
}

async function newOwnActivity() {
  if (!currentProfile?.organization_id) {
    toast("Please select an organization first");
    return;
  }
  const [types, depts] = await Promise.all([activityTypesForSelect(), departmentsForSelect()]);
  const area = el("ownFormArea") || el("own");
  area.innerHTML = `${activityForm("own", "", activityTypeOptions(types), types.length > 0, depts)}`;
}

function activityForm(mode, usersHtml = "", categoryOpts = "", hasCategories = true, depts = []) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const categoryField = hasCategories
    ? `<select id="f_category">${categoryOpts}</select>`
    : `<input id="f_category" placeholder="Enter category (e.g. Production, Maintenance)">`;

  const deptField = depts.length > 0
    ? `<select id="f_dept">${departmentOptions(depts, currentProfile?.department || "")}</select>`
    : `<input id="f_dept" value="${esc(currentProfile?.department || "")}" placeholder="e.g. Production, Maintenance">`;

  return `<div class="card" style="border-left:4px solid #2563eb;">
    <h3>${mode === "assign" ? "&#128228; Assign New Activity" : "&#10133; Create Own Activity"}</h3>
    <div class="formgrid">
      <div class="field"><label>&#128197; Start Date*</label><input id="f_created" type="date" value="${todayStr}"></div>
      <div class="field"><label>&#127919; Target End Date*</label><input id="f_target" type="date"></div>
      <div class="field"><label>&#128194; Category*</label>${categoryField}</div>
      <div class="field"><label>&#127981; Department</label>${deptField}</div>
      <div class="field"><label>&#128678; Priority</label>
        <select id="f_priority">
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium" selected>Medium</option>
          <option value="Low">Low</option>
        </select>
      </div>
      ${usersHtml}
      <div class="field full"><label>&#128221; Observation / Activity*</label><textarea id="f_obs" placeholder="Enter observation or activity details"></textarea></div>
      <div class="field full"><label>&#128172; Initial Comments / Instructions</label><input id="f_comments" placeholder="Optional initial notes or comments"></div>
    </div><br>
    <div class="row">
      <button class="primary" onclick="saveActivity('${mode}')">&#128190; Save Activity</button>
      <button onclick="loadPage('${mode === "assign" ? "assign" : "own"}')">&#10060; Cancel</button>
    </div>
  </div>`;
}

async function saveActivity(mode) {
  if (!currentProfile?.organization_id) {
    toast("Organization context missing");
    return;
  }
  const startDate = el("f_created").value;
  const targetDate = el("f_target").value;
  const category = el("f_category").value.trim();
  const obs = el("f_obs").value.trim();
  const dept = el("f_dept").value.trim();
  const priority = el("f_priority").value;
  const comments = el("f_comments")?.value.trim() || "";

  if (!startDate || !targetDate || !category || !obs) {
    toast("Start Date, Target End Date, Category, and Activity are required");
    return;
  }
  if (new Date(targetDate) < new Date(startDate)) {
    toast("Target End Date cannot be earlier than Start Date");
    return;
  }

  const assignedTo = mode === "assign" ? el("f_assigned").value : currentUser.id;
  if (!assignedTo) {
    toast("Please select an employee to assign");
    return;
  }

  const { data, error } = await db.from("activities").insert({
    organization_id: currentProfile.organization_id,
    created_at: new Date(startDate + "T09:00:00").toISOString(),
    planned_start: new Date(startDate + "T09:00:00").toISOString(),
    target_completion: new Date(targetDate + "T23:59:00").toISOString(),
    title: obs,
    description: obs,
    remarks: comments,
    activity_type: category,
    department: dept,
    created_by: currentUser.id,
    assigned_by: currentUser.id,
    assigned_to: assignedTo,
    priority: priority,
    status: "Not Started"
  }).select().single();

  if (error) {
    toast("Error: " + error.message);
    return;
  }
  await logHistory(data.id, "Created/Assigned", "", "Not Started", comments || `Created by ${currentProfile.full_name}`);
  toast("Activity saved");
  loadPage(mode === "assign" ? "byme" : "own");
}

function dynamicActivityTable(rows, tableId, clarMap = {}, userMap = {}) {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  return `<div class="card tablewrap">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
      <input type="text" placeholder="Search activity, category, status, assignee..." oninput="filterDynamicTable('${tableId}', this.value)" style="max-width:340px;">
      <div class="row">
        <select onchange="filterDynamicTableStatus('${tableId}', this.value)" style="width:auto;">
          <option value="">All Statuses</option>
          <option value="Not Started">Not Started</option>
          <option value="In Progress">In Progress</option>
          <option value="On Hold">Temp. Hold</option>
          <option value="Completed â€“ Awaiting Review">Awaiting Review</option>
          <option value="Closed/Approved">Closed/Approved</option>
        </select>
        <button onclick="exportTableCSV('${tableId}', 'activities_export.csv')">Export CSV</button>
      </div>
    </div>
    <table id="${tableId}">
      <thead>
        <tr>
          <th onclick="sortDynamicTable('${tableId}',0)" style="cursor:pointer;">ID &#8645;</th>
          <th onclick="sortDynamicTable('${tableId}',1)" style="cursor:pointer;">Start &#8645;</th>
          <th onclick="sortDynamicTable('${tableId}',2)" style="cursor:pointer;">End Date &#8645;</th>
          <th onclick="sortDynamicTable('${tableId}',3)" style="cursor:pointer;">Category &#8645;</th>
          <th onclick="sortDynamicTable('${tableId}',4)" style="cursor:pointer;">Activity &amp; Comments &#8645;</th>
          <th>Assignee</th>
          <th onclick="sortDynamicTable('${tableId}',6)" style="cursor:pointer;">Priority &#8645;</th>
          <th onclick="sortDynamicTable('${tableId}',7)" style="cursor:pointer;">Status &#8645;</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>${
        rows.map((r) => {
          const canManage = r.assigned_by === currentUser.id || r.created_by === currentUser.id || ["master", "organization_admin", "manager"].includes(currentProfile.role);
          const isOverdue = r.target_completion && new Date(r.target_completion) < now && !["Closed/Approved", "Completed â€“ Awaiting Review"].includes(r.status);
          const isDueToday = r.target_completion && new Date(r.target_completion).toISOString().slice(0, 10) === todayStr;
          const rowBorder = isOverdue ? "border-left:4px solid #dc2626;background:#fef2f2;" : isDueToday ? "border-left:4px solid #f59e0b;background:#fffbeb;" : "";

          const cInfo = clarMap[r.id] || { total: 0, open: 0 };
          const clarBadge = cInfo.open > 0
            ? `<span class="badge badge-yellow" style="margin-left:4px;">&#128172; ${cInfo.open} Open</span>`
            : cInfo.total > 0
              ? `<span class="badge badge-blue" style="margin-left:4px;">&#128172; ${cInfo.total}</span>`
              : "";

          const assigneeObj = userMap[r.assigned_to];
          const assigneeName = r.assigned_to === currentUser.id ? "Me" : esc(assigneeObj?.full_name || assigneeObj?.login_id || "-");
          const isOnHold = r.status === "On Hold";

          return `<tr data-status="${esc(r.status)}" style="${rowBorder}">
            <td><strong>${esc(r.activity_id || "-")}</strong></td>
            <td>${fmtShortDate(r.planned_start || r.created_at)}</td>
            <td>${fmtShortDate(r.target_completion)}${isOverdue ? '<br><span class="small" style="color:#dc2626;font-weight:700;">Overdue</span>' : ""}</td>
            <td>${esc(r.activity_type)}</td>
            <td>
              <strong>${esc(r.title)}</strong>${clarBadge}
              ${r.remarks ? `<div class="small" style="margin-top:3px;color:#334155;"><em>${esc(r.remarks)}</em></div>` : ""}
            </td>
            <td>${assigneeName}</td>
            <td>${statusBadge(r.priority)}</td>
            <td>${statusBadge(r.status)}</td>
            <td>
              <div class="row" style="gap:4px;">
                <button class="primary" onclick="openUpdate('${r.id}')">Update / Chat</button>
                ${canManage ? `<button onclick="quickToggleHold('${r.id}', '${esc(r.status)}')">${isOnHold ? "Resume" : "Hold"}</button> <button onclick="editActivity('${r.id}')">Edit</button> <button onclick="deleteActivity('${r.id}')" style="color:#dc2626;border-color:#fca5a5;">Delete</button>` : ""}
              </div>
            </td>
          </tr>`;
        }).join("") || `<tr><td colspan="9">No activities found.</td></tr>`
      }</tbody>
    </table>
  </div>`;
}

async function quickToggleHold(id, currentStatus) {
  if (currentStatus === "On Hold") {
    const { error } = await db.from("activities").update({ status: "In Progress" }).eq("id", id);
    if (error) { toast("Error: " + error.message); return; }
    await logHistory(id, "Resumed from Hold", "On Hold", "In Progress", `Resumed by ${currentProfile.full_name}`);
    toast("Activity resumed");
  } else {
    const reason = prompt("Enter reason for Temporary Hold:");
    if (reason === null) return;
    const { error } = await db.from("activities").update({ status: "On Hold", remarks: reason || "Temporarily on hold" }).eq("id", id);
    if (error) { toast("Error: " + error.message); return; }
    await logHistory(id, "Temporary Hold", currentStatus, "On Hold", reason || "Placed on Temp. Hold");
    toast("Activity placed on Temp. Hold");
  }
  loadPage(window.currentPage || "dashboard");
}

async function editActivity(id) {
  const { data: r, error } = await db.from("activities").select("*").eq("id", id).single();
  if (error) { toast("Error: " + error.message); return; }

  const canManage = r.assigned_by === currentUser.id || r.created_by === currentUser.id || ["master", "organization_admin", "manager"].includes(currentProfile.role);
  if (!canManage) {
    toast("Only the creator/assigner or admin can modify this activity");
    return;
  }

  const [types, us, depts] = await Promise.all([activityTypesForSelect(), usersForSelect(), departmentsForSelect()]);
  const categoryField = types.length > 0
    ? `<select id="e_category">${activityTypeOptions(types, r.activity_type)}</select>`
    : `<input id="e_category" value="${esc(r.activity_type)}">`;

  const deptField = depts.length > 0
    ? `<select id="e_dept">${departmentOptions(depts, r.department || "")}</select>`
    : `<input id="e_dept" value="${esc(r.department || "")}">`;

  const startVal = (r.planned_start || r.created_at) ? new Date(r.planned_start || r.created_at).toISOString().slice(0, 10) : "";
  const endVal = r.target_completion ? new Date(r.target_completion).toISOString().slice(0, 10) : "";

  openDrawerModal(`Modify Activity (${esc(r.activity_id || "")})`, `
    <div class="formgrid">
      <div class="field"><label>Start Date*</label><input id="e_created" type="date" value="${startVal}"></div>
      <div class="field"><label>Target End Date*</label><input id="e_target" type="date" value="${endVal}"></div>
      <div class="field"><label>Category*</label>${categoryField}</div>
      <div class="field"><label>Department</label>${deptField}</div>
      <div class="field"><label>Priority</label>
        <select id="e_priority">${["Critical", "High", "Medium", "Low"].map((x) => `<option ${x === r.priority ? "selected" : ""}>${x}</option>`).join("")}</select>
      </div>
      <div class="field"><label>Status</label>
        <select id="e_status">${["Not Started", "Acknowledged", "In Progress", "On Hold", "Completed â€“ Awaiting Review", "Closed/Approved"].map((x) => `<option ${x === r.status ? "selected" : ""}>${x}</option>`).join("")}</select>
      </div>
      <div class="field full"><label>Assigned To</label><select id="e_assigned">${userOptions(us, r.assigned_to)}</select></div>
      <div class="field full"><label>Observation / Activity*</label><textarea id="e_obs">${esc(r.title)}</textarea></div>
      <div class="field full"><label>Comments / Remarks</label><textarea id="e_remarks">${esc(r.remarks || "")}</textarea></div>
    </div><br>
    <div class="row">
      <button class="primary" onclick="saveActivityEdit('${id}')">Save Changes</button>
      <button onclick="closeDrawerModal()">Cancel</button>
    </div>
  `);
}

async function saveActivityEdit(id) {
  const startDate = el("e_created").value;
  const targetDate = el("e_target").value;
  const category = el("e_category").value.trim();
  const obs = el("e_obs").value.trim();
  const assignedTo = el("e_assigned").value;

  if (!startDate || !targetDate || !category || !obs || !assignedTo) {
    toast("Start Date, End Date, Category, Activity, and Assignee are required");
    return;
  }

  const patch = {
    created_at: new Date(startDate + "T09:00:00").toISOString(),
    planned_start: new Date(startDate + "T09:00:00").toISOString(),
    target_completion: new Date(targetDate + "T23:59:00").toISOString(),
    title: obs,
    description: obs,
    activity_type: category,
    department: el("e_dept").value.trim(),
    priority: el("e_priority").value,
    status: el("e_status").value,
    assigned_to: assignedTo,
    remarks: el("e_remarks").value.trim()
  };

  const { error } = await db.from("activities").update(patch).eq("id", id);
  if (error) { toast("Error: " + error.message); return; }

  await logHistory(id, "Activity Modified", "", patch.status, `Modified by ${currentProfile.full_name}`);
  closeDrawerModal();
  toast("Activity updated");
  loadPage(window.currentPage || "byme");
}

async function deleteActivity(id) {
  const { data: r, error } = await db.from("activities").select("id,activity_id,title,assigned_by,created_by").eq("id", id).single();
  if (error) { toast("Error: " + error.message); return; }

  const canManage = r.assigned_by === currentUser.id || r.created_by === currentUser.id || ["master", "organization_admin", "manager"].includes(currentProfile.role);
  if (!canManage) {
    toast("Only the creator/assigner or admin can delete this activity");
    return;
  }

  if (!confirm(`Delete "${r.title}"? This cannot be undone.`)) return;
  const { error: delErr } = await db.from("activities").delete().eq("id", id);
  if (delErr) { toast("Error: " + delErr.message); return; }

  toast("Activity deleted");
  loadPage(window.currentPage || "byme");
            }
