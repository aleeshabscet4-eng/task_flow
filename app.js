/* =========================================================
   TaskFlow — App logic
   ========================================================= */

const state = {
  route: "dashboard",
  searchTerm: "",
};

const ROUTES_BY_ROLE = {
  admin: [
    { id: "dashboard", label: "Dashboard", icon: "▦" },
    { id: "projects", label: "Projects", icon: "▤" },
    { id: "tasks", label: "All Tasks", icon: "☰" },
    { id: "kanban", label: "Kanban Board", icon: "▥" },
    { id: "calendar", label: "Calendar", icon: "▧" },
    { id: "team", label: "Team & Users", icon: "◍" },
    { id: "reports", label: "Reports", icon: "▩" },
  ],
  manager: [
    { id: "dashboard", label: "Dashboard", icon: "▦" },
    { id: "projects", label: "Projects", icon: "▤" },
    { id: "tasks", label: "Team Tasks", icon: "☰" },
    { id: "kanban", label: "Kanban Board", icon: "▥" },
    { id: "calendar", label: "Calendar", icon: "▧" },
    { id: "reports", label: "Reports", icon: "▩" },
  ],
  member: [
    { id: "dashboard", label: "Dashboard", icon: "▦" },
    { id: "tasks", label: "My Tasks", icon: "☰" },
    { id: "kanban", label: "Kanban Board", icon: "▥" },
    { id: "calendar", label: "Calendar", icon: "▧" },
  ],
};

const TODAY = new Date("2026-08-19");

/* ---------------- Utilities ---------------- */
function slug(s){ return s.toLowerCase().replace(/\s+/g,""); }
function fmtDate(d){
  return new Date(d).toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" });
}
function daysUntil(d){
  const diff = Math.ceil((new Date(d) - TODAY) / 86400000);
  return diff;
}
function initials(name){ return name.split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase(); }

function visibleTasksForCurrentUser(){
  const u = DB.currentUser;
  if (u.role === "admin") return DB.tasks;
  if (u.role === "manager") return DB.getTasksManagedBy(u.id);
  return DB.getTasksFor(u.id);
}

function applySearch(list){
  if (!state.searchTerm) return list;
  const q = state.searchTerm.toLowerCase();
  return list.filter(t =>
    t.title.toLowerCase().includes(q) ||
    t.id.toLowerCase().includes(q) ||
    (DB.getProject(t.projectId)?.name || "").toLowerCase().includes(q) ||
    (DB.getUser(t.assigneeId)?.name || "").toLowerCase().includes(q)
  );
}

/* ---------------- Login screen ---------------- */
function renderLogin(){
  const grid = document.getElementById("roleGrid");
  grid.innerHTML = DB.users.map(u => `
    <button class="role-option" data-id="${u.id}">
      <div class="avatar">${u.avatar}</div>
      <div class="meta">
        <strong>${u.name}</strong>
        <span>${u.role} · ${u.dept}</span>
      </div>
    </button>
  `).join("");

  let selected = null;
  grid.querySelectorAll(".role-option").forEach(btn => {
    btn.addEventListener("click", () => {
      grid.querySelectorAll(".role-option").forEach(b => b.classList.remove("selected"));
      btn.classList.add("selected");
      selected = btn.dataset.id;
      document.getElementById("loginBtn").disabled = false;
    });
  });

  document.getElementById("loginBtn").addEventListener("click", () => {
    if (!selected) return;
    DB.currentUser = DB.getUser(selected);
    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("app").classList.add("active");
    initAppShell();
    navigate("dashboard");
  });
}

/* ---------------- App shell (sidebar / topbar) ---------------- */
function initAppShell(){
  const u = DB.currentUser;
  document.getElementById("sideAvatar").textContent = u.avatar;
  document.getElementById("sideName").textContent = u.name;
  document.getElementById("sideRole").textContent = u.role;

  const nav = document.getElementById("navList");
  nav.innerHTML = ROUTES_BY_ROLE[u.role].map(r => `
    <button class="nav-item" data-route="${r.id}">
      <span class="icon">${r.icon}</span> ${r.label}
    </button>
  `).join("");
  nav.querySelectorAll(".nav-item").forEach(btn => {
    btn.addEventListener("click", () => navigate(btn.dataset.route));
  });

  document.getElementById("logoutBtn").addEventListener("click", () => {
    DB.currentUser = null;
    document.getElementById("app").classList.remove("active");
    document.getElementById("loginScreen").style.display = "flex";
  });

  document.getElementById("menuToggle").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    state.searchTerm = e.target.value;
    if (state.route === "tasks" || state.route === "dashboard") render();
  });

  document.getElementById("bellBtn").addEventListener("click", () => {
    document.getElementById("notifPanel").classList.toggle("open");
  });
  document.addEventListener("click", (e) => {
    const wrap = document.querySelector(".bell-wrap");
    if (wrap && !wrap.contains(e.target)) document.getElementById("notifPanel").classList.remove("open");
  });

  document.getElementById("newTaskBtn").addEventListener("click", () => openTaskModal(null));
  document.getElementById("taskModalClose").addEventListener("click", closeTaskModal);
  document.getElementById("taskModalOverlay").addEventListener("click", (e) => {
    if (e.target.id === "taskModalOverlay") closeTaskModal();
  });

  renderNotifications();
}

function navigate(route){
  state.route = route;
  document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.route === route));
  document.getElementById("sidebar").classList.remove("open");
  render();
}

/* ---------------- Notifications ---------------- */
function renderNotifications(){
  const u = DB.currentUser;
  const list = DB.notifications.filter(n => n.userId === u.id).sort((a,b)=> new Date(b.date)-new Date(a.date));
  const unread = list.filter(n => !n.read).length;
  document.getElementById("bellDot").style.display = unread ? "block" : "none";

  const el = document.getElementById("notifList");
  el.innerHTML = list.length ? list.map(n => `
    <div class="notif-item ${n.read ? "" : "unread"}">
      ${n.text}
      <span class="date">${fmtDate(n.date)}</span>
    </div>
  `).join("") : `<div class="empty-state">No notifications yet.</div>`;
}

