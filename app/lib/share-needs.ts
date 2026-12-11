/* Why can't I make a post or a poster? The sharing form on the search page says what it still needs (the contact's
   name, a phone or an email, the pet's photo) here, and Clue answers from that instead of guessing (`npm test`). */

export type ShareNeed = "name" | "contact" | "photo"

/** what the form on the page still needs; null while it isn't on the page */
let needs: ShareNeed[] | null = null
export const setShareNeeds = (n: ShareNeed[] | null) => {
  needs = n
}
export const shareNeeds = () => needs

/** Clue asks the form to open (and come into view): the search page listens */
export const SHARE_OPEN_EVENT = "buddy:share-open"

// "why can't I post for social media?", "the poster doesn't work", "how do I make a poster?"
const ABOUT = /\b(post|posts|poster|posters|flyer|leaflet|social media)\b/i
const TROUBLE =
  /\b(why|how|can.?t|cannot|can not|unable|won.?t|doesn.?t|does not|not work|not able|greyed|grayed|disabled|stuck|nothing happens|missing)\b/i

/** a question about making the post or the poster */
export const asksAboutSharing = (text: string) =>
  ABOUT.test(text) && TROUBLE.test(text)

const LABEL: Record<ShareNeed, string> = {
  name: "your name",
  contact: "a phone number or an email",
  photo: "a photo of your pet",
}

const list = (xs: string[]) =>
  xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`

/** Clue's answer, from what the form still needs (`now`; null: the form isn't on this page) */
export function shareAnswer(now: ShareNeed[] | null): {
  say: string
  mark: string[]
} {
  if (now === null)
    return {
      say: "You can make a post or a printable poster from your lost pet report: open your search and use “Create a post or printable poster”. It needs your name, a phone number or an email, and a photo of your pet.",
      mark: [],
    }
  if (!now.length)
    return {
      say: "Everything’s ready — press “Post for social media” or “Poster for printing” on this page.",
      mark: [],
    }
  const words = now.map((n) => LABEL[n])
  return {
    say: `To make a post or a poster I still need ${list(words)}. I’ve opened the form on this page — fill ${now.length > 1 ? "them" : "it"} in and press the format again.`,
    mark: words,
  }
}
