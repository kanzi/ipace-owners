(function () {
  'use strict';
  var root = document.querySelector('[data-press]');
  if (!root) return;
  var admin = root.hasAttribute('data-press-admin');
  var rows = [], filter = 'all', generation = 0, current = null, dirty = false;
  var list = find('list'), count = find('count'), search = find('search');
  var fields = {}, editor = find('editor'), library = find('library');
  function find(key) { return root.querySelector('[data-' + key + ']'); }
  function add(parent, tag, value, style) {
    var el = document.createElement(tag);
    el.textContent = value;
    if (style) el.className = style;
    parent.appendChild(el);
    return el;
  }
  function source(value) {
    try {
      var url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password && !url.port) return url;
    } catch { return null; }
    return null;
  }
  async function request(payload) {
    var options = {cache:'no-store', headers:{}};
    if (admin) {
      var token = await window.ipaceGetIdentityToken();
      if (!token) throw new Error('Sign in again to continue.');
      options.headers.Authorization = 'Bearer ' + token;
    }
    if (payload) {
      options.method = 'POST';
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(payload);
    }
    var response = await fetch(admin ? '/api/admin/press' : '/api/press', options);
    var data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Request failed.');
    return data;
  }
  function dateLabel(day) {
    return day ? new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', {day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}) : '';
  }
  // The API supplies newest first. Anchor each group to its newest date so
  // consecutive days cannot pull an entire week into one group.
  function coverageOrder(articles) {
    var ordered = [];
    for (var start = 0; start < articles.length;) {
      var cutoff = Date.parse(articles[start].date) - 86400000;
      var end = start + 1;
      while (end < articles.length && Date.parse(articles[end].date) >= cutoff) end++;
      var group = articles.slice(start, end);
      ['named', 'related'].forEach(function (category) {
        group.forEach(function (article) {
          if (article.mention === category) ordered.push(article);
        });
      });
      start = end;
    }
    return ordered;
  }
  function render() {
    var term = search.value.trim().toLowerCase();
    var visible = rows.filter(function (r) {
      var matches = filter === 'all' || (admin ? r.published === (filter === 'published') : r.mention === filter);
      return matches && [r.title,r.publication,r.author,r.summary,r.status,r.url].join(' ').toLowerCase().includes(term);
    });
    if (!admin && filter === 'all') visible = coverageOrder(visible);
    list.replaceChildren();
    count.textContent = visible.length ? visible.length + (visible.length === 1 ? ' article' : ' articles') : 'No matching articles.';
    visible.forEach(function (row) {
      var url = source(row.url);
      if (!url) return;
      var item = add(list, 'article', '', admin ? 'press-row' : 'card press-card');
      var main = add(item, 'div', '', 'press-main');
      var meta = add(main, 'div', '', 'press-meta');
      add(meta, 'strong', row.publication || url.hostname);
      if (row.date) add(meta, 'time', dateLabel(row.date)).dateTime = row.date;
      var title = add(main, admin ? 'h3' : 'h2', row.title || url.hostname);
      var label = admin ? (row.published ? 'Published' : 'Draft') : (row.mention === 'named' ? 'Mentions our group' : 'Related reporting');
      if (admin) {
        add(main, 'p', [label,row.author,row.status].filter(Boolean).join(' · '), 'form-hint');
        var button = add(item,'button','Edit','btn btn--secondary btn--sm');
        button.type = 'button';
        button.setAttribute('aria-label', 'Edit ' + title.textContent);
        button.onclick = function () { open(row); };
      } else {
        if (row.author) add(main,'p',row.author,'press-byline');
        add(main,'p',row.summary);
        var footer = add(item,'div','','press-meta');
        add(footer,'span',label,row.mention === 'named' ? 'press-tag press-named' : 'press-tag');
        var link = add(footer,'a','Read article ↗');
        link.setAttribute('aria-label','Read article at ' + row.publication + ' — ' + row.title);
        link.href = url.href;
        link.rel = 'noreferrer';
      }
    });
  }
  async function load() {
    var serial = ++generation;
    try {
      var data = await request();
      if (serial !== generation) return;
      rows = admin ? data.records : data.articles;
      render();
    } catch {
      if (serial !== generation) return;
      count.textContent = 'Coverage is temporarily unavailable. ';
      add(count,'button','Try again','btn btn--secondary btn--sm').onclick = load;
    }
  }
  root.querySelectorAll('[data-filter]').forEach(function (button) {
    button.onclick = function () {
      filter = button.dataset.filter;
      root.querySelectorAll('[data-filter]').forEach(function (el) { el.setAttribute('aria-pressed', String(el === button)); });
      render();
    };
  });
  search.oninput = render;
  if (!admin) { load(); return; }
  root.querySelectorAll('[data-field]').forEach(function (el) { fields[el.dataset.field] = el; });
  function showLink() {
    var url = source(fields.url.value);
    find('source').hidden = !url;
    if (url) find('source').href = url.href;
  }
  function open(row) {
    current = row;
    dirty = false;
    Object.keys(fields).forEach(function (key) { fields[key].value = row[key] || ''; });
    fields.url.readOnly = !!row.revision;
    find('editor-title').textContent = row.revision ? 'Edit reference' : 'Add article';
    find('extract').value = '';
    find('fallback').open = false;
    find('analysis').textContent = find('message').textContent = '';
    find('draft').hidden = row.published;
    find('private').textContent = row.published ? 'Unpublish and save as draft' : 'Save draft';
    find('publish').textContent = row.published ? 'Save changes' : 'Publish article';
    library.hidden = true;
    editor.hidden = false;
    showLink();
    fields.url.focus();
  }
  function close() {
    dirty = false;
    current = null;
    editor.hidden = true;
    library.hidden = false;
    find('add').focus();
  }
  function busy(value) {
    find('fields').disabled = value;
    find('back').disabled = value;
  }
  editor.oninput = function () { dirty = true; };
  fields.url.oninput = showLink;
  find('add').onclick = function () { open({status:'Not contacted',mention:'unknown'}); };
  find('back').onclick = function () { if (!dirty || window.confirm('Discard unsaved changes?')) close(); };
  find('analyse').onclick = async function () {
    if (!fields.url.reportValidity() || !source(fields.url.value)) { find('analysis').textContent = 'Enter an HTTPS article address.'; return; }
    var serial = generation;
    busy(true);
    find('analysis').textContent = 'Reading the article…';
    try {
      var result = await request({action:'analyse',record:{url:fields.url.value,mention:'unknown',status:'Not contacted'},extract:find('extract').value});
      if (serial !== generation) return;
      var keys = ['publication','title','author','summary','date','contact','mention'];
      var replace = keys.some(function (key) { return result[key] && fields[key].value && fields[key].value !== 'unknown' && fields[key].value !== result[key]; });
      if (replace && !window.confirm('Replace existing article and contact fields with the AI suggestions? Your outreach notes will stay unchanged.')) {
        find('analysis').textContent = 'Existing fields kept.'; return;
      }
      keys.forEach(function (key) { if (result[key]) fields[key].value = result[key]; });
      fields.url.readOnly = true;
      dirty = true;
      find('analysis').textContent = 'Check the suggestions below before saving.' + (result.evidence ? ' Mention evidence: “' + result.evidence + '”' : '');
    } catch (e) {
      if (serial !== generation) return;
      find('analysis').textContent = e.message;
      find('fallback').open = true;
    } finally { busy(false); }
  };
  async function save(publish) {
    var record = {revision:current.revision || 0,published:publish};
    var serial = generation;
    if (current.published && !publish && !window.confirm('Remove this article from public view?')) return;
    for (var key of Object.keys(fields)) {
      var el = fields[key];
      el.required = key === 'url' || (publish && ['title','publication','summary','date'].includes(key));
      if (!el.reportValidity()) return;
      record[key] = el.value.trim();
    }
    if (publish && record.mention === 'unknown') {
      find('message').textContent = 'Check whether the article names the group before publishing.';
      fields.mention.focus();
      return;
    }
    busy(true);
    find('message').textContent = 'Saving…';
    try {
      var saved = await request({action:'save',record:record});
      if (serial !== generation) return;
      rows = [saved].concat(rows.filter(function (r) {return r.url !== saved.url;}));
      search.value = '';
      find('filter').click();
      close();
      count.textContent = (saved.published ? 'Published. ' : 'Draft saved. ') + count.textContent;
    } catch (e) { if (serial === generation) find('message').textContent = e.message; }
    finally { busy(false); }
  }
  find('draft').onclick = find('private').onclick = function () { save(false); };
  find('publish').onclick = function () { save(true); };
  document.addEventListener('admin:data', function () { if (!current) load(); });
  document.addEventListener('identity:logout', function () {
    generation++;
    rows = [];
    list.replaceChildren();
    search.value = count.textContent = find('analysis').textContent = find('message').textContent = find('extract').value = '';
    Object.values(fields).forEach(function (field) { field.value = ''; });
    find('source').removeAttribute('href');
    close();
  });
}());
