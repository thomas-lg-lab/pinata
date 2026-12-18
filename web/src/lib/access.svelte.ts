import { pb } from './pb'
import type { Theme } from './types'

interface AccessInfo {
  required: boolean
  closed: boolean
  granted: boolean
  theme: Partial<Theme>
  gate: Partial<Record<string, { title: string; text: string }>>
  lang: string
  langs: string[]
}

export const access = $state<{ info: AccessInfo | null; error: boolean }>({ info: null, error: false })

export async function checkAccess(): Promise<boolean> {
  try {
    access.info = await pb.send<AccessInfo>('/api/party/access', { method: 'GET' })
    access.error = false
    return access.info.granted
  } catch {
    access.error = true
    return false
  }
}

export async function enterCode(code: string): Promise<void> {
  await pb.send('/api/party/access', { method: 'POST', body: { code } })
}

export function openSite(): void {
  if (access.info) access.info.granted = true
}
