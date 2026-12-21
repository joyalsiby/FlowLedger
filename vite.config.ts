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
 * 1. All database actions read/write the real `%APPDATA%\FlowLedger\expenses.db` (WAL) & atomic mirrors.
 * 2. The user can Start & Stop the `http://127.0.0.1:7420` AI Agent HTTP Bridge directly from the UI!
 */
const ALLOWED_DEV_ORIGINS = new Set([
  "http://localhost:1420",
  "http://127.0.0.1:1420",
  "http://tauri.localhost",
  "https://tauri.localhost",
  "tauri://localhost",
]);
const MAX_DEV_BODY_BYTES = 10 * 1024 * 1024; // 10 MiB

function flowledgerLocalBackendPlugin(): Plugin {
  return {
    name: "flowledger-local-sqlite-bridge",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/__flowledger/")) {
          return next();
        }

        res.setHeader("Content-Type", "application/json");
        const origin = String(req.headers["origin"] || "").trim();
        if (origin && !ALLOWED_DEV_ORIGINS.has(origin)) {
          res.writeHead(403);
          res.end(JSON.stringify({ ok: false, message: "Origin not allowed" }));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        let aborted = false;
        req.on("data", (chunk: Buffer) => {
          if (aborted) return;
          totalBytes += chunk.length;
          if (totalBytes > MAX_DEV_BODY_BYTES) {
            aborted = true;
            res.writeHead(413);
            res.end(
              JSON.stringify({
                ok: false,
                message: "Payload too large (maximum 10 MB).",
              })
            );
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        req.on("end", async () => {
          if (aborted) return;
          const body = Buffer.concat(chunks).toString("utf8");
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
                parsed.initialDir,
                parsed.title
              );
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, data: picked }));
              return;
            }

            if (req.url === "/__flowledger/pick-save-file" && req.method === "POST") {
              const parsed = body ? JSON.parse(body) : {};
              const picked = await bridge.openNativeSaveFileDialogAsync({
                title: parsed.title,
                initialDir: parsed.initialDir,
                defaultFileName: parsed.defaultFileName,
                filter: parsed.filter,
                defaultExt: parsed.defaultExt,
              });
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, data: picked }));
              return;
            }

            if (req.url === "/__flowledger/pick-open-file" && req.method === "POST") {
              const parsed = body ? JSON.parse(body) : {};
              const picked = await bridge.openNativeOpenFileDialogAsync({
                title: parsed.title,
                initialDir: parsed.initialDir,
                filter: parsed.filter,
              });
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
      ignored: ["**/src-tauri/**", "**/data/**", "**/docs/.vitepress/**"],
    },
  },
}));
