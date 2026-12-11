import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { CompactInfo, ContextFill } from '../types'

// 이 세션의 prompt cache TTL (Claude Code 구독 세션은 1시간)
const CACHE_TTL_MS = 60 * 60 * 1000
const HIDDEN_KEY = 'hidden'
const COMPACT_REFRESH_MS = 5 * 60_000

const lastResponseAt = atom({ plugin: 'cache-context-band', key: 'lastResponseAt' } as const, null)
const context = atom({ plugin: 'cache-context-band', key: 'context' } as const, null)
const compact = atom({ plugin: 'cache-context-band', key: 'compact' } as const, null)
const now = atom({ plugin: 'cache-context-band', key: 'now' } as const, 0)
const isHidden = atom({ plugin: 'cache-context-band', key: 'isHidden' } as const, false)

const COLOR = {
  track: '#8E8E8E40',
  ok: '#4A9D6B',
  warn: '#D9822B',
  danger: '#D14343',
  yellow: '#E5B400',
  base: '#1F1F1F',
}

function toFill(c: { tokens?: number; window: number; percent?: number }): ContextFill | null {
  if (c.tokens === undefined) return null
  return { tokens: c.tokens, window: c.window, percent: c.percent ?? Math.round((c.tokens / c.window) * 100) }
}

function remainingLabel(ms: number): string {
  const min = Math.floor(ms / 60_000)
  if (min >= 1) return `${min}분`
  return `${Math.max(1, Math.ceil(ms / 1000))}초`
}

// 남은 cache 비율을 원형으로 그린다
function ring(fraction: number, color: string): string {
  const r = 5
  const c = 2 * Math.PI * r
  const dash = (Math.max(0, Math.min(1, fraction)) * c).toFixed(2)
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14">' +
    `<circle cx="7" cy="7" r="${r}" fill="none" stroke="${COLOR.track}" stroke-width="2"/>` +
    `<circle cx="7" cy="7" r="${r}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" ` +
    `stroke-dasharray="${dash} ${c.toFixed(2)}" transform="rotate(-90 7 7)"/></svg>`
  )
}

// context 막대
function bar(fraction: number, color: string, w: number): string {
  const h = 6
  const fillW = Math.max(h, Math.round(Math.min(1, fraction) * w))
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<clipPath id="r"><rect width="${w}" height="${h}" rx="${h / 2}"/></clipPath>` +
    '<g clip-path="url(#r)">' +
    `<rect width="${w}" height="${h}" fill="${COLOR.track}"/>` +
    `<rect width="${fillW}" height="${h}" rx="${h / 2}" fill="${color}"/>` +
    '</g></svg>'
  )
}

let compactFetchedAt = 0

async function refreshCompact($: EngineInterface, force = false): Promise<void> {
  const t = await $.clock.now()
  if (!force && t - compactFetchedAt < COMPACT_REFRESH_MS) return
  compactFetchedAt = t
  const usage = await $.session.usage({ breakdown: 'summary' })
  const b = usage.context.breakdown
  if (!b) return
  const info: CompactInfo = { isEnabled: b.isAutoCompactEnabled, threshold: b.autoCompactThreshold ?? null, window: b.rawMaxTokens }
  await update($, compact, () => info)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'cache-band',
      description: '입력창 위 cache, context 표시를 켜고 끈다',
    })
    const hidden = (await $.store.get(HIDDEN_KEY)) === true
    await update($, isHidden, () => hidden)
    const startT = await $.clock.now()
    await update($, now, () => startT)
    const usage = await $.session.usage()
    await update($, context, () => toFill(usage.context))
    void refreshCompact($, true).catch(() => {})
    // 남은 시간 표시를 갱신한다
    $.clock.every(15_000, () => {
      void $.clock.now().then(t => update($, now, () => t))
    })

    return next(e)
  })

  on('command.run', { command: 'cache-band' }, async $ => {
    const hidden = !(await read($, isHidden))
    await update($, isHidden, () => hidden)
    await $.store.set(HIDDEN_KEY, hidden)

    return { text: hidden ? 'Cache, context 표시를 껐습니다.' : 'Cache, context 표시를 켰습니다.' }
  })

  // 메인 대화의 응답이 올 때마다 cache 가 새로 갱신된다
  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    if (!e.agentId) {
      const t = await $.clock.now()
      await update($, lastResponseAt, () => t)
      await update($, now, () => t)
    }

    return result
  })

  on('session.measure', async ($, e, next) => {
    const fill = toFill(e.context)
    if (fill) await update($, context, () => fill)
    void refreshCompact($).catch(() => {})

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await read($, isHidden))) {
      return next(e)
    }

    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    const Svg = 'Svg' in ui ? ui.Svg : null
    const at = await read($, lastResponseAt)
    const t = await read($, now)
    const fill = await read($, context)
    const ac = await read($, compact)

    // cache
    let cacheFrac = 0
    let cacheColor = COLOR.track
    let cacheText = '–'
    if (at !== null) {
      const left = at + CACHE_TTL_MS - t
      if (e.props.isWorking) {
        cacheFrac = 1
        cacheColor = COLOR.ok
        cacheText = '갱신 중'
      } else if (left <= 0) {
        cacheText = '만료됨'
      } else {
        cacheFrac = left / CACHE_TTL_MS
        cacheColor = left < 5 * 60_000 ? COLOR.warn : COLOR.ok
        cacheText = `${remainingLabel(left)} 남음`
      }
    }

    // context
    const threshold = ac?.isEnabled ? ac.threshold : null
    const ratio = fill ? fill.tokens / fill.window : 0
    const toCompact = fill && threshold ? fill.tokens / threshold : ratio
    // 자동 압축 지점 대비 70% 노랑, 90% 빨강, 그 전은 검정
    const barColor = toCompact >= 0.9 ? COLOR.danger : toCompact >= 0.7 ? COLOR.yellow : COLOR.base
    return (
      <Box flexDirection="row" alignItems="center" gap="lg" paddingX="xs" flexWrap="nowrap" overflow="hidden">
        <Box flexDirection="row" alignItems="center" gap="xs" flexShrink={0}>
          {Svg && <Svg source={ring(cacheFrac, cacheColor)} alt={`cache ${cacheText}`} width={12} height={12} />}
          <Text size="caption" weight="medium" tabular wrap="truncate">{cacheText}</Text>
        </Box>
        <Box flexDirection="row" alignItems="center" gap="xs" flexShrink={0}>
          {Svg && fill && <Svg source={bar(ratio, barColor, 56)} alt={`context ${fill.percent}%`} width={56} height={6} />}
          <Text size="caption" weight="medium" tabular wrap="truncate">{fill ? `${fill.percent}%` : '–'}</Text>
        </Box>
      </Box>
    )
  })
}
