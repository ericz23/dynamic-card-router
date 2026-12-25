import { defineConfig } from 'wxt'

export default defineConfig({
  hooks: {
    'build:manifestGenerated': (_, manifest) => {
      if (manifest.options_ui) manifest.options_ui.open_in_tab = true
    },
  },
  modules: ['@wxt-dev/module-react'],
  manifest: {
    icons: { 128: 'icon/128.png' },
    name: 'Dynamic Card Router',
    description:
      'Compare rewards in your wallet at checkout. Local estimates only. No bank connection or payment data.',
    permissions: ['storage'],
    incognito: 'not_allowed',
    minimum_chrome_version: '120',
    action: { default_title: 'Card Router' },
  },
})
