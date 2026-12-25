
:root {
  --bg: #050811;
  --panel: #0b1220;
  --panel2: #101b2d;
  --border: #1b2b43;
  --blue: #19baff;
  --cyan: #00e5ff;
  --purple: #8b5cf6;
  --green: #00e6a0;
  --red: #ff496c;
  --yellow: #ffc857;
  --text: #f1f6ff;
  --muted: #8292aa;
  --shadow: 0 12px 35px rgba(0,0,0,.28);
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html {
  scroll-behavior: smooth;
  background: var(--bg);
}

body {
  min-height: 100vh;
  padding-bottom: 92px;
  background:
    radial-gradient(ellipse at 8% 0%, rgba(25,186,255,.10), transparent 35%),
    radial-gradient(ellipse at 92% 5%, rgba(139,92,246,.09), transparent 32%),
    var(--bg);
  color: var(--text);
  font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 14px;
  line-height: 1.5;
}

button, select, input {
  font: inherit;
}

button {
  cursor: pointer;
}

.app-shell {
  width: 100%;
  max-width: 1100px;
  margin: auto;
  padding: 14px;
}

/* HEADER */

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 15px 17px;
  border: 1px solid var(--border);
  border-radius: 15px;
  background: rgba(11,18,32,.96);
  box-shadow: var(--shadow);
}

.brand {
  display: flex;
  align-items: center;
  gap: 11px;
}

.brand-icon {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--blue), var(--purple));
  color: #fff;
  font-size: 24px;
  font-weight: 900;
  box-shadow: 0 0 22px rgba(25,186,255,.25);
}

.brand h1 {
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 1.4px;
}

.brand h1 span,
.footer-brand span {
  color: var(--cyan);
}

.brand-text p {
  color: var(--muted);
  font-size: 8px;
  letter-spacing: 1.7px;
}

.connection-status {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .8px;
}

.status-dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--yellow);
  box-shadow: 0 0 12px var(--yellow);
}

/* BOTTOM NAVIGATION */

.bottom-nav {
  position: fixed;
  z-index: 100;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%);
  width: min(94%, 560px);
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 4px;
  padding: 8px;
  border: 1px solid rgba(25,186,255,.25);
  border-radius: 17px;
  background: rgba(8,14,26,.96);
  box-shadow: 0 8px 35px rgba(0,0,0,.55), 0 0 20px rgba(25,186,255,.08);
  backdrop-filter: blur(16px);
}

.nav-btn {
  min-width: 0;
  padding: 10px 3px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  transition: .2s ease;
}

.nav-btn:hover,
.nav-btn.active {
  border-color: rgba(25,186,255,.28);
  background: rgba(25,186,255,.12);
  color: var(--cyan);
  box-shadow: inset 0 0 14px rgba(25,186,255,.05);
}

/* SEPARATE PAGES */

.page {
  display: none;
  width: 100%;
  animation: pageIn .22s ease;
}

.page.active {
  display: block;
}

@keyframes pageIn {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.page-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  padding: 22px 4px 17px;
}

.page-heading h2,
.welcome-section h2 {
  font-size: clamp(22px, 4vw, 30px);
  font-weight: 850;
  letter-spacing: -.5px;
}

.eyebrow {
  margin-bottom: 5px;
  color: var(--cyan);
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 2px;
}

.muted {
  color: var(--muted);
  font-size: 11px;
}

.welcome-section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 20px 4px;
}

.market-clock {
  min-width: 100px;
  text-align: right;
}

.market-clock strong {
  display: block;
  color: var(--cyan);
  font-size: 19px;
  font-variant-numeric: tabular-nums;
}

.market-clock small {
  color: var(--muted);
  font-size: 8px;
  letter-spacing: 2px;
}

/* OVERVIEW */

.overview-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}

.overview-card {
  min-width: 0;
  padding: 15px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: linear-gradient(145deg, var(--panel2), var(--panel));
}

.overview-card span,
.overview-card small {
  display: block;
  color: var(--muted);
  font-size: 9px;
  letter-spacing: .7px;
}

.overview-card strong {
  display: block;
  margin: 7px 0;
  color: var(--cyan);
  font-size: 21px;
  font-variant-numeric: tabular-nums;
}

