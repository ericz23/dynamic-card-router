import { artwork, artZoom } from './artwork'

// Sample the bundled art once per product per worker lifetime. The content
// script can draw these pixels even when a store blocks image URLs. No
// extension files need to be made web-accessible.
const previews = new Map<string, Promise<string | undefined>>()

async function rasterize(path: string) {
  const response = await fetch(chrome.runtime.getURL(path))
  if (!response.ok) return
  const image = await createImageBitmap(await response.blob())
  try {
    const width = 128
    const height = 80
    const context = new OffscreenCanvas(width, height).getContext('2d')
    if (!context) return
    const scale = Math.max(width / image.width, height / image.height) * artZoom
    const w = image.width * scale
    const h = image.height * scale
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
    const bytes = context.getImageData(0, 0, width, height).data
    return btoa(String.fromCharCode(...bytes))
  } finally {
    image.close()
  }
}

export function thumbnail(id: string) {
  const path = artwork(id)
  if (!path) return
  if (!previews.has(id)) previews.set(id, rasterize(path).catch(() => undefined))
  return previews.get(id)
}
