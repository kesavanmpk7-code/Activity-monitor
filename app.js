const routes = {
  dashboard: renderDashboard,
  own: renderOwn,
  assign: renderAssign,
  assigned: renderAssigned,
  byme: renderByMe,
  clarifications: renderClarifications,
  history: renderHistory,
  projects: renderProjects,
  calendar: renderCalendar,
  gantt: renderGantt,
  milestones: renderMilestones,
  meetings: renderMeetings,
  reports: renderReports,
  users: renderUsers,
  security: renderSecurity,
  settings: renderSettings
};

function loadPage(page) {
  document.querySelectorAll(".nav").forEach((b) => b.classList.toggle("active", b.dataset.page === page));
  document.querySelectorAll(".page").forEach((p) => p.classList.add("hidden"));
  const target = el(page);
  if (target) target.classList.remove("hidden");
  if (typeof routes[page] === "function") {
    routes[page]();
  }
}

document.querySelectorAll(".nav").forEach((b) => {
  b.addEventListener("click", () => loadPage(b.dataset.page));
});

window.addEventListener("DOMContentLoaded", () => {
  if (typeof initAuth === "function") initAuth();
});
