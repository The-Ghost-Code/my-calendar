import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { pathToFileURL } from "node:url";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const publicFiles = new Set([
  "index.html", "styles.css", "app.js", "calendar-v1.js", "lists-model.js", "dates.js",
  "storage.js", "fixtures.js", "config.js", "icons.js", "calendar.svg",
  "nunito.woff2",
]);

export function createCalendarServer() {
  return createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    const file = path === "/" ? "index.html" : path.slice(1);
    if (!publicFiles.has(file)) {
      response.writeHead(404).end("Not found");
      return;
    }
    try {
      const content = await readFile(new URL(file, import.meta.url));
      response.writeHead(200, { "Content-Type": types[extname(file)] }).end(content);
    } catch {
      response.writeHead(404).end("Not found");
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4176);
  createCalendarServer().listen(port, "127.0.0.1", () => {
    console.log("My Calendar is running at http://127.0.0.1:" + port);
  });
}
