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

  let orgDetailsHtml = "";
  if (selectedOrg) {
    const [{ data: users, error: uErr }, { data: depts }, { data: activityTypes, error: activityTypesError }] = await Promise.all([
      db.from("profiles").select("*").eq("organization_id", selectedOrg.id).order("created_at", { ascending: true }),
      db.from("departments").select("*").eq("organization_id", selectedOrg.id).order("name", { ascending: true }),
      db.from("activity_types").select("id,name,description,active").eq("organization_id", selectedOrg.id).order("name")
    ]);

    const deptList = depts || [];
    const activeDepts = deptList.filter((d) => d.active);

    const deptDropdownHtml = activeDepts.length > 0
      ? `<select id="adm_u_dept">
           <option value="">-- Select Department --</option>
           ${activeDepts.map((d) => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join("")}
         </select>`
      : `<input id="adm_u_dept" placeholder="Add departments in Department Master first" />`;

    const activityTypeMasterHtml = `
      <div class="card" id="activityTypeMaster" style="border-left:4px solid #7c3aed;">
        <h3>&#128203; Activity Type Master — "${esc(selectedOrg.name)}"</h3>
        <p class="muted">Create and maintain activity types here. Active types appear in both Own Activity and Assign Work forms. Select the organization above before adding types.</p>
        ${activityTypesError ? `<p class="danger">Unable to load activity types: ${esc(activityTypesError.message)}</p>` : ""}
        <div class="formgrid">
          <div class="field"><label>Activity Type Name*</label><input id="adm_typeName" maxlength="100" placeholder="e.g. Quality, Maintenance, EOHS" /></div>
          <div class="field"><label>Description</label><input id="adm_typeDesc" maxlength="250" placeholder="Optional description" /></div>
        </div><br>
        <button type="button" class="primary" onclick="adminCreateActivityType('${selectedOrg.id}')">Add Activity Type</button>
        <button type="button" onclick="renderAdminConsole()">Refresh Types</button>
        <div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>Activity Type</th><th>Description</th><th>Status</th><th>Action</th></tr></thead><tbody>
          ${(activityTypes || []).map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.description || "-")}</td><td>${t.active ? "Active" : "Inactive"}</td><td><button type="button" onclick="adminToggleActivityType('${t.id}',${!t.active})">${t.active ? "Deactivate" : "Activate"}</button></td></tr>`).join("") || '<tr><td colspan="4">No activity types created yet.</td></tr>'}
        </tbody></table></div>
      </div>`;

    if (uErr) {
      orgDetailsHtml = activityTypeMasterHtml + `<div class="card">&#9888;&#65039; Error loading users: ${esc(uErr.message)}</div>`;
    } else {
      orgDetailsHtml = activityTypeMasterHtml + `
        <div class="card" style="border-left:4px solid #0d9488;">
          <h3>&#127981; Department Master &mdash; "${esc(selectedOrg.name)}"</h3>
          <p class="muted">Create departments separately for <strong>${esc(selectedOrg.name)}</strong>. They will appear as a dropdown list when adding users or creating activities.</p><br>
          <div class="formgrid">
            <div class="field">
              <label>&#127981; Department Name*</label>
              <input id="adm_newDeptName" placeholder="e.g. Production, Quality, Maintenance" />
            </div>
          </div><br>
          <button type="button" class="primary" onclick="adminCreateDepartment('${selectedOrg.id}')">&#10133; Add Department</button>

          <div style="margin-top:14px;display:flex;flex-wrap:wrap;gap:8px;">
            ${
              deptList.map((d) => `
                <span style="display:inline-flex;align-items:center;gap:6px;background:#f1f5f9;border:1px solid #cbd5e1;padding:5px 10px;border-radius:999px;font-size:0.85rem;">
                  <strong>${esc(d.name)}</strong>
                  <button type="button" onclick="adminDeleteDepartment('${d.id}', '${esc(d.name)}')" style="border:none;background:transparent;color:#dc2626;padding:0 4px;cursor:pointer;font-weight:bold;" title="Remove Department">&#10005;</button>
                </span>
              `).join("") || `<span class="muted">No departments added for this organization yet.</span>`
            }
          </div>
        </div>

        <div class="card" style="border-left:4px solid #1e3a8a;">
          <h3>&#10133; Create User in "${esc(selectedOrg.name)}"</h3>
          <p class="muted">User ID, Full Name and Password are mandatory. Mail ID is optional. Users sign in using Company ID + User ID + Password.</p><br>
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
              <label>&#128273; Password*</label>
              <input id="adm_u_password" type="password" minlength="6" required autocomplete="new-password" placeholder="Set initial password (minimum 6 characters)" />
            </div>
            <div class="field">
              <label>&#128231; Mail ID (Optional)</label>
              <input id="adm_u_email" type="email" placeholder="e.g. karthik@company.com" />
            </div>
            <div class="field">
              <label>&#127981; Department</label>
              ${deptDropdownHtml}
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
                <th>&#127981; Department</th>
                <th>&#128197; Joined Date</th>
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
                    <td>${esc(u.email && !String(u.email).endsWith("@accounts.standardplanner.com") ? u.email : "Not provided")}</td>
                    <td>${esc(u.department || "-")}</td>
                    <td>${fmtShortDate(u.created_at)}</td>
                    <td>${u.active ? '<span class="badge badge-green">&#128994; Active</span>' : '<span class="badge badge-red">&#128308; Inactive</span>'}</td>
                    <td>
                      <div class="row" style="gap:6px;flex-wrap:nowrap;">
                        <button type="button" class="primary" onclick="adminOpenUserWorkspace('${u.id}')">&#128640; Open User</button>
                        <button type="button" onclick="adminToggleUserStatus('${u.id}', ${!u.active})">${u.active ? "&#128683; Deactivate" : "&#9989; Activate"}</button>
                        <button type="button" style="background:#fee2e2;color:#b91c1c;border-color:#fca5a5;" onclick="adminDeleteOrgUser('${u.id}', '${esc(u.full_name || u.login_id)}')">&#128465;&#65039; Delete</button>
                      </div>
                    </td>
                  </tr>
                `).join("") || `<tr><td colspan="7">&#128237; No users added to this organization yet.</td></tr>`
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
                <td>${o.active ? '<span class="badge badge-green">&#128994; Active</span>' : '<span class="badge badge-red">&#128308; Inactive</span>'}</td>
                <td>
                  <div class="row" style="gap:6px;flex-wrap:nowrap;">
                    <button type="button" class="${isSelected ? "primary" : ""}" onclick="selectAdminOrganization('${o.id}')">
                      ${isSelected ? "&#128194; Managing" : "&#128101; Manage"}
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
            }).join("") || `<tr><td colspan="5">&#128237; No organizations created yet. Create your first organization above.</td></tr>`
          }
        </tbody>
      </table>
    </div>

    ${orgDetailsHtml}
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

