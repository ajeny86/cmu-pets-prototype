import { redirect } from "next/navigation"

/* Old address: the search now lives at /lost-found/lost/matches. */
export default function Page() {
  redirect("/lost-found/lost/matches")
}
