import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const hostPath = new URL("./", import.meta.url);
const widgetPath = new URL("../../widget/", import.meta.url);
const snippet = '<script async src="http://127.0.0.1:4174/v1/widget.js" data-app-id="public_demo"></script>';
const host = new Map([
  ["/", "index.html"], ["/index.html", "index.html"], ["/without-widget.html", "index.html"],
  ["/fresh-review.html", "fresh-review.html"], ["/host.css", "host.css"], ["/request-received.html", "request-received.html"], ["/contact.html", "contact.html"]
]);
const widget = new Map(["widget.js", "shell.css", "frame.html", "frame.js", "frame.css"].map(
  (name) => ["/v1/" + name, "v1/" + name]
));
const types = { js: "text/javascript", css: "text/css", html: "text/html" };
function start(port, base, files) {
  const server = createServer(async (req, res) => {
    let path;
    try { path = new URL(req.url, "http://127.0.0.1").pathname; }
    catch { res.writeHead(400).end("Invalid URL"); return; }
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const file = files.get(path);
    if (!file) { res.writeHead(404).end("Not found"); return; }
    try {
      let content = await readFile(new URL(file, base), "utf8");
      if (path === "/without-widget.html") content = content.replace(snippet, "");
      const extension = file.split(".").at(-1);
      res.writeHead(200, {
        "Content-Type": types[extension] + "; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      res.end(req.method === "HEAD" ? undefined : content);
    } catch (error) {
      console.error(error);
      res.writeHead(500).end("Local demo resource unavailable");
    }
  });
  server.on("error", (error) => {
    console.error(error.message);
    process.exit(1);
  });
  server.listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
}

const mode = process.argv[2] ?? "both";
if (!["host", "widget", "both"].includes(mode)) {
  console.error("Usage: node examples/plain-html/serve.mjs [host|widget|both]");
  process.exit(2);
}
if (mode !== "widget") start(4173, hostPath, host);
if (mode !== "host") start(4174, widgetPath, widget);
