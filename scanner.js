const DEFAULT_PALETTE = {
  W: '#f4f4f0',
  R: '#dc2634',
  G: '#149950',
  Y: '#f4d623',
  O: '#f47520',
  B: '#1767cb',
}

const activeCameras = new WeakMap()
const sampleCanvases = new WeakMap()

export async function startCamera(video, { facingMode = 'environment' } = {}) {
  stopCamera(video)
  if (!globalThis.navigator?.mediaDevices?.getUserMedia) {
    const message = globalThis.isSecureContext
      ? 'Camera access is unavailable in this browser. You can enter your puzzle colors manually.'
      : 'Camera access requires an HTTPS page or localhost.'
    throw new DOMException(message, 'NotSupportedError')
  }

  const { ownerDocument } = video
  const policy = ownerDocument.permissionsPolicy ?? ownerDocument.featurePolicy
  if (policy?.allowsFeature?.('camera') === false) {
    const view = ownerDocument.defaultView
    const message = view?.top !== view
      ? 'Camera access is blocked in this preview. Open CubeLab in its own browser tab or enter colors manually.'
      : 'This page blocks camera access. You can enter your puzzle colors manually.'
    throw new DOMException(message, 'NotSupportedError')
  }

  const session = {}
  activeCameras.set(video, session)
  try {
    session.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    })
    if (activeCameras.get(video) !== session) {
      throw new DOMException('The camera request was canceled.', 'AbortError')
    }

    video.muted = true
    video.playsInline = true
    video.srcObject = session.stream
    await video.play()
    if (activeCameras.get(video) !== session) {
      throw new DOMException('The camera request was canceled.', 'AbortError')
    }
    return session.stream
  } catch (error) {
    if (activeCameras.get(video) === session) stopCamera(video)
    else session.stream?.getTracks().forEach(track => track.stop())
    throw error
  }
}

export function stopCamera(video) {
  const stream = activeCameras.get(video)?.stream ?? video.srcObject
  activeCameras.delete(video)
  stream?.getTracks?.().forEach(track => track.stop())
  video.srcObject = null
}

export function cameraErrorMessage(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'Camera access was blocked. Check your browser’s camera permissions or enter colors manually.'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No camera was found. You can enter your puzzle colors manually.'
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your camera is unavailable. Close any other app using it and try again.'
    default:
      return error?.message || 'The camera could not start. You can enter your puzzle colors manually.'
  }
}

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value))
}