/* PANELS */

.panel {
  min-width: 0;
  margin-bottom: 14px;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: linear-gradient(145deg, rgba(16,27,45,.97), rgba(8,14,25,.98));
  box-shadow: var(--shadow);
  transition: border-color .2s ease;
}

.panel:hover {
  border-color: rgba(25,186,255,.35);
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 16px;
}

.section-heading h3 {
  font-size: 12px;
  font-weight: 850;
  letter-spacing: .8px;
}

.section-indicator,
.live-label {
  padding: 5px 8px;
  border: 1px solid rgba(25,186,255,.3);
  border-radius: 6px;
  background: rgba(25,186,255,.08);
  color: var(--cyan);
  font-size: 8px;
  font-weight: 800;
  letter-spacing: .8px;
}

.engine-status {
  padding: 5px 8px;
  border: 1px solid rgba(255,200,87,.3);
  border-radius: 6px;
  background: rgba(255,200,87,.08);
  color: var(--yellow);
  font-size: 8px;
  font-weight: 900;
}

/* INPUTS */

label {
  display: block;
  margin: 13px 0 7px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
}

select {
  width: 100%;
  min-height: 44px;
  padding: 0 12px;
  outline: none;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: #080e1b;
  color: var(--text);
}

select:focus {
  border-color: var(--blue);
  box-shadow: 0 0 0 3px rgba(25,186,255,.08);
}

.helper-text {
  margin-top: 11px;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.7;
}

/* CHART */

.chart-price {
  text-align: right;
}

.chart-price strong {
  display: block;
  color: var(--cyan);
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}

.chart-price span {
  color: var(--muted);
  font-size: 10px;
}

.timeframe-list {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 12px;
}

.timeframe {
  min-width: 42px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: #090f1c;
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
}

.timeframe:hover,
.timeframe.active {
  border-color: var(--blue);
  background: rgba(25,186,255,.13);
  color: var(--cyan);
  box-shadow: 0 0 12px rgba(25,186,255,.1);
}

.chart-container {
  position: relative;
  width: 100%;
  height: 320px;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #080e19;
}

.chart-placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 15px;
  text-align: center;
  color: var(--muted);
  pointer-events: none;
}

.chart-placeholder strong {
  color: var(--cyan);
  font-size: 11px;
  letter-spacing: 1.5px;
}

.chart-placeholder p {
  font-size: 10px;
}

.placeholder-icon {
  color: var(--blue);
  font-size: 34px;
}

.candle-details {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 13px;
}

.candle-details div,
.pre-candle-grid div {
  min-width: 0;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: rgba(5,10,20,.5);
}

.candle-details span,
.pre-candle-grid span {
  display: block;
  margin-bottom: 5px;
  color: var(--muted);
  font-size: 8px;
  letter-spacing: .8px;
}

.candle-details strong,
.pre-candle-grid strong {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.countdown-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 13px;
  padding: 12px;
  border: 1px solid rgba(25,186,255,.12);
  border-radius: 8px;
  background: rgba(25,186,255,.06);
  color: var(--muted);
  font-size: 10px;
}

.countdown-row strong {
  color: var(--cyan);
  font-size: 17px;
  font-variant-numeric: tabular-nums;
}

/* SIGNAL RESULT */

.signal-result {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 100px;
  padding: 17px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: rgba(5,10,20,.6);
}

.signal-symbol {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  flex-shrink: 0;
  border-radius: 12px;
  background: rgba(255,200,87,.1);
  color: var(--yellow);
  font-size: 26px;
  font-weight: 900;
}

.signal-result strong {
  display: block;
  color: var(--yellow);
  font-size: 26px;
  letter-spacing: 1px;
}

.signal-result p {
  margin-top: 4px;
  color: var(--muted);
  font-size: 10px;
}

.signal-result.call {
  border-color: rgba(0,230,160,.4);
}

.signal-result.call strong,
.signal-result.call .signal-symbol {
  color: var(--green);
}

.signal-result.call .signal-symbol {
  background: rgba(0,230,160,.1);
}

.signal-result.put {
  border-color: rgba(255,73,108,.4);
}

