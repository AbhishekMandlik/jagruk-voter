"use strict";

const newsFilter = document.querySelector("#election-news-state");
const newsCards = document.querySelectorAll("[data-news-state]");
if (newsFilter && newsCards.length) {
  document.querySelector("#election-filter").hidden = false;
  const startingState = new URLSearchParams(location.search).get("state");
  if ([...newsFilter.options].some(option => option.value === startingState)) {
    newsFilter.value = startingState;
  }

  function filterNews() {
    for (const card of newsCards) {
      card.hidden = Boolean(newsFilter.value && newsFilter.value !== card.dataset.newsState);
    }
  }

  filterNews();
  newsFilter.addEventListener("change", () => {
    filterNews();
    const url = new URL(location.href);
    if (newsFilter.value) url.searchParams.set("state", newsFilter.value);
    else url.searchParams.delete("state");
    history.replaceState(null, "", url);
  });
}
