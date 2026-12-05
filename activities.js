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
  const hasCommon = depts.some((d) => (d.name || "").trim().toLowerCase() === "common");
  const opts = depts
    .map((d) => `<option value="${esc(d.name)}" ${d.name === selected ? "selected" : ""}>${esc(d.name)}</option>`)
    .join("");
  const commonOpt = hasCommon
    ? ""
    : `<option value="Common" ${selected.toLowerCase() === "common" ? "selected" : ""}>Common (All Departments)</option>`;

  return `<option value="">-- Select Department --</option>${commonOpt}${opts}`;
}

async function renderOwn() {
  el("own").innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
      <h2 style="margin:0;">&#128221; My Own Activities</h2>
      <button type="button" class="primary" onclick="newOwnActivity()">&#10133; New Activity</button>
    </div>
    <div id="ownFormArea"></div>
    <div id="ownList"></div>`;

  const [{ data, error }, clarMap] = await Promise.all([
    db.from("activities")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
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

  const defaultDept = mode === "assign" ? "" : (currentProfile?.department || "");
  const deptField = `<select id="f_dept">${departmentOptions(depts, defaultDept)}</select>`;

  return `<div class="card" style="border-left:4px solid #2563eb;">
    <h3>${mode === "assign" ? "&#128228; Assign New Activity by Department" : "&#10133; Create Own Activity"}</h3>
    <div class="formgrid">
      <div class="field"><label>&#128197; Start Date*</label><input id="f_created" type="date" value="${todayStr}"></div>
      <div class="field"><label>&#127919; Target End Date*</label><input id="f_target" type="date"></div>
      <div class="field"><label>&#128194; Category*</label>${categoryField}</div>
      <div class="field"><label>&#127981; Department${mode === "assign" ? "*" : ""}</label>${deptField}</div>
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
      <button type="button" class="primary" onclick="saveActivity('${mode}')">&#128190; Save Activity</button>
      <button type="button" onclick="loadPage('${mode === "assign" ? "assign" : "own"}')">&#10060; Cancel</button>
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

  if (mode === "assign" && !dept) {
    toast("Please select a Department (or Common for all departments)");
    return;
  }

  const isCommonBroadcast = dept.toLowerCase() === "common";

  // If "Common" is selected, create and assign to every active department in the organization
  if (isCommonBroadcast) {
    const [{ data: orgDepts }, { data: orgUsers }] = await Promise.all([
      db.from("departments")
        .select("name")
        .eq("organization_id", currentProfile.organization_id)
        .eq("active", true),
      db.from("profiles")
        .select("id,department")
        .eq("organization_id", currentProfile.organization_id)
        .eq("active", true)
    ]);

    const targetDeptNames = (orgDepts || [])
      .map((d) => d.name)
      .filter((n) => n && n.trim().toLowerCase() !== "common");

    // Fallback if no individual departments exist yet
    if (targetDeptNames.length === 0) {
      targetDeptNames.push("Common");
    }

    const payloads = targetDeptNames.map((deptName) => {
      const matchedUser = (orgUsers || []).find(
        (u) => (u.department || "").trim().toLowerCase() === deptName.trim().toLowerCase()
      );
      return {
        organization_id: currentProfile.organization_id,
        created_at: new Date(startDate + "T09:00:00").toISOString(),
        planned_start: new Date(startDate + "T09:00:00").toISOString(),
        target_completion: new Date(targetDate + "T23:59:00").toISOString(),
        title: obs,
        description: obs,
        remarks: comments,
        activity_type: category,
        department: deptName,
        created_by: currentUser.id,
        assigned_by: currentUser.id,
        assigned_to: matchedUser?.id || currentUser.id,
        priority,
        status: "Not Started"
      };
    });

    const { data: insertedRows, error } = await db.from("activities").insert(payloads).select();
    if (error) {
      toast("Error: " + error.message);
      return;
    }

    for (const row of insertedRows || []) {
      await logHistory(
        row.id,
        `Common Broadcast -> ${row.department}`,
        "",
        "Not Started",
        comments || `Broadcast to all departments by ${currentProfile.full_name}`
      );
    }

    toast(`Common activity assigned to all ${targetDeptNames.length} departments!`);
    loadPage(mode === "assign" ? "byme" : "own");
    return;
  }

  // Single Department or Personal Own Activity
  let assignedTo = currentUser.id;
  if (mode === "assign") {
    const { data: deptUsers } = await db
      .from("profiles")
      .select("id")
      .eq("organization_id", currentProfile.organization_id)
      .eq("active", true)
      .ilike("department", dept)
      .limit(1);

    assignedTo = deptUsers?.[0]?.id || currentUser.id;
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
    priority,
    status: "Not Started"
  }).select().single();

  if (error) {
    toast("Error: " + error.message);
    return;
  }
  await logHistory(
    data.id,
    mode === "assign" ? `Assigned to Dept: ${dept}` : "Created Own Activity",
    "",
    "Not Started",
    comments || `Created by ${currentProfile.full_name}`
  );
  toast(mode === "assign" ? `Work assigned to ${dept}` : "Activity saved");
  loadPage(mode === "assign" ? "byme" : "own");
}

