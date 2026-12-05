import "./Sidebar.scss"

import { StateBoolean } from "@denshya/reactive"
import { NavNode, tree } from "virtual:documaru"

import { currentRoute } from "@/app/navigation/navigation"
import { href } from "@/app/router/file-router"
import Icon from "@/ui/Icon/Icon"

/** Pages of the docs folder. Top-level folders are sections, deeper ones collapse. */
function Sidebar() {
  const pages = tree.filter(node => node.children == null)
  const sections = tree.filter(node => node.children != null)

  return (
    <nav className="sidebar" aria-label="Documentation">
      {pages.length > 0 ? <Items nodes={pages} /> : null}
      {sections.map(section => {
        const overview = section.children!.find(node => node.overview)
        const items = section.children!.filter(node => node.overview !== true)

        return (
          <section className="sidebar__section">
            <h2 className="sidebar__heading">
              {overview?.route ? <a href={href(overview.route)}>{section.label}</a> : section.label}
            </h2>
            <LimitedItems nodes={items} limit={section.limit} />
          </section>
        )
      })}
    </nav>
  )
}

export default Sidebar


function Items(props: { nodes: NavNode[] }) {
  return (
    <ul className="sidebar__list">
      {props.nodes.map(node => (
        <li>
          {node.children != null ? <Group node={node} /> : (
            <a className={currentRoute.to(route => route === node.route ? "sidebar__link sidebar__link--active" : "sidebar__link")} href={href(node.route!)}>{node.label}</a>
          )}
        </li>
      ))}
    </ul>
  )
}

function LimitedItems(props: { nodes: NavNode[], limit?: number }) {
  const limit = props.limit
  if (limit == null || props.nodes.length <= limit) return <Items nodes={props.nodes} />

  const visible = props.nodes.slice(0, limit)
  const hidden = props.nodes.slice(limit)
  const expanded = new StateBoolean(hidden.some(node => routesOf(node).includes(currentRoute.current)))
  // Separate from `expanded`: Tama 0.9 marks a `mounted` observable with `valid`, and any
  // other prop bound to the same observable would then be treated as a mount guard.
  const hiddenMounted = expanded.to(value => value)
  currentRoute.subscribe(route => hidden.some(node => routesOf(node).includes(route)) && expanded.set(true))

  return (
    <>
      <Items nodes={visible} />
      <div className="sidebar__list-group" mounted={hiddenMounted}>
        <Items nodes={hidden} />
      </div>
      <button className="sidebar__more" type="button" aria-expanded={expanded} on={{ click: () => expanded.toggle() }}>
        {expanded.to(value => value ? "Less" : `More (+${hidden.length})`)}
      </button>
    </>
  )
}

function Group(props: { node: NavNode }) {
  const routes = routesOf(props.node)
  const expanded = new StateBoolean(routes.includes(currentRoute.current))
  // Opening a page reveals where it is, but never collapses what the reader opened.
  currentRoute.subscribe(route => routes.includes(route) && expanded.set(true))

  return (
    <div className="sidebar__group" classMods={{ expanded }}>
      <button className="sidebar__toggle" type="button" on={{ click: () => expanded.toggle() }}>
        <span>{props.node.label}</span>
        <Icon name="chevron-right" />
      </button>
      <div className="sidebar__nested">
        <Items nodes={props.node.children!} />
      </div>
    </div>
  )
}

function routesOf(node: NavNode): string[] {
  if (node.children == null) return node.route ? [node.route] : []
  return node.children.flatMap(routesOf)
}
