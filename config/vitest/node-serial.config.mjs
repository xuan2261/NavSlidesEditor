import { defineProject } from 'vitest/config'
import { laneInclude, nodeSetupFiles } from './vitest-project-options.mjs'
import { workspaceResolveConfig } from './workspace-resolve.mjs'

export default defineProject({
  ...workspaceResolveConfig(),
  test: {
    name: 'node-serial',
    include: laneInclude('node-serial'),
    environment: 'node',
    globals: true,
    pool: 'forks',
    fileParallelism: false,
    maxWorkers: 1,
    minWorkers: 1,
    setupFiles: nodeSetupFiles(),
  },
})
