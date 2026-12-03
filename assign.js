async function renderAssign() {
  if (!currentProfile?.organization_id) {
    el("assign").innerHTML = `<h2>Assign Work</h2><div class="card"><p class="muted">Please create/select an organization in <b>Master Settings</b> first.</p></div>`;
    return;
  }
  const [us, types] = await Promise.all([usersForSelect(), activityTypesForSelect()]);
  el("assign").innerHTML = `<h2>Assign Work</h2>${activityForm("assign", `<div class="field"><label>Assigned To*</label><select id="f_assigned">${userOptions(us)}</select></div>`, activityTypeOptions(types), types.length > 0)}`;
}

async function renderAssigned() {
  el("assigned").innerHTML = `<h2>Assigned to Me</h2><div id="assignedDetail"></div><div id="assignedList"></div>`;
  const { data, error } = await db
    .from("activities")
    .select("*")
    .eq("assigned_to", currentUser.id)
    .order("target_completion", { ascending: true });
  if (error) {
    el("assignedList").innerHTML = `<div class="card">${esc(error.message)}</div>`;
    return;
  }
  el("assignedList").innerHTML = activityTable(data || []);
}

async function renderByMe() {
  el("byme").innerHTML = `<h2>Assigned by Me</h2><div id="bymeList"></div>`;
  const { data, error } = await db
    .from("activities")
    .select("*")
    .eq("assigned_by", currentUser.id)
    .order("created_at", { ascending: false });
  if (error) {
    el("bymeList").innerHTML = `<div class="card">${esc(error.message)}</div>`;
    return;
  }
  el("bymeList").innerHTML = activityTable(data || []);
}
