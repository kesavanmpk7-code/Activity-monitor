const routes = {
  dashboard: () => typeof renderDashboard === "function" && renderDashboard(),
  own: () => typeof renderOwn === "function" && renderOwn(),
  assign: () => typeof renderAssign === "function" && renderAssign(),
  assigned: () => typeof renderAssigned === "function" && renderAssigned(),
  byme: () => typeof renderByMe === "function" && renderByMe(),
  clarifications: () => typeof renderClarifications === "function" && renderClarifications(),
  history: () => typeof renderHistory === "function" && renderHistory(),
  projects: () => typeof renderProjects === "function" && renderProjects(),
  calendar: () => typeof renderCalendar === "function" && renderCalendar(),
  gantt: () => typeof renderGantt === "function" && renderGantt(),
  milestones: () => typeof renderMilestones === "function" && renderMilestones(),
  meetings: () => typeof renderMeetings === "function" && renderMeetings(),
  reports: () => typeof renderReports === "function" && renderReports(),
  users: () => typeof renderUsers === "function" && renderUsers(),
  security: () => typeof renderSecurity === "function" && renderSecurity(),
  settings: () => typeof renderSettings === "function" && renderSettings()
};

function loadPage(page) {
  document.querySelectorAll(".nav").forEach((b) => b.classList.toggle("active", b.dataset.page === page));
  document.querySelectorAll(".page").forEach((p) => p.classList.add("hidden"));
  const target = el(page);
  if (target) target.classList.remove("hidden");
  if (routes[page]) routes[page]();
}

document.querySelectorAll(".nav").forEach((b) => {
  b.addEventListener("click", () => loadPage(b.dataset.page));
});

if (typeof initAuth === "function") {
  initAuth();
}
