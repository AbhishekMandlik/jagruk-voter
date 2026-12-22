const byId = id => document.getElementById(id);
const stateInput = byId('map-state');
const partyInput = byId('map-party');
const marginInput = byId('map-margin');
const turnoutInput = byId('map-turnout');
const seatInput = byId('map-seat');
const clearButton = byId('map-clear');
const map = byId('election-map');
const detail = byId('map-detail');
const number = new Intl.NumberFormat('en-IN');
const date = new Intl.DateTimeFormat('en-IN', {dateStyle:'medium', timeZone:'UTC'});
const svgNS = 'http://www.w3.org/2000/svg';
const params = new URLSearchParams(location.search);

const preferredColors = new Map(Object.entries({
  BJP:'#db681b', INC:'#2672a8', SP:'#c84c58', AITC:'#27865c', DMK:'#864765',
  TDP:'#d69f1f', 'JD(U)':'#71752c', SHSUBT:'#874c30', NCPSP:'#6b5aae', SHS:'#9d6920',
  YSRCP:'#3d89a6', IND:'#6b7473', AAP:'#247c89', 'CPI(M)':'#ac363c', RJD:'#547c3b',
  JMM:'#17756b', LJPRV:'#a74b8c', 'JD(S)':'#607d33', JKNC:'#ab3750', JKN:'#ab3750',
}));
const sortText = (a, b) => a.localeCompare(b, 'en-IN');

function el(tag, value, className) {
  const element = document.createElement(tag);
  if (value != null) element.textContent = value;
  if (className) element.className = className;
  return element;
}

function svg(tag, attributes, className) {
  const element = document.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (className) element.setAttribute('class', className);
  return element;
}

function stateLabel(state) {
  return state === 'NCT OF Delhi' ? 'Delhi' : state;
}

function within(value, range) {
  if (!range) return true;
  if (value == null) return false;
  const [start, end] = range.split(':');
  return value >= Number(start) && (!end || value < Number(end));
}

function extent(entries) {
  const left = Math.min(...entries.map(item => item.bounds[0]));
  const top = Math.min(...entries.map(item => item.bounds[1]));
  const width = Math.max(5, Math.max(...entries.map(item => item.bounds[2])) - left);
  const height = Math.max(5, Math.max(...entries.map(item => item.bounds[3])) - top);
  const gap = Math.max(width, height) * 0.065 + 2;
  return [left - gap, top - gap, width + 2 * gap, height + 2 * gap];
}

function stats(label, value) {
  const cell = el('div');
  cell.append(el('dt', label), el('dd', value));
  return cell;
}

function href(label, url) {
  const link = el('a', label);
  link.href = url;
  return link;
}