/* ---------------- Router / render ---------------- */
function render(){
  const u = DB.currentUser;
  const titleMap = {
    dashboard: "Dashboard", projects: "Projects", tasks: u.role === "member" ? "My Tasks" : "Tasks",
    kanban: "Kanban Board", calendar: "Calendar", team: "Team & Users", reports: "Reports",
  };
  document.getElementById("pageTitle").textContent = titleMap[state.route] || "Dashboard";
  document.getElementById("pageSub").textContent = `Signed in as ${u.name} · ${u.role}`;

  const root = document.getElementById("viewRoot");
  const renderers = {
    dashboard: renderDashboard, projects: renderProjects, tasks: renderTasksList,
    kanban: renderKanban, calendar: renderCalendar, team: renderTeam, reports: renderReports,
  };
  root.innerHTML = "";
  (renderers[state.route] || renderDashboard)(root);
}

/* ---------------- Dashboard ---------------- */
function renderDashboard(root){
  const u = DB.currentUser;
  const tasks = visibleTasksForCurrentUser();
  const completed = tasks.filter(t => t.status === "Completed").length;
  const pending = tasks.filter(t => !["Completed","Cancelled"].includes(t.status)).length;
  const overdue = tasks.filter(t => DB.isOverdue(t)).length;
  const dueToday = tasks.filter(t => t.deadline === "2026-08-19" && !["Completed","Cancelled"].includes(t.status)).length;

  let statCards = "";
  if (u.role === "admin"){
    statCards = `
      <div class="stat-card"><div class="num">${DB.users.length}</div><div class="label">Total employees</div></div>
      <div class="stat-card blue"><div class="num">${DB.projects.length}</div><div class="label">Total projects</div></div>
      <div class="stat-card"><div class="num">${tasks.length}</div><div class="label">Total tasks</div></div>
      <div class="stat-card teal"><div class="num">${completed}</div><div class="label">Completed</div></div>
      <div class="stat-card"><div class="num">${pending}</div><div class="label">Pending</div></div>
      <div class="stat-card red"><div class="num">${overdue}</div><div class="label">Overdue</div></div>
    `;
  } else if (u.role === "manager"){
    statCards = `
      <div class="stat-card"><div class="num">${tasks.length}</div><div class="label">Assigned tasks</div></div>
      <div class="stat-card teal"><div class="num">${completed}</div><div class="label">Completed</div></div>
      <div class="stat-card"><div class="num">${pending}</div><div class="label">Pending</div></div>
      <div class="stat-card red"><div class="num">${overdue}</div><div class="label">Overdue</div></div>
      <div class="stat-card blue"><div class="num">${dueToday}</div><div class="label">Due today</div></div>
    `;
  } else {
    statCards = `
      <div class="stat-card"><div class="num">${tasks.length}</div><div class="label">My tasks</div></div>
      <div class="stat-card blue"><div class="num">${dueToday}</div><div class="label">Due today</div></div>
      <div class="stat-card teal"><div class="num">${completed}</div><div class="label">Completed</div></div>
      <div class="stat-card red"><div class="num">${overdue}</div><div class="label">Overdue</div></div>
    `;
  }

  const recent = applySearch(tasks).slice().sort((a,b)=> new Date(b.createdAt)-new Date(a.createdAt)).slice(0,6);

  root.innerHTML = `
    <div class="stat-grid">${statCards}</div>
    <div class="section">
      <div class="section-head">
        <h2>${u.role === "member" ? "My recent tasks" : "Recent activity"}</h2>
        <a class="link" href="#" data-nav="tasks">View all →</a>
      </div>
      <div id="recentTaskList"></div>
    </div>
  `;
  const listEl = root.querySelector("#recentTaskList");
  listEl.innerHTML = recent.length ? recent.map(ticketHTML).join("") : `<div class="empty-state">No tasks to show.</div>`;
  attachTicketClicks(listEl);
  root.querySelector('[data-nav="tasks"]').addEventListener("click", (e) => { e.preventDefault(); navigate("tasks"); });
}

/* ---------------- Ticket-stub card renderer ---------------- */
function ticketHTML(t){
  const assignee = DB.getUser(t.assigneeId);
  const project = DB.getProject(t.projectId);
  const overdue = DB.isOverdue(t);
  const statusClass = "status-" + slug(t.status);
  const prClass = "p-" + t.priority.toLowerCase();
  return `
    <div class="ticket" data-id="${t.id}">
      <div class="ticket-tab ${prClass}"></div>
      <div class="ticket-body">
        <div class="ticket-top">
          <span class="ticket-id">${t.id}</span>
          <span class="tag ${statusClass}">${t.status}</span>
        </div>
        <div class="ticket-title">${t.title}</div>
        <div class="ticket-meta">
          <span class="assignee-chip"><span class="av">${assignee.avatar}</span> ${assignee.name}</span>
          <span>${project ? project.name : "—"}</span>
          <span class="${overdue ? "tag overdue" : ""}">${overdue ? "Overdue" : "Due " + fmtDate(t.deadline)}</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${t.progress}%"></div></div>
      </div>
    </div>
  `;
}
function attachTicketClicks(container){
  container.querySelectorAll(".ticket").forEach(el => {
    el.addEventListener("click", () => openTaskModal(el.dataset.id));
  });
}

/* ---------------- Tasks list view ---------------- */
function renderTasksList(root){
  const tasks = applySearch(visibleTasksForCurrentUser());
  root.innerHTML = `
    <div class="section-head">
      <h2>${tasks.length} task${tasks.length !== 1 ? "s" : ""}</h2>
      <div style="display:flex; gap:8px;">
        <select id="filterStatus" class="filter-select"></select>
        <select id="filterPriority" class="filter-select"></select>
      </div>
    </div>
    <div id="taskListWrap"></div>
  `;
  const statusSel = root.querySelector("#filterStatus");
  statusSel.innerHTML = `<option value="">All statuses</option>` + DB.statuses.map(s=>`<option value="${s}">${s}</option>`).join("");
  const prioSel = root.querySelector("#filterPriority");
  prioSel.innerHTML = `<option value="">All priorities</option>` + DB.priorities.map(p=>`<option value="${p}">${p}</option>`).join("");
  [statusSel, prioSel].forEach(sel => {
    Object.assign(sel.style, { background:"var(--surface)", color:"var(--text)", border:"1px solid var(--border)", borderRadius:"8px", padding:"8px 10px", fontSize:"13px" });
    sel.addEventListener("change", refresh);
  });

  function refresh(){
    let filtered = tasks;
    if (statusSel.value) filtered = filtered.filter(t => t.status === statusSel.value);
    if (prioSel.value) filtered = filtered.filter(t => t.priority === prioSel.value);
    const wrap = root.querySelector("#taskListWrap");
    wrap.innerHTML = filtered.length ? filtered.map(ticketHTML).join("") : `<div class="empty-state">No tasks match your filters.</div>`;
    attachTicketClicks(wrap);
  }
  refresh();
}

