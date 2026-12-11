import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'cache-context-band',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 120, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const

test('band shows cache ring and context percent', async ($, on) => {
  on('command.register', () => ({ value: { command: 'cache-band' } }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 76000, window: 200000, percent: 38 }, rateLimits: [] } }))
  on('store.get', () => ({ value: undefined }))
  on('clock.now', () => ({ value: 1000 }))
  on('clock.every', () => ({ value: () => {} }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /%/ }))?.text).toBe('38%')
  expect((await ui.find({ type: 'Text', text: /^–$/ }))?.text).toBe('–')
  await ui.unmount()
})
