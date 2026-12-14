import type { SiteConfig } from './types'

/**
 * The patch skips normalize(), which is what fills every key guests read: an undefined value
 * would wipe the normalized one and break the preview, so it keeps the saved value instead.
 */
export function mergePreviewConfig(config: SiteConfig, patch: Partial<SiteConfig>): void {
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) (config as unknown as Record<string, unknown>)[key] = value
  }
}
