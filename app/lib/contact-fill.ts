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
  /\b(not|no|nope|don[’']?t|isn[’']?t|pet|cat|kitten|dog|puppy|animal|report|finder|save|remove|delete|archive|hide|cancel|stop|thanks|thank|hello|hi|help|what|why|how|where|when|who|please|dot|com|add|put|write|fill|type|enter|update)\b/i

/** An email said aloud or typed the way it is spoken: "van at van dot com", "john dot smith at gmail dot co dot uk" */
const SPOKEN_EMAIL =
  /([\p{L}\d_%+-]+(?:\s+dot\s+[\p{L}\d_%+-]+)*)\s+at\s+([\p{L}\d-]+(?:\s+dot\s+[\p{L}\d-]+)+)/iu
const spokenEmail = (text: string) =>
  text.replace(SPOKEN_EMAIL, (_, user: string, host: string) =>
    `${user}@${host}`.replace(/\s+dot\s+/gi, ".").toLowerCase()
  )
/** Says it is about the email ("my e-mail …"): then what is left is never a name */
const ABOUT_EMAIL = /\b(e-?mail|mail|address)\b/i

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
    /^[\p{L}][\p{L}'’-]*( [\p{L}][\p{L}'’-]*){0,3}$/u.test(rest) &&
    !NOT_A_NAME.test(rest) &&
    !(ABOUT_EMAIL.test(said) && !/\bname\b/i.test(said))
      ? rest.replace(/\b\p{Ll}/gu, (c) => c.toUpperCase())
      : undefined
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
