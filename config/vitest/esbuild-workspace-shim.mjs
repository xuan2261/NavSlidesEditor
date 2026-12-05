import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { repoRoot } from './vitest-lanes.mjs'

const require = createRequire(import.meta.url)
const realEsbuild = require('esbuild')

const workspaceNodePaths = ['client', 'server', 'shared']
  .map((workspace) => path.join(repoRoot, workspace, 'node_modules'))
  .filter((dir) => existsSync(dir))

function withWorkspaceNodePaths(options) {
  if (!options || typeof options !== 'object') return options
  const existing = Array.isArray(options.nodePaths) ? options.nodePaths : []
  const merged = [...existing]
  for (const dir of workspaceNodePaths) {
    if (!merged.includes(dir)) merged.push(dir)
  }
  return { ...options, nodePaths: merged }
}

export const build = (options) => realEsbuild.build(withWorkspaceNodePaths(options))
export const buildSync = (options) => realEsbuild.buildSync(withWorkspaceNodePaths(options))
export const context = (options) => realEsbuild.context(withWorkspaceNodePaths(options))
export const {
  analyzeMetafile,
  analyzeMetafileSync,
  formatMessages,
  formatMessagesSync,
  initialize,
  stop,
  transform,
  transformSync,
  version,
} = realEsbuild

export default { ...realEsbuild, build, buildSync, context }