/* ---------------- Kanban ---------------- */
function renderKanban(root){
  const tasks = applySearch(visibleTasksForCurrentUser());
  const columns = ["Not Started","Assigned","In Progress","Under Review","Revision Required","Completed"];
  root.innerHTML = `<div class="kanban-board">${columns.map(col => `
    <div class="kanban-col" data-status="${col}">
      <div class="kanban-col-head">
        <h3>${col}</h3>
        <span class="count">${tasks.filter(t=>t.status===col).length}</span>
      </div>
      <div class="kanban-cards" data-status-target="${col}"></div>
    </div>
  `).join("")}</div>`;

  columns.forEach(col => {
    const colEl = root.querySelector(`.kanban-col[data-status="${col}"]`);
    const cardsEl = colEl.querySelector(".kanban-cards");
    const colTasks = tasks.filter(t => t.status === col);
    cardsEl.innerHTML = colTasks.map(t => {
      const html = ticketHTML(t);
      return html.replace('class="ticket"', 'class="ticket kanban-card" draggable="true"');
    }).join("");
    attachTicketClicks(cardsEl);

    cardsEl.querySelectorAll(".kanban-card").forEach(card => {
      card.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", card.dataset.id);
        setTimeout(()=>card.classList.add("dragging"), 0);
      });
      card.addEventListener("dragend", () => card.classList.remove("dragging"));
    });

    colEl.addEventListener("dragover", (e) => { e.preventDefault(); colEl.classList.add("drag-over"); });
    colEl.addEventListener("dragleave", () => colEl.classList.remove("drag-over"));
    colEl.addEventListener("drop", (e) => {
      e.preventDefault();
      colEl.classList.remove("drag-over");
      const id = e.dataTransfer.getData("text/plain");
      const task = DB.tasks.find(t => t.id === id);
      if (task && task.status !== col){
        task.status = col;
        if (col === "Completed") task.progress = 100;
        render();
      }
    });
  });
}

/* ---------------- Calendar ---------------- */
function renderCalendar(root){
  const tasks = visibleTasksForCurrentUser();
  const year = 2026, month = 7; // August (0-indexed)
  const first = new Date(year, month, 1);
  const startDow = first.getDay();
  const daysInMonth = new Date(year, month+1, 0).getDate();
  const dows = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

  let cells = "";
  for (let i=0;i<startDow;i++) cells += `<div class="cal-day empty"></div>`;
  for (let d=1; d<=daysInMonth; d++){
    const dateStr = `2026-08-${String(d).padStart(2,"0")}`;
    const dayTasks = tasks.filter(t => t.deadline === dateStr);
    const isToday = d === 19;
    cells += `
      <div class="cal-day ${isToday ? "today":""}">
        <div class="daynum">${d}</div>
        ${dayTasks.map(t => `<span class="cal-pill ${DB.isOverdue(t)?"overdue":""}" data-id="${t.id}" title="${t.title}">${t.title}</span>`).join("")}
      </div>`;
  }

  root.innerHTML = `
    <div class="section-head"><h2>August 2026</h2></div>
    <div class="cal-grid">
      ${dows.map(d=>`<div class="cal-dow">${d}</div>`).join("")}
      ${cells}
    </div>
  `;
  root.querySelectorAll(".cal-pill").forEach(p => p.addEventListener("click", () => openTaskModal(p.dataset.id)));
}

/* ---------------- Projects ---------------- */
function renderProjects(root){
  const u = DB.currentUser;
  let projects = DB.projects;
  if (u.role === "manager") projects = projects.filter(p => p.managerId === u.id);

  root.innerHTML = `
    <div class="card-surface">
      <table class="data-table">
        <thead><tr>
          <th>Project</th><th>Manager</th><th>Team</th><th>Progress</th><th>Status</th><th>Due</th>
        </tr></thead>
        <tbody id="projTbody"></tbody>
      </table>
    </div>
  `;
  const tbody = root.querySelector("#projTbody");
  tbody.innerHTML = projects.map(p => {
    const pTasks = DB.getTasksByProject(p.id);
    const done = pTasks.filter(t=>t.status==="Completed").length;
    const pct = pTasks.length ? Math.round((done/pTasks.length)*100) : 0;
    const mgr = DB.getUser(p.managerId);
    return `
      <tr>
        <td><strong>${p.name}</strong><br><span style="color:var(--muted); font-size:12px;">${p.description}</span></td>
        <td>${mgr.name}</td>
        <td>${p.team.map(id=>DB.getUser(id).avatar).join(", ")}</td>
        <td style="width:140px;">
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span style="font-size:11px; color:var(--muted);">${pct}%</span>
        </td>
        <td><span class="tag status-${slug(p.status)}">${p.status}</span></td>
        <td style="font-family:var(--font-mono); font-size:12px;">${fmtDate(p.dueDate)}</td>
      </tr>
    `;
  }).join("");
}

