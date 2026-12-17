#!/usr/bin/env node
/**
 * Builds GitHub Wiki markdown files (including _Sidebar.md and _Footer.md)
 * directly from `docs/` so the GitHub Wiki tab stays automatically synchronized
 * with the single-source Markdown handbook.
 *
 * Usage:
 *   node scripts/build-wiki.mjs --out <target-wiki-dir>
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
if (outIdx === -1 || !args[outIdx + 1]) {
  console.error("Usage: node scripts/build-wiki.mjs --out <target-wiki-dir>");
  process.exit(1);
}

const repoRoot = process.cwd();
const docsDir = path.join(repoRoot, "docs");
const outDir = path.resolve(args[outIdx + 1]);

// Canonical mapping from docs/*.md filenames to GitHub Wiki page slugs (without .md)
const PAGE_MAP = new Map([
  ["README.md", "Home"],
  ["getting-started.md", "Getting-Started"],
  ["core-concepts.md", "Core-Concepts"],
  ["dashboard-and-ledger.md", "Dashboard-and-Ledger"],
  ["credit-cards-and-pay-later.md", "Credit-Cards-and-Pay-Later"],
  ["subscriptions.md", "Subscriptions"],
  ["sources-and-categories.md", "Sources-and-Categories"],
  ["analytics-and-budgets.md", "Analytics-and-Budgets"],
  ["import-export-and-backup.md", "Import-Export-and-Backup"],
  ["ai-agents.md", "AI-and-Agents"],
  ["settings-and-shortcuts.md", "Settings-and-Shortcuts"],
  ["troubleshooting-and-faq.md", "Troubleshooting-and-FAQ"],
  ["DEPENDENCIES.md", "Dependencies-and-Runtime"],
]);

function transformMarkdownForWiki(content) {
  let out = content;

  // Rewrite relative image paths `./images/foo.png` -> `images/foo.png`
  out = out.replace(/(!\[[^\]]*\]\()\.\/images\/([^)]+\))/g, "$1images/$2");

  // Rewrite internal docs/*.md links (with optional #anchor) to GitHub Wiki page slugs
  out = out.replace(
    /(?<!!)\[([^\]]+)\]\(([^)\s]+)\)/g,
    (full, label, href) => {
      if (/^(https?:|mailto:|#)/i.test(href)) return full;
      const cleaned = href.replace(/^\.\//, "");
      const [filePart, hash] = cleaned.split("#");
      const wikiSlug = PAGE_MAP.get(filePart);
      if (!wikiSlug) return full;
      return `[${label}](${wikiSlug}${hash ? `#${hash}` : ""})`;
    }
  );

  return out;
}

fs.mkdirSync(outDir, { recursive: true });

// Remove stale .md files (except .git) so deleted/renamed pages don't linger
for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
  if (entry.name === ".git") continue;
  const full = path.join(outDir, entry.name);
  if (entry.isFile() && entry.name.endsWith(".md")) {
    fs.unlinkSync(full);
  }
}

// Copy docs/images/ -> <wiki>/images/
const srcImagesDir = path.join(docsDir, "images");
const dstImagesDir = path.join(outDir, "images");
if (fs.existsSync(dstImagesDir)) {
  fs.rmSync(dstImagesDir, { recursive: true, force: true });
}
if (fs.existsSync(srcImagesDir)) {
  fs.mkdirSync(dstImagesDir, { recursive: true });
  for (const file of fs.readdirSync(srcImagesDir)) {
    const src = path.join(srcImagesDir, file);
    if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, path.join(dstImagesDir, file));
    }
  }
}

// Transform & write all mapped pages
let writtenCount = 0;
for (const [srcFile, wikiSlug] of PAGE_MAP.entries()) {
  const srcPath = path.join(docsDir, srcFile);
  if (!fs.existsSync(srcPath)) {
    console.warn(`Skipping missing doc file: ${srcFile}`);
    continue;
  }
  const raw = fs.readFileSync(srcPath, "utf8");
  const transformed = transformMarkdownForWiki(raw);
  fs.writeFileSync(path.join(outDir, `${wikiSlug}.md`), transformed, "utf8");
  writtenCount++;
}

// Write GitHub Wiki _Sidebar.md
const sidebarMd = `### 📖 FlowLedger Docs

- **[Home](Home)**
- [Live Docs Website ↗](https://joyalsiby.github.io/FlowLedger/)

**Start Here**
- [Getting Started](Getting-Started)
- [Core Concepts & Rules](Core-Concepts)

**Daily Cash Flow**
- [Dashboard & Ledger](Dashboard-and-Ledger)
- [Credit Cards & Pay Later](Credit-Cards-and-Pay-Later)
- [Subscriptions](Subscriptions)
- [Sources & Categories](Sources-and-Categories)

**Insights & Data**
- [Analytics & Budgets](Analytics-and-Budgets)
- [Import, Export & Backup](Import-Export-and-Backup)

**Power Features**
- [AI & Agents Integration](AI-and-Agents)
- [Settings & Shortcuts](Settings-and-Shortcuts)
- [Troubleshooting & FAQ](Troubleshooting-and-FAQ)

**Reference**
- [Dependencies & Runtime](Dependencies-and-Runtime)
- [Download Windows Installer ↗](https://github.com/joyalsiby/FlowLedger/releases/latest)
- [Changelog ↗](https://github.com/joyalsiby/FlowLedger/blob/main/CHANGELOG.md)
`;

const footerMd = `---
*Auto-synced from [\`docs/\`](https://github.com/joyalsiby/FlowLedger/tree/main/docs) on \`main\` · [Live Docs Website](https://joyalsiby.github.io/FlowLedger/) · [Download Latest Release](https://github.com/joyalsiby/FlowLedger/releases/latest) · Vibe-coded with AI by [Joyal Siby](https://joyalsiby.com)*
`;

fs.writeFileSync(path.join(outDir, "_Sidebar.md"), sidebarMd, "utf8");
fs.writeFileSync(path.join(outDir, "_Footer.md"), footerMd, "utf8");

console.log(
  `Built ${writtenCount} Wiki pages + _Sidebar.md + _Footer.md (+ images) into ${outDir}`
);
