'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const put = (id, value) => { $(id).textContent = value; };
  const storageKey = 'nursing-ce-tracker-v1';
  let data = Tracker.blank();
  let shown = [];
  let editId = null;
  let pending = null;
  let lastRead = null;
  let messageTimer;
  const fmt = n => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const day = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US',
    { month: 'short', day: 'numeric', year: 'numeric' });
  function newId() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }
  function today() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function notify(message) {
    put('status', message);
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => put('status', ''), 4400);
  }
  function warning(message) {
    $('warning').hidden = !message;
    put('warning', message);
  }
  function error(id, message) {
    $(id).querySelector('.error').textContent = message;
  }
  function load() {
    try {
      lastRead = localStorage.getItem(storageKey);
    } catch {
      warning('Storage is disabled. Enable browser storage or open this tracker in a regular browser to save changes.');
      return;
    }
    if (lastRead === null) return;
    try {
      data = Tracker.check(JSON.parse(lastRead), today());
    } catch {
      warning('Existing data could not be read. Only a confirmed backup restore can replace it.');
      for (const id of ['add','settings','download-backup']) $(id).disabled = true;
    }
  }
  function save(next) {
    const checked = Tracker.check(next, today());
    const serialized = JSON.stringify(checked);
    try {
      if (localStorage.getItem(storageKey) !== lastRead) {
        warning('The log changed in another tab. Reload this page before editing or exporting.');
        throw new Error('conflict');
      }
      localStorage.setItem(storageKey, serialized);
    } catch (err) {
      if (err.message === 'conflict') throw new Error('Reload to see the latest changes before saving.');
      throw new Error('Could not save. Enable browser storage or free up space before trying again.');
    }
    lastRead = serialized;
    data = checked;
    warning('');
    for (const id of ['add','settings','download-backup']) $(id).disabled = false;
  }

  function draw() {
    const period = data.cycle;
    const active = Tracker.filter(data);
    const { earned, remaining, percent, missing } = Tracker.totals(active, period);
    put('cycle-label', period ? period.label : 'All courses');
    put('dates', period ? day(period.start) + ' – ' + day(period.end) : '');
    put('settings-label', period ? 'Edit goal' : 'Set goal');
    put('total', fmt(earned));
    put('goal', period ? 'of ' + fmt(period.goal) : '');
    $('progress').hidden = !period;
    $('progress').value = percent || 0;
    put('balance', !period ? 'Set a renewal period and a contact hour goal.'
      : remaining ? fmt(remaining) + ' hr remaining · ' + percent + '% of goal'
        : 'Contact hour goal reached');
    put('onfile', active.length - missing);
    put('of', 'of ' + active.length);
    put('proof-detail', !active.length ? 'Mark certificates as you collect them.'
      : !missing ? 'All courses have a certificate on file.'
        : missing + (missing === 1 ? ' certificate to collect.' : ' certificates to collect.'));
    $('show-missing').hidden = !missing;
    $('scope').hidden = !period;
    $('providers').replaceChildren(...Array.from(new Set(data.courses.map(c => c.provider))).sort().map(p => new Option(p, p)));
    showRows();
  }
  function cell(row, value) {
    const td = row.insertCell();
    td.append(value);
    return td;
  }
  function showRows() {
    shown = Tracker.filter(data, $('scope').value, $('search').value, $('missing').checked);
    $('records').hidden = !shown.length;
    $('empty').hidden = !!shown.length;
    $('export').disabled = !shown.length;
    $('rows').replaceChildren();
    if (!shown.length) {
      const hasRecords = !!data.courses.length;
      put('empty-title', hasRecords ? 'No courses match this view' : 'Log your first course');
      put('empty-hint', hasRecords ? 'Try another search or show all dates and certificates.'
        : 'Add the title, provider, completion date and contact hours from your certificate.');
      $('reset').hidden = !hasRecords;
    }
    const frag = document.createDocumentFragment();
    for (const course of shown) {
      const row = document.createElement('tr');
      const title = document.createElement('strong');
      title.textContent = course.title;
      const provider = document.createElement('small');
      provider.textContent = course.provider;
      cell(row, title).append(provider);
      cell(row, day(course.completed));
      cell(row, fmt(course.credit));
      const tag = document.createElement('span');
      tag.className = course.proof ? 'tag' : 'tag missing';
      tag.textContent = course.proof ? 'On file' : 'Missing';
      cell(row, tag);
      const edit = document.createElement('button');
      edit.className = 'icon';
      edit.setAttribute('aria-label', 'Edit ' + course.title);
      edit.append($('settings').querySelector('svg').cloneNode(true));
      edit.onclick = () => openCourse(course);
      cell(row, edit);
      frag.append(row);
    }
    $('rows').append(frag);
    put('count', data.courses.length ? 'Showing ' + shown.length + ' of ' + data.courses.length +
      (data.courses.length === 1 ? ' course' : ' courses') + ' · ' + fmt(Tracker.totals(shown).earned) +
      ' contact hours shown' : '');
  }
  function filters(scope, missing = false) {
    $('search').value = '';
    $('scope').value = scope;
    $('missing').checked = missing;
  }
  function openCourse(course) {
    editId = course?.id || null;
    put('entry-title', editId ? 'Edit course' : 'Add course');
    $('delete').hidden = !editId;
    $('title').value = course?.title || '';
    $('provider').value = course?.provider || '';
    $('completed').max = today();
    $('completed').value = course?.completed || today();
    $('credit').value = course?.credit || '';
    $('proof').checked = !!course?.proof;
    error('entry', '');
    $('entry').showModal();
  }
  function finish(id, message, scope = 'cycle') {
    $(id).close();
    filters(scope);
    draw();
    notify(message);
  }

  document.querySelectorAll('.close').forEach(button => {
    button.onclick = () => button.closest('dialog').close();
  });
  $('add').onclick = () => openCourse();
  $('course-form').onsubmit = e => {
    e.preventDefault();
    try {
      const record = Tracker.course({
        id: editId || newId(), title: $('title').value, provider: $('provider').value,
        completed: $('completed').value, credit: $('credit').valueAsNumber, proof: $('proof').checked
      }, today());
      const others = data.courses.filter(c => c.id !== editId);
      const duplicate = others.some(c => c.title.toLowerCase() === record.title.toLowerCase() &&
        c.provider.toLowerCase() === record.provider.toLowerCase() && c.completed === record.completed);
      if (duplicate && !confirm('A course with this title, provider and date already exists. Save another entry?')) return;
      save({ ...data, courses: [...others, record] });
      if (!Tracker.inCycle(record, data.cycle)) {
        finish('entry', 'Saved outside the selected renewal period. Showing all dates.', 'all');
      } else {
        finish('entry', 'Course saved.');
      }
    } catch (err) { error('entry', err.message); }
  };
  $('delete').onclick = () => {
    if (!editId || !confirm('Delete this course from your log?')) return;
    try {
      save({ ...data, courses: data.courses.filter(c => c.id !== editId) });
      finish('entry', 'Course deleted.');
    } catch (err) { error('entry', err.message); }
  };
  $('settings').onclick = () => {
    const cycle = data.cycle;
    $('label').value = cycle?.label || '';
    $('target').value = cycle?.goal || '';
    $('start').value = cycle?.start || '';
    $('end').value = cycle?.end || '';
    $('clear-goal').hidden = !cycle;
    error('period', '');
    $('period').showModal();
  };
  $('period-form').onsubmit = e => {
    e.preventDefault();
    try {
      const cycle = Tracker.cycle({ label: $('label').value, goal: $('target').valueAsNumber,
        start: $('start').value, end: $('end').value });
      save({ ...data, cycle });
      finish('period', 'Renewal goal saved.');
    } catch (err) { error('period', err.message); }
  };
  $('clear-goal').onclick = () => {
    if (!confirm('Clear the goal and dates? All courses will stay in the log.')) return;
    try {
      save({ ...data, cycle: null });
      finish('period', 'Goal cleared. All courses kept.');
    } catch (err) { error('period', err.message); }
  };
  $('show-missing').onclick = () => {
    filters('cycle', true);
    showRows();
    $('missing').focus();
  };
  $('search').oninput = $('scope').onchange = $('missing').onchange = showRows;
  $('reset').onclick = () => { filters('all'); showRows(); };

  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nursing-ce-' + today() + name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  $('export').onclick = () => download('.csv', '\uFEFF' + Tracker.csv(shown), 'text/csv;charset=utf-8');
  $('backups').onclick = () => {
    pending = null;
    $('restore').value = '';
    $('replace').disabled = true;
    put('preview', '');
    error('backup', '');
    $('backup').showModal();
  };
  $('download-backup').onclick = () => {
    download('-backup.json', JSON.stringify(data, null, 2), 'application/json');
  };
  $('restore').onchange = async () => {
    const file = $('restore').files[0];
    pending = null;
    $('replace').disabled = true;
    put('preview', '');
    error('backup', '');
    if (!file) return;
    try {
      if (file.size > 16000000) throw new Error('Backup too large.');
      const checked = Tracker.check(JSON.parse(await file.text()), today());
      if (file !== $('restore').files[0]) return;
      pending = checked;
      put('preview', 'Restore ' + checked.courses.length + ' course(s) and ' +
        (checked.cycle ? 'the goal “' + checked.cycle.label + '”' : 'no goal') + '?');
      $('replace').disabled = false;
    } catch {
      if (file === $('restore').files[0]) error('backup', 'Invalid backup. Choose a tracker JSON file up to 16 MB with valid course dates. Your log is unchanged.');
    }
  };
  $('replace').onclick = () => {
    if (!pending || !confirm('Replace all current courses and the goal with this backup?')) return;
    try {
      save(pending);
      pending = null;
      finish('backup', 'Backup restored.');
    } catch (err) { error('backup', err.message); }
  };
  window.addEventListener('storage', e => {
    if (e.key === storageKey || e.key === null) warning('Your log changed in another tab. Reload before editing or exporting.');
  });
  load();
  draw();
})();
