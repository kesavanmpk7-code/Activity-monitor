async function renderMilestones() {
  const [{ data }, { data: ps }] = await Promise.all([
    db.from("milestones").select("*").eq("organization_id", currentProfile.organization_id).order("target_date"),
    db.from("projects").select("id,name").eq("organization_id", currentProfile.organization_id)
  ]);
  const projMap = Object.fromEntries((ps || []).map((p) => [p.id, p.name]));

  el("milestones").innerHTML = `<h2>Milestones</h2><div class="card"><button class="primary" onclick="addMilestone()">+ Milestone</button></div><div class="card"><table><tr><th>Name</th><th>Project</th><th>Target</th><th>Status</th></tr>${(
    data || []
  )
    .map(
      (x) =>
        `<tr><td>${esc(x.name)}</td><td>${esc(projMap[x.project_id] || "-")}</td><td>${fmtDate(
          x.target_date
        )}</td><td>${statusBadge(x.status)}</td></tr>`
    )
    .join("")}</table></div>`;
}

async function addMilestone() {
  const n = prompt("Milestone name");
  if (!n) return;
  const d = prompt("Target date YYYY-MM-DD");
  if (!d) return;
  const { error } = await db.from("milestones").insert({
    organization_id: currentProfile.organization_id,
    name: n,
    target_date: d,
    created_by: currentUser.id
  });
  if (error) toast(error.message);
  else renderMilestones();
}
