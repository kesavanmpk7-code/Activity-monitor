async function renderAssign() {
  if (!currentProfile?.organization_id) {
    el("assign").innerHTML = `<h2>ðŸ“¤ Assign Work</h2><div class="card"><p class="muted">âš ï¸ Please select an organization first.</p></div>`;
    return;
  }
  const [us, types] = await Promise.all([usersForSelect(), activityTypesForSelect()]);
  el("assign").innerHTML = `<h2>ðŸ“¤ Assign Work to Team Member</h2>
    ${activityForm(
      "assign",
      `<div class="field"><label>ðŸ‘¤ Assign To*</label><select id="f_assigned">${userOptions(us)}</select></div>`,
      activityTypeOptions(types),
      types.length > 0
    )}`;
}

async function renderAssigned() {
  el("assigned").innerHTML = `<h2>ðŸ“¥ Assigned to Me</h2><div id="assignedList"></div>`;
  const [{ data, error }, clarMap, profs] = await Promise.all([
    db.from("activities")
      .select("*")
      .eq("assigned_to", currentUser.id)
      .order("target_completion", { ascending: true }),
    fetchClarificationCounts(),
    usersForSelect()
  ]);

  if (error) {
    el("assignedList").innerHTML = `<div class="card">âš ï¸ ${esc(error.message)}</div>`;
    return;
  }
  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  el("assignedList").innerHTML = dynamicActivityTable(data || [], "assignedMeTable", clarMap, userMap);
}

async function renderByMe() {
  el("byme").innerHTML = `<h2>ðŸ“¤ Assigned by Me</h2><div id="bymeList"></div>`;
  const [{ data, error }, clarMap, profs] = await Promise.all([
    db.from("activities")
      .select("*")
      .eq("assigned_by", currentUser.id)
      .neq("assigned_to", currentUser.id)
      .order("created_at", { ascending: false }),
    fetchClarificationCounts(),
    usersForSelect()
  ]);

  if (error) {
    el("bymeList").innerHTML = `<div class="card">âš ï¸ ${esc(error.message)}</div>`;
    return;
  }
  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  el("bymeList").innerHTML = dynamicActivityTable(data || [], "assignedByMeTable", clarMap, userMap);
}
