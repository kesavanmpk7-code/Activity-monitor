async function openUpdate(id) {
  const [{ data: r, error }, { data: clars }] = await Promise.all([
    db.from("activities").select("*").eq("id", id).single(),
    db.from("activity_clarifications").select("*").eq("activity_id", id).order("created_at", { ascending: true })
  ]);

  if (error || !r) {
    toast("âš ï¸ " + (error?.message || "Activity not found"));
    return;
  }

  const isAssignee = r.assigned_to === currentUser.id;
  const isAssigner = r.assigned_by === currentUser.id || r.created_by === currentUser.id;
  const isAdmin = ["master", "organization_admin", "manager"].includes(currentProfile.role);
  const canUpdateProgress = isAssignee || isAdmin;

  if (!isAssignee && !isAssigner && !isAdmin) {
    toast("â›” You are not authorized to view/update this activity");
    return;
  }

  const threadHtml = (clars || []).map((c) => `
    <div style="border:1px solid #e2e8f0;border-radius:8px;padding:10px;margin-bottom:10px;background:#f8fafc;">
      <div class="question" style="margin-bottom:6px;">
        <strong>â“ Clarification Request (${esc(c.raised_by_name || "Assignee")}):</strong><br>
        ${esc(c.question)}
        <div class="small">${fmtDate(c.created_at)}</div>
      </div>
      ${c.response ? `
        <div class="answer" style="margin-bottom:6px;">
          <strong>âœ… Assigner Reply (${esc(c.responded_by_name || "Creator")}):</strong><br>
          ${esc(c.response)}
          <div class="small">${fmtDate(c.responded_at)}</div>
        </div>
      ` : (isAssigner || isAdmin) ? `
        <div style="margin-top:6px;">
          <textarea id="inline_resp_${c.id}" placeholder="Write your clarification reply to the assignee..." style="min-height:60px;"></textarea>
          <button class="primary" style="margin-top:6px;" onclick="submitInlineReply('${c.id}', '${id}')">ðŸ’¬ Send Reply</button>
        </div>
      ` : `<div class="small" style="color:#d97706;">â³ Waiting for creator/assigner response...</div>`}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
        <span>Status: ${statusBadge(c.status)}</span>
        ${c.status !== "Closed" && (isAssignee || isAssigner) ? `<button onclick="closeInlineClarification('${c.id}', '${id}')">âœ”ï¸ Mark Resolved</button>` : ""}
      </div>
    </div>
  `).join("") || `<p class="muted">No clarifications raised on this activity yet.</p>`;

  openDrawerModal(`âœï¸ Update & Clarifications â€” ${esc(r.activity_id || "")}`, `
    <div style="background:#f1f5f9;padding:10px 12px;border-radius:8px;margin-bottom:14px;">
      <strong>ðŸ“ Activity:</strong> ${esc(r.title)}<br>
      <span class="small">ðŸ“… Start: ${fmtShortDate(r.planned_start || r.created_at)} | ðŸŽ¯ Target End: ${fmtShortDate(r.target_completion)} | ðŸ“‚ ${esc(r.activity_type)}</span>
    </div>

    <div class="formgrid">
      <div class="field"><label>ðŸ“Š Status</label>
        <select id="u_status">
          ${["Not Started", "Acknowledged", "In Progress", "On Hold", "Completed â€“ Awaiting Review", "Closed/Approved"]
            .map((x) => `<option ${x === r.status ? "selected" : ""}>${x}</option>`).join("")}
        </select>
      </div>
      <div class="field"><label>ðŸ“ˆ Progress %</label><input id="u_progress" type="number" min="0" max="100" value="${r.progress || 0}"></div>
      <div class="field"><label>â±ï¸ Actual Hours</label><input id="u_hours" type="number" min="0" step="0.25" value="${r.actual_hours || 0}"></div>
      <div class="field"><label>ðŸ Actual Completion</label><input id="u_complete" type="datetime-local" value="${r.actual_completion ? new Date(r.actual_completion).toISOString().slice(0, 16) : ""}"></div>
      <div class="field full"><label>ðŸ› ï¸ Action Taken</label><textarea id="u_action" style="min-height:60px;">${esc(r.action_taken || "")}</textarea></div>
      <div class="field full"><label>ðŸ’¬ Comments / Update Remarks</label><textarea id="u_rem" style="min-height:60px;" placeholder="Add latest comments or hold reason...">${esc(r.remarks || "")}</textarea></div>
      <div class="field full"><label>ðŸ†˜ Support Required</label><input id="u_support" value="${esc(r.support_required || "")}" placeholder="Optional support needed"></div>
    </div>

    <div class="row" style="margin-top:12px;">
      ${canUpdateProgress ? `<button class="primary" onclick="saveUpdate('${id}')">Save Progress & Comments</button>` : `<span class="muted">You can view this activity and respond to clarifications, but only the assignee can update progress.</span>`}
      <button onclick="closeDrawerModal()">Close</button>
    </div>

    <hr style="margin:18px 0;border:none;border-top:1px solid #e2e8f0;">

    <h3 style="margin-bottom:8px;">ðŸ’¬ Online Clarification Thread (Visible to Creator & Assignee)</h3>
    <div id="inlineClarThread">${threadHtml}</div>

    <div style="margin-top:12px;background:#fffbeb;padding:10px;border-radius:8px;border:1px solid #fde68a;">
      <label>â“ Need Clarification from Activity Creator? Ask here:</label>
      <textarea id="new_inline_clar" placeholder="Type your question or clarification needed..." style="min-height:60px;margin-top:6px;"></textarea>
      <button class="primary" style="margin-top:6px;" onclick="submitInlineClarification('${id}')">ðŸ“¤ Send Clarification to Creator</button>
    </div>
  `);
}

async function saveUpdate(id) {
  const { data: permissionRow, error: permissionError } = await db.from("activities")
    .select("assigned_to").eq("id", id).single();
  if (permissionError || !permissionRow) { toast("Activity not found or access denied"); return; }
  const elevated = ["master", "organization_admin", "manager"].includes(String(currentProfile?.role || "").toLowerCase());
  if (permissionRow.assigned_to !== currentUser?.id && !elevated) {
    toast("Only the assigned employee or an authorized administrator can update progress");
    return;
  }
  const { data: old } = await db.from("activities").select("*").eq("id", id).single();
  const status = el("u_status").value;
  const progress = status === "Closed/Approved" ? 100 : Number(el("u_progress").value || 0);

  if (!Number.isFinite(progress) || progress < 0 || progress > 100) { toast("Progress must be between 0 and 100"); return; }
  const hours = Number(el("u_hours").value || 0);
  if (!Number.isFinite(hours) || hours < 0) { toast("Actual hours cannot be negative"); return; }
  const patch = {
    status,
    progress,
    actual_hours: hours,
    actual_completion: el("u_complete").value ? new Date(el("u_complete").value).toISOString() : null,
    action_taken: el("u_action").value.trim(),
    remarks: el("u_rem").value.trim(),
    support_required: el("u_support").value.trim()
  };

  const { error } = await db.from("activities").update(patch).eq("id", id);
  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }

  await logHistory(
    id,
    "Progress & Comments Updated",
    `${old.status} (${old.progress || 0}%)`,
    `${status} (${progress}%)`,
    patch.remarks || "Updated progress"
  );

  closeDrawerModal();
  toast("âœ… Update & comments saved");
  loadPage(window.currentPage || "dashboard");
}
