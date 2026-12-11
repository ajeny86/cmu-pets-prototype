/* Clue speaks English only (a course project). What arrives in Cyrillic — a voice note heard in Russian ("Сейф зе
   репорт"), a keyboard left in Russian — is read as the closest English: the English words people say in Russian
   letters become those words ("save the report"), the rest is spelled in Latin letters. A message in another script
   (Greek, Chinese…) isn't read as a command or a question; Clue says, in English, that he only understands English. */

/** English words as people write or say them in Russian letters (commands on buddy's pages) */
const SOUNDS: Record<string, string> = {
  the: "зе зэ дзе дзэ де ди зи",
  a: "э эй",
  save: "сейв сейф сэйв сэйф сейвь",
  saved: "сейвд сейфд сэйвд",
  unsave: "ансейв ансейф ансэйв ансэйф",
  unsafe: "",
  report: "репорт рипорт репорд рэпорт",
  reports: "репортс рипортс репортз",
  contact: "контакт контэкт кантакт",
  finder: "файндер файндэр фаиндер файнде",
  owner: "оунер овнер оунэр",
  show: "шоу шо",
  me: "ми",
  sighted: "сайтед сайтид сайтэд сайтет",
  spotted: "спотед споттед спотид",
  found: "фаунд",
  lost: "лост",
  reunited: "реюнайтед риюнайтед реюнайтид",
  all: "ол олл",
  open: "опен оупен оупэн",
  close: "клоуз клоз",
  my: "май",
  pet: "пет пэт",
  cat: "кэт кет",
  dog: "дог",
  not: "нот",
  mine: "майн",
  remove: "ремув римув",
  delete: "делит дилит",
  archive: "архив аркайв",
  it: "ит",
  this: "зис дис",
  that: "зэт зат дэт",
  please: "плиз",
  send: "сенд",
  message: "месседж мессадж меседж месэдж",
  back: "бэк бек",
  go: "гоу го",
  to: "ту",
  home: "хоум",
  search: "сёрч серч сёч",
  help: "хелп",
  yes: "ес йес",
  no: "ноу",
  name: "нейм",
  email: "имейл емейл имэйл",
  is: "из",
  and: "энд",
  her: "хёр хер",
  him: "хим",
  she: "щи ши",
  he: "хи",
  filter: "фильтр филтер",
  map: "мэп мап",
  shop: "шоп",
  next: "некст",
  expand: "экспанд",
  collapse: "колапс коллапс",
  section: "секшн секшен",
}
const WORD = new Map(
  Object.entries(SOUNDS).flatMap(([en, ru]) =>
    ru
      .split(" ")
      .filter(Boolean)
      .map((w) => [w, en] as const)
  )
)

const LETTERS: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "yo",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
}
const latin = (w: string) => [...w].map((c) => LETTERS[c] ?? c).join("")

/** Cyrillic read as the closest English ("Сейф зе репорт." → "Save the report."); other text is left as it is */
export function toEnglish(text: string) {
  if (!/\p{Script=Cyrillic}/u.test(text)) return text
  const out = text.replace(/\p{Script=Cyrillic}+/gu, (w) => {
    const low = w.toLowerCase()
    const en = WORD.get(low) ?? latin(low)
    return w[0] !== low[0] ? en[0].toUpperCase() + en.slice(1) : en
  })
  return out
}

/** Letters outside the Latin alphabet outnumber the Latin ones (after Cyrillic is read as English, so: other scripts) */
export function notEnglish(text: string) {
  const t = toEnglish(text)
  const latinN = t.match(/\p{Script=Latin}/gu)?.length ?? 0
  const other = t.match(/\p{L}/gu)?.length ?? 0
  return other - latinN > latinN
}

export const ENGLISH_ONLY =
  "Sorry, I only understand English — please write to me in English."
