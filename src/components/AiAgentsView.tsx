import React, { useEffect, useState } from "react";
import {
  Activity,
  Bot,
  Check,
  Copy,
  FileCode2,
  KeyRound,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Terminal,
} from "lucide-react";
import { FullDatabaseSnapshot, SaveTransactionInput } from "../types";
import { AgentBridgeStatus } from "../services/backend";
import { formatCurrency, getNowIsoLocal } from "../utils/formatters";
import { evaluateInlineMath } from "../utils/mathEval";
import {
  ActionButton,
  EmptyStateBox,
  OrvenInput,
  SectionHeader,
  StatusPill,
  SurfaceCard,
} from "./ui/OrvenUI";

interface AiAgentsViewProps {
  snapshot: FullDatabaseSnapshot;
  bridgeStatus: AgentBridgeStatus;
  onStartBridge: (port: number) => Promise<void>;
  onStopBridge: () => Promise<void>;
  onProbeBridge: () => Promise<string>;
  onToggleAutoStartBridge: (enabled: boolean) => Promise<void>;
  onBatchSaveFromAgentSimulator: (
    agentName: string,
    items: SaveTransactionInput[]
  ) => Promise<void>;
  onRevertAudit: (auditId: string) => Promise<void>;
  onApproveDelete: (id: string) => Promise<void>;
  onRejectDelete: (id: string) => Promise<void>;
  onExportSkillFile: (targetDir: string, content: string) => Promise<string>;
}

