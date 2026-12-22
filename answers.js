const get = id => document.getElementById(id);
const search = get('ask-search');
const results = get('ask-matches');
const buttons = get('ask-topics');
const card = get('ask-answer');
const body = get('ask-body');
const questionTitle = get('answer-seat-title');
const sources = get('ask-sources');
const number = new Intl.NumberFormat('en-IN', {maximumFractionDigits:2});
const money = new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits:0});
const dates = new Intl.DateTimeFormat('en-IN', {dateStyle:'medium', timeZone:'UTC'});
const files = new Map();
const eci24 = 'https://www.eci.gov.in/general-election-to-loksabha-2024-statistical-reports';
const adr19 = 'https://www.adrindia.org/sites/default/files/Analysis_of_Vote_Share_Margin_Of_Victory_Lok_Sabha__2019.pdf';
const turnout24 = 'https://www.eci.gov.in/eci-backend/public/all_files/GE-2024-statistical-report/13-PC-Wise-Voters-Turn-Out.pdf';
const turnout19 = 'https://static.pib.gov.in/WriteReadData/specificdocs/documents/2024/apr/doc2024430334101.pdf#page=15';
const sansad = 'https://sansad.in/ls/members';
const mplads = 'https://www.mplads.mospi.gov.in/digigov/dashboard.html';
const affidavitPortal = 'https://affidavit.eci.gov.in/';

function element(tag, text, css) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (css) node.className = css;
  return node;
}
function link(text, url) {
  const node = element('a', text);
  node.href = url;
  return node;
}
function path(name, row) {
  const url = new URL(name, location.href);
  url.search = new URLSearchParams({state:row.state, seat:row.seat});
  return url;
}
function fmt(value) { return value == null ? '—' : number.format(value); }
function rupees(value) { return value == null ? '—' : money.format(value); }
function pct(value) { return value == null ? '—' : fmt(value) + '%'; }
function day(value) { return dates.format(new Date(value + 'T00:00:00Z')); }
function label(value) {
  if (value === 'NCT OF Delhi') return 'Delhi';
  return value === value.toUpperCase() ? value.toLowerCase().replace(/\b\p{L}/gu, char => char.toUpperCase()) : value;
}
function key(value) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function table(headers, values) {
  const wrap = element('div', null, 'table-scroll');
  wrap.setAttribute('tabindex', '0');
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', headers.join(', '));
  const grid = element('table', null, 'ask-table');
  const thead = element('thead');
  const header = element('tr');
  for (const text of headers) {
    const cell = element('th', text);
    cell.scope = 'col';
    header.append(cell);
  }
  thead.append(header);
  const tbody = element('tbody');
  for (const cells of values) {
    const row = element('tr');
    for (const [index, item] of cells.entries()) {
      const cell = element(index === 0 ? 'th' : 'td');
      if (index === 0) cell.scope = 'row';
      cell.append(item);
      row.append(cell);
    }
    tbody.append(row);
  }
  grid.append(thead, tbody);
  wrap.append(grid);
  return wrap;
}

function load(file) {
  if (!files.has(file)) {
    files.set(file, fetch(file).then(response => {
      if (!response.ok) throw new Error('Record unavailable');
      return response.json();
    }).catch(error => {
      files.delete(file);
      throw error;
    }));
  }
  return files.get(file);
}
function electionSources(row) {
  return [['2024 ECI statistical reports', eci24], ['2024 ECI turnout report', turnout24],
    ['2019 ECI turnout tables', turnout19], ['ADR 2019 vote and margin report', adr19],
    ['2019 ECI results archive', 'https://github.com/r21meghashyam/indian-election-2019-dataset'],
    ['Full constituency results', path('./', row)]];
}
function disclosureSources(record) {
  return [['ECI affidavit portal', affidavitPortal], record?.id
    ? ['MyNeta constituency disclosures', 'https://myneta.info/LokSabha2024/index.php?action=show_candidates&constituency_id=' + record.id]
    : ['MyNeta 2024 candidate index', 'https://myneta.info/LokSabha2024/']];
}

