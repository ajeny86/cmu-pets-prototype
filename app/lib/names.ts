/* A pet's name in a message, however it's written: "Max", "max", "Макс", "Макса" (Russian endings), "Шиппи" for
   "Shippy". Both sides are spelled in plain Latin letters and loosened (x = ks, y = i, double letters once), then
   the name has to start a word, with at most two letters after it for a case ending. */

const CYR: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "i",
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
  ы: "i",
  ь: "",
  э: "e",
  ю: "iu",
  я: "ia",
}

/** A word spelled loosely in Latin letters, so "Max" and "Макс", "Shippy" and "Шиппи" come out the same. */
export function loose(text: string) {
  return text
    .toLowerCase()
    .replace(/[а-яё]/g, (c) => CYR[c] ?? c)
    .replace(/x/g, "ks")
    .replace(/kh/g, "h")
    .replace(/ph/g, "f")
    .replace(/w/g, "v")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/[cq]/g, "k")
    .replace(/y/g, "i")
    .replace(/(\p{L})\1+/gu, "$1")
}

/** Whether the message names this pet (in any of the app's languages and spellings). */
export function mentionsName(message: string, name: string) {
  const n = loose(name.trim())
  if (n.length < 2) return false
  const t = ` ${loose(message)} `
  return new RegExp(
    `[^\\p{L}]${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\p{L}{0,2}(?![\\p{L}])`,
    "u"
  ).test(t)
}

/** Whether two names are the same name, however spelled. */
export const sameName = (a: string, b: string) =>
  loose(a.trim()) === loose(b.trim())
