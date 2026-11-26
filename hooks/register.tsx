import type { Register, ThemeMessageRule, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { SCENE } from './scene'

// Deep-space indigo grays with neon pixel accents. Dark only: it is a night sky.
const { theme, problems } = makeColors({
  label: 'Pixel Cosmos',
  only: 'dark',
  roles: { accent: '#7fc8d8', danger: '#ff5f7a', success: '#7ee07a', warning: '#ffcf4a', pro: '#c0609a' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0a0820',
        'surface-1': '#110e2c',
        'surface-2': '#161236',
        'surface-3': '#1b163e',
        'text-primary': '#eef0ff',
        'text-secondary': '#c8ccf0',
        'text-muted': '#9da2cc',
      },
    },
  },
})

// Square, hard-edged boxes with a stepped drop shadow, like a pixel UI window.
const box: ThemeMessageRule = {
  radius: 0,
  borderWidth: 2,
  padding: 14,
  shadow: { x: 4, y: 4, blur: 0, color: '#000000aa' },
}

const BASE: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: 'pixel-cosmos', glass: { blur: 0, tint: '#0a0820', opacity: 0.35 } },
}

const LOOK: ThemeSetArgs = {
  ...BASE,
  style: {
    Text: { fontFamily: ['mono'], fontSize: 14, lineHeight: 22 },
    Heading: { fontFamily: ['mono'], fontWeight: 'bold', color: '#7fc8d8', letterSpacing: 1 },
    UserMessage: { ...box, backgroundColor: '#2a1758', borderColor: '#c0609a', color: '#f4eaff' },
    AssistantMessage: { ...box, backgroundColor: '#0d0b24', borderColor: '#3c6a8a', color: '#eef0ff' },
    ToolUse: { fontFamily: ['mono'], color: '#c8ccf0', backgroundColor: '#110e2cf0', radius: 0, borderWidth: 1, borderColor: '#3c6a8a', paddingX: 8 },
  },
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    let set
    try {
      set = await $.theme.set(LOOK)
    } catch (error) {
      $.ui.log(String(error))
      set = await $.theme.set(BASE)
    }

    if (!set.isDrawn) {
      $.ui.status(set.reason)
    }

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)

    return <Svg source={SCENE} alt="Pixel-art space: a ringed planet, a small moon, a nebula and twinkling stars" isInteractive />
  })
}
