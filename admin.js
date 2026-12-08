
/* =========================================================
   STANDARD PLANNER - ADMINISTRATOR CONSOLE
   User creation: create-org-user Edge Function
   Password reset: reset-employee-password Edge Function
   ========================================================= */

window._selectedAdminOrgId = window._selectedAdminOrgId || null;

/* -------------------- HELPERS -------------------- */

function adminRole() {
  return String(window.adminProfile?.role || "").toLowerCase();
}

function adminIsMaster() {
  return adminRole() === "master";
}

function adminIsAuthorized() {
  return window.isAdminSession === true &&
    ["master", "organization_admin"].includes(adminRole());
}

function adminCurrentId() {
  return window.adminProfile?.id || currentUser?.id || null;
}

function adminSafeError(error) {
  return error?.message || String(error || "Unknown error");
}

/* -------------------- ORGANIZATION WELCOME LOGO -------------------- */
function adminSetOrganizationLogoStatus(message, kind = "info") {
  const status = document.getElementById("adm_orgLogoStatus");
  if (!status) return;
  status.textContent = message;
  status.style.display = "block";
  status.style.padding = "9px 12px";
  status.style.marginTop = "10px";
  status.style.borderRadius = "6px";
  status.style.fontWeight = "600";
  status.style.background = kind === "success" ? "#dcfce7" : kind === "error" ? "#fee2e2" : "#e0f2fe";
  status.style.color = kind === "success" ? "#166534" : kind === "error" ? "#991b1b" : "#075985";
}

async function adminSaveOrganizationLogo(orgId) {
  adminSetOrganizationLogoStatus("Save button clicked. Checking selected image…", "info");
  if (!adminIsAuthorized()) {
    adminSetOrganizationLogoStatus("Save failed: administrator access is required.", "error");
    return;
  }
  const input = document.getElementById("adm_orgLogoFile");
  const file = input?.files?.[0];
  if (!file) {
    adminSetOrganizationLogoStatus("Please choose a logo image before saving.", "error");
    return;
  }
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 1.5 * 1024 * 1024) {
    adminSetOrganizationLogoStatus("Invalid image. Use PNG, JPG or WEBP up to 1.5 MB.", "error");
    return;
  }
  const button = document.getElementById("adm_orgLogoSaveButton");
  if (button) { button.disabled = true; button.textContent = "Saving…"; }
  try {
    adminSetOrganizationLogoStatus("Uploading logo and saving it to the organization record…", "info");
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Unable to read selected image."));
      reader.readAsDataURL(file);
    });
    const { data: savedOrg, error } = await db
      .from("organizations")
      .update({ logo_data_url: dataUrl })
      .eq("id", orgId)
      .select("id, logo_data_url")
      .maybeSingle();
    if (error) throw error;
    if (!savedOrg || savedOrg.id !== orgId || savedOrg.logo_data_url !== dataUrl) {
      throw new Error("Supabase did not confirm the update. Check that ADD_TO_SUPABASE.sql was run and that this administrator can update this organization.");
    }
    await renderAdminConsole();
    adminSetOrganizationLogoStatus("Success: organization logo saved and verified.", "success");
  } catch (error) {
    console.error("Organization logo save failed:", error);
    adminSetOrganizationLogoStatus("Save failed: " + (error?.message || String(error)), "error");
  } finally {
    const currentButton = document.getElementById("adm_orgLogoSaveButton");
    if (currentButton) { currentButton.disabled = false; currentButton.textContent = "Save Logo"; }
  }
}
window.adminSaveOrganizationLogo = adminSaveOrganizationLogo;

async function adminRemoveOrganizationLogo(orgId) {
  if (!adminIsAuthorized()) return toast("Administrator access required.");
  if (!confirm("Remove this organization's welcome logo?")) return;
  try {
    const { error } = await db.from("organizations").update({ logo_data_url: null }).eq("id", orgId);
    if (error) throw error;
    toast("Organization logo removed. Name-only welcome animation will be used.");
    await renderAdminConsole();
  } catch (error) {
    console.error("Organization logo removal failed:", error);
    toast("Unable to remove logo: " + (error.message || String(error)));
  }
}
window.adminRemoveOrganizationLogo = adminRemoveOrganizationLogo;

/* -------------------- RENDER ADMIN CONSOLE -------------------- */

