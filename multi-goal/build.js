"use strict";
// Generate a portable copy that does not depend on neighboring files.
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, file), "utf8");
function bundle() {
  let output = read("index.html").replace('<link rel="stylesheet" href="style.css">',
    () => "<style>\n" + read("style.css") + "</style>");
  for (const file of ["core.js", "app.js"]) {
    output = output.replace('<script src="' + file + '" defer></script>', "");
  }
  const code = read("core.js") + "\n" + read("app.js");
  if (/<\/script/i.test(code)) throw new Error("Unexpected script terminator in source");
  return output.replace("<head>", () => "<head>\n<!--\n" + read("LICENSE") + "-->").replace("</body>", () => "<script>\n" + code + "</script>\n</body>");
}
if (require.main === module) fs.writeFileSync(path.join(__dirname, "Nurse-CE-Tracker.html"), bundle());
module.exports = bundle;
