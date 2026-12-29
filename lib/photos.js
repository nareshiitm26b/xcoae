// Private, in-memory photo cache. No disk cache or service worker storage.
export function photoStore(api) {
  const cache = new Map(),
    pending = new Map(),
    queue = []
  let active = 0,
    epoch = 0
  function prune() {
    for (const [id, photo] of cache)
      if (photo.until <= Date.now()) cache.delete(id)
  }
  function put(id, image, expires) {
    cache.delete(id)
    const until = Date.parse(expires)
    if (until > Date.now()) cache.set(id, { image, until })
    while (cache.size > 18) cache.delete(cache.keys().next().value)
  }
  async function flush() {
    if (!queue.length || active >= 2) return
    active++
    const batch = queue.splice(0, 4),
      version = epoch
    try {
      const { photos } = await api('photos', {
        ids: batch.map((x) => x.item),
        slots: batch.map((x) => x.slot),
      })
      for (const job of batch) {
        const p = photos.find(
          (x) => x.id === job.item && (x.slot ?? 0) === job.slot,
        )
        if (version !== epoch || !p || Date.parse(p.expires) <= Date.now())
          job.reject(Error('Photo no longer available.'))
        else {
          put(job.id, p.image, p.expires)
          job.resolve(p.image)
        }
      }
    } catch (e) {
      batch.forEach((job) => job.reject(e))
    } finally {
      active--
      for (const job of batch)
        if (pending.get(job.id) === job) pending.delete(job.id)
      flush()
    }
  }
  function get(id) {
    prune()
    const entry = cache.get(id)
    if (entry) {
      cache.delete(id)
      cache.set(id, entry)
      return Promise.resolve(entry.image)
    }
    if (pending.has(id)) return pending.get(id).promise
    const [item, slot = 0] = String(id).split(':').map(Number)
    const job = { id, item, slot }
    job.promise = new Promise((resolve, reject) =>
      Object.assign(job, { resolve, reject }),
    )
    pending.set(id, job)
    queue.push(job)
    queueMicrotask(flush)
    return job.promise
  }
  function clear() {
    epoch++
    cache.clear()
    pending.clear()
    queue.splice(0).forEach((job) => job.reject(Error('Session ended.')))
  }
  return {
    get,
    put,
    clear,
    prune,
    remove: (id) => {
      cache.delete(id)
      for (let i = 1; i < 8; i++) cache.delete(id + ':' + i)
    },
  }
}

function encode(canvas, type, quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(Error('Cannot encode this photo.')),
      type,
      quality,
    ),
  )
}
export async function compressPhoto(file, mini = false, album = false) {
  if (file.size > 16000000) throw Error('Choose a photo under 16 MB.')
  if (!/^image\/(jpeg|webp|png)$/.test(file.type))
    throw Error('Choose a JPEG, WebP or PNG photo.')
  let source, url
  try {
    if (globalThis.createImageBitmap)
      source = await createImageBitmap(file).catch(() => null)
    if (!source) {
      source = document.createElement('img')
      url = URL.createObjectURL(file)
      source.src = url
      await source.decode()
    }
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    let type = 'image/webp'
    for (const [edge, quality] of mini
      ? [
          [448, 0.8],
          [320, 0.78],
          [220, 0.8],
          [180, 0.7],
          [140, 0.58],
        ]
      : [
          [album ? 1080 : 1280, album ? 0.74 : 0.79],
          [album ? 900 : 1080, 0.69],
          [840, 0.62],
          [640, 0.55],
        ]) {
      const scale = Math.min(1, edge / Math.max(source.width, source.height))
      canvas.width = Math.max(1, Math.round(source.width * scale))
      canvas.height = Math.max(1, Math.round(source.height * scale))
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(source, 0, 0, canvas.width, canvas.height)
      let blob = await encode(canvas, type, quality)
      if (blob.type !== type) {
        type = 'image/jpeg'
        blob = await encode(canvas, type, quality)
      }
      if (
        blob.size <= (mini ? 26960 : album ? 185000 : 359970) &&
        blob.type === type
      ) {
        return await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.onerror = () => reject(Error('Could not read this photo.'))
          reader.readAsDataURL(blob)
        })
      }
    }
    throw Error('Choose a smaller photo.')
  } finally {
    source?.close?.()
    if (url) URL.revokeObjectURL(url)
  }
}
