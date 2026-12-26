// Copies only the app files into dist/ for Cloudflare Pages (functions/ is picked up from the project root).
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const dist = path.join(root, "dist");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);
for (const item of ["index.html", "css", "fonts", "js", "_headers"]) {
  fs.cpSync(path.join(root, item), path.join(dist, item), { recursive: true });
}
console.log("Built dist/ with", fs.readdirSync(dist).join(", "));
