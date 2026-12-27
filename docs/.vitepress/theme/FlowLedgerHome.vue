<script setup lang="ts">
import { ref } from "vue";
import { withBase } from "vitepress";

import imgDashboard from "../../images/dashboard-overview.png";
import imgQuickAdd from "../../images/quick-add-inline-math.png";
import imgCards from "../../images/credit-cards-settle.png";
import imgAnalytics from "../../images/analytics-budgets-view.png";
import imgAgents from "../../images/ai-agents-view.png";
import imgLight from "../../images/theme-light-dashboard.png";
import makerPreview from "../../images/maker-portfolio-preview.jpg";
import makerPortrait from "../../images/maker-portrait.webp";

declare const __FL_DOC_VERSION__: string;
const version =
  typeof __FL_DOC_VERSION__ !== "undefined" ? __FL_DOC_VERSION__ : "1.0.402";

const showcaseTabs = [
  {
    id: "dashboard",
    label: "Dashboard & Ledger",
    title: "Your daily cash flow on one screen",
    summary:
      "Period KPIs, unsettled card dues, keyboard-first Quick-Add, 1-click Save As exports, zero-overflow adaptive rows across every window size, and pinned inline full-row or single-cell editing.",
    image: imgDashboard,
    guideLink: "/dashboard-and-ledger",
    guideLabel: "Read Dashboard guide",
  },
  {
    id: "quickadd",
    label: "Inline Math & Auto-Fill",
    title: "Calculate totals right inside the Amount field",
    summary:
      "Type expressions like 250 + 120 * 2 to preview and store both the evaluated sum and the formula, while Source remembers your category and card.",
    image: imgQuickAdd,
    guideLink: "/dashboard-and-ledger#inline-math-calculator-in-the-amount-field",
    guideLabel: "See Quick-Add workflows",
  },
  {
    id: "cards",
    label: "Cards & Settlements",
    title: "Settle monthly bills with zero double-counting",
    summary:
      "Every credit card and Pay Later account keeps a chronological running due floored at zero, with 1-click full or partial Bill Settlements.",
    image: imgCards,
    guideLink: "/credit-cards-and-pay-later",
    guideLabel: "Read Card Dues guide",
  },
  {
    id: "analytics",
    label: "Analytics & Pacing",
    title: "Know where your budget stands before month end",
    summary:
      "Cash-Flow Health diagnostics, 6 velocity KPIs, trajectory bars, distribution rings, and a 7-day spending rhythm equalizer.",
    image: imgAnalytics,
    guideLink: "/analytics-and-budgets",
    guideLabel: "Explore Analytics guide",
  },
  {
    id: "agents",
    label: "AI & Agents",
    title: "Log expenses straight from Antigravity, Claude, or Hermes",
    summary:
      "Connect locally over stdio MCP or the Bearer-protected localhost HTTP bridge with deletion approval guardrails and 1-click Undo.",
    image: imgAgents,
    guideLink: "/ai-agents",
    guideLabel: "Connect an AI assistant",
  },
  {
    id: "light",
    label: "Alabaster Light",
    title: "Built for both dark studio and bright daylight",
    summary:
      "Switch between Orven Obsidian Dark, Alabaster Light, or reactive System Default with uniform 75% to 150% UI zoom.",
    image: imgLight,
    guideLink: "/settings-and-shortcuts",
    guideLabel: "Explore Settings & Zoom",
  },
];

const activeTabId = ref("dashboard");

const activeTab = () =>
  showcaseTabs.find((t) => t.id === activeTabId.value) || showcaseTabs[0];

const featureChapters = [
  {
    step: "01",
    accent: "emerald",
    title: "Getting Started",
    description:
      "Install the Windows .exe or .msi package, explore your local vault folder, load sample data, and log your first entry.",
    link: "/getting-started",
  },
  {
    step: "02",
    accent: "cobalt",
    title: "Core Financial Rules",
    description:
      "Understand the 5 transaction types, rolling windows from 1D to Lifetime, prorated budget caps, and multi-currency behavior.",
    link: "/core-concepts",
  },
  {
    step: "03",
    accent: "vermilion",
    title: "Dashboard & Power Ledger",
    description:
      "Master inline math expressions, Ctrl+K quick-log, zero-overflow 3-tier responsive ledger rows, pinned full-row & single-cell inline editors, hover shortcut tooltips, and on-demand bulk selection.",
    link: "/dashboard-and-ledger",
  },
  {
    step: "04",
    accent: "amber",
    title: "Credit Cards & Pay Later",
    description:
      "Track Credit Cards, Pay Later accounts, and custom cards with chronological running dues, refunds, and 1-click settlements.",
    link: "/credit-cards-and-pay-later",
  },
  {
    step: "05",
    accent: "cobalt",
    title: "Subscriptions & Sources",
    description:
      "Schedule recurring bills in Remind or Auto-log mode, merge duplicate merchants across history, and tune category monthly budgets.",
    link: "/subscriptions",
  },
  {
    step: "06",
    accent: "emerald",
    title: "AI Bridge, Exports & Sync",
    description:
      "Connect local AI agents via MCP or HTTP, import bank sheets, export Excel and A4 PDF statements via Save As, create full multi-format backups, or switch vaults non-destructively.",
    link: "/ai-agents",
  },
];

