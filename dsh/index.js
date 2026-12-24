import { fileURLToPath } from 'node:url'
import * as skillFilesystem from '@deepseek-ai/dsh-skill-filesystem'
import { registerImageConfigRoute } from './image-config-api.mjs'
import { registerVideoConfigRoute } from './video-config-api.mjs'
import { registerWorkbenchRoute } from './workbench-api.mjs'

export const name = 'yiai-tools'

export const IMAGE_SKILLS_ROOT = fileURLToPath(
  new URL('../plugins/yiai-image-gen/skills', import.meta.url),
)

export const VIDEO_SKILLS_ROOT = fileURLToPath(
  new URL('../plugins/yiai-video-gen/skills', import.meta.url),
)

export function skillSourceConfig() {
  return {
    providerName: 'yiai-tools',
    includeDefaultRoots: false,
    customSkillDirs: [IMAGE_SKILLS_ROOT, VIDEO_SKILLS_ROOT],
    watch: false,
  }
}

export function apply(ctx) {
  ctx.plugin(skillFilesystem, skillSourceConfig())
  ctx.inject(['webServer'], (uiCtx) => {
    registerImageConfigRoute(uiCtx)
    registerVideoConfigRoute(uiCtx)
  })
  ctx.inject(['webServer', 'sessions', 'workingDirectory'], (uiCtx) => {
    registerWorkbenchRoute(uiCtx)
  })
}
