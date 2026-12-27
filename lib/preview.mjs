import { createHash } from 'node:crypto'

// Restrict test traffic to the designated, separate Neon preview endpoint.
// The pin identifies the endpoint ID alone, never a password or connection string.
const approvedEndpoint =
  '744b5e3ce944340d6b2aebfe41dfe32f3de1a1b75a022d00353abcb294ac9de6'
export function previewConnection(value, pin = approvedEndpoint) {
  const url = new URL(value)
  const endpoint = url.hostname.split('.')[0].replace(/-pooler$/, '')
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname.endsWith('.neon.tech') ||
    createHash('sha256').update(endpoint).digest('hex') !== pin ||
    [...url.searchParams.keys()].some(
      (k) => !['sslmode', 'channel_binding', 'application_name'].includes(k),
    )
  )
    throw new Error('Wrong preview endpoint.')
  url.pathname = '/xcoae_12_preview'
  return url.toString()
}
