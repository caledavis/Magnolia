#!/usr/bin/env node
/**
 * Release helpers (see RELEASING.md).
 *
 *   node scripts/release.mjs release <mac|win|linux> [--no-upload]
 *     (npm run release:mac / release:win / release:linux.) Build this
 *     platform's installers and update payloads, collect them, and upload
 *     them to the draft release for package.json's version (vX.Y.Z).
 *     Every platform is built on GitHub: `release mac`, `release win` and
 *     `release linux` start the Release (macOS), Release (Windows) or
 *     Release (Linux) workflow, which builds, smoke-tests and uploads, and
 *     follow it until it's done, from any machine. (Linux builds on Ubuntu 22.04: a build from a newer
 *     distro doesn't run on older ones; issue #31.) With --no-upload they
 *     build locally instead, on that platform; the workflows use this. Loads
 *     the updater key from ~/.tauri/magnolia-updater.key when
 *     TAURI_SIGNING_PRIVATE_KEY isn't set; on macOS, needs APPLE_ID and
 *     APPLE_PASSWORD (or APPLE_APP_SPECIFIC_PASSWORD) for notarization,
 *     reading them from the "Magnolia notarization" keychain item if unset,
 *     signs with Magnolia's Developer ID unless APPLE_SIGNING_IDENTITY says
 *     otherwise, and builds both architectures.
 *
 *   node scripts/release.mjs all
 *     (npm run release:all, from any machine.) Everything above at once:
 *     create the vX.Y.Z draft if there isn't one, start the three workflows
 *     at the same time (they log to release/release-<platform>.log), then,
 *     once all three are uploaded, `finish` — if the draft has its release
 *     notes by then; if not, it says to write them and run finish.
 *
 *   node scripts/release.mjs finish [notes-file]
 *     (npm run release:finish.) Download every asset of the draft release,
 *     write the update manifests and upload them. Their release notes come
 *     from notes-file, or else from the draft's description on GitHub.
 *
 *   node scripts/release.mjs collect <mac-arm64|mac-x64|win|linux>
 *     Copy this machine's Tauri bundles into release/ under the stable,
 *     version-less names the README's download links and the update
 *     manifests use. On macOS it also zips the .app for electron-updater.
 *
 *   node scripts/release.mjs manifests <version> <dir> [notes-file] [--base-url <url>]
 *     Given every platform's assets in <dir> (e.g. from
 *     `gh release download vX.Y.Z -D <dir>`), write:
 *       latest.json       — Tauri's updater manifest (signed payloads)
 *       latest-mac.yml    — electron-updater manifests, so installs of
 *       latest.yml          Magnolia 1.x (Electron) still find and install
 *       latest-linux.yml    this release
 *     --base-url points the download links at <url> instead of the GitHub
 *     release, for rehearsing an update against a local server (RELEASING.md,
 *     "Testing an update before release").
 */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = 'caledavis/Magnolia'
/** Magnolia's Developer ID, used when APPLE_SIGNING_IDENTITY / APPLE_TEAM_ID aren't set. */
const MAC_TEAM_ID = 'DTRLLXT8T7'
const MAC_IDENTITY = `Developer ID Application: Cale Davis (${MAC_TEAM_ID})`
const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, 'release')

/** Per-platform bundle locations → stable asset names. */
const PLATFORMS = {
  'mac-arm64': { triple: 'aarch64-apple-darwin', arch: 'arm64' },
  'mac-x64': { triple: 'x86_64-apple-darwin', arch: 'x64' }
}

