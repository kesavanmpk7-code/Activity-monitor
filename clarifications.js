async function fetchClarificationCounts() {
  if (!currentProfile?.organization_id) return {};
  const { data } = await db
    .from("activity_clarifications")
    .select("activity_id, status")
    .eq("organization_id", currentProfile.organization_id);

  const map = {};
  (data || []).forEach((c) => {
    if (!map[c.activity_id]) map[c.activity_id] = { total: 0, open: 0 };
    map[c.activity_id].total += 1;
    if (c.status === "Open") map[c.activity_id].open += 1;
  });
  return map;
}

async function submitInlineClarification(activityId) {
  const q = el("new_inline_clar")?.value.trim();
  if (!q) {
    toast("âš ï¸ Please enter your clarification question");
    return;
  }

  const { data: a } = await db.from("activities").select("assigned_by,created_by").eq("id", activityId).single();
  if (!a) {
    toast("âš ï¸ Activity not found");
    return;
  }

  const targetUser = a.created_by || a.assigned_by;
  const { error } = await db.from("activity_clarifications").insert({
    organization_id: currentProfile.organization_id,
    activity_id: activityId,
    raised_by: currentUser.id,
    raised_by_name: currentProfile.full_name || currentProfile.login_id,
    assignee_id: targetUser,
    question: q,
    status: "Open"
  });

  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }

  await logHistory(activityId, "Clarification Raised", "", q, `Asked by ${currentProfile.full_name}`);
  toast("ðŸ“¤ Clarification sent to creator");
  openUpdate(activityId);
}

async function submitInlineReply(clarId, activityId) {
  const response = el("inline_resp_" + clarId)?.value.trim();
  if (!response) {
    toast("âš ï¸ Please enter a response");
    return;
  }

  const { error } = await db.from("activity_clarifications").update({
    response,
    responded_by: currentUser.id,
    responded_by_name: currentProfile.full_name || currentProfile.login_id,
    responded_at: new Date().toISOString(),
    status: "Responded"
  }).eq("id", clarId);

  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }

  await logHistory(activityId, "Clarification Responded", "", response, `Replied by ${currentProfile.full_name}`);
  toast("âœ… Reply sent");
  openUpdate(activityId);
}

async function closeInlineClarification(clarId, activityId) {
  const { error } = await db.from("activity_clarifications").update({ status: "Closed" }).eq("id", clarId);
  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }
  await logHistory(activityId, "Clarification Closed", "", "Closed", "Marked resolved");
  toast("âœ”ï¸ Clarification marked resolved");
  openUpdate(activityId);
}

async function renderClarifications() {
  const { data: acts } = await db
    .from("activities")
    .select("id,activity_id,title,assigned_by,created_by,assigned_to,status")
    .eq("organization_id", currentProfile.organization_id);

  const actMap = Object.fromEntries((acts || []).map((a) => [a.id, a]));
  const { data: cs, error } = await db
    .from("activity_clarifications")
    .select("*")
    .eq("organization_id", currentProfile.organization_id)
    .or(`raised_by.eq.${currentUser.id},assignee_id.eq.${currentUser.id}`)
    .order("created_at", { ascending: false });

  if (error) {
    el("clarifications").innerHTML = `<div class="card">âš ï¸ ${esc(error.message)}</div>`;
    return;
  }

  el("clarifications").innerHTML = `<h2>ðŸ’¬ All Clarifications</h2>
    <div class="card"><p class="muted">You can also open any activity directly and use its inline clarification chat box.</p></div>
    ${
      (cs || []).map((c) => {
        const a = actMap[c.activity_id];
        if (!a) return "";
        const canReply = c.status === "Open" && (a.created_by === currentUser.id || a.assigned_by === currentUser.id);
        return `<div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <h3>${esc(a.activity_id || "")} - ${esc(a.title)}</h3>
            <button class="primary" onclick="openUpdate('${a.id}')">âœï¸ Open Activity Thread</button>
          </div>
          <div class="question"><b>â“ Question (${esc(c.raised_by_name || "Employee")}):</b><br>${esc(c.question)}<br><span class="small">${fmtDate(c.created_at)}</span></div>
          ${c.response ? `<div class="answer"><b>âœ… Response (${esc(c.responded_by_name || "Creator")}):</b><br>${esc(c.response)}<br><span class="small">${fmtDate(c.responded_at)}</span></div>` : ""}
          <p>Status: ${statusBadge(c.status)}</p>
          ${canReply ? `<div class="field" style="margin-top:8px;"><textarea id="resp_${c.id}" placeholder="Enter response"></textarea></div><button class="primary" onclick="respondClarification('${c.id}')">ðŸ’¬ Respond</button>` : ""}
        </div>`;
      }).join("") || `<div class="card">ðŸ“­ No clarification records found.</div>`
    }`;
}

async function respondClarification(id) {
  const response = el("resp_" + id)?.value.trim();
  if (!response) return;
  const { data: c } = await db.from("activity_clarifications").select("activity_id").eq("id", id).single();
  const { error } = await db.from("activity_clarifications").update({
    response,
    responded_by: currentUser.id,
    responded_by_name: currentProfile.full_name || currentProfile.login_id,
    responded_at: new Date().toISOString(),
    status: "Responded"
  }).eq("id", id);
  if (error) { toast("âš ï¸ " + error.message); return; }
  await logHistory(c.activity_id, "Clarification Responded", "", response, "Assigner responded");
  toast("âœ… Response saved");
  renderClarifications();
}
