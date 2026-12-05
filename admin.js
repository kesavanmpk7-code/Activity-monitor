window._selectedAdminOrgId = null;

async function renderAdminConsole() {
  const container = el("adminConsole");
  if (!container) return;

  container.innerHTML = `<div class="card">â³ Loading Administrator Console...</div>`;

  const adminId = window.adminProfile?.id || currentUser?.id;

  let query = db.from("organizations").select("*").order("created_at", { ascending: true });
  if (window.adminProfile?.role !== "master" && adminId) {
    query = query.eq("created_by", adminId);
  }

  const { data: orgs, error } = await query;
  if (error) {
    container.innerHTML = `<div class="card">âš ï¸ Error loading organizations: ${esc(error.message)}</div>`;
    return;
  }

  const orgList = orgs || [];
  if (!window._selectedAdminOrgId && orgList.length > 0) {
    window._selectedAdminOrgId = orgList[0].id;
  }

  const selectedOrg = orgList.find((o) => o.id === window._selectedAdminOrgId) || null;

  let orgUsersHtml = "";
  if (selectedOrg) {
    const { data: users, error: uErr } = await db
      .from("profiles")
      .select("*")
      .eq("organization_id", selectedOrg.id)
      .order("created_at", { ascending: true });

    if (uErr) {
      orgUsersHtml = `<div class="card">âš ï¸ Error loading users: ${esc(uErr.message)}</div>`;
    } else {
      orgUsersHtml = `
        <div class="card" style="border-left:4px solid #1e3a8a;">
          <h3>âž• Create User in "${esc(selectedOrg.name)}"</h3>
          <p class="muted">Users sign in with <strong>User ID</strong> + <strong>Name or Email</strong> only (no password or email verification required). Linked to Administrator ID: <code>${esc(adminId || "")}</code></p><br>
          <div class="formgrid">
            <div class="field">
              <label>ðŸ†” User ID (Defined by Administrator)*</label>
              <input id="adm_u_loginId" placeholder="e.g. EMP01" />
            </div>
            <div class="field">
              <label>ðŸ‘¤ Full Name*</label>
              <input id="adm_u_fullName" placeholder="e.g. Karthik Raja" />
            </div>
            <div class="field">
              <label>ðŸ“§ Mail ID (Optional if Name is given)</label>
              <input id="adm_u_email" type="email" placeholder="e.g. karthik@company.com" />
            </div>
            <div class="field">
              <label>ðŸ¢ Department</label>
              <input id="adm_u_dept" placeholder="e.g. Production, Quality" />
            </div>
          </div><br>
          <button type="button" class="primary" onclick="adminCreateOrgUser('${selectedOrg.id}')">ðŸ’¾ Add User to Organization</button>
        </div>

        <div class="card tablewrap">
          <h3>ðŸ‘¥ Users in ${esc(selectedOrg.name)} (${(users || []).length})</h3>
          <table>
            <thead>
              <tr>
                <th>ðŸ†” User ID</th>
                <th>ðŸ‘¤ Full Name</th>
                <th>ðŸ“§ Mail ID</th>
                <th>ðŸ¢ Department</th>
                <th>ðŸ”— Linked Admin ID</th>
                <th>ðŸ“Š Status</th>
                <th>âš¡ Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                (users || []).map((u) => `
                  <tr>
                    <td><strong><code>${esc(u.login_id || "-")}</code></strong></td>
                    <td>${esc(u.full_name || "-")}</td>
                    <td>${esc(u.email || "-")}</td>
                    <td>${esc(u.department || "-")}</td>
                    <td><code style="font-size:0.75rem;">${esc((u.admin_id || selectedOrg.created_by || adminId || "").slice(0, 8))}...</code></td>
                    <td>${u.active ? '<span class="badge badge-green">ðŸŸ¢ Active</span>' : '<span class="badge badge-red">ðŸ”´ Inactive</span>'}</td>
                    <td>
                      <div class="row" style="gap:6px;">
                        <button type="button" class="primary" onclick="adminOpenUserWorkspace('${u.id}')">ðŸš€ Open User</button>
                        <button type="button" onclick="adminToggleUserStatus('${u.id}', ${!u.active})">${u.active ? "ðŸš« Deactivate" : "âœ… Activate"}</button>
                        <button type="button" style="color:#dc2626;border-color:#fca5a5;" onclick="adminDeleteOrgUser('${u.id}', '${esc(u.full_name || u.login_id)}')">ðŸ—‘ï¸</button>
                      </div>
                    </td>
                  </tr>
                `).join("") || `<tr><td colspan="7">ðŸ“­ No users added to this organization yet.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      `;
    }
  }

  container.innerHTML = `
    <h2>ðŸ›¡ï¸ Administrator Console â€” Organizations & Users</h2>

    <div class="card" style="border-left:4px solid #2563eb;">
      <h3>ðŸ¢ Create New Organization</h3>
      <div class="formgrid">
        <div class="field">
          <label>ðŸ¢ Organization / Company Name*</label>
          <input id="adm_orgName" placeholder="e.g. Sri Murugan Industries" />
        </div>
        <div class="field">
          <label>ðŸ”‘ Organization Code / Slug*</label>
          <input id="adm_orgSlug" placeholder="e.g. smi-tn" />
        </div>
      </div><br>
      <button type="button" class="primary" onclick="adminCreateOrganization()">âž• Create Organization</button>
    </div>

    <div class="card tablewrap">
      <h3>ðŸ“‹ My Created Organizations (${orgList.length})</h3>
      <table>
        <thead>
          <tr>
            <th>ðŸ¢ Organization Name</th>
            <th>ðŸ”‘ Code / Slug</th>
            <th>ðŸ†” Admin ID</th>
            <th>ðŸ“Š Status</th>
            <th>âš¡ Select / Control</th>
          </tr>
        </thead>
        <tbody>
          ${
            orgList.map((o) => {
              const isSelected = o.id === window._selectedAdminOrgId;
              return `<tr style="${isSelected ? "background:#eff6ff;" : ""}">
                <td><strong>${esc(o.name)}</strong></td>
                <td><code>${esc(o.login_name)}</code></td>
                <td><code style="font-size:0.75rem;">${esc((o.created_by || adminId || "").slice(0, 8))}...</code></td>
                <td>${o.active ? '<span class="badge badge-green">ðŸŸ¢ Active</span>' : '<span class="badge badge-red">ðŸ”´ Inactive</span>'}</td>
                <td>
                  <div class="row" style="gap:6px;">
                    <button type="button" class="${isSelected ? "primary" : ""}" onclick="selectAdminOrganization('${o.id}')">
                      ${isSelected ? "ðŸ“‚ Managing Users" : "ðŸ‘¥ Manage Users"}
                    </button>
                    <button type="button" onclick="adminToggleOrganization('${o.id}', ${!o.active})">
                      ${o.active ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="5">ðŸ“­ No organizations created yet. Create your first organization above.</td></tr>`
          }
        </tbody>
      </table>
    </div>

    ${orgUsersHtml}
  `;
}

function selectAdminOrganization(orgId) {
  window._selectedAdminOrgId = orgId;
  renderAdminConsole();
}

async function adminCreateOrganization() {
  const name = (el("adm_orgName")?.value || "").trim();
  const rawSlug = (el("adm_orgSlug")?.value || "").trim();
  const adminId = window.adminProfile?.id || currentUser?.id;

  if (!name || !rawSlug) {
    toast("âš ï¸ Organization Name and Code/Slug are required");
    return;
  }

  const slug = rawSlug.toLowerCase().replace(/\s+/g, "-");
  const { data, error } = await db
    .from("organizations")
    .insert({
      name,
      login_name: slug,
      default_user_organization_name: name,
      active: true,
      created_by: adminId
    })
    .select()
    .single();

  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }

  window._selectedAdminOrgId = data.id;
  toast(`âœ… Organization "${name}" created`);
  renderAdminConsole();
}

async function adminToggleOrganization(orgId, makeActive) {
  const { error } = await db.from("organizations").update({ active: makeActive }).eq("id", orgId);
  if (error) { toast("âš ï¸ " + error.message); return; }
  toast(makeActive ? "âœ… Organization activated" : "ðŸš« Organization deactivated");
  renderAdminConsole();
}

async function adminCreateOrgUser(orgId) {
  const loginId = (el("adm_u_loginId")?.value || "").trim();
  const fullName = (el("adm_u_fullName")?.value || "").trim();
  const email = (el("adm_u_email")?.value || "").trim().toLowerCase();
  const department = (el("adm_u_dept")?.value || "").trim();
  const adminId = window.adminProfile?.id || currentUser?.id;

  if (!loginId || (!fullName && !email)) {
    toast("âš ï¸ User ID and either Full Name or Mail ID are required");
    return;
  }

  const newUserId = crypto.randomUUID
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

  const payload = {
    id: newUserId,
    organization_id: orgId,
    admin_id: adminId,
    login_id: loginId,
    full_name: fullName || email.split("@")[0],
    email: email || `${loginId.toLowerCase().replace(/\s+/g, "")}@local.planner`,
    department,
    role: "employee",
    active: true
  };

  let { error } = await db.from("profiles").insert(payload);

  if (error && error.message?.includes("admin_id")) {
    delete payload.admin_id;
    ({ error } = await db.from("profiles").insert(payload));
  }

  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }

  toast(`âœ… User "${payload.full_name}" (ID: ${loginId}) created!`);
  renderAdminConsole();
}

async function adminOpenUserWorkspace(userId) {
  const { data: userProf, error } = await db
    .from("profiles")
    .select("*, organizations(*)")
    .eq("id", userId)
    .single();

  if (error || !userProf) {
    toast("âš ï¸ Unable to load user workspace");
    return;
  }

  sessionStorage.setItem("sp_admin_viewing_user", JSON.stringify(userProf));
  await enterUserWorkspace(userProf, true);
}

async function adminToggleUserStatus(userId, makeActive) {
  const { error } = await db.from("profiles").update({ active: makeActive }).eq("id", userId);
  if (error) { toast("âš ï¸ " + error.message); return; }
  toast(makeActive ? "âœ… User activated" : "ðŸš« User deactivated");
  renderAdminConsole();
}

async function adminDeleteOrgUser(userId, label) {
  if (!confirm(`ðŸ—‘ï¸ Remove user "${label}" from this organization?`)) return;
  const { error } = await db.from("profiles").delete().eq("id", userId);
  if (error) { toast("âš ï¸ " + error.message); return; }
  toast("ðŸ—‘ï¸ User removed");
  renderAdminConsole();
}
