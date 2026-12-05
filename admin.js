window._adminSelectedOrg = null;

async function renderAdminHome() {
  const container = el("adminContent");
  if (!container) return;

  const { data: orgs, error } = await db
    .from("organizations")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    container.innerHTML = `<div class="card">âš ï¸ ${esc(error.message)}</div>`;
    return;
  }

  const myOrgs = currentProfile.role === "master"
    ? (orgs || [])
    : (orgs || []).filter((o) => o.id === currentProfile.organization_id || o.created_by === currentUser.id);

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px;">
      <div>
        <h2 style="margin:0;">ðŸ¢ Administrator â€” Organization Control</h2>
        <p class="muted">Create organizations and assign User IDs (Name / Email login â€” no password required).</p>
      </div>
    </div>

    <!-- Create Organization Form -->
    <div class="card" style="border-left:4px solid #1e3a8a;">
      <h3>âž• Create New Organization</h3>
      <div class="formgrid">
        <div class="field">
          <label>ðŸ¢ Organization / Company Name*</label>
          <input id="adm_orgName" placeholder="e.g. Precision Works Pvt Ltd" />
        </div>
        <div class="field">
          <label>ðŸ”‘ Company Login Slug (for User Login)*</label>
          <input id="adm_orgSlug" placeholder="e.g. precision-works" />
        </div>
      </div><br>
      <button class="primary" onclick="adminCreateOrg()">ðŸ’¾ Create Organization</button>
    </div>

    <!-- Created Organizations List -->
    <div class="card tablewrap">
      <h3>ðŸ“‹ Created Organizations (${myOrgs.length})</h3>
      <table>
        <thead>
          <tr>
            <th>ðŸ¢ Organization Name</th>
            <th>ðŸ”‘ Company Login Slug</th>
            <th>ðŸ“Š Status</th>
            <th>âš¡ Manage Users & Workspace</th>
          </tr>
        </thead>
        <tbody>
          ${
            myOrgs.map((o) => `
              <tr>
                <td><strong>${esc(o.name)}</strong></td>
                <td><code>${esc(o.login_name)}</code></td>
                <td>${o.active ? "ðŸŸ¢ Active" : "ðŸ”´ Inactive"}</td>
                <td>
                  <div class="row">
                    <button class="primary" onclick="selectAdminOrg('${o.id}')">ðŸ‘¥ Manage Users</button>
                    <button onclick="adminToggleOrg('${o.id}', ${!o.active})">${o.active ? "ðŸš« Deactivate" : "âœ… Activate"}</button>
                  </div>
                </td>
              </tr>
            `).join("") || `<tr><td colspan="4">ðŸ“­ No organizations created yet. Create one above.</td></tr>`
          }
        </tbody>
      </table>
    </div>

    <!-- Selected Organization User List & Creation Panel -->
    <div id="adminOrgUsersPanel"></div>
  `;

  if (window._adminSelectedOrg) {
    const stillExists = myOrgs.find((o) => o.id === window._adminSelectedOrg.id);
    if (stillExists) {
      await selectAdminOrg(stillExists.id);
    }
  }
}

async function adminCreateOrg() {
  const name = el("adm_orgName")?.value.trim();
  const rawSlug = el("adm_orgSlug")?.value.trim();

  if (!name || !rawSlug) {
    toast("âš ï¸ Organization Name and Company Login Slug are required");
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
      created_by: currentUser.id
    })
    .select()
    .single();

  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }

  toast(`âœ… Organization "${name}" created`);
  window._adminSelectedOrg = data;
  await renderAdminHome();
}

async function adminToggleOrg(orgId, makeActive) {
  const { error } = await db
    .from("organizations")
    .update({ active: makeActive })
    .eq("id", orgId);

  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }
  toast(makeActive ? "âœ… Organization activated" : "ðŸš« Organization deactivated");
  await renderAdminHome();
}

async function selectAdminOrg(orgId) {
  const panel = el("adminOrgUsersPanel");
  if (!panel) return;

  const [{ data: org }, { data: users, error }] = await Promise.all([
    db.from("organizations").select("*").eq("id", orgId).single(),
    db.from("profiles")
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
  ]);

  if (error || !org) {
    panel.innerHTML = `<div class="card">âš ï¸ ${esc(error?.message || "Unable to load organization users")}</div>`;
    return;
  }

  window._adminSelectedOrg = org;

  panel.innerHTML = `
    <div class="card" style="border-left:4px solid #16a34a;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <div>
          <h3 style="margin:0;">ðŸ‘¥ Users in ${esc(org.name)} (Company Login: <code>${esc(org.login_name)}</code>)</h3>
          <p class="muted">Users created here are linked to your Administrator ID and log in using only <strong>User ID + Name or Email</strong>.</p>
        </div>
      </div>

      <!-- Create User Inside Organization (Req 1 & 3: No password/PIN required) -->
      <div class="formgrid">
        <div class="field">
          <label>ðŸ†” User ID (Defined by Admin)*</label>
          <input id="org_u_loginId" placeholder="e.g. emp01" />
        </div>
        <div class="field">
          <label>ðŸ‘¤ Full Name*</label>
          <input id="org_u_fullName" placeholder="e.g. Karthik Raja" />
        </div>
        <div class="field">
          <label>ðŸ“§ Mail ID (Optional if Name entered)</label>
          <input id="org_u_email" type="email" placeholder="e.g. karthik@company.com" />
        </div>
        <div class="field">
          <label>ðŸ¢ Department</label>
          <input id="org_u_dept" placeholder="e.g. Production" />
        </div>
        <div class="field">
          <label>ðŸ›¡ï¸ Role</label>
          <select id="org_u_role">
            <option value="employee" selected>ðŸ‘· Employee</option>
            <option value="manager">ðŸ‘” Manager</option>
            <option value="organization_admin">ðŸ‘‘ Org Admin</option>
          </select>
        </div>
      </div><br>
      <button class="primary" onclick="adminCreateOrgUser('${org.id}')">âž• Add User to ${esc(org.name)}</button>
    </div>

    <div class="card tablewrap">
      <h3>ðŸ“‹ Registered Users in ${esc(org.name)} (${(users || []).length})</h3>
      <table>
        <thead>
          <tr>
            <th>ðŸ†” User ID</th>
            <th>ðŸ‘¤ Full Name</th>
            <th>ðŸ“§ Mail ID</th>
            <th>ðŸ¢ Department</th>
            <th>ðŸ›¡ï¸ Role</th>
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
                <td>${esc(u.role)}</td>
                <td>${u.active ? "ðŸŸ¢ Active" : "ðŸ”´ Inactive"}</td>
                <td>
                  <div class="row">
                    <button class="primary" onclick="adminOpenAsUser('${u.id}', '${org.id}')">ðŸš€ Open Workspace</button>
                    <button onclick="adminToggleOrgUser('${u.id}', ${!u.active}, '${org.id}')">${u.active ? "ðŸš« Deactivate" : "âœ… Activate"}</button>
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

