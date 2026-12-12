import { addProtocol, getVersion, setWorkerUrl } from 'maplibre-gl'
import { Protocol } from 'pmtiles'

// The worker file is served and emitted by the maplibreWorker plugin in vite.config.ts.
setWorkerUrl(`${import.meta.env.BASE_URL}maplibre-gl-worker.mjs?v=${getVersion()}`)

// pmtiles:// URLs: vector tiles read from one static file with HTTP range requests.
const protocol = new Protocol()
addProtocol('pmtiles', protocol.tile)
