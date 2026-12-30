// public/data (pipeline export, ~110 MB, 1,900 files) is not in git, so a build from a clean clone would ship an empty map.
// `pack` stores it as one ~25 MB archive that is committed; `unpack` restores it before the build on Vercel.
//   pnpm data:pack     after every `uv run tnm-export` that should go live
//   pnpm data:unpack   does nothing when public/data is already there
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = join(dirname(fileURLToPath(import.meta.url)), '..')
const data = join(web, 'public', 'data')
const archive = join(web, 'data-bundle', 'web-data.tar.gz')

/** Throws when the data is not complete: a failed build is better than a live map with nothing on it. */
function check() {
  for (const f of ['coverage.pmtiles', 'places.json', 'regional.json']) {
    if (!existsSync(join(data, f)) || statSync(join(data, f)).size === 0) throw new Error(`public/data/${f} is missing or empty`)
  }
  const shards = readdirSync(join(data, 'cells')).length
  if (shards < 1000) throw new Error(`public/data/cells has only ${shards} files`)
  return shards
}

const mode = process.argv[2]
if (mode === 'pack') {
  check()
  mkdirSync(dirname(archive), { recursive: true })
  // same input → same bytes, so git only sees a change when the data changed
  execFileSync('tar', ['--sort=name', '--mtime=@0', '--owner=0', '--group=0', '--numeric-owner', '-I', 'gzip -9n', '-cf', archive, '-C', join(web, 'public'), 'data'])
  console.log(`packed ${(statSync(archive).size / 1e6).toFixed(1)} MB → data-bundle/web-data.tar.gz`)
} else if (mode === 'unpack') {
  if (!existsSync(data)) execFileSync('tar', ['-xzf', archive, '-C', join(web, 'public')])
  console.log(`map data ready: ${check()} cell files`)
} else {
  console.error('usage: node scripts/web-data.mjs pack|unpack')
  process.exit(1)
}
