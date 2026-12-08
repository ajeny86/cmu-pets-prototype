// Lets `node --test` run the app's TypeScript as is: resolves the "@/…" path alias (tsconfig "paths")
// and extensionless imports. Node strips the types itself (Node ≥ 23). No build step, no extra packages.
import { registerHooks } from "node:module"
import { existsSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import path from "node:path"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const find = (base) => [".ts", ".js", "/index.ts", "/index.js", ""].map((e) => base + e).find((f) => existsSync(f) && !f.endsWith("/"))

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      const f = find(path.join(root, specifier.slice(2)))
      if (f) return next(pathToFileURL(f).href, context)
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:") && !path.extname(specifier)) {
      const f = find(path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier))
      if (f) return next(pathToFileURL(f).href, context)
    }
    return next(specifier, context)
  },
})
