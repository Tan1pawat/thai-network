#!/usr/bin/env node
// Checks research/packages.json against research/packages.schema.json (subset of JSON Schema
// that the schema uses) plus rules a schema cannot say. No dependencies.
// Usage: node research/check-packages.mjs [path]   (exit 1 on any error)
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const file = process.argv[2] ?? join(here, 'packages.json')
const schema = JSON.parse(readFileSync(join(here, 'packages.schema.json'), 'utf8'))
const errors = []
const warnings = []

function check(value, s, path) {
  if (s.enum && !s.enum.includes(value)) return errors.push(`${path}: ${JSON.stringify(value)} not one of ${s.enum.join(', ')}`)
  const type = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value
  if (s.type) {
    const ok = s.type === 'integer' ? Number.isInteger(value) : s.type === type
    if (!ok) return errors.push(`${path}: expected ${s.type}, got ${type}`)
  }
  if (s.pattern && !new RegExp(s.pattern).test(value)) errors.push(`${path}: ${JSON.stringify(value)} does not match ${s.pattern}`)
  if (s.minimum !== undefined && value < s.minimum) errors.push(`${path}: below ${s.minimum}`)
  if (s.exclusiveMinimum !== undefined && value <= s.exclusiveMinimum) errors.push(`${path}: must be > ${s.exclusiveMinimum}`)
  if (type === 'object') {
    for (const k of s.required ?? []) if (!(k in value)) errors.push(`${path}: missing ${k}`)
    for (const [k, v] of Object.entries(value)) {
      if (s.properties?.[k]) check(v, s.properties[k], `${path}.${k}`)
      else if (s.additionalProperties === false) errors.push(`${path}: unknown field ${k}`)
    }
  }
  if (type === 'array') {
    if (s.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) errors.push(`${path}: duplicate items`)
    value.forEach((v, i) => s.items && check(v, s.items, `${path}[${i}]`))
  }
}

let doc
try {
  doc = JSON.parse(readFileSync(file, 'utf8'))
} catch (e) {
  console.error(`cannot read ${file}: ${e.message}`)
  process.exit(1)
}
check(doc, schema, '$')

// Official carrier domains (and their subdomains). A forum or price-comparison site is not a source.
const OFFICIAL = {
  AIS: ['ais.th', 'ais.co.th'],
  TRUE: ['true.th', 'truecorp.co.th', 'truemoveh.com', 'finnmobile.io'],
  DTAC: ['dtac.co.th', 'true.th'], // true.th serves both brands since the True-dtac merger
  NT: ['ntplc.co.th', 'mybynt.com'],
}
const official = (carrier, url) => {
  try {
    const host = new URL(url).hostname
    return (OFFICIAL[carrier] ?? []).some((d) => host === d || host.endsWith('.' + d))
  } catch {
    return false
  }
}

const today = new Date().toISOString().slice(0, 10)
const seen = new Set()
for (const [i, p] of (doc.packages ?? []).entries()) {
  const at = `$.packages[${i}] (${p.id})`
  if (seen.has(p.id)) errors.push(`${at}: duplicate id`)
  if (p.source_url && !official(p.carrier, p.source_url))
    errors.push(`${at}: source_url is not an official ${p.carrier} site (${OFFICIAL[p.carrier]?.join(', ')})`)
  seen.add(p.id)
  if (p.id && p.carrier && !p.id.startsWith(p.carrier.toLowerCase() + '_')) errors.push(`${at}: id prefix does not match carrier`)
  if (p.data_type === 'capped' && p.data_gb === undefined) errors.push(`${at}: capped needs data_gb`)
  if (p.category === 'sim_yearly' && p.price_total_thb === undefined) errors.push(`${at}: sim_yearly needs price_total_thb`)
  if (p.price_total_thb !== undefined && Math.abs(p.price_total_thb / 12 - p.price_thb) > 1)
    errors.push(`${at}: price_thb should be price_total_thb / 12`)
  if (p.price_regular_thb !== undefined && p.price_regular_thb < p.price_thb) warnings.push(`${at}: regular price below promo price`)
  if (p.data_type === 'unlimited' && p.data_gb !== undefined && p.throttle_mbps === undefined)
    warnings.push(`${at}: unlimited with a quota but no throttle_mbps`)
  if (p.checked_at > today) errors.push(`${at}: checked_at is in the future`)
  if (p.promo_ends && p.promo_ends < today) warnings.push(`${at}: promotion ended ${p.promo_ends}`)
  if (p.checked_at && (Date.parse(today) - Date.parse(p.checked_at)) / 864e5 > 45) warnings.push(`${at}: checked more than 45 days ago`)
}

const n = doc.packages?.length ?? 0
const byCarrier = {}
for (const p of doc.packages ?? []) byCarrier[p.carrier] = (byCarrier[p.carrier] ?? 0) + 1
console.log(`${n} packages`, byCarrier)
for (const w of warnings) console.log(`warn  ${w}`)
for (const e of errors) console.log(`ERROR ${e}`)
console.log(errors.length ? `${errors.length} error(s)` : 'ok')
process.exit(errors.length ? 1 : 0)