function dynamicActivityTable(rows, tableId, clarMap = {}, userMap = {}) {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  return `<div class="card tablewrap">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
      <input type="text" placeholder="Search activity, category, department, status..." oninput="filterDynamicTable('${tableId}', this.value)" style="max-width:340px;">
      <div class="row">
        <select onchange="filterDynamicTableStatus('${tableId}', this.value)" style="width:auto;">
          <option value="">All Statuses</option>
          <option value="Not Started">Not Started</option>
          <option value="In Progress">In Progress</option>
          <option value="On Hold">Temp. Hold</option>
          <option value="Completed - Awaiting Review">Awaiting Review</option>
          <option value="Closed/Approved">Closed/Approved</option>
        </select>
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
  const hasCommon = depts.some((d) => (d.name || "").trim().toLowerCase() === "common");
  const opts = depts
    .map((d) => `<option value="${esc(d.name)}" ${d.name === selected ? "selected" : ""}>${esc(d.name)}</option>`)
    .join("");
  const commonOpt = hasCommon
    ? ""
    : `<option value="Common" ${selected.toLowerCase() === "common" ? "selected" : ""}>Common (All Departments)</option>`;

  return `<option value="">-- Select Department --</option>${commonOpt}${opts}`;
}

async function renderOwn() {
  el("own").innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
      <h2 style="margin:0;">&#128221; My Own Activities</h2>
      <button type="button" class="primary" onclick="newOwnActivity()">&#10133; New Activity</button>
    </div>
    <div id="ownFormArea"></div>
    <div id="ownList"></div>`;

  const [{ data, error }, clarMap] = await Promise.all([
    db.from("activities")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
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

  const defaultDept = mode === "assign" ? "" : (currentProfile?.department || "");
  const deptField = `<select id="f_dept">${departmentOptions(depts, defaultDept)}</select>`;

  return `<div class="card" style="border-left:4px solid #2563eb;">
    <h3>${mode === "assign" ? "&#128228; Assign New Activity by Department" : "&#10133; Create Own Activity"}</h3>
    <div class="formgrid">
      <div class="field"><label>&#128197; Start Date*</label><input id="f_created" type="date" value="${todayStr}"></div>
      <div class="field"><label>&#127919; Target End Date*</label><input id="f_target" type="date"></div>
      <div class="field"><label>&#128194; Category*</label>${categoryField}</div>
      <div class="field"><label>&#127981; Department${mode === "assign" ? "*" : ""}</label>${deptField}</div>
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
      <button type="button" class="primary" onclick="saveActivity('${mode}')">&#128190; Save Activity</button>
      <button type="button" onclick="loadPage('${mode === "assign" ? "assign" : "own"}')">&#10060; Cancel</button>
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

  if (mode === "assign" && !dept) {
    toast("Please select a Department (or Common for all departments)");
    return;
  }

  const isCommonBroadcast = dept.toLowerCase() === "common";

  // If "Common" is selected, create and assign to every active department in the organization
  if (isCommonBroadcast) {
    const [{ data: orgDepts }, { data: orgUsers }] = await Promise.all([
      db.from("departments")
        .select("name")
        .eq("organization_id", currentProfile.organization_id)
        .eq("active", true),
      db.from("profiles")
        .select("id,department")
        .eq("organization_id", currentProfile.organization_id)
        .eq("active", true)
    ]);

    const targetDeptNames = (orgDepts || [])
      .map((d) => d.name)
      .filter((n) => n && n.trim().toLowerCase() !== "common");

    // Fallback if no individual departments exist yet
    if (targetDeptNames.length === 0) {
      targetDeptNames.push("Common");
    }

    const payloads = targetDeptNames.map((deptName) => {
      const matchedUser = (orgUsers || []).find(
        (u) => (u.department || "").trim().toLowerCase() === deptName.trim().toLowerCase()
      );
      return {
        organization_id: currentProfile.organization_id,
        created_at: new Date(startDate + "T09:00:00").toISOString(),
        planned_start: new Date(startDate + "T09:00:00").toISOString(),
        target_completion: new Date(targetDate + "T23:59:00").toISOString(),
        title: obs,
        description: obs,
        remarks: comments,
        activity_type: category,
        department: deptName,
        created_by: currentUser.id,
        assigned_by: currentUser.id,
        assigned_to: matchedUser?.id || currentUser.id,
        priority,
        status: "Not Started"
      };
    });

    const { data: insertedRows, error } = await db.from("activities").insert(payloads).select();
    if (error) {
      toast("Error: " + error.message);
      return;
    }

    for (const row of insertedRows || []) {
      await logHistory(
        row.id,
        `Common Broadcast -> ${row.department}`,
        "",
        "Not Started",
        comments || `Broadcast to all departments by ${currentProfile.full_name}`
      );
    }

    toast(`Common activity assigned to all ${targetDeptNames.length} departments!`);
    loadPage(mode === "assign" ? "byme" : "own");
    return;
  }

  // Single Department or Personal Own Activity
  let assignedTo = currentUser.id;
  if (mode === "assign") {
    const { data: deptUsers } = await db
      .from("profiles")
      .select("id")
      .eq("organization_id", currentProfile.organization_id)
      .eq("active", true)
      .ilike("department", dept)
      .limit(1);

    assignedTo = deptUsers?.[0]?.id || currentUser.id;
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
    priority,
    status: "Not Started"
  }).select().single();

  if (error) {
    toast("Error: " + error.message);
    return;
  }
  await logHistory(
    data.id,
    mode === "assign" ? `Assigned to Dept: ${dept}` : "Created Own Activity",
    "",
    "Not Started",
    comments || `Created by ${currentProfile.full_name}`
  );
  toast(mode === "assign" ? `Work assigned to ${dept}` : "Activity saved");
  loadPage(mode === "assign" ? "byme" : "own");
}

function dynamicActivityTable(rows, tableId, clarMap = {}, userMap = {}) {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  return `<div class="card tablewrap">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
      <input type="text" placeholder="Search activity, category, department, status..." oninput="filterDynamicTable('${tableId}', this.value)" style="max-width:340px;">
      <div class="row">
        <select onchange="filterDynamicTableStatus('${tableId}', this.value)" style="width:auto;">
          <option value="">All Statuses</option>
          <option value="Not Started">Not Started</option>
          <option value="In Progress">In Progress</option>
          <option value="On Hold">Temp. Hold</option>
          <option value="Completed - Awaiting Review">Awaiting Review</option>
          <option value="Closed/Approved">Closed/Approved</option>
        </select>
${
rows.map((r) => {
const canManage = r.assigned_by === currentUser.id || r.created_by === currentUser.id || ["master", "organization_admin", "manager"].includes(currentProfile.role);
const isOverdue = r.target_completion && new Date(r.target_completion) < now && !["Closed/Approved", "Completed – Awaiting Review", "Completed - Awaiting Review"].includes(r.status);
const isDueToday = r.target_completion && new Date(r.target_completion).toISOString().slice(0, 10) === todayStr;
const rowBorder = isOverdue ? "border-left:4px solid #dc2626;background:#fef2f2;" : isDueToday ? "border-left:4px solid #f59e0b;background:#fffbeb;" : "";
  const cInfo = clarMap[r.id] || { total: 0, open: 0 };
  const clarBadge = cInfo.open > 0
    ? `<span class="badge badge-yellow" style="margin-left:4px;">&#128172; ${cInfo.open} Open</span>`
    : cInfo.total > 0
      ? `<span class="badge badge-blue" style="margin-left:4px;">&#128172; ${cInfo.total}</span>`
      : "";

  const deptDisplay = r.department ? esc(r.department) : "-";
  const isOnHold = r.status === "On Hold";

  return `<tr data-status="${esc(r.status)}" style="${rowBorder}">
`;}).join("") || <tr><td colspan="9">No activities found.</td></tr>
}

ID ⇅	Start ⇅	End Date ⇅	Category ⇅	Activity & Comments ⇅	Department	Priority ⇅	Status ⇅	Actions
${esc(r.activity_id || "-")}	${fmtShortDate(r.planned_start || r.created_at)}	\(fmtShortDate(r.target_{c}ompletion)\){isOverdue ? '
Overdue' : ""}	${esc(r.activity_type)}	\(clarBadge\){r.remarks ? <div class="small" style="margin-top:3px;color:#334155;"><em>${esc(r.remarks)}</em></div> : ""}	${deptDisplay}	${statusBadge(r.priority)}	${statusBadge(r.status)}	

`;
}
async function quickToggleHold(id, currentStatus) {
if (currentStatus === "On Hold") {
const { error } = await db.from("activities").update({ status: "In Progress" }).eq("id", id);
if (error) { toast("Error: " + error.message); return; }
await logHistory(id, "Resumed from Hold", "On Hold", "In Progress", Resumed by ${currentProfile.full_name});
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
const [types, depts] = await Promise.all([activityTypesForSelect(), departmentsForSelect()]);
const categoryField = types.length > 0
? <select id="e_category">${activityTypeOptions(types, r.activity_type)}</select>
: <input id="e_category" value="${esc(r.activity_type)}">;
const deptField = <select id="e_dept">${departmentOptions(depts, r.department || "")}</select>;
const startVal = (r.planned_start || r.created_at) ? new Date(r.planned_start || r.created_at).toISOString().slice(0, 10) : "";
const endVal = r.target_completion ? new Date(r.target_completion).toISOString().slice(0, 10) : "";
  openDrawerModal(Modify Activity (${esc(r.activity_id || "")}), <div class="formgrid"> <div class="field"><label>Start Date*</label><input id="e_created" type="date" value="${startVal}"></div> <div class="field"><label>Target End Date*</label><input id="e_target" type="date" value="${endVal}"></div> <div class="field"><label>Category*</label>${categoryField}</div> <div class="field"><label>Department</label>${deptField}</div> <div class="field"><label>Priority</label> <select id="e_priority">${["Critical", "High", "Medium", "Low"].map((x) =><option ${x === r.priority ? "selected" : ""}>${x}).join("")}</select> </div> <div class="field"><label>Status</label> <select id="e_status">${["Not Started", "Acknowledged", "In Progress", "On Hold", "Completed - Awaiting Review", "Closed/Approved"].map((x) => <option ${x === r.status ? "selected" : ""}>${x}).join("")}
  </select> </div> <div class="field full"><label>Observation / Activity*</label><textarea id="e_obs">${esc(r.title)}</textarea></div> <div class="field full"><label>Comments / Remarks</label><textarea id="e_remarks">${esc(r.remarks || "")}</textarea></div> </div><br> <div class="row"> <button type="button" class="primary" onclick="saveActivityEdit('${id}')">Save Changes</button> <button type="button" onclick="closeDrawerModal()">Cancel</button> </div> );
    }
async function saveActivityEdit(id) {
const startDate = el("e_created").value;
const targetDate = el("e_target").value;
const category = el("e_category").value.trim();
const obs = el("e_obs").value.trim();
const dept = el("e_dept").value.trim();
if (!startDate || !targetDate || !category || !obs) {
toast("Start Date, End Date, Category, and Activity are required");
return;
}
const patch = {
created_at: new Date(startDate + "T09:00:00").toISOString(),
planned_start: new Date(startDate + "T09:00:00").toISOString(),
target_completion: new Date(targetDate + "T23:59:00").toISOString(),
title: obs,
description: obs,
activity_type: category,
department: dept,
priority: el("e_priority").value,
status: el("e_status").value,
remarks: el("e_remarks").value.trim()
};
  const { error } = await db.from("activities").update(patch).eq("id", id);
if (error) { toast("Error: " + error.message); return; }
await logHistory(id, "Activity Modified", "", patch.status, Modified by ${currentProfile.full_name});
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
  if (!confirm(Delete "${r.title}"? This cannot be undone.)) return;
const { error: delErr } = await db.from("activities").delete().eq("id", id);
if (delErr) { toast("Error: " + delErr.message); return; }
toast("Activity deleted");
loadPage(window.currentPage || "byme");
}
