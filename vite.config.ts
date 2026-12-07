import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const host = process.env.TAURI_DEV_HOST;
const pkg = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf8")
);
const releaseMetaPath = path.resolve(process.cwd(), "release/version.json");
const releaseMeta = fs.existsSync(releaseMetaPath)
  ? JSON.parse(fs.readFileSync(releaseMetaPath, "utf8"))
  : null;
const appVersion = releaseMeta?.version || pkg.version;

async function loadFreshBridge() {
  const bridgePath = path.resolve(process.cwd(), "agent-bridge/http-bridge.mjs");
  const mtime = fs.statSync(bridgePath).mtimeMs;
  const fileUrl = `${pathToFileURL(bridgePath).href}?t=${mtime}`;
  return import(fileUrl);
}

/**
 * Vite Embedded SQLite WAL & AI Agent Bridge Controller Plugin
 * Ensures that even when running `npm run dev` in browser/dev mode:
 * 1. All database actions read/write the real `%APPDATA%\ExpenseCalculator\expenses.db` (WAL) & atomic mirrors.
 * 2. The user can Start & Stop the `http://127.0.0.1:7420` AI Agent HTTP Bridge directly from the UI!
 */
function flowledgerLocalBackendPlugin(): Plugin {
  return {
    name: "flowledger-local-sqlite-bridge",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/__flowledger/")) {
          return next();
        }

        res.setHeader("Content-Type", "application/json");
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", async () => {
          try {
            // Dynamic cache-busted import of our Node 26 SQLite WAL engine
            const bridge = await loadFreshBridge();

            if (req.url === "/__flowledger/bridge/status") {
              const status = bridge.getAgentBridgeStatus();
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, data: status }));
              return;
            }

            if (req.url === "/__flowledger/bridge/start" && req.method === "POST") {
              const parsed = body ? JSON.parse(body) : {};
              const status = await bridge.startAgentBridgeServer(parsed.port || 7420);
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, data: status }));
              return;
            }

            if (req.url === "/__flowledger/bridge/stop" && req.method === "POST") {
              const status = await bridge.stopAgentBridgeServer();
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, data: status }));
              return;
            }

            if (req.url === "/__flowledger/pick-folder" && req.method === "POST") {
              const parsed = body ? JSON.parse(body) : {};
              const picked = await bridge.openNativeFolderDialogAsync(
                parsed.initialDir
              );
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, data: picked }));
              return;
            }

            if (req.url === "/__flowledger/rpc" && req.method === "POST") {
              const { cmd, args } = JSON.parse(body || "{}");
              const result = bridge.executeSqliteCommand(cmd, args || {});
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, data: result }));
              return;
            }

            res.writeHead(404);
            res.end(JSON.stringify({ ok: false, message: "Not found" }));
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            res.writeHead(500);
            res.end(JSON.stringify({ ok: false, message: msg }));
          }
        });
      });
    },
  };
}

export default defineConfig(async () => ({
  plugins: [react(), flowledgerLocalBackendPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_REPO__: JSON.stringify("joyalsiby/FlowLedger"),
  },
  clearScreen: false,
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ["react", "react-dom", "lucide-react"],
          xlsx: ["xlsx"],
          pdf: ["jspdf", "jspdf-autotable"],
        },
      },
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**", "**/data/**"],
    },
  },
}));
