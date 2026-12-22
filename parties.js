const report = 'https://www.adrindia.org/sites/default/files/Lok_Sabha_Elections_2024_Criminal_and_Financial_background_details_of_Winning_Candidates_Finalver_English%20%281%29.pdf';
const rows = document.querySelector('#party-rows');
const status = document.querySelector('#party-status');

function node(tag, content) {
  const result = document.createElement(tag);
  result.textContent = content ?? '';
  return result;
}

function corruptionCell(records) {
  const cell = node('td', records.length ? '' : '—');
  if (!records.length) return cell;

  const count = records.reduce((sum, record) => sum + record.cases, 0);
  const details = node('details');
  const label = count === 1 ? 'entry' : 'entries';
  const names = records.length === 1 ? 'winner' : 'winners';
  details.append(node('summary', count + ' ' + label + ' · ' + records.length + ' ' + names));
  const list = node('ul');
  for (const record of records) {
    const item = node('li', record.name + ' · ' + record.cases + ' ');
    const sources = record.pages.length === 1 ? 'Report page ' : 'Report pages ';
    item.append(sources);
    for (const [index, page] of record.pages.entries()) {
      if (index) item.append(', ');
      const source = node('a', page);
      source.href = report + '#page=' + page;
      item.append(source);
    }
    list.append(item);
  }
  details.append(list);
  cell.append(details);
  return cell;
}

async function loadParties() {
  const response = await fetch('parties.json');
  if (!response.ok) throw new Error('Party figures unavailable');
  const parties = await response.json();
  for (const party of parties) {
    const row = node('tr');
    const name = node('th', party.name);
    name.scope = 'row';
    const share = Math.round(100 * party.withCases / party.seats);
    row.append(name, node('td', party.seats), node('td', party.withCases + ' (' + share + '%)'),
      node('td', party.cases), corruptionCell(party.corruption));
    rows.append(row);
  }
  status.textContent = '';
}

loadParties().catch(() => {
  status.textContent = 'The party figures could not be loaded. The source report is linked below.';
});
