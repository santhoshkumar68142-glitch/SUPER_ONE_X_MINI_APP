"use strict";

(function applyPhotoLayout() {
  function build() {
    const home = document.getElementById("page-home");
    const signals = document.getElementById("page-signals");
    if (!home || !signals || document.getElementById("photoFeatureGrid")) return;

    const panels = [...signals.querySelectorAll(":scope > .panel")];
    const chartPanel = document.getElementById("chart")?.closest(".panel");
    const marketSelector = home.querySelector(".market-selector");
    const assetSelect = document.getElementById("assetSelect");
    const timeframe = document.getElementById("timeframeList");
    if (panels.length < 6 || !chartPanel || !marketSelector || !assetSelect || !timeframe) return;

    const controls = document.createElement("div");
    controls.className = "photo-market-controls";
    controls.append(assetSelect, timeframe);
    marketSelector.append(controls);

    const grid = document.createElement("section");
    grid.id = "photoFeatureGrid";
    grid.setAttribute("aria-label", "Photo-matched Forex prediction and signal panels");

    const left = document.createElement("div");
    left.className = "photo-feature-column photo-feature-left";
    const right = document.createElement("div");
    right.className = "photo-feature-column photo-feature-right";

    const leftTitle = document.createElement("h3");
    leftTitle.className = "photo-feature-title";
    leftTitle.textContent = "CANDLE PREDICTION";
    const rightTitle = document.createElement("h3");
    rightTitle.className = "photo-feature-title";
    rightTitle.textContent = "LIVE SIGNALS";

    left.append(leftTitle, panels[1], panels[3], panels[4]);
    right.append(rightTitle, panels[0], panels[2], panels[5]);
    grid.append(left, right);
    chartPanel.after(grid);

    const rename = (panel, heading) => {
      const h = panel?.querySelector(".section-heading h3");
      if (h) h.textContent = heading;
    };
    rename(panels[0], "BUY / SELL LIVE SIGNALS");
    rename(panels[1], "ENTRY TIMING TO NEXT CANDLE");
    rename(panels[2], "MARKET STRENGTH");
    rename(panels[3], "NEXT CANDLE UP OR DOWN");
    rename(panels[4], "PRE-CANDLE PREDICTION");
    rename(panels[5], "ADVANCED PREDICTION TOOL");

    home.querySelector(".welcome-section")?.classList.add("photo-hidden");
    home.querySelector(".overview-grid")?.classList.add("photo-hidden");
    document.getElementById("homeSignalResult")?.classList.add("photo-hidden");
    document.getElementById("brokerFeedPanel")?.classList.add("photo-hidden");
    home.querySelectorAll(":scope > .panel").forEach(panel => {
      if (panel !== marketSelector && panel !== chartPanel) panel.classList.add("photo-hidden");
    });

    document.querySelector(".brand")?.classList.add("photo-hidden");
    document.querySelector(".bottom-nav")?.classList.add("photo-hidden");
    document.querySelector(".app-footer")?.classList.add("photo-hidden");

    ["providerSelect", "marketType", "assetInfo"].forEach(id =>
      document.getElementById(id)?.classList.add("photo-hidden")
    );
    document.querySelector('label[for="providerSelect"]')?.classList.add("photo-hidden");
    document.querySelector('label[for="marketType"]')?.classList.add("photo-hidden");
    document.querySelector(".expiry-control")?.classList.add("photo-hidden");

    document.querySelectorAll(".page").forEach(page => {
      if (page !== home) page.classList.remove("active");
    });
    document.querySelector(".topbar")?.classList.add("photo-topbar");
    document.body.classList.add("photo-reference-mode");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build, { once: true });
  } else {
    build();
  }
})();
