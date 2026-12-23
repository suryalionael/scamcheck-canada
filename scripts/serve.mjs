// Serves the built site with the same headers as Vercel, so tests run under the real privacy policy.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const { headers } = JSON.parse(await readFile("vercel.json", "utf8"));
const policy = Object.fromEntries(headers[0].headers.map((h) => [h.key, h.value]));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

createServer(async (req, res) => {
  const path = normalize(new URL(req.url, "http://localhost").pathname);
  const file = join("dist", extname(path) ? path : join(path, "index.html"));
  try {
    const body = await readFile(file);
    res.writeHead(200, { ...policy, "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404, policy).end("Not found");
  }
}).listen(4399, () => console.log("http://localhost:4399"));
