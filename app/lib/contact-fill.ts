/* Clue and the "Contact the finder" form on a match page: he reads what the form holds, asks for the name and email
   it still needs (both are required) and writes what the person tells him into it. */

export const CONTACT_FILL = "buddy:contact-fill"

export type ContactDetails = { name: string; email: string; message: string }

/** The message Clue writes in when the field is empty (it's required too, and the person can change it) */
export const CONTACT_MESSAGE =
  "Hi! I think this could be my missing pet. Could you please tell me more about the animal?"
export type ContactNeed = "name" | "email"

export const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** What the open message form holds now, or null when the page has none */
export function contactForm(): ContactDetails | null {
  const f = document.getElementById("contact")
  if (!f) return null
  const val = (auto: string) =>
    f
      .querySelector<HTMLInputElement>(`input[autocomplete="${auto}"]`)
      ?.value.trim() ?? ""
  return {
    name: val("name"),
    email: val("email"),
    message: f.querySelector("textarea")?.value.trim() ?? "",
  }
}

/** The required details still missing from these */
export const contactNeeds = (
  d: Pick<ContactDetails, "name" | "email">
): ContactNeed[] => [
  ...(d.name ? [] : (["name"] as const)),
  ...(EMAIL_OK.test(d.email) ? [] : (["email"] as const)),
]

/** Opens the form (unfolds it) and writes the given details into it */
export function fillContact(d: Partial<ContactDetails>) {
  window.dispatchEvent(
    new CustomEvent<Partial<ContactDetails>>(CONTACT_FILL, { detail: d })
  )
}

const EMAIL_IN = /[^\s@,;<>()]+@[^\s@,;<>()]+\.[a-z]{2,}/i
const FILLER =
  /\b(my|name|names|email|e-mail|mail|address|is|it's|its|i'm|im|i am|call me|this is|and|here|you can|reach me at|at|sure|ok|okay|yes|it|change|set|make|to|instead|please)\b|[:,.;!—–-]/gi

const NOT_A_NAME =
  /\b(not|no|nope|don[’']?t|isn[’']?t|pet|cat|kitten|dog|puppy|animal|report|finder|save|remove|delete|archive|hide|cancel|stop|thanks|thank|hello|hi|help|what|why|how|where|when|who|please|dot|com|add|put|write|fill|type|enter|update|show|poster|posters|post|make|open|see|look|looking|find|search|give|want|need|print)\b/i

/** An email said aloud or typed the way it is spoken: "van at van dot com", "john dot smith at gmail dot co dot uk" */
const SPOKEN_EMAIL =
  /([\p{L}\d_%+-]+(?:\s+dot\s+[\p{L}\d_%+-]+)*)\s+at\s+([\p{L}\d-]+(?:\s+dot\s+[\p{L}\d-]+)+)/iu
const spokenEmail = (text: string) =>
  text.replace(SPOKEN_EMAIL, (_, user: string, host: string) =>
    `${user}@${host}`.replace(/\s+dot\s+/gi, ".").toLowerCase()
  )
/** Says it is about the email ("my e-mail …"): then what is left is never a name */
const ABOUT_EMAIL = /\b(e-?mail|mail|address)\b/i

/** A name said as one: "my name is Marina, …", "call me Alex and …", "I'm Sasha." — found on its own, so a name and an
    email in one message keep the name even when the email can't be made out ("my email is @van.com") */
