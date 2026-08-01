/**
 * Download helpers. SVG is the real deliverable — a print shop can scale it to any size —
 * while PNG exists because most people just want a file they can drop into a chat.
 */

export function downloadSvg(svg: string, filename: string): void {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  triggerDownload(URL.createObjectURL(blob), `${filename}.svg`)
}

/** Rasterises at the pixel size implied by the physical format and the chosen DPI. */
export async function downloadPng(
  svg: string,
  filename: string,
  widthMm: number,
  heightMm: number,
  dpi: number,
): Promise<void> {
  const pxPerMm = dpi / 25.4
  const width = Math.round(widthMm * pxPerMm)
  const height = Math.round(heightMm * pxPerMm)

  const image = new Image()
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Could not rasterise the poster'))
      image.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas unavailable')
    context.drawImage(image, 0, 0, width, height)
    const pngUrl = canvas.toDataURL('image/png')
    triggerDownload(pngUrl, `${filename}.png`)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function triggerDownload(href: string, filename: string): void {
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
}