.signal-result.put strong,
.signal-result.put .signal-symbol {
  color: var(--red);
}

.signal-result.put .signal-symbol {
  background: rgba(255,73,108,.1);
}

.signal-result.wait strong {
  color: var(--yellow);
}

.signal-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.signal-metrics div {
  min-width: 0;
  padding: 10px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: rgba(5,10,20,.4);
}

.signal-metrics span,
.performance-grid span {
  display: block;
  color: var(--muted);
  font-size: 8px;
}

.signal-metrics strong {
  display: block;
  margin-top: 6px;
  color: var(--cyan);
  font-size: 14px;
}

.signal-note {
  margin-top: 12px;
  padding: 11px;
  border-left: 3px solid var(--yellow);
  border-radius: 4px;
  background: rgba(255,200,87,.06);
  color: var(--muted);
  font-size: 10px;
  line-height: 1.7;
}

/* PRE-CANDLE */

.pre-candle-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.pre-candle-grid strong {
  color: var(--cyan);
}

/* PREDICTION */

.prediction-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 11px;
}

.prediction-card {
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: rgba(5,10,20,.5);
}

.prediction-card span {
  display: block;
  color: var(--muted);
  font-size: 8px;
  font-weight: 800;
  letter-spacing: .7px;
}

.prediction-card strong {
  display: block;
  margin: 8px 0;
  font-size: 22px;
}

.call-card strong {
  color: var(--green);
}

.put-card strong {
  color: var(--red);
}

.probability-track {
  height: 5px;
  overflow: hidden;
  border-radius: 5px;
  background: #202a3b;
}

.probability-track div {
  width: 0%;
  height: 100%;
  border-radius: inherit;
  transition: width .3s ease;
}

#callProbabilityBar {
  background: var(--green);
}

#putProbabilityBar {
  background: var(--red);
}

/* SCANNER AND HISTORY */

.scanner-header,
.history-header {
  display: grid;
  grid-template-columns: 1.2fr 1fr 1fr;
  gap: 8px;
  padding: 10px 5px;
  border-bottom: 1px solid var(--border);
  color: var(--muted);
  font-size: 8px;
  font-weight: 800;
  letter-spacing: .6px;
}

.history-header {
  grid-template-columns: 1fr 1.2fr .8fr .8fr;
}

.empty-state {
  padding: 22px 10px;
  color: var(--muted);
  text-align: center;
  font-size: 10px;
  line-height: 1.7;
}

/* PERFORMANCE */

.performance-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.performance-grid div {
  padding: 13px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: rgba(5,10,20,.45);
}

.performance-grid strong {
  display: block;
  margin-top: 7px;
  color: var(--cyan);
  font-size: 21px;
}

/* SETTINGS */

.settings-row,
.alert-settings {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 13px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
}

.alert-settings label {
  margin: 0;
}

.alert-settings input {
  width: 18px;
  height: 18px;
  accent-color: var(--blue);
}

/* FOOTER */

.app-footer {
  margin: 24px 0 10px;
  padding: 22px 10px;
  border-top: 1px solid var(--border);
  text-align: center;
}

.footer-brand {
  color: var(--text);
  font-size: 16px;
  font-weight: 900;
  letter-spacing: 2px;
}

.app-footer p {
  margin-top: 6px;
  color: var(--muted);
  font-size: 9px;
}

/* RESPONSIVE */

@media (min-width: 760px) {
  .app-shell {
    padding: 22px;
  }

  .page-heading {
    padding-top: 28px;
  }

  .panel {
    padding: 22px;
  }

  .chart-container {
    height: 390px;
  }
}

