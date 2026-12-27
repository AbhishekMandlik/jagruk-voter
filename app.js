const state = document.querySelector('#state');
const seat = document.querySelector('#seat');
const number = new Intl.NumberFormat('en-IN');
const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
});
const params = new URLSearchParams(location.search);
const byId = (id) => document.getElementById(id);

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content != null) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function link(label, url) {
  const node = element('a', label);
  node.href = url;
  return node;
}

function share(value) {
  return value == null ? '—' : value.toFixed(2) + '%';
}

function metric(label, value) {
  const node = element('div', null, 'metric');
  node.append(element('small', label), element('strong', value));
  return node;
}

async function getData(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Unavailable: ' + path);
  return response.json();
}

function selectOptions(select, values, preferred) {
  select.replaceChildren(...values.map((value) => new Option(value, value)));
  if (values.includes(preferred)) select.value = preferred;
}

function candidateRow(candidate, index, disclosure) {
  const [name, party, votes, percent] = candidate;
  const [id, cases, assets, liabilities] = disclosure ?? [];
  const row = element('tr');
  const nameCell = element('td');
  nameCell.append(element('strong', name), element('small', party + (index === 0 ? ' · Winner' : index === 1 ? ' · Runner-up' : '')));
  const assetsCell = element('td', assets == null ? '—' : rupees.format(assets));
  if (liabilities != null) assetsCell.append(element('small', 'Liabilities ' + rupees.format(liabilities)));
  const reference = element('td');
  if (id) {
    const url = new URL('https://myneta.info/LokSabha2024/candidate.php');
    url.searchParams.set('candidate_id', id);
    reference.append(link(cases > 0 ? 'Affidavit and case details' : 'Affidavit', url));
  } else {
    reference.textContent = '—';
  }
  row.append(nameCell, element('td', votes == null ? '—' : number.format(votes)),
    element('td', share(percent)), assetsCell, element('td', cases ?? '—'), reference);
  return row;
}

async function start() {
  const [results, disclosures, work] = await Promise.all([
    getData('results.json'),
    getData('disclosures.json').catch(() => ({})),
    getData('work.json').catch(() => ({})),
  ]);
  const states = new Map();
  for (const entry of results) {
    if (!states.has(entry.state)) states.set(entry.state, []);
    states.get(entry.state).push(entry);
  }

  function render(updateUrl = true) {
    const result = states.get(state.value).find((entry) => entry.name === seat.value);
    const [winner, runnerUp] = result.candidates;
    const source = disclosures[result.state]?.[result.name];
    byId('location').textContent = result.state;
    byId('seat-title').textContent = result.name;
    byId('summary').replaceChildren(
      metric('2024 winner', winner[0]),
      result.unopposed ? metric('Result', 'Elected unopposed') : metric('Runner-up', runnerUp[0]),
      result.unopposed ? metric('Candidates', '1') : metric('Winning margin', number.format(winner[2] - runnerUp[2]) + ' votes'),
    );
    byId('candidates').replaceChildren(...result.candidates.map((candidate, index) =>
      candidateRow(candidate, index, source?.people[candidate[0]])));
    const details = byId('nota');
    details.textContent = result.nota ? 'NOTA: ' + number.format(result.nota[0]) + ' votes (' + share(result.nota[1]) + '). ' : '';
    details.append(link('Election data', 'https://github.com/dhanushgdata210/LokSabha-Election-2024-Analysis'));
    if (result.unopposed) {
      details.append(' · ', link('ECI Surat result', 'https://www.eci.gov.in/eci-backend/public/all_files/GE-2024-statistical-report/2A-Constituency-Data-Summery-Report-For-pc-Surat.pdf'));
    }
    if (source) {
      const url = new URL('https://myneta.info/LokSabha2024/index.php');
      url.search = new URLSearchParams({ action: 'show_candidates', constituency_id: source.id });
      details.append(' · ', link('Constituency affidavits', url));
    }
    const references = byId('work-links');
    const profile = work[result.state]?.[result.name];
    const answers = new URL('answers.html', location.href);
    answers.search = new URLSearchParams({state:result.state, seat:result.name});
    references.replaceChildren(link('Answers about ' + result.name, answers),
      ' · ', link('Current MP roster', 'https://sansad.in/ls/members'),
      ' · ', link(profile ? 'Winner’s parliamentary record' : 'Find parliamentary activity', profile || 'https://prsindia.org/mptrack'),
      ' · ', link('MPLADS project records', 'https://mplads.gov.in/'));
    if (updateUrl) {
      const query = new URLSearchParams({ state: state.value, seat: seat.value });
      history.replaceState(null, '', '?' + query + location.hash);
    }
  }

  function loadSeats(preferred, updateUrl = true) {
    selectOptions(seat, states.get(state.value).map((entry) => entry.name), preferred);
    render(updateUrl);
  }

  selectOptions(state, [...states.keys()], params.get('state') ?? 'Uttar Pradesh');
  loadSeats(params.get('seat') ?? 'Varanasi', params.has('state') || params.has('seat'));
  state.addEventListener('change', () => loadSeats());
  seat.addEventListener('change', () => render());
}

start().catch(() => {
  byId('seat-title').textContent = 'Results are temporarily unavailable';
  byId('nota').replaceChildren(link('View the Election Commission results', 'https://results.eci.gov.in/'));
});
