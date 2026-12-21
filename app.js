/* =========================================================
   STANDARD PLANNER - PAGE ROUTER & BOOTSTRAP
   app.js (Section 1 of 3)
   ========================================================= */

async function loadPage(page) {
  window.currentPage = page;

  document.querySelectorAll(".page").forEach((p) => p.classList.add("hidden"));

  let target = el(page);
  if (!target) {
    const mainContent =
      document.querySelector("main.content") ||
      document.querySelector(".layout") ||
      el("appView");
    if (mainContent) {
      target = document.createElement("section");
      target.id = page;
      target.className = "page";
      mainContent.appendChild(target);
    }
  }

  if (target) {
    target.classList.remove("hidden");
  }

  document.querySelectorAll("#sidebar .nav").forEach((btn) => {
    const isMatch =
      btn.dataset.page === page ||
      (btn.getAttribute("onclick") || "").includes(`'${page}'`);
    btn.classList.toggle("active", isMatch);
  });

  /* app.js (Section 2 of 3) */

  const routes = {
    adminConsole: typeof renderAdminConsole === "function" ? renderAdminConsole : null,
    dailyDiary:
      typeof window.renderDailyDiary === "function"
        ? window.renderDailyDiary
        : null,
    dashboard: typeof renderDashboard === "function" ? renderDashboard : null,
    calendar: typeof renderCalendar === "function" ? renderCalendar : null,
    notesReminders: typeof renderNotesReminders === "function" ? renderNotesReminders : null,
    followups: typeof renderFollowups === "function" ? renderFollowups : null,
    gantt:
      typeof renderGanttPage === "function"
        ? renderGanttPage
        : typeof renderDashboard === "function"
        ? renderDashboard
        : null,
    own: typeof renderOwn === "function" ? renderOwn : null,
    assign: typeof renderAssign === "function" ? renderAssign : null,
    assigned: typeof renderAssigned === "function" ? renderAssigned : null,
    byme: typeof renderByMe === "function" ? renderByMe : null,
    clarifications: typeof renderClarifications === "function" ? renderClarifications : null,
    history: typeof renderHistory === "function" ? renderHistory : null,
    reports: typeof renderReports === "function" ? renderReports : null,
    audits: typeof window.renderAudits === "function" ? window.renderAudits : null
  };

  const handler = routes[page];
  if (handler) {
    try {
      await handler();
    } catch (err) {
      console.error(`Error rendering "${page}":`, err);
      if (target) {
        target.innerHTML = `<div class="card">⚠️ ${esc(err.message || "Failed to load page")}</div>`;
      }
    }
  } else if (target) {
    target.innerHTML = `<div class="card">⚠️ Module for "<strong>${esc(page)}</strong>" is not loaded. Check script tags in <code>index.html</code>.</div>`;
  }
}

/* app.js (Section 3 of 3) */

function ensureAuditsNavigation() {
  const sidebar = document.getElementById("sidebar");
  if (!sidebar || sidebar.querySelector('[data-page="audits"]')) return;
  if (!sidebar.querySelector(".nav")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "nav";
  button.dataset.page = "audits";
  button.textContent = "🛡️ Audits";
  button.addEventListener("click", () => loadPage("audits"));
  sidebar.appendChild(button);
}

document.addEventListener("DOMContentLoaded", () => {
  const sidebar = document.getElementById("sidebar");
  if (sidebar) {
    new MutationObserver(ensureAuditsNavigation).observe(sidebar, { childList: true, subtree: true });
    ensureAuditsNavigation();
  }
  const userForm = el("userLoginForm");
  if (userForm) {
    userForm.addEventListener("submit", handleUserLogin);
  }

  const adminForm = el("adminLoginForm");
  if (adminForm) {
    adminForm.addEventListener("submit", handleAdminLogin);
  }

  if (typeof initAuth === "function") {
    initAuth();
  }
  ensureAuditsNavigation();
});
window.addEventListener("load", ensureAuditsNavigation);
