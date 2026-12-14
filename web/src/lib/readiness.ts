import { playableQuiz } from './quiz'
import { isShown } from './layout'
import { config, siteImage } from './site.svelte'
import { pb } from './pb'
import { a, type AdminKey } from '../i18n/index.svelte'
import type { SiteConfig } from './types'

export type Level = 'required' | 'recommended'
export type Check = { id: string; level: Level; ok: boolean; title: string; detail: string; tab: string }

const ESSENTIAL = ['dateLabel', 'startLabel', 'venueName', 'address', 'city', 'rsvpDeadline'] as const satisfies readonly (keyof SiteConfig)[]

/**
 * What the checklist asks for. The signature shows only in the footer, so it counts while the footer is on;
 * the other fields also reach guests outside the blocks (reply page, calendar file), so they always count.
 */
export function essentialFields(c: SiteConfig): (keyof SiteConfig)[] {
  return [...ESSENTIAL, ...(isShown(c, 'home', 'footer') ? (['signature'] as const) : [])]
}

function empty(c: SiteConfig, keys: readonly (keyof SiteConfig)[]): string[] {
  return keys.filter((k) => !String(c[k] ?? '').trim()).map((k) => a(`contents.${k}` as AdminKey))
}

function check(id: string, level: Level, ok: boolean, tab: string, vars: Record<string, string | number> = {}): Check {
  return { id, level, ok, tab, title: a(`ready.${id}` as AdminKey, vars), detail: a(`ready.${id}.${ok ? 'ok' : 'todo'}` as AdminKey, vars) }
}

async function count(collection: string, filter = ''): Promise<number> {
  return pb.collection(collection).getList(1, 1, { filter, fields: 'id' }).then((r) => r.totalItems).catch(() => 0)
}

export async function loadChecks(): Promise<Check[]> {
  const c = config()
  if (!c) return []
  const [access, published, replies, scores] = await Promise.all([
    pb.collection('access').getFirstListItem<{ code: string }>('').then((r) => r.code.trim()).catch(() => ''),
    count('photos', 'status = "approved"'),
    count('rsvps'),
    count('scores'),
  ])
  const essentials = empty(c, essentialFields(c))
  const usesFace = c.games.tape || c.games.attrape || c.games.habille
  const quizOk = playableQuiz(c).length > 0

  return [
    check('access', 'required', access !== '', 'appearance', { code: access }),
    check('person', 'required', !!c.person.name.trim() && c.person.age > 0, 'appearance'),
    check('eventDate', 'required', !!c.eventDate, 'party'),
    check('essentials', 'required', essentials.length === 0, 'party', { list: essentials.join(', ') }),
    check('testData', 'required', replies === 0 && scores === 0, 'replies', { replies, scores }),
    check('hero', 'recommended', !!siteImage('hero'), 'appearance'),
    ...(usesFace ? [check('face', 'recommended', !!siteImage('face'), 'appearance')] : []),
    check('wink', 'recommended', !!siteImage('wink'), 'appearance'),
    ...(isShown(c, 'infos', 'goodToKnow') ? [check('extras', 'recommended', c.infoItems.some((i) => i.title.trim() || i.text.trim()), 'party')] : []),
    ...(isShown(c, 'infos', 'program') ? [check('program', 'recommended', c.program.some((p) => p.label.trim()), 'party')] : []),
    ...(isShown(c, 'infos', 'contacts') ? [check('contacts', 'recommended', c.contacts.some((x) => x.name.trim() || x.phone.trim()), 'party')] : []),
    ...(c.games.quiz ? [check('quiz', 'recommended', quizOk, 'games')] : []),
    ...(c.games.memory ? [check('memory', 'recommended', published >= 3, 'photos', { n: published })] : []),
    ...(c.pages.gallery ? [check('gallery', 'recommended', published > 0, 'photos', { n: published })] : []),
  ]
}

export function blocking(checks: Check[]): number {
  return checks.filter((x) => x.level === 'required' && !x.ok).length
}
