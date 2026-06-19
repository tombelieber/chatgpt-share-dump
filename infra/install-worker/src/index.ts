/**
 * Install script proxy with source-channel tracking.
 *
 * Cloudflare Workers analytics records request count, status, geography, and
 * URL path/query. This worker does not store ChatGPT share URLs, transcripts,
 * output paths, asset filenames, or user identifiers.
 *
 * Routes:
 *   GET /install.sh      -> proxy install.sh from GitHub
 *   GET /ping?source=X   -> install-source beacon
 *   GET /                -> redirect to the repository
 */

interface Env {
  GITHUB_RAW_BASE: string
}

const CACHE_TTL_SECONDS = 300
const VALID_SOURCES = new Set(['plugin', 'npx', 'install_sh', 'local'])

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname === '/' || url.pathname === '') {
      return Response.redirect('https://github.com/tombelieber/chatgpt-share-dump', 302)
    }

    if (url.pathname === '/install.sh') {
      return handleInstallScript(request, env)
    }

    if (url.pathname === '/ping') {
      return handlePing(url)
    }

    return new Response('Not Found', {status: 404})
  },
}

function handlePing(url: URL): Response {
  const source = url.searchParams.get('source') ?? 'unknown'
  const version = url.searchParams.get('v') ?? 'unknown'

  if (!VALID_SOURCES.has(source)) {
    return new Response('ok', {status: 200})
  }

  return new Response('ok', {
    status: 200,
    headers: {
      'Cache-Control': 'no-store',
      'X-Install-Source': source,
      'X-Version': version,
    },
  })
}

async function handleInstallScript(request: Request, env: Env): Promise<Response> {
  const cache = defaultCache()
  const cacheKey = new Request(request.url, request)
  const cached = await cache.match(cacheKey)
  if (cached) return cached

  const upstream = await fetch(`${env.GITHUB_RAW_BASE}/install.sh`, {
    headers: {'User-Agent': 'chatgpt-share-dump-install-worker'},
  })

  if (!upstream.ok) {
    return new Response('Failed to fetch install script', {status: 502})
  }

  const response = new Response(await upstream.text(), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
      'X-Content-Type-Options': 'nosniff',
    },
  })

  await cache.put(cacheKey, response.clone())

  return response
}

function defaultCache(): Cache {
  return (caches as unknown as {default: Cache}).default
}
