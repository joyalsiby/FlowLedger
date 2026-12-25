import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bold,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code,
  Copy,
  ExternalLink,
  Eye,
  Info,
  Italic,
  Link2,
  List,
  Pencil,
  Scissors,
  Strikethrough,
  Unlink,
  X,
} from "lucide-react";
import {
  findMarkdownLinkAtSelection,
  isSafeLinkUrl,
  MarkdownLinkMatch,
  normalizePastedUrl,
  parseInlineMarkdown,
  pasteUrlOntoSelection,
  replaceMarkdownLink,
  unlinkMarkdownLink,
  wrapMarkdownSelection,
} from "../../utils/markdown";
import { openExternalUrl } from "../../utils/releaseNotes";

/**
 * ============================================================================
 * FlowLedger Reusable Component & Element Library (Orven Design System)
 * ============================================================================
 * Central source of truth for cards, ambient surfaces, satin pearl buttons,
 * recessed segmented tabs, clearable inputs, quiet tactile icon buttons,
 * LED meters, trend indicators, formula badges, borderless status pills,
 * interactive trajectory bar charts, donut ring charts, and rhythm matrices.
 */

/**
 * ============================================================================
 * Workspace Layout Context (Container-Aware & Zoom-Normalized Breakpoints)
 * ============================================================================
 * Tracks logical workspace width (physical width normalized by root font scale)
 * in discrete tiers so views only re-render when crossing a layout breakpoint.
 */
export type WorkspaceTier = "xs" | "sm" | "md" | "lg" | "xl";

export interface WorkspaceLayoutInfo {
  tier: WorkspaceTier;
  isCompactWidth: boolean; // < 480 logical px (< 30rem)
  isNarrow: boolean; // < 680 logical px (< 42.5rem)
  isMedium: boolean; // < 920 logical px (< 57.5rem)
}

function tierFromLogicalWidth(logicalWidth: number): WorkspaceTier {
  if (logicalWidth < 480) return "xs";
  if (logicalWidth < 680) return "sm";
  if (logicalWidth < 920) return "md";
  if (logicalWidth < 1184) return "lg";
  return "xl";
}

function makeLayoutInfo(tier: WorkspaceTier): WorkspaceLayoutInfo {
  return {
    tier,
    isCompactWidth: tier === "xs",
    isNarrow: tier === "xs" || tier === "sm",
    isMedium: tier === "xs" || tier === "sm" || tier === "md",
  };
}

const WorkspaceLayoutContext = createContext<WorkspaceLayoutInfo>(
  makeLayoutInfo("xl")
);

export function useWorkspaceLayout(): WorkspaceLayoutInfo {
  return useContext(WorkspaceLayoutContext);
}

export const WorkspaceLayoutProvider: React.FC<{
  targetRef: React.RefObject<HTMLElement | null>;
  uiScale?: number;
  children: React.ReactNode;
}> = ({ targetRef, uiScale = 100, children }) => {
  const [tier, setTier] = useState<WorkspaceTier>(() => {
    if (typeof window === "undefined") return "xl";
    const scaleFactor = Math.max(0.5, uiScale / 100);
    return tierFromLogicalWidth(window.innerWidth / scaleFactor);
  });

  useEffect(() => {
    const el = targetRef.current;
    const measure = () => {
      const rootPx =
        parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const scaleFactor = Math.max(0.5, rootPx / 16);
      const pxWidth = el ? el.clientWidth : window.innerWidth;
      const nextTier = tierFromLogicalWidth(pxWidth / scaleFactor);
      setTier((prev) => (prev === nextTier ? prev : nextTier));
    };

    measure();
    const ro =
      el && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measure)
        : null;
    if (ro && el) ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [targetRef, uiScale]);

  const value = React.useMemo(() => makeLayoutInfo(tier), [tier]);

  return (
    <WorkspaceLayoutContext.Provider value={value}>
      {children}
    </WorkspaceLayoutContext.Provider>
  );
};

export type GlowVariant = "none" | "emerald" | "amber" | "rose";

interface SurfaceCardProps {
  children: React.ReactNode;
  glow?: GlowVariant;
  className?: string;
  noPadding?: boolean;
  kpi?: boolean;
}

export const SurfaceCard: React.FC<SurfaceCardProps> = ({
  children,
  glow = "none",
  className = "",
  noPadding = false,
  kpi = false,
}) => {
  const glowClass =
    glow === "emerald"
      ? "orven-glow-emerald"
      : glow === "amber"
      ? "orven-glow-amber"
      : glow === "rose"
      ? "orven-glow-rose"
      : "";

  return (
    <div
      className={`orven-card rounded-2xl min-w-0 ${glowClass} ${
        kpi ? "fl-kpi-surface" : ""
      } ${noPadding ? "" : "fl-panel"} ${className}`}
    >
      {children}
    </div>
  );
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "pearl" | "glass" | "emerald" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  children: React.ReactNode;
}

export const ActionButton: React.FC<ButtonProps> = ({
  variant = "glass",
  size = "md",
  className = "",
  type = "button",
  children,
  ...restProps
}) => {
  const hasCustomPx = /\b!?px-/.test(className) || /\b!?p-/.test(className);
  const hasCustomHeight = /\b!?h-/.test(className);
  const sizeClass =
    size === "sm"
      ? `${hasCustomHeight ? "" : "h-8"} ${
          hasCustomPx ? "" : "px-2.5"
        } text-xs font-medium rounded-lg gap-1.5`
      : size === "lg"
      ? `${hasCustomHeight ? "text-sm" : "fl-input"} ${
          hasCustomPx ? "" : "px-4"
        } font-medium rounded-xl gap-2`
      : `${hasCustomHeight ? "" : "h-9"} ${
          hasCustomPx ? "" : "px-3"
        } text-xs font-medium rounded-xl gap-1.5`;

  const variantClass =
    variant === "pearl"
      ? "orven-btn-pearl font-semibold"
      : variant === "emerald"
      ? "bg-emerald-500/15 hover:bg-emerald-500/[0.22] text-emerald-700 dark:bg-emerald-400/15 dark:hover:bg-emerald-400/[0.22] dark:text-emerald-300 font-semibold"
      : variant === "danger"
      ? "bg-rose-500/[0.12] hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 font-medium"
      : variant === "ghost"
      ? "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
      : "orven-btn-glass";

  return (
    <button
      {...restProps}
      type={type}
      className={`inline-flex items-center justify-center shrink-0 whitespace-nowrap cursor-pointer select-none transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 focus-visible:ring-offset-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 ${sizeClass} ${variantClass} ${className}`}
    >
      {children}
    </button>
  );
};

/**
 * Reusable Quiet Tactile Icon Action Button (Edit, Delete, Duplicate, Pause/Play)
 * Designed without harsh 1px solid boxes around every row button.
 */
interface IconActionButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "glass" | "pearl" | "emerald" | "danger" | "amber" | "ghost";
  size?: "xs" | "sm" | "md";
  children: React.ReactNode;
}

export const IconActionButton: React.FC<IconActionButtonProps> = ({
  variant = "glass",
  size = "md",
  className = "",
  type = "button",
  children,
  ...restProps
}) => {
  const hasCustomSize = /\b!?[wh]-/.test(className);
  const sizeClass =
    size === "xs"
      ? `${hasCustomSize ? "" : "w-6 h-6"} rounded-md`
      : size === "sm"
      ? `${hasCustomSize ? "" : "w-7 h-7"} rounded-lg`
      : `${hasCustomSize ? "" : "w-8 h-8"} rounded-lg`;

  const variantClass =
    variant === "pearl"
      ? "bg-slate-900 text-white hover:bg-slate-800 dark:bg-white/[0.09] dark:hover:bg-white/[0.15] dark:text-zinc-100"
      : variant === "emerald"
      ? "bg-emerald-500/[0.12] hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
      : variant === "danger"
      ? "text-slate-400 dark:text-zinc-500 hover:bg-rose-500/[0.12] hover:text-rose-600 dark:hover:text-rose-400"
      : variant === "amber"
      ? "text-slate-400 dark:text-zinc-500 hover:bg-amber-500/[0.12] hover:text-amber-600 dark:hover:text-amber-300"
      : variant === "ghost"
      ? "text-slate-400 dark:text-zinc-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
      : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.07]";

  return (
    <button
      {...restProps}
      type={type}
      className={`${sizeClass} ${variantClass} inline-flex items-center justify-center shrink-0 cursor-pointer select-none transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  );
};

/**
 * Recessed Segmented Control (Period selector, chart modes, filters, tabs)
 * Uses an elevated dark/light surface pill for the active segment instead of blinding pearl or neon borders.
 */
export interface SegmentedTabItem<T extends string = string> {
  value: T;
  label: string;
  shortLabel?: string;
  dotColor?: string;
  badge?: string | number;
  title?: string;
}

interface SegmentedTabsProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedTabItem<T>[];
  size?: "xs" | "sm" | "md";
  tone?: "pearl" | "emerald";
  compact?: boolean;
  scrollable?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function SegmentedTabs<T extends string = string>({
  value,
  onChange,
  options,
  size = "sm",
  tone = "pearl",
  compact = false,
  scrollable = false,
  ariaLabel,
  className = "",
}: SegmentedTabsProps<T>) {
  const containerSizeCls =
    size === "md"
      ? scrollable
        ? "h-9 rounded-xl"
        : "min-h-[2.25rem] rounded-xl"
      : scrollable
      ? "h-8 rounded-lg"
      : "min-h-[2rem] rounded-lg";

  const itemPad = compact
    ? `${scrollable ? "h-full" : "min-h-[1.5rem] py-0.5"} px-2 rounded-md text-[0.6875rem] leading-none`
    : size === "xs"
    ? `${scrollable ? "h-full" : "min-h-[1.5rem] py-0.5"} px-2.5 rounded-md text-[0.6875rem] leading-none`
    : size === "md"
    ? `${scrollable ? "h-full" : "min-h-[1.75rem] py-1"} px-3 rounded-lg text-xs leading-none`
    : `${scrollable ? "h-full" : "min-h-[1.5rem] py-0.5"} px-2.5 rounded-md text-xs leading-none`;

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex ${
        scrollable
          ? "flex-nowrap max-w-full overflow-x-auto no-scrollbar"
          : "flex-wrap max-w-full"
      } items-center gap-0.5 p-[0.1875rem] ${containerSizeCls} bg-slate-200/70 dark:bg-[#090b0e] border border-slate-300/40 dark:border-white/[0.055] ${className}`}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        const activeCls =
          tone === "emerald"
            ? "bg-emerald-500/15 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300 font-semibold shadow-sm"
            : "bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:bg-[#1e222b] dark:text-white dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.07)] font-semibold";
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            title={opt.title || opt.label}
            className={`${itemPad} shrink-0 inline-flex items-center justify-center gap-1.5 font-medium whitespace-nowrap cursor-pointer select-none transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 ${
              active
                ? activeCls
                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
            }`}
          >
            {opt.dotColor && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: opt.dotColor }}
              />
            )}
            <span>{compact && opt.shortLabel ? opt.shortLabel : opt.label}</span>
            {opt.badge !== undefined && (
              <span className="px-1.5 py-0.5 rounded text-[0.625rem] leading-none tabular-nums bg-black/5 dark:bg-white/[0.08]">
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Reusable Orven Input with optional leading icon, trailing icon, and inline clear (×) button
 */
interface OrvenInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: "sm" | "md" | "lg";
  leftIcon?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  onClear?: () => void;
  clearTitle?: string;
  containerClassName?: string;
  inputRef?: React.RefObject<HTMLInputElement>;
  hasError?: boolean;
}

export const OrvenInput: React.FC<OrvenInputProps> = ({
  size = "lg",
  leftIcon,
  rightAdornment,
  onClear,
  clearTitle = "Clear input",
  containerClassName = "",
  className = "",
  inputRef,
  hasError = false,
  value,
  ...restProps
}) => {
  const hasValue =
    value !== undefined && value !== null && String(value).length > 0;
  const showClear = Boolean(onClear && hasValue && !restProps.disabled);

  const sizeCls =
    size === "sm"
      ? "h-8 text-xs rounded-lg"
      : size === "md"
      ? "h-9 text-xs rounded-xl"
      : "fl-input rounded-xl";

  const plCls = leftIcon ? "pl-9" : "pl-3";
  const prCls =
    showClear && rightAdornment
      ? "pr-14"
      : showClear || rightAdornment
      ? "pr-8"
      : "pr-3";

  return (
    <div className={`relative flex items-center ${containerClassName}`}>
      {leftIcon && (
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none flex items-center">
          {leftIcon}
        </span>
      )}
      <input
        ref={inputRef}
        value={value}
        {...restProps}
        className={`w-full min-w-0 ${sizeCls} ${plCls} ${prCls} orven-input placeholder:text-slate-400 dark:placeholder:text-zinc-500 ${
          hasError ? "!border-rose-500/70 ring-2 ring-rose-500/20" : ""
        } ${className}`}
      />
      {showClear && (
        <button
          type="button"
          onClick={onClear}
          title={clearTitle}
          aria-label={clearTitle}
          className={`absolute ${
            rightAdornment ? "right-8" : "right-2.5"
          } top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-900 dark:text-zinc-500 dark:hover:text-white cursor-pointer transition-colors`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {rightAdornment && (
        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none flex items-center">
          {rightAdornment}
        </span>
      )}
    </div>
  );
};

/**
 * Standardized Section Header for Cards & Panels
 */
interface SectionHeaderProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  icon,
  title,
  description,
  badge,
  actions,
  className = "",
}) => (
  <div
    className={`flex flex-wrap items-center justify-between gap-2.5 ${className}`}
  >
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        {icon && (
          <span className="text-emerald-600 dark:text-emerald-400 shrink-0 flex items-center">
            {icon}
          </span>
        )}
        <h3 className="text-[0.9375rem] font-semibold tracking-tight text-slate-900 dark:text-white leading-snug break-words">
          {title}
        </h3>
        {badge}
      </div>
      {description && (
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
          {description}
        </p>
      )}
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {actions}
      </div>
    )}
  </div>
);

