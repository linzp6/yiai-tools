import { fileURLToPath } from 'node:url'
import * as skillFilesystem from '@deepseek-ai/dsh-skill-filesystem'
import { registerImageConfigRoute } from './image-config-api.mjs'

export const name = 'yiai-image-gen'

export const SKILLS_ROOT = fileURLToPath(
  new URL('../plugins/yiai-image-gen/skills', import.meta.url),
)

export function skillSourceConfig() {
  return {
    providerName: 'yiai-image-gen',
    includeDefaultRoots: false,
    customSkillDirs: [SKILLS_ROOT],
    watch: false,
  }
}

export function apply(ctx) {
  ctx.plugin(skillFilesystem, skillSourceConfig())
  ctx.inject(['webServer', 'connection'], (uiCtx) => {
    registerImageConfigRoute(uiCtx)
  })
}