@media (max-width: 600px) {
  .app-shell {
    padding: 10px;
  }

  .topbar {
    padding: 11px;
  }

  .brand-icon {
    width: 36px;
    height: 36px;
    font-size: 21px;
  }

  .brand h1 {
    font-size: 16px;
  }

  .brand-text p {
    font-size: 6px;
    letter-spacing: 1px;
  }

  .connection-status {
    gap: 5px;
    font-size: 7px;
  }

  .welcome-section {
    padding: 17px 3px;
  }

  .welcome-section h2,
  .page-heading h2 {
    font-size: 22px;
  }

  .overview-grid {
    gap: 7px;
  }

  .overview-card {
    padding: 10px 8px;
  }

  .overview-card span,
  .overview-card small {
    font-size: 7px;
  }

  .overview-card strong {
    font-size: 16px;
  }

  .panel {
    padding: 14px;
    border-radius: 12px;
  }

  .chart-container {
    height: 270px;
  }

  .chart-price strong {
    font-size: 16px;
  }

  .timeframe-list {
    gap: 5px;
  }

  .timeframe {
    min-width: 36px;
    padding: 7px 8px;
    font-size: 8px;
  }

  .candle-details {
    gap: 5px;
  }

  .candle-details div {
    padding: 8px 5px;
  }

  .candle-details span {
    font-size: 7px;
  }

  .candle-details strong {
    font-size: 9px;
  }

  .signal-result {
    padding: 12px;
  }

  .signal-result strong {
    font-size: 22px;
  }

  .signal-metrics {
    gap: 5px;
  }

  .signal-metrics div {
    padding: 8px 5px;
  }

  .signal-metrics span {
    font-size: 7px;
  }

  .signal-metrics strong {
    font-size: 11px;
  }

  .pre-candle-grid {
    gap: 5px;
  }

  .pre-candle-grid div {
    padding: 8px 5px;
  }

  .pre-candle-grid span {
    font-size: 7px;
  }

  .pre-candle-grid strong {
    font-size: 9px;
  }

  .prediction-card {
    padding: 11px;
  }

  .prediction-card strong {
    font-size: 19px;
  }

  .bottom-nav {
    bottom: 8px;
    width: 96%;
    padding: 6px;
  }

  .nav-btn {
    padding: 9px 2px;
    font-size: 9px;
  }
}

@media (max-width: 360px) {
  .brand h1 {
    font-size: 14px;
  }

  .brand-text p {
    font-size: 5px;
  }

  .connection-status {
    font-size: 6px;
  }

  .market-clock strong {
    font-size: 15px;
  }

  .overview-card strong {
    font-size: 14px;
  }

  .signal-metrics strong {
    font-size: 10px;
  }
}

/* MULTI-PAIR SCANNER CONTROLS */
.primary-button {
  display: block;
  width: 100%;
  margin: 12px 0;
  padding: 12px 14px;
  border: 1px solid #126b8a;
  border-radius: 10px;
  background: linear-gradient(110deg, #12304a, #0d5264);
  color: #e8faff;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .06em;
}
.primary-button:disabled {
  cursor: wait;
  opacity: .6;
}
.scanner-result-row strong {
  color: var(--text);
}


/* MARKET INTELLIGENCE */
.intel-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:12px}
.intel-grid div,.intel-levels div{min-width:0;padding:12px;border:1px solid var(--border);border-radius:9px;background:rgba(5,10,20,.45)}
.intel-grid span,.intel-levels span{display:block;color:var(--muted);font-size:8px;font-weight:800;letter-spacing:.6px}
.intel-grid strong,.intel-levels strong{display:block;margin-top:7px;color:var(--cyan);font-size:13px;overflow-wrap:anywhere}
.intel-levels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
@media(max-width:360px){.intel-grid{grid-template-columns:1fr}.intel-levels strong{font-size:10px}}

/* STRATEGY LAB */
.strategy-result{display:grid;gap:5px;padding:13px 6px;border-bottom:1px solid var(--border)}
.strategy-result strong{font-size:11px;letter-spacing:.5px}
.strategy-result span{font-size:10px;color:var(--muted)}
.strategy-result b{font-size:13px;color:var(--cyan)}
.expiry-control{margin-top:10px}
@media(max-width:520px){.bottom-nav{grid-template-columns:repeat(9,minmax(68px,1fr));overflow-x:auto}.nav-btn{white-space:nowrap}}

/* ENTRY TIMING + ICT/SMC */
#page-ict .intel-grid strong{font-size:11px;line-height:1.4}
#ictFvgList .settings-row{font-size:11px;color:var(--cyan)}
#page-ict .panel{overflow:hidden}


