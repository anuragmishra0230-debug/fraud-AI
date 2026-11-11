import { createClient } from '@insforge/sdk'

const baseUrl = import.meta.env.VITE_INSFORGE_URL?.trim()
const anonKey = import.meta.env.VITE_INSFORGE_ANON_KEY?.trim()

export const isInsForgeConfigured = Boolean(baseUrl && anonKey)
export const insforge = isInsForgeConfigured
  ? createClient({ baseUrl, anonKey })
  : null

export function requireInsForge() {
  if (!insforge) {
    throw new Error('InsForge is not configured. Set VITE_INSFORGE_URL and VITE_INSFORGE_ANON_KEY in .env.local.')
  }
  return insforge
}
