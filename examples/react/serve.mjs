import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const assets = new Map([
  ["/", ["./index.html", "text/html"]],
  ["/human", ["./index.html", "text/html"]],
  ["/without-chat", ["./index.html", "text/html"]],
  ["/app.mjs", ["./app.mjs", "text/javascript"]],
  ["/react-hook.mjs", ["../../packages/react/index.mjs", "text/javascript"]],
  ["/react.js", ["./node_modules/react/umd/react.development.js", "text/javascript"]],
  ["/react-dom.js", ["./node_modules/react-dom/umd/react-dom.development.js", "text/javascript"]],
  ["/react-bridge.mjs", ["./react-bridge.mjs", "text/javascript"]]
]);
createServer(async (req, res) => {
  const path = req.url?.split("?")[0];
  const asset = assets.get(path);
  if (!["GET", "HEAD"].includes(req.method)) return res.writeHead(405).end();
  if (!asset) return res.writeHead(404).end();
  try {
    let body = await readFile(new URL(asset[0], import.meta.url), "utf8");
    if (path === "/human") body = body.replace('data-chat="enabled"', 'data-chat="human"');
    if (path === "/without-chat") body = body.replace('data-chat="enabled"', 'data-chat="removed"');
    res.writeHead(200, { "Content-Type": asset[1] + "; charset=utf-8", "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff" });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(503).end("Run npm ci in examples/react before starting.");
  }
}).listen(4175, "127.0.0.1", () => console.log("React host: http://127.0.0.1:4175"));
