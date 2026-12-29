// One signed-in tab only. Keep the first page of each recent view, never
// credentials, member contact fields, image bytes or anything on disk.
export function pageStore(api) {
  const pages = new Map(),
    pending = new Map()
  const key = (action, args) => JSON.stringify([action, args])
  function put(action, args, data) {
    const k = key(action, args)
    pages.delete(k)
    pages.set(k, { action, args, data: structuredClone(data), at: Date.now() })
    while (pages.size > 16) pages.delete(pages.keys().next().value)
  }
  function peek(action, args) {
    const k = key(action, args),
      entry = pages.get(k)
    if (!entry) return
    const now = Date.now(),
      data = entry.data
    if (
      now - entry.at > 120000 ||
      (data.original && Date.parse(data.original.expires) <= now)
    ) {
      pages.delete(k)
      return
    }
    if (data.rows)
      data.rows = data.rows.filter((r) => Date.parse(r.expires) > now)
    return structuredClone(data)
  }
  function fetchPage(action, args) {
    const k = key(action, args)
    if (pending.has(k)) return pending.get(k)
    const job = api(action, args)
      .then((data) => {
        if (pending.get(k) === job) put(action, args, data)
        return data
      })
      .finally(() => {
        if (pending.get(k) === job) pending.delete(k)
      })
    pending.set(k, job)
    return job
  }
  function clear() {
    pages.clear()
    pending.clear()
  }
  function changed(action, args, result) {
    pending.clear()
    for (const [k, { args: q, data }] of pages) {
      if (!data.rows) continue
      if (action === 'remove') {
        if (
          data.original?.id === args.id ||
          data.rows.some((r) => r.id === args.id || r.quote?.id === args.id)
        )
          pages.delete(k)
        continue
      }
      if (
        action === 'write' &&
        !args.room &&
        !args.parent &&
        q.search !== undefined
      ) {
        pages.delete(k)
        continue
      }
      const matches =
        action === 'write' &&
        (args.room
          ? q.room === args.room
          : args.parent
            ? q.parent === args.parent
            : !q.room &&
              !q.parent &&
              !q.saved &&
              (!q.author || q.author === result.author))
      if (matches)
        data.rows = [
          structuredClone(result),
          ...data.rows.filter((r) => r.id !== result.id),
        ].slice(0, 30)
      if (
        action === 'react' &&
        ((q.saved && args.kind === 'bookmark') ||
          (q.author && args.kind === 'repost'))
      )
        pages.delete(k)
      for (const row of [...data.rows, data.original].filter(Boolean)) {
        if (action === 'write' && args.parent === row.id) row.replies++
        if (action === 'revise' && row.quote?.id === args.id)
          row.quote.text = result.body.slice(0, 120)
        if (row.id !== args.id) continue
        if (action === 'revise') Object.assign(row, result)
        if (action === 'react' && row.mine.includes(args.kind) !== args.on) {
          row.mine = args.on
            ? [...row.mine, args.kind]
            : row.mine.filter((v) => v !== args.kind)
          if (args.kind !== 'bookmark') row[args.kind + 's'] += args.on ? 1 : -1
        }
      }
    }
  }
  // Adjacent tab taps reuse the same fresh page. Manual refresh always reads.
  function isFresh(action, args) {
    const entry = pages.get(key(action, args))
    return !!entry && Date.now() - entry.at < 3500
  }
  return { peek, put, fetchPage, clear, changed, isFresh }
}
