import type { MetadataRoute } from "next"

import { publicOrigin } from "@/lib/lost-pets/origin"

/* /robots.txt — every crawler and AI assistant (GPTBot, ChatGPT-User, OAI-SearchBot, ClaudeBot…) may read the public
   reports, their photos and the read-only API. Personal pages hold nothing on the server (the app keeps them on the
   device), so they are left out of search. */
export default function robots(): MetadataRoute.Robots {
  const o = publicOrigin()
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/profile", "/settings", "/signin", "/signup", "/shop/cart", "/lost-found/lost/", "/lost-found/found/"],
      },
    ],
    sitemap: `${o}/sitemap.xml`,
  }
}