/**
 * Require the currently signed-in administrator to re-enter their password
 * before destructive operations. Passwords are verified by Supabase Auth;
 * this application never stores or compares a password locally.
 */
function adminConfirmPassword(actionLabel) {
  return new Promise((resolve) => {
    const adminProfile = window.adminProfile;
    if (!window.isAdminSession || !adminProfile || !["master", "organization_admin"].includes(String(adminProfile.role || "").toLowerCase())) {
      toast("An active administrator session is required for this operation.");
      resolve(false);
      return;
    }

    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.62);display:flex;align-items:center;justify-content:center;padding:16px;";
    overlay.innerHTML = `
      <div role="dialog" aria-modal="true" aria-labelledby="adminDeleteAuthTitle" style="background:#fff;color:#111827;width:min(420px,100%);padding:22px;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.3);">
        <h3 id="adminDeleteAuthTitle" style="margin:0 0 8px;">Administrator confirmation required</h3>
        <p style="margin:0 0 14px;color:#475569;">Enter your administrator password to ${esc(actionLabel)}. This is verified securely by Supabase.</p>
        <form>
          <label for="adminDeleteConfirmPassword" style="display:block;margin-bottom:6px;font-weight:600;">Administrator Password*</label>
          <input id="adminDeleteConfirmPassword" type="password" required autocomplete="current-password" style="width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px;" />
          <p class="admin-delete-auth-error" role="alert" style="display:none;color:#b91c1c;margin:9px 0 0;"></p>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px;">
            <button type="button" class="admin-delete-auth-cancel">Cancel</button>
            <button type="submit" class="primary admin-delete-auth-submit">Verify &amp; Continue</button>
          </div>
        </form>
      </div>`;

    const close = (result) => {
      overlay.remove();
      resolve(result);
    };
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close(false);
    });
    overlay.querySelector(".admin-delete-auth-cancel").addEventListener("click", () => close(false));
    overlay.querySelector("form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const input = overlay.querySelector("#adminDeleteConfirmPassword");
      const errorEl = overlay.querySelector(".admin-delete-auth-error");
      const submit = overlay.querySelector(".admin-delete-auth-submit");
      const password = input.value;
      if (!password) {
        errorEl.textContent = "Administrator password is required.";
        errorEl.style.display = "block";
        return;
      }
      submit.disabled = true;
      submit.textContent = "Verifying...";
      errorEl.style.display = "none";
      try {
        const { data: sessionData, error: sessionError } = await db.auth.getUser();
        const signedInAdmin = sessionData?.user;
        if (sessionError || !signedInAdmin || signedInAdmin.id !== adminProfile.id || !signedInAdmin.email) {
          throw new Error("Administrator session could not be verified. Sign in again as Administrator.");
        }
        const { data: verified, error: verifyError } = await db.auth.signInWithPassword({
          email: signedInAdmin.email,
          password
        });
        if (verifyError || !verified?.user || verified.user.id !== signedInAdmin.id) {
          throw new Error("Incorrect administrator password.");
        }
        close(true);
      } catch (error) {
        errorEl.textContent = error.message || "Password verification failed.";
        errorEl.style.display = "block";
        input.value = "";
        input.focus();
        submit.disabled = false;
        submit.textContent = "Verify & Continue";
      }
    });
    document.body.appendChild(overlay);
    overlay.querySelector("#adminDeleteConfirmPassword").focus();
  });
}