/* ---------------- Team (admin) ---------------- */
function renderTeam(root){
  root.innerHTML = `
    <div class="card-surface">
      <table class="data-table">
        <thead><tr><th>Name</th><th>Role</th><th>Department</th><th>Active tasks</th></tr></thead>
        <tbody>
          ${DB.users.map(u => `
            <tr>
              <td><span class="assignee-chip"><span class="av">${u.avatar}</span> ${u.name}</span></td>
              <td style="text-transform:capitalize;">${u.role}</td>
              <td>${u.dept}</td>
              <td>${DB.getTasksFor(u.id).filter(t=>!["Completed","Cancelled"].includes(t.status)).length}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* ---------------- Reports ---------------- */
function renderReports(root){
  const tasks = visibleTasksForCurrentUser();
  const byStatus = DB.statuses.map(s => ({ s, n: tasks.filter(t=>t.status===s).length }));
  const onTime = tasks.filter(t => t.status === "Completed").length;
  const overdue = tasks.filter(t => DB.isOverdue(t)).length;

  root.innerHTML = `
    <div class="section">
      <div class="section-head"><h2>Status breakdown</h2></div>
      <div class="card-surface" style="padding:16px 18px; display:flex; flex-direction:column; gap:10px;">
        ${byStatus.map(({s,n}) => `
          <div>
            <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;">
              <span>${s}</span><span style="color:var(--muted);">${n}</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${tasks.length ? (n/tasks.length*100) : 0}%"></div></div>
          </div>
        `).join("")}
      </div>
    </div>
    <div class="stat-grid">
      <div class="stat-card teal"><div class="num">${onTime}</div><div class="label">Completed tasks</div></div>
      <div class="stat-card red"><div class="num">${overdue}</div><div class="label">Overdue tasks</div></div>
      <div class="stat-card"><div class="num">${tasks.length}</div><div class="label">Total in scope</div></div>
    </div>
    <button class="btn-accent" id="exportBtn">⬇ Export CSV</button>
  `;
  root.querySelector("#exportBtn").addEventListener("click", () => exportCSV(tasks));
}

function exportCSV(tasks){
  const rows = [["Task ID","Title","Project","Assignee","Priority","Status","Progress","Deadline"]];
  tasks.forEach(t => rows.push([t.id, t.title, DB.getProject(t.projectId)?.name || "", DB.getUser(t.assigneeId)?.name || "", t.priority, t.status, t.progress + "%", t.deadline]));
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type:"text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "taskflow-report.csv"; a.click();
  URL.revokeObjectURL(url);
}

/* ---------------- Task modal (view / edit / create) ---------------- */
function openTaskModal(taskId){
  const overlay = document.getElementById("taskModalOverlay");
  const title = document.getElementById("taskModalTitle");
  const body = document.getElementById("taskModalBody");
  const isNew = !taskId;
  const task = isNew ? null : DB.tasks.find(t => t.id === taskId);
  const canManage = ["admin","manager"].includes(DB.currentUser.role);

  title.textContent = isNew ? "Create new task" : task.id;

  const projectOptions = DB.projects.map(p => `<option value="${p.id}" ${task && task.projectId===p.id?"selected":""}>${p.name}</option>`).join("");
  const assigneeOptions = DB.users.filter(u=>u.role==="member").map(u => `<option value="${u.id}" ${task && task.assigneeId===u.id?"selected":""}>${u.name}</option>`).join("");
  const priorityOptions = DB.priorities.map(p => `<option value="${p}" ${task && task.priority===p?"selected":""}>${p}</option>`).join("");
  const statusOptions = DB.statuses.map(s => `<option value="${s}" ${task && task.status===s?"selected":""}>${s}</option>`).join("");

  body.innerHTML = `
    <div class="field">
      <label>Title</label>
      <input id="f-title" type="text" value="${task ? task.title.replace(/"/g,'&quot;') : ""}" placeholder="Task title" ${!canManage && !isNew ? "disabled":""}>
    </div>
    <div class="field">
      <label>Description</label>
      <textarea id="f-desc" ${!canManage && !isNew ? "disabled":""}>${task ? task.description : ""}</textarea>
    </div>
    <div class="field-row">
      <div class="field">
        <label>Project</label>
        <select id="f-project" ${!canManage ? "disabled":""}>${projectOptions}</select>
      </div>
      <div class="field">
        <label>Assignee</label>
        <select id="f-assignee" ${!canManage ? "disabled":""}>${assigneeOptions}</select>
      </div>
    </div>
    <div class="field-row">
      <div class="field">
        <label>Priority</label>
        <select id="f-priority" ${!canManage ? "disabled":""}>${priorityOptions}</select>
      </div>
      <div class="field">
        <label>Status</label>
        <select id="f-status">${statusOptions}</select>
      </div>
    </div>
    <div class="field-row">
      <div class="field">
        <label>Start date</label>
        <input id="f-start" type="date" value="${task ? task.startDate : "2026-08-19"}" ${!canManage ? "disabled":""}>
      </div>
      <div class="field">
        <label>Due date</label>
        <input id="f-due" type="date" value="${task ? (task.dueDate || task.deadline) : "2026-08-24"}" ${!canManage ? "disabled":""}>
      </div>
    </div>
    <div class="field">
      <label>Deadline</label>
      <input id="f-deadline" type="date" value="${task ? task.deadline : "2026-08-26"}" ${!canManage ? "disabled":""}>
    </div>
    ${!isNew ? `
      <div class="field">
        <label>Progress</label>
        <input id="f-progress" type="range" min="0" max="100" value="${task.progress}">
      </div>
      <div>
        <label style="display:block; font-size:12px; color:var(--muted); margin-bottom:8px;">Comments</label>
        <div class="comment-list" id="commentList"></div>
        <div class="comment-input">
          <input id="commentInput" type="text" placeholder="Add a comment…">
          <button class="btn-accent" id="commentSend">Send</button>
        </div>
      </div>
    ` : ""}
    <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:6px;">
      ${!isNew && canManage ? `<button class="btn-accent" style="background:var(--red-dim); color:var(--red);" id="deleteTaskBtn">Cancel task</button>` : ""}
      <button class="btn-accent" id="saveTaskBtn">${isNew ? "Create task" : "Save changes"}</button>
    </div>
  `;

  if (!isNew){
    const progressField = body.querySelector("#f-progress").closest(".field");
    const lbl = progressField.querySelector("label");
    const updateLbl = () => lbl.textContent = `Progress (${body.querySelector("#f-progress").value}%)`;
    updateLbl();
    body.querySelector("#f-progress").addEventListener("input", updateLbl);

    renderComments(task);
    body.querySelector("#commentSend").addEventListener("click", () => {
      const input = body.querySelector("#commentInput");
      if (!input.value.trim()) return;
      task.comments.push({ author: DB.currentUser.id, text: input.value.trim(), date: "2026-08-19" });
      input.value = "";
      renderComments(task);
    });

    const del = body.querySelector("#deleteTaskBtn");
    if (del) del.addEventListener("click", () => {
      task.status = "Cancelled";
      closeTaskModal();
      render();
    });
  }

  body.querySelector("#saveTaskBtn").addEventListener("click", () => {
    const vals = {
      title: body.querySelector("#f-title").value.trim() || "Untitled task",
      description: body.querySelector("#f-desc").value,
      projectId: body.querySelector("#f-project").value,
      assigneeId: body.querySelector("#f-assignee").value,
      priority: body.querySelector("#f-priority").value,
      status: body.querySelector("#f-status").value,
      startDate: body.querySelector("#f-start").value,
      dueDate: body.querySelector("#f-due").value,
      deadline: body.querySelector("#f-deadline").value,
    };
    if (!vals.deadline){
      showToast("Select a task deadline.");
      return;
    }
    if (isNew){
      const newTask = {
        id: DB.nextTaskId(),
        ...vals,
        createdBy: DB.currentUser.id,
        createdAt: "2026-08-19",
        progress: 0,
        comments: [],
      };
      DB.tasks.push(newTask);
      DB.notifications.push({ id: "n"+Date.now(), userId: vals.assigneeId, text: `New task assigned: ${vals.title}`, date:"2026-08-19", read:false });
    } else {
      Object.assign(task, vals);
      task.progress = parseInt(body.querySelector("#f-progress").value, 10);
    }
    closeTaskModal();
    render();
    renderNotifications();
  });

  overlay.classList.add("open");
}

function renderComments(task){
  const el = document.getElementById("commentList");
  el.innerHTML = task.comments.length ? task.comments.map(c => `
    <div class="comment">
      <span class="who">${DB.getUser(c.author).name}</span>
      <span class="when">${fmtDate(c.date)}</span>
      <div class="txt">${c.text}</div>
    </div>
  `).join("") : `<div class="empty-state" style="padding:14px;">No comments yet.</div>`;
}

function closeTaskModal(){
  document.getElementById("taskModalOverlay").classList.remove("open");
}

/* ---------------- Boot ---------------- */
renderLogin();

/* ================= Role-based completion layer ================= */
function showToast(message){ const t=document.getElementById('toast'); if(!t)return; t.textContent=message; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),2200); }
function canCreateTasks(){ return DB.currentUser && ['admin','manager'].includes(DB.currentUser.role); }
function canManageTask(task){ const u=DB.currentUser; return u.role==='admin' || (u.role==='manager' && DB.getProject(task.projectId)?.managerId===u.id); }
function canUpdateOwnTask(task){ return DB.currentUser.role==='member' && task.assigneeId===DB.currentUser.id; }
function allowedProjects(){ const u=DB.currentUser; return u.role==='admin'?DB.projects:DB.projects.filter(p=>p.managerId===u.id); }