function findOne(dir, pattern) {
  if (!existsSync(dir)) throw new Error(`No bundle directory ${dir} — run the build first.`)
  // A previous version's bundle can still be sitting in this directory (Tauri
  // doesn't clean it between builds), so among every match take the newest —
  // not just the first alphabetically, which would silently grab a stale build.
  const hits = readdirSync(dir).filter((f) => pattern.test(f))
  if (!hits.length) throw new Error(`No file matching ${pattern} in ${dir}`)
  const newest = hits.map((f) => join(dir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]
  return newest
}

/** The files the current collect() copied, for uploading. */
let collected = []

function copy(from, name) {
  copyFileSync(from, join(out, name))
  collected.push(join(out, name))
  console.log(`  ${name}`)
}

function collect(platform) {
  mkdirSync(out, { recursive: true })
  if (platform.startsWith('mac-')) {
    const { triple, arch } = PLATFORMS[platform]
    const bundle = join(root, 'target', triple, 'release', 'bundle')
    copy(findOne(join(bundle, 'dmg'), /\.dmg$/), `Magnolia-mac-${arch}.dmg`)
    copy(findOne(join(bundle, 'macos'), /\.app\.tar\.gz$/), `Magnolia-mac-${arch}.app.tar.gz`)
    copy(findOne(join(bundle, 'macos'), /\.app\.tar\.gz\.sig$/), `Magnolia-mac-${arch}.app.tar.gz.sig`)
    // electron-updater (Magnolia 1.x) installs a zipped .app via Squirrel.Mac.
    const zip = join(out, `Magnolia-mac-${arch}.zip`)
    execFileSync('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', join(bundle, 'macos', 'Magnolia.app'), zip])
    collected.push(zip)
    console.log(`  Magnolia-mac-${arch}.zip`)
  } else if (platform === 'win') {
    const nsis = join(root, 'target', 'release', 'bundle', 'nsis')
    copy(findOne(nsis, /-setup\.exe$/), 'Magnolia-win-x64.exe')
    copy(findOne(nsis, /-setup\.exe\.sig$/), 'Magnolia-win-x64.exe.sig')
    // The MSI, for institutions that deploy Magnolia to managed machines
    // (manual: "For IT administrators"). MSI versions can't carry a text
    // pre-release tag, so test builds have none.
    if (!isPrerelease()) {
      const msi = join(root, 'target', 'release', 'bundle', 'msi')
      copy(findOne(msi, /\.msi$/), 'Magnolia-win-x64.msi')
      copy(findOne(msi, /\.msi\.sig$/), 'Magnolia-win-x64.msi.sig')
      // The Group Policy template for IT's settings, laid out as
      // PolicyDefinitions is (magnolia.admx, en-US\magnolia.adml).
      const zip = join(out, 'Magnolia-win-policy-templates.zip')
      rmSync(zip, { force: true })
      // Windows' own tar (bsdtar) makes a zip from the name; GNU tar, which
      // Git for Windows can put first in PATH, would write a tar instead.
      const systemTar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
      const tar = existsSync(systemTar) ? systemTar : 'tar'
      execFileSync(tar, ['-a', '-c', '-f', zip, '-C', join(root, 'src-tauri', 'windows', 'policy-templates'), 'magnolia.admx', 'en-US'])
      collected.push(zip)
      console.log('  Magnolia-win-policy-templates.zip')
    }
  } else if (platform === 'linux') {
    const bundle = join(root, 'target', 'release', 'bundle')
    copy(findOne(join(bundle, 'appimage'), /\.AppImage$/), 'Magnolia-linux-x86_64.AppImage')
    copy(findOne(join(bundle, 'appimage'), /\.AppImage\.sig$/), 'Magnolia-linux-x86_64.AppImage.sig')
    copy(findOne(join(bundle, 'deb'), /\.deb$/), 'Magnolia-linux-amd64.deb')
    copy(findOne(join(bundle, 'deb'), /\.deb\.sig$/), 'Magnolia-linux-amd64.deb.sig')
    if (!isPrerelease()) {
      copy(findOne(join(bundle, 'rpm'), /\.rpm$/), 'Magnolia-linux-x86_64.rpm')
      copy(findOne(join(bundle, 'rpm'), /\.rpm\.sig$/), 'Magnolia-linux-x86_64.rpm.sig')
    }
  } else {
    throw new Error(`Unknown platform "${platform}" (mac-arm64, mac-x64, win, linux)`)
  }
}

const sha512 = (file) => createHash('sha512').update(readFileSync(file)).digest('base64')

/** electron-updater manifest for one file. */
function legacyYml(version, dir, file, date, extra = '') {
  const path = join(dir, file)
  const hash = sha512(path)
  const size = statSync(path).size
  return [
    `version: ${version}`,
    'files:',
    `  - url: ${file}`,
    `    sha512: ${hash}`,
    `    size: ${size}`,
    `path: ${file}`,
    `sha512: ${hash}`,
    `releaseDate: '${date}'`,
    extra
  ]
    .filter(Boolean)
    .join('\n') + '\n'
}

