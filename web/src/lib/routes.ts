import type { SiteConfig } from './types'

type GameId = keyof SiteConfig['games']

/** First part of every address the app answers (the rest shows the "lost" page). */
export const PAGES = ['', 'info', 'reply', 'thanks', 'gallery', 'games', 'backstage']

/** Game ids are stored in the database (settings, scores); the address uses English names. */
export const GAME_PATHS: Record<GameId, string> = { tape: 'bonk', attrape: 'catch', memory: 'memory', quiz: 'quiz', habille: 'dress-up' }

export function gamePath(id: GameId): string {
  return 'games/' + GAME_PATHS[id]
}