async function adminCreateOrgUser(orgId) {
  const loginId = el("org_u_loginId")?.value.trim().toLowerCase().replace(/\s+/g, "");
  const fullName = el("org_u_fullName")?.value.trim();
  const email = el("org_u_email")?.value.trim().toLowerCase();
  const department = el("org_u_dept")?.value.trim();
  const role = el("org_u_role")?.value || "employee";

  if (!loginId || (!fullName && !email)) {
    toast("âš ï¸ User ID and either Full Name or Mail ID are required");
    return;
  }

  const newProfileId = crypto.randomUUID();
  const fallbackEmail = email || `${loginId}@${window._adminSelectedOrg?.login_name || "local"}.user`;

  const { error } = await db.from("profiles").insert({
    id: newProfileId,
    organization_id: orgId,
    admin_id: currentUser.id,
    login_id: loginId,
    full_name: fullName || email,
    email: fallbackEmail,
    department,
    role,
    active: true
  });

  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }

  toast(`âœ… User "${fullName || email}" (ID: ${loginId}) added`);
  await selectAdminOrg(orgId);
}

async function adminToggleOrgUser(userId, makeActive, orgId) {
  const { error } = await db
    .from("profiles")
    .update({ active: makeActive })
    .eq("id", userId);

  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }
  toast(makeActive ? "âœ… User activated" : "ðŸš« User deactivated");
  await selectAdminOrg(orgId);
}

async function adminOpenAsUser(userId, orgId) {
  const [{ data: u }, { data: org }] = await Promise.all([
    db.from("profiles").select("*").eq("id", userId).single(),
    db.from("organizations").select("*").eq("id", orgId).single()
  ]);

  if (!u || !org) {
    toast("âš ï¸ Unable to open user workspace");
    return;
  }

  u.organizations = org;
  u.admin_id = u.admin_id || currentUser.id;
  sessionStorage.setItem("sp_user_session", JSON.stringify(u));
  sessionStorage.setItem("admin_impersonating", "1");

  await enterUserWorkspace(u);
}
