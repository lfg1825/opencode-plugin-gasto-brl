import { Plugin } from "@opencode/plugin"

/**
 * Server part. It only declares the plugin's id, which the GUI part inherits.
 * A plugin whose server part fails to load has no GUI, so keep this dependency-free.
 */
export default Plugin.define({
  id: "gasto-brl",
  setup() {},
})
