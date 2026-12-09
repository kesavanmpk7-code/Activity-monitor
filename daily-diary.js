
/* STANDARD PLANNER - DAILY DIARY MODULE
   Fields: Date, Description, Status
   Status: Complete, Open, In Progress
   Existing database fields are retained for compatibility.
*/
(function () {
  "use strict";

  const $ = id => document.getElementById(id);

  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));

  const STATUSES = ["Open", "In Progress", "Complete"];

  function localDateKey(date = new Date()) {
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
  }

  function displayDate(value) {
    if (!value) return "—";
    const parts = String(value).slice(0, 10).split("-");
    if (parts.length !== 3) return esc(value);

    const date = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2])
    );

    if (Number.isNaN(date.getTime())) return esc(value);

    if (typeof window.dashboardFormatDate === "function") {
      return esc(window.dashboardFormatDate(date));
    }

    return esc(new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "2-digit"
    }).format(date).replace(/ /g, "-"));
  }

  let rows = [];
  let editingId = null;

  function getStatusClass(status) {
    if (status === "Complete") return "badge-green";
    if (status === "In Progress") return "badge-blue";
    return "badge-yellow";
  }

  function getDescription(row) {
    return row.content || row.title || "";
  }

  function statusOptions(selected) {
    return STATUSES.map(status =>
      `<option value="${status}" ${selected === status ? "selected" : ""}>${status}</option>`
    ).join("");
  }

  window.renderDailyDiary = async function () {
    const host = $("dailyDiary");
    if (!host) return;

    host.classList.remove("hidden");
    host.innerHTML =
      '<div class="card">Loading Daily Diary...</div>';

    const profile = window.currentProfile;
    const user = window.currentUser;
    const database = window.db;

    if (!database || !profile?.organization_id || !user?.id) {
      host.innerHTML =
        '<div class="card">Session not ready. Please sign in again.</div>';
      return;
    }

    const { data, error } = await database
      .from("daily_diary")
      .select("*")
      .eq("organization_id", profile.organization_id)
      .eq("user_id", user.id)
      .order("diary_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      host.innerHTML = `
        <div class="card">
          Unable to load Daily Diary: ${esc(error.message)}
          <p>Please check the Daily Diary database migration.</p>
        </div>`;
      return;
    }

    rows = data || [];

    host.innerHTML = `
      <h2>Daily Diary</h2>

      <div class="card">
        <p class="muted">
          Record your daily activities and track their status.
        </p>

        <div class="formgrid">
          <div class="field">
            <label for="diaryDate">Date</label>
            <input type="date" id="diaryDate"
              value="${localDateKey()}" required>
          </div>

          <div class="field">
            <label for="diaryStatus">Status</label>
            <select id="diaryStatus">
              ${statusOptions("Open")}
            </select>
          </div>

          <div class="field full">
            <label for="diaryDescription">Description</label>
            <textarea id="diaryDescription"
              rows="4" maxlength="5000"
              placeholder="Enter your daily activity details..."
              required></textarea>
          </div>
        </div>

        <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
          <button type="button" class="primary"
            onclick="saveDiaryEntry()">
            Save Diary
          </button>

          <button type="button" onclick="resetDiaryForm()">
            Clear
          </button>
        </div>
      </div>

      <div class="card">
        <div class="row"
          style="justify-content:space-between;flex-wrap:wrap;gap:10px">
          <h3>Diary History (<span id="diaryCount">${rows.length}</span>)</h3>
          <input id="diarySearch"
            placeholder="Search description..."
            oninput="filterDiaryEntries()"
            style="max-width:260px">
        </div>

        <div class="formgrid" style="margin:12px 0">
          <div class="field">
            <label for="diaryStatusFilter">Filter by Status</label>
            <select id="diaryStatusFilter"
              onchange="filterDiaryEntries()">
              <option value="">All Statuses</option>
              ${statusOptions("")}
            </select>
          </div>
        </div>

        <div class="tablewrap" id="diaryTable"></div>
      </div>`;

    renderDiaryTable(rows);
  };

  function renderDiaryTable(list) {
    const box = $("diaryTable");
    if (!box) return;

    const count = $("diaryCount");
    if (count) count.textContent = list.length;

    box.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Description</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${list.map(row => `
            <tr>
              <td>${displayDate(row.diary_date)}</td>
              <td style="white-space:pre-wrap;min-width:200px">
                ${esc(getDescription(row))}
              </td>
              <td>
                <span class="badge ${getStatusClass(row.status || "Open")}">
                  ${esc(row.status || "Open")}
                </span>
              </td>
              <td>
                <div class="row" style="gap:5px;flex-wrap:wrap">
                  <button type="button"
                    onclick="editDiaryEntry('${esc(row.id)}')">
                    Edit
                  </button>
                  <button type="button" class="danger"
                    onclick="deleteDiaryEntry('${esc(row.id)}')">
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          `).join("") ||
          '<tr><td colspan="4">No diary entries found.</td></tr>'}
        </tbody>
      </table>`;
  }

  window.filterDiaryEntries = function () {
    const query = ($("diarySearch")?.value || "").toLowerCase();
    const status = $("diaryStatusFilter")?.value || "";

    const filtered = rows.filter(row => {
      const matchesText = getDescription(row)
        .toLowerCase().includes(query);

      const matchesStatus = !status ||
        (row.status || "Open") === status;

      return matchesText && matchesStatus;
    });

    renderDiaryTable(filtered);
  };

  window.resetDiaryForm = function () {
    editingId = null;

    if ($("diaryDate")) $("diaryDate").value = localDateKey();
    if ($("diaryDescription")) $("diaryDescription").value = "";
    if ($("diaryStatus")) $("diaryStatus").value = "Open";

    const button = document.querySelector(
      "#dailyDiary button.primary"
    );

    if (button) button.textContent = "Save Diary";
  };

  window.saveDiaryEntry = async function () {
    const profile = window.currentProfile;
    const user = window.currentUser;
    const database = window.db;

    if (!database || !profile?.organization_id || !user?.id) {
      alert("Please sign in again.");
      return;
    }

    const date = $("diaryDate")?.value;
    const description = $("diaryDescription")?.value.trim();
    const status = $("diaryStatus")?.value;

    if (!date || !description || !STATUSES.includes(status)) {
      alert("Enter Date, Description and a valid Status.");
      return;
    }

    const payload = {
      organization_id: profile.organization_id,
      user_id: user.id,
      diary_date: date,
      category: "Daily Activity",
      title: description.slice(0, 160),
      content: description,
      tomorrow_plan: null,
      status: status
    };

    const button = document.querySelector(
      "#dailyDiary button.primary"
    );

    if (button) button.disabled = true;

    try {
      let query;

      if (editingId) {
        query = database.from("daily_diary")
          .update(payload)
          .eq("id", editingId)
          .eq("organization_id", profile.organization_id)
          .eq("user_id", user.id);
      } else {
        query = database.from("daily_diary").insert(payload);
      }

      const { error } = await query;
      if (error) throw error;

      alert(editingId ? "Diary updated successfully." :
        "Diary saved successfully.");

      window.resetDiaryForm();
      await window.renderDailyDiary();

    } catch (error) {
      console.error("Daily Diary save error:", error);
      alert("Unable to save Diary: " + error.message);
    } finally {
      if (button) button.disabled = false;
    }
  };

  window.editDiaryEntry = function (id) {
    const row = rows.find(item => item.id === id);
    if (!row) return;

    editingId = id;

    $("diaryDate").value = String(row.diary_date).slice(0, 10);
    $("diaryDescription").value = getDescription(row);
    $("diaryStatus").value = STATUSES.includes(row.status)
      ? row.status : "Open";

    const button = document.querySelector(
      "#dailyDiary button.primary"
    );

    if (button) button.textContent = "Update Diary";

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.deleteDiaryEntry = async function (id) {
    const profile = window.currentProfile;
    const user = window.currentUser;
    const database = window.db;

    if (!database || !profile?.organization_id || !user?.id) {
      alert("Please sign in again.");
      return;
    }

    if (!confirm("Are you sure you want to delete this diary entry?")) {
      return;
    }

    const { error } = await database
      .from("daily_diary")
      .delete()
      .eq("id", id)
      .eq("organization_id", profile.organization_id)
      .eq("user_id", user.id);

    if (error) {
      alert("Unable to delete: " + error.message);
      return;
    }

    await window.renderDailyDiary();
  };

})();