const allGuides = [
  { num: "01", title: "Getting Started", tag: "Setup", link: "/getting-started" },
  { num: "02", title: "Core Concepts & Rules", tag: "Model", link: "/core-concepts" },
  { num: "03", title: "Dashboard & Ledger", tag: "Daily", link: "/dashboard-and-ledger" },
  { num: "04", title: "Credit Cards & Pay Later", tag: "Dues", link: "/credit-cards-and-pay-later" },
  { num: "05", title: "Subscriptions & Recurring Bills", tag: "Auto", link: "/subscriptions" },
  { num: "06", title: "Sources & Categories", tag: "Organize", link: "/sources-and-categories" },
  { num: "07", title: "Analytics & Budgets", tag: "Insights", link: "/analytics-and-budgets" },
  { num: "08", title: "Import, Export & Backup", tag: "Data", link: "/import-export-and-backup" },
  { num: "09", title: "AI & Agents Integration", tag: "MCP", link: "/ai-agents" },
  { num: "10", title: "Settings & Shortcuts", tag: "Custom", link: "/settings-and-shortcuts" },
  { num: "11", title: "Troubleshooting & FAQ", tag: "Help", link: "/troubleshooting-and-faq" },
  { num: "12", title: "Handbook Index", tag: "Index", link: "/README" },
];

function handleSpotlight(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement | null;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
  el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
}
</script>

