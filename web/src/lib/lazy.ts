const RELOADED = 'pinata-chunk-reload'

/**
 * A redeploy removes the previous build's files, so a tab opened before it fails to load the backstage. Reloading
 * fetches the new build; the session flag stops a loop when the file is missing for another reason.
 */
export async function loadOnce<T>(load: () => Promise<T>): Promise<T> {
  try {
    const module = await load()
    sessionStorage.removeItem(RELOADED)
    return module
  } catch (err) {
    if (!sessionStorage.getItem(RELOADED)) {
      sessionStorage.setItem(RELOADED, '1')
      location.reload()
      return new Promise<T>(() => {})
    }
    throw err
  }
}