const AGENT_INSTRUMENTS: {
  id: "antigravity" | "claude-code" | "hermes";
  name: string;
  subtitle: string;
  logo: React.ReactNode;
}[] = [
  {
    id: "antigravity",
    name: "Antigravity",
    subtitle: "MCP Server · Live HTTP · Skill.md",
    logo: (
      <svg
        viewBox="0 0 24 24"
        className="w-5 h-5"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient
            id="ag-brand-grad"
            x1="2"
            y1="2"
            x2="22"
            y2="22"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="50%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
        </defs>
        <path
          fill="url(#ag-brand-grad)"
          d="M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z"
        />
      </svg>
    ),
  },
  {
    id: "claude-code",
    name: "Claude Code",
    subtitle: "Stdio MCP · Natural Chat Logging",
    logo: (
      <svg
        viewBox="0 0 24 24"
        className="w-5 h-5"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          fill="#D97757"
          d="m4.714 15.956l4.718-2.648l.079-.23l-.08-.128h-.23l-.79-.048l-2.695-.073l-2.337-.097l-2.265-.122l-.57-.121l-.535-.704l.055-.353l.48-.321l.685.06l1.518.104l2.277.157l1.651.098l2.447.255h.389l.054-.158l-.133-.097l-.103-.098l-2.356-1.596l-2.55-1.688l-1.336-.972l-.722-.491L2 6.223l-.158-1.008l.656-.722l.88.06l.224.061l.893.686l1.906 1.476l2.49 1.833l.364.304l.146-.104l.018-.072l-.164-.274l-1.354-2.446l-1.445-2.49l-.644-1.032l-.17-.619a3 3 0 0 1-.103-.729L6.287.133L6.7 0l.995.134l.42.364l.619 1.415L9.735 4.14l1.555 3.03l.455.898l.243.832l.09.255h.159V9.01l.127-1.706l.237-2.095l.23-2.695l.08-.76l.376-.91l.747-.492l.583.28l.48.685l-.067.444l-.286 1.851l-.558 2.903l-.365 1.942h.213l.243-.242l.983-1.306l1.652-2.064l.728-.82l.85-.904l.547-.431h1.032l.759 1.129l-.34 1.166l-1.063 1.347l-.88 1.142l-1.263 1.7l-.79 1.36l.074.11l.188-.02l2.853-.606l1.542-.28l1.84-.315l.832.388l.09.395l-.327.807l-1.967.486l-2.307.462l-3.436.813l-.043.03l.049.061l1.548.146l.662.036h1.62l3.018.225l.79.522l.473.638l-.08.485l-1.213.62l-1.64-.389l-3.825-.91l-1.31-.329h-.183v.11l1.093 1.068l2.003 1.81l2.508 2.33l.127.578l-.321.455l-.34-.049l-2.204-1.657l-.85-.747l-1.925-1.62h-.127v.17l.443.649l2.343 3.521l.122 1.08l-.17.353l-.607.213l-.668-.122l-1.372-1.924l-1.415-2.168l-1.141-1.943l-.14.08l-.674 7.254l-.316.37l-.728.28l-.607-.461l-.322-.747l.322-1.476l.388-1.924l.316-1.53l.285-1.9l.17-.632l-.012-.042l-.14.018l-1.432 1.967l-2.18 2.945l-1.724 1.845l-.413.164l-.716-.37l.066-.662l.401-.589l2.386-3.036l1.439-1.882l.929-1.086l-.006-.158h-.055L4.138 18.56l-1.13.146l-.485-.456l.06-.746l.231-.243l1.907-1.312Z"
        />
      </svg>
    ),
  },
  {
    id: "hermes",
    name: "Hermes",
    subtitle: "Local REST API · Batch Sync",
    logo: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        className="w-5 h-5 text-[#38bdf8]"
        fill="currentColor"
        fillRule="evenodd"
      >
        <path d="M5.938 12.835c.127-.039.285.02.373.143.028.038.036.092.046.14.003.014-.02.033-.04.05-.124-.098-.24-.194-.354-.291-.011-.01-.016-.027-.025-.042zM8.396 9.412c.195-.032.39-.06.588-.05a.54.54 0 01.148.026c.202.071.402.147.601.224.028.01.05.036.075.055l-.013.027a9.203 9.203 0 01-.26-.089c-.115-.038-.213-.077-.315-.098-.25-.05-.25-.046-.292-.014l.574.144c.275.139.55.276.823.417.042.022.09.057.107.098.026.06.063.076.117.072.066-.006.132-.017.213-.027l-.04.086c.051.08.142.02.216.064-.074.13-.247.09-.334.199l.061.074-.12.087c0 .106-.038.168-.306.243l.026.085-.196.042.07.124h-.25l-.007.137c-.081-.01-.161-.018-.244-.027l-.053.123c-.027-.008-.052-.011-.073-.023-.067-.038-.128-.056-.195.006-.019.017-.063.014-.093.008-.026-.006-.05-.029-.07-.042-.11.095-.11.095-.208.003-.057.046-.12.074-.186.011-.063.027-.123-.02-.178-.014-.07.007-.097-.035-.133-.07l-.13.033c-.013-.236-.194-.19-.34-.203.005-.072.05-.092.095-.094a.474.474 0 01.159.022c.164.05.32.12.496.138.203.021.405.029.601-.015.265-.059.52-.149.707-.365.049-.056.083-.127.117-.195.019-.038.02-.084-.02-.116a1.397 1.397 0 00-.382-.217c.024.12-.031.182-.115.221 0 .014-.004.025 0 .03.08.115.084.16-.007.267a1.39 1.39 0 01-.218.211.477.477 0 01-.641-.05 1.36 1.36 0 01-.133-.152c-.078-.107-.076-.108-.033-.236-.165-.08-.128-.226-.104-.364.008-.05.028-.096.049-.163-.04.014-.067.017-.087.032a.897.897 0 00-.316.357c-.007.016-.01.034-.02.047-.012.015-.034.038-.045.035-.02-.006-.037-.027-.05-.045-.008-.012-.007-.032-.012-.057h-.126l.053-.172a14.82 14.82 0 00-.039-.049l.11-.284c-.06.026-.091.044-.124.051-.03.007-.064 0-.095 0 0-.031-.01-.07.004-.092.149-.22.305-.428.593-.476z" />
        <path d="M8.06 10.788c-.003-.038-.004-.075.037-.062.016.006.034.048.028.067-.01.04-.038.032-.064-.005z" />
        <path
          clipRule="evenodd"
          d="M11.981.009c.226-.012.453-.011.679 0 .247.01.495.024.74.062.401.064.798.157 1.19.273.463.138.92.299 1.356.511a7.31 7.31 0 012.948 2.642c.292.469.536.963.739 1.479.219.556.446 1.11.623 1.683.204.654.329 1.326.458 1.997.097.504.182 1.01.29 1.511.156.722.329 1.44.494 2.16.186.812.4 1.615.63 2.415.102.355.193.713.282 1.072.11.436.202.876.254 1.323.031.278.066.557.073.837a7.56 7.56 0 01-.017.88c-.037.413-.1.818-.226 1.212a5.017 5.017 0 01-.915 1.649l-.13.156.018.023c.043-.023.088-.041.127-.068.2-.138.373-.307.531-.49.4-.46.721-.973.975-1.529a3.59 3.59 0 00.325-1.72c-.024-.424-.097-.834-.3-1.213-.013-.027-.015-.06-.03-.121.05.035.082.048.101.072.107.13.22.258.315.398.33.494.46 1.052.486 1.64a3.75 3.75 0 01-.47 1.97c-.36.655-.887 1.14-1.526 1.506-.193.111-.394.21-.595.308-.157.078-.248.211-.318.365a.522.522 0 00-.033.406.359.359 0 01.013.139c-.005.077-.077.155-.14.162-.054.006-.125-.043-.15-.116a1.206 1.206 0 01-.06-.233c-.04-.314-.155-.6-.308-.87a3.906 3.906 0 00-.73-.91 2.129 2.129 0 00-.897-.524 4.093 4.093 0 00-.692-.131c-.075-.008-.15-.04-.22.01.18.06.363.11.538.18.434.173.82.43 1.18.728.308.255.58.543.794.884.098.155.186.315.227.496.027.123.042.25.067.375.013.062-.002.109-.053.144-.047.033-.122.034-.163-.01a.455.455 0 01-.08-.14c-.03-.073-.038-.159-.078-.225a7.314 7.314 0 00-1.423-1.664c-.16-.137-.329-.26-.537-.323-.376-.114-.753-.203-1.15-.154-.213.025-.427.032-.64.053a1.6 1.6 0 00-.736.278 5.14 5.14 0 00-.834.72c-.329.342-.642.699-.955 1.055-.136.155-.264.319-.314.531a5.227 5.227 0 00-.012.051.096.096 0 01-.09.076h-.31c-.046 0-.082-.048-.072-.094.023-.108.045-.216.07-.324.075-.325.19-.635.368-.917.024-.039.04-.088.104-.08l.01.049.027.077c.28-.435.571-.834.996-1.135.283-.204.584-.378.89-.55a.196.196 0 00-.098-.002c-.162.043-.325.084-.485.134-.402.124-.764.33-1.11.566-.147.1-.298.193-.414.333a7.314 7.314 0 00-1.07 1.767.845.845 0 00-.04.12.075.075 0 01-.072.056h-.494c-.04 0-.062-.051-.036-.082.123-.14.246-.282.377-.415.275-.281.58-.532.777-.884.027-.048.063-.09.095-.135.238-.333.54-.607.818-.902.082-.086.175-.16.26-.24.029-.027.053-.057.079-.085l-.018-.025-.135.041c-.034.017-.07.031-.102.05-.248.144-.494.292-.743.433-.408.23-.825.439-1.209.711-.281.2-.591.358-.889.533-.02.012-.044.015-.08.028-.015-.135.143-.201.108-.336-.033.014-.064.02-.085.038-.111.096-.227.19-.328.296-.148.157-.284.325-.425.488-.125.143-.25.286-.373.431A.153.153 0 019.89 24H8.762a.316.316 0 00.016-.042c.028-.09.085-.172.083-.28-.091-.018-.162.001-.212.077a4.45 4.45 0 00-.136.215c-.01.016-.024.03-.042.03h-.093c-.019 0-.029-.022-.017-.037.071-.088.14-.178.209-.268.001-.002-.006-.012-.012-.024-.014.004-.03.006-.045.013-.176.09-.352.181-.527.274a.363.363 0 01-.168.042H5.202c-.026 0-.039-.036-.019-.053.21-.178.402-.374.558-.605.335-.496.538-1.047.667-1.629.004-.02-.003-.043-.006-.091-.037.048-.059.072-.076.1a1.943 1.943 0 01-.334.415c-.28.258-.59.448-.983.464-.297.012-.588 0-.865-.127-.46-.21-.722-.57-.794-1.072-.025-.17-.017-.171-.182-.219A3.513 3.513 0 011.97 20.6a2.286 2.286 0 01-.808-1.13 3.569 3.569 0 01-.16-1.245c.002-.034.016-.067.024-.1.032.023.046.043.05.066.033.153.059.308.096.46.086.355.257.664.516.92.258.256.571.419.91.532.358.118.717.138 1.07-.016a1.89 1.89 0 00.621-.452c.328-.348.533-.76.648-1.223.009-.034.005-.071.007-.11-.015.006-.026.006-.03.011-.031.05-.064.1-.093.152-.284.502-.679.887-1.196 1.135-.351.17-.718.255-1.11.159a1.607 1.607 0 01-.971-.64 2.006 2.006 0 01-.368-.924 2.903 2.903 0 01.02-.886c.05-.439.466-1.17.742-1.271-.02.063-.035.112-.053.16-.043.116-.097.227-.13.345a1.901 1.901 0 00-.05.82c.033.212.09.416.204.6.147.236.346.407.62.465.11.023.225.014.338.018a.576.576 0 00.386-.131c.164-.128.282-.292.366-.481.168-.375.24-.777.309-1.179.05-.296.093-.594.133-.893.039-.281.071-.563.104-.845.026-.232.048-.464.074-.696.024-.228.052-.455.076-.683.024-.227.047-.455.069-.683.013-.14.022-.28.034-.42l.037-.417c.022-.25.041-.5.065-.748.008-.082-.02-.132-.09-.177a2.46 2.46 0 01-.492-.418c-.1-.109-.188-.228-.282-.342-.035-.042-.056-.097-.116-.118a2.084 2.084 0 00.275.597c.06.092.131.176.196.265.063.086.182.115.234.226-.028.003-.046.01-.06.006a4.74 4.74 0 01-.22-.057 2.71 2.71 0 01-1.287-.819c-.435-.487-.656-1.076-.71-1.723a5.206 5.206 0 01.014-1.06c.072-.602.22-1.186.45-1.745.155-.376.338-.741.526-1.102.205-.393.466-.75.765-1.076.512-.559 1.104-1.024 1.726-1.448.717-.49 1.478-.898 2.277-1.233C8.244.828 8.767.632 9.31.494c.655-.166 1.31-.33 1.982-.415.229-.03.458-.058.688-.07z"
        />
      </svg>
    ),
  },
];

