import { defineConfig } from "vitepress";
import fs from "node:fs";
import path from "node:path";

const releaseMetaPath = path.resolve(process.cwd(), "release/version.json");
const releaseMeta = fs.existsSync(releaseMetaPath)
  ? JSON.parse(fs.readFileSync(releaseMetaPath, "utf8"))
  : { version: "1.0.301" };
const appVersion = releaseMeta.version || "1.0.301";

export default defineConfig({
  base: "/FlowLedger/",
  lang: "en-US",
  title: "FlowLedger",
  description:
    "Fast, 100% offline Personal Expense & Cash-Flow Calculator for Windows with zero double-counting for Credit Cards & Pay Later accounts.",
  cleanUrls: true,
  lastUpdated: true,

  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: "/FlowLedger/logo.svg" }],
    ["link", { rel: "icon", type: "image/png", href: "/FlowLedger/favicon.png" }],
    ["meta", { name: "theme-color", content: "#10b981" }],
  ],

  themeConfig: {
    logo: { src: "/logo.svg", alt: "FlowLedger" },
    siteTitle: "FlowLedger",

    nav: [
      { text: "Guide", link: "/getting-started", activeMatch: "^/(getting-started|core-concepts|dashboard-and-ledger|credit-cards-and-pay-later|subscriptions|sources-and-categories|analytics-and-budgets|import-export-and-backup)" },
      { text: "AI & Agents", link: "/ai-agents" },
      { text: "Shortcuts", link: "/settings-and-shortcuts#5-complete-keyboard-shortcuts-reference" },
      { text: "FAQ", link: "/troubleshooting-and-faq" },
      {
        text: `v${appVersion}`,
        items: [
          {
            text: "Download Windows Installer",
            link: "https://github.com/joyalsiby/FlowLedger/releases/latest",
          },
          {
            text: "Changelog",
            link: "https://github.com/joyalsiby/FlowLedger/blob/main/CHANGELOG.md",
          },
          {
            text: "Dependencies & Architecture",
            link: "/DEPENDENCIES",
          },
        ],
      },
    ],

    sidebar: [
      {
        text: "Start Here",
        items: [
          { text: "Handbook Overview", link: "/README" },
          { text: "Getting Started", link: "/getting-started" },
          { text: "Core Concepts & Financial Rules", link: "/core-concepts" },
        ],
      },
      {
        text: "Daily Cash Flow",
        items: [
          { text: "Dashboard & Ledger", link: "/dashboard-and-ledger" },
          { text: "Credit Cards & Pay Later Dues", link: "/credit-cards-and-pay-later" },
          { text: "Subscriptions & Recurring Bills", link: "/subscriptions" },
          { text: "Sources & Categories", link: "/sources-and-categories" },
        ],
      },
      {
        text: "Insights & Data",
        items: [
          { text: "Analytics & Budgets", link: "/analytics-and-budgets" },
          { text: "Import, Export & Backup", link: "/import-export-and-backup" },
        ],
      },
      {
        text: "Power Features",
        items: [
          { text: "AI & Agents Integration", link: "/ai-agents" },
          { text: "Settings, Customization & Shortcuts", link: "/settings-and-shortcuts" },
          { text: "Troubleshooting & FAQ", link: "/troubleshooting-and-faq" },
        ],
      },
      {
        text: "Reference",
        collapsed: true,
        items: [
          { text: "Dependencies & Runtime", link: "/DEPENDENCIES" },
          {
            text: "Agent SKILL.md",
            link: "https://github.com/joyalsiby/FlowLedger/blob/main/agent-bridge/SKILL.md",
          },
          {
            text: "Release Management",
            link: "https://github.com/joyalsiby/FlowLedger/blob/main/release/README.md",
          },
        ],
      },
    ],

    search: {
      provider: "local",
      options: {
        detailedView: true,
      },
    },

    outline: {
      level: [2, 3],
      label: "On this page",
    },

    editLink: {
      pattern: "https://github.com/joyalsiby/FlowLedger/edit/main/docs/:path",
      text: "Edit this page on GitHub",
    },

    socialLinks: [
      { icon: "github", link: "https://github.com/joyalsiby/FlowLedger" },
    ],

    footer: {
      message: "100% offline personal cash-flow ledger for Windows · Built with Tauri v2 & SQLite WAL",
      copyright: "Made by Joyal Siby · joyalsiby.com",
    },

    docFooter: {
      prev: "Previous Guide",
      next: "Next Guide",
    },
  },
});
