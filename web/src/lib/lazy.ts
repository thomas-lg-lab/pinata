const RELOADED = 'pinata-chunk-reload'

/**
 * A redeploy removes the previous build's files, so a tab opened before it fails to load the backstage or a game.
 * Reloading fetches the new build; the session flag stops a loop when the file is missing for another reason. Without
 * a network, a reload would swap the site for the browser's offline page: the failure goes to the caller instead.
 */
export async function loadOnce<T>(load: () => Promise<T>): Promise<T> {
  try {
    const module = await load()
    sessionStorage.removeItem(RELOADED)
    return module
  } catch (err) {
    if (!sessionStorage.getItem(RELOADED) && (await serverAnswers())) {
      sessionStorage.setItem(RELOADED, '1')
      location.reload()
      return new Promise<T>(() => {})
    }
    throw err
  }
}

async function serverAnswers(): Promise<boolean> {
  return fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).then((res) => res.ok, () => false)
}