const NAME_SAID =
  /\b(?:(?:my )?name(?:'s| is|:)|call me)\s+([\p{L}][\p{L}'’-]*(?:\s+[\p{L}][\p{L}'’-]*){0,2}?)(?=\s*(?:[,.;!?]|$|\band\b|\bmy\b))|\b(?:i'?m|i am)\s+([\p{L}][\p{L}'’-]*(?:\s+[\p{L}][\p{L}'’-]*)?)(?=\s*(?:[,.;!?]|$|\band\b))/iu
const nameSaid = (text: string) => {
  const m = text.match(NAME_SAID)
  const n = (m?.[1] ?? m?.[2])?.trim()
  return n && !NOT_A_NAME.test(n) && !FILLER_WORD.test(n) ? n.replace(/\b\p{Ll}/gu, (c) => c.toUpperCase()) : undefined
}
const FILLER_WORD = /^(is|it|the|a|an|here|sure|ok|okay|yes|not|looking|lost|from)\b/i

/** A name and/or an email in what the person wrote back ("Alex Demo, alex@example.com", "my email is a@b.co", and
    spoken: "my e-mail is van at van dot com") */
export function detailsIn(said: string): Partial<ContactDetails> {
  const text = spokenEmail(said)
  const email = text.match(EMAIL_IN)?.[0]
  const rest = text
    .replace(EMAIL_IN, " ")
    .replace(FILLER, " ")
    .replace(/\s+/g, " ")
    .trim()
  // a name: one to four words of letters ("Alex", "Mary-Jane O'Neil") — not a request or an answer ("not my pet",
  // "no", "save it", "the cat")
  const name =
    nameSaid(text) ??
    (/^[\p{L}][\p{L}'’-]*( [\p{L}][\p{L}'’-]*){0,3}$/u.test(rest) &&
    !NOT_A_NAME.test(rest) &&
    !(ABOUT_EMAIL.test(said) && !/\bname\b/i.test(said))
      ? rest.replace(/\b\p{Ll}/gu, (c) => c.toUpperCase())
      : undefined)
  return { ...(name ? { name } : {}), ...(email ? { email } : {}) }
}

/** Clue's words for what is still needed ("your name and email address") */
export const needWords = (need: ContactNeed[]) =>
  need
    .map((n) => (n === "name" ? "your name" : "your email address"))
    .join(" and ")

/** A phone number in a message ("my phone is +351 912 345 678", "900 000 000"): 7 to 15 digits */
const PHONE_IN = /\+?\d[\d\s().-]{5,}\d/
/** The town someone says they live in ("I live in Porto", "city: Lisbon", "my town is Cascais") */
const CITY_IN =
  /\b(?:city|town|i live in|i[’']?m in|i am in|living in|based in)\s*(?:is\s*)?[:-]?\s*([\p{L}][\p{L}'’ -]{1,40}?)\s*(?=[,.;!]|$|\band\b)/iu

/** What someone tells Clue for a page's form: their name, email, phone and town. The phone and the town come out
    first, so what is left can be read as a name ("I live in Porto" is never a name) */
export function formDetailsIn(said: string): Partial<ContactDetails> & {
  phone?: string
  city?: string
} {
  const phoneMatch = said.match(PHONE_IN)?.[0]
  const digits = phoneMatch?.replace(/\D/g, "") ?? ""
  const phone =
    phoneMatch && digits.length >= 7 && digits.length <= 15
      ? phoneMatch.trim().replace(/\s+/g, " ")
      : undefined
  const cityMatch = said.match(CITY_IN)
  const city = cityMatch?.[1]
    ?.trim()
    .replace(/\b\p{Ll}/gu, (c) => c.toUpperCase())
  let rest = said
  if (phone && phoneMatch)
    rest = rest
      .replace(phoneMatch, " ")
      .replace(/\b(phone|number|tel|mobile)\b/gi, " ")
  if (cityMatch) rest = rest.replace(cityMatch[0], " ")
  return {
    ...detailsIn(rest),
    ...(phone ? { phone } : {}),
    ...(city ? { city } : {}),
  }
}

/** Words that may come before the request ("and I also want to…", "could you please…") */
const LEAD = new Set(
  "and also oh ok okay please can could would will you i i'd i’d id want wanna like love to just really too so then now maybe we need if it be great".split(
    " "
  )
)
/** What asks for something to go into the message: [first word, the request it is] */
const VERBS: Record<string, "ask" | "say"> = {
  ask: "ask",
  know: "ask",
  find: "ask",
  add: "say",
  tell: "say",
  write: "say",
  say: "say",
  mention: "say",
  include: "say",
  put: "say",
  let: "say",
}
const WHOM =
  /^(?:(?:in|to|into|on|for|from|with)\s+)?(?:the\s+)?(?:message|manager|text|letter|finder|reporter|person|owner|people|them|him|her)\b\s*/i