export const AiAgentsView: React.FC<AiAgentsViewProps> = ({
  snapshot,
  bridgeStatus,
  onStartBridge,
  onStopBridge,
  onProbeBridge,
  onToggleAutoStartBridge,
  onBatchSaveFromAgentSimulator,
  onRevertAudit,
  onApproveDelete,
  onRejectDelete,
  onExportSkillFile,
}) => {
  const [selectedAgent, setSelectedAgent] = useState<
    "antigravity" | "claude-code" | "hermes"
  >("antigravity");
  const [portInput, setPortInput] = useState<number>(
    bridgeStatus.port || snapshot.settings.agentApiPort || 7420
  );
  const [isTogglingBridge, setIsTogglingBridge] = useState(false);
  const [probeMessage, setProbeMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!bridgeStatus.running) {
      const syncedPort =
        bridgeStatus.port || snapshot.settings.agentApiPort || 7420;
      setPortInput(syncedPort);
    }
  }, [bridgeStatus.running, bridgeStatus.port, snapshot.settings.agentApiPort]);

  const [chatInput, setChatInput] = useState("");
  const [chatFeedback, setChatFeedback] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [skillExportMsg, setSkillExportMsg] = useState<string | null>(null);

  const pendingDeletes = snapshot.transactions.filter((t) => t.pendingDelete);
  const bridgeToken =
    bridgeStatus.token ||
    snapshot.settings.agentApiToken ||
    "fl_local_token";

  const mcpScriptPath =
    bridgeStatus.mcpServerPath ||
    "<path-to-FlowLedger>\\agent-bridge\\mcp-server.mjs";

  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        flowledger: {
          command: "node",
          args: [mcpScriptPath],
          env: {
            FLOWLEDGER_PORT: String(portInput),
            FLOWLEDGER_TOKEN: bridgeToken,
          },
        },
      },
    },
    null,
    2
  );

  const dynamicSkillMarkdown = `---
name: flowledger
description: Log personal expenses, income, friend transfers/refunds, and credit card / Pay Later bill settlements, or query budgets and unsettled dues in FlowLedger.
---

# FlowLedger AI Agent Skill (${selectedAgent})

## Live User Context
- Storage Folder: ${snapshot.settings.storageFolder}
- Local HTTP API: http://127.0.0.1:${portInput}
- Local Bearer Token: \`${bridgeToken}\`
- Categories: ${snapshot.categories.map((c) => c.name).join(", ")}
- Payment Methods & Cards: ${snapshot.paymentMethods
    .map((p) => `${p.name} (${p.methodGroup})`)
    .join(", ")}
- Saved Sources: ${
    snapshot.sources
      .slice(0, 25)
      .map((s) => s.name)
      .join(", ") || "None yet"
  }

## Fetching Live Context (Authenticated)
\`\`\`bash
curl http://127.0.0.1:${portInput}/api/context \\
  -H "Authorization: Bearer ${bridgeToken}"
\`\`\`

## Logging Transactions via HTTP API
\`\`\`bash
curl -X POST http://127.0.0.1:${portInput}/api/agent/log \\
  -H "Authorization: Bearer ${bridgeToken}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "agentName": "${selectedAgent}",
    "transactions": [
      {
        "amount": 340,
        "txType": "Expense",
        "sourceName": "City Bistro",
        "paymentMethodName": "UPI",
        "notes": "Logged via ${selectedAgent}"
      }
    ]
  }'
\`\`\`
`;

  const copyToClipboard = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  const handleToggleBridge = async () => {
    setIsTogglingBridge(true);
    setProbeMessage(null);
    try {
      if (bridgeStatus.running) {
        await onStopBridge();
      } else {
        await onStartBridge(portInput);
      }
    } catch (err) {
      setProbeMessage(`Bridge error: ${String(err)}`);
    } finally {
      setIsTogglingBridge(false);
    }
  };

  const handleTestHealth = async () => {
    const msg = await onProbeBridge();
    setProbeMessage(msg);
  };

  const handleSimulateAgentChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const clauses = chatInput
      .split(/\s+and\s+|;|\n/i)
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedItems: SaveTransactionInput[] = [];

    for (const clause of clauses) {
      const amtMatch = clause.match(
        /(\d+(?:\.\d+)?(?:\s*[+*/-]\s*\d+(?:\.\d+)?)*)/
      );
      if (!amtMatch) continue;
      const mathRes = evaluateInlineMath(amtMatch[1]);
      if (!mathRes.isValid || mathRes.value <= 0) continue;

      const srcMatch = clause.match(
        /(?:on|at|for|from|to)\s+([A-Za-z0-9\s&._-]+?)(?:\s+via|\s+using|\s+by|\s+in|$)/i
      );
      const sourceName = srcMatch ? srcMatch[1].trim() : "Chat Entry";

      const pmMatch = clause.match(/(?:via|using|by)\s+([A-Za-z0-9\s&._-]+)$/i);
      const pmQuery = pmMatch ? pmMatch[1].trim().toLowerCase() : "upi";
      const matchedPm =
        snapshot.paymentMethods.find((p) =>
          p.name.toLowerCase().includes(pmQuery)
        ) || snapshot.paymentMethods[0];

      const lower = clause.toLowerCase();
      const txType =
        lower.includes("settle") || lower.includes("paid bill")
          ? "BillSettlement"
          : lower.includes("salary") ||
            lower.includes("earned") ||
            lower.includes("received income")
          ? "Income"
          : lower.includes("refund") || lower.includes("cashback")
          ? "OtherIn"
          : "Expense";

      parsedItems.push({
        timestamp: getNowIsoLocal(),
        amount: mathRes.value,
        rawExpression: mathRes.hasOperators ? mathRes.normalizedExpr : null,
        currency: snapshot.settings.defaultCurrency,
        txType,
        sourceName,
        paymentMethodId: matchedPm?.id,
        paymentMethodName: matchedPm?.name,
        notes: `Chat: "${clause}"`,
        createdBy: `agent:${selectedAgent}`,
      });
    }

    if (parsedItems.length === 0) {
      setChatFeedback(
        "Could not detect a valid amount. Try: Spent 340 at City Bistro via UPI and 1200 at Online Store via Pay Later"
      );
      return;
    }

    await onBatchSaveFromAgentSimulator(selectedAgent, parsedItems);
    setChatFeedback(
      `Logged ${parsedItems.length} entry(s) via ${selectedAgent}: ${parsedItems
        .map(
          (i) =>
            `${formatCurrency(i.amount, snapshot.settings.defaultCurrency)} at ${
              i.sourceName
            } (${i.paymentMethodName})`
        )
        .join(" + ")}`
    );
    setChatInput("");
  };

  return (
    <div className="fl-stack">
      {/* 1. AI Agent Bridge Header & Instrument Cards */}
      <SurfaceCard
        glow={bridgeStatus.running ? "emerald" : "none"}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[0.9375rem] font-semibold tracking-tight text-slate-900 dark:text-white">
                Connect your AI Agent instruments
              </h2>
              <StatusPill
                tone={bridgeStatus.running ? "emerald" : "neutral"}
                dot
              >
                <span className="tabular-nums whitespace-nowrap">
                  {bridgeStatus.running
                    ? `Live :${bridgeStatus.port}`
                    : `Stopped (Port ${portInput})`}
                </span>
              </StatusPill>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Start the local HTTP bridge or connect via stdio MCP so your AI
              coding & chat assistants can log transactions and query cash flow.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-zinc-400 font-medium">
                Port:
              </span>
              <input
                type="number"
                value={portInput}
                disabled={bridgeStatus.running}
                onChange={(e) => setPortInput(Number(e.target.value) || 7420)}
                aria-label="Agent bridge port"
                className="w-20 h-9 px-2.5 rounded-xl orven-input text-xs tabular-nums disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </label>

            <ActionButton
              variant={bridgeStatus.running ? "danger" : "pearl"}
              size="md"
              disabled={isTogglingBridge}
              title={
                bridgeStatus.running
                  ? `Stop local HTTP Agent Bridge on 127.0.0.1:${bridgeStatus.port}`
                  : `Start local HTTP Agent Bridge on 127.0.0.1:${portInput}`
              }
              onClick={handleToggleBridge}
            >
              {bridgeStatus.running ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop Agent Bridge</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Start Agent Bridge</span>
                </>
              )}
            </ActionButton>

            <ActionButton
              variant="glass"
              size="md"
              title="Verify the local HTTP Agent Bridge responds on /api/health"
              onClick={handleTestHealth}
            >
              <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Probe Health</span>
            </ActionButton>
          </div>
        </div>

        {/* 3 Clean Instrument Cards (Antigravity, Claude Code, Hermes) */}
        <div className="fl-grid-3 gap-3">
          {AGENT_INSTRUMENTS.map((inst, idx) => {
            const active = selectedAgent === inst.id;
            return (
              <button
                type="button"
                key={inst.id}
                onClick={() => setSelectedAgent(inst.id)}
                aria-pressed={active}
                title={`${inst.name} — ${inst.subtitle}`}
                className={`w-full text-left p-3.5 rounded-xl cursor-pointer transition-all flex items-center justify-between gap-3 focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 ${
                  idx === 2 ? "fl-span-full-md" : ""
                } ${
                  active
                    ? "bg-white dark:bg-[#1e2330] shadow-sm dark:shadow-[0_4px_16px_-4px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)]"
                    : "bg-slate-100/70 dark:bg-white/[0.025] hover:bg-slate-200/60 dark:hover:bg-white/[0.05]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-[#090b0e] flex items-center justify-center shrink-0">
                    {inst.logo}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {inst.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 leading-snug truncate">
                      {inst.subtitle}
                    </div>
                  </div>
                </div>

                {active ? (
                  <StatusPill tone="emerald" dot>
                    Active
                  </StatusPill>
                ) : (
                  <span className="text-xs font-medium text-slate-400 dark:text-zinc-500 shrink-0">
                    Select
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.055] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={snapshot.settings.agentApiEnabled}
                onChange={(e) => onToggleAutoStartBridge(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              Automatically start the AI Agent Bridge when FlowLedger launches
            </label>

            <div className="inline-flex items-center gap-1.5 max-w-full min-w-0 px-2.5 py-1 rounded-lg bg-slate-100/80 dark:bg-white/[0.03]">
              <KeyRound className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-slate-500 dark:text-zinc-400 shrink-0">
                Token:
              </span>
              <code className="font-mono text-slate-800 dark:text-zinc-200 select-all truncate min-w-0">
                {bridgeToken}
              </code>
              <button
                type="button"
                onClick={() => copyToClipboard("token", bridgeToken)}
                title="Copy bearer token"
                className="ml-1 text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer font-medium shrink-0"
              >
                {copiedKey === "token" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
          {probeMessage && (
            <span
              className={`font-mono min-w-0 break-all ${
                probeMessage.startsWith("Bridge error")
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {probeMessage}
            </span>
          )}
        </div>
      </SurfaceCard>

      {/* 2. Natural-Language Multi-Item Entry Bar */}
      <form onSubmit={handleSimulateAgentChat}>
        <SurfaceCard className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-[0.9375rem] tracking-tight text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Quick Natural-Language Entry (Simulates {selectedAgent})
            </span>
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              Auto-resolves saved source to default category and payment method
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <OrvenInput
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onClear={() => setChatInput("")}
              clearTitle="Clear prompt"
              placeholder="e.g. Spent 250 at Coffee Shop via UPI and 1499 at Online Store via Pay Later"
              aria-label="Natural-language transaction entry"
              containerClassName="flex-1 min-w-0"
            />
            <ActionButton
              type="submit"
              variant="pearl"
              size="lg"
              disabled={!chatInput.trim()}
              title="Parse natural-language prompt and log matching transactions (Enter)"
              className="whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>Parse & Log</span>
            </ActionButton>
          </div>

          {chatFeedback && (
            <div
              className={`p-3 rounded-xl text-xs font-medium break-words ${
                chatFeedback.startsWith("Could not")
                  ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              }`}
            >
              {chatFeedback}
            </div>
          )}
        </SurfaceCard>
      </form>

      {/* 3. Pending Agent Deletion Approvals Queue */}
      {pendingDeletes.length > 0 && (
        <SurfaceCard glow="rose" className="space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-4 h-4" />
            Pending Agent Deletion Confirmations ({pendingDeletes.length})
          </div>
          {pendingDeletes.map((tx) => (
            <div
              key={tx.id}
              className="flex flex-wrap items-center justify-between gap-2 bg-rose-500/[0.06] p-3.5 rounded-xl text-sm"
            >
              <div className="min-w-0 flex-1">
                <span
                  className="font-semibold text-slate-900 dark:text-white"
                  title={tx.sourceName}
                >
                  {tx.sourceName}
                </span>{" "}
                ·{" "}
                <span className="tabular-nums whitespace-nowrap font-semibold text-slate-900 dark:text-white">
                  {formatCurrency(tx.amount, tx.currency)}
                </span>{" "}
                <span className="text-slate-500 dark:text-zinc-400">
                  ({tx.timestamp.replace("T", " ")} · {tx.categoryName})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ActionButton
                  variant="danger"
                  size="sm"
                  onClick={() => onApproveDelete(tx.id)}
                >
                  Confirm Delete
                </ActionButton>
                <ActionButton
                  variant="glass"
                  size="sm"
                  onClick={() => onRejectDelete(tx.id)}
                >
                  Keep Entry
                </ActionButton>
              </div>
            </div>
          ))}
        </SurfaceCard>
      )}

      {/* 4. MCP Config & SKILL.md Exporter */}
      <div className="fl-grid-2 fl-grid-gap">
        <SurfaceCard className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
              <Terminal className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              MCP Server Configuration
            </div>
            <ActionButton
              variant="glass"
              size="sm"
              onClick={() => copyToClipboard("mcp", mcpConfigJson)}
            >
              {copiedKey === "mcp" ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />{" "}
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy JSON
                </>
              )}
            </ActionButton>
          </div>
          <pre className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-[#090b0e] text-slate-700 dark:text-zinc-300 font-mono text-xs whitespace-pre-wrap break-all overflow-y-auto max-h-52">
            {mcpConfigJson}
          </pre>
        </SurfaceCard>

        <SurfaceCard className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
              <FileCode2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Live Context Skill File (SKILL.md)
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <ActionButton
                variant="glass"
                size="sm"
                onClick={() => copyToClipboard("skill", dynamicSkillMarkdown)}
              >
                {copiedKey === "skill" ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />{" "}
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy Skill
                  </>
                )}
              </ActionButton>
              <ActionButton
                variant="glass"
                size="sm"
                onClick={async () => {
                  const savedPath = await onExportSkillFile(
                    "",
                    dynamicSkillMarkdown
                  );
                  setSkillExportMsg(`Saved to ${savedPath}`);
                }}
              >
                Save to Storage Folder
              </ActionButton>
            </div>
          </div>
          {skillExportMsg && (
            <div className="text-xs text-emerald-600 dark:text-emerald-400 font-mono break-all">
              {skillExportMsg}
            </div>
          )}
          <pre className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-[#090b0e] text-slate-700 dark:text-zinc-300 font-mono text-xs whitespace-pre-wrap break-words max-h-52 overflow-y-auto">
            {dynamicSkillMarkdown}
          </pre>
        </SurfaceCard>
      </div>

      {/* 5. Vertical Audit Trail Timeline with 1-Click Undo */}
      <SurfaceCard className="space-y-4">
        <SectionHeader
          title="Agent Audit Trail — Where did each entry come from?"
          description="Complete timeline of AI agent mutations with 1-click snapshot revert."
          actions={
            <StatusPill tone="neutral">
              {snapshot.auditLog.length} events
            </StatusPill>
          }
        />

        {snapshot.auditLog.length === 0 ? (
          <EmptyStateBox
            icon={<Bot className="w-4 h-4" />}
            title="No AI agent activity recorded yet"
            subtitle="Transactions logged via Antigravity, Claude Code, Hermes, or the natural-language entry bar above will appear here with 1-click undo."
          />
        ) : (
          <div className="relative pl-4 space-y-5 before:content-[''] before:absolute before:left-[0.4375rem] before:top-2 before:bottom-2 before:w-[1.5px] before:bg-slate-200 dark:before:bg-white/[0.1]">
            {snapshot.auditLog.map((entry) => (
              <div
                key={entry.id}
                className={`relative pl-5 flex flex-wrap items-start justify-between gap-3 ${
                  entry.isReverted ? "opacity-45 line-through" : ""
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-4 ring-white dark:ring-[#13161b] absolute -left-[0.8125rem] top-1.5" />

                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                      {entry.timestamp.replace("T", " · ")}
                    </span>
                    <StatusPill tone="emerald">{entry.agentName}</StatusPill>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-300 font-mono text-[0.6875rem]">
                      event:{entry.actionType}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                    {entry.summary}
                  </div>
                </div>

                {!entry.isReverted ? (
                  <ActionButton
                    variant="glass"
                    size="sm"
                    onClick={() => onRevertAudit(entry.id)}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Undo Event</span>
                  </ActionButton>
                ) : (
                  <span className="text-xs text-slate-400 dark:text-zinc-500 italic whitespace-nowrap">
                    Reverted
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
};
