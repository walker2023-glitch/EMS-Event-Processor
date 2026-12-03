// The approved file remains the build's visual source of truth, never a substitute design.
import { readFile, writeFile } from "node:fs/promises";
const template = await readFile(
  new URL("../docs/frontend/ems-event-planner-prototype.html", import.meta.url),
  "utf8",
);
const additions = await readFile(
  new URL("../frontend/integration.html", import.meta.url),
  "utf8",
);
let html = template.replace(
  /<script>[\s\S]*?<\/script>/,
  '<script type="module" src="/main.js"></script>',
);
html = html
  .replace(
    "<title>EMS Event Planner Prototype</title>",
    "<title>EMS Event Planner</title>",
  )
  .replace(
    "<strong>Prototype view</strong><br />\n      This sample uses fictional event data. In a real version, the upload process would populate this workspace automatically.",
    '<strong id="accountSummary">Employee workspace</strong><br /><span id="sessionSummary">Sign in to load your events.</span>',
  )
  .replace("● Sample upload · November 2026", "Sign in to load events")
  .replace('id="totalEvents">8', 'id="totalEvents">0')
  .replace('id="discussionCount">3', 'id="discussionCount">0')
  .replace("From the current EMS upload", "Across approved EMS imports")
  .replace(
    "</head>",
    '<link rel="stylesheet" href="/integration.css" />\n</head>',
  )
  .replace("</body>", additions + "\n</body>");
await writeFile(new URL("../frontend/index.html", import.meta.url), html);
console.log("Prepared employee frontend from the approved HTML template.");
