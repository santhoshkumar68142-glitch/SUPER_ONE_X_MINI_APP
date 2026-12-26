import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dist = path.join(root, "frontend", "dist");
const assets = path.join(dist, "assets");
const indexPath = path.join(dist, "index.html");

function fail(message) {
  console.error("Build verification failed: " + message);
  process.exitCode = 1;
}

if (!fs.existsSync(indexPath)) {
  fail("frontend/dist/index.html was not generated.");
} else {
  const html = fs.readFileSync(indexPath, "utf8");
  if (!fs.existsSync(assets)) {
    fail("frontend/dist/assets directory is missing.");
  } else {
    const files = fs.readdirSync(assets);
    const jsFiles = files.filter(file => file.endsWith(".js"));
    const cssFiles = files.filter(file => file.endsWith(".css"));
    if (!jsFiles.length) fail("Vite did not emit a JavaScript bundle.");
    if (!cssFiles.length) fail("Vite did not emit the stylesheet bundle.");
    if (jsFiles.length && !jsFiles.some(file => html.includes(file))) {
      fail("Built index.html does not reference its JavaScript bundle.");
    }
    if (cssFiles.length && !cssFiles.some(file => html.includes(file))) {
      fail("Built index.html does not reference its CSS bundle.");
    }
    const bundle = jsFiles.map(file => fs.readFileSync(path.join(assets, file), "utf8")).join("\n");
    for (const marker of [
      "SUPER_ONE_FOREX_PROVIDER",
      "SUPER_ONE_CALIBRATION",
      "SUPER_ONE_STRATEGY_LAB",
      "SUPER_ONE_ALERTS"
    ]) {
      if (!bundle.includes(marker)) fail("JavaScript bundle is missing " + marker + ".");
    }
    if (!process.exitCode) {
      console.log("Verified Vite output: " + jsFiles.length + " JavaScript bundle(s), " +
        cssFiles.length + " CSS bundle(s), and all core application engines.");
    }
  }
}
