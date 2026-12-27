import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script'
import { project, type Scenario } from '../lib/next-card'

// A dedicated, extension-local worker keeps the annual simulation off the UI
// thread and separate from Topdeck's checkout service worker.
export default defineUnlistedScript(() => {
  self.onmessage = (event: MessageEvent<Scenario>) => {
    self.postMessage(project(event.data))
  }
})
