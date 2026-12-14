import { randomBytes } from 'node:crypto'
import { getRequestURL, setResponseHeader } from 'h3'

export default defineNitroPlugin((app) => {
  app.hooks.hook('render:html', (html, { event }) => {
    const nonce = randomBytes(18).toString('base64')
    const { supabase } = useRuntimeConfig(event).public
    const storageOrigin = URL.parse(supabase.url)?.origin ?? ''
    const devSocket = import.meta.dev ? getRequestURL(event).origin.replace(/^http/, 'ws') : ''

    // Nuxt puts its bootstrap and head scripts outside of the rendered component markup.
    for (const scripts of [html.head, html.bodyPrepend, html.bodyAppend]) {
      for (const [index, chunk] of scripts.entries()) {
        scripts[index] = chunk.replace(/<script(?=[\s>])/g, `<script nonce="${nonce}"`)
      }
    }
    const directives = [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}'`,
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: ${storageOrigin}`.trim(),
      `connect-src 'self' ${devSocket}`.trim(),
      storageOrigin ? `frame-src ${storageOrigin}` : "frame-src 'none'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ]
    setResponseHeader(event, 'Content-Security-Policy', directives.join('; '))
  })
})
