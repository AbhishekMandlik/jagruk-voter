const get = id => document.getElementById(id);
const page = document.body.dataset.dashboard;
const stateControl = get('dash-state');
const seatControl = get('dash-seat');
const status = get('dash-status');
const formatNumber = new Intl.NumberFormat('en-IN', {maximumFractionDigits: 2});
const formatMoney = new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits:0});
const formatDate = new Intl.DateTimeFormat('en-IN', {dateStyle:'medium', timeZone:'UTC'});
const query = new URLSearchParams(location.search);
const officialDevelopment = 'https://www.mplads.mospi.gov.in/digigov/dashboard.html';
const order = (a, b) => a.localeCompare(b, 'en-IN');

function fmt(value) { return value == null ? '—' : formatNumber.format(value); }
function money(value) { return value == null ? '—' : formatMoney.format(value); }
function pct(value) { return value == null ? '—' : fmt(value) + '%'; }
function dated(value) { return formatDate.format(new Date(value + 'T00:00:00Z')); }
function labelState(value) { return value === 'NCT OF Delhi' ? 'Delhi' : value; }
function el(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function link(text, url) {
  const anchor = el('a', text);
  anchor.href = url;
  return anchor;
}
function path(name, row) {
  const url = new URL(name, location.href);
  url.searchParams.set('state', row.state);
  url.searchParams.set('seat', row.seat);
  return url;
}
function card(label, value) {
  const element = el('div', null, 'metric');
  element.append(el('small', label), el('strong', value));
  return element;
}
function metrics(values) {
  get('metrics').replaceChildren(...values.map(([label, value]) => card(label, value)));
}
function bars(target, values, empty) {
  const container = get(target);
  const rows = values.filter(([, value]) => value != null).map(([label, value]) => {
    const line = el('div');
    const meter = el('meter');
    meter.max = 100;
    meter.value = value;
    meter.setAttribute('aria-label', label + ' ' + pct(value));
    line.append(el('span', label), meter, el('strong', pct(value)));
    return line;
  });
  container.replaceChildren(...(rows.length ? rows : [el('p', empty, 'hint')]));
}
async function load(file) {
  const response = await fetch(file);
  if (!response.ok) throw new Error('Could not load ' + file);
  return response.json();
}
function replaceOptions(select, entries, preferred) {
  select.replaceChildren(...entries.map(([value, text]) => new Option(text, value)));
  if (entries.some(([value]) => value === preferred)) select.value = preferred;
}

function renderMP(row, development) {
  get('record-title').textContent = row.mp ? row.mp.name : row.seat;
  status.textContent = row.mp
    ? row.seat + ' · ' + labelState(row.state) + ' · ' + row.mp.party + ' · Digital Sansad roster, 22 Dec 2026'
    : 'No sitting MP is listed in the Digital Sansad snapshot for this constituency.';
  get('mp-note').textContent = row.note ?? '';
  metrics([
    ['Parliamentary attendance', pct(row.attendance)], ['Questions asked', fmt(row.questions)],
    ['Debate participations', fmt(row.debates)], ['Private members’ bills introduced', fmt(row.private_member_bills)],
    ['Committee assignments listed', fmt(row.committees?.length)],
  ]);
  bars('mp-history', row.sessions ?? [], 'Session attendance is unavailable for this member.');
  const committees = el('ul', null, 'dash-committees');
  for (const [name, role, from, to] of row.committees ?? []) {
    const item = el('li', name + ' · ' + role);
    if (from) item.append(el('small', dated(from) + (to ? ' to ' + dated(to) : ' · no end date listed')));
    committees.append(item);
  }
  get('mp-committees').replaceChildren(committees.childElementCount ? committees
    : el('p', 'No committee assignments appear in the source for this member.', 'hint'));
  const funds = development?.get(row.id);
  const works = get('mp-development');
  works.replaceChildren();
  if (funds?.allocated != null) {
    works.append(el('p', fmt(funds.approved) + ' approved works · ' + fmt(funds.completed) + ' completed · ' + money(funds.paid) + ' paid to vendors.', 'hint'));
  }
  works.append(link('Explore MPLADS works in ' + row.seat, path('development.html', row)));
  const refs = [link('Answers about ' + row.seat, path('answers.html', row)),
    link('Digital Sansad roster', 'https://sansad.in/ls/members')];
  if (row.prs) refs.unshift(link('Questions, debates and bills on PRS', row.prs));
  get('record-links').replaceChildren(...refs);
}

function developmentView(snapshot) {
  const list = get('project-rows');
  const projectStatus = get('project-status');
  const search = get('project-search');
  const more = get('more-projects');
  const cache = new Map();
  let projects = [];
  let limit = 25;
  let request = 0;

  function renderProjects() {
    const term = search.value.trim().toLocaleLowerCase('en-IN');
    const filter = projectStatus.value;
    const filtered = projects.filter(([title, mp, status, , , , , ref]) =>
      (!filter || (filter === 'pending' ? status !== 'Completed' : status === filter))
      && (!term || [title, mp, ref].some(value => value?.toLocaleLowerCase('en-IN').includes(term))));
    get('project-count').textContent = filtered.length ? fmt(filtered.length) + ' projects match'
      : 'No project records match this selection.';
    more.hidden = limit >= filtered.length;
    list.replaceChildren(...filtered.slice(0, limit).map(([title, mp, status, approved, paid, date, finished, ref]) => {
      const row = el('tr');
      const work = el('th', title);
      work.scope = 'row';
      work.append(el('small', [mp, ref].filter(Boolean).join(' · ')));
      const stage = el('td', status);
      if (date) stage.append(el('small', 'Approved ' + date));
      if (finished) stage.append(el('small', 'Completed ' + finished));
      row.append(work, stage, el('td', money(approved)), el('td', money(paid)));
      return row;
    }));
  }

  for (const [input, event] of [[projectStatus, 'change'], [search, 'input']]) {
    input.addEventListener(event, () => { limit = 25; renderProjects(); });
  }
  more.addEventListener('click', () => { limit += 25; renderProjects(); });

  return async row => {
    const thisRequest = ++request;
    const area = row.id.split('_')[0];
    const covered = row.allocated != null || row.approved || row.completed || row.paid;
    projects = [];
    limit = 25;
    projectStatus.value = '';
    search.value = '';
    get('record-title').textContent = row.seat;
    status.textContent = labelState(row.state) + ' · 18th Lok Sabha · ' + dated(snapshot);
    get('funds-note').textContent = covered
      ? 'Successful vendor payments are shown as funds released to vendors and confirmed expenditure.'
      : 'No allocation or works records were matched for this constituency in the source snapshot.';
    metrics([
      ['MPLADS allocated limit', money(row.allocated)], ['Approved project value', money(covered ? row.sanctioned : null)],
      ['Released to vendors / confirmed spending', money(covered ? row.paid : null)], ['Payments still processing', money(covered ? row.processing : null)],
      ['Approved works', fmt(covered ? row.approved : null)], ['Completed works', fmt(covered ? row.completed : null)],
      ['Approved works pending completion', fmt(covered ? row.pending : null)],
    ]);
    get('record-links').replaceChildren(link('Official eSAKSHI dashboard', officialDevelopment),
      link('MP performance', path('mp-performance.html', row)));
    list.replaceChildren();
    more.hidden = true;
    get('project-count').textContent = 'Loading projects…';
    try {
      if (row.approved || row.completed) {
        if (!cache.has(area)) cache.set(area, load('development-projects/' + area + '.json'));
        const data = await cache.get(area);
        if (thisRequest !== request) return;
        projects = data[row.id] ?? [];
      }
      renderProjects();
    } catch {
      cache.delete(area);
      if (thisRequest === request) get('project-count').textContent = 'Project records could not be loaded. Use the official dashboard linked below.';
    }
  };
}

function participationView(data, select) {
  const allRows = data.constituencies;
  const sort = get('turnout-sort');
  const low = get('low-turnout');
  const more = get('more-turnout');
  let limit = 25;
  let scoped = allRows;

  function rank() {
    const rows = scoped.filter(row => row.turnout != null && (!low.checked || row.turnout < 60))
      .sort((a, b) => (sort.value === 'high' ? b.turnout - a.turnout : a.turnout - b.turnout));
    get('turnout-count').textContent = fmt(rows.length) + ' constituencies with matching turnout';
    more.hidden = limit >= rows.length;
    get('turnout-rows').replaceChildren(...rows.slice(0, limit).map(record => {
      const tr = el('tr');
      const seat = el('th');
      seat.scope = 'row';
      const anchor = link(record.seat, path('participation.html', record));
      anchor.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        select(record);
        get('record-title').scrollIntoView({block:'start'});
      });
      seat.append(anchor, el('small', labelState(record.state)));
      tr.append(seat, el('td', fmt(record.electors)), el('td', pct(record.turnout)),
        el('td', pct(record.previous)), el('td', fmt(record.nota)));
      return tr;
    }));
  }
  sort.addEventListener('change', () => { limit = 25; rank(); });
  low.addEventListener('change', () => { limit = 25; rank(); });
  more.addEventListener('click', () => { limit += 25; rank(); });

  return (record, region) => {
    scoped = region ? allRows.filter(row => row.state === region) : allRows;
    const votes = scoped.filter(row => row.votes != null);
    const sum = (rows, field) => rows.reduce((total, row) => total + (row[field] ?? 0), 0);
    const totals = record ?? {
      electors:sum(scoped, 'electors'), votes:sum(votes, 'votes'), nota:sum(votes, 'nota'),
      maleVotes:sum(votes, 'maleVotes'), femaleVotes:sum(votes, 'femaleVotes'),
      turnout:votes.length ? sum(votes, 'votes') * 100 / sum(votes, 'electors') : null,
      maleRate:votes.length ? sum(votes, 'maleVotes') * 100 / sum(votes, 'maleElectors') : null,
      femaleRate:votes.length ? sum(votes, 'femaleVotes') * 100 / sum(votes, 'femaleElectors') : null,
      previous:region ? data.previousStates[region] : data.previousNational,
    };
    get('record-title').textContent = record ? record.seat : region ? labelState(region) : 'All India';
    status.textContent = record && record.turnout == null ? '2024 general election · Elected unopposed'
      : 'Lok Sabha general election · 2024';
    metrics([
      ['Registered electors', fmt(totals.electors)], ['Voters, including postal ballots', fmt(totals.votes)],
      ['Overall turnout', pct(totals.turnout)], ['Male EVM voters', fmt(totals.maleVotes)],
      ['Female EVM voters', fmt(totals.femaleVotes)], ['NOTA votes', fmt(totals.nota)],
      ['Male turnout · EVM only', pct(totals.maleRate)], ['Female turnout · EVM only', pct(totals.femaleRate)],
    ]);
    bars('turnout-history', [['2019 general election', totals.previous], ['2024 general election', totals.turnout]],
      'No comparable turnout figure is available for this selection.');
    if (totals.previous == null && totals.turnout != null) {
      get('turnout-history').append(el('p', record ? 'No comparable 2019 constituency figure.' : 'Select a constituency to compare its 2019 result.', 'hint'));
    }
    limit = 25;
    rank();
  };
}