/* PRE-ADVANCE MODEL + ALERTS CENTRE */
#page-alerts .scanner-result-row{grid-template-columns:1fr .8fr 1.2fr!important;align-items:center;font-size:10px;padding:12px 4px}
#page-alerts .scanner-result-row span{overflow-wrap:anywhere}

/* STRATEGY LAB — ranking, drawdown and trade details */
.strategy-ranking{margin:12px 0;padding:12px;border:1px solid var(--border);border-radius:10px;display:grid;gap:9px}
.strategy-ranking>strong{font-size:10px;letter-spacing:.7px;color:var(--muted)}
.strategy-rank-row{display:flex;justify-content:space-between;gap:10px;font-size:11px}
.strategy-rank-row span{color:var(--text)}
.strategy-rank-row b{color:var(--cyan);white-space:nowrap}
.strategy-risk{font-size:10px;color:var(--muted)}
.strategy-trade-details{margin-top:8px;border-top:1px solid var(--border);padding-top:8px}
.strategy-trade-details summary{font-size:10px;color:var(--cyan);cursor:pointer;letter-spacing:.4px}
.strategy-trade-list{display:grid;gap:7px;margin-top:9px}
.strategy-trade-row{display:grid;grid-template-columns:1fr auto auto;gap:5px 8px;align-items:center;padding:8px;background:var(--surface-2,rgba(255,255,255,.025));border-radius:7px;font-size:10px}
.strategy-trade-row span:first-child{color:var(--muted);min-width:0;overflow-wrap:anywhere}
.strategy-trade-row small{grid-column:1/-1;color:var(--muted)}
.trade-win{color:var(--success,#35d39a)}
.trade-loss{color:var(--danger,#ff647c)}
.trade-draw{color:var(--muted)}

/* PAPER HISTORY AND PERFORMANCE ANALYTICS */
.history-filters{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:12px 0}
.history-filters label{display:grid;gap:5px;color:var(--muted);font-size:10px}
.history-filters label:last-child{grid-column:1/-1}
.history-filters select,.history-filters input{width:100%;min-width:0;padding:9px;border:1px solid var(--border);border-radius:7px;background:var(--surface-2,rgba(255,255,255,.035));color:var(--text);font:inherit}
.history-record{padding:11px 4px;border-bottom:1px solid var(--border);display:grid;gap:5px}
.history-record-top{display:flex;justify-content:space-between;gap:10px;font-size:11px}
.history-record p,.history-record small{margin:0;color:var(--muted);font-size:10px;line-height:1.45}
.history-result-win{color:var(--success,#35d39a)}
.history-result-loss{color:var(--danger,#ff647c)}
.history-result-draw{color:var(--warning,#ffc857)}
.history-result-pending{color:var(--cyan,#39bfff)}
.history-result-cancelled{color:var(--muted)}
.paper-breakdown-row{display:flex;justify-content:space-between;gap:10px;padding:9px 2px;border-bottom:1px solid var(--border);font-size:10px}
.paper-breakdown-row span{color:var(--muted)}
.paper-breakdown-row b{text-align:right}
.subsection-title{margin:16px 0 6px;font-size:10px;letter-spacing:.7px;color:var(--muted)}

/* HISTORY EXPORT AND PAPER ANALYTICS CHARTS */
.history-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:12px 0}
.history-actions .helper-text{font-size:10px}
.paper-chart{width:100%;min-height:80px;padding:8px;border:1px solid var(--border);border-radius:9px;background:rgba(255,255,255,.015)}
.paper-chart svg{display:block;width:100%;height:auto;max-height:190px;overflow:visible}
.chart-caption{margin-top:6px;color:var(--muted);font-size:10px}
.analytics-bars{display:grid;gap:9px}
.analytics-bar-row{display:grid;grid-template-columns:minmax(64px,1fr) minmax(70px,2fr) auto;align-items:center;gap:9px;font-size:10px}
.analytics-bar-row>span{overflow-wrap:anywhere;color:var(--muted)}
.analytics-bar-row>b{text-align:right;white-space:nowrap}
.analytics-bar-track{height:8px;border-radius:99px;overflow:hidden;background:#17263a}
.analytics-bar-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,#19baff,#00e6a0);min-width:0}