const questions = {
  mp: {
    prompt:'Who is my MP?',
    async answer(row) {
      const {rosterDate} = await load('election-map.json');
      const paragraphs = [row.mp
        ? label(row.mp.name) + ' (' + row.mp.party + ') represents ' + row.seat + ' in the Lok Sabha, according to the Digital Sansad roster checked on ' + day(rosterDate) + '.'
        : 'The Digital Sansad roster checked on ' + day(rosterDate) + ' did not list a sitting MP for ' + row.seat + '.'];
      return {paragraphs, refs:[['Digital Sansad Lok Sabha roster', sansad], ['MP performance profile', path('mp-performance.html', row)]]};
    },
  },
  election: {
    prompt:'How did we vote in 2019 and 2024?',
    async answer(row) {
      const [history, elections, participation] = await Promise.all([
        load('answers-history.json'), load('results.json'), load('participation.json'),
      ]);
      const record = elections.find(seat => seat.state === row.state && seat.name === row.seat);
      const turn = participation.constituencies.find(seat => seat.id === row.id);
      const [winner, runner] = record.candidates;
      const previous = history[row.id];
      const margin = runner ? winner[2] - runner[2] : null;
      const priorMargin = previous ? previous[0][2] - previous[1][2] : null;
      const intro = runner
        ? 'In 2024, ' + label(winner[0]) + ' (' + winner[1] + ') won ' + row.seat + ' by ' + fmt(margin) + ' votes.'
        : label(winner[0]) + ' (' + winner[1] + ') was elected unopposed in ' + row.seat + ' in 2024.';
      const paragraphs = [intro];
      if (previous && margin != null) {
        paragraphs.push(margin === priorMargin
          ? 'The winning margin was the same in 2019 and 2024.'
          : 'The winning margin ' + (margin < priorMargin ? 'narrowed' : 'widened') + ' from ' + fmt(priorMargin) + ' votes in 2019 to ' + fmt(margin) + ' in 2024.');
      }
      if (!previous) paragraphs.push('A comparable 2019 candidate result is unavailable here.');
      const entries = [
        ['2019', previous ? label(previous[0][0]) + ' (' + previous[0][1] + ')' : '—',
          fmt(previous?.[0][2]), previous ? label(previous[1][0]) + ' · ' + fmt(previous[1][2]) + ' votes' : '—', pct(turn?.previous)],
        ['2024', label(winner[0]) + ' (' + winner[1] + ')', fmt(winner[2]),
          runner ? label(runner[0]) + ' · ' + fmt(runner[2]) + ' votes' : 'Unopposed', pct(turn?.turnout)],
      ];
      return {paragraphs, content:table(['Election', 'Winner', 'Winner’s votes', 'Runner-up', 'Turnout'], entries),
        refs:electionSources(row)};
    },
  },
  assets: {
    prompt:'What assets did the candidates declare?',
    async answer(row) {
      const [elections, disclosures] = await Promise.all([load('results.json'), load('disclosures.json')]);
      const record = disclosures[row.state]?.[row.seat];
      const election = elections.find(seat => seat.state === row.state && seat.name === row.seat);
      const rows = election.candidates.map(([name, party]) => {
        const [id, , assets, liabilities] = record?.people[name] ?? [];
        return [label(name), party, rupees(assets), rupees(liabilities), id
          ? link('Affidavit', 'https://myneta.info/LokSabha2024/candidate.php?candidate_id=' + id) : '—'];
      });
      const matched = election.candidates.filter(([name]) => record?.people[name]?.[2] != null).length;
      const text = matched
        ? 'We found declared asset totals for ' + matched + ' of ' + election.candidates.length + ' candidates in the 2024 race for ' + row.seat + '. These amounts come from nomination affidavits.'
        : 'No declared asset figures are available in this snapshot for ' + row.seat + '. Check the affidavit sources below.';
      return {paragraphs:[text], content:table(['Candidate', 'Party', 'Assets', 'Liabilities', 'Source'], rows),
        refs:disclosureSources(record)};
    },
  },
  projects: {
    prompt:'What development projects were recorded?',
    async answer(row) {
      const snapshot = await load('development.json');
      const summary = snapshot.constituencies.find(item => item.id === row.id);
      const refs = [['Constituency project tracker', path('development.html', row)], ['Official MPLADS eSAKSHI dashboard', mplads]];
      if (!summary || (!summary.approved && !summary.completed && summary.allocated == null)) {
        return {paragraphs:['No MPLADS works or allocation records were matched for ' + row.seat + ' in the ' + day(snapshot.date) + ' snapshot.'], refs};
      }
      const paragraphs = ['As of ' + day(snapshot.date) + ', eSAKSHI recorded ' + fmt(summary.approved) + ' approved works, ' + fmt(summary.completed) + ' completions and ' + fmt(summary.pending) + ' approved works awaiting completion for ' + row.seat + '.',
        'The report lists ' + rupees(summary.paid) + ' in confirmed vendor payments.'];
      if (!summary.approved && !summary.completed) return {paragraphs, refs};
      const records = (await load('development-projects/' + row.id.split('_')[0] + '.json'))[row.id] ?? [];
      const largest = records.slice().sort((a, b) => (b[3] ?? 0) - (a[3] ?? 0));
      const examples = [largest.find(record => record[2] === 'Completed'),
        largest.find(record => record[2] !== 'Completed')].filter(Boolean);
      const content = element('div');
      if (examples.length) {
        const list = element('ul');
        for (const [title, , status, approved] of examples) {
          list.append(element('li', title + ' · ' + status + (approved == null ? '' : ' · ' + rupees(approved) + ' approved')));
        }
        content.append(element('h3', 'Examples from the project register'), list);
      }
      return {paragraphs, content, refs};
    },
  },
  verify: {
    prompt:'Where can I verify these numbers?',
    async answer(row) {
      const disclosures = await load('disclosures.json');
      const content = element('ul');
      for (const [description, text, url] of [
        ['Check who holds the seat in ', 'Digital Sansad', sansad],
        ['Check the 2024 vote counts and turnout in the ', 'Election Commission’s statistical reports', eci24],
        ['Check the 2019 turnout in ', 'ECI’s historical turnout tables', turnout19],
        ['Check candidate assets in the ', 'ECI affidavit portal', affidavitPortal],
        ['Check local work approvals and payments on the ', 'MPLADS eSAKSHI dashboard', mplads],
      ]) {
        const li = element('li', description);
        li.append(link(text, url), '.');
        content.append(li);
      }
      return {paragraphs:['Here’s where to check the records behind the answers for ' + row.seat + '.'],
        content, refs:[...disclosureSources(disclosures[row.state]?.[row.seat]),
          ['ADR 2019 vote and margin report', adr19], ['Local project tracker', path('development.html', row)]]};
    },
  },
};

