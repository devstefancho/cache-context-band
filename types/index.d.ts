export type ContextFill = { tokens: number; window: number; percent: number }
export type CompactInfo = { isEnabled: boolean; threshold: number | null; window: number }

declare module 'claude-code' {
  interface PluginState {
    'cache-context-band': {
      lastResponseAt: number | null
      context: ContextFill | null
      compact: CompactInfo | null
      now: number
      isHidden: boolean
    }
  }
}
