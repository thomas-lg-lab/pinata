import type { Locale } from '../i18n/locales'

export type Presence = 'oui' | 'non' | 'peut'

export interface Rsvp {
  firstName: string
  lastName: string
  contact: string
  presence: Presence
  guests: number
  guestNames: string
  diet: string
  lodging: boolean
  carpoolOffer: boolean
  carpoolNeed: boolean
  song: string
  artist: string
  message: string
  answers: Record<string, string | boolean>
}

export interface RsvpRecord extends Rsvp {
  id: string
  created: string
  updated: string
}

export interface InfoItem {
  title: string
  text: string
}

export interface Contact {
  name: string
  phone: string
  note: string
}

export interface ProgramItem {
  time: string
  label: string
}

export interface QuizQuestion {
  q: string
  answers: string[]
  correct: number
}

export type GameId = 'tape' | 'attrape' | 'memory' | 'quiz' | 'habille'

export type Pronoun = 'elle' | 'il' | 'iel'

export interface Person {
  name: string
  pronoun: Pronoun
  birthYear: number | null
  age: number
}

export interface Theme {
  ground: string
  ink: string
  pink: string
  sun: string
  plum: string
  lilac: string
}

export interface SiteConfig {
  lang: Locale
  person: Person
  brand: { name: string; logo: string }
  theme: Theme
  /** Missing pages use the default order with every block shown. */
  layout: Partial<Record<LayoutPage, LayoutBlock[]>>
  /** null means the built-in eras. */
  eras: EraDef[] | null
  texts: Partial<Record<Locale, Partial<Record<string, string>>>>
  eventDate: string
  /** IANA zone the exact date was entered in, so guests elsewhere read the party's local time; '' before it was recorded. */
  timeZone: string
  dateLabel: string
  startLabel: string
  endLabel: string
  venueName: string
  address: string
  city: string
  mapsUrl: string
  wazeUrl: string
  dressCode: string
  dressCodeText: string
  rsvpDeadline: string
  signature: string
  contacts: Contact[]
  /** Free practical info, titled by the organizers and shown as written. */
  infoItems: InfoItem[]
  program: ProgramItem[]
  quotes: string[]
  quiz: QuizQuestion[]
  hostRecord: { tape: number | null; attrape: number | null }
  games: Record<GameId, boolean>
  jokes: { headRain: boolean; warning: boolean }
  messagesRevealDate: string
  rsvp: { maybe: boolean; maybeDeadline: string; form: FormItem[] | null }
  /** Whole guest pages. Games has no switch of its own: its tab shows while a game is on. */
  pages: { gallery: boolean; photoUpload: boolean }
}

export type FormBlockId = 'guests' | 'diet' | 'lodging' | 'carpool' | 'song' | 'message'
export type QuestionType = 'text' | 'yesno' | 'choice'
export interface FormBlock { kind: 'block'; id: FormBlockId; on: boolean }
/** Labels and options are typed by the organizers and shown as written, in any language. */
export interface FormQuestion { kind: 'question'; id: string; type: QuestionType; label: string; options: string[]; comingOnly: boolean }
export type FormItem = FormBlock | FormQuestion

export type Era = string

/** An empty title or years on a built-in era falls back to the translated, birth-year-based default. */
export interface EraDef {
  id: string
  title: string
  years: string
}

export interface Photo {
  id: string
  collectionId: string
  image: string
  year: string
  caption: string
  era: string
  status: 'approved' | 'pending' | 'kept' | 'rejected'
  submittedBy: string
  sort: number
  created: string
}

export interface Score {
  id: string
  game: 'tape' | 'attrape'
  name: string
  score: number
  hidden: boolean
  created: string
}

export type LayoutPage = 'home' | 'infos'

export interface LayoutBlock {
  id: string
  show: boolean
}
