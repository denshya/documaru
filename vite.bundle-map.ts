import { Plugin } from "vite"

interface ChunkMeta {
  fileName: string
  imports: string[]
  dynamicImports: string[]
  assets: string[]
}

interface AssetMeta {
  fileName: string
  imports: string[]
}

interface BundleMap {
  entries: Record<string, ChunkMeta>
  modules: Record<string, ChunkMeta>
  /** Every chunk by file name, including shared chunks without a facade module. */
  chunks: Record<string, ChunkMeta>
  assets: Record<string, AssetMeta>
}

function generateBundleMap(): Plugin {
  const source: BundleMap = {
    entries: {},
    modules: {},
    chunks: {},
    assets: {}
  }

  return {
    name: "BundleMap",
    generateBundle(options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type === "chunk") {
          const chunkMeta: ChunkMeta = {
            fileName: output.fileName,
            imports: output.imports,
            dynamicImports: output.dynamicImports,
            assets: [...output.viteMetadata.importedCss]
          }
          source.chunks[output.fileName] = chunkMeta
          if (output.isEntry === false) {
            const moduleId = output.facadeModuleId?.replace(import.meta.dirname, "") ?? "other"
            source.modules[moduleId] = chunkMeta
          } else {
            source.entries[output.name] = chunkMeta
          }
        }

        if (output.type === "asset" && !output.fileName.endsWith(".map")) {
          const chunkMeta: AssetMeta = {
            fileName: output.fileName,
            imports: output.names,
          }
          source.assets[output.fileName] = chunkMeta
        }
      }
      this.emitFile({
        type: "asset",
        fileName: "bundle.json.map",
        source: JSON.stringify(source)
      })
    },
  }
}

export default generateBundleMap
