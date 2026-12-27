"use strict";

(function applyPhotoLayout() {
  const home = document.getElementById("page-home");
  const signals = document.getElementById("page-signals");
  if (!home || !signals) return;

  const panels = [...signals.querySelectorAll(":scope > .panel")];
  if (panels.length < 6) return;

  const chartPanel = document.getElementById("chart")?.closest(".panel");
  if (!chartPanel) return;

  const grid = document.createElement("section");
  grid.id = "photoFeatureGrid";
  grid.setAttribute("aria-label", "Live Forex prediction and signal tools");

  const left = document.createElement("div");
  left.className = "photo-feature-column photo-feature-left";
  const right = document.createElement("div");
  right.className = "photo-feature-column photo-feature-right";

  const leftTitle = document.createElement("h3");
  leftTitle.className = "photo-feature-title";
  leftTitle.textContent = "CANDLE PREDICTION";
  const rightTitle = document.createElement("h3");
  rightTitle.className = "photo-feature-title";
  rightTitle.textContent = "LIVE SIGNALS & ADVANCED TOOL";

  left.append(leftTitle, panels[1], panels[3], panels[4]);
  right.append(rightTitle, panels[0], panels[2], panels[5]);
  grid.append(left, right);
  chartPanel.after(grid);

  const marketSelector = home.querySelector(".market-selector");
  const timeframe = document.getElementById("timeframeList");
  if (marketSelector && timeframe) {
    const controls = document.createElement("div");
    controls.className = "photo-market-controls";
    controls.append(marketSelector.querySelector("#assetSelect"), timeframe);
    marketSelector.append(controls);
  }

  home.querySelector(".welcome-section")?.remove();
  home.querySelector(".overview-grid")?.remove();
  document.getElementById("homeSignalResult")?.remove();
  document.getElementById("brokerFeedPanel")?.remove();
  home.querySelectorAll(":scope > .panel").forEach(panel => {
    if (!panel.classList.contains("market-selector") && panel !== chartPanel) panel.remove();
  });

  document.querySelectorAll(".page").forEach(page => {
    if (page !== home) page.classList.remove("active");
  });
  document.querySelector(".bottom-nav")?.remove();
  document.querySelector(".app-footer")?.remove();
  document.querySelector(".brand")?.remove();
  document.querySelector(".topbar")?.classList.add("photo-topbar");

  const providerLabel = marketSelector?.querySelector('label[for="providerSelect"]');
  const providerSelect = document.getElementById("providerSelect");
  const modeLabel = marketSelector?.querySelector('label[for="marketType"]');
  const marketType = document.getElementById("marketType");
  providerLabel?.remove();
  providerSelect?.remove();
  modeLabel?.remove();
  marketType?.remove();
  document.getElementById("assetInfo")?.remove();

  const expiryControl = document.querySelector(".expiry-control");
  expiryControl?.remove();

  const mtfHeading = panels[2]?.querySelector("h3");
  if (mtfHeading) mtfHeading.textContent = "MARKET STRENGTH";
  const preAdvanceHeading = panels[3]?.querySelector("h3");
  if (preAdvanceHeading) preAdvanceHeading.textContent = "PRE-CANDLE PREDICTION";
  const predictionHeading = panels[5]?.querySelector("h3");
  if (predictionHeading) predictionHeading.textContent = "ADVANCED PREDICTION TOOL";
  const timingHeading = panels[1]?.querySelector("h3");
  if (timingHeading) timingHeading.textContent = "ENTRY TIMING TO NEXT CANDLE";
  const signalHeading = panels[0]?.querySelector("h3");
  if (signalHeading) signalHeading.textContent = "BUY / SELL LIVE SIGNALS";
})();
