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
          svg: '<svg viewBox="-28 0 140 141" xmlns="http://www.w3.org/2000/svg"><path d="M0 99.1041L67.4158 60.1819C77.4714 54.3763 83.6659 43.6472 83.6659 32.036V0L16.2501 38.9222C6.19451 44.7278 0 55.4569 0 67.0681L0 99.1041Z" fill="currentColor" opacity="0.65"/><path d="M67.5437 121.744L45.5628 134.434L35.3438 140.334C41.6905 136.429 45.5577 129.511 45.5603 122.059L45.5628 114.795V105.253C45.5628 93.6414 51.7573 82.9122 61.8129 77.1067L83.7938 64.416V93.5978C83.7938 105.209 77.5993 115.938 67.5437 121.744Z" fill="currentColor"/></svg>',
        },
        link: "https://joyalsiby.com",
        ariaLabel: "Joyal Siby — joyalsiby.com",
      },
    ],

    footer: {
      message:
        "100% offline personal cash-flow ledger for Windows · Vibe-coded with AI, built with Tauri v2 and SQLite WAL.",
      copyright:
        'Made by <a href="https://joyalsiby.com" target="_blank" rel="noopener noreferrer">Joyal Siby</a> · <a href="https://joyalsiby.com" target="_blank" rel="noopener noreferrer">joyalsiby.com</a>',
    },

    docFooter: {
      prev: "Previous guide",
      next: "Next guide",
    },
  },
});
