async function openUpdate(id) {
  const [{ data: activity, error }, { data: clarifications }] = await Promise.all([
    db.from("activities").select("*").eq("id", id).single(),
    db.from("activity_clarifications").select("*").eq("activity_id", id).order("created_at", { ascending: true })
  ]);

  if (error || !activity) {
    toast("Activity not found: " + (error?.message || "Please refresh and try again."));
    return;
  }

  const user = window.currentUser || currentUser;
  const profile = window.currentProfile || currentProfile;
  const isAssignee = activity.assigned_to === user?.id;
  const isAssigner = activity.assigned_by === user?.id || activity.created_by === user?.id;
  const isAdmin = ["master", "organization_admin", "manager"].includes(String(profile?.role || "").toLowerCase());
  const canUpdateProgress = isAssignee || isAdmin;
  if (!isAssignee && !isAssigner && !isAdmin) {
    toast("You are not authorized to view or update this activity.");
    return;
  }

  const escText = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
  const localDateTime = value => {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const threadHtml = (clarifications || []).map(item => `
    <div style="border:1px solid #e2e8f0;border-radius:8px;padding:10px;margin-bottom:10px;background:#f8fafc;">
      <div style="margin-bottom:6px;">
        <strong>Clarification Request (${escText(item.raised_by_name || "Assignee")}):</strong><br>
        ${escText(item.question)}
        <div class="small">${fmtDate(item.created_at)}</div>
      </div>
      ${item.response ? `
        <div style="margin-bottom:6px;">
          <strong>Assigner Reply (${escText(item.responded_by_name || "Creator")}):</strong><br>
          ${escText(item.response)}
          <div class="small">${fmtDate(item.responded_at)}</div>
        </div>
      ` : (isAssigner || isAdmin) ? `
        <div style="margin-top:6px;">
          <textarea id="inline_resp_${escText(item.id)}" placeholder="Write your clarification reply to the assignee..." style="min-height:60px;"></textarea>
          <button class="primary" style="margin-top:6px;" onclick="submitInlineReply('${escText(item.id)}', '${escText(id)}')">Send Reply</button>
        </div>
      ` : `<div class="small" style="color:#d97706;">Waiting for creator / assigner response...</div>`}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
        <span>Status: ${statusBadge(item.status)}</span>
        ${item.status !== "Closed" && (isAssignee || isAssigner || isAdmin) ? `<button onclick="closeInlineClarification('${escText(item.id)}', '${escText(id)}')">Mark Resolved</button>` : ""}
      </div>
    </div>
  `).join("") || `<p class="muted">No clarifications raised on this activity yet.</p>`;

  const statuses = ["Not Started", "Acknowledged", "In Progress", "On Hold", "Completed - Awaiting Review", "Closed/Approved"];
  openDrawerModal(`Update & Clarifications - ${escText(activity.activity_id || "Activity")}`, `
    <div style="background:#f1f5f9;padding:10px 12px;border-radius:8px;margin-bottom:14px;">
      <strong>Activity:</strong> ${escText(activity.title || "Untitled Activity")}<br>
      <span class="small">Start: ${fmtShortDate(activity.planned_start || activity.created_at)} | Target End: ${fmtShortDate(activity.target_completion)} | Type: ${escText(activity.activity_type || "-")}</span>
    </div>

    <div class="formgrid">
      <div class="field"><label>Status</label>
        <select id="u_status">${statuses.map(value => `<option value="${value}" ${value === activity.status ? "selected" : ""}>${value}</option>`).join("")}</select>
      </div>
      <div class="field"><label>Progress %</label><input id="u_progress" type="number" min="0" max="100" value="${Number(activity.progress) || 0}"></div>
      <div class="field"><label>Actual Hours</label><input id="u_hours" type="number" min="0" step="0.25" value="${Number(activity.actual_hours) || 0}"></div>
      <div class="field"><label>Actual Completion</label><input id="u_complete" type="datetime-local" value="${localDateTime(activity.actual_completion)}"></div>
      <div class="field full"><label>Action Taken</label><textarea id="u_action" style="min-height:60px;">${escText(activity.action_taken || "")}</textarea></div>
      <div class="field full"><label>Comments / Update Remarks</label><textarea id="u_rem" style="min-height:60px;" placeholder="Add latest comments or hold reason...">${escText(activity.remarks || "")}</textarea></div>
      <div class="field full"><label>Support Required</label><input id="u_support" value="${escText(activity.support_required || "")}" placeholder="Optional support needed"></div>
    </div>

    <div class="row" style="margin-top:12px;">
      ${canUpdateProgress ? `<button class="primary" onclick="saveUpdate('${escText(id)}')">Save Progress & Comments</button>` : `<span class="muted">You can view this activity and respond to clarifications, but only the assignee or an authorized administrator can update progress.</span>`}
      <button onclick="closeDrawerModal()">Close</button>
    </div>

    <hr style="margin:18px 0;border:none;border-top:1px solid #e2e8f0;">
    <h3 style="margin-bottom:8px;">Online Clarification Thread</h3>
    <div id="inlineClarThread">${threadHtml}</div>
    <div style="margin-top:12px;background:#fffbeb;padding:10px;border-radius:8px;border:1px solid #fde68a;">
      <label>Need clarification from the activity creator?</label>
      <textarea id="new_inline_clar" placeholder="Type your question or clarification needed..." style="min-height:60px;margin-top:6px;"></textarea>
      <button class="primary" style="margin-top:6px;" onclick="submitInlineClarification('${escText(id)}')">Send Clarification to Creator</button>
    </div>
  `);
}

async function saveUpdate(id) {
  const { data: permissionRow, error: permissionError } = await db.from("activities")
    .select("assigned_to").eq("id", id).single();
  if (permissionError || !permissionRow) { toast("Activity not found or access denied."); return; }
  const elevated = ["master", "organization_admin", "manager"].includes(String(currentProfile?.role || "").toLowerCase());
  if (permissionRow.assigned_to !== currentUser?.id && !elevated) {
    toast("Only the assigned employee or an authorized administrator can update progress.");
    return;
  }
  const { data: old } = await db.from("activities").select("*").eq("id", id).single();
  const status = el("u_status").value;
  const progress = status === "Closed/Approved" ? 100 : Number(el("u_progress").value || 0);
  if (!Number.isFinite(progress) || progress < 0 || progress > 100) { toast("Progress must be between 0 and 100."); return; }
  const hours = Number(el("u_hours").value || 0);
  if (!Number.isFinite(hours) || hours < 0) { toast("Actual hours cannot be negative."); return; }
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
  if (error) { toast("Unable to save update: " + error.message); return; }
  await logHistory(id, "Progress & Comments Updated", `${old?.status || "-"} (${old?.progress || 0}%)`, `${status} (${progress}%)`, patch.remarks || "Updated progress");
  closeDrawerModal();
  toast("Update and comments saved.");
  loadPage(window.currentPage || "dashboard");
}
