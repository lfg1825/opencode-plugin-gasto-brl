/* @jsxImportSource @opentui/solid */

import { Plugin } from "@opencode/plugin/tui"
import { Show, createSignal } from "solid-js"

/** How often the TUI asks for a fresh quote; the same cadence as the desktop part. */
const REFRESH_MS = 30 * 60 * 1000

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

/**
 * TUI part: shows the session cost in BRL on the footer's status row, next to the
 * host's own indicators. Loaded as source by the OpenCode CLI — no build step.
 */
export default Plugin.define({
  id: "gasto-brl",
  setup(context) {
    const options = context.options as Record<string, unknown>

    const fixedRate = readNumber(options.rate)
    const iof = readNumber(options.iof) ?? 0
    const showUsd = readBoolean(options.showUsd, false)

    /** USD → BRL; undefined until a quote arrives (the label shows `R$ —` meanwhile). */
    const [rate, setRate] = createSignal<number | undefined>(fixedRate)

    const label = (cost: number) => {
      const current = rate()
      const text = current === undefined ? "R$ —" : brl.format(cost * current * (1 + iof / 100))
      return showUsd ? `${text} · ${usd.format(cost)}` : text
    }

    const unregister = context.ui.slot({
      append: "prompt.footer.status",
      render: (input) => {
        const cost = () => (input.sessionID ? context.data.session.cost(input.sessionID) : 0)
        return (
          <Show when={input.sessionID}>
            <text>{` ${label(cost())}`}</text>
          </Show>
        )
      },
    })

    if (fixedRate !== undefined) return () => unregister()

    const load = async () => {
      try {
        const response = await fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL", {
          signal: AbortSignal.timeout(8000),
        })
        if (!response.ok) throw new Error(`quote request failed with ${response.status}`)
        const json = (await response.json()) as { USDBRL?: { bid?: string } }
        const value = Number(json?.USDBRL?.bid)
        if (Number.isFinite(value) && value > 0) setRate(value)
      } catch {
        // Keep the last good quote; a missed refresh is better than a blank label.
      }
    }

    void load()
    const timer = setInterval(() => void load(), REFRESH_MS)

    return () => {
      clearInterval(timer)
      unregister()
    }
  },
})