const _oldInit=initAppShell;
initAppShell=function(){ _oldInit(); const b=document.getElementById('newTaskBtn'); b.style.display=canCreateTasks()?'inline-flex':'none'; };

function renderDashboard(root){
 const u=DB.currentUser, tasks=visibleTasksForCurrentUser(), completed=tasks.filter(t=>t.status==='Completed').length, pending=tasks.filter(t=>!['Completed','Cancelled'].includes(t.status)).length, overdue=tasks.filter(t=>DB.isOverdue(t)).length, dueToday=tasks.filter(t=>t.deadline==='2026-08-19'&&!['Completed','Cancelled'].includes(t.status)).length;
 let cards='';
 if(u.role==='admin') cards=`<div class="stat-card"><div class="num">${DB.users.length}</div><div class="label">Total employees</div></div><div class="stat-card blue"><div class="num">${DB.users.filter(x=>x.role==='manager').length}</div><div class="label">Total managers</div></div><div class="stat-card"><div class="num">${DB.projects.length}</div><div class="label">Total projects</div></div><div class="stat-card teal"><div class="num">${completed}</div><div class="label">Completed tasks</div></div><div class="stat-card red"><div class="num">${overdue}</div><div class="label">Overdue tasks</div></div><div class="stat-card blue"><div class="num">${tasks.length}</div><div class="label">Active system tasks</div></div>`;
 else if(u.role==='manager') cards=`<div class="stat-card"><div class="num">${tasks.length}</div><div class="label">Team tasks</div></div><div class="stat-card teal"><div class="num">${completed}</div><div class="label">Completed</div></div><div class="stat-card"><div class="num">${pending}</div><div class="label">Pending</div></div><div class="stat-card red"><div class="num">${overdue}</div><div class="label">Overdue</div></div><div class="stat-card blue"><div class="num">${dueToday}</div><div class="label">Due today</div></div>`;
 else cards=`<div class="stat-card"><div class="num">${tasks.length}</div><div class="label">My assigned tasks</div></div><div class="stat-card blue"><div class="num">${dueToday}</div><div class="label">Due today</div></div><div class="stat-card teal"><div class="num">${completed}</div><div class="label">Completed</div></div><div class="stat-card"><div class="num">${pending}</div><div class="label">Pending</div></div><div class="stat-card red"><div class="num">${overdue}</div><div class="label">Overdue</div></div>`;
 const recent=applySearch(tasks).slice().sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,6);
 root.innerHTML=`<div class="stat-grid">${cards}</div><div class="section"><div class="section-head"><h2>${u.role==='member'?'My recent tasks':'Recent activity'}</h2><a class="link" href="#" data-nav="tasks">View all →</a></div><div id="recentTaskList"></div></div>`;
 const list=root.querySelector('#recentTaskList'); list.innerHTML=recent.length?recent.map(ticketHTML).join(''):`<div class="empty-state">No tasks to show.</div>`; attachTicketClicks(list); root.querySelector('[data-nav="tasks"]').onclick=e=>{e.preventDefault();navigate('tasks')};
}

function renderProjects(root){ const u=DB.currentUser; let projects=u.role==='admin'?DB.projects:DB.projects.filter(p=>p.managerId===u.id); root.innerHTML=`<div class="section-head"><h2>${u.role==='admin'?'All projects':'My projects'}</h2></div><div class="card-surface"><table class="data-table"><thead><tr><th>Project</th><th>Manager</th><th>Team</th><th>Progress</th><th>Status</th><th>Due</th></tr></thead><tbody>${projects.map(p=>{const ts=DB.getTasksByProject(p.id), done=ts.filter(t=>t.status==='Completed').length,pct=ts.length?Math.round(done/ts.length*100):0,m=DB.getUser(p.managerId);return `<tr><td><strong>${p.name}</strong><br><span style="color:var(--muted);font-size:12px;">${p.description}</span></td><td>${m.name}</td><td>${p.team.map(id=>DB.getUser(id).avatar).join(', ')}</td><td style="width:140px;"><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><span style="font-size:11px;color:var(--muted);">${pct}%</span></td><td><span class="tag status-${slug(p.status)}">${p.status}</span></td><td>${fmtDate(p.dueDate)}</td></tr>`}).join('')}</tbody></table></div>`; }

