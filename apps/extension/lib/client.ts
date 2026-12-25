import type { Info, Reply } from './state'

export async function send(message: object): Promise<Info> {
  const reply: Reply = await chrome.runtime.sendMessage(message)
  if (!reply?.ok || !reply.info) throw new Error(reply?.error || 'Reopen Card Router to try again.')
  return reply.info
}
export async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab?.id
}
export function openPage(page: 'options' | 'demo') {
  return chrome.tabs.create({ url: chrome.runtime.getURL(page + '.html') })
}
