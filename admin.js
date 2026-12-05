window._selectedAdminOrgId = null;

async function renderAdminConsole() {
  const container = el("adminConsole");
  if (!container) return;

  container.innerHTML = `<div class="card">&#9203; Loading Administrator Console...</div>`;

  const adminId = window.adminProfile?.id || currentUser?.id;

  let query = db.from("organizations").select("*").order("created_at", { ascending: true });
  if (window.adminProfile?.role !== "master" && adminId) {
    query = query.eq("created_by", adminId);
  }

  const { data: orgs, error } = await query;
  if (error) {
    container.innerHTML = `<div class="card">&#9888;&#65039; Error loading organizations: ${esc(error.message)}</div>`;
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
      orgUsersHtml = `<div class="card">&#9888;&#65039; Error loading users: ${esc(uErr.message)}</div>`;
    } else {
      orgUsersHtml = `
        <div class="card" style="border-left:4px solid #1e3a8a;">
          <h3>&#10133; Create User in "${esc(selectedOrg.name)}"</h3>
          <p class="muted">Users sign in with <strong>User ID</strong> + <strong>Name or Email</strong> only (no password or email verification required). Linked to Administrator ID: <code>${esc(adminId || "")}</code></p><br>
          <div class="formgrid">
            <div class="field">
              <label>&#127380; User ID (Defined by Administrator)*</label>
              <input id="adm_u_loginId" placeholder="e.g. EMP01" />
            </div>
            <div class="field">
              <label>&#128100; Full Name*</label>
              <input id="adm_u_fullName" placeholder="e.g. Karthik Raja" />
            </div>
            <div class="field">
              <label>&#128231; Mail ID (Optional if Name is given)</label>
              <input id="adm_u_email" type="email" placeholder="e.g. karthik@company.com" />
            </div>
            <div class="field">
              <label>&#127970; Department</label>
              <input id="adm_u_dept" placeholder="e.g. Production, Quality" />
            </div>
          </div><br>
          <button type="button" class="primary" onclick="adminCreateOrgUser('${selectedOrg.id}')">&#128190; Add User to Organization</button>
        </div>

        <div class="card tablewrap">
          <h3>&#128101; Users in ${esc(selectedOrg.name)} (${(users || []).length})</h3>
          <table>
            <thead>
              <tr>
                <th>&#127380; User ID</th>
                <th>&#128100; Full Name</th>
                <th>&#128231; Mail ID</th>
                <th>&#127970; Department</th>
                <th>&#128197; Joined Date</th>
                <th>&#128279; Linked Admin ID</th>
                <th>&#128202; Status</th>
                <th>&#9889; Actions</th>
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
                    <td>${fmtShortDate(u.created_at)}</td>
                    <td><code style="font-size:0.75rem;">${esc((u.admin_id || selectedOrg.created_by || adminId || "").slice(0, 8))}...</code></td>
                    <td>${u.active ? '<span class="badge badge-green">&#128994; Active</span>' : '<span class="badge badge-red">&#128308; Inactive</span>'}</td>
                    <td>
                      <div class="row" style="gap:6px;flex-wrap:nowrap;">
                        <button type="button" class="primary" onclick="adminOpenUserWorkspace('${u.id}')">&#128640; Open User</button>
                        <button type="button" onclick="adminToggleUserStatus('${u.id}', ${!u.active})">${u.active ? "&#128683; Deactivate" : "&#9989; Activate"}</button>
                        <button type="button" style="background:#fee2e2;color:#b91c1c;border-color:#fca5a5;" onclick="adminDeleteOrgUser('${u.id}', '${esc(u.full_name || u.login_id)}')">&#128465;&#65039; Delete</button>
                      </div>
                    </td>
                  </tr>
                `).join("") || `<tr><td colspan="8">&#128237; No users added to this organization yet.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      `;
    }
  }

  container.innerHTML = `
    <h2>&#128737;&#65039; Administrator Console &mdash; Organizations &amp; Users</h2>

    <div class="card" style="border-left:4px solid #2563eb;">
      <h3>&#127970; Create New Organization</h3>
      <div class="formgrid">
        <div class="field">
          <label>&#127970; Organization / Company Name*</label>
          <input id="adm_orgName" placeholder="e.g. Sri Murugan Industries" />
        </div>
        <div class="field">
          <label>&#128273; Organization Code / Slug*</label>
          <input id="adm_orgSlug" placeholder="e.g. smi-tn" />
        </div>
      </div><br>
      <button type="button" class="primary" onclick="adminCreateOrganization()">&#10133; Create Organization</button>
    </div>

    <div class="card tablewrap">
      <h3>&#128203; My Created Organizations (${orgList.length})</h3>
      <table>
        <thead>
          <tr>
            <th>&#127970; Organization Name</th>
            <th>&#128273; Code / Slug</th>
            <th>&#128197; Created Date</th>
            <th>&#127380; Admin ID</th>
            <th>&#128202; Status</th>
            <th>&#9889; Select / Control</th>
          </tr>
        </thead>
        <tbody>
          ${
            orgList.map((o) => {
              const isSelected = o.id === window._selectedAdminOrgId;
              return `<tr style="${isSelected ? "background:#eff6ff;" : ""}">
                <td><strong>${esc(o.name)}</strong></td>
                <td><code>${esc(o.login_name)}</code></td>
                <td>${fmtShortDate(o.created_at)}</td>
                <td><code style="font-size:0.75rem;">${esc((o.created_by || adminId || "").slice(0, 8))}...</code></td>
                <td>${o.active ? '<span class="badge badge-green">&#128994; Active</span>' : '<span class="badge badge-red">&#128308; Inactive</span>'}</td>
                <td>
                  <div class="row" style="gap:6px;flex-wrap:nowrap;">
                    <button type="button" class="${isSelected ? "primary" : ""}" onclick="selectAdminOrganization('${o.id}')">
                      ${isSelected ? "&#128194; Managing" : "&#128101; Users"}
                    </button>
                    <button type="button" onclick="adminToggleOrganization('${o.id}', ${!o.active})">
                      ${o.active ? "Deactivate" : "Activate"}
                    </button>
                    <button type="button" style="background:#fee2e2;color:#b91c1c;border-color:#fca5a5;" onclick="adminDeleteOrganization('${o.id}', '${esc(o.name)}')">
                      &#128465;&#65039; Delete
                    </button>
                  </div>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="6">&#128237; No organizations created yet. Create your first organization above.</td></tr>`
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
    toast("Organization Name and Code/Slug are required");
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
    toast("Error: " + error.message);
    return;
  }

  window._selectedAdminOrgId = data.id;
  toast("Organization created: " + name);
  renderAdminConsole();
}