function openTaskModal(taskId){
 const overlay=document.getElementById('taskModalOverlay'), title=document.getElementById('taskModalTitle'), body=document.getElementById('taskModalBody'); const isNew=!taskId, task=isNew?null:DB.tasks.find(t=>t.id===taskId), u=DB.currentUser;
 if(isNew&&!canCreateTasks()){showToast('Team members cannot create tasks.');return;} if(task&&!canManageTask(task)&&!canUpdateOwnTask(task)){showToast('You do not have access to this task.');return;}
 title.textContent=isNew?'Create new task':task.id;
 const projects=allowedProjects(); const projectId=task?.projectId||projects[0]?.id||''; const members=(pid)=>DB.getProjectMembers(pid).map(id=>DB.getUser(id)).filter(Boolean);
 const canManage=!task||canManageTask(task), canOwn=task&&canUpdateOwnTask(task);
 body.innerHTML=`<div class="field"><label>Title</label><input id="f-title" value="${task?task.title.replace(/"/g,'&quot;'):''}" ${canManage?'':'disabled'}></div><div class="field"><label>Description</label><textarea id="f-desc" ${canManage?'':'disabled'}>${task?.description||''}</textarea></div><div class="field-row"><div class="field"><label>Project</label><select id="f-project" ${canManage?'':'disabled'}>${projects.map(p=>`<option value="${p.id}" ${p.id===projectId?'selected':''}>${p.name}</option>`).join('')}</select></div><div class="field"><label>Assignee</label><select id="f-assignee" ${canManage?'':'disabled'}></select></div></div><div class="field-row"><div class="field"><label>Priority</label><select id="f-priority" ${canManage?'':'disabled'}>${DB.priorities.map(p=>`<option ${task?.priority===p?'selected':''}>${p}</option>`).join('')}</select></div><div class="field"><label>Status</label><select id="f-status">${DB.statuses.map(s=>`<option ${task?.status===s?'selected':''}>${s}</option>`).join('')}</select></div></div><div class="field-row"><div class="field"><label>Start date</label><input id="f-start" type="date" value="${task?.startDate||'2026-08-19'}" ${canManage?'':'disabled'}></div><div class="field"><label>Deadline</label><input id="f-deadline" type="date" value="${task?.deadline||'2026-08-26'}" ${canManage?'':'disabled'}></div></div>${task?`<div class="field"><label id="progressLabel">Progress (${task.progress}%)</label><input id="f-progress" type="range" min="0" max="100" value="${task.progress}"></div><div class="field"><label>Attachments / submission</label><input id="f-file" type="file" multiple><div id="fileList">${(task.attachments||[]).map(x=>`<span class="tag">${x}</span>`).join(' ')||'<span class="sub">No files attached</span>'}</div></div><div><label style="display:block;font-size:12px;color:var(--muted);margin-bottom:8px;">Comments</label><div class="comment-list" id="commentList"></div><div class="comment-input"><input id="commentInput" placeholder="Add a comment…"><button class="btn-accent" id="commentSend">Send</button></div></div><div class="field"><label>Activity history</label><div class="history-list">${(task.history||[]).slice().reverse().map(h=>`<div>${h.action} · ${DB.getUser(h.by)?.name||'System'} · ${fmtDate(h.date)}</div>`).join('')||'<span class="sub">No activity yet</span>'}</div></div>`:''}<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:10px;">${task&&canManage?`<button class="btn-accent" style="background:var(--red-dim);color:var(--red);" id="deleteTaskBtn">Cancel task</button>`:''}<button class="btn-accent" id="saveTaskBtn">${isNew?'Create task':canOwn?'Update my task':'Save changes'}</button></div>`;
 const ass=body.querySelector('#f-assignee'); function fillAssignees(){const opts=members(body.querySelector('#f-project').value); ass.innerHTML=opts.map(x=>`<option value="${x.id}" ${(task?.assigneeId===x.id)?'selected':''}>${x.name}</option>`).join(''); if(task&&canOwn)ass.value=task.assigneeId;} fillAssignees(); body.querySelector('#f-project').onchange=fillAssignees;
 if(task){ body.querySelector('#f-progress').oninput=e=>body.querySelector('#progressLabel').textContent=`Progress (${e.target.value}%)`; renderComments(task); body.querySelector('#commentSend').onclick=()=>{const i=body.querySelector('#commentInput');if(!i.value.trim())return;task.comments.push({author:u.id,text:i.value.trim(),date:'2026-08-19'});task.history=task.history||[];task.history.push({action:'Comment added',by:u.id,date:'2026-08-19'});i.value='';renderComments(task)}; body.querySelector('#f-file').onchange=e=>{task.attachments=[...(task.attachments||[]),...Array.from(e.target.files).map(f=>f.name)];body.querySelector('#fileList').innerHTML=task.attachments.map(x=>`<span class="tag">${x}</span>`).join(' ');}; const del=body.querySelector('#deleteTaskBtn');if(del)del.onclick=()=>{task.status='Cancelled';task.history=task.history||[];task.history.push({action:'Task cancelled',by:u.id,date:'2026-08-19'});closeTaskModal();render();}; }
 body.querySelector('#saveTaskBtn').onclick=()=>{const vals={title:body.querySelector('#f-title').value.trim()||'Untitled task',description:body.querySelector('#f-desc').value,projectId:body.querySelector('#f-project').value,assigneeId:body.querySelector('#f-assignee').value,priority:body.querySelector('#f-priority').value,status:body.querySelector('#f-status').value,startDate:body.querySelector('#f-start').value,deadline:body.querySelector('#f-deadline').value}; if(isNew){const nt={id:DB.nextTaskId(),...vals,createdBy:u.id,createdAt:'2026-08-19',progress:0,comments:[],attachments:[],history:[{action:'Task created and assigned',by:u.id,date:'2026-08-19'}]};DB.tasks.push(nt);DB.notifications.push({id:'n'+Date.now(),userId:vals.assigneeId,text:`New task assigned: ${vals.title}`,date:'2026-08-19',read:false});}else if(canManage){Object.assign(task,vals);task.progress=+body.querySelector('#f-progress').value;task.history=task.history||[];task.history.push({action:'Task updated',by:u.id,date:'2026-08-19'});}else{task.status=body.querySelector('#f-status').value;task.progress=+body.querySelector('#f-progress').value;task.history=task.history||[];task.history.push({action:'Progress/status updated',by:u.id,date:'2026-08-19'});if(task.status==='Under Review')DB.notifications.push({id:'n'+Date.now(),userId:task.createdBy,text:`Task submitted for review: ${task.title}`,date:'2026-08-19',read:false});} saveNow();closeTaskModal();render();renderNotifications();showToast('Changes saved successfully');}; overlay.classList.add('open');
}