function manifests(version, dir, notesFile, baseUrl) {
  const v = version.replace(/^v/, '')
  const date = new Date().toISOString()
  const base = baseUrl ? baseUrl.replace(/\/?$/, '/') : `https://github.com/${REPO}/releases/download/v${v}/`
  const url = (file) => `${base}${file}`
  const has = (f) => existsSync(join(dir, f))
  const sig = (f) => readFileSync(join(dir, `${f}.sig`), 'utf-8').trim()

  const platforms = {}
  const add = (key, file) => {
    if (has(file) && has(`${file}.sig`)) platforms[key] = { signature: sig(file), url: url(file) }
  }
  add('darwin-aarch64', 'Magnolia-mac-arm64.app.tar.gz')
  add('darwin-x86_64', 'Magnolia-mac-x64.app.tar.gz')
  add('windows-x86_64', 'Magnolia-win-x64.exe')
  // An MSI install looks for its own entry first. Without one it would fall
  // back to the NSIS installer and put a second, per-user copy beside it.
  if (has('Magnolia-win-x64.msi') && !has('Magnolia-win-x64.msi.sig')) {
    throw new Error(`Magnolia-win-x64.msi has no .sig beside it in ${dir}, so its installs couldn't update.`)
  }
  add('windows-x86_64-msi', 'Magnolia-win-x64.msi')
  add('linux-x86_64', 'Magnolia-linux-x86_64.AppImage')
  // A deb or rpm install looks for its own entry first and otherwise falls
  // back to linux-x86_64, the AppImage, which it can't install. So a package
  // without a signature would break its installs' updates: stop here instead.
  for (const pkg of ['Magnolia-linux-amd64.deb', 'Magnolia-linux-x86_64.rpm']) {
    if (has(pkg) && !has(`${pkg}.sig`)) throw new Error(`${pkg} has no .sig beside it in ${dir}, so its installs couldn't update.`)
  }
  add('linux-x86_64-deb', 'Magnolia-linux-amd64.deb')
  add('linux-x86_64-rpm', 'Magnolia-linux-x86_64.rpm')
  const notes = notesFile ? readFileSync(notesFile, 'utf-8') : ''
  writeFileSync(join(dir, 'latest.json'), JSON.stringify({ version: v, notes, pub_date: date, platforms }, null, 2) + '\n')
  console.log(`  latest.json (${Object.keys(platforms).join(', ')})`)

  // macOS: list both architectures; electron-updater picks the arm64 file on
  // Apple Silicon and the other on Intel. minimumSystemVersion is a Darwin
  // version (macOS 13 = Darwin 22), quoted so it stays a string.
  const macFiles = ['Magnolia-mac-arm64.zip', 'Magnolia-mac-x64.zip'].filter(has)
  if (macFiles.length) {
    const entries = macFiles.map((f) => `  - url: ${f}\n    sha512: ${sha512(join(dir, f))}\n    size: ${statSync(join(dir, f)).size}`)
    const first = macFiles[0]
    writeFileSync(
      join(dir, 'latest-mac.yml'),
      `version: ${v}\nfiles:\n${entries.join('\n')}\npath: ${first}\nsha512: ${sha512(join(dir, first))}\nreleaseDate: '${date}'\nminimumSystemVersion: '22.0.0'\n`
    )
    console.log('  latest-mac.yml')
  }
  if (has('Magnolia-win-x64.exe')) {
    writeFileSync(join(dir, 'latest.yml'), legacyYml(v, dir, 'Magnolia-win-x64.exe', date))
    console.log('  latest.yml')
  }
  if (has('Magnolia-linux-x86_64.AppImage')) {
    writeFileSync(join(dir, 'latest-linux.yml'), legacyYml(v, dir, 'Magnolia-linux-x86_64.AppImage', date))
    console.log('  latest-linux.yml')
  }
}

const version = () => JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8')).version
/**
 * A test build such as 2.1.0-beta.1. RPM won't accept a hyphen in a version
 * and Tauri can't give the .rpm a version of its own, so these builds have
 * no .rpm: Fedora testers use the AppImage. MSI versions are numbers only,
 * so they have no .msi either.
 */
