import { defineConfig } from 'wxt'

const icons = {
  16: 'icon/16.png',
  32: 'icon/32.png',
  48: 'icon/48.png',
  128: 'icon/128.png',
}

export default defineConfig({
  hooks: {
    'build:manifestGenerated': (_, manifest) => {
      if (manifest.options_ui) manifest.options_ui.open_in_tab = true
    },
  },
  modules: ['@wxt-dev/module-react'],
  manifest: {
    icons,
    name: 'Topdeck',
    description:
      'Compare rewards in your wallet at checkout. Local estimates only. No bank connection or payment data.',
    permissions: ['storage'],
    incognito: 'not_allowed',
    minimum_chrome_version: '120',
    action: { default_title: 'Topdeck', default_icon: icons },
  },
})