async function start() {
  const turnout = page === 'participation';
  const mp = page === 'mp-performance';
  const [data, linked] = await Promise.all([
    load(page + '.json'), mp ? load('development.json').catch(() => null) : null,
  ]);
  const records = mp ? data : data.constituencies;
  const states = [...new Set(records.map(record => record.state))].sort((a, b) => order(labelState(a), labelState(b)));
  const index = new Map(records.map(record => [record.id, record]));
  const development = linked ? new Map(linked.constituencies.map(row => [row.id, row])) : null;
  const render = turnout ? participationView(data, chooseRecord)
    : mp ? row => renderMP(row, development) : developmentView(data.date);

  function setupSeats(preferred) {
    const region = stateControl.value;
    const options = records.filter(row => !region || row.state === region)
      .sort((a, b) => order(a.seat, b.seat)).map(row => [row.id, row.seat]);
    if (turnout) options.unshift(['', region ? 'All constituencies in state' : 'All constituencies']);
    replaceOptions(seatControl, options, preferred);
  }

  function show() {
    const entry = index.get(seatControl.value);
    const url = new URL(location.href);
    url.search = '';
    if (stateControl.value) url.searchParams.set('state', stateControl.value);
    if (entry) url.searchParams.set('seat', entry.seat);
    history.replaceState(null, '', url);
    render(entry, stateControl.value);
  }

  function chooseRecord(record) {
    stateControl.value = record.state;
    setupSeats(record.id);
    show();
  }

  const preferredState = query.get('state') ?? (turnout ? '' : 'Uttar Pradesh');
  const preferredSeat = query.get('seat') ?? (turnout ? '' : 'Varanasi');
  const regionOptions = states.map(state => [state, labelState(state)]);
  if (turnout) regionOptions.unshift(['', 'All India']);
  replaceOptions(stateControl, regionOptions, preferredState);
  const requested = records.find(row => row.state === stateControl.value && row.seat === preferredSeat);
  setupSeats(requested?.id ?? '');
  for (const control of [stateControl, seatControl]) control.disabled = false;
  stateControl.addEventListener('change', () => { setupSeats(''); show(); });
  seatControl.addEventListener('change', show);
  show();
}

start().catch(() => { status.textContent = 'Records could not be loaded. The source links are below.'; });