const isPrerelease = () => version().includes('-')
const isWin = process.platform === 'win32'

/** Run a command with its output shown; npm and gh are .cmd files on Windows. */
function run(cmd, args, env = process.env) {
  execFileSync(cmd, args, { stdio: 'inherit', env, shell: isWin, cwd: root })
}

/** The keychain item holding the Apple ID (its account) and app-specific password. */
const KEYCHAIN_SERVICE = 'Magnolia notarization'

/** The Apple ID and password saved in the keychain, or null if there's none. */
function keychainNotarization() {
  const find = (args) => execFileSync('security', ['find-generic-password', '-s', KEYCHAIN_SERVICE, ...args], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] })
  try {
    const account = find([]).match(/"acct"<blob>="([^"]*)"/)?.[1]
    const password = find(['-w']).trim()
    return account && password ? { account, password } : null
  } catch {
    return null
  }
}

/** The environment for a signed release build, or an error saying what's missing. */
function releaseEnv(platform) {
  const env = { ...process.env }
  if (!env.TAURI_SIGNING_PRIVATE_KEY) {
    const keyFile = join(homedir(), '.tauri', 'magnolia-updater.key')
    if (!existsSync(keyFile)) {
      throw new Error(`No updater signing key: set TAURI_SIGNING_PRIVATE_KEY, or copy the key to ${keyFile} (see RELEASING.md).`)
    }
    env.TAURI_SIGNING_PRIVATE_KEY = readFileSync(keyFile, 'utf-8')
  }
  env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ??= ''
  if (platform === 'mac') {
    // The Developer ID certificate Magnolia is signed with (electron-builder
    // found it in the keychain by itself; Tauri needs its name), and the
    // Electron builds' name for the app-specific password.
    env.APPLE_SIGNING_IDENTITY ||= MAC_IDENTITY
    env.APPLE_TEAM_ID ||= MAC_TEAM_ID
    env.APPLE_PASSWORD ||= env.APPLE_APP_SPECIFIC_PASSWORD
    // Otherwise the Apple ID and password come from the login keychain, so
    // the password needn't be in a file or the shell history.
    if (!env.APPLE_ID || !env.APPLE_PASSWORD) {
      const saved = keychainNotarization()
      if (saved) {
        env.APPLE_ID ||= saved.account
        env.APPLE_PASSWORD ||= saved.password
      }
    }
    // Unsigned Mac builds are blocked by Gatekeeper, and 1.x installs only
    // update to a build signed with the same Developer ID, so don't go on.
    const missing = ['APPLE_ID', 'APPLE_PASSWORD'].filter((v) => !env[v])
    if (missing.length) {
      throw new Error(`Save the Apple ID and app-specific password in the keychain as "${KEYCHAIN_SERVICE}", or set ${missing.join(' and ')}, first, so the build is notarized (see RELEASING.md).`)
    }
  }
  return env
}

/** Platforms released by a GitHub workflow rather than on this machine. */
const WORKFLOWS = {
  mac: { file: 'release-macos.yml', name: 'macOS' },
  win: { file: 'release-windows.yml', name: 'Windows' },
  linux: { file: 'release-linux.yml', name: 'Linux' }
}

/** This checkout's commit, after checking it's what GitHub's main holds
 *  (`what` names what has to match, for the error). */
function pushedHead(what) {
  run('git', ['fetch', '--quiet', 'origin', 'main'])
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf-8', cwd: root }).trim()
  const remote = execFileSync('git', ['rev-parse', 'origin/main'], { encoding: 'utf-8', cwd: root }).trim()
  if (head !== remote) {
    throw new Error(`This checkout (${head.slice(0, 7)}) isn't what's on GitHub's main (${remote.slice(0, 7)}): push or pull first, so ${what} of the same commit.`)
  }
  return head
}

/**
 * Run the platform's release workflow on GitHub for the pushed main branch
 * and follow it to the end. It builds, checks the result starts on clean
 * machines, and uploads to the vX.Y.Z draft.
 */
