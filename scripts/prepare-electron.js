const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const {
  assertKnownProfile,
  canonicalDependencyTree,
  canonicalInstalledTree,
} = require('./electron-server-dependencies')
const { deriveIsolatedLock } = require('./derive-server-lock')
const { materializeImageSize } = require('./electron-local-image-size')

const root = path.join(__dirname, '..')
const serverDir = path.join(root, 'server')
const serverNodeModules = path.join(serverDir, 'node_modules')
const sharedDir = path.join(root, 'shared')
const temporaryDir = path.join(root, '.electron-tmp')
const backupDir = path.join(serverDir, `node-modules-backup-${process.pid}`)
const npmInvocation = (args) =>
  process.platform === 'win32'
    ? { command: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', 'npm', ...args] }
    : { command: 'npm', args }
const criticalModules = [
  'cors',
  'express',
  'fs-extra',
  'jszip',
  'multer',
  'pptxtojson',
  'revealjs-shared',
  'socket.io-client',
  'undici',
]

const removePath = (target) => {
  if (fs.existsSync(target)) fs.rmSync(target, { force: true, recursive: true })
}

function parseArgs(args) {
  let profile = 'desktop'
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--profile') {
      if (index + 1 >= args.length) throw new Error('Missing value for --profile')
      profile = args[++index]
    } else if (arg.startsWith('--profile=')) profile = arg.slice('--profile='.length)
    else throw new Error(`Unknown argument: ${arg}`)
  }
  assertKnownProfile(profile)
  return { profile }
}

function copyShared(source, destination) {
  fs.cpSync(source, destination, {
    recursive: true,
    filter: (entry) =>
      !path
        .relative(source, entry)
        .split(path.sep)
        .some((part) => part === 'node_modules' || part === '.git'),
  })
}

function verifyCriticalModules(nodeModulesDir) {
  const missing = criticalModules.filter(
    (moduleName) => !fs.existsSync(path.join(nodeModulesDir, moduleName, 'package.json'))
  )
  if (missing.length)
    throw new Error(`Missing critical Electron server modules: ${missing.join(', ')}`)
}

function verifyProfileModules(nodeModulesDir, profile) {
  if (fs.existsSync(path.join(nodeModulesDir, '@drgrice1', 'tikzjax'))) {
    throw new Error(`Unexpected @drgrice1/tikzjax in ${profile} staged modules`)
  }
  const hasPlaywright = fs.existsSync(path.join(nodeModulesDir, 'playwright'))
  const hasPlaywrightCore = fs.existsSync(path.join(nodeModulesDir, 'playwright-core'))
  if (profile === 'docker') {
    if (
      !fs.existsSync(path.join(nodeModulesDir, 'playwright', 'package.json')) ||
      !fs.existsSync(path.join(nodeModulesDir, 'playwright-core', 'package.json'))
    ) {
      throw new Error('Docker profile requires playwright and playwright-core in staged modules')
    }
  } else if (hasPlaywright || hasPlaywrightCore) {
    throw new Error('Desktop profile must not include playwright or playwright-core')
  }
}

function publishNodeModules(stagedNodeModules) {
  removePath(backupDir)
  if (fs.existsSync(serverNodeModules)) fs.renameSync(serverNodeModules, backupDir)
  try {
    fs.renameSync(stagedNodeModules, serverNodeModules)
  } catch (error) {
    if (fs.existsSync(backupDir) && !fs.existsSync(serverNodeModules))
      fs.renameSync(backupDir, serverNodeModules)
    throw error
  }
  try {
    removePath(backupDir)
  } catch (error) {
    console.warn(`Installed server dependencies but could not remove backup: ${error.message}`)
  }
}

function prepareElectronDependencies({ profile = 'desktop' } = {}) {
  assertKnownProfile(profile)
  const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf8'))
  const { manifest, lock } = deriveIsolatedLock({
    rootPackage: readJson(path.join(root, 'package.json')),
    rootLock: readJson(path.join(root, 'package-lock.json')),
    serverPackage: readJson(path.join(serverDir, 'package.json')),
    profile,
  })
  removePath(temporaryDir)
  fs.mkdirSync(temporaryDir, { recursive: true })
  try {
    fs.writeFileSync(
      path.join(temporaryDir, 'package.json'),
      `${JSON.stringify(manifest, null, 2)}\n`
    )
    fs.writeFileSync(
      path.join(temporaryDir, 'package-lock.json'),
      `${JSON.stringify(lock, null, 2)}\n`
    )
    console.log(`Installing locked ${profile} server production dependencies...`)
    const npm = npmInvocation(['ci', '--omit=dev', '--ignore-scripts'])
    execFileSync(npm.command, npm.args, { cwd: temporaryDir, stdio: 'inherit' })
    const stagedNodeModules = path.join(temporaryDir, 'node_modules')
    materializeImageSize(root, manifest, lock)
    const targetShared = path.join(stagedNodeModules, 'revealjs-shared')
    removePath(targetShared)
    copyShared(sharedDir, targetShared)
    verifyCriticalModules(stagedNodeModules)
    verifyProfileModules(stagedNodeModules, profile)
    const lockedTree = canonicalDependencyTree(lock)
    const installedTree = canonicalInstalledTree(lock, stagedNodeModules)
    if (lockedTree.sha256 !== installedTree.sha256) {
      throw new Error('Installed server dependency tree does not match derived lock')
    }
    publishNodeModules(stagedNodeModules)
    console.log(`Server dependency tree (${profile}): ${installedTree.sha256}`)
    return installedTree
  } finally {
    removePath(temporaryDir)
  }
}

if (require.main === module) {
  try {
    prepareElectronDependencies(parseArgs(process.argv.slice(2)))
  } catch (error) {
    console.error(`Failed to prepare server dependencies: ${error.message}`)
    process.exitCode = 1
  }
}

module.exports = { parseArgs, prepareElectronDependencies, verifyProfileModules }
