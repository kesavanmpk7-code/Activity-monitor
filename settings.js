async function renderSettings() {
  const isAdmin = ["master", "organization_admin"].includes(currentProfile.role);
  if (!isAdmin) {
    el("settings").innerHTML = `<h2>âš™ï¸ Settings</h2><div class="card"><p class="muted">Only Organization Administrators can manage activity categories.</p></div>`;
    return;
  }

  if (!currentProfile?.organization_id) {
    el("settings").innerHTML = `<h2>âš™ï¸ Settings</h2><div class="card"><p class="muted">âš ï¸ Please select an organization first.</p></div>`;
    return;
  }

  const { data: types, error } = await db
    .from("activity_types")
    .select("*")
    .eq("organization_id", currentProfile.organization_id)
    .order("name");

  if (error) {
    el("settings").innerHTML = `<div class="card">âš ï¸ ${esc(error.message)}</div>`;
    return;
  }

  el("settings").innerHTML = `<h2>âš™ï¸ Activity Categories & Settings</h2>
    <div class="card">
      <h3>âž• Create Activity Category</h3>
      <p class="muted">Define categories (e.g. Production, Maintenance, Quality, Dispatch) for users to choose when creating or assigning activities.</p><br>
      <div class="formgrid">
        <div class="field"><label>ðŸ“‚ Category Name*</label><input id="newActivityType" placeholder="e.g. Production"></div>
        <div class="field"><label>ðŸ“ Description</label><input id="newActivityTypeDesc" placeholder="Optional description"></div>
      </div><br>
      <button class="primary" onclick="createActivityType()">ðŸ’¾ Add Category</button>
    </div>

    <div class="card tablewrap">
      <h3>ðŸ“‹ Categories List</h3>
      <table id="categoriesTable">
        <thead>
          <tr>
            <th onclick="sortDynamicTable('categoriesTable',0)" style="cursor:pointer;">ðŸ“‚ Category Name â‡…</th>
            <th>ðŸ“ Description</th>
            <th>ðŸ“Š Status</th>
            <th>âš¡ Action</th>
          </tr>
        </thead>
        <tbody>${
          (types || [])
            .map(
              (t) => `<tr>
                <td><strong>${esc(t.name)}</strong></td>
                <td>${esc(t.description || "-")}</td>
                <td>${t.active ? "ðŸŸ¢ Active" : "ðŸ”´ Inactive"}</td>
                <td><button onclick="toggleActivityType('${t.id}',${!t.active})">${t.active ? "ðŸš« Deactivate" : "âœ… Activate"}</button></td>
              </tr>`
            )
            .join("") || `<tr><td colspan="4">ðŸ“­ No categories added yet.</td></tr>`
        }</tbody>
      </table>
    </div>`;
}

async function createActivityType() {
  if (!currentProfile?.organization_id) {
    toast("âš ï¸ Organization context missing");
    return;
  }
  const name = el("newActivityType").value.trim();
  const description = el("newActivityTypeDesc").value.trim();
  if (!name) {
    toast("âš ï¸ Category name is required");
    return;
  }

  const { error } = await db.from("activity_types").insert({
    organization_id: currentProfile.organization_id,
    name,
    description,
    active: true,
    created_by: currentUser.id
  });

  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }
  toast("âœ… Category added");
  renderSettings();
}

async function toggleActivityType(id, active) {
  const { error } = await db
    .from("activity_types")
    .update({ active })
    .eq("id", id)
    .eq("organization_id", currentProfile.organization_id);

  if (error) {
    toast("âš ï¸ " + error.message);
    return;
  }
  toast(active ? "âœ… Category activated" : "ðŸš« Category deactivated");
  renderSettings();
}
