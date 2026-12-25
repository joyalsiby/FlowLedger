import { defineConfig } from "vitepress";
import fs from "node:fs";
import path from "node:path";

const releaseMetaPath = path.resolve(process.cwd(), "release/version.json");
const releaseMeta = fs.existsSync(releaseMetaPath)
  ? JSON.parse(fs.readFileSync(releaseMetaPath, "utf8"))
  : { version: "1.0.402" };
const appVersion = releaseMeta.version || "1.0.402";

const SITE_URL = "https://flowledger.joyalsiby.com";
const SITE_DESCRIPTION =
  "Fast, 100% offline Personal Expense & Cash-Flow Calculator for Windows with zero double-counting for Credit Cards & Pay Later accounts.";

export default defineConfig({
  base: "/",
  lang: "en-US",
  title: "FlowLedger",
  titleTemplate: ":title | FlowLedger Docs",
  description: SITE_DESCRIPTION,
  cleanUrls: true,
  lastUpdated: true,

  sitemap: {
    hostname: `${SITE_URL}/`,
  },

  head: [
    ["meta", { name: "color-scheme", content: "dark light" }],
    ["meta", { name: "author", content: "Joyal Siby" }],
    [
      "meta",
      {
        name: "theme-color",
        content: "#050814",
        media: "(prefers-color-scheme: dark)",
      },
    ],
    [
      "meta",
      {
        name: "theme-color",
        content: "#f4f1ea",
        media: "(prefers-color-scheme: light)",
      },
    ],

    // Editorial Typography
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

    // Favicons & Apple Touch Icons
    [
      "link",
      {
        rel: "icon",
        type: "image/svg+xml",
        href: "/logo.svg",
        sizes: "any",
      },
    ],
    [
      "link",
      {
        rel: "icon",
        type: "image/png",
        sizes: "64x64",
        href: "/favicon.png",
      },
    ],
    [
      "link",
      {
        rel: "shortcut icon",
        href: "/favicon.ico",
      },
    ],
    [
      "link",
      {
        rel: "apple-touch-icon",
        sizes: "256x256",
        href: "/apple-touch-icon.png",
      },
    ],
    [
      "link",
      {
        rel: "mask-icon",
        href: "/logo.svg",
        color: "#10b981",
      },
    ],

    // Open Graph Defaults
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:site_name", content: "FlowLedger Docs" }],
    ["meta", { property: "og:locale", content: "en_US" }],
    ["meta", { property: "og:image", content: `${SITE_URL}/og-image.png` }],
    ["meta", { property: "og:image:type", content: "image/png" }],
    ["meta", { property: "og:image:width", content: "1280" }],
    ["meta", { property: "og:image:height", content: "640" }],
    [
      "meta",
      {
        property: "og:image:alt",
        content: "FlowLedger — Personal Expense & Cash-Flow Calculator for Windows",
      },
    ],

    // Twitter / X Card Defaults
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
    ["meta", { name: "twitter:image", content: `${SITE_URL}/og-image.png` }],
    [
      "meta",
      {
        name: "twitter:image:alt",
        content: "FlowLedger — Personal Expense & Cash-Flow Calculator for Windows",
      },
    ],

    // Structured Data (SoftwareApplication)
    [
      "script",
      { type: "application/ld+json" },
      JSON.stringify({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "FlowLedger",
        applicationCategory: "FinanceApplication",
        operatingSystem: "Windows 10, Windows 11",
        softwareVersion: appVersion,
        url: `${SITE_URL}/`,
        downloadUrl: "https://github.com/joyalsiby/FlowLedger/releases/latest",
        description: SITE_DESCRIPTION,
        image: `${SITE_URL}/og-image.png`,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        author: {
          "@type": "Person",
          name: "Joyal Siby",
          url: "https://joyalsiby.com",
        },
      }),
    ],
  ],

  transformHead({ pageData }) {
    const cleanPath = pageData.relativePath
      .replace(/(?:^|\/)index\.md$/, "")
      .replace(/\.md$/, "");
    const pageUrl = cleanPath ? `${SITE_URL}/${cleanPath}` : `${SITE_URL}/`;
    const pageTitle = pageData.title
      ? cleanPath
        ? `${pageData.title} | FlowLedger Docs`
        : pageData.title
      : "FlowLedger — Personal Cash-Flow Documentation";
    const pageDesc = pageData.description || SITE_DESCRIPTION;

    return [
      ["link", { rel: "canonical", href: pageUrl }],
      ["meta", { property: "og:url", content: pageUrl }],
      ["meta", { property: "og:title", content: pageTitle }],
      ["meta", { property: "og:description", content: pageDesc }],
      ["meta", { name: "twitter:url", content: pageUrl }],
      ["meta", { name: "twitter:title", content: pageTitle }],
      ["meta", { name: "twitter:description", content: pageDesc }],
    ];
  },

  vite: {
    define: {
      __FL_DOC_VERSION__: JSON.stringify(appVersion),
    },
  },

  markdown: {
    config(md) {
      const defaultTableOpen =
        md.renderer.rules.table_open ||
        ((tokens, idx, options, _env, self) =>
          self.renderToken(tokens, idx, options));
      const defaultTableClose =
        md.renderer.rules.table_close ||
        ((tokens, idx, options, _env, self) =>
          self.renderToken(tokens, idx, options));

      md.renderer.rules.table_open = (tokens, idx, options, env, self) =>
        `<div class="fl-table-wrap" tabindex="0" role="region" aria-label="Scrollable data table">${defaultTableOpen(tokens, idx, options, env, self)}`;

      md.renderer.rules.table_close = (tokens, idx, options, env, self) =>
        `${defaultTableClose(tokens, idx, options, env, self)}</div>`;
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