function renderKanban(root){ const tasks=applySearch(visibleTasksForCurrentUser()), cols=['Not Started','Assigned','In Progress','Under Review','Revision Required','Completed']; const draggable=DB.currentUser.role!=='member'; root.innerHTML=`<div class="kanban-board">${cols.map(c=>`<div class="kanban-col" data-status="${c}"><div class="kanban-col-head"><h3>${c}</h3><span class="count">${tasks.filter(t=>t.status===c).length}</span></div><div class="kanban-cards">${tasks.filter(t=>t.status===c).map(t=>ticketHTML(t).replace('class="ticket"',`class="ticket kanban-card" ${draggable?'draggable="true"':''}`)).join('')}</div></div>`).join('')}</div>`; root.querySelectorAll('.kanban-cards').forEach(c=>attachTicketClicks(c)); if(!draggable)return; root.querySelectorAll('.kanban-card').forEach(card=>card.ondragstart=e=>e.dataTransfer.setData('text/plain',card.dataset.id)); root.querySelectorAll('.kanban-col').forEach(col=>{col.ondragover=e=>e.preventDefault();col.ondrop=e=>{e.preventDefault();const t=DB.tasks.find(x=>x.id===e.dataTransfer.getData('text/plain'));if(t&&canManageTask(t)){t.status=col.dataset.status;t.history=t.history||[];t.history.push({action:`Moved to ${t.status}`,by:DB.currentUser.id,date:'2026-08-19'});if(t.status==='Completed')t.progress=100;saveNow();render();}}}); }