async function start() {
  const directory = await load('mp-performance.json');
  const params = new URLSearchParams(location.search);
  let chosen = directory.find(row => row.state === params.get('state') && row.seat === params.get('seat'))
    ?? directory.find(row => row.id === 'S24_77');
  let topic = Object.hasOwn(questions, params.get('q')) ? params.get('q') : 'mp';
  let sequence = 0;
  const controls = new Map();
  for (const [id, question] of Object.entries(questions)) {
    const button = element('button', question.prompt);
    button.type = 'button';
    button.addEventListener('click', () => { topic = id; render(); });
    controls.set(id, button);
    buttons.append(button);
  }

  async function render() {
    const token = ++sequence;
    const question = questions[topic];
    const row = chosen;
    const url = path('answers.html', row);
    if (topic !== 'mp') url.searchParams.set('q', topic);
    history.replaceState(null, '', url);
    for (const [id, button] of controls) button.setAttribute('aria-pressed', String(id === topic));
    get('ask-location').textContent = row.seat + ' · ' + label(row.state);
    questionTitle.textContent = question.prompt;
    card.setAttribute('aria-busy', 'true');
    body.replaceChildren(element('p', 'Looking up the record…', 'hint'));
    sources.replaceChildren();
    try {
      const answer = await question.answer(row);
      if (token !== sequence) return;
      body.replaceChildren(...answer.paragraphs.map(text => element('p', text)));
      if (answer.content) body.append(answer.content);
      const list = element('ul', null, 'ask-source-list');
      for (const [text, url] of answer.refs) {
        const item = element('li');
        item.append(link(text, url));
        list.append(item);
      }
      sources.replaceChildren(element('h3', 'Sources'), list);
    } catch {
      if (token === sequence) body.replaceChildren(element('p', 'This record could not be loaded. Try selecting the question again.'));
    } finally {
      if (token === sequence) card.setAttribute('aria-busy', 'false');
    }
  }

  function matches() {
    const term = key(search.value);
    const tokens = term.split(' ');
    const found = term ? directory.map(row => {
      const names = [key(row.seat), key(row.mp?.name ?? '')];
      const all = names.join(' ') + ' ' + key(row.state);
      const score = names.includes(term) ? 0 : names.some(name => name.startsWith(term)) ? 1 : 2;
      return {row, score, matched:tokens.every(token => all.includes(token))};
    }).filter(item => item.matched).sort((a, b) => a.score - b.score).slice(0, 8) : [];
    return found.map(({row}) => row);
  }

  function choose(row, focus = false) {
    chosen = row;
    search.value = '';
    results.replaceChildren();
    get('ask-search-status').textContent = 'Showing answers for ' + row.seat + '.';
    render();
    if (focus) controls.get(topic).focus();
  }

  search.addEventListener('input', () => {
    const found = matches();
    results.replaceChildren(...found.map(row => {
      const item = element('li');
      const button = element('button', row.seat);
      button.type = 'button';
      button.append(element('small', label(row.state) + (row.mp ? ' · ' + row.mp.name : '')));
      button.addEventListener('click', () => choose(row, true));
      item.append(button);
      return item;
    }));
    get('ask-search-status').textContent = found.length ? 'Choose a result below.'
      : search.value.trim() ? 'No constituency or sitting MP matched that search.' : 'Showing answers for ' + chosen.seat + '.';
  });
  search.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      const [first] = matches();
      if (first) {
        event.preventDefault();
        choose(first, true);
      }
    }
  });
  search.disabled = false;
  choose(chosen);
}

start().catch(() => {
  get('ask-search-status').textContent = 'The constituency directory could not be loaded.';
  card.setAttribute('aria-busy', 'false');
});
