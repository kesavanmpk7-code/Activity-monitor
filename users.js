async function renderUsers() {
  if (!currentProfile?.organization_id) {
    el("users").innerHTML = `<h2>👥 User Management</h2><div class="card"><p class="muted">⚠️ Please create or select an organization in <b>⚙️ Master Settings</b> first using <b>Switch View</b>.</p></div>`;
    return;
  }

  const { data: org } = await db
    .from("organizations")
    .select("id,name,login_name,default_user_organization_name")
    .eq("id", currentProfile.organization_id)
    .single();

  const { data, error } = await db
    .from("profiles")
    .select("id,full_name,email,login_id,role,department,active,organization_id")
    .eq("organization_id", currentProfile.organization_id)
    .order("full_name");

  if (error) {
    el("users").innerHTML = `<div class="card">⚠️ ${esc(error.message)}</div>`;
    return;
  }

  const admin = ["master", "organization_admin"].includes(currentProfile.role);

  const createUserForm = admin
    ? `<div class="card">
        <h3>➕ Create New User (${esc(org?.name || "")})</h3>
        <p class="muted">Users created here are automatically linked to <b>${esc(org?.name || "")}</b> (Company Login: <code>${esc(org?.login_name || "")}</code>).</p><br>
        <div class="formgrid">
          <div class="field"><label>👤 Full Name*</label><input id="u_fullName" placeholder="e.g. Ravi Kumar"></div>
          <div class="field"><label>🆔 User Login ID*</label><input id="u_loginId" placeholder="e.g. ravi01"></div>
          <div class="field"><label>📧 Email Address*</label><input id="u_email" type="email" placeholder="e.g. ravi@company.com"></div>
          <div class="field"><label>🔑 Password* (min 8 chars)</label><input id="u_password" type="password" placeholder="Set initial password"></div>
          <div class="field"><label>🏢 Department</label><input id="u_dept" placeholder="e.g. Production, Quality"></div>
          <div class="field"><label>🛡️ Role</label>
            <select id="u_role">
              <option value="employee" selected>👷 Employee</option>
              <option value="manager">👔 Manager</option>
              <option value="organization_admin">👑 Organization Admin</option>
            </select>
          </div>
        </div><br>
        <button class="primary" onclick="createOrgUser()">💾 Create User</button>
      </div>`
    : "";

  el("users").innerHTML = `<h2>👥 User Management</h2>
  <div class="card">
    <b>🏢 Organization:</b> ${esc(org?.name || "")} &nbsp;|&nbsp; <b>🔑 Company Login Name:</b> <code>${esc(org?.login_name || "")}</code>
  </div>
  ${createUserForm}
  <div class="card tablewrap">
    <h3>📋 Organization Users</h3>
    <table>
      <thead><tr>
        <th>👤 Name</th>
        <th>🆔 User ID</th>
        <th>📧 Email</th>
        <th>🏢 Department</th>
        <th>🛡️ Role</th>
        <th>📊 Status</th>
        ${admin ? "<th>⚙️ Actions</th>" : ""}
      </tr></thead>
      <tbody>${
        (data || [])
          .map(
            (u) => `<tr>
              <td><strong>${esc(u.full_name || "-")}</strong></td>
              <td><code>${esc(u.login_id || "-")}</code></td>
              <td>${esc(u.email || "-")}</td>
              <td>${esc(u.department || "-")}</td>
              <td>${esc(u.role)}</td>
              <td>${u.active ? "🟢 Active" : "🔴 Inactive"}</td>
              ${
                admin
                  ? `<td>${
                      u.id === currentUser.id
                        ? "🙋 Current user"
                        : `<select onchange="changeOrgRole('${u.id}',this.value)" style="width:auto;margin-right:6px;">
                            <option value="employee" ${u.role === "employee" ? "selected" : ""}>Employee</option>
                            <option value="manager" ${u.role === "manager" ? "selected" : ""}>Manager</option>
                            <option value="organization_admin" ${u.role === "organization_admin" ? "selected" : ""}>Organization Admin</option>
                          </select>
                          <button onclick="toggleUserActive('${u.id}',${!u.active})">${u.active ? "🚫 Deactivate" : "✅ Activate"}</button>`
                    }</td>`
                  : ""
              }
            </tr>`
          )
          .join("") || `<tr><td colspan="${admin ? 7 : 6}">📭 No users in this organization yet.</td></tr>`
      }</tbody>
    </table>
  </div>`;
}

async function createOrgUser() {
  if (!["master", "organization_admin"].includes(currentProfile.role)) {
    toast("⛔ Only Master or Organization Admin can create users");
    return;
  }
  if (!currentProfile?.organization_id) {
    toast("⚠️ Select an organization first");
    return;
  }

  const fullName = el("u_fullName").value.trim();
  const loginId = el("u_loginId").value.trim().toLowerCase().replace(/\s+/g, "");
  const email = el("u_email").value.trim().toLowerCase();
  const password = el("u_password").value;
  const department = el("u_dept").value.trim();
  const role = el("u_role").value;

  if (!fullName || !loginId || !email || !password) {
    toast("⚠️ Full Name, User Login ID, Email, and Password are required");
    return;
  }
  if (password.length < 8) {
    toast("⚠️ Password must be at least 8 characters");
    return;
  }

  // Secondary non-persistent client so creating a user does NOT log out the admin
  const tempClient = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });

  const { data, error } = await tempClient.auth.signUp({
    email,
    password,
    options: {
      data: {
        organization_id: currentProfile.organization_id,
        full_name: fullName,
        login_id: loginId,
        department,
        role
      }
    }
  });

  if (error) {
    toast("⚠️ " + error.message);
    return;
  }

  // Ensure profile fields are synced even if user already existed
  if (data?.user?.id) {
    await db
      .from("profiles")
      .update({
        organization_id: currentProfile.organization_id,
        full_name: fullName,
        login_id: loginId,
        department,
        role,
        active: true
      })
      .eq("id", data.user.id);
  }

  toast(`✅ User "${fullName}" (${loginId}) created!`);
  renderUsers();
}

async function changeOrgRole(id, role) {
  const { error } = await db
    .from("profiles")
    .update({ role })
    .eq("id", id)
    .eq("organization_id", currentProfile.organization_id);
  if (error) toast("⚠️ " + error.message);
  else {
    toast("✅ Role updated");
    renderUsers();
  }
}

async function toggleUserActive(id, makeActive) {
  const { error } = await db
    .from("profiles")
    .update({ active: makeActive })
    .eq("id", id)
    .eq("organization_id", currentProfile.organization_id);
  if (error) toast("⚠️ " + error.message);
  else {
    toast(makeActive ? "✅ User activated" : "🚫 User deactivated");
    renderUsers();
  }
}
