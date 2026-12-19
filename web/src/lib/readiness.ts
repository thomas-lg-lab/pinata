import { ClientResponseError } from 'pocketbase'
import { playableQuiz } from './quiz'
import { isShown } from './layout'
import { missingInfo } from './infoFields'
import { untranslated, untranslatedTexts } from './translate'
import { config, siteImage } from './site.svelte'
import { isOrganizer, pb } from './pb'
import { a } from '../i18n/index.svelte'

export type Level = 'required' | 'recommended'
type CheckId = 'published' | 'access' | 'person' | 'eventDate' | 'essentials' | 'testData' | 'hero' | 'face' | 'wink' | 'extras' | 'program' | 'contacts' | 'translations' | 'quiz' | 'memory' | 'gallery'
export type Check = { id: string; level: Level; ok: boolean; title: string; detail: string; tab: string }


function check(id: CheckId, level: Level, ok: boolean, tab: string, vars: Record<string, string | number> = {}): Check {
  return { id, level, ok, tab, title: a(`ready.${id}`, vars), detail: a(`ready.${id}.${ok ? 'ok' : 'todo'}`, vars) }
}

async function count(collection: string, filter = ''): Promise<number> {
  return pb.collection(collection).getList(1, 1, { filter, fields: 'id' }).then((r) => r.totalItems)
}

export type Access = { id: string; code: string; published: boolean }

/**
 * The code guests need ('' when there is none) and whether the site is open. A missing record keeps guests out, as the
 * server does. Any other failure is thrown: a check must not pass or fail on a guess.
 */
export async function accessSettings(): Promise<Access> {
  try {
    const r = await pb.collection('access').getFirstListItem<Access>('')
    return { id: r.id, code: r.code.trim(), published: r.published }
  } catch (err) {
    if (err instanceof ClientResponseError && err.status === 404) return { id: '', code: '', published: false }
    throw err
  }
}

export async function loadChecks(): Promise<Check[]> {
  const c = config()
  if (!c) return []
  // Once the session has expired, the server answers these lists empty instead of refusing them: zero replies would pass.
  if (!isOrganizer()) throw new Error('signed out')
  const [access, published, replies, scores] = await Promise.all([
    accessSettings(),
    count('photos', 'status = "approved"'),
    count('rsvps'),
    count('scores'),
  ])
  const essentials = missingInfo(c).map((k) => a(`contents.${k}`))
  const usesFace = c.games.bonk || c.games.catch || c.games.dressUp
  const quizOk = playableQuiz(c).length > 0

  return [
    check('published', 'required', access.published, 'appearance'),
    check('access', 'required', access.code !== '', 'appearance', { code: access.code }),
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
    ...c.langs.filter((l) => l !== c.lang).map((l) => {
      const typed = untranslated(c, l)
      const n = typed + untranslatedTexts(c, l)
      return { ...check('translations', 'recommended', n === 0, typed || !n ? 'party' : 'texts', { n, name: a(`langName.${l}`) }), id: `translations.${l}` }
    }),
    ...(c.games.quiz ? [check('quiz', 'recommended', quizOk, 'games')] : []),
    ...(c.games.memory ? [check('memory', 'recommended', published >= 3, 'photos', { n: published })] : []),
    ...(c.pages.gallery ? [check('gallery', 'recommended', published > 0, 'photos', { n: published })] : []),
  ]
}

export function blocking(checks: Check[]): number {
  return checks.filter((x) => x.level === 'required' && !x.ok).length
}
