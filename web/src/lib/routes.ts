import type { SiteConfig } from './types'

type GameId = keyof SiteConfig['games']

/** First part of every address the app answers (the rest shows the "lost" page). */
export const PAGES = ['', 'info', 'reply', 'thanks', 'gallery', 'games', 'backstage']

/** Game ids are stored in the database (settings, scores) in camelCase; addresses are kebab-case. */
export const GAME_PATHS: Record<GameId, string> = { bonk: 'bonk', catch: 'catch', memory: 'memory', quiz: 'quiz', dressUp: 'dress-up' }

export function gamePath(id: GameId): string {
  return 'games/' + GAME_PATHS[id]
}
