import { WebInflator } from "@denshya/tama"
import { StateOrPlain } from "@denshya/reactive"

import { bemful } from "@/utils/bem"
import { castArray } from "@/utils/common"


declare global {
  namespace JSX {
    interface CustomAttributes {
      /** Applies modifiers and overrides `className` attribute. */
      classMods?: { [K in keyof never]: StateOrPlain<unknown> } | StateOrPlain<unknown>[]
    }
  }
}

const CLASS_MODS_PATCHED = Symbol.for("documaru.classModsPatch")

/** Whether a list-item descriptor contains a `classMods` prop anywhere below it. */
function hasClassMods(value: unknown): boolean {
  if (value == null) return false
  if (Array.isArray(value)) return value.some(hasClassMods)
  if (typeof value !== "object") return false

  const jsx = value as { props?: Record<string, unknown> }
  if (jsx.props == null) return false
  if (jsx.props.classMods != null) return true
  return hasClassMods(jsx.props.children)
}

/**
 * Tama 0.9 clones same-shaped list rows from an inert archetype. That clone
 * copies the first row's class but never runs its custom attributes, so every
 * row after the first inherits the first `classMods` result. Inflate rows with
 * `classMods` from scratch instead.
 */
function preserveClassModsOnClones() {
  const prototype = WebInflator.prototype as any
  if (prototype[CLASS_MODS_PATCHED]) return
  // Newer Tama versions changed the list-item signature and handle this path.
  if (prototype.inflateListItem.length >= 3) return

  const inflateListItem = prototype.inflateListItem
  prototype.inflateListItem = function (item: unknown, archetypes: unknown) {
    if (hasClassMods(item)) {
      const node = this.inflateUncached(item)
      return node == null ? null : { node, descriptor: item }
    }
    return inflateListItem.call(this, item, archetypes)
  }
  prototype[CLASS_MODS_PATCHED] = true
}

function applyCustomAttributes(inflator: WebInflator) {
  preserveClassModsOnClones()

  inflator.jsxAttributes.set("classMods", context => {
    if (context.value == null) return

    context.bind("className", bemful(context.props.className as never, ...castArray(context.value)))
  })
}

export default applyCustomAttributes
