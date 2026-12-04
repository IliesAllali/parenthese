import { addons } from 'storybook/manager-api'
import { create } from 'storybook/theming'
import { hexOf } from '../src/ui/foundations/tokens.js'

addons.setConfig({
  theme: create({
    base: 'light',
    brandTitle: 'Parenthèse · design system',
    brandUrl: 'https://github.com/IliesAllali/parenthese',
    brandTarget: '_blank',
    colorPrimary: hexOf('color.accent.700'),
    colorSecondary: hexOf('color.accent.700'),
    appBg: hexOf('color.background.page'),
    appContentBg: hexOf('color.background.surface'),
    appBorderColor: hexOf('color.border.default'),
    textColor: hexOf('color.text.default'),
    textMutedColor: hexOf('color.text.muted'),
    barBg: hexOf('color.background.surface'),
    fontBase: '"DM Sans", system-ui, sans-serif',
  }),
  sidebar: { showRoots: true },
})
