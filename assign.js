async function renderAssign() {
  if (!currentProfile?.organization_id) {
    el("assign").innerHTML = `<h2>&#128228; Assign Work</h2><div class="card"><p class="muted">&#9888;&#65039; Please select an organization first.</p></div>`;
    return;
  }
  const [types, depts] = await Promise.all([activityTypesForSelect(), departmentsForSelect()]);
  el("assign").innerHTML = `<h2>&#128228; Assign Work by Department</h2>
    ${activityForm(
      "assign",
      "",
      activityTypeOptions(types),
      types.length > 0,
      depts
    )}`;
}

async function renderAssigned() {
  el("assigned").innerHTML = `<h2>&#128229; Assigned to Me / My Department</h2><div id="assignedList"></div>`;
  const myDept = (currentProfile?.department || "").trim().toLowerCase();

  const [{ data, error }, clarMap, profs] = await Promise.all([
    db.from("activities")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
      .order("target_completion", { ascending: true }),
    fetchClarificationCounts(),
    usersForSelect()
  ]);

  if (error) {
    el("assignedList").innerHTML = `<div class="card">&#9888;&#65039; ${esc(error.message)}</div>`;
    return;
  }

  const filtered = (data || []).filter((r) => {
    const isPersonalOwn = r.created_by === r.assigned_to;
    if (isPersonalOwn && r.created_by !== currentUser.id) return false;

    const actDept = (r.department || "").trim().toLowerCase();
    return (
      r.assigned_to === currentUser.id ||
      (myDept && actDept === myDept) ||
      actDept === "common" ||
      actDept === "all"
    );
  });

  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  el("assignedList").innerHTML = dynamicActivityTable(filtered, "assignedMeTable", clarMap, userMap);
}

async function renderByMe() {
  el("byme").innerHTML = `<h2>&#128203; Assigned by Me</h2><div id="bymeList"></div>`;
  const [{ data, error }, clarMap, profs] = await Promise.all([
    db.from("activities")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
      .eq("assigned_by", currentUser.id)
      .order("created_at", { ascending: false }),
    fetchClarificationCounts(),
    usersForSelect()
  ]);

  if (error) {
    el("bymeList").innerHTML = `<div class="card">&#9888;&#65039; ${esc(error.message)}</div>`;
    return;
  }
  const userMap = Object.fromEntries((profs || []).map((u) => [u.id, u]));
  el("bymeList").innerHTML = dynamicActivityTable(data || [], "assignedByMeTable", clarMap, userMap);
}
