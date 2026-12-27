import type { Locale } from '../i18n/locales'

/** Translations typed by the organizers, by language; an empty one falls back to the main value. */
export type Tr<T> = Partial<Record<Locale, Partial<T>>>

export type Presence = 'yes' | 'no' | 'maybe'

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
  lang: Locale
}

export interface RsvpRecord extends Rsvp {
  id: string
  created: string
  updated: string
}

export interface InfoItem {
  title: string
  text: string
  tr?: Tr<{ title: string; text: string }>
}

export interface Contact {
  name: string
  phone: string
  note: string
  tr?: Tr<{ note: string }>
}

export interface ProgramItem {
  time: string
  label: string
  tr?: Tr<{ time: string; label: string }>
}

export interface QuizQuestion {
  q: string
  answers: string[]
  correct: number
  /** Answers line up with the main ones by index, so `correct` holds in every language. */
  tr?: Tr<{ q: string; answers: string[] }>
}

export type GameId = 'bonk' | 'catch' | 'memory' | 'quiz' | 'dressUp'

export type Pronoun = 'she' | 'he' | 'they'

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

/** Party-wide texts that can be translated; maybeDeadline is rsvp.maybeDeadline's. */
export const TRANSLATED_FIELDS = [
  'dateLabel', 'startLabel', 'endLabel', 'venueName', 'address', 'dressCode', 'dressCodeText', 'rsvpDeadline', 'signature', 'maybeDeadline',
] as const
export type TranslatedField = (typeof TRANSLATED_FIELDS)[number]
export type ConfigTexts = Record<TranslatedField, string> & { quotes: string[] }

export interface SiteConfig {
  /** The default language: the one the main values are typed in, and what a guest gets without a choice. */
  lang: Locale
  /** Languages offered to guests, the default one first. */
  langs: Locale[]
  tr: Tr<ConfigTexts>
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
  hostRecord: { bonk: number | null; catch: number | null }
  games: Record<GameId, boolean>
  jokes: { headRain: boolean; warning: boolean }
  messagesRevealDate: string
  /** `removedQuestions` keeps the questions taken off the form while replies still answer them. */
  rsvp: { maybe: boolean; contact: boolean; maybeDeadline: string; form: FormItem[] | null; removedQuestions?: FormQuestion[] }
  /** Whole guest pages. Games has no switch of its own: its tab shows while a game is on. */
  pages: { gallery: boolean; photoUpload: boolean }
}

export type FormBlockId = 'guests' | 'diet' | 'lodging' | 'carpool' | 'song' | 'message'
export type QuestionType = 'text' | 'yesno' | 'choice'
export interface FormBlock { kind: 'block'; id: FormBlockId; on: boolean }
/**
 * `optionIds` lines up with `options`. A choice answer is stored as the option's id, so renaming an option, or
 * changing the main language, leaves the answers already given where they were.
 * `retired` keeps the text of the options removed since, by id, so the answers given to them stay readable.
 */
export interface FormQuestion { kind: 'question'; id: string; type: QuestionType; label: string; options: string[]; optionIds?: string[]; retired?: Record<string, string>; comingOnly: boolean; tr?: Tr<{ label: string; options: string[] }> }
export type FormItem = FormBlock | FormQuestion

export type Era = string

/** An empty title or years on a built-in era falls back to the translated, birth-year-based default. */
export interface EraDef {
  id: string
  title: string
  years: string
  tr?: Tr<{ title: string }>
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
  game: 'bonk' | 'catch'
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
