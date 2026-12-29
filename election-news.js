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
