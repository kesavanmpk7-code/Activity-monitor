/* STANDARD PLANNER - DAILY DIARY MODULE
   Fields: Date, Description, Action Taken, Remarks, Status
   Status: Open, In Progress, Complete, Moved to Activity List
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

  const STATUSES = [
    "Open",
    "In Progress",
    "Complete",
    "Moved to Activity List"
  ];

  let rows = [];
  let visibleRows = [];
  let editingId = null;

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

    return esc(
      new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "2-digit"
      }).format(date).replace(/ /g, "-")
    );
  }

  // Status colour coding
  function getStatusClass(status) {
    if (status === "Complete" || status === "Completed") {
      return "badge-green";
    }

    if (status === "In Progress") {
      return "badge-blue";
    }

    if (status === "Moved to Activity List") {
      return "badge-purple";
    }

    return "badge-yellow";
  }

  // Display Complete as Completed without changing database value
  function displayStatus(status) {
    return status === "Complete" || status === "Completed"
      ? "Completed"
      : (status || "Open");
  }

  function getDescription(row) {
    return row.content || row.title || "";
  }

  // Status dropdown options
  function statusOptions(selected) {
    return STATUSES.map(status =>
      `<option value="${status}" ${selected === status ? "selected" : ""}>
        ${status === "Complete" ? "Completed" : status}
      </option>`
    ).join("");
  }

  // Render Daily Diary
  window.renderDailyDiary = async function () {
    const host = $("dailyDiary");
    if (!host) return;

    host.classList.remove("hidden");
    host.innerHTML = '<div class="card">Loading Daily Diary...</div>';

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
    visibleRows = rows.slice();

    host.innerHTML = `
      <h2>Daily Diary</h2>

      <div class="card">
        <p class="muted">
          Record your daily activities, actions taken, remarks and status.
        </p>

        <div class="formgrid">
          <div class="field">
            <label for="diaryDate">Date</label>
            <input
              type="date"
              id="diaryDate"
              value="${localDateKey()}"
              required
            >
          </div>

          <div class="field">
            <label for="diaryStatus">Status</label>
            <select id="diaryStatus">
              ${statusOptions("Open")}
            </select>
          </div>

          <div class="field full">
            <label for="diaryDescription">Description</label>
            <textarea
              id="diaryDescription"
              rows="3"
              maxlength="5000"
              placeholder="Enter your daily activity details..."
              required
            ></textarea>
          </div>

          <div class="field full">
            <label for="diaryActionTaken">Action Taken</label>
            <textarea
              id="diaryActionTaken"
              rows="3"
              maxlength="5000"
              placeholder="Enter the action taken..."
            ></textarea>
          </div>

          <div class="field full">
            <label for="diaryRemarks">Remarks</label>
            <textarea
              id="diaryRemarks"
              rows="2"
              maxlength="5000"
              placeholder="Enter remarks or additional notes..."
            ></textarea>
          </div>
        </div>

        <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
          <button
            type="button"
            class="primary"
            onclick="saveDiaryEntry()"
          >Save Diary</button>

          <button
            type="button"
            onclick="resetDiaryForm()"
          >Clear</button>
        </div>
      </div>

      <div class="card">
        <div
          class="row"
          style="justify-content:space-between;flex-wrap:wrap;gap:10px"
        >
          <h3>
            Diary History (<span id="diaryCount">${rows.length}</span>)
          </h3>

          <div class="row" style="gap:8px;flex-wrap:wrap">
            <input
              id="diarySearch"
              placeholder="Search diary..."
              oninput="filterDiaryEntries()"
              style="max-width:260px"
            >

            <button
              type="button"
              onclick="downloadDiaryExcel()"
            >Download Excel</button>
          </div>
        </div>

        <div class="formgrid" style="margin:12px 0">
          <div class="field">
            <label for="diaryStatusFilter">Filter by Status</label>

            <select
              id="diaryStatusFilter"
              onchange="filterDiaryEntries()"
            >
              <option value="">All Statuses</option>
              ${statusOptions("")}
            </select>
          </div>
        </div>

        <p class="muted" style="font-size:12px">
          Excel download exports the entries currently shown after filtering.
        </p>

        <div class="tablewrap" id="diaryTable"></div>
      </div>
    `;

    renderDiaryTable(rows);
  };

  // Display diary table
  function renderDiaryTable(list) {
    const box = $("diaryTable");
    if (!box) return;

    visibleRows = list.slice();

    const count = $("diaryCount");
    if (count) count.textContent = list.length;

    box.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Description</th>
            <th>Action Taken</th>
            <th>Remarks</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>
          ${
            list.map(row => `
              <tr>
                <td>${displayDate(row.diary_date)}</td>

                <td style="white-space:pre-wrap;min-width:180px">
                  ${esc(getDescription(row))}
                </td>

                <td style="white-space:pre-wrap;min-width:160px">
                  ${esc(row.action_taken || "")}
                </td>

                <td style="white-space:pre-wrap;min-width:150px">
                  ${esc(row.remarks || "")}
                </td>

                <td>
                  <span class="badge ${getStatusClass(row.status || "Open")}">
                    ${esc(displayStatus(row.status))}
                  </span>
                </td>

                <td>
                  <div class="row" style="gap:5px;flex-wrap:wrap">
                    <button
                      type="button"
                      onclick="editDiaryEntry('${esc(row.id)}')"
                    >Edit</button>

                    <button
                      type="button"
                      class="danger"
                      onclick="deleteDiaryEntry('${esc(row.id)}')"
                    >Delete</button>
                  </div>
                </td>
              </tr>
            `).join("")
            ||
            '<tr><td colspan="6">No diary entries found.</td></tr>'
          }
        </tbody>
      </table>
    `;
  }

  // Search and status filter
  window.filterDiaryEntries = function () {
    const query = ($("diarySearch")?.value || "")
      .toLowerCase()
      .trim();

    const status = $("diaryStatusFilter")?.value || "";

    const filtered = rows.filter(row => {
      const searchable = [
        getDescription(row),
        row.action_taken,
        row.remarks,
        row.status
      ].join(" ").toLowerCase();

      return searchable.includes(query) &&
        (!status || (row.status || "Open") === status);
    });

    renderDiaryTable(filtered);
  };

  // Download CSV compatible with Microsoft Excel
  window.downloadDiaryExcel = function () {
    if (!visibleRows.length) {
      alert("There are no diary entries to download.");
      return;
    }

    const headers = [
      "Date",
      "Description",
      "Action Taken",
      "Remarks",
      "Status"
    ];

    const csvCell = value =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const lines = [
      headers,
      ...visibleRows.map(row => [
        row.diary_date || "",
        getDescription(row),
        row.action_taken || "",
        row.remarks || "",
        displayStatus(row.status)
      ])
    ].map(line => line.map(csvCell).join(","));

    const blob = new Blob(
      ["\uFEFF" + lines.join("\r\n")],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `Daily-Diary-${localDateKey()}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  };

  // Clear form
  window.resetDiaryForm = function () {
    editingId = null;

    if ($("diaryDate")) {
      $("diaryDate").value = localDateKey();
    }

    if ($("diaryDescription")) {
      $("diaryDescription").value = "";
    }

    if ($("diaryActionTaken")) {
      $("diaryActionTaken").value = "";
    }

    if ($("diaryRemarks")) {
      $("diaryRemarks").value = "";
    }

    if ($("diaryStatus")) {
      $("diaryStatus").value = "Open";
    }

    const button = document.querySelector(
      "#dailyDiary button.primary"
    );

    if (button) {
      button.textContent = "Save Diary";
    }
  };

  // Save or update diary entry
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
    const actionTaken = $("diaryActionTaken")?.value.trim() || "";
    const remarks = $("diaryRemarks")?.value.trim() || "";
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
      action_taken: actionTaken,
      remarks: remarks,
      status: status
    };

    const button = document.querySelector(
      "#dailyDiary button.primary"
    );

    if (button) button.disabled = true;

    try {
      let query;

      if (editingId) {
        query = database
          .from("daily_diary")
          .update(payload)
          .eq("id", editingId)
          .eq("organization_id", profile.organization_id)
          .eq("user_id", user.id);
      } else {
        query = database
          .from("daily_diary")
          .insert(payload);
      }

      const { error } = await query;

      if (error) throw error;

      alert(
        editingId
          ? "Diary updated successfully."
          : "Diary saved successfully."
      );

      window.resetDiaryForm();
      await window.renderDailyDiary();

    } catch (error) {
      console.error("Daily Diary save error:", error);
      alert("Unable to save Diary: " + error.message);

    } finally {
      if (button) button.disabled = false;
    }
  };

  // Edit diary entry
  window.editDiaryEntry = function (id) {
    const row = rows.find(
      item => String(item.id) === String(id)
    );

    if (!row) return;

    editingId = id;

    $("diaryDate").value = String(row.diary_date).slice(0, 10);
    $("diaryDescription").value = getDescription(row);
    $("diaryActionTaken").value = row.action_taken || "";
    $("diaryRemarks").value = row.remarks || "";

    $("diaryStatus").value = STATUSES.includes(row.status)
      ? row.status
      : "Open";

    const button = document.querySelector(
      "#dailyDiary button.primary"
    );

    if (button) {
      button.textContent = "Update Diary";
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  };

  // Delete diary entry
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