async function renderAdminConsole() {
  const container = el("adminConsole");
  if (!container) return;

  if (!adminIsAuthorized()) {
    container.innerHTML =
      '<div class="card">Administrator access required.</div>';
    return;
  }

  container.innerHTML =
    '<div class="card">&#9203; Loading Administrator Console...</div>';

  const adminId = adminCurrentId();

  try {
    let query = db
      .from("organizations")
      .select("*")
      .order("created_at", { ascending: true });

    if (!adminIsMaster()) {
      query = query.eq("created_by", adminId);
    }

    const { data: orgs, error } = await query;

    if (error) throw error;

    const orgList = orgs || [];

    if (
      !window._selectedAdminOrgId ||
      !orgList.some(o => o.id === window._selectedAdminOrgId)
    ) {
      window._selectedAdminOrgId =
        orgList.length ? orgList[0].id : null;
    }

    const selectedOrg =
      orgList.find(o => o.id === window._selectedAdminOrgId) || null;

    let orgDetailsHtml = "";

    if (selectedOrg) {
      const [
        usersResult,
        deptsResult,
        typesResult,
        holidaysResult
      ] = await Promise.all([
        db.from("profiles")
          .select("*")
          .eq("organization_id", selectedOrg.id)
          .order("created_at", { ascending: true }),

        db.from("departments")
          .select("*")
          .eq("organization_id", selectedOrg.id)
          .order("name", { ascending: true }),

        db.from("activity_types")
          .select("id,name,description,active")
          .eq("organization_id", selectedOrg.id)
          .order("name"),
        db.from("calendar_holidays")
          .select("id,holiday_date,start_date,end_date,name,type")
          .eq("organization_id", selectedOrg.id)
          .order("start_date")
      ]);

      const users = usersResult.data || [];
      const deptList = deptsResult.data || [];
      const activityTypes = typesResult.data || [];

      const activeDepts = deptList.filter(d => d.active !== false);

      const deptDropdownHtml = activeDepts.length
        ? `<select id="adm_u_dept">
             <option value="">-- Select Department --</option>
             ${activeDepts.map(d =>
               `<option value="${esc(d.name)}">${esc(d.name)}</option>`
             ).join("")}
           </select>`
        : `<input id="adm_u_dept" placeholder="Add departments in Department Master first">`;

      const activityTypeMasterHtml = `
        <div class="card" id="activityTypeMaster"
          style="border-left:4px solid #7c3aed;">

          <h3>&#128203; Activity Type Master —
            "${esc(selectedOrg.name)}"</h3>

          ${typesResult.error
            ? `<p class="danger">Unable to load activity types:
                ${esc(typesResult.error.message)}</p>`
            : ""}

          <div class="formgrid">
            <div class="field">
              <label>Activity Type Name*</label>
              <input id="adm_typeName" maxlength="100"
                placeholder="e.g. Quality, Maintenance, EOHS">
            </div>

            <div class="field">
              <label>Description</label>
              <input id="adm_typeDesc" maxlength="250"
                placeholder="Optional description">
            </div>
          </div><br>

          <button type="button" class="primary"
            onclick="adminCreateActivityType('${selectedOrg.id}')">
            Add Activity Type
          </button>

          <button type="button" onclick="renderAdminConsole()">
            Refresh Types
          </button>

          <div class="tablewrap" style="margin-top:12px">
            <table>
              <thead>
                <tr>
                  <th>Activity Type</th>
                  <th>Description</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${activityTypes.map(t => `
                  <tr>
                    <td>${esc(t.name)}</td>
                    <td>${esc(t.description || "-")}</td>
                    <td>${t.active ? "Active" : "Inactive"}</td>
                    <td class="admin-type-actions">
                      <button type="button" class="secondary"
                        onclick="adminRenameActivityType('${t.id}', '${selectedOrg.id}')">
                        Rename
                      </button>
                      <button type="button"
                        onclick="adminToggleActivityType('${t.id}', ${!t.active})">
                        ${t.active ? "Deactivate" : "Activate"}
                      </button>
                      <button type="button" class="danger"
                        onclick="adminDeleteActivityType('${t.id}', '${selectedOrg.id}')">
                        Delete
                      </button>
                    </td>
                  </tr>
                `).join("") ||
                '<tr><td colspan="4">No activity types created yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;

      const departmentMasterHtml = `
        <div class="card" style="border-left:4px solid #0d9488;">
          <h3>&#127981; Department Master —
            "${esc(selectedOrg.name)}"</h3>

          <div class="formgrid">
            <div class="field">
              <label>Department Name*</label>
              <input id="adm_newDeptName"
                placeholder="Production, Quality, Maintenance">
            </div>
          </div><br>

          <button type="button" class="primary"
            onclick="adminCreateDepartment('${selectedOrg.id}')">
            Add Department
          </button>

          <div style="margin-top:14px;display:flex;flex-wrap:wrap;gap:8px;">
            ${deptList.map(d => `
              <span style="display:inline-flex;align-items:center;gap:6px;
                background:#f1f5f9;border:1px solid #cbd5e1;
                padding:5px 10px;border-radius:999px;font-size:.85rem;">
                <strong>${esc(d.name)}</strong><small style="color:#64748b;">Updated: ${d.updated_at ? fmtShortDate(d.updated_at) : (d.created_at ? fmtShortDate(d.created_at) : "—")}</small>
                <button type="button"
                  onclick="adminDeleteDepartment('${d.id}')"
                  style="color:#dc2626;border:none;background:transparent;">
                  &#10005;
                </button>
              </span>
            `).join("") ||
            '<span class="muted">No departments added yet.</span>'}
          </div>
        </div>`;

      const brandingSettingsHtml = `
        <div class="card" style="border-left:4px solid #7c3aed;">
          <h3>🏢 Organization Welcome Branding — "${esc(selectedOrg.name)}"</h3>
          <p class="muted">Upload an organization logo shown during the user sign-in welcome animation. If no logo is uploaded, the organization name animates by itself.</p>
          <div class="field">
            <label for="adm_orgLogoFile">Organization Logo (PNG, JPG, WEBP; max 1.5 MB)</label>
            <input id="adm_orgLogoFile" type="file" accept="image/png,image/jpeg,image/webp">
          </div>
          <div id="adm_orgLogoPreview" style="margin:10px 0;min-height:56px;display:flex;align-items:center;gap:12px;">
            ${selectedOrg.logo_data_url ? `<img src="${selectedOrg.logo_data_url}" alt="Organization logo" style="max-width:150px;max-height:70px;object-fit:contain">` : '<span class="muted">No organization logo uploaded. The welcome animation will use the organization name.</span>'}
          </div>
          <button id="adm_orgLogoSaveButton" type="button" class="primary" onclick="window.adminSaveOrganizationLogo('${selectedOrg.id}')">Save Logo</button>
          <button type="button" class="secondary" onclick="window.adminRemoveOrganizationLogo('${selectedOrg.id}')">Remove Logo</button>
          <div id="adm_orgLogoStatus" role="status" aria-live="polite" style="display:none;"></div>
        </div>`;

      const calendarSettingsHtml = `
        <div class="card" style="border-left:4px solid #d97706;">
          <h3>🗓️ Organization Holiday Settings — "${esc(selectedOrg.name)}"</h3>
          <p class="muted">Holidays configured here are shared with all users in this organization.</p>
          <div class="formgrid">
            <div class="field"><label>From Date*</label><input type="date" id="adm_holidayFrom"></div>
            <div class="field"><label>To Date*</label><input type="date" id="adm_holidayTo"></div>
            <div class="field"><label>Holiday Name*</label><input id="adm_holidayName" maxlength="100" placeholder="Company annual day"></div>
            <div class="field"><label>Category</label><select id="adm_holidayType"><option>Company Holiday</option><option>Public Holiday</option><option>Restricted / Optional Holiday</option></select></div>
          </div><br><button type="button" class="primary" onclick="adminAddOrganizationHoliday('${selectedOrg.id}')">Add Holiday Range</button>
          <div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>From Date</th><th>To Date</th><th>Holiday</th><th>Category</th><th>Action</th></tr></thead><tbody>
          ${(holidaysResult.data||[]).map(h=>`<tr><td>${fmtShortDate(h.start_date||h.holiday_date)}</td><td>${fmtShortDate(h.end_date||h.holiday_date)}</td><td>${esc(h.name)}</td><td>${esc(h.type||'Company Holiday')}</td><td><button type="button" class="danger" onclick="adminRemoveOrganizationHoliday('${h.id}','${selectedOrg.id}')">Remove</button></td></tr>`).join('')||'<tr><td colspan="5">No organization holidays configured.</td></tr>'}
          </tbody></table></div>
        </div>`;

      const createUserHtml = `
        <div class="card" style="border-left:4px solid #1e3a8a;">
          <h3>&#10133; Create User in "${esc(selectedOrg.name)}"</h3>

          <p class="muted">
            User ID, Full Name and Email are mandatory.
            A temporary password will be generated automatically.
          </p>

          <div class="formgrid">
            <div class="field">
              <label>User ID*</label>
              <input id="adm_u_loginId" maxlength="50"
                placeholder="e.g. EMP01">
            </div>

            <div class="field">
              <label>Full Name*</label>
              <input id="adm_u_fullName"
                placeholder="e.g. Karthik Raja">
            </div>

            <div class="field">
              <label>Email*</label>
              <input id="adm_u_email" type="email"
                placeholder="e.g. employee@company.com">
            </div>

            <div class="field">
              <label>Department</label>
              ${deptDropdownHtml}
            </div>
          </div><br>

          <button type="button" class="primary"
            onclick="adminCreateOrgUser('${selectedOrg.id}')">
            &#128190; Create User
          </button>
        </div>`;

      const usersHtml = `
        <div class="card tablewrap">
          <h3>&#128101; Users in ${esc(selectedOrg.name)}
            (${users.length})</h3>

          ${usersResult.error
            ? `<p class="danger">${esc(usersResult.error.message)}</p>`
            : ""}

          <table>
            <thead>
              <tr>
                <th>User ID</th>
                <th>Full Name</th>
                <th>Email</th>
                <th>Department</th>
                <th>Joined Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              ${users.map(u => {
                const targetRole =
                  String(u.role || "").toLowerCase();

                const canReset =
                  targetRole !== "master" &&
                  (
                    adminIsMaster() ||
                    (
                      adminRole() === "organization_admin" &&
                      ["employee", "manager"].includes(targetRole)
                    )
                  );

                return `
                  <tr>
                    <td><strong>${esc(u.login_id || "-")}</strong></td>
                    <td>${esc(u.full_name || "-")}</td>
                    <td>${esc(
                      u.email &&
                      !String(u.email).endsWith(
                        "@accounts.standardplanner.com"
                      )
                        ? u.email
                        : "Not provided"
                    )}</td>
                    <td>${esc(u.department || "-")}</td>
                    <td>${typeof fmtShortDate === "function"
                      ? fmtShortDate(u.created_at)
                      : "-"}</td>
                    <td>
                      ${u.active
                        ? '<span class="badge badge-green">Active</span>'
                        : '<span class="badge badge-red">Inactive</span>'}
                    </td>
                    <td>
                      <div class="row" style="gap:6px;flex-wrap:wrap;">

                        <button type="button" class="primary"
                          onclick="adminOpenUserWorkspace('${u.id}')">
                          Open User
                        </button>

                        <button type="button"
                          onclick="adminToggleUserStatus(
                            '${u.id}', ${!u.active}
                          )">
                          ${u.active ? "Deactivate" : "Activate"}
                        </button>

                        ${canReset ? `
                          <button type="button"
                            onclick="adminResetEmployeePassword('${u.id}')">
                            Reset Password
                          </button>
                        ` : ""}

                        <button type="button"
                          onclick="adminDeleteOrgUser(
                            '${u.id}', '${esc(u.full_name || u.login_id || "user")}'
                          )">
                          Delete
                        </button>

                      </div>
                    </td>
                  </tr>`;
              }).join("") ||
              '<tr><td colspan="7">No users added yet.</td></tr>'}
            </tbody>
          </table>
        </div>`;

      orgDetailsHtml =
        activityTypeMasterHtml +
        departmentMasterHtml +
        brandingSettingsHtml +
        calendarSettingsHtml +
        createUserHtml +
        usersHtml;
    }

    container.innerHTML = `
      <h2>&#128737;&#65039; Administrator Console —
        Organizations &amp; Users</h2>

      <div class="card" style="border-left:4px solid #2563eb;">
        <h3>&#127970; Create New Organization</h3>

        <div class="formgrid">
          <div class="field">
            <label>Organization / Company Name*</label>
            <input id="adm_orgName"
              placeholder="e.g. Sri Murugan Industries">
          </div>

          <div class="field">
            <label>Organization Code / Slug*</label>
            <input id="adm_orgSlug"
              placeholder="e.g. smi-tn">
          </div>
        </div><br>

        <button type="button" class="primary"
          onclick="adminCreateOrganization()">
          Create Organization
        </button>
      </div>

      <div class="card tablewrap">
        <h3>&#128203; My Created Organizations (${orgList.length})</h3>

        <table>
          <thead>
            <tr>
              <th>Organization Name</th>
              <th>Code / Slug</th>
              <th>Created Date</th>
              <th>Status</th>
              <th>Control</th>
            </tr>
          </thead>

          <tbody>
            ${orgList.map(o => {
              const selected =
                o.id === window._selectedAdminOrgId;

              return `
                <tr style="${selected ? "background:#eff6ff;" : ""}">
                  <td><strong>${esc(o.name)}</strong></td>
                  <td>${esc(o.login_name)}</td>
                  <td>${typeof fmtShortDate === "function"
                    ? fmtShortDate(o.created_at)
                    : "-"}</td>
                  <td>${o.active ? "Active" : "Inactive"}</td>
                  <td>
                    <button type="button"
                      class="${selected ? "primary" : ""}"
                      onclick="selectAdminOrganization('${o.id}')">
                      ${selected ? "Managing" : "Manage"}
                    </button>

                    <button type="button"
                      onclick="adminToggleOrganization(
                        '${o.id}', ${!o.active}
                      )">
                      ${o.active ? "Deactivate" : "Activate"}
                    </button>

                    <button type="button"
                      onclick="adminDeleteOrganization(
                        '${o.id}', '${esc(o.name)}'
                      )">
                      Delete
                    </button>
                  </td>
                </tr>`;
            }).join("") ||
            '<tr><td colspan="5">No organizations created yet.</td></tr>'}
          </tbody>
        </table>
      </div>

      ${orgDetailsHtml}
    `;

  } catch (error) {
    console.error("Admin console error:", error);
    container.innerHTML =
      `<div class="card danger">
        Error loading administrator console:
        ${esc(adminSafeError(error))}
      </div>`;
  }
}

/* -------------------- SELECT ORGANIZATION -------------------- */

function selectAdminOrganization(orgId) {
  window._selectedAdminOrgId = orgId;
  renderAdminConsole();
}

/* -------------------- CREATE ORGANIZATION -------------------- */

async function adminCreateOrganization() {
  if (!adminIsAuthorized()) {
    toast("Administrator access required.");
    return;
  }

  const name = (el("adm_orgName")?.value || "").trim();
  const rawSlug = (el("adm_orgSlug")?.value || "").trim();
  const adminId = adminCurrentId();

  if (!name || !rawSlug) {
    toast("Organization Name and Code are required.");
    return;
  }

  const slug = rawSlug.toLowerCase().replace(/\s+/g, "-");

  if (!/^[a-z0-9-]+$/.test(slug)) {
    toast("Use only letters, numbers and hyphens in organization code.");
    return;
  }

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
    toast("Organization creation failed: " + error.message);
    return;
  }

  window._selectedAdminOrgId = data.id;
  toast("Organization created successfully.");
  renderAdminConsole();
}

/* -------------------- TOGGLE ORGANIZATION -------------------- */

async function adminToggleOrganization(orgId, makeActive) {
  if (!adminIsAuthorized()) return;

  const { error } = await db
    .from("organizations")
    .update({ active: makeActive })
    .eq("id", orgId);

  if (error) {
    toast("Error: " + error.message);
    return;
  }

  toast(makeActive
    ? "Organization activated."
    : "Organization deactivated.");

  renderAdminConsole();
}

/* -------------------- CONFIRM ADMIN PASSWORD -------------------- */

function adminConfirmPassword(actionLabel) {
  return new Promise(resolve => {
    if (!adminIsAuthorized()) {
      toast("Administrator access required.");
      resolve(false);
      return;
    }

    const overlay = document.createElement("div");

    overlay.style.cssText =
      "position:fixed;inset:0;z-index:100000;" +
      "background:rgba(15,23,42,.62);display:flex;" +
      "align-items:center;justify-content:center;padding:16px;";

    overlay.innerHTML = `
      <div style="background:#fff;color:#111827;width:min(420px,100%);
        padding:22px;border-radius:14px;">

        <h3>Administrator confirmation required</h3>

        <p>Enter your password to ${esc(actionLabel)}.</p>

        <form>
          <label>Administrator Password*</label>
          <input id="adminConfirmPasswordInput"
            type="password" required autocomplete="current-password"
            style="width:100%;box-sizing:border-box;padding:11px;">

          <p class="admin-confirm-error"
            style="display:none;color:#b91c1c;"></p>

          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px;">
            <button type="button" class="admin-confirm-cancel">
              Cancel
            </button>
            <button type="submit" class="primary admin-confirm-submit">
              Verify
            </button>
          </div>
        </form>
      </div>`;

    const close = result => {
      overlay.remove();
      resolve(result);
    };

    overlay.addEventListener("click", event => {
      if (event.target === overlay) close(false);
    });

    overlay.querySelector(".admin-confirm-cancel")
      .addEventListener("click", () => close(false));

    overlay.querySelector("form")
      .addEventListener("submit", async event => {
        event.preventDefault();

        const input =
          overlay.querySelector("#adminConfirmPasswordInput");
        const errorEl =
          overlay.querySelector(".admin-confirm-error");
        const submit =
          overlay.querySelector(".admin-confirm-submit");

        submit.disabled = true;
        submit.textContent = "Verifying...";

        try {
          const { data, error } = await db.auth.getUser();
          const signedUser = data?.user;

          if (
            error ||
            !signedUser ||
            signedUser.id !== adminCurrentId() ||
            !signedUser.email
          ) {
            throw new Error("Administrator session could not be verified.");
          }

          const { data: verified, error: verifyError } =
            await db.auth.signInWithPassword({
              email: signedUser.email,
              password: input.value
            });

          if (
            verifyError ||
            verified?.user?.id !== signedUser.id
          ) {
            throw new Error("Incorrect administrator password.");
          }

          close(true);

        } catch (error) {
          errorEl.textContent = adminSafeError(error);
          errorEl.style.display = "block";
          input.value = "";
          input.focus();
          submit.disabled = false;
          submit.textContent = "Verify";
        }
      });

    document.body.appendChild(overlay);
    overlay.querySelector("#adminConfirmPasswordInput").focus();
  });
}

/* -------------------- DELETE ORGANIZATION -------------------- */

async function adminDeleteOrganization(orgId, orgName) {
  if (!adminIsAuthorized()) return;

  if (!confirm(
    "Permanently delete organization " + orgName +
    " and its users, departments and activities? This cannot be undone."
  )) return;

  if (!(await adminConfirmPassword(
    "permanently delete organization " + orgName
  ))) return;

  try {
    const tables = [
      "activity_history",
      "activity_clarifications",
      "activities",
      "activity_types",
      "departments",
      "profiles"
    ];

    for (const table of tables) {
      const { error } = await db
        .from(table)
        .delete()
        .eq("organization_id", orgId);

      if (error) {
        throw new Error(
          "Unable to delete from " + table + ": " + error.message
        );
      }
    }

    const { error } = await db
      .from("organizations")
      .delete()
      .eq("id", orgId);

    if (error) throw error;

    window._selectedAdminOrgId = null;

    toast("Organization deleted.");
    renderAdminConsole();

  } catch (error) {
    toast("Organization deletion failed: " + adminSafeError(error));
  }
}

/* -------------------- CREATE USER -------------------- */

async function adminCreateOrgUser(orgId) {
  if (!adminIsAuthorized()) {
    toast("Administrator access required.");
    return;
  }

  const loginId = (el("adm_u_loginId")?.value || "").trim();
  const fullName = (el("adm_u_fullName")?.value || "").trim();
  const email = (el("adm_u_email")?.value || "").trim().toLowerCase();
  const department = (el("adm_u_dept")?.value || "").trim();

  if (!loginId || !fullName || !email) {
    toast("User ID, Full Name and Email are required.");
    return;
  }

  if (!/^[A-Za-z0-9._-]{2,50}$/.test(loginId)) {
    toast("Invalid User ID format.");
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    toast("Enter a valid email address.");
    return;
  }

  if (!confirm("Create user " + fullName + "?")) return;

  try {
    const { data, error } = await db.functions.invoke(
      "create-org-user",
      {
        body: {
          organization_id: orgId,
          login_id: loginId,
          full_name: fullName,
          email,
          department: department || null,
          role: "employee"
        }
      }
    );

    if (error) throw error;

    if (!data || data.success !== true) {
      throw new Error(data?.error || "User creation failed.");
    }

    if (!data.temporary_password) {
      throw new Error(
        "User created but temporary password was not returned. Contact administrator."
      );
    }

    alert(
      "USER CREATED SUCCESSFULLY\n\n" +
      "User ID: " + loginId + "\n" +
      "Full Name: " + fullName + "\n" +
      "Email: " + email + "\n" +
      "Temporary Password: " + data.temporary_password +
      "\n\nShare these credentials securely with the employee."
    );

    toast("User created successfully.");
    renderAdminConsole();

  } catch (error) {
    console.error("Create user error:", error);
    toast("User creation failed: " + adminSafeError(error));
  }
}

/* -------------------- ORGANIZATION CALENDAR HOLIDAYS -------------------- */
async function adminAddOrganizationHoliday(orgId) {
  if (!adminIsAuthorized()) return;
  const start_date=el("adm_holidayFrom")?.value||"", end_date=el("adm_holidayTo")?.value||"";
  const name=(el("adm_holidayName")?.value||"").trim(), type=el("adm_holidayType")?.value||"Company Holiday";
  if(!start_date||!end_date||!name){toast("Enter From Date, To Date and Holiday Name.");return;}
  if(end_date < start_date){toast("To Date cannot be earlier than From Date.");return;}
  const {error}=await db.from("calendar_holidays").insert({organization_id:orgId,holiday_date:start_date,start_date,end_date,name,type,created_by:adminCurrentId()});
  if(error){toast("Unable to add holiday: "+error.message);return;}toast("Organization holiday range added.");renderAdminConsole();
}
async function adminRemoveOrganizationHoliday(id,orgId){
  if(!adminIsAuthorized()||!confirm("Remove this organization holiday?"))return;
  const {error}=await db.from("calendar_holidays").delete().eq("id",id).eq("organization_id",orgId);
  if(error){toast("Unable to remove holiday: "+error.message);return;}toast("Holiday removed.");renderAdminConsole();
}

/* -------------------- CREATE DEPARTMENT -------------------- */

async function adminCreateDepartment(orgId) {
  if (!adminIsAuthorized()) return;

  const name = (el("adm_newDeptName")?.value || "").trim();

  if (!name) {
    toast("Enter department name.");
    return;
  }

  const { error } = await db
    .from("departments")
    .insert({
      organization_id: orgId,
      name,
      active: true,
      updated_at: new Date().toISOString()
    });

  if (error) {
    toast("Department creation failed: " + error.message);
    return;
  }

  toast("Department created.");
  renderAdminConsole();
}

/* -------------------- DELETE DEPARTMENT -------------------- */

async function adminDeleteDepartment(deptId) {
  if (!adminIsAuthorized()) return;

  if (!confirm(
    "Delete this department? Existing user records may still contain its name."
  )) return;

  const { error } = await db
    .from("departments")
    .delete()
    .eq("id", deptId);

  if (error) {
    toast("Department deletion failed: " + error.message);
    return;
  }

  toast("Department deleted.");
  renderAdminConsole();
}

/* -------------------- CREATE ACTIVITY TYPE -------------------- */

async function adminCreateActivityType(orgId) {
  if (!adminIsAuthorized()) return;

  const name = (el("adm_typeName")?.value || "").trim();
  const description = (el("adm_typeDesc")?.value || "").trim();

  if (!name) {
    toast("Activity Type Name is required.");
    return;
  }

  const { error } = await db
    .from("activity_types")
    .insert({
      organization_id: orgId,
      name,
      description: description || null,
      active: true
    });

  if (error) {
    toast("Activity type creation failed: " + error.message);
    return;
  }

  toast("Activity type created.");
  renderAdminConsole();
}

/* -------------------- RENAME ACTIVITY TYPE -------------------- */

async function adminRenameActivityType(typeId, orgId) {
  if (!adminIsAuthorized()) return;

  const { data: currentType, error: loadError } = await db
    .from("activity_types")
    .select("id,name,description")
    .eq("id", typeId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (loadError || !currentType) {
    toast("Unable to load activity type: " + (loadError?.message || "Record not found"));
    return;
  }

  const nextName = (prompt("Enter the new Activity Type name:", currentType.name) || "").trim();
  if (!nextName || nextName === currentType.name) return;
  if (nextName.length > 100) {
    toast("Activity Type name must be 100 characters or fewer.");
    return;
  }

  const { data: duplicate, error: duplicateError } = await db
    .from("activity_types")
    .select("id")
    .eq("organization_id", orgId)
    .ilike("name", nextName)
    .neq("id", typeId)
    .limit(1);

  if (duplicateError) {
    toast("Unable to check duplicate names: " + duplicateError.message);
    return;
  }
  if (duplicate?.length) {
    toast("An Activity Type with this name already exists.");
    return;
  }

  const { error: renameError } = await db
    .from("activity_types")
    .update({ name: nextName })
    .eq("id", typeId)
    .eq("organization_id", orgId);

  if (renameError) {
    toast("Activity Type rename failed: " + renameError.message);
    return;
  }

  // Keep existing activity records aligned with the renamed master value.
  const { error: activityError } = await db
    .from("activities")
    .update({ activity_type: nextName })
    .eq("organization_id", orgId)
    .eq("activity_type", currentType.name);

  if (activityError) {
    toast("Type renamed, but existing activities could not be updated: " + activityError.message);
    renderAdminConsole();
    return;
  }

  toast("Activity Type renamed successfully.");
  renderAdminConsole();
}

/* -------------------- DELETE ACTIVITY TYPE -------------------- */

async function adminDeleteActivityType(typeId, orgId) {
  if (!adminIsAuthorized()) return;

  const { data: currentType, error: loadError } = await db
    .from("activity_types")
    .select("id,name")
    .eq("id", typeId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (loadError || !currentType) {
    toast("Unable to load activity type: " + (loadError?.message || "Record not found"));
    return;
  }

  if (!confirm(`Delete Activity Type "${currentType.name}"? Existing activities will keep their saved type text.`)) return;

  const { error } = await db
    .from("activity_types")
    .delete()
    .eq("id", typeId)
    .eq("organization_id", orgId);

  if (error) {
    toast("Activity Type deletion failed: " + error.message);
    return;
  }

  toast("Activity Type deleted.");
  renderAdminConsole();
}

/* -------------------- TOGGLE ACTIVITY TYPE -------------------- */

async function adminToggleActivityType(typeId, makeActive) {
  if (!adminIsAuthorized()) return;

  const { error } = await db
    .from("activity_types")
    .update({ active: makeActive })
    .eq("id", typeId);

  if (error) {
    toast("Activity type update failed: " + error.message);
    return;
  }

  toast(makeActive ? "Activity type activated." : "Activity type deactivated.");
  renderAdminConsole();
}

/* -------------------- TOGGLE USER STATUS -------------------- */

async function adminToggleUserStatus(userId, makeActive) {
  if (!adminIsAuthorized()) return;

  if (userId === adminCurrentId()) {
    toast("You cannot deactivate your own account here.");
    return;
  }

  const { error } = await db
    .from("profiles")
    .update({ active: makeActive })
    .eq("id", userId);

  if (error) {
    toast("User status update failed: " + error.message);
    return;
  }

  toast(makeActive ? "User activated." : "User deactivated.");
  renderAdminConsole();
}

/* -------------------- RESET EMPLOYEE PASSWORD -------------------- */

async function adminResetEmployeePassword(userId) {
  if (!adminIsAuthorized()) return;

  const newPassword = prompt(
    "Enter new password (minimum 12 characters):"
  );

  if (newPassword === null) return;

  if (newPassword.length < 12) {
    toast("Password must contain at least 12 characters.");
    return;
  }

  const confirmPassword = prompt("Re-enter the new password:");

  if (confirmPassword === null) return;

  if (newPassword !== confirmPassword) {
    toast("Passwords do not match.");
    return;
  }

  if (!confirm("Reset this employee's password?")) return;

  try {
    const { data, error } = await db.functions.invoke(
      "reset-employee-password",
      {
        body: {
          profile_id: userId,
          new_password: newPassword
        }
      }
    );

    if (error) throw error;

    if (!data || data.success !== true) {
      throw new Error(data?.error || "Password reset failed.");
    }

    alert("Password reset successfully.");
    toast("Employee password reset successfully.");

  } catch (error) {
    console.error("Password reset error:", error);
    toast("Password reset failed: " + adminSafeError(error));
  }
}


/* -------------------- DELETE USER -------------------- */

async function adminDeleteOrgUser(userId, fullName) {
  if (!adminIsAuthorized()) return;

  if (userId === adminCurrentId()) {
    toast("You cannot delete your own account.");
    return;
  }

  if (!confirm(
    "Permanently delete user " + fullName +
    "? This action cannot be undone."
  )) return;

  if (!(await adminConfirmPassword("delete user " + fullName))) return;

  try {
    const { data, error } = await db.functions.invoke(
      "delete-employee",
      {
        body: {
          userId: userId
        }
      }
    );

    if (error) throw error;

    if (!data || data.success !== true) {
      throw new Error(
        data?.error || "Employee deletion failed."
      );
    }

    toast("User deleted successfully.");
    renderAdminConsole();

  } catch (error) {
    console.error("Delete user error:", error);
    toast("User deletion failed: " + adminSafeError(error));
  }
}


/* -------------------- OPEN USER WORKSPACE -------------------- */

async function adminOpenUserWorkspace(userId) {
  if (!adminIsAuthorized()) return;

  try {
    const { data: profile, error } = await db
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();

    if (error) throw error;

    if (typeof window.openUserWorkspace === "function") {
      window.openUserWorkspace(profile);
      return;
    }

    if (typeof window.adminViewUserWorkspace === "function") {
      window.adminViewUserWorkspace(profile);
      return;
    }

    toast("User workspace navigation function is not available in this project.");

  } catch (error) {
    toast("Unable to open user: " + adminSafeError(error));
  }
}
