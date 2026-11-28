#!/usr/bin/env node
// Hotspot De — zero-dependency static server for the exported build.
// Usage:  npm run build   then   npm start   (serves ./out on port 3000)
const http = require('http')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, 'out')
const PORT = process.env.PORT || 3000

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
  '.webmanifest': 'application/manifest+json',
}

const server = http.createServer((req, res) => {
  try {
    let urlPath = decodeURIComponent((req.url || '/').split('?')[0])
    if (urlPath.includes('..')) urlPath = '/'
    let file = path.join(ROOT, urlPath)
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      // SPA/static fallback: try directory index, then index.html
      const idx = path.join(file, 'index.html')
      if (fs.existsSync(idx)) file = idx
      else file = path.join(ROOT, 'index.html')
    }
    const ext = path.extname(file).toLowerCase()
    const body = fs.readFileSync(file)
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    })
    res.end(body)
  } catch (e) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('Not found — run `npm run build` first.')
  }
})

server.listen(PORT, () => {
  console.log(`Hotspot De (static) running at http://localhost:${PORT}`)
})