const QUESTION_WORD = /^(how|what|where|when|why|who|is|are|was|were|does|do|did|can|could|has|have|will|would|should)\b/i
const AUX = /^(is|are|was|were|does|do|did|can|could|has|have|will|would|should|much|many|long|old|often)\b/i

/** "Also I want to ask how my dog is" / "add that I can come today" / "is she healthy? ask them", with the contact form
    open: the sentence to add to the message, in the owner's words — a question when they ask one. Null when the
    message isn't about what to write. */
export function toMessage(said: string): string | null {
  const text = said.trim().replace(/[.!?]+$/, "").trim()
  // "Is she healthy? Ask them." — the question first
  const tail = text.match(/^(.+?)[\s,.;:!?—–-]+(?:please\s+)?(?:ask|tell)\s+(?:(?:the\s+)?(?:finder|reporter|person|owner)|them|him|her)(?:\s+please)?$/i)
  // "I have a question: how is he? How is my dog?" — questions about the animal are for the finder
  const asked = animalQuestions(text)
  if (asked) return asked
  let verb: "ask" | "say" | null = null
  let rest = ""
  if (tail && QUESTION_WORD.test(tail[1].trim())) {
    verb = "ask"
    rest = tail[1].trim().replace(/[?]+$/, "")
  } else {
    const words = text.split(/\s+/)
    for (let i = 0; i < Math.min(words.length, 9); i++) {
      const w = words[i].toLowerCase().replace(/[,;:]+$/, "")
      if (VERBS[w]) {
        verb = VERBS[w]
        rest = words.slice(i + 1).join(" ")
        // "find out if…", "know how she is" — never "find a vet" or "know more about this report"
        if (w === "find" && !/^out\b/i.test(rest)) return null
        if (w === "find") rest = rest.replace(/^out\b\s*/i, "")
        if ((w === "find" || w === "know") && !/^(?:if|whether|how|what|where|when|why|who|about)\b/i.test(rest)) return null
        if (w === "let") {
          if (!/^(?:them|him|her|the finder|the reporter)\s+know\b/i.test(rest)) return null
          rest = rest.replace(/^(?:them|him|her|the finder|the reporter)\s+know\b\s*/i, "")
        }
        break
      }
      if (!LEAD.has(w)) return null
    }
  }
  if (!verb) return null
  for (let k = 0; k < 3; k++)
    rest = rest
      .replace(/^[\s:,;—–"“”'‘’-]+/, "")
      .replace(WHOM, "")
      .replace(/^(?:a\s+)?(?:question|line|note|sentence|words?)\b\s*/i, (q) => {
        if (/question/i.test(q)) verb = "ask"
        return ""
      })
      .replace(/^(?:also|too|please|this|it)\b\s*/i, "")
      .replace(/^that\b\s*/i, "")
  rest = rest
    .replace(/\s+(?:too|as well|please|(?:in|to|into) the (?:message|text|letter))$/i, "")
    .replace(/[\s"“”'’?.!]+$/, "")
    .trim()
  if (!rest || /^(?:to\s+)?(?:the\s+)?(?:finder|reporter|person|them|him|her)$/i.test(rest)) return null
  // the finder doesn't know it's theirs yet: "my dog" reads "the dog"
  rest = rest.replace(/\b(?:my|our)\s+(dog|cat|pet|puppy|kitten|animal|bird|rabbit)\b/gi, "the $1")
  let line = rest
  let question = verb === "ask" || QUESTION_WORD.test(rest)
  if (verb === "ask") {
    const about = rest.match(/^about\s+(.+)$/i)
    const iff = rest.match(/^(?:if|whether)\s+(.+)$/i)
    const howIs = rest.match(/^how\s+(.+?)\s+(is|are)$/i)
    const wh = rest.match(/^(what|where|when|why|who|how)\s+(\S+)/i)
    if (about) line = `Could you tell me about ${about[1]}`
    else if (iff) line = `Could you tell me if ${iff[1]}`
    else if (howIs) line = `How ${howIs[2]} ${howIs[1]}`
    else if (wh && !AUX.test(wh[2]) && !/^how$/i.test(wh[1])) line = `Could you tell me ${rest}`
    else if (!QUESTION_WORD.test(rest)) line = `Could you tell me about ${rest}`
    question = true
  }
  // "how is the dog" → "How is the dog doing"
  const how = line.match(/^how (is|are) (.+)$/i)
  if (how && !/\b(doing|feeling)\b/i.test(how[2])) line = `How ${how[1]} ${how[2]} doing`
  line = line.charAt(0).toUpperCase() + line.slice(1)
  return `${line}${question ? "?" : "."}`
}

/** Him, her, the dog: what a question to the finder is about */
const ANIMAL_REF = /\b(he|she|it|him|her|his|its|dog|cat|pet|puppy|kitten|animal|bird|rabbit)\b/i
/** …and what makes it a question to Clue instead (how do I, can you, the nearest vet, this report) */
const TO_CLUE = /\b(i|me|you|vet|vets|clinic|report|app|page|search|clue)\b/i

/** "I have a question: How is he? How is my dog?" — the questions about the animal, ready for the message (the same
    one asked twice, about "he" and "my dog", once). Null when there are none. */
export function animalQuestions(text: string): string | null {
  const body = text
    .trim()
    .replace(/^(?:(?:and|also|ok|okay|so)\s+)*(?:i\s+(?:have|got|’ve got|'ve got)\s+|i\s+(?:also\s+)?have\s+)?(?:one more|another|a)?\s*question(?:s)?\s*(?:for (?:the )?(?:finder|reporter|them|him|her))?\s*[:,—–-]?\s*/i, "")
  if (body === text.trim() && !/[?]/.test(text) && !QUESTION_WORD.test(text.trim())) return null
  const parts = body
    .split(/(?<=[?.!])\s+/)
    .map((p) => p.trim().replace(/[?.!]+$/, "").trim())
    // "is this my dog?" asks Clue whether it is theirs — not a question for the finder
    .filter((p) => p && !/\b(?:this|that|it)\s+(?:\w+\s+)?(?:my|our)\b/i.test(p))
    .filter((p) => p && QUESTION_WORD.test(p) && ANIMAL_REF.test(p) && !TO_CLUE.test(p.replace(/\b(?:my|our)\s+(?=dog|cat|pet|puppy|kitten|animal|bird|rabbit)/gi, "")))
  if (!parts.length) return null
  // the same question about "he" and about "the dog": the one that names the animal stays
  const seen = new Map<string, number>()
  const lines: string[] = []
  for (const p of parts) {
    let line = p.replace(/\b(?:my|our)\s+(dog|cat|pet|puppy|kitten|animal|bird|rabbit)\b/gi, "the $1")
    const how = line.match(/^how (is|are) (.+)$/i)
    if (how && !/\b(doing|feeling)\b/i.test(how[2])) line = `How ${how[1]} ${how[2]} doing`
    line = line.charAt(0).toUpperCase() + line.slice(1)
    const key = line.toLowerCase().replace(/\b(he|she|it|the (?:dog|cat|pet|puppy|kitten|animal|bird|rabbit))\b/g, "x")
    const at = seen.get(key)
    if (at != null) {
      if (/\bthe (?:dog|cat|pet|puppy|kitten|animal|bird|rabbit)\b/i.test(line)) lines[at] = `${line}?`
      continue
    }
    seen.set(key, lines.length)
    lines.push(`${line}?`)
  }
  return lines.join(" ")
}
