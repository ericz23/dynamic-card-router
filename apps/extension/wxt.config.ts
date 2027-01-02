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
      'Compare rewards locally at checkout. Optional Google sign-in for your Topdeck server.',
    permissions: ['storage', 'identity'],
    optional_host_permissions: ['https://*/*', 'http://localhost/*'],
    incognito: 'not_allowed',
    minimum_chrome_version: '120',
    action: { default_title: 'Topdeck', default_icon: icons },
  },
})
