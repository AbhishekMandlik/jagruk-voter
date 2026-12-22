const byId = id => document.getElementById(id);
const yearSelect = byId('year');
const metricSelect = byId('rank-metric');
const includeUT = byId('include-ut');
const profileSelect = byId('profile-select');
const integer = new Intl.NumberFormat('en-IN', {maximumFractionDigits: 0});
const decimal = new Intl.NumberFormat('en-IN', {maximumFractionDigits: 1});
const rupees = new Intl.NumberFormat('en-IN', {style: 'currency', currency: 'INR', maximumFractionDigits: 0});
const report = 'https://mospi.gov.in/uploads/publications_reports/publications_reports1793778425642_dda4219a-a1f6-4a89-b739-d5732fef465c_Final_FlashReport_September_2026_%281%29.pdf';
const query = new URLSearchParams(location.search);

const format = (value, formatter) => value == null ? '—' : formatter(value);
const percent = value => decimal.format(value) + '%';
const crore = value => '₹' + integer.format(value) + ' crore';
const rate = value => decimal.format(value) + ' per lakh';
const count = value => integer.format(value);

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function previousYear(year) {
  const start = Number(year.slice(0, 4));
  return (start - 1) + '-' + String(start).slice(2);
}

function growth(state, year) {
  const current = state.economy[year]?.real;
  const previous = state.economy[previousYear(year)]?.real;
  return current != null && previous > 0 ? (current / previous - 1) * 100 : null;
}

const metrics = {
  gsdp: {label:'Nominal GSDP', value:(s, y) => s.economy[y]?.gsdp, display:crore, annual:true},
  growth: {label:'Annual real growth', value:growth, display:percent, annual:true},
  gsdpPerPerson: {label:'Estimated GSDP per person', display:v => rupees.format(v),
    value:s => s.economy['2024-25']?.gsdp == null ? null : s.economy['2024-25'].gsdp * 100 / s.populationLakh,
    period:'FY 2024–25 · Uses the projected mid-2024 population'},
  income: {label:'Net state income per person', value:(s, y) => s.economy[y]?.income, display:v => rupees.format(v), annual:true},
  literacy: {label:'Literacy rate', value:s => s.literacy, display:percent, period:'July 2023–June 2024 · Ages seven and older'},
  crimeTotal: {label:'Recorded crimes', value:s => s.crime[2], display:count, period:'2024 · Police registrations'},
  crimeRate: {label:'Recorded crime rate', value:s => s.crimeRate, display:rate, period:'2024 · Recorded offences per 1 lakh residents'},
  lowCrime: {label:'Recorded crime rate', value:s => s.crimeRate, display:rate, period:'2024 · Recorded offences per 1 lakh residents', ascending:true},
  corruption: {label:'Corruption cases registered', value:s => s.corruption, display:count, period:'2024 · Prevention of Corruption Act registrations'},
};

function card(label, value) {
  const box = node('div', null, 'metric');
  box.append(node('small', label), node('strong', value));
  return box;
}