async function start() {
  const response = await fetch('election-map.json');
  if (!response.ok) throw new Error('Map unavailable');
  const {seats, background, rosterDate} = await response.json();
  const states = [...new Set(seats.map(seat => seat.state))].sort((a, b) => sortText(stateLabel(a), stateLabel(b)));
  const parties = [...new Set(seats.map(seat => seat.party))].sort(sortText);
  const partyColors = new Map(parties.map((party, index) => [
    party, preferredColors.get(party) ?? 'hsl(' + Math.round(index * 137.508 % 360) + ', 54%, 43%)',
  ]));
  stateInput.append(...states.map(state => new Option(stateLabel(state), state)));
  partyInput.append(...parties.map(party => new Option(party === 'IND' ? 'Independent' : party, party)));
  for (const [control, param] of [[stateInput,'state'], [partyInput,'party'], [marginInput,'margin'], [turnoutInput,'turnout']]) {
    const value = params.get(param);
    if ([...control.options].some(option => option.value === value)) control.value = value;
  }
  for (const control of [stateInput, partyInput, marginInput, turnoutInput, seatInput, clearButton]) control.disabled = false;

  let selected = params.get('seat');
  let eligible = new Map();
  let drawn = new Map();

  function updateURL() {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({
      state:stateInput.value, party:partyInput.value, margin:marginInput.value,
      turnout:turnoutInput.value, seat:selected,
    })) {
      if (value) query.set(key, value);
    }
    const url = new URL(location.href);
    url.search = query.toString();
    history.replaceState(null, '', url);
  }

  function renderDetail() {
    const seat = eligible.get(selected);
    if (!seat) {
      const title = el('h3', 'Select a seat');
      title.id = 'seat-heading';
      detail.replaceChildren(title, el('p', 'Click the map or choose a constituency above.', 'hint'));
      return;
    }

    const title = el('h3', seat.name);
    title.id = 'seat-heading';
    const current = el('div', null, 'current');
    current.append(el('small', 'Sitting MP · ' + date.format(new Date(rosterDate + 'T00:00:00Z'))),
      el('strong', seat.mp ? seat.mp.name + ' · ' + seat.mp.party : 'No sitting MP listed in this snapshot'));
    const numbers = el('dl');
    numbers.append(stats('Winning party · 2024', seat.party),
      stats('Winner’s vote share', seat.share == null ? '—' : number.format(seat.share) + '%'),
      stats('Winning margin', seat.margin == null ? 'Unopposed' : number.format(seat.margin) + ' votes'),
      stats('Voter turnout', seat.turnout == null ? 'No poll' : number.format(seat.turnout) + '%'));
    const links = el('div', null, 'profile-links');
    const profile = new URL('./', location.href);
    profile.search = new URLSearchParams({state:seat.state, seat:seat.name});
    links.append(href('Full constituency results', profile));
    for (const [label, page] of [['Constituency answers', 'answers.html'], ['MP performance', 'mp-performance.html'],
      ['Development tracker', 'development.html'], ['Voter participation', 'participation.html']]) {
      const destination = new URL(page, profile);
      destination.search = profile.search;
      links.append(href(label, destination));
    }
    detail.replaceChildren(title, el('p', stateLabel(seat.state), 'hint'), current,
      el('p', '2024 winner · ' + seat.winner, 'hint'), numbers, links);
  }

  function select(id, fromMap = false) {
    if (id && !eligible.has(id)) return;
    for (const shape of drawn.get(selected) ?? []) {
      shape.classList.remove('is-selected');
      if (shape.getAttribute('role') === 'button') shape.setAttribute('aria-pressed', 'false');
    }
    selected = id;
    for (const shape of drawn.get(selected) ?? []) {
      shape.classList.add('is-selected');
      if (shape.getAttribute('role') === 'button') shape.setAttribute('aria-pressed', 'true');
    }
    seatInput.value = id || '';
    renderDetail();
    updateURL();
    if (fromMap && window.matchMedia('(max-width:690px)').matches) {
      byId('seat-heading').scrollIntoView({block:'nearest'});
    }
  }

  function render() {
    const region = stateInput.value;
    const regionalSeats = region ? seats.filter(seat => seat.state === region) : seats;
    const matched = regionalSeats.filter(seat => (!partyInput.value || seat.party === partyInput.value)
      && within(seat.margin, marginInput.value) && within(seat.turnout, turnoutInput.value));
    eligible = new Map(matched.map(seat => [seat.id, seat]));
    if (!eligible.has(selected)) selected = '';
    if (!selected && matched.length === 1) selected = matched[0].id;

    const regionBackground = background.filter(item => !region || item.state === region);
    const frame = extent(regionalSeats);
    map.setAttribute('viewBox', frame.join(' '));
    map.replaceChildren(svg('title', {id:'map-label'}));
    map.firstChild.textContent = stateLabel(region || 'India') + ' Lok Sabha election map';
    for (const item of regionBackground) map.append(svg('path', {d:item.path}, 'map-region'));
    drawn = new Map();
    const legends = new Map();
    const markers = [];
    for (const seat of regionalSeats) {
      const active = eligible.has(seat.id);
      const color = partyColors.get(seat.party);
      const path = svg('path', {d:seat.path}, 'map-shape');
      path.style.setProperty('--party-color', color);
      const title = svg('title', {});
      title.textContent = seat.name + ' · ' + seat.party;
      path.append(title);
      if (active) {
        legends.set(seat.party, (legends.get(seat.party) ?? 0) + 1);
        path.setAttribute('role', 'button');
        path.setAttribute('aria-label', title.textContent);
        path.setAttribute('aria-pressed', 'false');
        if (region) path.setAttribute('tabindex', '0');
        path.addEventListener('click', () => select(seat.id, true));
        path.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            select(seat.id, true);
          }
        });
        const shapeWidth = seat.bounds[2] - seat.bounds[0];
        const shapeHeight = seat.bounds[3] - seat.bounds[1];
        const pointRadius = Math.max(frame[2], frame[3]) / 220;
        if (Math.min(shapeWidth, shapeHeight) < pointRadius * 1.55) {
          const marker = svg('circle', {cx:seat.marker[0], cy:seat.marker[1], r:pointRadius, 'aria-hidden':'true'}, 'map-marker');
          marker.style.setProperty('--party-color', color);
          marker.addEventListener('click', () => select(seat.id, true));
          markers.push(marker);
          drawn.set(seat.id, [path, marker]);
        } else {
          drawn.set(seat.id, [path]);
        }
      } else {
        path.classList.add('is-excluded');
        path.setAttribute('aria-hidden', 'true');
      }
      map.append(path);
    }
    map.append(...markers);

    const legend = [...legends.entries()].sort((a, b) => b[1] - a[1] || sortText(a[0], b[0])).map(([party, count]) => {
      const item = el('span');
      const swatch = el('i');
      swatch.style.background = partyColors.get(party);
      item.append(swatch, party + ' · ' + count);
      return item;
    });
    byId('map-legend').replaceChildren(...legend);
    byId('map-count').textContent = matched.length
      ? number.format(matched.length) + ' of ' + number.format(regionalSeats.length) + ' constituencies shown'
      : 'No constituencies match these filters.';
    seatInput.replaceChildren(new Option('Choose a constituency', ''), ...matched
      .slice().sort((a,b) => sortText(a.name,b.name))
      .map(seat => new Option(seat.name + (region ? '' : ' · ' + stateLabel(seat.state)), seat.id)));
    seatInput.disabled = matched.length === 0;
    select(selected);
  }

  for (const input of [stateInput, partyInput, marginInput, turnoutInput]) input.addEventListener('change', render);
  seatInput.addEventListener('change', () => select(seatInput.value));
  clearButton.addEventListener('click', () => {
    for (const input of [partyInput, marginInput, turnoutInput]) input.value = '';
    render();
  });
  render();
}

start().catch(() => {
  byId('map-count').textContent = 'The map could not be loaded. The election reports are linked below.';
});