async function adminToggleOrganization(orgId, makeActive) {
  const { error } = await db.from("organizations").update({ active: makeActive }).eq("id", orgId);
  if (error) { toast("Error: " + error.message); return; }
  toast(makeActive ? "Organization activated" : "Organization deactivated");
  renderAdminConsole();
}

async function adminDeleteOrganization(orgId, orgName) {
  if (!confirm("Permanently delete organization " + orgName + " and all its test users and activities?")) {
    return;
  }

  await db.from("activity_history").delete().eq("organization_id", orgId);
  await db.from("activity_clarifications").delete().eq("organization_id", orgId);
  await db.from("activities").delete().eq("organization_id", orgId);
  await db.from("activity_types").delete().eq("organization_id", orgId);
  await db.from("profiles").delete().eq("organization_id", orgId);

  const { data, error } = await db
    .from("organizations")
    .delete()
    .eq("id", orgId)
    .select();

  if (error) {
    toast("Cannot delete organization: " + error.message);
    return;
  }

  if (!data || data.length === 0) {
    toast("Delete blocked by database policy. Run the DELETE RLS SQL for organizations in Supabase.");
    return;
  }

  if (window._selectedAdminOrgId === orgId) {
    window._selectedAdminOrgId = null;
  }

  toast("Organization deleted: " + orgName);
  renderAdminConsole();
}

async function adminCreateOrgUser(orgId) {
  const loginId = (el("adm_u_loginId")?.value || "").trim();
  const fullName = (el("adm_u_fullName")?.value || "").trim();
  const email = (el("adm_u_email")?.value || "").trim().toLowerCase();
  const department = (el("adm_u_dept")?.value || "").trim();
  const adminId = window.adminProfile?.id || currentUser?.id;

  if (!loginId || (!fullName && !email)) {
    toast("User ID and either Full Name or Mail ID are required");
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
    toast("Error: " + error.message);
    return;
  }

  toast("User created: " + payload.full_name + " (" + loginId + ")");
  renderAdminConsole();
}

async function adminOpenUserWorkspace(userId) {
  const { data: userProf, error } = await db
    .from("profiles")
    .select("*, organizations(*)")
    .eq("id", userId)
    .single();

  if (error || !userProf) {
    toast("Unable to load user workspace");
    return;
  }

  sessionStorage.setItem("sp_admin_viewing_user", JSON.stringify(userProf));
  await enterUserWorkspace(userProf, true);
}

async function adminToggleUserStatus(userId, makeActive) {
  const { error } = await db.from("profiles").update({ active: makeActive }).eq("id", userId);
  if (error) { toast("Error: " + error.message); return; }
  toast(makeActive ? "User activated" : "User deactivated");
  renderAdminConsole();
}

async function adminDeleteOrgUser(userId, label) {
  if (!confirm("Remove user " + label + " from this organization?")) return;

  const { data, error } = await db
    .from("profiles")
    .delete()
    .eq("id", userId)
    .select();

  if (error) {
    toast("Cannot delete (user has linked activities): " + error.message);
    return;
  }

  if (!data || data.length === 0) {
    toast("Delete blocked by database policy. Run the DELETE RLS SQL in Supabase.");
    return;
  }

  toast("User permanently removed");
  renderAdminConsole();
}
