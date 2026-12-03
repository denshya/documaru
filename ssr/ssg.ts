import * as path from "path"

import { injectDOMPolyfill } from "./dom"



if (globalThis.URLPattern == null) {
  await import("urlpattern-polyfill")
}

injectDOMPolyfill(globalThis)


const buildPath = (...segments: string[]) => path.resolve(import.meta.dirname, "../build/", ...segments)

interface ChunkMeta {
  fileName: string
  imports: string[]
  dynamicImports: string[]
  assets: string[]
}

interface BundleMap {
  entries: Record<string, ChunkMeta>
  modules: Record<string, ChunkMeta>
  chunks: Record<string, ChunkMeta>
}

const bundle = await import("../build/bundle.json.map", { with: { type: "json" } }) as BundleMap
const { entries, modules, chunks } = bundle
const { component, inflator } = await import("../build/" + entries.essential.fileName)

const { WebJSXSerializerAsync } = await import("@denshya/tama")

/** Tama 0.9 serializes `mounted` as an attribute; the SSG must omit hidden elements instead. */
class SiteSerializer extends WebJSXSerializerAsync {
  override async asyncJsxToString(jsx: any): Promise<string> {
    const mounted = jsx.props?.mounted
    if (mounted == null) return super.asyncJsxToString(jsx)

    const value = typeof mounted.get === "function" ? mounted.get() : mounted.valueOf?.() ?? mounted
    const visible = typeof mounted.valid === "function" ? mounted.valid(value) : Boolean(value)
    if (!visible) return ""

    const props = { ...jsx.props }
    delete props.mounted
    return super.asyncJsxToString({ ...jsx, props })
  }
}

const jsxSerializer = new SiteSerializer
jsxSerializer.inherit(inflator)

const { default: templateHTML } = await import("../build/index.html?raw")

const { routes, site } = await import("../build/" + entries.routes.fileName)

/** `/learn/deep` is written to `learn/deep`, the home page to `index`. */
const outputName = (route: string) => route.slice(1) || "index"

// Markdown sources stay available next to the pages, e.g. `/learn/deep.md`.
routes.forEach(route => {
  Bun.write(Bun.file(buildPath(outputName(route.page.route) + ".md")), Bun.file(route.filePath.slice(1)))
})

/**
 * CSS files reachable from a chunk through its static imports.
 * Dependencies come first so a page stylesheet wins over shared component styles.
 */
function cssAssetsOf(chunk: ChunkMeta | undefined): string[] {
  const visitedChunks = new Set<string>()
  const visitedAssets = new Set<string>()
  const assets: string[] = []

  function visit(fileName: string): void {
    if (visitedChunks.has(fileName)) return
    visitedChunks.add(fileName)

    const current = chunks[fileName]
    if (current == null) return

    for (const imported of current.imports) visit(imported)
    for (const asset of current.assets) {
      if (visitedAssets.has(asset)) continue
      visitedAssets.add(asset)
      assets.push(asset)
    }
  }

  if (chunk != null) visit(chunk.fileName)
  return assets
}

const styleCache = new Map<string, Promise<string>>()
function inlineStyle(asset: string): Promise<string> {
  let style = styleCache.get(asset)
  if (style == null) {
    style = import("../build/" + asset + "?raw").then(module => `<style>${module.default}</style>`)
    styleCache.set(asset, style)
  }
  return style
}

const globalCss = [...new Set([
  ...cssAssetsOf(entries.essential),
  ...cssAssetsOf(entries.index),
])]
const globalCssSet = new Set(globalCss)
const globalStyles = await Promise.all(globalCss.map(inlineStyle))

for await (const route of routes) {
  const preloads = [
    modules[route.filePath].fileName,
    ...entries.index.imports,
    ...modules[route.filePath].imports ?? []
  ].map(importPath => `<link rel="preload" as="script" crossorigin href="${site.base}${importPath}">`)

  const pageCss = cssAssetsOf(modules[route.filePath]).filter(asset => !globalCssSet.has(asset))
  const pageStyles = await Promise.all(pageCss.map(inlineStyle))
  const inlinedCss = [...globalCss, ...pageCss]

  window.location.pathname = route.path
  window.dispatchEvent(new PopStateEvent("popstate"))

  const appString = await jsxSerializer.asyncComponentToString(component)
  let html = templateHTML
    .replace(/<title>[\s\S]*?<\/title>/, () => metaTags(route.page))
    .replace("<!--head-->", () => [...preloads, ...globalStyles, ...pageStyles].join("\n"))
    .replace("<!--element-->", () => appString)

  for (const asset of inlinedCss) {
    const href = escapeRegExp(site.base + asset)
    html = html.replace(new RegExp(`<link(?=[^>]*\\brel="stylesheet")(?=[^>]*\\bhref="${href}")[^>]*>`, "g"), "")
  }

  await Bun.write(Bun.file(buildPath(outputName(route.page.route) + ".html")), html)
}


function metaTags(page: { route: string, title: string, description: string }) {
  const isHome = page.route === "/"
  const title = isHome
    ? (site.description ? `${site.title} - ${site.description}` : site.title)
    : `${page.title} · ${site.title}`
  const description = page.description || site.description

  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta property="og:title" content="${escapeHtml(isHome ? site.title : page.title)}">`,
    `<meta property="og:site_name" content="${escapeHtml(site.title)}">`,
    `<meta property="og:type" content="${isHome ? "website" : "article"}">`,
    `<meta name="twitter:card" content="summary">`,
  ]
  if (description) {
    tags.push(`<meta name="description" content="${escapeHtml(description)}">`)
    tags.push(`<meta property="og:description" content="${escapeHtml(description)}">`)
  }
  if (page.route === "/404") tags.push(`<meta name="robots" content="noindex">`)

  return tags.join("\n    ")
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}
