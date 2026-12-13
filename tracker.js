/* Shared by the browser and the dependency-free tests. */
'use strict';
const Tracker = (() => {
  function blank() {
    return { version: 1, cycle: null, courses: [] };
  }

  function text(value, limit, field) {
    if (typeof value !== 'string' || !value.trim() || value.length > limit ||
        /[\u0000-\u001F\u007F]/.test(value)) {
      throw new Error('Check the ' + field + ' and try again.');
    }
    return value.trim();
  }

  function date(value) {
    if (typeof value !== 'string' || !/^[1-9]\d{3}-\d\d-\d\d$/.test(value) ||
        !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value) {
      throw new Error('Enter a valid calendar date.');
    }
    return value;
  }

  function hours(value) {
    if (typeof value !== 'number' || !(value >= 0.01 && value <= 9999.99) ||
        Number(value.toFixed(2)) !== value) {
      throw new Error('Enter 0.01 to 9,999.99 hours with up to two decimal places.');
    }
    return value;
  }

  function cycle(value) {
    const { label, goal, start, end } = value;
    date(start);
    date(end);
    if (end < start) throw new Error('The renewal date must be on or after the start date.');
    return { label: text(label, 60, 'cycle name'), goal: hours(goal), start, end };
  }

  function course(value, today) {
    const { id, title, provider, completed, credit, proof } = value;
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(id) || typeof proof !== 'boolean') {
      throw new Error('This course has an invalid ID or certificate status.');
    }
    if (date(completed) > date(today)) throw new Error('Completion dates cannot be in the future.');
    return { id, title: text(title, 120, 'course title'), provider: text(provider, 100, 'provider'),
      completed, credit: hours(credit), proof };
  }

  function check(data, today) {
    if (data?.version !== 1 || !Array.isArray(data.courses) || data.courses.length > 10000) {
      throw new Error('Choose a Nursing CE Tracker backup with up to 10,000 courses.');
    }
    const ids = new Set();
    const courses = data.courses.map(item => {
      const record = course(item, today);
      if (ids.has(record.id)) throw new Error('This backup has duplicate course IDs.');
      ids.add(record.id);
      return record;
    });
    return { version: 1, cycle: data.cycle === null ? null : cycle(data.cycle), courses };
  }

  function inCycle(item, period) {
    return !period || (item.completed >= period.start && item.completed <= period.end);
  }

  function filter(data, scope = 'cycle', search = '', needsProof = false) {
    const needle = search.toLowerCase().trim();
    return data.courses.filter(item =>
      (scope === 'all' || inCycle(item, data.cycle)) &&
      (!needsProof || !item.proof) &&
      (item.title + ' ' + item.provider).toLowerCase().includes(needle)
    ).sort((a, b) => b.completed.localeCompare(a.completed) || a.title.localeCompare(b.title));
  }

  function totals(rows, period = null) {
    // Add integer hundredths to avoid accumulating binary rounding errors.
    const sum = rows.reduce((n, item) => n + Math.round(item.credit * 100), 0);
    const target = period ? Math.round(period.goal * 100) : null;
    return {
      earned: sum / 100,
      remaining: target === null ? null : Math.max(0, target - sum) / 100,
      percent: target === null ? null : Math.min(100, Math.floor(100 * sum / target)),
      missing: rows.filter(item => !item.proof).length
    };
  }

  function csv(rows) {
    function quote(value) {
      const raw = String(value);
      const safe = /^[\s\uFEFF]*[=+@-]/.test(raw) ? "'" + raw : raw;
      return '"' + safe.replaceAll('"', '""') + '"';
    }
    const table = [['Course', 'Provider', 'Completed', 'Contact hours', 'Certificate on file']];
    for (const r of rows) {
      table.push([r.title, r.provider, r.completed, r.credit, r.proof ? 'Yes' : 'No']);
    }
    return table.map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
  }
  return { blank, check, cycle, course, filter, totals, csv, inCycle };
})();
if (typeof module !== 'undefined') module.exports = Tracker;
