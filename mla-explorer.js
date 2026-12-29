"use strict";

const newsFilter = document.querySelector("#election-news-state");
const newsCards = document.querySelectorAll("[data-news-state]");
if (newsFilter && newsCards.length) {
  document.querySelector("#election-filter").hidden = false;
  newsFilter.addEventListener("change", () => {
    for (const card of newsCards) {
      card.hidden = Boolean(newsFilter.value && newsFilter.value !== card.dataset.newsState);
    }
  });
}

async function loadAssemblyExplorer() {
  const state = document.querySelector("#mla-state");
  const seat = document.querySelector("#mla-seat");
  const status = document.querySelector("#mla-status");
  const insight = document.querySelector("#mla-insight");
  const files = ["assembly-results-1.json","assembly-results-2.json","assembly-results-3.json","assembly-results-4.json","assembly-results-5.json","assembly-results-6.json","assembly-results-7.json","assembly-results-8.json","assembly-results-9.json","assembly-results-10.json","assembly-results-11.json","assembly-results-12.json","assembly-results-13.json"];
  const groups = await Promise.all(files.map(async (file) => {
    const response = await fetch(file);
    if (!response.ok) throw new Error("Could not load Assembly results");
    return response.json();
  }));
  const results = Object.assign({}, ...groups);
  const incoming = new URLSearchParams(location.search);
  const number = new Intl.NumberFormat("en-IN");
  const display = (name) => name.replaceAll("_", " ");
  const votes = (value) => value == null || value === 0 ? "Unavailable" : number.format(value);
  const percentage = (value) => value == null || value === 0 ? "Unavailable" : number.format(value) + "%";
  const stateReports = {
    Uttar_Pradesh: "#state-uttar-pradesh",
    Maharashtra: "#state-maharashtra",
    Bihar: "#state-bihar"
  };
  const upProfiles = { 322: "gorakhpur-urban", 389: "varanasi-south" };

  function element(tag, text) {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
  }

  function link(label, url) {
    const item = element("a", label);
    item.href = url;
    return item;
  }

  function showSeat() {
    const [year, seats] = results[state.value];
    const row = seats.find(([id]) => String(id) === seat.value);
    insight.replaceChildren();
    insight.hidden = !row;
    if (!row) return;
    const [id, name, turnout, candidates] = row;
    const heading = element("h3", display(name));
    const context = element("p", display(state.value) + " · Assembly seat " + id + " · " + year + " general election");
    const table = document.createElement("table");
    const head = table.createTHead().insertRow();
    for (const label of ["Candidate", "Party", "Votes", "Vote share"]) {
      const cell = element("th", label);
      cell.scope = "col";
      head.append(cell);
    }
    const body = table.createTBody();
    candidates.forEach(([candidate, party, count, share], index) => {
      const tr = body.insertRow();
      const label = element("th", candidate + (index ? " (runner-up)" : " (winner)"));
      label.scope = "row";
      tr.append(label, element("td", party), element("td", votes(count)), element("td", percentage(share)));
    });
    const scroller = document.createElement("div");
    scroller.className = "mla-table";
    scroller.tabIndex = 0;
    scroller.setAttribute("role", "region");
    scroller.setAttribute("aria-label", name + " election results");
    scroller.append(table);
    const [winner, runnerUp] = candidates;
    const margin = winner?.[2] && runnerUp?.[2] && winner[2] >= runnerUp[2]
      ? number.format(winner[2] - runnerUp[2]) + " votes"
      : "Unavailable";
    insight.append(heading, context, element("p", "Winning margin: " + margin + " · Turnout: " + percentage(turnout)), scroller);
    const profile = state.value === "Uttar_Pradesh" ? upProfiles[id] : undefined;
    const disclosure = document.createElement("p");
    if (profile) {
      const record = document.getElementById(profile);
      const details = document.createElement("details");
      details.open = true;
      details.append(element("summary", "Verified affidavits, MLA profile and regional development"));
      for (const element of record.querySelectorAll(":scope > p:not(:nth-child(3)), :scope > .mla-table, :scope > h4")) {
        details.append(element.cloneNode(true));
      }
      disclosure.append(link("Open the permanent seat profile in this page", "#" + profile));
      insight.append(details);
    } else {
      disclosure.append("Verified seat-level asset figures, case summaries and project milestones are unavailable here. Search the ", link("ECI affidavit portal", "https://affidavit.eci.gov.in/"), " using the state, seat and election year.");
    }
    insight.append(disclosure);
    if (stateReports[state.value]) {
      const report = document.createElement("p");
      report.append(link("See this state’s Assembly disclosure figures", stateReports[state.value]));
      insight.append(report);
    }
    if (state.value === "Meghalaya" && id === 23) {
      const source = document.createElement("p");
      source.append(link("Sohiong deferred poll result", "https://www.newindianexpress.com/india/northeast/2023/May/13/udp-wins-sohiong-seat-in-meghalaya-deferred-poll-2574805.html"));
      insight.append(source);
    }
  }

  function fillSeats(preferred) {
    const [year, seats] = results[state.value];
    seat.replaceChildren(new Option("Select a constituency", ""));
    for (const [id, name] of seats) {
      seat.add(new Option(display(name), String(id)));
    }
    seat.disabled = false;
    seat.value = seats.some(([id]) => String(id) === preferred) ? preferred : "";
    status.textContent = number.format(seats.length) + " constituencies · " + year + " general election";
    showSeat();
  }

  function updateUrl() {
    const url = new URL(location.href);
    url.searchParams.set("state", state.value);
    if (seat.value) url.searchParams.set("seat", seat.value);
    else url.searchParams.delete("seat");
    history.replaceState(null, "", url);
  }

  for (const name of Object.keys(results)) state.add(new Option(display(name), name));
  state.value = Object.hasOwn(results, incoming.get("state")) ? incoming.get("state") : "Uttar_Pradesh";
  state.disabled = false;
  fillSeats(incoming.get("seat"));
  state.addEventListener("change", () => { fillSeats(); updateUrl(); });
  seat.addEventListener("change", () => { showSeat(); updateUrl(); });
}

loadAssemblyExplorer().catch(() => {
  document.querySelector("#mla-status").textContent = "The constituency results could not load. Use the linked ECI statistical reports below.";
});
