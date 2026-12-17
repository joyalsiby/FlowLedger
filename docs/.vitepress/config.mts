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
    ["link", { rel: "preconnect", href: "https://fonts.googleapis.com" }],
    [
      "link",
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossorigin: "",
      },
    ],
    [
      "link",
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Syne:wght@700;800&display=swap",
      },
    ],
    [
      "link",
      { rel: "icon", type: "image/svg+xml", href: "/FlowLedger/logo.svg" },
    ],
    [
      "link",
      { rel: "icon", type: "image/png", href: "/FlowLedger/favicon.png" },
    ],
    ["meta", { name: "theme-color", content: "#050814" }],
  ],

  vite: {
    define: {
      __FL_DOC_VERSION__: JSON.stringify(appVersion),
    },
  },

  themeConfig: {
    logo: { src: "/logo.svg", alt: "FlowLedger" },
    siteTitle: "FlowLedger",

    nav: [
      {
        text: "Handbook",
        link: "/getting-started",
        activeMatch:
          "^/(README|getting-started|core-concepts|dashboard-and-ledger|credit-cards-and-pay-later|subscriptions|sources-and-categories|analytics-and-budgets|import-export-and-backup)",
      },
      { text: "AI & Agents", link: "/ai-agents" },
      {
        text: "Shortcuts",
        link: "/settings-and-shortcuts#5-complete-keyboard-shortcuts-reference",
      },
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
            text: "Dependencies & Runtime",
            link: "/DEPENDENCIES",
          },
          {
            text: "joyalsiby.com",
            link: "https://joyalsiby.com",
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
          {
            text: "Credit Cards & Pay Later Dues",
            link: "/credit-cards-and-pay-later",
          },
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
          {
            text: "Settings, Customization & Shortcuts",
            link: "/settings-and-shortcuts",
          },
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
      {
        icon: {
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
        },
        link: "https://joyalsiby.com",
        ariaLabel: "Joyal Siby — joyalsiby.com",
      },
    ],

    footer: {
      message:
        "100% offline personal cash-flow ledger for Windows. Built with Tauri v2 and SQLite WAL.",
      copyright:
        'Made by <a href="https://joyalsiby.com" target="_blank" rel="noopener noreferrer">Joyal Siby</a> · <a href="https://joyalsiby.com" target="_blank" rel="noopener noreferrer">joyalsiby.com</a>',
    },

    docFooter: {
      prev: "Previous guide",
      next: "Next guide",
    },
  },
});
