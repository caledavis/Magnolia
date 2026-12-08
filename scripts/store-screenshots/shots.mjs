#!/usr/bin/env node
/**
 * The Microsoft Store's screenshots, taken from the app itself.
 *
 *   npm run store-screenshots            all seven, into out/
 *   node scripts/store-screenshots/shots.mjs --keep    keeps the project too
 *
 * It starts the Vite dev server the debug build loads its pages from,
 * seeds an empty project, and runs Magnolia with MAGNOLIA_AUTOMATION
 * (debug-only, src-tauri/src/automation.rs) on it. spec.js then builds a
 * made-up supporter study — interviews with places, a coded PDF, a survey,
 * saved queries, a Framework Matrix — and stops at each view worth
 * showing. Each stop is captured here and answered with an ack file the
 * script waits for before stepping on, so no shot races the view.
 *
 * Needs a development build (`cargo build -p magnolia`): automation is
 * compiled out of release builds. Windows only, because the capture is
 * (capture.ps1); the app's own automation_capture is macOS-only, which is
 * what this works around.
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, existsSync, rmSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const BIN = join(ROOT, 'target', 'debug', process.platform === 'win32' ? 'magnolia.exe' : 'magnolia')
const QDPX_TOOL = join(ROOT, 'target', 'debug', 'examples', process.platform === 'win32' ? 'qdpx_tool.exe' : 'qdpx_tool')
const OUT = join(HERE, 'out')
const PDF = join(OUT, 'fan-sentiment-report.pdf')
const PORT = 5173
const keep = process.argv.includes('--keep')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

if (process.platform !== 'win32') {
  console.error('capture.ps1 is Windows-only; on macOS use the app\'s own automation_capture.')
  process.exit(2)
}
if (!existsSync(BIN)) throw new Error(`no development build at ${BIN}: run \`cargo build -p magnolia\` first`)
if (!existsSync(QDPX_TOOL)) {
  console.log('building qdpx_tool…')
  const r = spawnSync('cargo', ['build', '--example', 'qdpx_tool', '-p', 'magnolia-core'], { cwd: ROOT, stdio: 'inherit' })
  if (r.status !== 0) throw new Error('could not build qdpx_tool')
}
mkdirSync(OUT, { recursive: true })

/** Ack files go in Vite's root (vite.config.mts: src/renderer), the only
 *  place the dev server serves them from: anywhere else it answers
 *  index.html and the page can't tell the difference. */
const ACK_DIR = join(ROOT, 'src', 'renderer')
const ackPath = (name) => join(ACK_DIR, `store-ack-${name}.txt`)
const clearAcks = () => {
  for (const f of readdirSync(ACK_DIR)) {
    if (f.startsWith('store-ack-') && f.endsWith('.txt')) rmSync(join(ACK_DIR, f), { force: true })
  }
}

/** The report the coded-PDF shot needs, printed from report.html. Edge is
 *  used because it's on every Windows machine; any PDF would do. */
function makePdf() {
  if (existsSync(PDF)) return
  const edge = [
    join(process.env['ProgramFiles(x86)'] ?? '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.ProgramFiles ?? '', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
  ].find(existsSync)
  if (!edge) throw new Error('no Edge to print report.html with; put a PDF at ' + PDF)
  const source = 'file:///' + join(HERE, 'report.html').replace(/\\/g, '/')
  const r = spawnSync(edge, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${PDF}`, source], { encoding: 'utf8' })
  if (!existsSync(PDF)) throw new Error('Edge did not write the PDF: ' + (r.stderr || r.stdout))
  console.log('wrote ' + PDF)
}

async function serverUp() {
  try {
    return (await fetch(`http://localhost:${PORT}/`)).ok
  } catch {
    return false
  }
}

async function startServer() {
  if (await serverUp()) {
    console.log('vite: already running')
    return () => {}
  }
  const vite = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORT), '--strictPort'], {
    cwd: ROOT, stdio: 'ignore'
  })
  for (let i = 0; i < 120 && !(await serverUp()); i++) await sleep(500)
  if (!(await serverUp())) throw new Error('the Vite dev server did not start')
  console.log('vite: started')
  return () => vite.kill()
}

