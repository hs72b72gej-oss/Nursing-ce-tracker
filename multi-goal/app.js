(() => {
  "use strict";
  const C = window.NurseCE;
  const $ = id => document.getElementById(id);
  const key = "nurse-ce-tracker.v2";
  const fmt = new Intl.DateTimeFormat("en-US", { month:"short", day:"numeric", year:"numeric" });
  const date = iso => fmt.format(new Date(iso + "T12:00:00"));
  const esc = value => String(value).replace(/[&<>"']/g, ch =>
    ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[ch]);
  const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>';
  const count = (n, term) => n + " " + term + (n === 1 ? "" : "s");
  const credit = n => C.hours(n) + (n === 100 ? " contact hour" : " contact hours");
  const range = g => date(g.start) + " – " + date(g.end);
  const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)),
    b => b.toString(16).padStart(2, "0")).join("");
  const active = () => data.goals.find(g => g.id === current);
  const visible = () => C.filter(C.select(data, active()), $("query").value,
    $("proofFilter").value, $("sort").value);

  let data = C.empty(), current = "", lastSaved = null, temporary = false, toastTimer;
  let editId = "", goalId = "";
  function warn(message) {
    $("warning").hidden = false;
    $("warning").textContent = message;
  }
  function notify(message) {
    $("toast").textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $("toast").textContent = ""; }, 3500);
  }
  function problem(dialog, message = "") {
    const box = dialog.querySelector(".error");
    box.textContent = message;
    if (message) box.scrollIntoView({ block:"nearest" });
  }
  function load() {
    try {
      lastSaved = localStorage.getItem(key);
      if (lastSaved !== null) data = C.parseBackup(lastSaved);
    } catch {
      temporary = true;
      $("storage").textContent = "Temporary log. Download a backup before leaving this page.";
      warn("Saved data could not be opened. Changes will stay in this tab only. Existing browser data has been left untouched.");
    }
  }
  // Compare the stored version before writing, including after a restore in another tab.
  function save(next) {
    const checked = C.validate(next);
    const text = JSON.stringify(checked);
    if (new Blob([text]).size > C.maxBytes) throw new Error("Log is too large. Back it up and archive older courses.");
    if (!temporary) {
      let stored;
      try { stored = localStorage.getItem(key); } catch { stored = undefined; }
      if (stored !== lastSaved) throw new Error("Storage changed or is unavailable. Back up this tab, then reload.");
      try { localStorage.setItem(key, text); }
      catch { throw new Error("The browser could not save this change. Check available storage and back up your log."); }
      lastSaved = text;
    }
    data = checked;
  }
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) warn("Browser data changed in another tab. Reload to see the latest log.");
  });

  function clearFilters() {
    $("query").value = "";
    $("proofFilter").value = "any";
    $("sort").value = "recent";
  }
  function switchView(id) {
    current = id;
    clearFilters();
    render();
  }
  function render() {
    const goal = active();
    const stats = C.summary(C.select(data, goal), goal);
    $("view").innerHTML = '<option value="">All courses</option>' + data.goals.map(g =>
      '<option value="' + g.id + '">' + esc(g.name) + '</option>').join("");
    $("view").value = current;
    $("total").textContent = C.hours(stats.total);
    $("bar").hidden = !goal;
    if (goal) {
      const left = C.days(C.today(), goal.end);
      const starts = C.days(C.today(), goal.start);
      const timing = starts > 0 ? "Starts in " + count(starts, "day") :
        left < 0 ? "Cycle ended" : left === 0 ? "Ends today" : count(left,"day") + " left";
      $("unit").textContent = "of " + credit(goal.target);
      $("bar").firstElementChild.style.width = stats.percent + "%";
      $("progress").textContent = stats.percent + "% complete · " +
        (stats.remaining ? credit(stats.remaining) + " to go" : "Hours goal met") + " · " + count(stats.count,"course");
      $("cycle").innerHTML = "<h3>" + timing + "</h3><p>" + range(goal) + "</p>" +
        '<button class="bright" id="modify">' + icon("pen") + "Edit goal</button>";
      $("modify").onclick = () => goalEditor(goal);
    } else {
      $("unit").textContent = stats.total === 100 ? "contact hour" : "contact hours";
      $("progress").textContent = stats.count ? count(stats.count, "course") + " · Each course counted once" :
        "Your total will update as you log courses.";
      $("cycle").innerHTML = data.goals.length ?
        "<h3>" + count(data.goals.length, "renewal goal") + "</h3><p>Choose a goal in the All courses menu to see your progress.</p>" :
        "<h3>Working toward renewal?</h3><p>Use New goal to track hours for a license or certification.</p>";
    }
    $("certs").innerHTML = icon(stats.missing ? "box" : "shield") +
      (stats.count ? stats.missing ? count(stats.missing,"certificate") + " missing" : "All certificates on file" :
        "Mark certificates as you save them");
    renderLog();
  }

  function courseRows(rows, report) {
    return rows.map(c => {
      const details = [c.provider, c.topic].filter(Boolean).join(" · ");
      const proof = c.proof ? "On file" : "Missing";
      const finalCell = report ? '<td class="noteCell">' + esc(c.note) + "</td>" :
        '<td><button class="icon" data-edit="' + c.id + '" aria-label="Edit ' + esc(c.title) + '">' + icon("pen") + "</button></td>";
      return "<tr><td><strong>" + esc(c.title) + '</strong><span class="muted">' + esc(details) +
        '</span></td><td><time datetime="' + c.date + '">' + date(c.date) + "</time></td>" +
        '<td class="amount">' + C.hours(c.amount) + '</td><td><span class="badge' +
        (c.proof ? "" : " missing") + '">' + proof + "</span></td>" + finalCell + "</tr>";
    }).join("");
  }
  function table(rows, report = false) {
    return '<table aria-label="Continuing education courses"><thead><tr><th>Course &amp; provider</th><th>Completed</th>' +
      "<th>Hours</th><th>Certificate</th><th>" + (report ? "Notes" : "Edit") +
      "</th></tr></thead><tbody>" + courseRows(rows, report) + "</tbody></table>";
  }
  function renderLog() {
    const rows = visible(), total = C.summary(rows).total;
    $("csv").disabled = $("print").disabled = !rows.length;
    $("results").textContent = rows.length ? count(rows.length, "course") + " shown · " + credit(total) +
      " · Reports and CSV include only these rows." : "";
    if (rows.length) {
      $("list").innerHTML = table(rows);
    } else {
      const filtered = $("query").value.trim() || $("proofFilter").value !== "any";
      const other = current && data.courses.length;
      const [title, hint, action, fn] = filtered ?
        ["No courses match", "Try another search or certificate filter.", "Clear filters", () => { clearFilters(); renderLog(); }] :
        other ? ["No courses counted yet", "Edit an existing course to assign it to this goal. Check that its date falls within the cycle.", "View all courses", () => switchView("")] :
        ["Log your first course", "Enter the provider, completion date and contact hours from your certificate.", "Add first course", () => courseEditor()];
      $("list").innerHTML = '<div class="empty">' + icon(filtered ? "search" : "book") + "<h3>" +
        title + "</h3><p>" + hint + '</p><button id="emptyAction">' + action + "</button></div>";
      $("emptyAction").onclick = fn;
    }
    const goal = active();
    const filterText = [$("query").value.trim() ? "Search “" + $("query").value.trim() + "”" : "",
      $("proofFilter").value === "any" ? "" : "Certificate " + ($("proofFilter").value === "saved" ? "on file" : "missing")].filter(Boolean);
    $("report").innerHTML = "<h1>Nursing continuing education</h1><p><strong>" +
      (goal ? esc(goal.name) + " · " + range(goal) : "All courses") + "</strong></p>" +
      (filterText.length ? "<p>" + esc(filterText.join(" · ")) + "</p>" : "") +
      "<p>" + count(rows.length, "course") + " · " + credit(total) + " · Printed " + date(C.today()) +
      "</p>" + table(rows, true) + "<p>Personal record. Keep original certificates as evidence of completion.</p>";
  }

  function confirmChange(heading, text, verb, proceed) {
    $("confirmHeading").textContent = heading;
    $("confirmText").textContent = text;
    $("confirm").textContent = verb;
    $("confirm").onclick = () => { $("confirmDialog").close(); proceed(); };
    $("confirmDialog").showModal();
  }
  function writeRecord(group, record, id) {
    const items = data[group];
    return { ...data, [group]:id ? items.map(x => x.id === id ? record : x) : [...items, record] };
  }
  function deleteRecord(group, id, dialog) {
    const goal = group === "goals";
    confirmChange(goal ? "Delete this goal?" : "Delete this course?",
      goal ? "Courses stay in your log. Their assignments to this goal will be removed." :
        "The course will be removed from your log and every goal. This cannot be undone.", "Delete", () => {
        try {
          save(C.remove(data, group, id));
          dialog.close();
          switchView(goal ? "" : current);
          notify(goal ? "Goal deleted. Courses kept." : "Course deleted.");
        } catch (err) { problem(dialog, err.message); }
      });
  }
  function goalEditor(g) {
    goalId = g?.id || "";
    $("goalForm").reset();
    $("goalHeading").textContent = g ? "Edit goal" : "New goal";
    $("goalName").value = g?.name || "";
    $("target").value = g ? C.hours(g.target) : "";
    $("start").value = g?.start || "";
    $("end").value = g?.end || "";
    $("includeRow").hidden = !data.courses.length || Boolean(g);
    $("deleteGoal").hidden = !g;
    problem($("goalDialog"));
    $("goalDialog").showModal();
  }
  $("goalForm").onsubmit = event => {
    event.preventDefault();
    try {
      const record = { id:goalId || uid(), name:$("goalName").value, target:C.units($("target").value),
        start:$("start").value, end:$("end").value };
      const next = writeRecord("goals", record, goalId);
      if (!goalId && $("include").checked) {
        next.courses = next.courses.map(c => C.inCycle(c.date, record) ? { ...c, goals:[...c.goals, record.id] } : c);
      }
      save(next);
      $("goalDialog").close();
      switchView(record.id);
      notify("Goal saved.");
    } catch (err) { problem($("goalDialog"), err.message); }
  };
  $("deleteGoal").onclick = () => deleteRecord("goals", goalId, $("goalDialog"));

  function courseEditor(c) {
    editId = c?.id || "";
    $("courseForm").reset();
    $("courseHeading").textContent = c ? "Edit course" : "Add course";
    for (const field of ["title","provider","topic","note"]) $(field).value = c?.[field] || "";
    for (const field of ["provider","topic"]) {
      const sources = new Set(data.courses.map(item => item[field]).filter(Boolean));
      $(field + "s").innerHTML = Array.from(sources, v => '<option value="' + esc(v) + '"></option>').join("");
    }
    $("completed").max = C.today();
    $("completed").value = c?.date || C.today();
    $("amount").value = c ? C.hours(c.amount) : "";
    $("proof").checked = Boolean(c?.proof);
    $("deleteCourse").hidden = !c;
    $("links").hidden = !data.goals.length;
    const chosen = c ? c.goals : [current];
    $("options").innerHTML = data.goals.map(g =>
      '<label class="check"><input type="checkbox" value="' + g.id + '"' +
      (chosen.includes(g.id) ? " checked" : "") + "><span>" +
      esc(g.name) + '<br><small>' + range(g) + "</small></span></label>").join("");
    problem($("courseDialog"));
    $("courseDialog").showModal();
  }
  function saveCourse(record) {
    try {
      save(writeRecord("courses", record, editId));
      $("courseDialog").close();
      const counted = !current || (record.goals.includes(current) && C.inCycle(record.date, active()));
      switchView(counted ? current : "");
      notify(counted ? "Course saved." : "Saved in All courses, outside the selected goal.");
    } catch (err) { problem($("courseDialog"), err.message); }
  }
  $("courseForm").onsubmit = event => {
    event.preventDefault();
    try {
      const record = { id:editId || uid(), date:$("completed").value, amount:C.units($("amount").value),
        proof:$("proof").checked, goals:Array.from($("options").querySelectorAll("input:checked"), i => i.value) };
      for (const field of ["title","provider","topic","note"]) record[field] = $(field).value.trim();
      if (record.date > C.today()) throw new Error("Enter a completion date of today or earlier.");
      const duplicate = data.courses.some(c => c.id !== editId && c.date === record.date &&
        ["title","provider"].every(k => c[k].toLowerCase() === record[k].toLowerCase()));
      const outside = data.goals.filter(g => record.goals.includes(g.id) && !C.inCycle(record.date, g));
      const concerns = [];
      if (duplicate) concerns.push("A course with this title, provider and date already exists. Both entries will count.");
      if (outside.length) concerns.push("The completion date is outside these cycles, so the hours will not count toward " +
        outside.map(g => g.name).join(", ") + ".");
      if (concerns.length) confirmChange("Check this course", concerns.join(" "), "Save anyway", () => saveCourse(record));
      else saveCourse(record);
    } catch (err) { problem($("courseDialog"), err.message); }
  };
  $("deleteCourse").onclick = () => deleteRecord("courses", editId, $("courseDialog"));
  $("list").onclick = event => {
    const button = event.target.closest("[data-edit]");
    if (button) courseEditor(data.courses.find(c => c.id === button.dataset.edit));
  };

  function download(type, name, content) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "nurse-ce-" + C.today() + name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  $("download").onclick = () => download("application/json", "-multi-backup.json", JSON.stringify(data));
  $("csv").onclick = () => download("text/csv;charset=utf-8", "-courses.csv", "\uFEFF" + C.csv(visible(), data.goals));
  $("print").onclick = () => window.print();
  window.addEventListener("beforeprint", renderLog);
  $("backups").onclick = () => {
    problem($("backupDialog"));
    $("file").value = "";
    $("backupDialog").showModal();
  };
  $("file").onchange = async () => {
    const file = $("file").files[0];
    if (!file) return;
    const dialog = $("backupDialog");
    problem(dialog);
    try {
      if (file.size > C.maxBytes) throw new Error("Backup exceeds 5 MB.");
      const next = C.parseBackup(await file.text());
      if (!dialog.open || $("file").files[0] !== file) return;
      if (next.courses.some(c => c.date > C.today())) throw new Error("Backup includes a future completion date.");
      confirmChange("Replace your log?", "Restore " + count(next.courses.length, "course") + " and " +
        count(next.goals.length, "goal") + " in place of " + count(data.courses.length, "course") +
        " and " + count(data.goals.length, "goal") + ". This cannot be undone.", "Restore", () => {
        try {
          save(next);
          dialog.close();
          switchView("");
          notify("Backup restored.");
        } catch (err) { problem(dialog, err.message); }
      });
    } catch (err) { problem(dialog, err.message); }
    finally { if ($("file").files[0] === file) $("file").value = ""; }
  };

  for (const button of document.querySelectorAll("[data-close]")) {
    button.onclick = () => button.closest("dialog").close();
  }
  $("add").onclick = () => courseEditor();
  $("newGoal").onclick = () => goalEditor();
  $("view").onchange = () => switchView($("view").value);
  $("query").oninput = renderLog;
  $("proofFilter").onchange = $("sort").onchange = renderLog;
  load();
  render();
})();
