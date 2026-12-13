/* The same calculation and validation code runs in the browser and in Node tests. */
(function (root) {
  "use strict";
  const version = 2;
  const maxBytes = 5 * 1024 * 1024;
  const empty = () => ({ version, goals: [], courses: [] });
  const assert = (ok, reason) => { if (!ok) throw new Error(reason); };

  // Store hundredths of a contact hour so that adding decimals is exact.
  function units(input) {
    const value = String(input).trim();
    assert(/^(?:\d{1,4}(?:\.\d{0,2})?|\.\d{1,2})$/.test(value),
      "Enter contact hours with up to two decimal places.");
    const [whole, fraction = ""] = value.split(".");
    const total = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    assert(total > 0, "Hours must be greater than zero.");
    return total;
  }
  const hours = n => String(n / 100);
  const dateOK = d => typeof d === "string" && /^(19|20|21)\d\d-\d\d-\d\d$/.test(d)
    && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
  function today(now = new Date()) {
    return [now.getFullYear(), String(now.getMonth()+1).padStart(2,"0"),
      String(now.getDate()).padStart(2,"0")].join("-");
  }
  const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 86400000;
  const inCycle = (date, goal) => date >= goal.start && date <= goal.end;
  function label(value, max, required = true) {
    assert(typeof value === "string" && value.trim().length <= max && (!required || value.trim()),
      "Check all required text and field lengths.");
    return value.trim();
  }
  function id(value) {
    assert(typeof value === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(value), "Invalid record ID.");
    return value;
  }
  function credit(value) {
    assert(Number.isInteger(value) && value > 0 && value <= 999999, "Invalid contact hours.");
    return value;
  }

  // Build a fresh object from known keys. An invalid import must never partially replace the log.
  function validate(data) {
    assert(data && data.version === version && Array.isArray(data.courses) && Array.isArray(data.goals),
      "Choose a Nurse CE Tracker JSON backup.");
    const seen = new Set(), names = new Set(), goalIds = new Set();
    function unique(record) {
      assert(record && typeof record === "object", "Invalid record.");
      const key = id(record.id);
      assert(!seen.has(key), "The log contains duplicate IDs.");
      seen.add(key);
      return key;
    }
    const goals = data.goals.map(g => {
      const key = unique(g);
      const name = label(g.name, 60);
      assert(!names.has(name.toLowerCase()), "Use a different goal name for each cycle.");
      assert(dateOK(g.start) && dateOK(g.end) && g.start <= g.end,
        "Check the cycle dates. The end must be on or after the start.");
      names.add(name.toLowerCase());
      goalIds.add(key);
      return { id: key, name, start:g.start, end:g.end, target: credit(g.target) };
    });
    const courses = data.courses.map(c => {
      const key = unique(c);
      assert(dateOK(c.date), "Check the course date.");
      assert(typeof c.proof === "boolean", "Invalid certificate status.");
      assert(Array.isArray(c.goals) && c.goals.every(g => goalIds.has(g)) &&
        new Set(c.goals).size === c.goals.length, "Check the goal assignments.");
      return { id:key, title:label(c.title,140), provider:label(c.provider,100),
        topic:label(c.topic,60,false), date:c.date, amount:credit(c.amount), proof:c.proof,
        note:label(c.note,500,false), goals:[...c.goals] };
    });
    return { version, goals, courses };
  }
  // Import the original one-cycle tracker without touching its storage.
  function fromSingleCycle(data) {
    assert(Array.isArray(data.courses) && data.courses.length <= 10000 && !("goals" in data),
      "Invalid single-cycle backup.");
    const g = data.cycle;
    const goalId = "_imported_cycle";
    assert(g === null || (g && typeof g.goal === "number"), "Check the original renewal goal.");
    const goals = g ? [{ id:goalId, name:g.label, start:g.start, end:g.end, target:units(g.goal) }] : [];
    const courses = data.courses.map(c => {
      assert(c && typeof c.credit === "number", "Check the original course hours.");
      return { id:c.id, title:c.title, provider:c.provider, date:c.completed, amount:units(c.credit),
        topic:"", note:"", proof:c.proof, goals:g && inCycle(c.completed, g) ? [goalId] : [] };
    });
    return { version, goals, courses };
  }
  function parseBackup(text) {
    assert(new TextEncoder().encode(text).byteLength <= maxBytes, "Backup exceeds 5 MB.");
    let data;
    try { data = JSON.parse(text); } catch { throw new Error("This file is not valid JSON."); }
    return validate(data?.version === 1 ? fromSingleCycle(data) : data);
  }
  function select(data, goal) {
    return data.courses.filter(c => !goal || (c.goals.includes(goal.id) && inCycle(c.date, goal)));
  }
  function summary(courses, goal) {
    const total = courses.reduce((n,c) => n + c.amount, 0);
    return { total, count:courses.length, missing:courses.filter(c => !c.proof).length,
      remaining:goal ? Math.max(0,goal.target - total) : null,
      percent:goal ? Math.min(100, Math.floor(100 * total / goal.target)) : null };
  }
  function filter(courses, query = "", proof = "any", order = "recent") {
    const q = query.toLowerCase().trim();
    return courses.filter(c => (proof === "any" || c.proof === (proof === "saved"))
      && [c.title, c.provider, c.topic, c.note].some(t => t.toLowerCase().includes(q)))
      .sort((a,b) => (order === "hours" ? b.amount - a.amount : 0)
        || (order === "oldest" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date))
        || a.title.localeCompare(b.title));
  }
  function remove(data, collection, key) {
    if (collection === "goals") {
      return { version, goals:data.goals.filter(g => g.id !== key),
        courses:data.courses.map(c => ({ ...c, goals:c.goals.filter(g => g !== key) })) };
    }
    return { ...data, courses:data.courses.filter(c => c.id !== key) };
  }
  function csv(courses, goals) {
    // Quote all fields, double embedded quotes and neutralize spreadsheet formulas.
    function cell(input) {
      let value = String(input);
      if (/^[\s\u0000-\u001f]*[=+@-]/.test(value)) value = "'" + value;
      return '"' + value.replace(/"/g, '""') + '"';
    }
    const rows = [["Completed","Course","Provider","Contact hours","Topic","Certificate on file",
      "Assigned goals within date range","Notes"]];
    for (const c of courses) {
      rows.push([c.date, c.title, c.provider, hours(c.amount), c.topic, c.proof ? "Yes" : "No",
        goals.filter(g => c.goals.includes(g.id) && inCycle(c.date,g)).map(g => g.name).join(" | "), c.note]);
    }
    return rows.map(r => r.map(cell).join(",")).join("\r\n") + "\r\n";
  }
  const api = { empty, units, hours, dateOK, today, days, inCycle, validate, parseBackup,
    maxBytes, select, summary, filter, remove, csv };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.NurseCE = api;
})(globalThis);
