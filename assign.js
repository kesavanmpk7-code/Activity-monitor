async function departmentsForSelect() {
  if (!currentProfile?.organization_id) return [];
  const { data, error } = await db.from("departments").select("name")
    .eq("organization_id", currentProfile.organization_id).eq("active", true).order("name");
  if (error) throw error;
  return data || [];
}

function dynamicActivityTable(rows, tableKey) {
  return activityTable(rows || [], tableKey || "activityList");
}

async function renderAssign() {
  if (!currentProfile?.organization_id) {
    el("assign").innerHTML = `<h2 class="module-title">📤 Assign Work</h2><div class="card">Please select an organization first.</div>`;
    return;
  }
  try {
    const [types, users, depts] = await Promise.all([
      activityTypesForSelect(), usersForSelect(), departmentsForSelect()
    ]);
    if (!types.length) {
      el("assign").innerHTML = `<h2 class="module-title">📤 Assign Work</h2><div class="card">Create an active Activity Type in the Activity Type Master first.</div>`;
      return;
    }
    const userHtml = `<div class="field"><label>👤 Assign To (Optional)</label><select id="f_assigned"><option value="">-- Department-only / Unassigned --</option>${users.map(u => `<option value="${esc(u.id)}">${esc(u.full_name || u.login_id)} (${esc(u.login_id || "")})</option>`).join("")}</select><small class="muted">Leave blank to assign the activity to a department without an individual employee.</small></div>`;
    el("assign").innerHTML = `<h2 class="module-title">📤 Assign Work</h2>${activityForm("", "assign", userHtml, activityTypeOptions(types))}`;
    const deptInput = el("f_dept");
    if (deptInput) {
      const select = document.createElement("select"); select.id = "f_dept";
      select.innerHTML = `<option value="">-- Select department --</option>` + depts.map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join("");
      select.value = currentProfile.department || ""; deptInput.replaceWith(select);
    }
  } catch (e) {
    el("assign").innerHTML = `<div class="card">${esc(e.message || "Unable to load assignment form")}</div>`;
  }
}

async function renderAssigned() {
  el("assigned").innerHTML = `<h2 class="module-title">📥 Assigned to Me / My Department</h2><div id="assignedList"></div>`;
  const myDept = (currentProfile?.department || "").trim().toLowerCase();
  const { data, error } = await db.from("activities").select("*")
    .eq("organization_id", currentProfile.organization_id).order("target_completion", { ascending: true });
  if (error) { el("assignedList").innerHTML = `<div class="card">${esc(error.message)}</div>`; return; }
  const filtered = (data || []).filter(r => {
    const own = r.created_by === r.assigned_to;
    if (own && r.created_by !== currentUser.id) return false;
    const dept = (r.department || "").trim().toLowerCase();
    return r.assigned_to === currentUser.id || (myDept && dept === myDept) || ["common", "all"].includes(dept);
  });
  el("assignedList").innerHTML = dynamicActivityTable(filtered, "assignedMeTable");
}

async function renderByMe() {
  el("byme").innerHTML = `<h2 class="module-title">📋 Assigned by Me</h2><div id="bymeList"></div>`;
  const { data, error } = await db.from("activities").select("*")
    .eq("organization_id", currentProfile.organization_id)
    .eq("assigned_by", currentUser.id).order("created_at", { ascending: false });
  if (error) { el("bymeList").innerHTML = `<div class="card">${esc(error.message)}</div>`; return; }
  el("bymeList").innerHTML = dynamicActivityTable(data || [], "assignedByMeTable");
}
