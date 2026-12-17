import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";
import Layout from "./Layout.vue";
import FlowLedgerHome from "./FlowLedgerHome.vue";
import "./custom.css";

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component("FlowLedgerHome", FlowLedgerHome);
  },
} satisfies Theme;
