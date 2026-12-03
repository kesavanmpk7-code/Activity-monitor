async function renderSettings() {
  const isMaster = currentProfile.role === "master";
  const isAdmin = ["master", "organization_admin"].includes(currentProfile.role);
  if (!isAdmin) {
    el("settings").innerHTML = `<h2>Settings</h2><div class="card"><h3>Security Principle</h3><p>Passwords and authentication tokens are managed securely by Supabase Auth and PostgreSQL Row Level Security.</p></div>`;
    return;
  }

  let types = [];
  if (currentProfile.organization_id) {
    const { data, error: typeErr } = await db
      .from("activity_types")
      .select("*")
      .eq("organization_id", currentProfile.organization_id)
      .order("name");
    if (typeErr) {
      el("settings").innerHTML = `<div class="card">${esc(typeErr.message)}</div>`;
      return;
    }
    types = data || [];
  }

  let orgHtml = "";
  if (isMaster) {
    const { data: orgs, error } = await db
      .from("organizations")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) {
      el("settings").innerHTML = `<div class="card">${esc(error.message)}</div>`;
      return;
    }
    orgHtml = `<div class="card"><h3>+ Create New Organization / Company</h3><div class="formgrid"><div class="field"><label>Company Display Name *</label><input id="newOrgName" placeholder="e.g. Acme Corporation" /></div><div class="field"><label>Company Login Name (unique slug) *</label><input id="newOrgLogin" placeholder="e.g. acme-corp" /></div></div><br /><button class="primary" onclick="createOrganization()">Create Organization</button></div><div class="card tablewrap"><h3>All Organizations</h3><table><thead><tr><th>Company Name</th><th>Login Name</th><th>Status</th><th>Current Context</th><th>Actions</th></tr></thead><tbody>${
      (orgs || [])
        .map((o) => {
          const isCurrent = o.id === currentProfile.organization_id;
          return `<tr><td><strong>${esc(o.name)}</strong></td><td><code>${esc(o.login_name)}</code></td><td>${o.active ? "Active" : "Inactive"}</td><td>${isCurrent ? "Viewing Now" : "-"}</td><td>${!isCurrent ? `<button class="primary" onclick="switchMasterOrg('${o.id}')">Switch View</button>` : ""} <button onclick="toggleOrgActive('${o.id}',${!o.active})">${o.active ? "Deactivate" : "Activate"}</button></td></tr>`;
        })
        .join("") || `<tr><td colspan="5">No organizations created yet. Create one above.</td></tr>`
    }</tbody></table></div>`;
  }

  const activityTypeHtml = currentProfile.organization_id
    ? `<div class="card"><h3>Activity Type Master</h3><p class="muted">Create activity types here. Users select active types from the Activity Type drop-down when creating or assigning activities.</p><div class="formgrid"><div class="field"><label>Activity Type Name *</label><input id="newActivityType" placeholder="e.g. Production, Quality, Maintenance"></div><div class="field"><label>Description</label><input id="newActivityTypeDesc"></div></div><br><button class="primary" onclick="createActivityType()">Create Activity Type</button></div><div class="card tablewrap"><table><tr><th>Activity Type</th><th>Description</th><th>Status</th><th>Action</th></tr>${(types || []).map((t) => `<tr><td>${esc(t.name)}</td><td>${esc(t.description || "")}</td><td>${t.active ? "Active" : "Inactive"}</td><td><button onclick="toggleActivityType('${t.id}',${!t.active})">${t.active ? "Deactivate" : "Activate"}</button></td></tr>`).join("")}</table></div>`
    : `<div class="card"><h3>Activity Type Master</h3><p class="muted">Create an organization above and click <b>Switch View</b> to manage its activity types.</p></div>`;

  el("settings").innerHTML = `<h2>${isMaster ? "Master Settings - Multi-Organization Control" : "Organization Settings"}</h2>${orgHtml}${activityTypeHtml}`;
}

async function createOrganization() {
  if (currentProfile.role !== "master") {
    toast("Only Master can create organizations");
    return;
  }
  const name = el("newOrgName").value.trim();
  const rawLogin = el("newOrgLogin").value.trim();
  if (!name || !rawLogin) {
    toast("Company Name and Login Name are required.");
    return;
  }
  const loginName = rawLogin.toLowerCase().replace(/\s+/g, "-");
  const { error } = await db
    .from("organizations")
    .insert({
      name,
      login_name: loginName,
      default_user_organization_name: name,
      active: true,
      created_by: currentUser.id
    });
  if (error) {
    toast(error.message);
    return;
  }
  toast("Organization created!");
  renderSettings();
}

async function switchMasterOrg(orgId) {
  sessionStorage.setItem("master_active_org_id", orgId);
  await loadUser(currentUser);
  toast("Switched active organization view");
}

async function toggleOrgActive(orgId, makeActive) {
  if (currentProfile.role !== "master") {
    toast("Only Master can change organization status");
    return;
  }
  const { error } = await db
    .from("organizations")
    .update({ active: makeActive })
    .eq("id", orgId);
  if (error) {
    toast(error.message);
    return;
  }
  toast(makeActive ? "Organization activated" : "Organization deactivated");
  renderSettings();
}

async function createActivityType() {
  if (!currentProfile.organization_id) {
    toast("Select an organization first using Switch View");
    return;
  }
  const name = el("newActivityType").value.trim(),
    description = el("newActivityTypeDesc").value.trim();
  if (!name) {
    toast("Activity type name is required");
    return;
  }
  const { error } = await db
    .from("activity_types")
    .insert({
      organization_id: currentProfile.organization_id,
      name,
      description,
      created_by: currentUser.id
    });
  if (error) {
    toast(error.message);
    return;
  }
  toast("Activity type created");
  renderSettings();
}

async function toggleActivityType(id, active) {
  const { error } = await db
    .from("activity_types")
    .update({ active })
    .eq("id", id)
    .eq("organization_id", currentProfile.organization_id);
  if (error) {
    toast(error.message);
    return;
  }
  toast(active ? "Activity type activated" : "Activity type deactivated");
  renderSettings();
}