/* ---------------- Animated background particles ---------------- */
function initAnimatedBackground(){
  const canvas=document.getElementById('particleCanvas');
  if(!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx=canvas.getContext('2d');
  let particles=[]; let raf;
  const palette=['rgba(242,169,59,0.65)','rgba(63,193,176,0.55)','rgba(91,141,239,0.45)'];
  function resize(){
    const dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.floor(innerWidth*dpr);canvas.height=Math.floor(innerHeight*dpr);
    canvas.style.width=innerWidth+'px';canvas.style.height=innerHeight+'px';ctx.setTransform(dpr,0,0,dpr,0,0);
    const count=Math.max(32,Math.min(90,Math.floor((innerWidth*innerHeight)/22000)));
    particles=Array.from({length:count},(_,i)=>({x:Math.random()*innerWidth,y:Math.random()*innerHeight,r:1+Math.random()*2.2,vx:(Math.random()-.5)*.28,vy:(Math.random()-.5)*.28,c:palette[i%palette.length]}));
  }
  function draw(){
    ctx.clearRect(0,0,innerWidth,innerHeight);
    for(const p of particles){p.x+=p.vx;p.y+=p.vy;if(p.x<-10)p.x=innerWidth+10;if(p.x>innerWidth+10)p.x=-10;if(p.y<-10)p.y=innerHeight+10;if(p.y>innerHeight+10)p.y=-10;ctx.beginPath();ctx.fillStyle=p.c;ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();}
    for(let i=0;i<particles.length;i++)for(let j=i+1;j<particles.length;j++){const a=particles[i],b=particles[j],dx=a.x-b.x,dy=a.y-b.y,d=dx*dx+dy*dy;if(d<13000){ctx.beginPath();ctx.strokeStyle='rgba(255,255,255,'+(0.08*(1-d/13000))+')';ctx.lineWidth=.7;ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}}
    raf=requestAnimationFrame(draw);
  }
  resize();draw();window.addEventListener('resize',resize,{passive:true});window.addEventListener('beforeunload',()=>cancelAnimationFrame(raf),{once:true});
}

/* ---------------- Application startup ---------------- */
function startTaskFlow() {
  if (!window.DB) {
    console.error("TaskFlow data layer failed to load.");
    return;
  }

  // Always start with a clean login state when the page is opened.
  DB.currentUser = null;

  const loginScreen = document.getElementById("loginScreen");
  const appShell = document.getElementById("app");
  const loginButton = document.getElementById("loginBtn");

  if (loginScreen) loginScreen.style.display = "flex";
  if (appShell) appShell.classList.remove("active");

  // Start the decorative background independently from application functionality.
  initAnimatedBackground();

  // renderLogin creates the role cards and enables the button after a role is selected.
  renderLogin();

  // Extra fallback: if a browser keeps an old disabled state, restore it correctly.
  if (loginButton) {
    loginButton.disabled = !document.querySelector(".role-option.selected");
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startTaskFlow);
} else {
  startTaskFlow();
}

/* ================= Final persistence + admin management layer ================= */
ROUTES_BY_ROLE.admin.find(r=>r.id==='team').label='User Management';
function saveNow(){ DB.save&&DB.save(); }
function readLocalFiles(files,done){const list=Array.from(files||[]); if(!list.length)return done([]); let left=list.length,out=[]; list.forEach(f=>{const r=new FileReader();r.onload=()=>{out.push({name:f.name,type:f.type,size:f.size,dataUrl:r.result});if(--left===0)done(out)};r.onerror=()=>{if(--left===0)done(out)};r.readAsDataURL(f)});}
function renderTeam(root){ if(DB.currentUser.role!=='admin'){root.innerHTML='<div class="empty-state">Access denied.</div>';return;} root.innerHTML=`<div class="section-head"><h2>User Management</h2><button class="btn-accent" id="addUserBtn">+ Add user</button></div><div class="card-surface"><table class="data-table"><thead><tr><th>Name</th><th>Role</th><th>Department</th><th>Actions</th></tr></thead><tbody>${DB.users.map(u=>`<tr><td><span class="assignee-chip"><span class="av">${u.avatar}</span>${u.name}</span></td><td><span class="tag">${u.role}</span></td><td>${u.dept}</td><td><button class="btn-secondary editUser" data-id="${u.id}">Edit</button> <button class="btn-secondary deleteUser" data-id="${u.id}">Delete</button></td></tr>`).join('')}</tbody></table></div>`; root.querySelector('#addUserBtn').onclick=()=>openUserModal(); root.querySelectorAll('.editUser').forEach(b=>b.onclick=()=>openUserModal(b.dataset.id)); root.querySelectorAll('.deleteUser').forEach(b=>b.onclick=()=>{const id=b.dataset.id;if(id===DB.currentUser.id)return showToast('You cannot delete the signed-in user.');if(confirm('Delete this user?')){DB.users=DB.users.filter(u=>u.id!==id);DB.projects.forEach(p=>{p.team=p.team.filter(x=>x!==id);if(p.managerId===id)p.managerId='';});DB.tasks=DB.tasks.filter(t=>t.assigneeId!==id);saveNow();render();}}); }
function openUserModal(id){const old=id&&DB.getUser(id),o=document.getElementById('taskModalOverlay'),title=document.getElementById('taskModalTitle'),b=document.getElementById('taskModalBody');title.textContent=old?'Edit user':'Add user';b.innerHTML=`<div class="field"><label>Full name</label><input id="u-name" value="${old?.name||''}"></div><div class="field-row"><div class="field"><label>Role</label><select id="u-role">${['admin','manager','member'].map(r=>`<option value="${r}" ${old?.role===r?'selected':''}>${r}</option>`).join('')}</select></div><div class="field"><label>Department</label><input id="u-dept" value="${old?.dept||'Web Development'}"></div></div><button class="btn-accent" id="saveUser">Save user</button>`;b.querySelector('#saveUser').onclick=()=>{const name=b.querySelector('#u-name').value.trim();if(!name)return showToast('Enter a user name.');const user={id:old?.id||'u'+Date.now(),name,role:b.querySelector('#u-role').value,dept:b.querySelector('#u-dept').value.trim()||'General',avatar:initials(name)};if(old)Object.assign(old,user);else DB.users.push(user);saveNow();o.classList.remove('open');render();};o.classList.add('open');}
function renderProjects(root){const u=DB.currentUser;let ps=u.role==='admin'?DB.projects:u.role==='manager'?DB.projects.filter(p=>p.managerId===u.id):DB.projects.filter(p=>p.team.includes(u.id));root.innerHTML=`<div class="section-head"><h2>${u.role==='admin'?'All projects':u.role==='manager'?'My projects':'Assigned projects'}</h2>${u.role==='admin'?'<button class="btn-accent" id="createProjectBtn">+ Create project</button>':''}</div><div class="card-surface"><table class="data-table"><thead><tr><th>Project</th><th>Manager</th><th>Team</th><th>Progress</th><th>Status</th><th>Due</th><th>Files</th></tr></thead><tbody>${ps.map(p=>{const ts=DB.getTasksByProject(p.id),done=ts.filter(t=>t.status==='Completed').length,pct=ts.length?Math.round(done/ts.length*100):0,m=DB.getUser(p.managerId);return `<tr><td><strong>${p.name}</strong><br><span style="color:var(--muted);font-size:12px">${p.description}</span></td><td>${m?.name||'Unassigned'}</td><td>${p.team.map(id=>DB.getUser(id)?.avatar||'?').join(', ')}</td><td><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>${pct}%</td><td><span class="tag">${p.status}</span></td><td>${fmtDate(p.dueDate)}</td><td><button class="btn-secondary projectFiles" data-id="${p.id}">Files (${(p.attachments||[]).length})</button></td></tr>`}).join('')}</tbody></table></div>`;root.querySelector('#createProjectBtn')?.addEventListener('click',openProjectModal);root.querySelectorAll('.projectFiles').forEach(b=>b.onclick=()=>openProjectFiles(b.dataset.id));}
function openProjectModal(){const o=document.getElementById('taskModalOverlay'),title=document.getElementById('taskModalTitle'),b=document.getElementById('taskModalBody');const mgr=DB.users.filter(u=>u.role==='manager'),mem=DB.users.filter(u=>u.role==='member');title.textContent='Create project';b.innerHTML=`<div class="field"><label>Project name</label><input id="p-name"></div><div class="field"><label>Description</label><textarea id="p-desc"></textarea></div><div class="field"><label>Manager</label><select id="p-manager">${mgr.map(x=>`<option value="${x.id}">${x.name}</option>`).join('')}</select></div><div class="field"><label>Team members</label>${mem.map(x=>`<label style="display:block;margin:5px 0"><input type="checkbox" value="${x.id}"> ${x.name}</label>`).join('')}</div><div class="field-row"><div class="field"><label>Start date</label><input id="p-start" type="date" value="2026-08-19"></div><div class="field"><label>Due date</label><input id="p-due" type="date"></div></div><div class="field-row"><div class="field"><label>Deadline</label><input id="p-deadline" type="date"></div><div class="field"><label>PDF / Images</label><input id="p-files" type="file" multiple accept="application/pdf,image/*"></div></div><button class="btn-accent" id="saveProject">Create project</button>`;b.querySelector('#saveProject').onclick=()=>{const name=b.querySelector('#p-name').value.trim();const projectDeadline=b.querySelector('#p-deadline').value;if(!name)return showToast('Enter a project name.');if(!projectDeadline)return showToast('Select a project deadline.');const project={id:'p'+Date.now(),name,description:b.querySelector('#p-desc').value,managerId:b.querySelector('#p-manager').value,team:Array.from(b.querySelectorAll('input[type=checkbox]:checked')).map(x=>x.value),startDate:b.querySelector('#p-start').value||'2026-08-19',dueDate:b.querySelector('#p-due').value||projectDeadline,deadline:projectDeadline,status:'Not Started',attachments:[]};readLocalFiles(b.querySelector('#p-files').files,files=>{project.attachments=files;DB.projects.push(project);saveNow();o.classList.remove('open');render();});};o.classList.add('open');}
function openProjectFiles(id){const p=DB.getProject(id),o=document.getElementById('taskModalOverlay'),title=document.getElementById('taskModalTitle'),b=document.getElementById('taskModalBody'),admin=DB.currentUser.role==='admin';title.textContent=p.name+' files';b.innerHTML=`<div id="projectFileList">${(p.attachments||[]).map(a=>`<p><a href="${a.dataUrl}" target="_blank">${a.name}</a></p>`).join('')||'<p>No files attached.</p>'}</div>${admin?'<div class="field"><label>Add PDF / images</label><input id="addProjectFiles" type="file" multiple accept="application/pdf,image/*"></div><button class="btn-accent" id="uploadProjectFiles">Upload files</button>':''}`;b.querySelector('#uploadProjectFiles')?.addEventListener('click',()=>readLocalFiles(b.querySelector('#addProjectFiles').files,files=>{p.attachments=[...(p.attachments||[]),...files];saveNow();o.classList.remove('open');render();}));o.classList.add('open');}
function renderKanban(root){const tasks=applySearch(visibleTasksForCurrentUser()),cols=['Not Started','Assigned','In Progress','Under Review','Revision Required','Completed','Cancelled'];root.innerHTML=`<div class="kanban-board">${cols.map(c=>`<div class="kanban-col" data-status="${c}"><div class="kanban-col-head"><h3>${c}</h3><span class="count">${tasks.filter(t=>t.status===c).length}</span></div><div class="kanban-cards">${tasks.filter(t=>t.status===c).map(ticketHTML).join('')}</div></div>`).join('')}</div>`;root.querySelectorAll('.kanban-cards').forEach(attachTicketClicks);}
// Persist task changes made by existing UI without changing the restored Calendar/Reports layout.
document.addEventListener('click',()=>setTimeout(()=>{if(DB.currentUser)saveNow()},0));