function releaseOnGitHub(platform) {
  const { file, name } = WORKFLOWS[platform]
  const tag = `v${version()}`
  const gh = (args) => execFileSync('gh', [...args, '--repo', REPO], { encoding: 'utf-8', shell: isWin, cwd: root }).trim()
  try {
    gh(['release', 'view', tag, '--json', 'tagName'])
  } catch {
    throw new Error(`There's no ${tag} release on GitHub yet: create the draft first (see RELEASING.md).`)
  }
  // The workflow builds what's on GitHub, so that has to be this commit.
  const head = pushedHead(`the ${name} build is`)
  const started = Date.now() - 5000
  console.log(`Starting the Release (${name}) workflow for ${tag} (${head.slice(0, 7)})…`)
  gh(['workflow', 'run', file, '--ref', 'main'])
  // `workflow run` doesn't say which run it started: find the new one.
  let id
  for (let i = 0; i < 30 && !id; i++) {
    execFileSync(process.execPath, ['-e', 'setTimeout(() => {}, 2000)'])
    const runs = JSON.parse(gh(['run', 'list', '--workflow', file, '--event', 'workflow_dispatch', '--limit', '5', '--json', 'databaseId,createdAt,headSha']))
    id = runs.find((r) => r.headSha === head && Date.parse(r.createdAt) >= started)?.databaseId
  }
  if (!id) throw new Error('Started the workflow but couldn\'t find its run: follow it in the Actions tab on GitHub.')
  const url = `https://github.com/${REPO}/actions/runs/${id}`
  console.log(`Following ${url}`)
  try {
    run('gh', ['run', 'watch', String(id), '--exit-status', '--interval', '20', '--repo', REPO])
  } catch {
    throw new Error(`The ${name} release failed: see ${url}`)
  }
  console.log(`\nDone: the ${name} files are built, tested and uploaded to ${tag}.`)
}

/** Build, collect and (unless --no-upload) upload this platform's assets. */
function release(platform, upload) {
  if (WORKFLOWS[platform] && upload) return releaseOnGitHub(platform)
  const host = { darwin: 'mac', win32: 'win', linux: 'linux' }[process.platform]
  if (platform !== host) throw new Error(`Build ${platform} on a ${platform} machine (this one is ${host ?? process.platform}).`)
  const env = releaseEnv(platform)
  const tag = `v${version()}`
  console.log(`Building Magnolia ${version()} for ${platform}…`)
  collected = []
  if (platform === 'mac') {
    for (const target of ['mac-arm64', 'mac-x64']) {
      run('npm', ['run', 'tauri', 'build', '--', '--target', PLATFORMS[target].triple], env)
    }
    for (const target of ['mac-arm64', 'mac-x64']) { console.log(`Collecting ${target}:`); collect(target) }
  } else {
    const bundles = !isPrerelease() ? [] : platform === 'linux' ? ['--', '--bundles', 'appimage,deb'] : ['--', '--bundles', 'nsis']
    run('npm', ['run', 'tauri', 'build', ...bundles], env)
    console.log(`Collecting ${platform}:`)
    collect(platform)
  }
  if (!upload) {
    console.log(`\nDone. Upload with: gh release upload ${tag} ${collected.map((f) => `release/${f.split(/[\\/]/).pop()}`).join(' ')} --clobber`)
    return
  }
  console.log(`Uploading to the ${tag} release…`)
  run('gh', ['release', 'upload', tag, ...collected, '--clobber', '--repo', REPO])
  console.log(`\nDone: ${collected.length} files uploaded to ${tag}.`)
}

/** The draft release's description: its release notes. */
function draftNotes(tag) {
  return execFileSync('gh', ['release', 'view', tag, '--json', 'body', '--jq', '.body', '--repo', REPO], { encoding: 'utf-8', shell: isWin }).trim()
}

