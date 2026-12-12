import react from '@vitejs/plugin-react'
import { createReadStream, readFileSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createRequire } from 'node:module'
import { join, normalize, resolve, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

// maplibre-gl 6 runs its worker from a separate file. Vite's dev server would rewrite that
// file (it adds an import of /@vite/client, which breaks inside a worker), and the build
// would not copy it. So serve it untouched in dev and emit it as-is in the build.
const WORKER = 'maplibre-gl-worker.mjs'
function maplibreWorker(): Plugin {
  const file = createRequire(import.meta.url).resolve(`maplibre-gl/dist/${WORKER}`)
  return {
    name: 'maplibre-worker',
    configureServer(server) {
      server.middlewares.use(`/${WORKER}`, (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript')
        res.end(readFileSync(file))
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: WORKER, source: readFileSync(file) })
    },
  }
}

// PMTiles is read with HTTP range requests. Vite's servers gzip responses, ranges included
// (Content-Encoding: gzip + Content-Range), which browsers reject through some proxies
// (seen through the Cloudflare tunnel). Serve *.pmtiles ourselves, uncompressed.
// Only matters for local dev/preview: R2 / Pages serve ranges correctly.
function pmtilesRanges(): Plugin {
  const handler = (dir: string) => (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const path = decodeURIComponent((req.url ?? '').split('?')[0])
    if (!path.endsWith('.pmtiles')) return next()
    const file = normalize(join(dir, path))
    if (!file.startsWith(dir + sep)) return next() // no path traversal
    let size: number
    try {
      size = statSync(file).size
    } catch {
      return next()
    }
    res.setHeader('Content-Type', 'application/octet-stream')
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Cache-Control', 'no-transform')
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
    if (!m) {
      res.setHeader('Content-Length', size)
      return createReadStream(file).pipe(res)
    }
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
    if (start > end || start >= size) {
      res.statusCode = 416
      res.setHeader('Content-Range', `bytes */${size}`)
      return res.end()
    }
    res.statusCode = 206
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
    res.setHeader('Content-Length', end - start + 1)
    createReadStream(file, { start, end }).pipe(res)
  }
  return {
    name: 'pmtiles-ranges',
    configureServer(server) {
      server.middlewares.use(handler(resolve(server.config.publicDir)))
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler(resolve(server.config.root, server.config.build.outDir)))
    },
  }
}

export default defineConfig({
  plugins: [react(), maplibreWorker(), pmtilesRanges()],
  // IPv4 loopback on purpose: on this machine `localhost` resolved to ::1 only, so
  // browsers that try 127.0.0.1 could not connect.
  server: { host: '127.0.0.1', port: 5173 },
  // allowedHosts: the temporary Cloudflare quick tunnel used for phone testing
  preview: { host: '127.0.0.1', port: 4173, allowedHosts: ['.trycloudflare.com'] },
})
