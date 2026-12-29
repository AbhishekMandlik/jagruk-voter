"use strict";

function sharedPageUrl(controls) {
  const canonical = document.querySelector('link[rel="canonical"]');
  const url = new URL(canonical?.href || location.href);
  url.search = "";
  url.hash = "";
  const current = new URLSearchParams(location.search);
  for (const key of (controls.dataset.shareParams || "").split(" ").filter(Boolean)) {
    if (current.has(key)) url.searchParams.set(key, current.get(key));
  }
  if (url.searchParams.has("seat") && controls.dataset.seatTarget) {
    url.hash = controls.dataset.seatTarget;
  }
  return url.href;
}

for (const controls of document.querySelectorAll("[data-share-page]")) {
  const copy = controls.querySelector("[data-copy]");
  const share = controls.querySelector("[data-share]");
  const status = controls.querySelector("[role=status]");
  const fallback = controls.querySelector("input");
  controls.hidden = false;
  share.hidden = typeof navigator.share !== "function";

  function showLink(url) {
    fallback.value = url;
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
    status.textContent = "Select and copy this link.";
  }

  copy.addEventListener("click", async () => {
    const url = sharedPageUrl(controls);
    try {
      await navigator.clipboard.writeText(url);
      fallback.hidden = true;
      status.textContent = "Link copied.";
    } catch {
      showLink(url);
    }
  });

  share.addEventListener("click", async () => {
    const url = sharedPageUrl(controls);
    try {
      await navigator.share({ title: document.title, url });
    } catch (error) {
      if (error.name !== "AbortError") showLink(url);
    }
  });
}
