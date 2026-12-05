window._selectedAdminOrgId = null;

async function renderAdminConsole() {
  const [{ data: orgs, error: orgErr }, { data: allProfiles }] = await Promise.all([
    db.from("organizations").select("*").order("created_at", { ascending: false }),
    db.from("profiles").select("*")
  ]);

  if (orgErr) {
    el("adminConsole").innerHTML = `<div class="card">⚠️ ${esc(orgErr.message)}</div>`;
    return;
  }

  const orgList = orgs || [];
  const profileMap = Object.fromEntries((allProfiles || []).map((p) => [p.id, p]));

  if (!window._selectedAdminOrgId && orgList.length > 0) {
    window._selectedAdminOrgId = orgList[0].id;
  }
  const selectedOrg = orgList.find((o) => o.id === window._selectedAdminOrgId) || null;
  const orgUsers = selectedOrg
    ? (allProfiles || []).filter((p) => p.organization_id === selectedOrg.id)
    : [];

  el("adminConsole").innerHTML = `
    <h2>🛡️ Administrator Console — Organizations &amp; Users</h2>

    <!-- 1. CREATE ORGANIZATION -->
    <div class="card">
      <h3>➕ Create Organization</h3>
      <div class="formgrid">
        <div class="field">
          <label>🏢 Organization Name *</label>
          <input id="admOrgName" placeholder="e.g. Precision Manufacturing Ltd" />
        </div>
        <div class="field">
          <label>🔑 Organization Code / Slug *</label>
          <input id="admOrgCode" placeholder="e.g. precision-mfg" />
        </div>
      </div><br>
      <button class="primary" onclick="adminCreateOrganization()">💾 Create Organization</button>
    </div>

    <!-- 2. CREATED ORGANIZATIONS & ADMINISTRATOR LIST -->
    <div class="card tablewrap">
      <div class="table-toolbar">
        <h3 style="margin:0;">🏢 Created Organizations &amp; Admin List</h3>
        <input id="orgSearch" placeholder="🔍 Search organizations..." oninput="filterDynamicTable('orgSearch','orgTableBody')" />
      </div>
      <table id="orgTable">
        <thead>
          <tr>
            <th onclick="sortDynamicTable('orgTable',0)">🏢 Organization</th>
            <th onclick="sortDynamicTable('orgTable',1)">🔑 Code</th>
            <th onclick="sortDynamicTable('orgTable',2)">🛡️ Created By Admin</th>
            <th onclick="sortDynamicTable('orgTable',3)">👥 Users</th>
            <th onclick="sortDynamicTable('orgTable',4)">📊 Status</th>
            <th>⚡ Manage</th>
          </tr>
        </thead>
        <tbody id="orgTableBody">
          ${orgList.map((o) => {
            const creator = profileMap[o.created_by];
            const userCount = (allProfiles || []).filter((p) => p.organization_id === o.id).length;
            const isSelected = o.id === window._selectedAdminOrgId;
            return `<tr style="${isSelected ? "background:#eff6ff;" : ""}">
              <td><strong>${esc(o.name)}</strong></td>
              <td><code>${esc(o.login_name)}</code></td>
              <td>${esc(creator?.full_name || creator?.email || "Administrator")}</td>
              <td>${userCount}</td>
              <td>${o.active ? "🟢 Active" : "🔴 Inactive"}</td>
              <td>
                <button class="${isSelected ? "primary" : ""}" onclick="selectAdminOrg('${o.id}')">👥 Manage Users</button>
                <button onclick="adminToggleOrg('${o.id}', ${!o.active})">${o.active ? "Deactivate" : "Activate"}</button>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="6">No organizations created yet.</td></tr>`}
        </tbody>
      </table>
    </div>

    <!-- 3. ORGANIZATION USER LIST & PASSWORDLESS USER CREATION (REQ 1 & 3) -->
    ${selectedOrg ? `
      <div class="card">
        <h3>👥 Users in "${esc(selectedOrg.name)}" (Linked to Admin ID: ${esc(currentProfile.full_name || "Administrator")})</h3>
        <p class="muted" style="margin-bottom:12px;">Create users with a unique <strong>User ID</strong> and <strong>Name / Mail ID</strong>. Users log in directly without passwords or email verification.</p>
        <div class="formgrid">
          <div class="field">
            <label>🆔 User ID (Defined by Admin) *</label>
            <input id="newU_loginId" placeholder="e.g. EMP101" />
          </div>
          <div class="field">
            <label>👤 User Full Name *</label>
            <input id="newU_fullName" placeholder="e.g. Karthik Raja" />
          </div>
          <div class="field">
            <label>📧 Mail ID (Optional if Name entered)</label>
            <input id="newU_email" type="email" placeholder="e.g. karthik@company.com" />
          </div>
          <div class="field">
            <label>🏢 Department</label>
            <input id="newU_dept" placeholder="e.g. Production, Quality" />
          </div>
        </div><br>
        <button class="primary" onclick="adminCreateOrgUser('${selectedOrg.id}')">➕ Add User to ${esc(selectedOrg.name)}</button>
      </div>

      <div class="card tablewrap">
        <div class="table-toolbar">
          <h3 style="margin:0;">📋 Active User Directory — ${esc(selectedOrg.name)}</h3>
          <input id="usrSearch" placeholder="🔍 Search users..." oninput="filterDynamicTable('usrSearch','usrTableBody')" />
        </div>
        <table id="usrTable">
          <thead>
            <tr>
              <th onclick="sortDynamicTable('usrTable',0)">🆔 User ID</th>
              <th onclick="sortDynamicTable('usrTable',1)">👤 User Name</th>
              <th onclick="sortDynamicTable('usrTable',2)">📧 Mail ID</th>
              <th onclick="sortDynamicTable('usrTable',3)">🏢 Department</th>
              <th onclick="sortDynamicTable('usrTable',4)">📊 Status</th>
              <th>⚡ Controls</th>
            </tr>
          </thead>
          <tbody id="usrTableBody">
            ${orgUsers.map((u) => `
              <tr>
                <td><code><strong>${esc(u.login_id)}</strong></code></td>
                <td>${esc(u.full_name || "-")}</td>
                <td>${esc(u.email || "-")}</td>
                <td>${esc(u.department || "-")}</td>
                <td>${u.active ? "🟢 Active" : "🔴 Inactive"}</td>
                <td>
                  <button class="primary" onclick='adminImpersonateUser(${JSON.stringify(u).replace(/'/g, "&#39;")})'>👁️ Open User View</button>
                  <button onclick="adminToggleUser('${u.id}', ${!u.active})">${u.active ? "🚫 Disable" : "✅ Enable"}</button>
                  <button class="danger" onclick="adminDeleteUser('${u.id}', '${esc(u.full_name || u.login_id)}')">🗑️ Delete</button>
                </td>
              </tr>
            `).join("") || `<tr><td colspan="6">No users added to this organization yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    ` : ""}
  `;
}

function selectAdminOrg(orgId) {
  window._selectedAdminOrgId = orgId;
  renderAdminConsole();
}

async function adminCreateOrganization() {
  const name = el("admOrgName").value.trim();
  const rawCode = el("admOrgCode").value.trim();
  if (!name || !rawCode) {
    toast("⚠️ Organization Name and Code are required");
    return;
  }
  const login_name = rawCode.toLowerCase().replace(/\s+/g, "-");
  const { data, error } = await db.from("organizations").insert({
    name,
    login_name,
    default_user_organization_name: name,
    active: true,
    created_by: currentUser.id
  }).select().single();

  if (error) {
    toast("⚠️ " + error.message);
    return;
  }
  window._selectedAdminOrgId = data.id;
  toast("✅ Organization created!");
  renderAdminConsole();
}

async function adminToggleOrg(orgId, active) {
  const { error } = await db.from("organizations").update({ active }).eq("id", orgId);
  if (error) toast("⚠️ " + error.message);
  else {
    toast(active ? "✅ Organization activated" : "🚫 Organization deactivated");
    renderAdminConsole();
  }
}

async function adminCreateOrgUser(orgId) {
  const login_id = el("newU_loginId").value.trim();
  const full_name = el("newU_fullName").value.trim();
  const email = el("newU_email").value.trim().toLowerCase();
  const department = el("newU_dept").value.trim();

  if (!login_id || (!full_name && !email)) {
    toast("⚠️ User ID and either Full Name or Mail ID are required");
    return;
  }

  const { error } = await db.from("profiles").insert({
    organization_id: orgId,
    login_id,
    full_name: full_name || email.split("@")[0],
    email: email || `${login_id.toLowerCase()}@local.planner`,
    department,
    role: "employee",
    active: true
  });

  if (error) {
    toast("⚠️ " + error.message);
    return;
  }
  toast(`✅ User [${login_id}] created!`);
  renderAdminConsole();
}

async function adminToggleUser(userId, active) {
  const { error } = await db.from("profiles").update({ active }).eq("id", userId);
  if (error) toast("⚠️ " + error.message);
  else {
    toast(active ? "✅ User enabled" : "🚫 User disabled");
    renderAdminConsole();
  }
}

async function adminDeleteUser(userId, label) {
  if (!confirm(`Delete user "${label}"?`)) return;
  const { error } = await db.from("profiles").delete().eq("id", userId);
  if (error) toast("⚠️ " + error.message);
  else {
    toast("🗑️ User deleted");
    renderAdminConsole();
  }
}

async function adminImpersonateUser(userProfile) {
  sessionStorage.setItem("planner_user_session", JSON.stringify(userProfile));
  sessionStorage.setItem("planner_admin_impersonating", "1");
  await loadUserWorkspace(userProfile, true);
}