function toRgb(value) {
  if (Array.isArray(value) && value.length === 3) return value
  const hex = String(value).trim().replace(/^#/, '')
  if (/^[a-f\d]{3}$/i.test(hex)) return [...hex].map(char => Number.parseInt(char + char, 16))
  if (/^[a-f\d]{6}$/i.test(hex)) return hex.match(/../g).map(pair => Number.parseInt(pair, 16))
  return null
}

function toHsv(rgb) {
  const [r, g, b] = rgb.map(value => value / 255)
  const max = Math.max(r, g, b)
  const chroma = max - Math.min(r, g, b)
  let hue = 0
  if (chroma) {
    if (max === r) hue = (g - b) / chroma
    else if (max === g) hue = (b - r) / chroma + 2
    else hue = (r - g) / chroma + 4
  }
  return { hue: (hue * 60 + 360) % 360, saturation: max ? chroma / max : 0, value: max }
}

function toLab(rgb) {
  const [r, g, b] = rgb.map(channel => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  const curve = value => value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116
  const x = curve((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047)
  const y = curve(0.2126 * r + 0.7152 * g + 0.0722 * b)
  const z = curve((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

function preparePalette(palette, perceptual = false) {
  const colors = Object.entries(palette).flatMap(([color, value]) => {
    const rgb = toRgb(value)
    if (!rgb) return []
    return [{ color, ...(perceptual ? { lab: toLab(rgb) } : toHsv(rgb)) }]
  })
  if (!colors.length) throw new Error('The camera color palette is empty.')
  return colors
}

function matchPerceptualColor(rgb, colors) {
  const [lightness, a, b] = toLab(rgb)
  const matches = colors.map(({ color, lab }) => ({
    color,
    distance: Math.hypot(0.8 * (lightness - lab[0]), a - lab[1], b - lab[2]),
  })).sort((left, right) => left.distance - right.distance)
  const [best, next] = matches
  const margin = next ? clamp((next.distance - best.distance) / 16) : 1
  return { color: best.color, confidence: clamp(1 - best.distance / 54) * (0.3 + 0.7 * margin) }
}

function matchColor(rgb, colors) {
  const { hue, saturation, value } = toHsv(rgb)
  const neutral = colors.find(color => color.saturation < 0.16)
  const neutralLimit = value > 0.55 ? 0.28 : 0.22
  const brightness = clamp((value - 0.12) / 0.27)

  if (neutral && saturation < neutralLimit) {
    return { color: neutral.color, confidence: brightness * (1 - 0.63 * saturation / neutralLimit) }
  }

  const candidates = colors.filter(color => color !== neutral).map(color => {
    const separation = Math.abs(hue - color.hue)
    return { color: color.color, distance: Math.min(separation, 360 - separation) }
  }).sort((a, b) => a.distance - b.distance)
  if (!candidates.length) return { color: neutral.color, confidence: 0 }

  const [best, next] = candidates
  const margin = next ? clamp((next.distance - best.distance) / 28) : 1
  const colorStrength = clamp((saturation - 0.14) / 0.29)
  return { color: best.color, confidence: brightness * colorStrength * (0.32 + 0.68 * margin) }
}

export function classifyColor(rgb, palette = DEFAULT_PALETTE) {
  return matchColor(rgb, preparePalette(palette))
}

function positionOffset(part, remaining) {
  if (part === 'left' || part === 'top') return 0
  if (part === 'right' || part === 'bottom') return remaining
  if (part?.endsWith('%')) return remaining * Number.parseFloat(part) / 100
  if (part?.endsWith('px')) return Number.parseFloat(part)
  return remaining / 2
}

function videoDisplayRect(video) {
  const bounds = video.getBoundingClientRect()
  const mediaWidth = video.videoWidth
  const mediaHeight = video.videoHeight
  const style = getComputedStyle(video)
  const widthScale = bounds.width / mediaWidth
  const heightScale = bounds.height / mediaHeight
  const contain = Math.min(widthScale, heightScale)
  let scale

  switch (style.objectFit) {
    case 'contain':
      scale = contain
      break
    case 'cover':
      scale = Math.max(widthScale, heightScale)
      break
    case 'none':
      scale = 1
      break
    case 'scale-down':
      scale = Math.min(1, contain)
      break
    default:
      return bounds
  }

  const width = mediaWidth * scale
  const height = mediaHeight * scale
  const [x, y] = style.objectPosition.split(/\s+/)
  return {
    left: bounds.left + positionOffset(x, bounds.width - width),
    top: bounds.top + positionOffset(y, bounds.height - height),
    width,
    height,
  }
}

function samplingCells(grid, size) {
  const markedCells = Array.from(grid.querySelectorAll('[data-scan-cell]'))
  const children = Array.from(grid.children)
  const count = size * size
  const cells = markedCells.length ? markedCells : children
  if (markedCells.length || cells.length === count) {
    return cells.map(cell => {
      const { left, top, width, height } = cell.getBoundingClientRect()
      return {
        x: left + width * clamp(Number(cell.dataset.scanX ?? 0.5)),
        y: top + height * clamp(Number(cell.dataset.scanY ?? 0.5)),
        width,
        height,
        span: Number(cell.dataset.scanSpan ?? 0.28),
      }
    })
  }

  const { left, top, width, height } = grid.getBoundingClientRect()
  const cellWidth = width / size
  const cellHeight = height / size
  return Array.from({ length: count }, (_, index) => ({
    x: left + (index % size + 0.5) * cellWidth,
    y: top + (Math.floor(index / size) + 0.5) * cellHeight,
    width: cellWidth,
    height: cellHeight,
    span: 0.28,
  }))
}

function samplingContext(video) {
  if (!sampleCanvases.has(video)) {
    const canvas = video.ownerDocument.createElement('canvas')
    canvas.width = 9
    canvas.height = 9
    sampleCanvases.set(video, canvas.getContext('2d', { willReadFrequently: true }))
  }
  return sampleCanvases.get(video)
}

export function sampleFace(video, gridElement, size, { palette = DEFAULT_PALETTE, mirrored = false, perceptual = false } = {}) {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    throw new Error('The camera is still starting. Wait for the live picture, then capture again.')
  }
  const display = videoDisplayRect(video)
  const context = samplingContext(video)
  if (!display.width || !display.height || !context) throw new Error('The camera preview is unavailable.')

  const paletteColors = preparePalette(palette, perceptual)
  const match = perceptual ? matchPerceptualColor : matchColor
  const cells = samplingCells(gridElement, size)
  const captured = cells.map(cell => {
    const previewX = (cell.x - display.left) / display.width
    const previewY = (cell.y - display.top) / display.height
    if (!(previewX > 0 && previewX < 1 && previewY > 0 && previewY < 1 && cell.width > 0 && cell.height > 0)) {
      throw new Error('The scan guide needs to fit completely inside the camera preview.')
    }
    const x = (mirrored ? 1 - previewX : previewX) * video.videoWidth
    const y = previewY * video.videoHeight
    const width = cell.width / display.width * video.videoWidth * cell.span
    const height = cell.height / display.height * video.videoHeight * cell.span
    const left = clamp(x - width / 2, 0, video.videoWidth)
    const top = clamp(y - height / 2, 0, video.videoHeight)
    const right = clamp(x + width / 2, 0, video.videoWidth)
    const bottom = clamp(y + height / 2, 0, video.videoHeight)
    const { canvas } = context
    context.drawImage(video, left, top, right - left, bottom - top, 0, 0, canvas.width, canvas.height)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)

    const channels = [[], [], []]
    for (let index = 0; index < data.length; index += 4) {
      channels.forEach((channel, offset) => channel.push(data[index + offset]))
    }
    const rgb = channels.map(channel => channel.sort((a, b) => a - b)[Math.floor(channel.length / 2)])
    const { color, confidence } = match(rgb, paletteColors)

    let matchingPixels = 0
    for (let index = 0; index < data.length; index += 4) {
      const pixel = [data[index], data[index + 1], data[index + 2]]
      if (match(pixel, paletteColors).color === color) matchingPixels++
    }
    return { color, confidence: confidence * matchingPixels / (data.length / 4), rgb }
  })

  // Guard against a covered camera while allowing dark stickers in mixed light.
  if (captured.every(cell => Math.max(...cell.rgb) < 24)) {
    throw new Error('The camera image is too dark. Uncover the camera or add light, then capture again.')
  }

  return {
    colors: captured.map(cell => cell.color),
    confidence: captured.map(cell => cell.confidence),
    samples: captured.map(cell => cell.rgb),
  }
}
