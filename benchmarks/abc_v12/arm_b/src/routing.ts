import type { Route } from './types'

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/incidents'
  if (path === '/' || path === '/incidents') return { name: 'incidents' }
  if (path === '/incidents/new') return { name: 'new' }
  if (path === '/on-call') return { name: 'oncall' }
  const match = path.match(/^\/incidents\/([^/]+)$/)
  if (match?.[1]) return { name: 'incident', id: decodeURIComponent(match[1]) }
  return { name: 'incidents' }
}

export function hrefFor(route: Route): string {
  if (route.name === 'incidents') return '#/incidents'
  if (route.name === 'new') return '#/incidents/new'
  if (route.name === 'oncall') return '#/on-call'
  return `#/incidents/${encodeURIComponent(route.id)}`
}
