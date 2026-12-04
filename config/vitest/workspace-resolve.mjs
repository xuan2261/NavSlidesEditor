import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { repoRoot } from './vitest-lanes.mjs'

const esbuildWorkspaceShimPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  'esbuild-workspace-shim.mjs'
)

const workspaceImporters = ['client', 'server', 'shared']
  .map((workspace) => path.join(repoRoot, workspace, 'package.json'))
  .filter((pkgPath) => existsSync(pkgPath))

function isBareSpecifier(source) {
  if (!source) return false
  return !(
    source.startsWith('.') ||
    source.startsWith('/') ||
    source.startsWith('\0') ||
    source.startsWith('node:') ||
    source.startsWith('virtual:') ||
    path.isAbsolute(source)
  )
}

export function workspaceNodeModulesFallbackPlugin() {
  return {
    name: 'navslides-workspace-node-modules-fallback',
    enforce: 'post',
    async resolveId(source, importer, options) {
      if (!isBareSpecifier(source) || options?.custom?.navslidesWorkspaceFallback) {
        return null
      }
      const fallbackOptions = {
        ...options,
        skipSelf: true,
        custom: { ...options?.custom, navslidesWorkspaceFallback: true },
      }
      for (const workspaceImporter of workspaceImporters) {
        if (importer === workspaceImporter) continue
        const resolved = await this.resolve(source, workspaceImporter, fallbackOptions)
        if (resolved) return resolved
      }
      return null
    },
  }
}

export function workspaceResolveConfig() {
  return {
    plugins: [workspaceNodeModulesFallbackPlugin()],
    resolve: {
      alias: [{ find: /^esbuild$/, replacement: esbuildWorkspaceShimPath }],
    },
  }
}