<template>
  <div class="fl-editorial-home">
    <!-- ================================================================
         CHAPTER 1: MIDNIGHT OBSIDIAN HERO STAGE
         ================================================================ -->
    <section class="fl-hero-stage">
      <div class="fl-hero-ambient" aria-hidden="true">
        <div class="fl-glow-emerald" />
        <div class="fl-glow-cobalt" />
        <div class="fl-glow-vermilion" />
      </div>

      <div class="fl-container fl-hero-inner">
        <div class="fl-hero-eyebrow-row">
          <img
            :src="withBase('/logo.svg')"
            alt="FlowLedger logo"
            class="fl-hero-logo"
            width="36"
            height="36"
          />
          <span class="fl-eyebrow-dark">
            FlowLedger v{{ version }} documentation · Windows 10 &amp; 11
          </span>

          <div class="fl-hero-creator-wrap">
            <a
              href="https://joyalsiby.com/?ref=flowledger-hero"
              target="_blank"
              rel="noopener noreferrer"
              class="fl-hero-creator-pill"
            >
              <img
                :src="makerPortrait"
                alt="Joyal Siby"
                class="fl-hero-creator-avatar"
                width="22"
                height="22"
              />
              <span>By Joyal Siby</span>
              <span class="fl-hero-creator-arrow" aria-hidden="true">↗</span>
            </a>

            <a
              href="https://joyalsiby.com/?ref=flowledger-hero-card"
              target="_blank"
              rel="noopener noreferrer"
              class="fl-hero-creator-popover"
              tabindex="-1"
            >
              <img
                :src="makerPreview"
                alt="joyalsiby.com portfolio preview"
                class="fl-hero-popover-img"
              />
              <div class="fl-hero-popover-meta">
                <strong>joyalsiby.com</strong>
                <span>Product design, visual identities, and other tools I build ↗</span>
              </div>
            </a>
          </div>
        </div>

        <h1 class="fl-hero-display">
          <span class="fl-hero-line-1">CASH FLOW,</span>
          <span class="fl-hero-line-2">LOGGED HONESTLY.</span>
        </h1>

        <p class="fl-hero-lead">
          Everything you need to install FlowLedger, log expenses with inline math, track credit card and Pay Later dues without double-counting, and connect local AI assistants.
        </p>

        <div class="fl-hero-actions">
          <a :href="withBase('/getting-started')" class="fl-btn fl-btn-primary group">
            <span class="fl-slot-roll" data-label="Start reading">
              <span class="fl-slot-roll-inner">Start reading</span>
            </span>
            <span class="fl-btn-orb fl-orb-primary" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <path d="M7 17L17 7M7 7h10v10" />
              </svg>
            </span>
          </a>

          <a
            href="https://github.com/joyalsiby/FlowLedger/releases/latest"
            target="_blank"
            rel="noopener noreferrer"
            class="fl-btn fl-btn-glass group"
          >
            <span class="fl-slot-roll" data-label="Download for Windows">
              <span class="fl-slot-roll-inner">Download for Windows</span>
            </span>
            <span class="fl-btn-orb fl-orb-glass" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 5v12m0 0l-5-5m5 5l5-5M5 19h14" />
              </svg>
            </span>
          </a>
        </div>

        <!-- Sculpted Hero Product Frame -->
        <div class="fl-hero-frame" @pointermove="handleSpotlight">
          <img
            :src="imgDashboard"
            alt="FlowLedger Dashboard & Transactions Ledger in Orven Dark mode"
            class="fl-hero-shot"
          />
        </div>
      </div>
    </section>

    <!-- ================================================================
         CHAPTER 2: WARM MUSEUM ALABASTER — HANDBOOK CHAPTERS
         ================================================================ -->
    <section class="fl-chapter-alabaster">
      <div class="fl-container">
        <div class="fl-chapter-header">
          <p class="fl-eyebrow-light">User handbook</p>
          <h2 class="fl-section-display fl-display-light">
            <span class="fl-line-ink">EVERY WORKFLOW,</span>
            <span class="fl-line-grad-light">STEP BY STEP.</span>
          </h2>
          <p class="fl-chapter-copy-light">
            Start with the financial model if you are new to FlowLedger, or jump directly to the screen you want to master.
          </p>
        </div>

        <div class="fl-card-grid-3">
          <a
            v-for="item in featureChapters"
            :key="item.step"
            :href="withBase(item.link)"
            class="fl-paper-card"
            :data-accent="item.accent"
            @pointermove="handleSpotlight"
          >
            <div class="fl-paper-card-top">
              <span class="fl-step-pill" :data-accent="item.accent">{{ item.step }}</span>
              <span class="fl-card-arrow" aria-hidden="true">↗</span>
            </div>
            <h3 class="fl-paper-card-title">{{ item.title }}</h3>
            <p class="fl-paper-card-desc">{{ item.description }}</p>
          </a>
        </div>

        <!-- Complete 12-Guide Quick Directory -->
        <div class="fl-directory-block">
          <div class="fl-directory-head">
            <h3 class="fl-directory-title">All handbook chapters</h3>
            <p class="fl-directory-sub">Single-source guides synced across this website, GitHub docs, and the Wiki tab.</p>
          </div>

          <div class="fl-directory-grid">
            <a
              v-for="guide in allGuides"
              :key="guide.link"
              :href="withBase(guide.link)"
              class="fl-directory-item"
            >
              <span class="fl-dir-num">{{ guide.num }}</span>
              <span class="fl-dir-name">{{ guide.title }}</span>
              <span class="fl-dir-tag">{{ guide.tag }}</span>
            </a>
          </div>
        </div>
      </div>
    </section>

    <!-- ================================================================
         CHAPTER 3: MIDNIGHT OBSIDIAN — INTERACTIVE INTERFACE TOUR
         ================================================================ -->
    <section class="fl-chapter-obsidian">
      <div class="fl-container">
        <div class="fl-chapter-header">
          <p class="fl-eyebrow-dark">Interface tour</p>
          <h2 class="fl-section-display fl-display-dark">
            <span class="fl-line-white">SEE EVERY VIEW</span>
            <span class="fl-line-grad-dark">IN ACTION.</span>
          </h2>
        </div>

        <div class="fl-tour-tabs" role="tablist" aria-label="FlowLedger interface preview">
          <button
            v-for="tab in showcaseTabs"
            :key="tab.id"
            type="button"
            role="tab"
            :aria-selected="activeTabId === tab.id"
            class="fl-tour-pill"
            :class="{ 'is-active': activeTabId === tab.id }"
            @click="activeTabId = tab.id"
          >
            {{ tab.label }}
          </button>
        </div>

        <div class="fl-tour-stage" @pointermove="handleSpotlight">
          <div class="fl-tour-media">
            <img
              :key="activeTab().id"
              :src="activeTab().image"
              :alt="activeTab().title"
              class="fl-tour-img"
            />
          </div>
          <div class="fl-tour-caption-bar">
            <div class="fl-tour-caption-text">
              <h3>{{ activeTab().title }}</h3>
              <p>{{ activeTab().summary }}</p>
            </div>
            <a :href="withBase(activeTab().guideLink)" class="fl-btn fl-btn-glass group fl-btn-compact">
              <span class="fl-slot-roll" :data-label="activeTab().guideLabel">
                <span class="fl-slot-roll-inner">{{ activeTab().guideLabel }}</span>
              </span>
              <span class="fl-btn-orb fl-orb-glass" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M7 17L17 7M7 7h10v10" />
                </svg>
              </span>
            </a>
          </div>
        </div>
      </div>
    </section>

    <!-- ================================================================
         CHAPTER 4: WARM ALABASTER WRAP WITH CLOSING MIDNIGHT CTA + CREATOR CARD
         ================================================================ -->
    <section class="fl-closing-alabaster">
      <div class="fl-container">
        <div class="fl-cta-banner" @pointermove="handleSpotlight">
          <div class="fl-cta-ambient" aria-hidden="true" />
          <div class="fl-cta-content">
            <p class="fl-eyebrow-dark">Ready to begin</p>
            <h2 class="fl-section-display fl-display-dark">
              <span class="fl-line-white">OWN YOUR LEDGER,</span>
              <span class="fl-line-grad-cta">COMPLETELY OFFLINE.</span>
            </h2>
            <p class="fl-cta-sub">
              Download the native Windows installer or walk through Getting Started with the built-in sample dataset.
            </p>
            <div class="fl-hero-actions">
              <a :href="withBase('/getting-started')" class="fl-btn fl-btn-primary group">
                <span class="fl-slot-roll" data-label="Open Getting Started">
                  <span class="fl-slot-roll-inner">Open Getting Started</span>
                </span>
                <span class="fl-btn-orb fl-orb-primary" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M7 17L17 7M7 7h10v10" />
                  </svg>
                </span>
              </a>

              <a
                href="https://github.com/joyalsiby/FlowLedger"
                target="_blank"
                rel="noopener noreferrer"
                class="fl-btn fl-btn-glass group"
              >
                <span class="fl-slot-roll" data-label="View on GitHub">
                  <span class="fl-slot-roll-inner">View on GitHub</span>
                </span>
                <span class="fl-btn-orb fl-orb-glass" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M7 17L17 7M7 7h10v10" />
                  </svg>
                </span>
              </a>
            </div>
          </div>
        </div>

        <!-- Editorial "Behind FlowLedger" Showcase Card -->
        <div class="fl-maker-showcase" @pointermove="handleSpotlight">
          <a
            href="https://joyalsiby.com/?ref=flowledger-showcase"
            target="_blank"
            rel="noopener noreferrer"
            class="fl-maker-preview-frame"
            aria-label="Open Joyal Siby's portfolio at joyalsiby.com"
          >
            <img
              :src="makerPreview"
              alt="Joyal Siby portfolio preview — Product Designer and Creative Developer"
              class="fl-maker-preview-img"
            />
            <span class="fl-maker-preview-badge">
              <span>joyalsiby.com</span>
              <span aria-hidden="true">↗</span>
            </span>
          </a>

          <div class="fl-maker-story">
            <div class="fl-maker-identity">
              <img
                :src="makerPortrait"
                alt="Joyal Siby"
                class="fl-maker-portrait"
                width="48"
                height="48"
              />
              <div>
                <p class="fl-maker-eyebrow">Behind FlowLedger</p>
                <h3 class="fl-maker-name">Joyal Siby</h3>
              </div>
            </div>

            <blockquote class="fl-maker-quote">
              “I built FlowLedger because every expense app I tried either double-counted credit card bills or locked personal numbers in the cloud. It was vibe-coded with AI assistance and shaped with the same product craft I bring to client work.”
            </blockquote>

            <div class="fl-maker-actions">
              <a
                href="https://joyalsiby.com/projects?ref=flowledger"
                target="_blank"
                rel="noopener noreferrer"
                class="fl-btn fl-btn-dark group"
              >
                <span class="fl-slot-roll" data-label="See my other work">
                  <span class="fl-slot-roll-inner">See my other work</span>
                </span>
                <span class="fl-btn-orb fl-orb-dark" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M7 17L17 7M7 7h10v10" />
                  </svg>
                </span>
              </a>

              <a
                href="https://joyalsiby.com/contact?ref=flowledger"
                target="_blank"
                rel="noopener noreferrer"
                class="fl-btn fl-btn-light group"
              >
                <span class="fl-slot-roll" data-label="Work with me">
                  <span class="fl-slot-roll-inner">Work with me</span>
                </span>
                <span class="fl-btn-orb fl-orb-light" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M7 17L17 7M7 7h10v10" />
                  </svg>
                </span>
              </a>
            </div>

            <div class="fl-maker-quicklinks">
              <a
                href="https://joyalsiby.com/?ref=flowledger"
                target="_blank"
                rel="noopener noreferrer"
              >
                Portfolio home ↗
              </a>
              <a
                href="https://joyalsiby.com/articles?ref=flowledger"
                target="_blank"
                rel="noopener noreferrer"
              >
                Articles &amp; notes ↗
              </a>
              <a
                href="https://github.com/joyalsiby"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub @joyalsiby ↗
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