/** Release every platform at once (see the top of this file). */
async function all() {
  const tag = `v${version()}`
  // Everything that would stop a build, checked before any starts.
  pushedHead('every platform is built')
  // One draft, made before the builds start: made by each of them at
  // once, there'd be three, with the uploads split between them.
  try {
    execFileSync('gh', ['release', 'view', tag, '--json', 'tagName', '--repo', REPO], { stdio: 'ignore', shell: isWin })
    console.log(`Using the ${tag} draft.`)
  } catch {
    console.log(`Creating the ${tag} draft…`)
    run('gh', ['release', 'create', tag, '--draft', '--title', `Magnolia ${version()}`, '--notes', '', '--repo', REPO])
  }
  const logs = join(root, 'release')
  mkdirSync(logs, { recursive: true })
  const build = (platform) =>
    new Promise((done) => {
      const out = openSync(join(logs, `release-${platform}.log`), 'w')
      const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'release', platform], { cwd: root, stdio: ['ignore', out, out] })
      child.on('error', () => done(false))
      child.on('exit', (code) => done(code === 0))
    })
  console.log(`Building on GitHub (follow them in release/release-mac.log, release-win.log and release-linux.log)…\n`)
  const platforms = ['mac', 'win', 'linux']
  const ok = await Promise.all(platforms.map(build))
  const failed = platforms.filter((_, i) => !ok[i])
  if (failed.length) {
    throw new Error(`\nNot finished: the ${failed.join(' and ')} release failed (see the output above, or release/release-<platform>.log). Fix it and run that platform's release again, then npm run release:finish.`)
  }
  console.log('\nAll three platforms are uploaded.')
  if (!draftNotes(tag)) {
    throw new Error(`Write the release notes in the ${tag} draft on GitHub, then run npm run release:finish.`)
  }
  finish()
}

/** Write the update manifests from the release's assets and upload them. */
function finish(notesFile) {
  const tag = `v${version()}`
  const dir = join(tmpdir(), `magnolia-${tag}-assets`)
  rmSync(dir, { recursive: true, force: true }) // a fresh copy of the release's assets
  mkdirSync(dir, { recursive: true })
  console.log(`Downloading the ${tag} assets…`)
  // Just what the manifests are made from: not, say, the gigabyte of the
  // AppImage's libraries' source code.
  const payloads = ['*.dmg', '*.zip', '*.app.tar.gz', '*.exe', '*.msi', '*.AppImage', '*.deb', '*.rpm'].flatMap((p) => [p, `${p}.sig`])
  run('gh', ['release', 'download', tag, '-D', dir, '--clobber', '--repo', REPO, ...payloads.flatMap((p) => ['-p', p])])
  // The notes shown in the update window: the file given, or else the
  // draft's own description on GitHub.
  let notes = notesFile ? resolve(notesFile) : undefined
  if (!notes) {
    const body = draftNotes(tag)
    if (!body) throw new Error(`The ${tag} draft has no release notes yet: write them on GitHub, or pass a notes file.`)
    notes = join(dir, 'release-notes.md')
    writeFileSync(notes, body + '\n')
    console.log(`Using the ${tag} draft's release notes (${body.length} characters).`)
  }
  manifests(version(), dir, notes)
  const written = ['latest.json', 'latest-mac.yml', 'latest.yml', 'latest-linux.yml'].map((f) => join(dir, f)).filter(existsSync)
  run('gh', ['release', 'upload', tag, ...written, '--clobber', '--repo', REPO])
  console.log(`\nDone. Check the draft on GitHub, then publish it.`)
}

const argv = process.argv.slice(2)
const flag = argv.indexOf('--base-url')
const baseUrl = flag >= 0 ? argv.splice(flag, 2)[1] : undefined
const noUpload = argv.includes('--no-upload')
const [cmd, ...args] = argv.filter((a) => a !== '--no-upload')
try {
  if (cmd === 'all') await all()
  else if (cmd === 'release' && args[0]) release(args[0], !noUpload)
  else if (cmd === 'finish') finish(args[0])
  else if (cmd === 'collect' && args[0]) collect(args[0])
  else if (cmd === 'manifests' && args[0] && args[1]) manifests(args[0], resolve(args[1]), args[2], baseUrl)
  else {
    console.error('usage: release.mjs release <mac|win|linux> [--no-upload]\n       release.mjs all\n       release.mjs finish [notes-file]\n       release.mjs collect <mac-arm64|mac-x64|win|linux>\n       release.mjs manifests <version> <dir> [notes-file] [--base-url <url>]')
    process.exit(1)
  }
} catch (e) {
  console.error(e.message)
  process.exit(1)
}