/**
 * Standardized Empty State Box
 */
export const EmptyStateBox: React.FC<{
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, icon, action, className = "" }) => (
  <div
    className={`py-10 px-4 text-center flex flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-zinc-500 ${className}`}
  >
    {icon && (
      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/[0.035] flex items-center justify-center text-slate-500 dark:text-zinc-400 mb-1">
        {icon}
      </div>
    )}
    <p className="text-sm font-medium text-slate-700 dark:text-zinc-300">
      {title}
    </p>
    {subtitle && <p className="text-xs max-w-md leading-relaxed">{subtitle}</p>}
    {action && <div className="mt-2">{action}</div>}
  </div>
);

/**
 * Precision Segmented Progress Meter
 * Renders a clean matrix of vertical ticks without harsh neon drop-shadows or outlined capsule labels.
 */
interface SegmentedMeterProps {
  percent: number; // 0 to 100+
  segments?: number;
  tone?: "auto" | "emerald" | "amber" | "rose" | "sky";
  label?: string;
}

export const SegmentedMeter: React.FC<SegmentedMeterProps> = ({
  percent,
  segments = 24,
  tone = "auto",
  label,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const activeCount =
    percent > 0
      ? Math.max(1, Math.round((clamped / 100) * segments))
      : 0;

  const resolvedTone =
    tone !== "auto"
      ? tone
      : percent >= 100
      ? "rose"
      : percent >= 80
      ? "amber"
      : "emerald";

  const getSegmentColor = (idx: number) => {
    if (idx >= activeCount) {
      return "bg-slate-200/80 dark:bg-white/[0.065]";
    }
    if (resolvedTone === "emerald") return "bg-emerald-500 dark:bg-emerald-400";
    if (resolvedTone === "amber") return "bg-amber-500 dark:bg-amber-400";
    if (resolvedTone === "rose") return "bg-rose-500 dark:bg-rose-400";
    if (resolvedTone === "sky") return "bg-sky-500 dark:bg-sky-400";
    return "bg-emerald-500 dark:bg-emerald-400";
  };

  const labelToneCls =
    resolvedTone === "rose"
      ? "text-rose-600 dark:text-rose-400"
      : resolvedTone === "amber"
      ? "text-amber-600 dark:text-amber-300"
      : resolvedTone === "sky"
      ? "text-sky-600 dark:text-sky-300"
      : "text-emerald-600 dark:text-emerald-400";

  return (
    <div className="flex items-center gap-2.5">
      <div
        className="flex items-center gap-[0.125rem] flex-1"
        title={`${Math.round(percent)}%`}
      >
        {Array.from({ length: segments }).map((_, idx) => (
          <div
            key={idx}
            className={`h-2 flex-1 min-w-[0.125rem] max-w-[0.625rem] rounded-[0.09375rem] transition-colors ${getSegmentColor(
              idx
            )}`}
          />
        ))}
      </div>
      {label && (
        <span
          className={`shrink-0 whitespace-nowrap tabular-nums text-[0.6875rem] font-semibold leading-none ${labelToneCls}`}
        >
          {label}
        </span>
      )}
    </div>
  );
};

/**
 * Clean Inline Trend & Metadata Indicator (No boxy bordered arrows or fake up-arrows on neutral states)
 */
interface TrendBadgeProps {
  direction: "up" | "down" | "neutral";
  positiveIsGood?: boolean;
  text: string;
  subtext?: string;
}

export const TrendBadge: React.FC<TrendBadgeProps> = ({
  direction,
  positiveIsGood = true,
  text,
  subtext,
}) => {
  const isNeutral = direction === "neutral";
  const isGood = isNeutral
    ? true
    : direction === "up"
    ? positiveIsGood
    : !positiveIsGood;

  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs min-w-0">
      <span className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
        {isNeutral ? (
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-zinc-500 shrink-0" />
        ) : (
          <span
            className={`inline-flex items-center justify-center shrink-0 ${
              isGood
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {direction === "down" ? (
              <ArrowDownRight className="w-3.5 h-3.5 stroke-[2.25]" />
            ) : (
              <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.25]" />
            )}
          </span>
        )}
        <span
          className={`font-medium tabular-nums whitespace-nowrap ${
            isNeutral
              ? "text-slate-700 dark:text-zinc-300"
              : isGood
              ? "text-emerald-700 dark:text-emerald-300"
              : "text-rose-600 dark:text-rose-300"
          }`}
        >
          {text}
        </span>
      </span>
      {subtext && (
        <span
          className="text-slate-400 dark:text-zinc-500 min-w-0 leading-snug break-words"
          title={subtext}
        >
          {subtext}
        </span>
      )}
    </div>
  );
};

/**
 * Soft Borderless Semantic Status Badge (`Expense`, `Income`, `Settlement`, `Good`)
 * Replaces harsh 1px neon-outlined rounded-full capsules with subtle rounded-md surface badges.
 */
interface StatusPillProps {
  tone: "emerald" | "amber" | "rose" | "sky" | "neutral";
  children: React.ReactNode;
  dot?: boolean;
  title?: string;
}

export const StatusPill: React.FC<StatusPillProps> = ({
  tone,
  children,
  dot = false,
  title,
}) => {
  const styles =
    tone === "emerald"
      ? "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"
      : tone === "amber"
      ? "bg-amber-500/10 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300"
      : tone === "rose"
      ? "bg-rose-500/10 text-rose-600 dark:bg-rose-400/10 dark:text-rose-300"
      : tone === "sky"
      ? "bg-sky-500/10 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300"
      : "bg-slate-200/70 dark:bg-white/[0.055] text-slate-600 dark:text-zinc-300";

  const dotColor =
    tone === "emerald"
      ? "bg-emerald-500 dark:bg-emerald-400"
      : tone === "amber"
      ? "bg-amber-500 dark:bg-amber-400"
      : tone === "rose"
      ? "bg-rose-500 dark:bg-rose-400"
      : tone === "sky"
      ? "bg-sky-500 dark:bg-sky-400"
      : "bg-zinc-400";

  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[0.6875rem] font-medium whitespace-nowrap shrink-0 ${styles}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />}
      {children}
    </span>
  );
};

/**
 * Borderless Trust-Layer Formula Badge (`fx 250 + 120 * 2 = ₹490.00`)
 */
export const FormulaBadge: React.FC<{
  expression: string;
  result?: string;
}> = ({ expression, result }) => (
  <span className="inline-flex items-center gap-1.5 max-w-full px-2 py-0.5 rounded-md bg-emerald-500/[0.08] text-[0.6875rem] font-mono">
    <span className="text-emerald-600/70 dark:text-emerald-400/70 italic font-serif shrink-0">
      fx
    </span>
    {expression && (
      <span
        className="text-emerald-700 dark:text-emerald-300 truncate"
        title={expression}
      >
        {expression}
      </span>
    )}
    {result && (
      <>
        {expression && <span className="text-zinc-500">=</span>}
        <span className="text-slate-900 dark:text-white font-semibold">
          {result}
        </span>
      </>
    )}
  </span>
);

/**
 * Orven Card Header with Title + Info Tooltip Icon
 */
export const KpiCardHeader: React.FC<{
  title: string;
  tooltip?: string;
}> = ({ title, tooltip }) => (
  <div className="flex items-start justify-between gap-2 text-xs font-medium text-slate-500 dark:text-zinc-400 min-w-0">
    <span className="leading-snug line-clamp-2 min-w-0" title={title}>
      {title}
    </span>
    {tooltip && (
      <span
        title={tooltip}
        aria-label={tooltip}
        className="shrink-0 text-slate-400 dark:text-zinc-600 hover:text-slate-600 dark:hover:text-zinc-400 cursor-help transition-colors"
      >
        <Info className="w-3.5 h-3.5" />
      </span>
    )}
  </div>
);

/**
 * ============================================================================
 * Orven Interactive Trajectory Bar Chart (Library Component)
 * ============================================================================
 */
export interface OrvenBarChartBucket {
  key: string;
  label: string;
  fullLabel: string;
  primaryValue: number; // Expense or Total Outflow
  secondaryValue: number; // Income (when comparing)
  expense: number;
  income: number;
  otherOut: number;
  otherIn: number;
  isHighlight?: boolean;
}

interface OrvenTrajectoryChartProps {
  buckets: OrvenBarChartBucket[];
  maxVal: number;
  targetValue?: number;
  showSecondary?: boolean;
  primaryLabel: string;
  secondaryLabel?: string;
  formatValue: (val: number) => string;
  formatAxisLabel: (val: number) => string;
}

export const OrvenTrajectoryChart: React.FC<OrvenTrajectoryChartProps> = ({
  buckets,
  maxVal,
  targetValue,
  showSecondary = false,
  primaryLabel,
  secondaryLabel = "Income",
  formatValue,
  formatAxisLabel,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { isCompactWidth } = useWorkspaceLayout();

  const count = Math.max(1, buckets.length);
  const plotLeft = 48;
  const plotRight = 626;
  const plotW = plotRight - plotLeft;
  const baselineY = 180;
  const plotH = 140;
  const slotW = plotW / count;

  const activeIdx =
    hoveredIdx !== null
      ? hoveredIdx
      : buckets.findIndex((b) => b.isHighlight && b.primaryValue > 0);
  const activeBucket = activeIdx >= 0 ? buckets[activeIdx] : null;

  return (
    <div className="space-y-2">
      {/* Live Hover / Peak Inspection Bar */}
      <div className="min-h-[1.75rem] px-3 py-1 rounded-lg bg-slate-100/80 dark:bg-white/[0.025] flex flex-wrap items-center justify-between gap-2 text-xs">
        {activeBucket ? (
          <>
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  hoveredIdx !== null ? "bg-sky-400" : "bg-emerald-400"
                }`}
              />
              <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                {activeBucket.fullLabel}
              </span>
              {activeBucket.isHighlight && activeBucket.primaryValue > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[0.625rem] font-medium">
                  Peak window
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              <span className="text-slate-500 dark:text-zinc-400">
                {primaryLabel}:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {formatValue(activeBucket.primaryValue)}
                </strong>
              </span>
              {showSecondary && (
                <span className="text-slate-500 dark:text-zinc-400">
                  {secondaryLabel}:{" "}
                  <strong className="text-sky-600 dark:text-sky-300">
                    {formatValue(activeBucket.secondaryValue)}
                  </strong>
                </span>
              )}
              {activeBucket.otherOut > 0 && primaryLabel === "Expenses" && (
                <span className="text-slate-500 dark:text-zinc-400">
                  Other Out:{" "}
                  <strong className="text-amber-600 dark:text-amber-300">
                    {formatValue(activeBucket.otherOut)}
                  </strong>
                </span>
              )}
            </div>
          </>
        ) : (
          <span className="text-slate-400 dark:text-zinc-500">
            Hover any period bar to inspect exact cash-flow breakdown
          </span>
        )}
      </div>

      {/* SVG Plot */}
      <div className="w-full h-48 sm:h-56 pt-1">
        <svg
          viewBox="0 0 640 212"
          className="w-full h-full overflow-visible select-none"
        >
          <defs>
            <linearGradient id="orvenEmeraldBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
            <linearGradient
              id="orvenEmeraldMutedBar"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor="rgba(52, 211, 153, 0.45)" />
              <stop offset="100%" stopColor="rgba(16, 185, 129, 0.2)" />
            </linearGradient>
            <linearGradient id="orvenSkyBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>

          {/* Horizontal Y-Axis Grid Lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = baselineY - t * plotH;
            return (
              <g key={t}>
                <line
                  x1={plotLeft}
                  y1={y}
                  x2={plotRight}
                  y2={y}
                  className={
                    t === 0
                      ? "stroke-slate-300 dark:stroke-white/[0.1]"
                      : "stroke-slate-200/70 dark:stroke-white/[0.04]"
                  }
                  strokeDasharray={t === 0 ? undefined : "3 3"}
                />
                <text
                  x={plotLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-zinc-500 text-[10px] tabular-nums"
                >
                  {formatAxisLabel(maxVal * t)}
                </text>
              </g>
            );
          })}

          {/* Reference Budget Cap Line */}
          {targetValue !== undefined &&
            targetValue > 0 &&
            targetValue <= maxVal &&
            (() => {
              const capRatio = Math.min(1, targetValue / maxVal);
              const capY = baselineY - capRatio * plotH;
              const labelText = `Cap ${formatValue(targetValue)}`;
              const pillW = Math.max(64, labelText.length * 5.5 + 12);
              const pillY = Math.max(6, capY - 18);
              return (
                <g className="pointer-events-none">
                  <line
                    x1={plotLeft}
                    y1={capY}
                    x2={plotRight}
                    y2={capY}
                    className="stroke-amber-500/45 dark:stroke-amber-400/40"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                  />
                  <rect
                    x={plotLeft + 6}
                    y={pillY}
                    width={pillW}
                    height={15}
                    rx={4}
                    className="fill-slate-100 dark:fill-[#181b22]"
                  />
                  <text
                    x={plotLeft + 6 + pillW / 2}
                    y={pillY + 10.5}
                    textAnchor="middle"
                    className="fill-amber-700 dark:fill-amber-300 text-[9.5px] font-medium tabular-nums"
                  >
                    {labelText}
                  </text>
                </g>
              );
            })()}

          {/* Bucket Columns */}
          {buckets.map((b, idx) => {
            const centerX = plotLeft + idx * slotW + slotW / 2;
            const isHovered = hoveredIdx === idx;
            const hasPri = b.primaryValue > 0;
            const hasSec = showSecondary && b.secondaryValue > 0;
            const hasAny = hasPri || hasSec;

            const groupW = Math.min(34, Math.max(12, slotW * 0.6));
            const singleBarW = Math.min(24, Math.max(10, slotW * 0.46));
            const dualBarW = Math.max(6, (groupW - 3) / 2);

            const priH = hasPri
              ? Math.max(6, (b.primaryValue / maxVal) * plotH)
              : 0;
            const priY = baselineY - priH;

            const secH = hasSec
              ? Math.max(6, (b.secondaryValue / maxVal) * plotH)
              : 0;
            const secY = baselineY - secH;

            const priX = showSecondary
              ? hasSec
                ? centerX + 1.5
                : centerX - singleBarW / 2
              : centerX - singleBarW / 2;
            const priWidth = showSecondary
              ? hasSec
                ? dualBarW
                : singleBarW
              : singleBarW;

            const secX = hasPri
              ? centerX - 1.5 - dualBarW
              : centerX - singleBarW / 2;
            const secWidth = hasPri ? dualBarW : singleBarW;

            return (
              <g
                key={b.key}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                {/* Invisible Full-Slot Hover Hit Area */}
                <rect
                  x={plotLeft + idx * slotW + 1}
                  y={16}
                  width={Math.max(4, slotW - 2)}
                  height={baselineY - 12}
                  rx={6}
                  className={`transition-opacity ${
                    isHovered
                      ? "fill-slate-400/10 dark:fill-white/[0.03]"
                      : "fill-transparent"
                  }`}
                />

                {/* Subtle Baseline Tick when bucket has 0 activity */}
                {!hasAny && (
                  <rect
                    x={centerX - Math.min(8, singleBarW / 2)}
                    y={baselineY - 1.5}
                    width={Math.min(16, singleBarW)}
                    height={1.5}
                    rx={0.75}
                    className="fill-slate-300/60 dark:fill-white/[0.08]"
                  />
                )}

                {/* Secondary Bar (Income — Left Side in Dual Mode) */}
                {hasSec && (
                  <rect
                    x={secX}
                    y={secY}
                    width={secWidth}
                    height={secH}
                    rx={Math.min(4, secWidth / 2)}
                    fill="url(#orvenSkyBar)"
                  />
                )}

                {/* Primary Bar (Expense / Outflow) */}
                {hasPri && (
                  <rect
                    x={priX}
                    y={priY}
                    width={priWidth}
                    height={priH}
                    rx={Math.min(4, priWidth / 2)}
                    fill={
                      b.isHighlight
                        ? "url(#orvenEmeraldBar)"
                        : "url(#orvenEmeraldMutedBar)"
                    }
                  />
                )}

                {/* Value Callout on actual non-zero peak or hovered bar */}
                {hasPri && (b.isHighlight || isHovered) && (
                  <g className="pointer-events-none">
                    {(() => {
                      const valStr = formatValue(b.primaryValue);
                      const pillW = Math.max(50, valStr.length * 5.8 + 12);
                      const clampedCenterX = Math.max(
                        plotLeft + pillW / 2 + 2,
                        Math.min(
                          plotRight - pillW / 2 - 2,
                          priX + priWidth / 2
                        )
                      );
                      const pillY = Math.max(2, priY - 21);
                      return (
                        <>
                          <rect
                            x={clampedCenterX - pillW / 2}
                            y={pillY}
                            width={pillW}
                            height={16}
                            rx={5}
                            className="fill-slate-900 dark:fill-[#1e222b]"
                          />
                          <text
                            x={clampedCenterX}
                            y={pillY + 11}
                            textAnchor="middle"
                            className="fill-white text-[9.5px] font-semibold tabular-nums"
                          >
                            {valStr}
                          </text>
                        </>
                      );
                    })()}
                  </g>
                )}

                {/* X-Axis Label */}
                {(!isCompactWidth ||
                  buckets.length <= 8 ||
                  idx % 2 === 0 ||
                  isHovered ||
                  (b.isHighlight && hasPri)) && (
                  <text
                    x={centerX}
                    y={200}
                    textAnchor="middle"
                    className={`text-[10px] tabular-nums transition-colors ${
                      isHovered || (b.isHighlight && hasPri)
                        ? "fill-slate-900 dark:fill-white font-semibold"
                        : "fill-slate-400 dark:fill-zinc-500"
                    }`}
                  >
                    {b.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

/**
 * ============================================================================
 * Orven Multi-Segment Donut Ring Chart + Dotted-Leader Legend
 * ============================================================================
 */
export interface OrvenDonutSegment {
  name: string;
  amount: number;
  count: number;
  pct: number;
  color: string;
}

interface OrvenDonutRingProps {
  total: number;
  centerLabel: string;
  items: OrvenDonutSegment[];
  formatValue: (val: number, compact?: boolean) => string;
  emptyText?: string;
}

export const OrvenDonutRing: React.FC<OrvenDonutRingProps> = ({
  total,
  centerLabel,
  items,
  formatValue,
  emptyText = "No matching transactions in window",
}) => {
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const activeItem = items.find((i) => i.name === hoveredName) || null;

  return (
    <div className="space-y-3">
      <div className="my-1 flex flex-col items-center justify-center">
        <div className="relative w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center">
          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
            <circle
              cx={60}
              cy={60}
              r={46}
              fill="transparent"
              className="stroke-slate-200 dark:stroke-white/[0.05]"
              strokeWidth={12}
            />
            {(() => {
              let cumulative = 0;
              const circumference = 2 * Math.PI * 46;
              return items.map((item) => {
                const frac = total > 0 ? item.amount / total : 0;
                const gap = items.length > 1 ? 2.5 : 0;
                const dash = Math.max(0, frac * circumference - gap);
                const offset = -cumulative * circumference;
                cumulative += frac;
                const isHovered = hoveredName === item.name;
                return (
                  <circle
                    key={item.name}
                    cx={60}
                    cy={60}
                    r={46}
                    fill="transparent"
                    stroke={item.color}
                    strokeWidth={isHovered ? 14.5 : 12}
                    strokeLinecap={items.length > 1 ? "butt" : "round"}
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={offset}
                    onMouseEnter={() => setHoveredName(item.name)}
                    onMouseLeave={() => setHoveredName(null)}
                    className="cursor-pointer transition-all duration-150"
                    opacity={hoveredName && !isHovered ? 0.45 : 1}
                  >
                    <title>
                      {item.name}: {formatValue(item.amount)} ({item.pct}%)
                    </title>
                  </circle>
                );
              });
            })()}
          </svg>

          {/* Center Metric Readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 pointer-events-none">
            <span
              className="text-base font-bold tabular-nums text-slate-900 dark:text-white max-w-full truncate"
              title={formatValue(activeItem ? activeItem.amount : total)}
            >
              {formatValue(activeItem ? activeItem.amount : total, true)}
            </span>
            <span className="text-[0.6875rem] text-slate-500 dark:text-zinc-400 mt-0.5 max-w-full truncate">
              {activeItem
                ? `${activeItem.name} (${activeItem.pct}%)`
                : centerLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Dotted-Leader Breakdown Legend */}
      <div className="space-y-1 text-xs max-h-48 overflow-y-auto pr-1">
        {items.length === 0 ? (
          <div className="text-center text-slate-400 dark:text-zinc-500 py-5">
            {emptyText}
          </div>
        ) : (
          items.map((item) => {
            const isHovered = hoveredName === item.name;
            return (
              <div
                key={item.name}
                onMouseEnter={() => setHoveredName(item.name)}
                onMouseLeave={() => setHoveredName(null)}
                className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg transition-colors cursor-default ${
                  isHovered
                    ? "bg-slate-100 dark:bg-white/[0.045]"
                    : "hover:bg-slate-50 dark:hover:bg-white/[0.025]"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span
                    className="font-medium text-slate-700 dark:text-zinc-200 truncate"
                    title={item.name}
                  >
                    {item.name}
                  </span>
                  <span className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 shrink-0 tabular-nums">
                    {item.count}×
                  </span>
                </div>
                <div className="hidden sm:block flex-1 min-w-[0.75rem] border-b border-dotted border-slate-200 dark:border-white/[0.07] mx-1.5 -translate-y-[0.1875rem]" />
                <span className="tabular-nums whitespace-nowrap shrink-0 text-slate-700 dark:text-zinc-200 font-semibold">
                  {formatValue(item.amount)}{" "}
                  <span className="text-slate-400 dark:text-zinc-500 font-normal">
                    ({item.pct}%)
                  </span>
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

/**
 * ============================================================================
 * Orven Weekday Equalizer & Time-of-Day Rhythm Matrix
 * ============================================================================
 */
export interface OrvenWeekdayRhythmItem {
  label: string;
  amount: number;
  count: number;
  pctOfPeak: number;
  isPeak: boolean;
}

export interface OrvenTimeSlotItem {
  id: string;
  label: string;
  shortWindow: string;
  amount: number;
  count: number;
  pct: number;
  isPeak?: boolean;
}

interface OrvenRhythmMatrixProps {
  days: OrvenWeekdayRhythmItem[];
  slots: OrvenTimeSlotItem[];
  formatValue: (val: number, compact?: boolean) => string;
}

export const OrvenRhythmMatrix: React.FC<OrvenRhythmMatrixProps> = ({
  days,
  slots,
  formatValue,
}) => {
  const ROWS = 8;
  const { isCompactWidth } = useWorkspaceLayout();

  return (
    <div className="space-y-3.5">
      {/* 7-Day Vertical Segmented Equalizer Columns */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 pt-1">
        {days.map((d) => {
          const activeTicks =
            d.amount > 0
              ? Math.max(1, Math.round((d.pctOfPeak / 100) * ROWS))
              : 0;

          return (
            <div
              key={d.label}
              title={`${d.label}: ${formatValue(d.amount)} (${d.count} ${
                d.count === 1 ? "entry" : "entries"
              })`}
              className={`p-1 sm:p-2 rounded-xl flex flex-col items-center gap-1 sm:gap-1.5 min-w-0 transition-colors ${
                d.isPeak
                  ? "bg-emerald-500/[0.07] dark:bg-emerald-400/[0.07]"
                  : "bg-slate-100/70 dark:bg-white/[0.02]"
              }`}
            >
              <span
                className={`text-[0.5625rem] sm:text-[0.625rem] tabular-nums font-medium ${
                  d.isPeak
                    ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                    : "text-slate-400 dark:text-zinc-500"
                }`}
              >
                {d.count > 0 ? `${d.count}×` : "—"}
              </span>

              <div className="w-full max-w-[1.25rem] sm:max-w-[1.375rem] h-12 sm:h-14 flex flex-col-reverse justify-between py-0.5">
                {Array.from({ length: ROWS }).map((_, tickIdx) => {
                  const isLit = tickIdx < activeTicks;
                  return (
                    <div
                      key={tickIdx}
                      className={`w-full h-1 rounded-[0.0625rem] transition-colors ${
                        !isLit
                          ? "bg-slate-200/80 dark:bg-white/[0.055]"
                          : d.isPeak
                          ? "bg-emerald-500 dark:bg-emerald-400"
                          : "bg-emerald-500/55 dark:bg-emerald-400/50"
                      }`}
                    />
                  );
                })}
              </div>

              <span
                className={`text-[0.625rem] sm:text-xs font-medium ${
                  d.isPeak
                    ? "text-emerald-600 dark:text-emerald-300 font-semibold"
                    : d.amount > 0
                    ? "text-slate-800 dark:text-zinc-200"
                    : "text-slate-400 dark:text-zinc-500"
                }`}
              >
                {isCompactWidth ? d.label.slice(0, 2) : d.label}
              </span>

              <span
                className={`text-[0.5625rem] sm:text-[0.625rem] tabular-nums truncate max-w-full ${
                  d.isPeak
                    ? "text-slate-900 dark:text-white font-semibold"
                    : "text-slate-500 dark:text-zinc-400"
                }`}
              >
                {d.amount > 0 ? formatValue(d.amount, true) : "—"}
              </span>
            </div>
          );
        })}
      </div>

      {/* 4 Time-of-Day Cards */}
      <div
        className={`grid ${
          isCompactWidth ? "grid-cols-1" : "grid-cols-2"
        } gap-2 pt-2.5 border-t border-slate-200/60 dark:border-white/[0.05] text-xs`}
      >
        {slots.map((s) => (
          <div
            key={s.id}
            className={`p-3 rounded-xl space-y-2 transition-colors ${
              s.isPeak && s.amount > 0
                ? "bg-emerald-500/[0.06] dark:bg-emerald-400/[0.06]"
                : "bg-slate-100/70 dark:bg-white/[0.02]"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                    {s.label}
                  </span>
                  <span className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 whitespace-nowrap">
                    {s.shortWindow}
                  </span>
                </div>
                <div className="font-bold text-sm text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {formatValue(s.amount, true)}
                  <span className="ml-1.5 text-[0.6875rem] font-normal text-slate-400 dark:text-zinc-500">
                    · {s.count} {s.count === 1 ? "entry" : "entries"}
                  </span>
                </div>
              </div>
              <span
                className={`tabular-nums text-xs font-semibold ${
                  s.isPeak && s.amount > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-400 dark:text-zinc-500"
                }`}
              >
                {s.pct}%
              </span>
            </div>
            <SegmentedMeter
              percent={s.pct}
              segments={18}
              tone="emerald"
            />
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * ============================================================================
 * Viewport & Frame-Aware Portal Popover Engine
 * ============================================================================
 */
export interface FloatingPortalPopoverProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: "left" | "right";
  matchAnchorWidth?: boolean;
  preferredMaxHeight?: number;
  className?: string;
  role?: string;
  ariaLabel?: string;
  children: React.ReactNode;
}

export const FloatingPortalPopover: React.FC<FloatingPortalPopoverProps> = ({
  open,
  anchorRef,
  onClose,
  align = "left",
  matchAnchorWidth = false,
  preferredMaxHeight = 280,
  className = "",
  role,
  ariaLabel,
  children,
}) => {
  const popupRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    minWidth: number;
    maxHeight: number;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    minWidth: 0,
    maxHeight: preferredMaxHeight,
    ready: false,
  });

  useLayoutEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const anchor = anchorRef.current;
      const popup = popupRef.current;
      if (!anchor) return;

      const rect = anchor.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 10;
      const gap = 6;

      const frameEl = anchor.closest("main");
      const frameRect = frameEl
        ? frameEl.getBoundingClientRect()
        : { top: 0, bottom: vh, left: 0, right: vw };

      const boundTop = Math.max(margin, frameRect.top + 6);
      const boundBottom = Math.min(vh - margin, frameRect.bottom - 6);
      const boundLeft = Math.max(margin, frameRect.left + 6);
      const boundRight = Math.min(vw - margin, frameRect.right - 6);

      const rootPx =
        parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const scaleFactor = Math.max(0.5, rootPx / 16);
      const scaledPreferredMaxHeight = Math.round(
        preferredMaxHeight * scaleFactor
      );

      const spaceBelow = boundBottom - (rect.bottom + gap);
      const spaceAbove = rect.top - gap - boundTop;

      const measuredHeight = popup
        ? popup.scrollHeight
        : scaledPreferredMaxHeight;
      const targetHeight = Math.min(
        scaledPreferredMaxHeight,
        measuredHeight || scaledPreferredMaxHeight
      );

      const openUpward = spaceBelow < targetHeight && spaceAbove > spaceBelow;

      const availableVertical = Math.max(
        Math.round(130 * scaleFactor),
        openUpward ? spaceAbove : spaceBelow
      );
      const maxHeight = Math.min(scaledPreferredMaxHeight, availableVertical);

      const popupWidth = popup
        ? Math.max(popup.offsetWidth, matchAnchorWidth ? rect.width : 0)
        : rect.width;

      let left = align === "right" ? rect.right - popupWidth : rect.left;

      if (left + popupWidth > boundRight) {
        left = boundRight - popupWidth;
      }
      if (left < boundLeft) {
        left = boundLeft;
      }

      if (openUpward) {
        setCoords({
          top: undefined,
          bottom: Math.max(margin, vh - rect.top + gap),
          left,
          minWidth: matchAnchorWidth ? rect.width : 0,
          maxHeight,
          ready: true,
        });
      } else {
        setCoords({
          top: Math.min(vh - margin - 60, rect.bottom + gap),
          bottom: undefined,
          left,
          minWidth: matchAnchorWidth ? rect.width : 0,
          maxHeight,
          ready: true,
        });
      }
    };

    updatePosition();
    const rafId = requestAnimationFrame(updatePosition);

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, align, matchAnchorWidth, preferredMaxHeight, anchorRef]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        anchorRef.current?.contains(target) ||
        popupRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc, true);
    };
  }, [open, onClose, anchorRef]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={popupRef}
      data-orven-popover="true"
      role={role}
      aria-label={ariaLabel}
      style={{
        position: "fixed",
        top: coords.top !== undefined ? `${coords.top}px` : undefined,
        bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
        left: `${coords.left}px`,
        minWidth: coords.minWidth > 0 ? `${coords.minWidth}px` : undefined,
        maxWidth: "calc(100vw - 20px)",
        maxHeight: `${coords.maxHeight}px`,
        visibility: coords.ready ? "visible" : "hidden",
      }}
      className={`z-[9999] ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};

/**
 * ============================================================================
 * Orven Custom Dropdown Select
 * ============================================================================
 */
export interface OrvenSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  dotColor?: string;
}

interface OrvenSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: OrvenSelectOption[];
  placeholder?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  buttonClassName?: string;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  align?: "left" | "right";
}

export const OrvenSelect: React.FC<OrvenSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = "Select...",
  size = "lg",
  className = "",
  buttonClassName = "",
  disabled = false,
  ariaLabel,
  title,
  align = "left",
}) => {
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selectedOption = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) {
      setHighlightedIdx(-1);
      return;
    }
    const selIdx = options.findIndex((o) => o.value === value);
    setHighlightedIdx(selIdx >= 0 ? selIdx : 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !options.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIdx((prev) => (prev + 1) % options.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIdx((prev) =>
          prev <= 0 ? options.length - 1 : prev - 1
        );
      } else if (e.key === "Home") {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIdx(0);
      } else if (e.key === "End") {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIdx(options.length - 1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIdx((curr) => {
          const picked = options[curr >= 0 ? curr : 0];
          if (picked) {
            onChange(picked.value);
            setOpen(false);
            triggerRef.current?.focus();
          }
          return curr;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, options, value, onChange]);

  const sizeCls =
    size === "sm"
      ? "h-8 px-2.5 text-xs rounded-lg"
      : size === "md"
      ? "h-9 px-3 text-xs rounded-xl"
      : "fl-input px-3 rounded-xl";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (
            !open &&
            !disabled &&
            (e.key === "ArrowDown" || e.key === "ArrowUp")
          ) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`w-full orven-input ${sizeCls} inline-flex items-center justify-between gap-2 text-left font-medium cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed ${
          open ? "orven-input-active" : ""
        } ${buttonClassName}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {selectedOption?.dotColor && (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: selectedOption.dotColor }}
            />
          )}
          <span
            className={`truncate ${
              selectedOption
                ? "text-slate-900 dark:text-[#f1f3f7]"
                : "text-slate-400 dark:text-zinc-500"
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500 transition-transform duration-150 ${
            open ? "rotate-180 text-emerald-600 dark:text-emerald-400" : ""
          }`}
        />
      </button>

      <FloatingPortalPopover
        open={open}
        anchorRef={containerRef}
        onClose={() => setOpen(false)}
        align={align}
        matchAnchorWidth={true}
        preferredMaxHeight={260}
        role="listbox"
        className="w-max max-w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl p-1 orven-card shadow-2xl border border-slate-200/90 dark:border-white/[0.1] backdrop-blur-xl"
      >
        {options.map((opt, idx) => {
          const isSelected = opt.value === value;
          const isHighlighted = idx === highlightedIdx;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={isSelected}
              onMouseEnter={() => setHighlightedIdx(idx)}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
                triggerRef.current?.focus();
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg text-xs text-left flex items-center justify-between gap-2.5 cursor-pointer transition-colors ${
                isSelected
                  ? "bg-emerald-500/[0.12] text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 font-semibold"
                  : isHighlighted
                  ? "bg-slate-100 dark:bg-white/[0.07] text-slate-950 dark:text-white"
                  : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2 min-w-0 truncate">
                {opt.dotColor && (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: opt.dotColor }}
                  />
                )}
                <span className="truncate">{opt.label}</span>
                {opt.sublabel && (
                  <span className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 truncate">
                    {opt.sublabel}
                  </span>
                )}
              </span>
              {isSelected && (
                <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              )}
            </button>
          );
        })}
      </FloatingPortalPopover>
    </div>
  );
};

/**
 * ============================================================================
 * Orven Confirmation Modal for Destructive Actions
 * ============================================================================
 */
interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "pearl" | "emerald";
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = "Confirm Delete",
  cancelLabel = "Cancel",
  tone = "danger",
  onConfirm,
  onCancel,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const modalEl = modalRef.current;
    const timer = setTimeout(() => {
      const firstFocusable = modalEl?.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    }, 10);

    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
        return;
      }
      if (e.key === "Tab" && modalEl) {
        const focusables = Array.from(
          modalEl.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", handler);
      prevFocus?.focus?.();
    };
  }, [open, onCancel]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl orven-card p-4 sm:p-5 space-y-4 shadow-2xl border border-slate-200 dark:border-white/[0.1]"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              tone === "danger"
                ? "bg-rose-500/[0.12] text-rose-600 dark:text-rose-400"
                : "bg-emerald-500/[0.12] text-emerald-600 dark:text-emerald-400"
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
          <ActionButton variant="glass" size="md" onClick={onCancel}>
            {cancelLabel}
          </ActionButton>
          <ActionButton
            variant={
              tone === "danger"
                ? "danger"
                : tone === "emerald"
                ? "emerald"
                : "pearl"
            }
            size="md"
            onClick={() => {
              onConfirm();
              onCancel();
            }}
          >
            {confirmLabel}
          </ActionButton>
        </div>
      </div>
    </div>,
    document.body
  );
};

/**
 * ============================================================================
 * Orven Custom Calendar Date & Time Picker
 * ============================================================================
 */
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAY_HEADERS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseIsoParts(
  value: string,
  includeTime: boolean
): {
  year: number;
  month: number; // 0-11
  day: number;
  hour24: number;
  minute: number;
} {
  const now = new Date();
  if (!value) {
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
      hour24: now.getHours(),
      minute: now.getMinutes(),
    };
  }
  const [datePart, timePart] = value.split("T");
  const [yStr, mStr, dStr] = (datePart || "").split("-");
  const year = Number(yStr) || now.getFullYear();
  const month = (Number(mStr) || now.getMonth() + 1) - 1;
  const day = Number(dStr) || now.getDate();

  let hour24 = now.getHours();
  let minute = now.getMinutes();
  if (includeTime && timePart) {
    const [hhStr, mmStr] = timePart.split(":");
    if (hhStr !== undefined && !Number.isNaN(Number(hhStr))) {
      hour24 = Math.max(0, Math.min(23, Number(hhStr)));
    }
    if (mmStr !== undefined && !Number.isNaN(Number(mmStr))) {
      minute = Math.max(0, Math.min(59, Number(mmStr)));
    }
  }
  return { year, month, day, hour24, minute };
}

function formatTriggerLabel(value: string, includeTime: boolean): string {
  if (!value) return includeTime ? "Select date & time..." : "Select date...";
  const { year, month, day, hour24, minute } = parseIsoParts(
    value,
    includeTime
  );
  const dt = new Date(year, month, day);
  const dateStr = dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  if (!includeTime) return dateStr;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${dateStr} · ${pad2(hour12)}:${pad2(minute)} ${period}`;
}

interface BaseOrvenCalendarProps {
  value: string;
  onChange: (newValue: string) => void;
  includeTime?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  align?: "left" | "right";
  ariaLabel?: string;
  placeholder?: string;
}

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const BaseOrvenCalendarPicker: React.FC<BaseOrvenCalendarProps> = ({
  value,
  onChange,
  includeTime = false,
  size = "lg",
  className = "",
  align = "left",
  ariaLabel,
  placeholder,
}) => {
  const [open, setOpen] = useState(false);
  const [calMode, setCalMode] = useState<"days" | "months" | "years">("days");
  const containerRef = useRef<HTMLDivElement>(null);

  const parsed = parseIsoParts(value, includeTime);
  const [viewYear, setViewYear] = useState(parsed.year);
  const [viewMonth, setViewMonth] = useState(parsed.month);
  const [yearRangeStart, setYearRangeStart] = useState(
    Math.floor(parsed.year / 12) * 12
  );
  const [yearJumpText, setYearJumpText] = useState(String(parsed.year));

  const isPM = parsed.hour24 >= 12;
  const hour12 = parsed.hour24 % 12 === 0 ? 12 : parsed.hour24 % 12;

  const [hourDraft, setHourDraft] = useState(pad2(hour12));
  const [minuteDraft, setMinuteDraft] = useState(pad2(parsed.minute));
  const hourFocusedRef = useRef(false);
  const minuteFocusedRef = useRef(false);

  useEffect(() => {
    const p = parseIsoParts(value, includeTime);
    setViewYear(p.year);
    setViewMonth(p.month);
    setYearRangeStart(Math.floor(p.year / 12) * 12);
    setYearJumpText(String(p.year));
    const h12 = p.hour24 % 12 === 0 ? 12 : p.hour24 % 12;
    if (!hourFocusedRef.current) {
      setHourDraft(pad2(h12));
    }
    if (!minuteFocusedRef.current) {
      setMinuteDraft(pad2(p.minute));
    }
  }, [value, includeTime]);

  useEffect(() => {
    if (!open) {
      setCalMode("days");
    }
  }, [open]);

  const emitValue = (
    y: number,
    m: number,
    d: number,
    hh = parsed.hour24,
    mm = parsed.minute
  ) => {
    const dateIso = `${y}-${pad2(m + 1)}-${pad2(d)}`;
    if (!includeTime) {
      onChange(dateIso);
    } else {
      onChange(`${dateIso}T${pad2(hh)}:${pad2(mm)}`);
    }
  };

  const handlePrevNav = () => {
    if (calMode === "years") {
      setYearRangeStart((s) => s - 12);
      return;
    }
    if (calMode === "months") {
      setViewYear((y) => y - 1);
      return;
    }
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextNav = () => {
    if (calMode === "years") {
      setYearRangeStart((s) => s + 12);
      return;
    }
    if (calMode === "months") {
      setViewYear((y) => y + 1);
      return;
    }
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const applyTypedYear = (raw: string) => {
    const num = Number(raw.trim());
    if (Number.isInteger(num) && num >= 1900 && num <= 2199) {
      setViewYear(num);
      setYearRangeStart(Math.floor(num / 12) * 12);
      setCalMode("days");
    }
  };

  const handleSelectToday = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    setViewYear(y);
    setViewMonth(m);
    setCalMode("days");
    emitValue(y, m, d, now.getHours(), now.getMinutes());
    if (!includeTime) setOpen(false);
  };

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

  const cells: {
    year: number;
    month: number;
    day: number;
    isCurrentMonth: boolean;
  }[] = [];

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const pm = viewMonth === 0 ? 11 : viewMonth - 1;
    const py = viewMonth === 0 ? viewYear - 1 : viewYear;
    cells.push({
      year: py,
      month: pm,
      day: daysInPrevMonth - i,
      isCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      year: viewYear,
      month: viewMonth,
      day: d,
      isCurrentMonth: true,
    });
  }

  const remaining = 42 - cells.length;
  for (let d = 1; d <= remaining; d++) {
    const nm = viewMonth === 11 ? 0 : viewMonth + 1;
    const ny = viewMonth === 11 ? viewYear + 1 : viewYear;
    cells.push({
      year: ny,
      month: nm,
      day: d,
      isCurrentMonth: false,
    });
  }

  const now = new Date();
  const todayY = now.getFullYear();
  const todayM = now.getMonth();
  const todayD = now.getDate();

  const setHour12 = (newH12: number, pm = isPM) => {
    const clamped = Math.max(1, Math.min(12, newH12));
    let h24 = clamped % 12;
    if (pm) h24 += 12;
    setHourDraft(pad2(clamped));
    emitValue(parsed.year, parsed.month, parsed.day, h24, parsed.minute);
  };

  const setMinuteVal = (newMin: number) => {
    const clamped = Math.max(0, Math.min(59, newMin));
    setMinuteDraft(pad2(clamped));
    emitValue(parsed.year, parsed.month, parsed.day, parsed.hour24, clamped);
  };

  const handleHourInputChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 2);
    setHourDraft(digits);
    if (!digits) return;
    const n = Number(digits);
    if (n >= 1 && n <= 12) {
      let h24 = n % 12;
      if (isPM) h24 += 12;
      emitValue(parsed.year, parsed.month, parsed.day, h24, parsed.minute);
    } else if (n >= 13 && n <= 23) {
      emitValue(parsed.year, parsed.month, parsed.day, n, parsed.minute);
    } else if (digits === "00") {
      emitValue(parsed.year, parsed.month, parsed.day, 0, parsed.minute);
    }
  };

  const handleHourInputBlur = () => {
    const n = Number(hourDraft);
    if (!hourDraft || Number.isNaN(n)) {
      setHourDraft(pad2(hour12));
      return;
    }
    if (n === 0) {
      emitValue(parsed.year, parsed.month, parsed.day, 0, parsed.minute);
      setHourDraft("12");
    } else if (n >= 13 && n <= 23) {
      emitValue(parsed.year, parsed.month, parsed.day, n, parsed.minute);
      setHourDraft(pad2(n - 12));
    } else {
      const clamped = Math.max(1, Math.min(12, n));
      setHour12(clamped, isPM);
    }
  };

  const handleMinuteInputChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 2);
    setMinuteDraft(digits);
    if (!digits) return;
    const n = Number(digits);
    if (n >= 0 && n <= 59) {
      emitValue(parsed.year, parsed.month, parsed.day, parsed.hour24, n);
    }
  };

  const handleMinuteInputBlur = () => {
    const n = Number(minuteDraft);
    if (minuteDraft === "" || Number.isNaN(n)) {
      setMinuteDraft(pad2(parsed.minute));
      return;
    }
    setMinuteVal(Math.max(0, Math.min(59, n)));
  };

  const sizeCls =
    size === "sm"
      ? "h-8 px-2.5 text-xs rounded-lg"
      : size === "md"
      ? "h-9 px-3 text-xs rounded-xl"
      : "fl-input px-3 rounded-xl";

  const displayLabel = value
    ? formatTriggerLabel(value, includeTime)
    : placeholder ||
      (includeTime ? "Select date & time..." : "Select date...");

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full orven-input ${sizeCls} inline-flex items-center justify-between gap-2 text-left font-medium tabular-nums cursor-pointer select-none ${
          open ? "orven-input-active" : ""
        }`}
      >
        <span
          className={`truncate ${
            value
              ? "text-slate-900 dark:text-[#f1f3f7]"
              : "text-slate-400 dark:text-zinc-500"
          }`}
        >
          {displayLabel}
        </span>
        <Calendar
          className={`w-3.5 h-3.5 shrink-0 transition-colors ${
            open
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-slate-400 dark:text-zinc-500"
          }`}
        />
      </button>

      <FloatingPortalPopover
        open={open}
        anchorRef={containerRef}
        onClose={() => setOpen(false)}
        align={align}
        matchAnchorWidth={false}
        preferredMaxHeight={410}
        role="dialog"
        ariaLabel="Calendar picker"
        className={`fl-datetime-popover rounded-2xl p-3.5 orven-card shadow-2xl border border-slate-200/90 dark:border-white/[0.1] backdrop-blur-xl select-none overflow-y-auto overflow-x-auto ${
          includeTime
            ? "w-[min(25.5rem,calc(100vw-1.25rem))]"
            : "w-[min(17.5rem,calc(100vw-1.25rem))]"
        }`}
      >
        <div className={includeTime ? "fl-datetime-body" : "flex flex-col"}>
          {/* Left / Main Calendar Grid */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1 mb-2.5">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    setCalMode((m) => (m === "months" ? "days" : "months"))
                  }
                  className={`px-1.5 py-1 rounded-lg text-xs font-semibold tracking-tight inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    calMode === "months"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07]"
                  }`}
                  title="Choose month"
                >
                  <span>{MONTH_NAMES[viewMonth]}</span>
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setYearRangeStart(Math.floor(viewYear / 12) * 12);
                    setYearJumpText(String(viewYear));
                    setCalMode((m) => (m === "years" ? "days" : "years"));
                  }}
                  className={`px-1.5 py-1 rounded-lg text-xs font-semibold tabular-nums inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    calMode === "years"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07]"
                  }`}
                  title="Choose year"
                >
                  <span>{viewYear}</span>
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>
              </div>
              <div className="flex items-center gap-1">
                <IconActionButton
                  size="sm"
                  onClick={handlePrevNav}
                  title={
                    calMode === "years"
                      ? "Previous 12 years"
                      : calMode === "months"
                      ? "Previous year"
                      : "Previous month"
                  }
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </IconActionButton>
                <IconActionButton
                  size="sm"
                  onClick={handleNextNav}
                  title={
                    calMode === "years"
                      ? "Next 12 years"
                      : calMode === "months"
                      ? "Next year"
                      : "Next month"
                  }
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </IconActionButton>
              </div>
            </div>

            {calMode === "months" && (
              <div className="grid grid-cols-3 gap-1.5 py-1">
                {MONTH_SHORT.map((mLabel, idx) => {
                  const active = idx === viewMonth;
                  return (
                    <button
                      key={mLabel}
                      type="button"
                      onClick={() => {
                        setViewMonth(idx);
                        setCalMode("days");
                      }}
                      className={`h-9 rounded-lg text-xs font-medium cursor-pointer transition-all ${
                        active
                          ? "orven-btn-pearl font-bold"
                          : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]"
                      }`}
                    >
                      {mLabel}
                    </button>
                  );
                })}
              </div>
            )}

            {calMode === "years" && (
              <div className="space-y-2 py-0.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={yearJumpText}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, "").slice(0, 4);
                      setYearJumpText(v);
                      if (v.length === 4) {
                        const n = Number(v);
                        if (n >= 1900 && n <= 2199) {
                          setViewYear(n);
                          setYearRangeStart(Math.floor(n / 12) * 12);
                        }
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        applyTypedYear(yearJumpText);
                      }
                    }}
                    placeholder="Type year (e.g. 2024)"
                    aria-label="Jump to year"
                    className="orven-input h-8 px-2.5 rounded-lg text-xs tabular-nums flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => applyTypedYear(yearJumpText)}
                    className="h-8 px-2.5 rounded-lg orven-btn-glass text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Go
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {Array.from({ length: 12 }, (_, i) => yearRangeStart + i).map(
                    (yr) => {
                      const active = yr === viewYear;
                      const isCurrentYr = yr === todayY;
                      return (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => {
                            setViewYear(yr);
                            setYearJumpText(String(yr));
                            setCalMode("days");
                          }}
                          className={`h-8 rounded-lg text-xs tabular-nums font-medium cursor-pointer transition-all ${
                            active
                              ? "orven-btn-pearl font-bold"
                              : isCurrentYr
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-semibold"
                              : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]"
                          }`}
                        >
                          {yr}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            )}

            {calMode === "days" && (
              <>
                <div className="grid grid-cols-7 gap-0.5 mb-1 text-center">
                  {DAY_HEADERS.map((d) => (
                    <span
                      key={d}
                      className="text-[0.625rem] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 py-1"
                    >
                      {d}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-0.5">
                  {cells.map((cell, idx) => {
                    const isSelected =
                      Boolean(value) &&
                      cell.year === parsed.year &&
                      cell.month === parsed.month &&
                      cell.day === parsed.day;
                    const isToday =
                      cell.year === todayY &&
                      cell.month === todayM &&
                      cell.day === todayD;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setViewYear(cell.year);
                          setViewMonth(cell.month);
                          emitValue(cell.year, cell.month, cell.day);
                          if (!includeTime) setOpen(false);
                        }}
                        className={`h-7 w-full rounded-lg text-xs tabular-nums flex items-center justify-center cursor-pointer transition-all ${
                          isSelected
                            ? "orven-btn-pearl font-bold"
                            : isToday
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-semibold"
                            : cell.isCurrentMonth
                            ? "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.07] hover:text-slate-950 dark:hover:text-white"
                            : "text-slate-300 dark:text-zinc-600 hover:bg-slate-100/50 dark:hover:bg-white/[0.04]"
                        }`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSelectToday}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer transition-colors"
              >
                {includeTime ? "Now" : "Today"}
              </button>
              <div className="flex items-center gap-1.5">
                {!includeTime && value && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange("");
                      setOpen(false);
                    }}
                    className="px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-2.5 py-1 rounded-lg orven-btn-glass text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Time Selector */}
          {includeTime && (
            <div className="sm:w-36 sm:pl-3.5 sm:border-l border-t sm:border-t-0 pt-2.5 sm:pt-0 border-slate-200/70 dark:border-white/[0.06] flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Time
                </span>
                <span className="font-mono text-[0.6875rem] text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {pad2(hour12)}:{pad2(parsed.minute)} {isPM ? "PM" : "AM"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-[#090b0e]">
                {(["AM", "PM"] as const).map((period) => {
                  const active = (period === "PM") === isPM;
                  return (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setHour12(hour12, period === "PM")}
                      className={`py-1 rounded-md text-[0.6875rem] font-semibold cursor-pointer transition-all ${
                        active
                          ? "bg-white text-slate-900 shadow-sm dark:bg-[#1e222b] dark:text-white"
                          : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {period}
                    </button>
                  );
                })}
              </div>

              {/* Direct Hour & Minute Numeric Inputs */}
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Hour"
                  value={hourDraft}
                  onFocus={(e) => {
                    hourFocusedRef.current = true;
                    e.currentTarget.select();
                  }}
                  onChange={(e) => handleHourInputChange(e.target.value)}
                  onBlur={() => {
                    hourFocusedRef.current = false;
                    handleHourInputBlur();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setHour12(hour12 === 12 ? 1 : hour12 + 1);
                    } else if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setHour12(hour12 === 1 ? 12 : hour12 - 1);
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      hourFocusedRef.current = false;
                      handleHourInputBlur();
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="HH"
                  className="orven-input h-8 w-full px-1.5 rounded-lg text-xs font-semibold tabular-nums text-center"
                />
                <span className="text-xs font-bold text-slate-400 dark:text-zinc-500">
                  :
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Minute"
                  value={minuteDraft}
                  onFocus={(e) => {
                    minuteFocusedRef.current = true;
                    e.currentTarget.select();
                  }}
                  onChange={(e) => handleMinuteInputChange(e.target.value)}
                  onBlur={() => {
                    minuteFocusedRef.current = false;
                    handleMinuteInputBlur();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setMinuteVal((parsed.minute + 1) % 60);
                    } else if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setMinuteVal((parsed.minute + 59) % 60);
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      minuteFocusedRef.current = false;
                      handleMinuteInputBlur();
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="MM"
                  className="orven-input h-8 w-full px-1.5 rounded-lg text-xs font-semibold tabular-nums text-center"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <div className="text-[0.625rem] font-medium text-slate-400 dark:text-zinc-500 text-center mb-1">
                    Hour
                  </div>
                  <div className="h-28 overflow-y-auto rounded-xl p-1 bg-slate-100/70 dark:bg-[#090b0e] space-y-0.5">
                    {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => {
                      const active = hour12 === h;
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setHour12(h)}
                          className={`w-full py-1 rounded-md text-xs tabular-nums text-center cursor-pointer transition-colors ${
                            active
                              ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 font-semibold"
                              : "text-slate-600 dark:text-zinc-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
                          }`}
                        >
                          {pad2(h)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[0.625rem] font-medium text-slate-400 dark:text-zinc-500 text-center mb-1">
                    Min
                  </div>
                  <div className="h-28 overflow-y-auto rounded-xl p-1 bg-slate-100/70 dark:bg-[#090b0e] space-y-0.5">
                    {Array.from({ length: 60 }, (_, i) => i).map((m) => {
                      const active = parsed.minute === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMinuteVal(m)}
                          className={`w-full py-1 rounded-md text-xs tabular-nums text-center cursor-pointer transition-colors ${
                            active
                              ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 font-semibold"
                              : "text-slate-600 dark:text-zinc-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
                          }`}
                        >
                          {pad2(m)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </FloatingPortalPopover>
    </div>
  );
};

export const OrvenDatePicker: React.FC<
  Omit<BaseOrvenCalendarProps, "includeTime">
> = (props) => <BaseOrvenCalendarPicker {...props} includeTime={false} />;

export const OrvenDateTimePicker: React.FC<
  Omit<BaseOrvenCalendarProps, "includeTime">
> = (props) => <BaseOrvenCalendarPicker {...props} includeTime={true} />;

/**
 * ============================================================================
 * FlowLedger Windows 11 Fluent Brand Mark
 * ============================================================================
 */
interface FlowLedgerLogoProps {
  size?: number;
  className?: string;
}

export const FlowLedgerLogo: React.FC<FlowLedgerLogoProps> = ({
  size = 32,
  className = "",
}) => {
  const remSize = `${size / 16}rem`;
  return (
    <img
      src="/logo.svg?v=2"
      alt="FlowLedger"
      width={size}
      height={size}
      draggable={false}
      className={`select-none shrink-0 object-contain ${className}`}
      style={{ width: remSize, height: remSize }}
    />
  );
};

/**
 * ============================================================================
 * Orven Desktop Context Menu System (Portal + Viewport Clamping + Keyboard Nav)
 * ============================================================================
 */
export interface OrvenContextMenuItem {
  type?: "item";
  id: string;
  label: string;
  sublabel?: string;
  icon?: React.ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  children?: OrvenContextMenuEntry[];
  onSelect?: () => void;
}

export interface OrvenContextMenuDivider {
  type: "divider";
  id?: string;
}

export interface OrvenContextMenuHeader {
  type: "header";
  id?: string;
  label: string;
  sublabel?: string;
}

export type OrvenContextMenuEntry =
  | OrvenContextMenuItem
  | OrvenContextMenuDivider
  | OrvenContextMenuHeader;

interface ContextMenuState {
  x: number;
  y: number;
  entries: OrvenContextMenuEntry[];
}

interface OrvenContextMenuContextValue {
  openContextMenu: (
    e: React.MouseEvent | MouseEvent | { clientX: number; clientY: number },
    entries: OrvenContextMenuEntry[]
  ) => void;
  closeContextMenu: () => void;
}

const OrvenContextMenuContext = createContext<OrvenContextMenuContextValue>({
  openContextMenu: () => {},
  closeContextMenu: () => {},
});

export function useContextMenu(): OrvenContextMenuContextValue {
  return useContext(OrvenContextMenuContext);
}

/**
 * Helper to update a React-controlled <input> or <textarea> value cleanly
 * (used by custom Cut / Paste context menu actions).
 */
export function setNativeInputValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string
) {
  const proto =
    el.tagName === "TEXTAREA"
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) {
    setter.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

export const OrvenContextMenuProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    ready: boolean;
  }>({ left: 0, top: 0, ready: false });
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [submenuActiveIndex, setSubmenuActiveIndex] = useState<number>(-1);
  const [submenuState, setSubmenuState] = useState<{
    parentIdx: number;
    entries: OrvenContextMenuEntry[];
    anchorRect: DOMRect;
  } | null>(null);
  const [submenuCoords, setSubmenuCoords] = useState<{
    left: number;
    top: number;
    ready: boolean;
  }>({ left: 0, top: 0, ready: false });

  const menuRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const subCloseTimerRef = useRef<number | null>(null);

  const clearSubCloseTimer = useCallback(() => {
    if (subCloseTimerRef.current !== null) {
      window.clearTimeout(subCloseTimerRef.current);
      subCloseTimerRef.current = null;
    }
  }, []);

  const closeContextMenu = useCallback(() => {
    clearSubCloseTimer();
    setMenu(null);
    setActiveIndex(-1);
    setSubmenuActiveIndex(-1);
    setSubmenuState(null);
  }, [clearSubCloseTimer]);

  const openContextMenu = useCallback(
    (
      e: React.MouseEvent | MouseEvent | { clientX: number; clientY: number },
      entries: OrvenContextMenuEntry[]
    ) => {
      if ("preventDefault" in e && typeof e.preventDefault === "function") {
        e.preventDefault();
      }
      if ("stopPropagation" in e && typeof e.stopPropagation === "function") {
        e.stopPropagation();
      }
      if (!entries.length) {
        setMenu(null);
        setSubmenuState(null);
        return;
      }
      clearSubCloseTimer();
      setCoords({ left: e.clientX, top: e.clientY, ready: false });
      setActiveIndex(-1);
      setSubmenuState(null);
      setMenu({ x: e.clientX, y: e.clientY, entries });
    },
    [clearSubCloseTimer]
  );

  // Measure and clamp context menu cleanly inside the viewport
  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = menu.x;
    let top = menu.y;

    if (left + rect.width > vw - pad) {
      left = Math.max(pad, menu.x - rect.width);
    }
    if (left < pad) left = pad;

    if (top + rect.height > vh - pad) {
      top = Math.max(pad, menu.y - rect.height);
    }
    if (top < pad) top = pad;

    setCoords({ left, top, ready: true });
  }, [menu]);

  // Measure and clamp flyout submenu next to its trigger item
  useLayoutEffect(() => {
    if (!submenuState || !submenuRef.current) return;
    const rect = submenuRef.current.getBoundingClientRect();
    const anchor = submenuState.anchorRect;
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = anchor.right + 4;
    if (left + rect.width > vw - pad) {
      left = Math.max(pad, anchor.left - rect.width - 4);
    }

    let top = anchor.top - 6;
    if (top + rect.height > vh - pad) {
      top = Math.max(pad, vh - pad - rect.height);
    }
    if (top < pad) top = pad;

    setSubmenuCoords({ left, top, ready: true });
  }, [submenuState]);

  // Global dismiss & keyboard navigation
  useEffect(() => {
    if (!menu) return;

    const selectableIndices = menu.entries
      .map((entry, idx) =>
        entry.type !== "divider" && entry.type !== "header" && !entry.disabled
          ? idx
          : -1
      )
      .filter((idx) => idx >= 0);

    const onPointerDown = (ev: MouseEvent) => {
      const targetNode = ev.target as Node;
      if (menuRef.current && menuRef.current.contains(targetNode)) return;
      if (submenuRef.current && submenuRef.current.contains(targetNode)) return;
      closeContextMenu();
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        if (submenuState) {
          setSubmenuState(null);
          setSubmenuActiveIndex(-1);
        } else {
          closeContextMenu();
        }
        return;
      }

      if (submenuState) {
        const subSelectable = submenuState.entries
          .map((entry, idx) =>
            entry.type !== "divider" && entry.type !== "header" && !entry.disabled
              ? idx
              : -1
          )
          .filter((idx) => idx >= 0);

        if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          setSubmenuState(null);
          setSubmenuActiveIndex(-1);
          return;
        }
        if (ev.key === "ArrowDown") {
          ev.preventDefault();
          if (!subSelectable.length) return;
          const pos = subSelectable.indexOf(submenuActiveIndex);
          const next =
            pos < 0 || pos >= subSelectable.length - 1
              ? subSelectable[0]
              : subSelectable[pos + 1];
          setSubmenuActiveIndex(next);
          return;
        }
        if (ev.key === "ArrowUp") {
          ev.preventDefault();
          if (!subSelectable.length) return;
          const pos = subSelectable.indexOf(submenuActiveIndex);
          const prev =
            pos <= 0
              ? subSelectable[subSelectable.length - 1]
              : subSelectable[pos - 1];
          setSubmenuActiveIndex(prev);
          return;
        }
        if (ev.key === "Enter" && submenuActiveIndex >= 0) {
          const entry = submenuState.entries[submenuActiveIndex];
          if (
            entry &&
            entry.type !== "divider" &&
            entry.type !== "header" &&
            !entry.disabled &&
            entry.onSelect
          ) {
            ev.preventDefault();
            closeContextMenu();
            entry.onSelect();
          }
          return;
        }
      }

      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        if (!selectableIndices.length) return;
        const pos = selectableIndices.indexOf(activeIndex);
        const nextIdx =
          pos < 0 || pos >= selectableIndices.length - 1
            ? selectableIndices[0]
            : selectableIndices[pos + 1];
        setActiveIndex(nextIdx);
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        if (!selectableIndices.length) return;
        const pos = selectableIndices.indexOf(activeIndex);
        const prevIdx =
          pos <= 0
            ? selectableIndices[selectableIndices.length - 1]
            : selectableIndices[pos - 1];
        setActiveIndex(prevIdx);
      } else if (ev.key === "ArrowRight" && activeIndex >= 0) {
        const entry = menu.entries[activeIndex];
        if (
          entry &&
          entry.type !== "divider" &&
          entry.type !== "header" &&
          !entry.disabled &&
          entry.children?.length
        ) {
          ev.preventDefault();
          const btn = menuRef.current?.querySelectorAll<HTMLButtonElement>(
            '[role="menuitem"]'
          )[selectableIndices.indexOf(activeIndex)];
          const rect =
            btn?.getBoundingClientRect() ||
            menuRef.current?.getBoundingClientRect();
          if (rect) {
            setSubmenuCoords({
              left: rect.right + 4,
              top: rect.top - 6,
              ready: false,
            });
            setSubmenuState({
              parentIdx: activeIndex,
              entries: entry.children,
              anchorRect: rect,
            });
            const firstSub = entry.children.findIndex(
              (c) => c.type !== "divider" && c.type !== "header" && !c.disabled
            );
            setSubmenuActiveIndex(firstSub);
          }
        }
      } else if (ev.key === "Enter" && activeIndex >= 0) {
        const entry = menu.entries[activeIndex];
        if (
          entry &&
          entry.type !== "divider" &&
          entry.type !== "header" &&
          !entry.disabled &&
          !entry.children?.length &&
          entry.onSelect
        ) {
          ev.preventDefault();
          closeContextMenu();
          entry.onSelect();
        }
      }
    };

    const onDismiss = () => closeContextMenu();

    document.addEventListener("mousedown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onDismiss, true);
    window.addEventListener("resize", onDismiss);
    window.addEventListener("blur", onDismiss);

    return () => {
      document.removeEventListener("mousedown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onDismiss, true);
      window.removeEventListener("resize", onDismiss);
      window.removeEventListener("blur", onDismiss);
    };
  }, [menu, activeIndex, submenuState, submenuActiveIndex, closeContextMenu]);

  const renderEntryRow = (
    entry: OrvenContextMenuEntry,
    idx: number,
    isSubmenu: boolean
  ) => {
    if (entry.type === "divider") {
      return (
        <div
          key={entry.id || `div-${idx}`}
          className="my-1 h-px bg-slate-200/80 dark:bg-white/[0.07]"
        />
      );
    }
    if (entry.type === "header") {
      return (
        <div
          key={entry.id || `hdr-${idx}`}
          className="px-2.5 py-1.5 mb-0.5 flex items-center justify-between gap-2 text-[0.6875rem] font-semibold text-slate-500 dark:text-zinc-400 border-b border-slate-200/70 dark:border-white/[0.06]"
        >
          <span className="truncate">{entry.label}</span>
          {entry.sublabel && (
            <span className="tabular-nums font-mono text-[0.625rem] text-slate-400 dark:text-zinc-500 shrink-0">
              {entry.sublabel}
            </span>
          )}
        </div>
      );
    }

    const hasSubmenu = Boolean(entry.children && entry.children.length > 0);
    const isFocused = !isSubmenu
      ? activeIndex === idx || submenuState?.parentIdx === idx
      : submenuActiveIndex === idx;

    return (
      <button
        key={entry.id}
        type="button"
        role="menuitem"
        aria-haspopup={hasSubmenu ? "menu" : undefined}
        aria-expanded={
          hasSubmenu ? submenuState?.parentIdx === idx : undefined
        }
        disabled={entry.disabled}
        onMouseEnter={(ev) => {
          if (entry.disabled) return;
          if (!isSubmenu) {
            clearSubCloseTimer();
            setActiveIndex(idx);
            if (hasSubmenu && entry.children) {
              const rect = ev.currentTarget.getBoundingClientRect();
              setSubmenuCoords({
                left: rect.right + 4,
                top: rect.top - 6,
                ready: false,
              });
              setSubmenuState({
                parentIdx: idx,
                entries: entry.children,
                anchorRect: rect,
              });
            } else {
              setSubmenuState(null);
            }
          }
        }}
        onMouseLeave={() => {
          if (!isSubmenu) {
            setActiveIndex(-1);
            if (hasSubmenu) {
              clearSubCloseTimer();
              subCloseTimerRef.current = window.setTimeout(() => {
                setSubmenuState(null);
              }, 110);
            }
          }
        }}
        onClick={(ev) => {
          if (entry.disabled) return;
          if (hasSubmenu && entry.children) {
            clearSubCloseTimer();
            const rect = ev.currentTarget.getBoundingClientRect();
            setSubmenuCoords({
              left: rect.right + 4,
              top: rect.top - 6,
              ready: false,
            });
            setSubmenuState({
              parentIdx: idx,
              entries: entry.children,
              anchorRect: rect,
            });
            return;
          }
          closeContextMenu();
          entry.onSelect?.();
        }}
        className={`w-full px-2.5 py-1.5 rounded-lg text-xs text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          entry.danger
            ? isFocused
              ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
              : "text-rose-600 dark:text-rose-400 hover:bg-rose-500/[0.12]"
            : isFocused
            ? "bg-slate-100 dark:bg-white/[0.08] text-slate-900 dark:text-white"
            : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          <span
            className={`w-3.5 h-3.5 flex items-center justify-center shrink-0 ${
              entry.danger
                ? "text-rose-500 dark:text-rose-400"
                : entry.checked
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-slate-400 dark:text-zinc-400"
            }`}
          >
            {entry.checked ? <Check className="w-3.5 h-3.5" /> : entry.icon}
          </span>
          <span className="truncate font-medium">{entry.label}</span>
        </span>
        {hasSubmenu ? (
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
        ) : entry.shortcut ? (
          <span className="text-[0.625rem] font-mono text-slate-400 dark:text-zinc-500 shrink-0">
            {entry.shortcut}
          </span>
        ) : entry.sublabel ? (
          <span className="text-[0.625rem] tabular-nums text-slate-400 dark:text-zinc-500 shrink-0">
            {entry.sublabel}
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <OrvenContextMenuContext.Provider
      value={{ openContextMenu, closeContextMenu }}
    >
      {children}
      {menu &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              ref={menuRef}
              role="menu"
              onContextMenu={(e) => e.preventDefault()}
              style={{
                position: "fixed",
                left: `${coords.left}px`,
                top: `${coords.top}px`,
                visibility: coords.ready ? "visible" : "hidden",
              }}
              className="z-[9999] min-w-[11.5rem] max-w-[min(17rem,calc(100vw-1rem))] max-h-[82vh] overflow-y-auto rounded-xl p-1.5 bg-white/95 dark:bg-[#14171e]/95 backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.1] shadow-[0_18px_48px_-12px_rgba(0,0,0,0.45)] select-none"
            >
              {menu.entries.map((entry, idx) =>
                renderEntryRow(entry, idx, false)
              )}
            </div>

            {submenuState && (
              <div
                ref={submenuRef}
                role="menu"
                onContextMenu={(e) => e.preventDefault()}
                onMouseEnter={clearSubCloseTimer}
                onMouseLeave={() => {
                  clearSubCloseTimer();
                  subCloseTimerRef.current = window.setTimeout(() => {
                    setSubmenuState(null);
                  }, 140);
                }}
                style={{
                  position: "fixed",
                  left: `${submenuCoords.left}px`,
                  top: `${submenuCoords.top}px`,
                  visibility: submenuCoords.ready ? "visible" : "hidden",
                }}
                className="z-[10000] min-w-[11rem] max-w-[min(16.25rem,calc(100vw-1rem))] max-h-[75vh] overflow-y-auto rounded-xl p-1.5 bg-white/95 dark:bg-[#14171e]/95 backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.1] shadow-[0_18px_48px_-12px_rgba(0,0,0,0.45)] select-none"
              >
                {submenuState.entries.map((entry, idx) =>
                  renderEntryRow(entry, idx, true)
                )}
              </div>
            )}
          </>,
          document.body
        )}
    </OrvenContextMenuContext.Provider>
  );
};

/**
 * ============================================================================
 * Orven Link Editor Modal (for editing / inserting Markdown hyperlinks)
 * ============================================================================
 */
interface OrvenLinkEditorModalProps {
  open: boolean;
  initialLabel: string;
  initialUrl: string;
  canRemove?: boolean;
  onSave: (label: string, url: string) => void;
  onRemove?: () => void;
  onClose: () => void;
}

export const OrvenLinkEditorModal: React.FC<OrvenLinkEditorModalProps> = ({
  open,
  initialLabel,
  initialUrl,
  canRemove = false,
  onSave,
  onRemove,
  onClose,
}) => {
  const [label, setLabel] = useState(initialLabel);
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const labelRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setLabel(initialLabel);
    setUrl(initialUrl);
    setError(null);
    const t = setTimeout(() => {
      if (initialLabel && !initialUrl) {
        urlRef.current?.focus();
        urlRef.current?.select();
      } else {
        labelRef.current?.focus();
        labelRef.current?.select();
      }
    }, 15);
    return () => clearTimeout(t);
  }, [open, initialLabel, initialUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizePastedUrl(url) || url.trim();
    if (!isSafeLinkUrl(normalized)) {
      setError("Enter a valid https://, http://, or mailto: link.");
      urlRef.current?.focus();
      return;
    }
    onSave(label.trim() || normalized, normalized);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={canRemove ? "Edit Link" : "Insert Link"}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl orven-card p-4 sm:p-5 space-y-3.5 shadow-2xl border border-slate-200 dark:border-white/[0.1]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Link2 className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {canRemove ? "Edit Attached Link" : "Insert Hyperlink"}
            </h3>
          </div>
          <IconActionButton
            onClick={onClose}
            title="Close (Esc)"
            aria-label="Close link editor"
          >
            <X className="w-4 h-4" />
          </IconActionButton>
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1">
              Display text
            </label>
            <input
              ref={labelRef}
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Receipt PDF"
              className="w-full fl-input px-3 rounded-xl orven-input text-sm"
            />
          </div>
          <div>
            <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1">
              Link URL
            </label>
            <input
              ref={urlRef}
              type="text"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (error) setError(null);
              }}
              placeholder="https://example.com/receipt"
              className="w-full fl-input px-3 rounded-xl orven-input text-sm font-mono"
            />
            {error && (
              <p className="text-[0.75rem] text-rose-600 dark:text-rose-400 mt-1">
                {error}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
          <div className="flex items-center gap-1.5">
            {canRemove && onRemove && (
              <ActionButton
                variant="danger"
                size="sm"
                onClick={() => {
                  onRemove();
                  onClose();
                }}
              >
                <Unlink className="w-3.5 h-3.5" />
                <span>Remove</span>
              </ActionButton>
            )}
            {isSafeLinkUrl(normalizePastedUrl(url) || url) && (
              <ActionButton
                variant="glass"
                size="sm"
                onClick={() => openExternalUrl(normalizePastedUrl(url) || url)}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open</span>
              </ActionButton>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <ActionButton variant="glass" size="sm" onClick={onClose}>
              Cancel
            </ActionButton>
            <ActionButton type="submit" variant="pearl" size="sm">
              <Check className="w-3.5 h-3.5" />
              <span>Save Link</span>
            </ActionButton>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
};

/**
 * ============================================================================
 * Orven Markdown Text Renderer (safe inline + bullet rendering + right-click link editing)
 * ============================================================================
 */
interface OrvenMarkdownTextProps {
  text: string;
  className?: string;
  /** Optional callback to persist link edits/removals directly when right-clicking a rendered link */
  onChangeText?: (nextText: string) => void | Promise<void>;
  /** Single-line compact clamp mode (still renders links & formatting cleanly) */
  inline?: boolean;
}

export const OrvenMarkdownText: React.FC<OrvenMarkdownTextProps> = ({
  text,
  className = "",
  onChangeText,
  inline = false,
}) => {
  const { openContextMenu } = useContextMenu();
  const [editingLink, setEditingLink] = useState<{
    lineOffset: number;
    link: MarkdownLinkMatch;
  } | null>(null);

  if (!text) return null;

  const lines = text.split(/\r?\n/);

  const renderTokens = (lineText: string, lineOffset: number) => {
    const tokens = parseInlineMarkdown(lineText);
    return tokens.map((tok, idx) => {
      if (tok.type === "bold") {
        return (
          <strong
            key={idx}
            className="font-semibold text-slate-900 dark:text-zinc-100"
          >
            {tok.value}
          </strong>
        );
      }
      if (tok.type === "italic") {
        return (
          <em key={idx} className="italic">
            {tok.value}
          </em>
        );
      }
      if (tok.type === "strike") {
        return (
          <del key={idx} className="line-through opacity-75">
            {tok.value}
          </del>
        );
      }
      if (tok.type === "code") {
        return (
          <code
            key={idx}
            className="px-1 py-0.5 rounded bg-slate-200/80 dark:bg-white/[0.08] font-mono text-[0.9em] text-emerald-700 dark:text-emerald-300"
          >
            {tok.value}
          </code>
        );
      }
      if (tok.type === "link") {
        const matchObj: MarkdownLinkMatch = {
          start: tok.start,
          end: tok.end,
          label: tok.label,
          url: tok.url,
          isBareUrl: tok.isBareUrl,
        };
        return (
          <a
            key={idx}
            href={tok.url}
            title={`${tok.url} (Click to open · Right-click to edit)`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openExternalUrl(tok.url);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const entries: OrvenContextMenuEntry[] = [
                {
                  id: "md-link-header",
                  type: "header",
                  label: tok.label,
                },
                {
                  id: "md-link-open",
                  label: "Open Link",
                  icon: <ExternalLink className="w-3.5 h-3.5" />,
                  onSelect: () => openExternalUrl(tok.url),
                },
                ...(onChangeText
                  ? [
                      {
                        id: "md-link-edit",
                        label: "Edit Attached Link...",
                        icon: <Pencil className="w-3.5 h-3.5" />,
                        onSelect: () =>
                          setEditingLink({ lineOffset, link: matchObj }),
                      } as OrvenContextMenuEntry,
                    ]
                  : []),
                {
                  id: "md-link-copy",
                  label: "Copy Link URL",
                  icon: <Copy className="w-3.5 h-3.5" />,
                  onSelect: () => {
                    try {
                      navigator.clipboard?.writeText(tok.url);
                    } catch {}
                  },
                },
                ...(onChangeText
                  ? [
                      { id: "md-link-div", type: "divider" as const },
                      {
                        id: "md-link-remove",
                        label: "Remove Link",
                        icon: <Unlink className="w-3.5 h-3.5" />,
                        danger: true,
                        onSelect: () => {
                          const absLink: MarkdownLinkMatch = {
                            ...matchObj,
                            start: lineOffset + matchObj.start,
                            end: lineOffset + matchObj.end,
                          };
                          const { nextValue } = unlinkMarkdownLink(text, absLink);
                          onChangeText(nextValue);
                        },
                      } as OrvenContextMenuEntry,
                    ]
                  : []),
              ];
              openContextMenu(e, entries);
            }}
            className="inline text-emerald-600 dark:text-emerald-400 underline decoration-emerald-500/40 hover:decoration-emerald-500 underline-offset-2 cursor-pointer break-all"
          >
            {tok.label}
          </a>
        );
      }
      return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
    });
  };

  let runningOffset = 0;

  return (
    <>
      {inline || lines.length === 1 ? (
        <span className={className}>{renderTokens(text, 0)}</span>
      ) : (
        <div className={`space-y-0.5 ${className}`}>
          {lines.map((line, lineIdx) => {
            const currentOffset = runningOffset;
            runningOffset += line.length + 1;
            const bulletMatch = line.match(/^(\s*[-*]\s+)(.*)$/);
            if (bulletMatch) {
              const prefixLen = bulletMatch[1].length;
              return (
                <div key={lineIdx} className="flex items-start gap-1.5">
                  <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                  <span className="min-w-0 flex-1 break-words">
                    {renderTokens(bulletMatch[2], currentOffset + prefixLen)}
                  </span>
                </div>
              );
            }
            return (
              <div key={lineIdx} className="break-words">
                {renderTokens(line, currentOffset)}
              </div>
            );
          })}
        </div>
      )}

      {editingLink && onChangeText && (
        <OrvenLinkEditorModal
          open={true}
          initialLabel={editingLink.link.label}
          initialUrl={editingLink.link.url}
          canRemove={true}
          onSave={(nextLabel, nextUrl) => {
            const absStart = editingLink.lineOffset + editingLink.link.start;
            const absEnd = editingLink.lineOffset + editingLink.link.end;
            const { nextValue } = replaceMarkdownLink(
              text,
              absStart,
              absEnd,
              nextLabel,
              nextUrl
            );
            onChangeText(nextValue);
          }}
          onRemove={() => {
            const absLink: MarkdownLinkMatch = {
              ...editingLink.link,
              start: editingLink.lineOffset + editingLink.link.start,
              end: editingLink.lineOffset + editingLink.link.end,
            };
            const { nextValue } = unlinkMarkdownLink(text, absLink);
            onChangeText(nextValue);
          }}
          onClose={() => setEditingLink(null)}
        />
      )}
    </>
  );
};

/**
 * ============================================================================
 * Orven Markdown Description & Notes Input
 * Supports Ctrl+B (Bold), Ctrl+I (Italic), Ctrl+Shift+X (Strike), Ctrl+` (Code),
 * Ctrl+Shift+K (Insert/Edit Link), paste-URL-onto-selected-text hyperlinking,
 * right-click link editing & Format submenu, and optional formatting toolbar + preview.
 * ============================================================================
 */
interface OrvenMarkdownInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  multiline?: boolean;
  rows?: number;
  showToolbar?: boolean;
  compact?: boolean;
  autoFocus?: boolean;
  className?: string;
  inputClassName?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onClear?: () => void;
}

export const OrvenMarkdownInput: React.FC<OrvenMarkdownInputProps> = ({
  value,
  onChange,
  placeholder = "Add note (supports **bold**, *italic*, and pasting links onto selected text)...",
  ariaLabel = "Description and notes",
  multiline = false,
  rows = 2,
  showToolbar = false,
  compact = false,
  autoFocus = false,
  className = "",
  inputClassName = "",
  onKeyDown,
  onClear,
}) => {
  const { openContextMenu } = useContextMenu();
  const fieldRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [linkModalState, setLinkModalState] = useState<{
    start: number;
    end: number;
    initialLabel: string;
    initialUrl: string;
    canRemove: boolean;
    existingLink?: MarkdownLinkMatch;
  } | null>(null);

  const restoreSelection = useCallback((start: number, end: number) => {
    requestAnimationFrame(() => {
      const el = fieldRef.current;
      if (!el) return;
      el.focus();
      try {
        el.setSelectionRange(start, end);
      } catch {}
    });
  }, []);

  const applyWrap = useCallback(
    (prefix: string, suffix: string = prefix, fallbackText: string = "text") => {
      const el = fieldRef.current;
      const start = el?.selectionStart ?? value.length;
      const end = el?.selectionEnd ?? value.length;
      const { nextValue, nextStart, nextEnd } = wrapMarkdownSelection(
        value,
        start,
        end,
        prefix,
        suffix,
        fallbackText
      );
      onChange(nextValue);
      restoreSelection(nextStart, nextEnd);
    },
    [value, onChange, restoreSelection]
  );

  const applyBullet = useCallback(() => {
    const el = fieldRef.current;
    const start = el?.selectionStart ?? value.length;
    const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
    const alreadyBullet = value.slice(lineStart, lineStart + 2) === "- ";
    const nextValue = alreadyBullet
      ? value.slice(0, lineStart) + value.slice(lineStart + 2)
      : value.slice(0, lineStart) + "- " + value.slice(lineStart);
    const delta = alreadyBullet ? -2 : 2;
    onChange(nextValue);
    restoreSelection(Math.max(0, start + delta), Math.max(0, start + delta));
  }, [value, onChange, restoreSelection]);

  const openLinkEditor = useCallback(
    (explicitStart?: number, explicitEnd?: number) => {
      const el = fieldRef.current;
      const start = explicitStart ?? el?.selectionStart ?? value.length;
      const end = explicitEnd ?? el?.selectionEnd ?? value.length;
      const existing = findMarkdownLinkAtSelection(value, start, end);
      if (existing) {
        setLinkModalState({
          start: existing.start,
          end: existing.end,
          initialLabel: existing.label,
          initialUrl: existing.url,
          canRemove: true,
          existingLink: existing,
        });
      } else {
        const selected = value.slice(start, end);
        const maybeUrl = normalizePastedUrl(selected);
        setLinkModalState({
          start,
          end,
          initialLabel: maybeUrl ? "" : selected,
          initialUrl: maybeUrl || "",
          canRemove: false,
        });
      }
    },
    [value]
  );

  const handlePaste = (
    e: React.ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const pasted = e.clipboardData?.getData("text/plain") || "";
    const res = pasteUrlOntoSelection(value, start, end, pasted);
    if (res.handled) {
      e.preventDefault();
      onChange(res.nextValue);
      restoreSelection(res.nextStart, res.nextEnd);
    }
  };

  const handleFieldKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const mod = e.ctrlKey || e.metaKey;
    const keyLower = e.key.toLowerCase();

    if (mod && !e.shiftKey && !e.altKey && keyLower === "b") {
      e.preventDefault();
      e.stopPropagation();
      applyWrap("**", "**", "bold");
      return;
    }
    if (mod && !e.shiftKey && !e.altKey && keyLower === "i") {
      e.preventDefault();
      e.stopPropagation();
      applyWrap("*", "*", "italic");
      return;
    }
    if (mod && e.shiftKey && !e.altKey && keyLower === "x") {
      e.preventDefault();
      e.stopPropagation();
      applyWrap("~~", "~~", "strikethrough");
      return;
    }
    if (mod && !e.shiftKey && !e.altKey && (e.key === "`" || keyLower === "e")) {
      e.preventDefault();
      e.stopPropagation();
      applyWrap("`", "`", "code");
      return;
    }
    if (mod && e.shiftKey && !e.altKey && keyLower === "k") {
      e.preventDefault();
      e.stopPropagation();
      openLinkEditor();
      return;
    }

    onKeyDown?.(e);
  };

  const handleFieldContextMenu = (
    e: React.MouseEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const hasSelection = end > start;
    const selectedText = hasSelection ? value.slice(start, end) : "";
    const existingLink = findMarkdownLinkAtSelection(value, start, end);

    const entries: OrvenContextMenuEntry[] = [];

    if (existingLink) {
      entries.push(
        {
          id: "note-link-header",
          type: "header",
          label: existingLink.label,
        },
        {
          id: "note-link-edit",
          label: "Edit Attached Link...",
          shortcut: "Ctrl+Shift+K",
          icon: <Pencil className="w-3.5 h-3.5" />,
          onSelect: () => openLinkEditor(start, end),
        },
        {
          id: "note-link-open",
          label: "Open Link",
          icon: <ExternalLink className="w-3.5 h-3.5" />,
          onSelect: () => openExternalUrl(existingLink.url),
        },
        {
          id: "note-link-copy",
          label: "Copy Link URL",
          icon: <Copy className="w-3.5 h-3.5" />,
          onSelect: () => {
            try {
              navigator.clipboard?.writeText(existingLink.url);
            } catch {}
          },
        },
        {
          id: "note-link-unlink",
          label: "Remove Link",
          icon: <Unlink className="w-3.5 h-3.5" />,
          danger: true,
          onSelect: () => {
            const res = unlinkMarkdownLink(value, existingLink);
            onChange(res.nextValue);
            restoreSelection(res.nextStart, res.nextEnd);
          },
        },
        { id: "note-link-div", type: "divider" }
      );
    } else {
      entries.push(
        {
          id: "note-add-link",
          label: hasSelection ? "Hyperlink Selection..." : "Insert Link...",
          shortcut: "Ctrl+Shift+K",
          icon: <Link2 className="w-3.5 h-3.5" />,
          onSelect: () => openLinkEditor(start, end),
        },
        { id: "note-add-div", type: "divider" }
      );
    }

    entries.push(
      {
        id: "note-format-menu",
        label: "Format",
        icon: <Bold className="w-3.5 h-3.5" />,
        children: [
          {
            id: "fmt-bold",
            label: "Bold",
            shortcut: "Ctrl+B",
            icon: <Bold className="w-3.5 h-3.5" />,
            onSelect: () => applyWrap("**", "**", "bold"),
          },
          {
            id: "fmt-italic",
            label: "Italic",
            shortcut: "Ctrl+I",
            icon: <Italic className="w-3.5 h-3.5" />,
            onSelect: () => applyWrap("*", "*", "italic"),
          },
          {
            id: "fmt-strike",
            label: "Strikethrough",
            shortcut: "Ctrl+Shift+X",
            icon: <Strikethrough className="w-3.5 h-3.5" />,
            onSelect: () => applyWrap("~~", "~~", "strikethrough"),
          },
          {
            id: "fmt-code",
            label: "Inline Code",
            shortcut: "Ctrl+`",
            icon: <Code className="w-3.5 h-3.5" />,
            onSelect: () => applyWrap("`", "`", "code"),
          },
          ...(multiline
            ? [
                {
                  id: "fmt-bullet",
                  label: "Bullet Point",
                  icon: <List className="w-3.5 h-3.5" />,
                  onSelect: applyBullet,
                } as OrvenContextMenuEntry,
              ]
            : []),
        ],
      },
      { id: "note-clip-div", type: "divider" },
      {
        id: "note-cut",
        label: "Cut",
        shortcut: "Ctrl+X",
        icon: <Scissors className="w-3.5 h-3.5" />,
        disabled: !hasSelection,
        onSelect: async () => {
          if (!hasSelection) return;
          try {
            await navigator.clipboard?.writeText(selectedText);
          } catch {}
          const next = value.slice(0, start) + value.slice(end);
          onChange(next);
          restoreSelection(start, start);
        },
      },
      {
        id: "note-copy",
        label: "Copy",
        shortcut: "Ctrl+C",
        icon: <Copy className="w-3.5 h-3.5" />,
        disabled: !hasSelection,
        onSelect: async () => {
          if (!hasSelection) return;
          try {
            await navigator.clipboard?.writeText(selectedText);
          } catch {}
        },
      },
      {
        id: "note-paste",
        label: hasSelection ? "Paste (or Hyperlink URL)" : "Paste",
        shortcut: "Ctrl+V",
        onSelect: async () => {
          try {
            const clip = await navigator.clipboard?.readText();
            if (!clip) return;
            const smart = pasteUrlOntoSelection(value, start, end, clip);
            if (smart.handled) {
              onChange(smart.nextValue);
              restoreSelection(smart.nextStart, smart.nextEnd);
            } else {
              const next = value.slice(0, start) + clip + value.slice(end);
              const caret = start + clip.length;
              onChange(next);
              restoreSelection(caret, caret);
            }
          } catch {}
        },
      },
      {
        id: "note-select-all",
        label: "Select All",
        shortcut: "Ctrl+A",
        disabled: !value,
        onSelect: () => {
          el.focus();
          el.select();
        },
      }
    );

    openContextMenu(e, entries);
  };

  const hasClear = Boolean(onClear && value);

  const toolbarBtnCls =
    "h-6 w-6 rounded-md inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0";

  return (
    <div className={`min-w-0 ${className}`}>
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyWrap("**", "**", "bold")}
              title="Bold (Ctrl+B)"
              aria-label="Bold"
              className={toolbarBtnCls}
            >
              <Bold className="w-3 h-3" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyWrap("*", "*", "italic")}
              title="Italic (Ctrl+I)"
              aria-label="Italic"
              className={toolbarBtnCls}
            >
              <Italic className="w-3 h-3" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyWrap("~~", "~~", "strikethrough")}
              title="Strikethrough (Ctrl+Shift+X)"
              aria-label="Strikethrough"
              className={toolbarBtnCls}
            >
              <Strikethrough className="w-3 h-3" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyWrap("`", "`", "code")}
              title="Inline Code (Ctrl+`)"
              aria-label="Inline code"
              className={toolbarBtnCls}
            >
              <Code className="w-3 h-3" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => openLinkEditor()}
              title="Insert / Edit Link (Ctrl+Shift+K · or paste URL onto selected text)"
              aria-label="Insert or edit link"
              className={toolbarBtnCls}
            >
              <Link2 className="w-3 h-3" />
            </button>
            {multiline && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={applyBullet}
                title="Bullet point"
                aria-label="Bullet point"
                className={toolbarBtnCls}
              >
                <List className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setPreviewMode((p) => !p)}
            title={previewMode ? "Switch back to editing" : "Preview formatted note"}
            className={`h-6 px-1.5 rounded-md inline-flex items-center gap-1 text-[0.6875rem] font-medium transition-colors cursor-pointer ${
              previewMode
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08]"
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>{previewMode ? "Edit" : "Preview"}</span>
          </button>
        </div>
      )}

      {previewMode ? (
        <div
          className={`w-full rounded-xl orven-input px-3 py-2 text-xs leading-relaxed text-slate-700 dark:text-zinc-200 min-h-[var(--ctrl-height)] ${inputClassName}`}
        >
          {value.trim() ? (
            <OrvenMarkdownText text={value} onChangeText={onChange} />
          ) : (
            <span className="text-slate-400 dark:text-zinc-500 italic">
              Nothing to preview yet...
            </span>
          )}
        </div>
      ) : (
        <div className="relative min-w-0">
          {multiline ? (
            <textarea
              ref={fieldRef as React.RefObject<HTMLTextAreaElement>}
              value={value}
              rows={rows}
              autoFocus={autoFocus}
              onChange={(e) => onChange(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={handleFieldKeyDown}
              onContextMenu={handleFieldContextMenu}
              placeholder={placeholder}
              aria-label={ariaLabel}
              className={`w-full px-3 py-2 ${
                hasClear ? "pr-8" : ""
              } rounded-xl orven-input text-xs sm:text-sm leading-relaxed resize-y placeholder:text-slate-400 dark:placeholder:text-zinc-500 ${inputClassName}`}
            />
          ) : (
            <input
              ref={fieldRef as React.RefObject<HTMLInputElement>}
              type="text"
              value={value}
              autoFocus={autoFocus}
              onChange={(e) => onChange(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={handleFieldKeyDown}
              onContextMenu={handleFieldContextMenu}
              placeholder={placeholder}
              aria-label={ariaLabel}
              className={`w-full ${
                compact ? "h-8 px-2.5 text-xs rounded-lg" : "fl-input px-3 rounded-xl"
              } ${
                hasClear ? "pr-8" : ""
              } orven-input placeholder:text-slate-400 dark:placeholder:text-zinc-500 ${inputClassName}`}
            />
          )}

          {hasClear && (
            <button
              type="button"
              tabIndex={-1}
              onClick={onClear}
              title="Clear note"
              aria-label="Clear note"
              className={`absolute right-2 ${
                multiline ? "top-2" : "top-1/2 -translate-y-1/2"
              } w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-900 dark:text-zinc-500 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors cursor-pointer`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {linkModalState && (
        <OrvenLinkEditorModal
          open={true}
          initialLabel={linkModalState.initialLabel}
          initialUrl={linkModalState.initialUrl}
          canRemove={linkModalState.canRemove}
          onSave={(nextLabel, nextUrl) => {
            const res = replaceMarkdownLink(
              value,
              linkModalState.start,
              linkModalState.end,
              nextLabel,
              nextUrl
            );
            onChange(res.nextValue);
            restoreSelection(res.nextStart, res.nextEnd);
          }}
          onRemove={
            linkModalState.existingLink
              ? () => {
                  const res = unlinkMarkdownLink(
                    value,
                    linkModalState.existingLink!
                  );
                  onChange(res.nextValue);
                  restoreSelection(res.nextStart, res.nextEnd);
                }
              : undefined
          }
          onClose={() => setLinkModalState(null)}
        />
      )}
    </div>
  );
};
