import { Plugin, Slot, Style } from "@opencode/plugin/gui"
import type { MountedSession } from "@opencode/plugin/gui"
import { createEffect, createMemo, createSignal, onCleanup } from "solid-js"
import { Rates } from "./contract"
import css from "./gasto.css?inline"

/** How often a window asks main for a fresh quote. Main caches for the same window. */
const REFRESH_MS = 30 * 60 * 1000
/** Fallback poll for the side panel: it appears and hides without a mutation we watch. */
const SCAN_MS = 1500

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const usd = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" })

function readNumber(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined
  if (typeof value === "string") {
    const parsed = Number(value.trim().replace(",", "."))
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback
}

export default Plugin.define({
  setup(ctx) {
    const options = ctx.options as Record<string, unknown>

    const fixedRate = readNumber(options.rate)
    const iof = readNumber(options.iof) ?? 0
    const showUsd = readBoolean(options.showUsd, false)
    const contextTab = readBoolean(options.contextTab, true)

    /** USD → BRL. Undefined until a quote arrives (or forever, with no network). */
    const [rate, setRate] = createSignal<number | undefined>(fixedRate)

    const convert = (value: number) => {
      const current = rate()
      if (current === undefined) return undefined
      return brl.format(value * current * (1 + iof / 100))
    }

    /** The text shown in the header and, inside the context panel, after the USD figure. */
    const label = (value: number) => {
      const text = convert(value) ?? "R$ —"
      return showUsd ? `${text} · ${usd.format(value)}` : text
    }

    const title = (value: number) => {
      const current = rate()
      const quote = current === undefined ? "cotação indisponível" : `US$ 1 = ${brl.format(current)}`
      const extra = iof ? ` (+${iof}% IOF)` : ""
      return `Custo estimado em reais: ${usd.format(value)} · ${quote}${extra}`
    }

    ctx.add(Style, css)

    const Badge = (props: { session: MountedSession }) => {
      const spent = createMemo(() =>
        props.session.id ? props.session.server.data.session.cost(props.session.id) : 0,
      )

      return (
        <span
          data-gasto-brl="header"
          class="gbrl-badge"
          data-pending={rate() === undefined ? "true" : "false"}
          title={title(spent())}
        >
          {label(spent())}
        </span>
      )
    }

    ctx.add(Slot, {
      at: "session.header",
      order: 5,
      render: (input) => <Badge session={input.session} />,
    })

    // Live quote. Without one the badge shows "R$ —" instead of a wrong number.
    if (fixedRate === undefined && ctx.app.platform === "desktop") {
      const client = ctx.main(Rates)
      const load = async () => {
        try {
          const value = await client.usdBrl({ signal: ctx.signal })
          if (Number.isFinite(value) && value > 0) setRate(value)
        } catch {
          // Keep the last good quote; main keeps its own cache across windows.
        }
      }

      void load()
      const timer = setInterval(() => void load(), REFRESH_MS)
      onCleanup(() => clearInterval(timer))
    }

    // The context panel is host-owned: it has no plugin slot. Append the BRL figure
    // beside the USD one, and leave the panel untouched whenever its DOM differs.
    if (!contextTab || typeof document === "undefined") return

    const ROOT = '[data-slot="session-usage-content"]'
    const MARK = "data-gasto-brl-value"

    let frame: number | undefined
    let observer: MutationObserver | undefined

    const currentUsd = () => {
      const session = ctx.sessions.current()
      return session?.id ? session.server.data.session.cost(session.id) : 0
    }

    /** The stat value that shows the USD cost, e.g. `US$ 0,28` in any locale. */
    const isCostValue = (element: HTMLElement) => (element.textContent ?? "").includes("$")

    const sync = () => {
      frame = undefined

      for (const root of Array.from(document.querySelectorAll<HTMLElement>(ROOT))) {
        if (!root.isConnected || root.getClientRects().length === 0) continue

        const target = Array.from(root.querySelectorAll<HTMLElement>("div")).find(
          (element) => element.classList.contains("text-text-strong") && isCostValue(element),
        )

        if (!target) continue

        let marker = target.querySelector<HTMLElement>(`[${MARK}]`)

        if (!marker) {
          marker = document.createElement("span")
          marker.setAttribute(MARK, "")
          marker.className = "gbrl-value"
          target.appendChild(marker)
        }

        const value = currentUsd()
        const text = ` · ${label(value)}`
        if (marker.textContent !== text) marker.textContent = text
        if (marker.getAttribute("title") !== title(value)) marker.setAttribute("title", title(value))
      }
    }

    const schedule = () => {
      if (frame !== undefined) return
      frame = requestAnimationFrame(sync)
    }

    // Only mutations that add, remove or touch the panel matter: message text streams constantly.
    const relevant = (record: MutationRecord) => {
      if (record.type === "attributes") {
        const element = record.target as Node
        return !!element.parentElement?.closest(ROOT)
      }

      for (const node of [...record.addedNodes, ...record.removedNodes]) {
        if (!(node instanceof Element)) continue
        if (node.matches(ROOT) || node.querySelector(ROOT)) return true
      }

      const target = record.target instanceof Element ? record.target : record.target.parentElement
      return !!target?.closest(ROOT)
    }

    const onBody = () => {
      observer = new MutationObserver((records) => {
        if (records.some(relevant)) schedule()
      })
      observer.observe(document.body, { childList: true, subtree: true })
      schedule()
    }

    if (document.body) onBody()
    else document.addEventListener("DOMContentLoaded", onBody, { once: true })

    const timer = setInterval(schedule, SCAN_MS)

    // Re-render the injected text whenever the rate or the session's cost changes.
    createEffect(() => {
      rate()
      currentUsd()
      schedule()
    })

    onCleanup(() => {
      observer?.disconnect()
      clearInterval(timer)
      document.removeEventListener("DOMContentLoaded", onBody)
      if (frame !== undefined) cancelAnimationFrame(frame)
      for (const marker of Array.from(document.querySelectorAll(`[${MARK}]`))) marker.remove()
    })
  },

  main(ctx) {
    let cache: { value: number; at: number } | undefined

    const fetchRate = async () => {
      const response = await fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL", {
        signal: AbortSignal.timeout(8000),
      })

      if (!response.ok) throw new Error(`quote request failed with ${response.status}`)

      const json = (await response.json()) as { USDBRL?: { bid?: string } }
      const value = Number(json?.USDBRL?.bid)

      if (!Number.isFinite(value) || value <= 0) throw new Error("quote response has no usable bid")

      cache = { value, at: Date.now() }
      return value
    }

    ctx.provide(Rates, {
      async usdBrl() {
        if (cache && Date.now() - cache.at < REFRESH_MS) return cache.value

        try {
          return await fetchRate()
        } catch (error) {
          // A stale quote beats no quote: the panel keeps a usable figure while offline.
          if (cache) {
            ctx.log.write("warn", "gasto-brl: quote failed, using cached rate", { error: String(error) })
            return cache.value
          }

          ctx.log.write("error", "gasto-brl: quote failed", { error: String(error) })
          throw error
        }
      },
    })
  },
})
