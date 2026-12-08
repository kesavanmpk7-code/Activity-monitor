async function renderUsers() {
  if (!currentProfile?.organization_id) {
    el("users").innerHTML = `<h2>ðŸ‘¥ Organization Users</h2><div class="card"><p class="muted">âš ï¸ Please select an organization first.</p></div>`;
    return;
  }

  const [{ data: org }, { data, error }] = await Promise.all([
    db.from("organizations")
      .select("id,name,login_name,created_by")
      .eq("id", currentProfile.organization_id)
      .single(),
    db.from("profiles")
      .select("id,full_name,email,login_id,role,department,active,organization_id,admin_id")
      .eq("organization_id", currentProfile.organization_id)
      .order("full_name")
  ]);

  if (error) {
    el("users").innerHTML = `<div class="card">âš ï¸ ${esc(error.message)}</div>`;
    return;
  }

  const canAdmin = ["master", "organization_admin"].includes(currentProfile.role);

  const createUserForm = canAdmin
    ? `<div class="card">
        <h3>âž• Add User to ${esc(org?.name || "")}</h3>
        <p class="muted">Users sign in with their registered email and temporary password. A secure password-reset process should be configured before production use.</p><br>
        <div class="formgrid">
          <div class="field"><label>ðŸ†” User ID (Defined by Admin)*</label><input id="u_loginId" placeholder="e.g. EMP01 or ravi01"></div>
          <div class="field"><label>ðŸ‘¤ Full Name*</label><input id="u_fullName" placeholder="e.g. Ravi Kumar"></div>
          <div class="field"><label>ðŸ“§ Email ID*</label><input id="u_email" type="email" placeholder="e.g. ravi@company.com"></div>
          <div class="field"><label>ðŸ¢ Department</label><input id="u_dept" placeholder="e.g. Production, Quality"></div>
          <div class="field"><label>ðŸ›¡ï¸ Role</label>
            <select id="u_role">
              <option value="employee" selected>ðŸ‘· Employee</option>
              <option value="manager">ðŸ‘” Manager</option>
              <option value="organization_admin">ðŸ‘‘ Organization Admin</option>
            </select>
          </div>
        </div><br>
        <button class="primary" onclick="createOrgUser()">ðŸ’¾ Create User</button>
      </div>`
    : "";

  el("users").innerHTML = `<h2>ðŸ‘¥ Organization Users</h2>
    <div class="card">
      <b>ðŸ¢ Organization:</b> ${esc(org?.name || "")} &nbsp;|&nbsp; <b>ðŸ”‘ Company Login Name:</b> <code>${esc(org?.login_name || "")}</code>
    </div>
    ${createUserForm}
    <div class="card tablewrap">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <h3 style="margin:0;">ðŸ“‹ Active & Inactive Users</h3>
        <input type="text" placeholder="ðŸ” Search user ID, name, department..." oninput="filterDynamicTable('orgUsersTable', this.value)" style="max-width:300px;">
      </div>
      <table id="orgUsersTable">
        <thead>
          <tr>
            <th onclick="sortDynamicTable('orgUsersTable',0)" style="cursor:pointer;">ðŸ†” User ID â‡…</th>
            <th onclick="sortDynamicTable('orgUsersTable',1)" style="cursor:pointer;">ðŸ‘¤ Name â‡…</th>
            <th onclick="sortDynamicTable('orgUsersTable',2)" style="cursor:pointer;">ðŸ“§ Email â‡…</th>
            <th onclick="sortDynamicTable('orgUsersTable',3)" style="cursor:pointer;">ðŸ¢ Department â‡…</th>
            <th onclick="sortDynamicTable('orgUsersTable',4)" style="cursor:pointer;">ðŸ›¡ï¸ Role â‡…</th>
            <th>ðŸ“Š Status</th>
            ${canAdmin ? "<th>âš™ï¸ Actions</th>" : ""}
          </tr>
        </thead>
        <tbody>${
          (data || [])
            .map(
              (u) => `<tr>
                <td><code><strong>${esc(u.login_id || "-")}</strong></code></td>
                <td>${esc(u.full_name || "-")}</td>
                <td>${esc(u.email || "-")}</td>
                <td>${esc(u.department || "-")}</td>
                <td>${esc(u.role)}</td>
                <td>${u.active ? "ðŸŸ¢ Active" : "ðŸ”´ Inactive"}</td>
                ${
                  canAdmin
                    ? `<td>${
                        u.id === currentUser.id
                          ? "ðŸ™‹ Current user"
                          : `<div class="row" style="gap:4px;">
                              <select onchange="changeOrgRole('${u.id}',this.value)" style="width:auto;">
                                <option value="employee" ${u.role === "employee" ? "selected" : ""}>Employee</option>
                                <option value="manager" ${u.role === "manager" ? "selected" : ""}>Manager</option>
                                <option value="organization_admin" ${u.role === "organization_admin" ? "selected" : ""}>Org Admin</option>
                              </select>
                              <button onclick="toggleUserActive('${u.id}',${!u.active})">${u.active ? "ðŸš« Deactivate" : "âœ… Activate"}</button>
                            </div>`
                      }</td>`
                    : ""
                }
              </tr>`
            )
            .join("") || `<tr><td colspan="${canAdmin ? 7 : 6}">ðŸ“­ No users created in this organization yet.</td></tr>`
        }</tbody>
      </table>
    </div>`;
}

async function createOrgUser() {
  if (!["master", "organization_admin"].includes(String(currentProfile?.role || "").toLowerCase())) {
    toast("Only an authorized administrator can create users"); return;
  }
  if (!currentProfile?.organization_id) { toast("Organization context is missing"); return; }
  const loginId = (el("u_loginId")?.value || "").trim().toLowerCase().replace(/\s+/g, "");
  const fullName = (el("u_fullName")?.value || "").trim();
  const email = (el("u_email")?.value || "").trim().toLowerCase();
  const department = (el("u_dept")?.value || "").trim();
  const role = el("u_role")?.value || "employee";
  if (!loginId || !fullName || !email) {
    toast("User ID, Full Name and Email are required to create a secure login"); return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast("Enter a valid email address"); return; }
  if (!["employee", "manager", "organization_admin"].includes(role)) { toast("Invalid role"); return; }
  const { data, error } = await db.functions.invoke("create-org-user", {
    body: { organization_id: currentProfile.organization_id, login_id: loginId,
      full_name: fullName, email, department, role }
  });
  if (error) { toast("User creation failed: " + error.message); return; }
  if (!data?.success) { toast(data?.error || "User creation failed"); return; }
  const temp = data.temporary_password || "";
  alert(`User created successfully.\n\nLogin email: ${email}\nTemporary password: ${temp}\n\nShare this password securely. Configure a password-change/reset workflow before production rollout.`);
  toast("User account created");
  await renderUsers();
}

async function changeOrgRole(id, role) {
  const { error } = await db
    .from("profiles")
    .update({ role })
    .eq("id", id)
    .eq("organization_id", currentProfile.organization_id);
  if (error) toast("âš ï¸ " + error.message);
  else {
    toast("âœ… Role updated");
    renderUsers();
  }
}

async function toggleUserActive(id, makeActive) {
  const { error } = await db
    .from("profiles")
    .update({ active: makeActive })
    .eq("id", id)
    .eq("organization_id", currentProfile.organization_id);
  if (error) toast("âš ï¸ " + error.message);
  else {
    toast(makeActive ? "âœ… User activated" : "ðŸš« User deactivated");
    renderUsers();
  }
}