async function adminDeleteOrganization(orgId, orgName) {
  if (!confirm("Permanently delete organization " + orgName + " and all its users, departments, and activities? This cannot be undone.")) {
    return;
  }
  if (!(await adminConfirmPassword("permanently delete organization " + orgName))) return;

  await db.from("activity_history").delete().eq("organization_id", orgId);
  await db.from("activity_clarifications").delete().eq("organization_id", orgId);
  await db.from("activities").delete().eq("organization_id", orgId);
  await db.from("activity_types").delete().eq("organization_id", orgId);
  await db.from("departments").delete().eq("organization_id", orgId);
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

async function adminCreateDepartment(orgId) {
  const name = (el("adm_newDeptName")?.value || "").trim();
  const adminId = window.adminProfile?.id || currentUser?.id;
  if (!name) {
    toast("Please enter a Department Name");
    return;
  }

  const { error } = await db.from("departments").insert({
    organization_id: orgId,
    name,
    active: true,
    created_by: adminId
  });

  if (error) {
    toast("Error: " + error.message);
    return;
  }

  toast("Department added: " + name);
  renderAdminConsole();
}

async function adminDeleteDepartment(deptId, name) {
  if (!confirm("Remove department " + name + " from this organization?")) return;
  const { error } = await db.from("departments").delete().eq("id", deptId);
  if (error) {
    toast("Error: " + error.message);
    return;
  }
  toast("Department removed: " + name);
  renderAdminConsole();
}

async function adminCreateOrgUser(orgId) {
  const loginId = (el("adm_u_loginId")?.value || "").trim().toLowerCase().replace(/\s+/g, "");
  const fullName = (el("adm_u_fullName")?.value || "").trim();
  const password = el("adm_u_password")?.value || "";
  const email = (el("adm_u_email")?.value || "").trim().toLowerCase();
  const department = (el("adm_u_dept")?.value || "").trim();
  if (!loginId || !fullName || !password) {
    toast("User ID, User Name and Password are mandatory."); return;
  }
  if (password.length < 6) { toast("Password must contain at least 6 characters."); return; }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast("Enter a valid Mail ID or leave it blank."); return; }
  const button = document.querySelector(`button[onclick="adminCreateOrgUser('${orgId}')"]`);
  if (button) { button.disabled = true; button.textContent = "Creating..."; }
  try {
    const { data, error } = await db.functions.invoke("create-org-user", {
      body: { organization_id: orgId, login_id: loginId, full_name: fullName,
        password, email: email || null, department, role: "employee" }
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "User creation failed");
    toast(`User created: ${fullName} (${loginId})`);
    renderAdminConsole();
  } catch (err) {
    toast("User creation failed: " + (err.message || String(err)));
  } finally {
    if (button) { button.disabled = false; button.textContent = "Add User to Organization"; }
  }
}

async function adminCreateActivityType(orgId) {
  const name = (el("adm_typeName")?.value || "").trim();
  const description = (el("adm_typeDesc")?.value || "").trim();
  const role = String(window.adminProfile?.role || "").toLowerCase();
  if (!orgId || orgId !== window._selectedAdminOrgId) { toast("Select the organization before creating an Activity Type."); return; }
  if (!["master", "organization_admin"].includes(role)) { toast("Only Master / Organization Admin can create Activity Types."); return; }
  if (!name) { toast("Activity Type Name is required."); return; }
  const { data: duplicate, error: duplicateError } = await db.from("activity_types").select("id")
    .eq("organization_id", orgId).ilike("name", name).limit(1);
  if (duplicateError) { toast("Unable to check Activity Type: " + duplicateError.message); return; }
  if (duplicate?.length) { toast("This Activity Type already exists in the selected organization."); return; }
  const { error } = await db.from("activity_types").insert({
    organization_id: orgId, name, description, active: true,
    created_by: window.adminProfile?.id || currentUser?.id
  });
  if (error) { toast("Unable to create Activity Type: " + error.message); return; }
  toast("Activity Type created: " + name);
  renderAdminConsole();
}

async function adminToggleActivityType(id, active) {
  const { error } = await db.from("activity_types").update({ active })
    .eq("id", id).eq("organization_id", window._selectedAdminOrgId);
  if (error) { toast("Unable to update Activity Type: " + error.message); return; }
  toast(active ? "Activity Type activated" : "Activity Type deactivated");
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
  if (!confirm("Permanently delete user " + label + " from this organization? This cannot be undone.")) return;
  if (!(await adminConfirmPassword("permanently delete user " + label))) return;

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
