#!/usr/bin/env node
import { runCli } from './lib/cli.mjs'

const controller = new AbortController()
const onSignal = () => {
  if (!controller.signal.aborted) controller.abort()
}
process.once('SIGINT', onSignal)
process.once('SIGTERM', onSignal)

let code = 1
try {
  code = await runCli(process.argv.slice(2), { signal: controller.signal })
} finally {
  process.removeListener('SIGINT', onSignal)
  process.removeListener('SIGTERM', onSignal)
}
process.exitCode = code