async function start() {
  const response = await fetch('states.json');
  if (!response.ok) throw new Error('State data unavailable');
  const states = await response.json();
  const index = new Map(states.map(state => [state.name, state]));
  for (const state of states) {
    profileSelect.append(new Option(state.name, state.name));
  }
  profileSelect.value = index.has(query.get('state')) ? query.get('state') : 'Maharashtra';
  if (Object.hasOwn(metrics, query.get('metric'))) metricSelect.value = query.get('metric');
  if ([...yearSelect.options].some(option => option.value === query.get('year'))) yearSelect.value = query.get('year');
  includeUT.checked = query.get('ut') === '1';

  function updateURL() {
    const url = new URL(location.href);
    url.search = new URLSearchParams({state:profileSelect.value, metric:metricSelect.value, year:yearSelect.value});
    if (includeUT.checked) url.searchParams.set('ut', '1');
    history.replaceState(null, '', url);
  }

  function renderRanking() {
    const metric = metrics[metricSelect.value];
    const year = yearSelect.value;
    yearSelect.disabled = !metric.annual;
    byId('rank-value').textContent = metric.label;
    const domain = states.filter(state => includeUT.checked || !state.ut);
    const entries = domain.map(state => ({state, value:metric.value(state, year)}))
      .filter(entry => entry.value != null)
      .sort((a, b) => (metric.ascending ? a.value - b.value : b.value - a.value)
        || a.state.name.localeCompare(b.state.name));
    const leader = entries[0];
    const upper = Math.max(1, ...entries.map(entry => entry.value));
    const lead = byId('leader');
    lead.replaceChildren();
    if (leader) lead.append(node('strong', leader.state.name), node('span', metric.display(leader.value)));
    const period = metric.annual ? 'FY ' + year : metric.period;
    byId('ranking-note').textContent = period + ' · ' + entries.length + ' of ' + domain.length + ' areas have figures.'
      + (metric.ascending || metricSelect.value.startsWith('crime') ? ' Reporting and enforcement affect these figures.' : '');
    const rows = entries.map(({state, value}, index) => {
      const row = node('tr');
      const label = node('th');
      label.scope = 'row';
      const link = node('a', state.name);
      const target = new URL(location.href);
      target.searchParams.set('state', state.name);
      target.hash = 'profile';
      link.href = target;
      link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        profileSelect.value = state.name;
        renderProfile();
        updateURL();
        byId('profile').scrollIntoView();
        profileSelect.focus({preventScroll:true});
      });
      label.append(link);
      const barCell = node('td');
      const bar = node('meter');
      bar.max = upper;
      bar.value = Math.max(0, value);
      bar.setAttribute('aria-label', metric.display(value));
      barCell.append(bar);
      row.append(node('td', index + 1), label, node('td', metric.display(value)), barCell);
      return row;
    });
    byId('rank-rows').replaceChildren(...rows);
  }

  function renderProfile() {
    const state = index.get(profileSelect.value);
    byId('profile-heading').textContent = state.name;
    const change = (state.crime[2] / state.crime[1] - 1) * 100;
    const changeLabel = (change > 0 ? '+' : '') + percent(change);
    byId('state-metrics').replaceChildren(
      card('Literacy · 2023–24', percent(state.literacy)),
      card('Recorded crime rate · 2024', rate(state.crimeRate)),
      card('Crimes recorded · 2024', count(state.crime[2])),
      card('Recorded crime change · 2023–24', changeLabel),
      card('Corruption cases registered · 2024', count(state.corruption)),
      card('Estimated output per person · FY 2024–25', format(metrics.gsdpPerPerson.value(state), rupees.format)),
    );
    byId('economy-rows').replaceChildren(...['2025-26','2024-25','2023-24','2022-23'].map(year => {
      const row = node('tr');
      const heading = node('th', year);
      heading.scope = 'row';
      row.append(heading, node('td', format(state.economy[year]?.gsdp, crore)),
        node('td', format(growth(state, year), percent)), node('td', format(state.economy[year]?.income, rupees.format)));
      return row;
    }));
    const projects = state.projects.map(project => {
      const box = node('article');
      const source = node('a', 'PAIMANA report · page ' + project.page);
      source.href = report + '#page=' + project.page;
      box.append(node('h4', project.name), node('p', 'Original cost ' + crore(project.cost), 'hint'),
        node('p', 'Reported progress ' + format(project.progress, percent), 'hint'), source);
      return box;
    });
    byId('projects').replaceChildren(...(projects.length ? projects : [
      node('p', 'No single-territory project was matched in this snapshot.', 'hint'),
    ]));
  }

  for (const input of [metricSelect, yearSelect, includeUT]) {
    input.addEventListener('change', () => { renderRanking(); updateURL(); });
  }
  profileSelect.addEventListener('change', () => { renderProfile(); updateURL(); });
  renderRanking();
  renderProfile();
}

start().catch(() => {
  byId('ranking-note').textContent = 'The state figures could not be loaded. The reports are linked below.';
});
