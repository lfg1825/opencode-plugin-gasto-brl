import { Schema } from "effect"
import { Ipc } from "@opencode/plugin/gui"

/**
 * The USD→BRL rate, fetched in the desktop app's main process so the window never
 * talks to the quote API directly (no CSP/CORS, and one cache for every window).
 */
export const Rates = Ipc.define({
  id: "gasto-brl.rates",
  methods: {
    usdBrl: { output: Schema.Number },
  },
})
