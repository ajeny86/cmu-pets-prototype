/* What the microphone hears, written as people type it: numbers as digits ("twenty five" → "25",
   "nine one two three" → "9123", "two point five" → "2.5") and an email said aloud as an email
   ("one at one dot com" → "1@1.com"). English only, as Clue. Used on every voice engine's text (lib/ai/speech.ts). */

const UNITS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
}
const TEENS: Record<string, number> = {
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
}
const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
}
const SCALES: Record<string, number> = { thousand: 1_000, million: 1_000_000 }

const isNum = (w: string) => {
  const x = w.toLowerCase()
  return x in UNITS || x in TEENS || x in TENS || x === "hundred" || x in SCALES
}

/** "one" on its own stays a word after these ("the white one", "which one", "no one") */
const ONE_STAYS =
  /^(?:the|a|this|that|which|each|every|any|no|another|other|last|only|same|little|big|small|young|old|new|right|wrong|white|black|brown|grey|gray|ginger|orange|cream|golden|tabby|spotted|striped)$/i

/** Number words in a row → the numbers they say, as text: ["twenty","five"] → ["25"]; ["nine","one"] → ["9","1"] */
function readNumber(words: string[]): string[] {
  const out: string[] = []
  let total = 0
  let current = 0
  let prev: "unit" | "teen" | "tens" | "hundred" | "scale" | null = null
  const flush = () => {
    if (prev !== null) out.push(String(total + current))
    total = 0
    current = 0
    prev = null
  }
  for (const raw of words) {
    const w = raw.toLowerCase()
    if (w in UNITS || w in TEENS) {
      const v = UNITS[w] ?? TEENS[w]
      const joins =
        prev === null ||
        prev === "hundred" ||
        prev === "scale" ||
        (prev === "tens" && w in UNITS)
      if (!joins) flush()
      current += v
      prev = w in UNITS ? "unit" : "teen"
    } else if (w in TENS) {
      if (!(prev === null || prev === "hundred" || prev === "scale")) flush()
      current += TENS[w]
      prev = "tens"
    } else if (w === "hundred") {
      current = (prev === null ? 1 : current) * 100
      prev = "hundred"
    } else if (w in SCALES) {
      total += (prev === null ? 1 : current) * SCALES[w]
      current = 0
      prev = "scale"
    }
  }
  flush()
  return out
}

/** Digits said one by one make one number: ["9","1","2"] → "912"; other numbers keep a space between them */
const joinNumbers = (nums: string[]) =>
  nums.reduce(
    (acc, n, i) =>
      acc + (i && !(n.length === 1 && nums[i - 1].length === 1) ? " " : "") + n,
    ""
  )

/** A part of an email said aloud: "one" → "1", "maria dot silva" → "maria.silva" */
const emailPart = (s: string) =>
  s
    .replace(/\s+dot\s+/gi, ".")
    .replace(/\s+(?:underscore)\s+/gi, "_")
    .replace(/\s+(?:dash|hyphen)\s+/gi, "-")
    .split(/(\.|_|-)/)
    .map((p) =>
      /^(?:\.|_|-)$/.test(p)
        ? p
        : p.split(/\s+/).every(isNum)
          ? joinNumbers(readNumber(p.split(/\s+/)))
          : p
    )
    .join("")
    .replace(/\s+/g, "")
    .toLowerCase()

const TLD =
  "com|net|org|pt|io|co|uk|de|fr|es|it|br|ru|eu|edu|gov|info|me|app|dev"
/** "one at one dot com", "maria dot silva at gmail dot com", "1 at 1.com" */
const EMAIL = new RegExp(
  String.raw`\b([a-z0-9]+(?:(?:\s+dot\s+|\.)[a-z0-9]+)*)\s+at\s+([a-z0-9]+(?:(?:\s+dot\s+|\.)[a-z0-9]+)*(?:\s+dot\s+|\.)(?:${TLD}))\b`,
  "gi"
)

export function spokenToWritten(text: string) {
  // an email said aloud
  let t = text.replace(
    EMAIL,
    (_, user: string, host: string) => `${emailPart(user)}@${emailPart(host)}`
  )
  // a decimal: "two point five" → "2.5"
  t = t.replace(
    /\b((?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[\s-]+(?:one|two|three|four|five|six|seven|eight|nine))?)\s+point\s+((?:zero|one|two|three|four|five|six|seven|eight|nine)(?:\s+(?:zero|one|two|three|four|five|six|seven|eight|nine))*)\b/gi,
    (_, a: string, b: string) =>
      `${joinNumbers(readNumber(a.split(/[\s-]+/)))}.${b
        .trim()
        .split(/\s+/)
        .map((w) => UNITS[w.toLowerCase()])
        .join("")}`
  )
  // numbers in words: runs of number words (with "and" after hundred / thousand, and hyphens: "twenty-one")
  const tokens = t.split(/(\s+)/)
  const out: string[] = []
  for (let i = 0; i < tokens.length;) {
    const parts = tokens[i].split("-")
    const tail =
      parts.length > 1 ? "" : (tokens[i].match(/[.,!?;:]+$/)?.[0] ?? "")
    const bare = tail ? tokens[i].slice(0, -tail.length) : tokens[i]
    if (!bare || !bare.split("-").every(isNum)) {
      out.push(tokens[i])
      i++
      continue
    }
    // collect the run
    const words: string[] = [...bare.split("-")]
    let end = tail
    let j = i + 1
    while (!end && j + 1 < tokens.length) {
      const next = tokens[j + 1]
      const nTail = next.match(/[.,!?;:]+$/)?.[0] ?? ""
      const nBare = nTail ? next.slice(0, -nTail.length) : next
      const last = words[words.length - 1].toLowerCase()
      if (
        nBare.toLowerCase() === "and" &&
        (last === "hundred" || last in SCALES) &&
        j + 3 < tokens.length
      ) {
        const after = tokens[j + 3].replace(/[.,!?;:]+$/, "")
        if (after && after.split("-").every(isNum)) {
          j += 2
          continue
        }
      }
      if (!nBare || !nBare.split("-").every(isNum)) break
      words.push(...nBare.split("-"))
      end = nTail
      j += 2
    }
    const before =
      out
        .filter((x) => x.trim())
        .pop()
        ?.replace(/[^a-z]/gi, "") ?? ""
    if (
      words.length === 1 &&
      words[0].toLowerCase() === "one" &&
      ONE_STAYS.test(before)
    ) {
      out.push(tokens[i])
      i++
      continue
    }
    out.push(joinNumbers(readNumber(words)) + end)
    i = j
  }
  return out.join("")
}
