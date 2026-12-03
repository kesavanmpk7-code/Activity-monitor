async function renderMeetings() {
  const { data } = await db
    .from("meeting_actions")
    .select("*")
    .eq("organization_id", currentProfile.organization_id)
    .order("target_date");

  el("meetings").innerHTML = `<h2>Meeting Actions</h2><div class="card"><button class="primary" onclick="addMeetingAction()">+ Action</button></div><div class="card"><table><tr><th>Action</th><th>Owner</th><th>Target</th><th>Status</th></tr>${(
    data || []
  )
    .map(
      (x) =>
        `<tr><td>${esc(x.action)}</td><td>${esc(x.owner_name)}</td><td>${fmtDate(
          x.target_date
        )}</td><td>${statusBadge(x.status)}</td></tr>`
    )
    .join("")}</table></div>`;
}

async function addMeetingAction() {
  const a = prompt("Action");
  if (!a) return;
  const o = prompt("Owner");
  const d = prompt("Target YYYY-MM-DD");
  const { error } = await db.from("meeting_actions").insert({
    organization_id: currentProfile.organization_id,
    action: a,
    owner_name: o,
    target_date: d || null,
    created_by: currentUser.id
  });
  if (error) toast(error.message);
  else renderMeetings();
}