/** An empty project, written by Magnolia's own writer. */
function seedProject(dir) {
  const seed = join(dir, 'seed.json')
  const project = join(dir, 'Origin supporter study.qdpx')
  writeFileSync(seed, JSON.stringify({
    project: { name: 'Origin supporter study', origin: 'Magnolia Store screenshots', sources: [], codes: [], sets: [] },
    sourceContents: {}
  }))
  const r = spawnSync(QDPX_TOOL, ['write', seed, project], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error('qdpx_tool write failed: ' + (r.stderr || r.stdout))
  return project
}

/** content.js + the PDF + spec.js, as one script for the app. */
function buildScript() {
  const content = readFileSync(join(HERE, 'content.js'), 'utf8').replace(/^export /gm, '')
  const pdf = readFileSync(PDF).toString('base64')
  const i = process.argv.indexOf('--spec')
  const spec = readFileSync(join(HERE, i > 0 ? process.argv[i + 1] : 'spec.js'), 'utf8')
  return `${content}\nconst PDF_BASE64 = '${pdf}'\n${spec}`
}

function capture(name) {
  const out = join(OUT, name + '.png')
  const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'capture.ps1'), '-Out', out], { encoding: 'utf8' })
  console.log(`   capture ${name}: ${(r.stdout || '').trim() || (r.stderr || '').trim()}`)
  return existsSync(out)
}

makePdf()
const stop = await startServer()
clearAcks()
const ws = mkdtempSync(join(tmpdir(), 'magnolia-shots-'))
const dataDir = join(ws, 'data')
mkdirSync(dataDir, { recursive: true })
// Settings of its own, so the app doesn't open on first-run questions.
writeFileSync(join(dataDir, 'magnolia-preferences.json'), JSON.stringify({ userName: 'Cale Davis', language: 'en' }))
const project = seedProject(ws)
const scriptPath = join(ws, 'shots-spec.js')
writeFileSync(scriptPath, buildScript())
console.log('project: ' + project)

const child = spawn(BIN, [project], {
  env: { ...process.env, MAGNOLIA_AUTOMATION: scriptPath, MAGNOLIA_AUTOMATION_DATA: dataDir, MAGNOLIA_AUTOMATION_EXPORTS: ws },
  stdio: ['ignore', 'ignore', 'pipe']
})

const shots = []
let buf = ''
child.stderr.on('data', (d) => {
  buf += d
  const parts = buf.split('\n')
  buf = parts.pop()
  for (const line of parts) {
    const m = line.match(/\[automation\] (.*)/)
    if (!m) {
      if (/panicked/i.test(line)) console.log('PANIC ' + line.trim())
      continue
    }
    const msg = m[1].trim()
    console.log(msg)
    const ready = msg.match(/^READY (.+)$/)
    if (!ready) continue
    const name = ready[1]
    // Let the view settle, capture, then let the script step on.
    setTimeout(() => {
      shots.push({ name, ok: capture(name) })
      writeFileSync(ackPath(name), 'captured')
    }, 1500)
  }
})

const timeout = setTimeout(() => {
  console.log('ERROR timed out after 15 minutes')
  child.kill()
}, 15 * 60 * 1000)

await new Promise((resolve) => child.on('exit', resolve))
clearTimeout(timeout)
clearAcks()
stop()

console.log('\n--- shots ---')
for (const s of shots) console.log(`${s.ok ? 'ok  ' : 'FAIL'} ${s.name}`)
if (keep) {
  const kept = join(OUT, 'Origin supporter study.qdpx')
  try {
    copyFileSync(project, kept)
    console.log('kept project: ' + kept)
  } catch (e) {
    console.log('could not keep the project: ' + e.message)
  }
}
rmSync(ws, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
console.log('out: ' + OUT)
