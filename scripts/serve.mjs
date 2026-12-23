// Serves the static export with the same headers as vercel.json, for local checks.
import { createReadStream, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const root = resolve("out");
const port = Number(process.env.PORT ?? 3000);
const headers = JSON.parse(readFileSync("vercel.json", "utf8")).headers[0].headers;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

createServer((req, res) => {
  let file;
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    file = join(root, normalize(path));
    if (file !== root && !file.startsWith(root + sep)) throw new Error("outside root");
    if (statSync(file).isDirectory()) file = join(file, "index.html");
    statSync(file);
  } catch {
    res.writeHead(404).end("Not found");
    return;
  }
  for (const { key, value } of headers) {
    // This local server is plain HTTP.
    res.setHeader(key, value.replace("; upgrade-insecure-requests", ""));
  }
  res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
  createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
