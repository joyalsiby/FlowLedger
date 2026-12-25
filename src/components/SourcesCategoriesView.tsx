import React, { useState } from "react";
import {
  Archive,
  Check,
  Edit3,
  Eraser,
  Filter,
  GitMerge,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { Category, PaymentMethod, Source } from "../types";
import { CURRENCY_CONFIG, formatCurrency } from "../utils/formatters";
import {
  ActionButton,
  ConfirmModal,
  EmptyStateBox,
  IconActionButton,
  OrvenContextMenuEntry,
  OrvenInput,
  OrvenSelect,
  SectionHeader,
  SegmentedMeter,
  SurfaceCard,
  useContextMenu,
  useWorkspaceLayout,
} from "./ui/OrvenUI";

interface SourcesCategoriesViewProps {
  sources: Source[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  currency: string;
  onRenameSource: (
    id: string,
    newName: string,
    defaultCategoryId?: string | null,
    lastPaymentMethodId?: string | null
  ) => Promise<void>;
  onMergeSources: (fromId: string, intoId: string) => Promise<void>;
  onToggleArchiveSource: (id: string, isArchived: boolean) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
  onDeleteUnusedSources: () => Promise<void>;
  onSaveCategory: (params: {
    id?: string | null;
    name: string;
    kind: "Expense" | "Income" | "Both";
    color: string;
    icon: string;
    monthlyBudget?: number | null;
  }) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onFilterLedgerBySource?: (sourceName: string) => void;
  onFilterLedgerByCategory?: (categoryId: string) => void;
  onNotify?: (msg: string) => void;
}

const PRESET_COLORS = [
  "#10b981",
  "#f59e0b",
  "#f43f5e",
  "#38bdf8",
  "#a855f7",
  "#14b8a6",
  "#f97316",
  "#ec4899",
  "#6366f1",
  "#64748b",
];

export const SourcesCategoriesView: React.FC<SourcesCategoriesViewProps> = ({
  sources,
  categories,
  paymentMethods,
  currency,
  onRenameSource,
  onMergeSources,
  onToggleArchiveSource,
  onDeleteSource,
  onDeleteUnusedSources,
  onSaveCategory,
  onDeleteCategory,
  onFilterLedgerBySource,
  onFilterLedgerByCategory,
}) => {
  const { openContextMenu } = useContextMenu();
  const { isNarrow } = useWorkspaceLayout();
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const [editingSourceId, setEditingSourceId] = useState<string | null>(null);
  const [editSourceName, setEditSourceName] = useState("");
  const [editSourceCatId, setEditSourceCatId] = useState("");
  const [editSourcePmId, setEditSourcePmId] = useState("");

  const [mergeFromId, setMergeFromId] = useState("");
  const [mergeIntoId, setMergeIntoId] = useState("");

  const [catId, setCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState("");
  const [catKind, setCatKind] = useState<"Expense" | "Income" | "Both">(
    "Expense"
  );
  const [catColor, setCatColor] = useState("#10b981");
  const [catBudget, setCatBudget] = useState("");
  const [catMsg, setCatMsg] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const filteredSources = sources.filter((s) => {
    if (!showArchived && s.isArchived) return false;
    if (
      search.trim() &&
      !s.name.toLowerCase().includes(search.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const unusedSourcesCount = sources.filter((s) => s.txCount === 0).length;

  const categoryOptions = categories.map((c) => ({
    value: c.id,
    label: c.name,
    dotColor: c.color,
  }));

  const paymentMethodOptions = paymentMethods.map((p) => ({
    value: p.id,
    label: p.name,
  }));

  const handleMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergeFromId || !mergeIntoId || mergeFromId === mergeIntoId) return;
    await onMergeSources(mergeFromId, mergeIntoId);
    setMergeFromId("");
    setMergeIntoId("");
  };

  const handleSaveCategoryForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      setCatMsg(
        "Enter a category name first (e.g. Dining, Cloud, Electronics)."
      );
      setTimeout(() => setCatMsg(null), 3200);
      return;
    }
    setCatMsg(null);
    await onSaveCategory({
      id: catId,
      name: catName.trim(),
      kind: catKind,
      color: catColor,
      icon: "Tag",
      monthlyBudget: catBudget.trim() ? Number(catBudget) : null,
    });
    setCatId(null);
    setCatName("");
    setCatBudget("");
  };

  return (
    <div className="fl-grid-12 fl-grid-gap">
      {/* Left 7 Columns: Saved Sources Registry */}
      <div className="fl-col-7 fl-stack min-w-0">
        <SurfaceCard className="space-y-3.5">
          <SectionHeader
            title={`Saved Sources (${sources.length})`}
            description="Each source remembers its default category and payment method for instant auto-fill."
            actions={
              <>
                {unusedSourcesCount > 0 && (
                  <ActionButton
                    variant="glass"
                    size="sm"
                    onClick={() =>
                      setConfirmState({
                        title: `Clean up ${unusedSourcesCount} unused source(s)?`,
                        description:
                          "This permanently removes all saved sources that currently have 0 transactions linked to them.",
                        confirmLabel: `Remove ${unusedSourcesCount} Unused`,
                        onConfirm: () => onDeleteUnusedSources(),
                      })
                    }
                    title="Remove all sources with 0 linked transactions"
                  >
                    <Eraser className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                    <span>Clean {unusedSourcesCount} Unused</span>
                  </ActionButton>
                )}

                <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-zinc-400 cursor-pointer shrink-0 select-none">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                    className="rounded accent-emerald-500"
                  />
                  Show archived
                </label>
              </>
            }
          />

          {/* Dedicated Search Row + Separated Merge Bar */}
          <div className="space-y-2.5">
            <OrvenInput
              size="md"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch("")}
              clearTitle="Clear search"
              leftIcon={<Search className="w-4 h-4" />}
              placeholder="Search saved sources..."
            />

            {sources.length > 1 && (
              <form
                onSubmit={handleMerge}
                className="p-2.5 rounded-xl bg-slate-100/70 dark:bg-white/[0.025] flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-500 dark:text-zinc-400">
                  <GitMerge className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  Consolidate duplicates:
                </span>
                <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-0">
                  <OrvenSelect
                    size="sm"
                    value={mergeFromId}
                    onChange={setMergeFromId}
                    placeholder="Duplicate source..."
                    className="flex-1 min-w-[8.5rem]"
                    options={[
                      { value: "", label: "Duplicate source..." },
                      ...sources.map((s) => ({
                        value: s.id,
                        label: s.name,
                        sublabel: `(${s.txCount})`,
                      })),
                    ]}
                  />
                  <span className="text-slate-400 dark:text-zinc-500">into</span>
                  <OrvenSelect
                    size="sm"
                    value={mergeIntoId}
                    onChange={setMergeIntoId}
                    placeholder="Target source..."
                    className="flex-1 min-w-[8.5rem]"
                    options={[
                      { value: "", label: "Target source..." },
                      ...sources
                        .filter((s) => s.id !== mergeFromId)
                        .map((s) => ({
                          value: s.id,
                          label: s.name,
                          sublabel: `(${s.txCount})`,
                        })),
                    ]}
                  />
                  <ActionButton
                    type="submit"
                    variant="glass"
                    size="sm"
                    title="Reassign all transactions and subscriptions from the duplicate source into the target source"
                    disabled={!mergeFromId || !mergeIntoId}
                  >
                    Merge
                  </ActionButton>
                </div>
              </form>
            )}
          </div>

          {/* Sources Table (Desktop) / Compact List (Narrow Workspaces) */}
          {isNarrow ? (
            <div className="rounded-xl bg-slate-50/70 dark:bg-black/20 divide-y divide-slate-200/60 dark:divide-white/[0.045]">
              {filteredSources.length === 0 ? (
                <EmptyStateBox
                  title="No saved sources match this view"
                  subtitle="Sources are saved automatically when you log transactions."
                />
              ) : (
                filteredSources.map((src) => {
                  const isEditing = editingSourceId === src.id;
                  if (isEditing) {
                    return (
                      <div
                        key={src.id}
                        className="p-3 bg-emerald-50/50 dark:bg-white/[0.025] space-y-2"
                      >
                        <input
                          type="text"
                          value={editSourceName}
                          onChange={(e) => setEditSourceName(e.target.value)}
                          className="w-full h-8 px-2.5 rounded-lg orven-input text-xs"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <OrvenSelect
                            size="sm"
                            value={editSourceCatId}
                            onChange={setEditSourceCatId}
                            options={categoryOptions}
                          />
                          <OrvenSelect
                            size="sm"
                            value={editSourcePmId}
                            onChange={setEditSourcePmId}
                            options={paymentMethodOptions}
                          />
                        </div>
                        <div className="flex items-center justify-end gap-1.5">
                          <ActionButton
                            variant="glass"
                            size="sm"
                            onClick={() => setEditingSourceId(null)}
                          >
                            Cancel
                          </ActionButton>
                          <ActionButton
                            variant="emerald"
                            size="sm"
                            onClick={async () => {
                              await onRenameSource(
                                src.id,
                                editSourceName,
                                editSourceCatId,
                                editSourcePmId
                              );
                              setEditingSourceId(null);
                            }}
                          >
                            Save
                          </ActionButton>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={src.id}
                      className={`p-3 flex items-start justify-between gap-2.5 ${
                        src.isArchived ? "opacity-50" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="font-semibold text-sm text-slate-900 dark:text-white truncate"
                            title={src.name}
                          >
                            {src.name}
                          </span>
                          <span className="tabular-nums text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                            {formatCurrency(src.totalSpent, currency)}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>{src.defaultCategoryName || "General"}</span>
                          <span>·</span>
                          <span>{src.lastPaymentMethodName || "UPI"}</span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {src.txCount}{" "}
                            {src.txCount === 1 ? "entry" : "entries"}
                          </span>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1 shrink-0">
                        <IconActionButton
                          size="sm"
                          onClick={() => {
                            setEditingSourceId(src.id);
                            setEditSourceName(src.name);
                            setEditSourceCatId(
                              src.defaultCategoryId || "cat-food"
                            );
                            setEditSourcePmId(
                              src.lastPaymentMethodId || "pm-upi"
                            );
                          }}
                          title="Edit source defaults"
                          aria-label="Edit source defaults"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </IconActionButton>
                        <IconActionButton
                          size="sm"
                          variant="amber"
                          onClick={() =>
                            onToggleArchiveSource(src.id, !src.isArchived)
                          }
                          title={
                            src.isArchived
                              ? "Unarchive source"
                              : "Archive source"
                          }
                          aria-label={
                            src.isArchived
                              ? "Unarchive source"
                              : "Archive source"
                          }
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </IconActionButton>
                        <IconActionButton
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            if (src.txCount === 0) {
                              onDeleteSource(src.id);
                            } else {
                              setConfirmState({
                                title: `Delete source "${src.name}"?`,
                                description: `This source has ${src.txCount} transaction(s). Deleting it removes it from auto-fill suggestions while keeping your past transactions intact.`,
                                confirmLabel: "Delete Source",
                                onConfirm: () => onDeleteSource(src.id),
                              });
                            }
                          }}
                          title="Delete source"
                          aria-label="Delete source"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconActionButton>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
          <div className="overflow-x-auto rounded-xl bg-slate-50/70 dark:bg-black/20">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/[0.055] text-xs font-medium text-slate-400 dark:text-zinc-500">
                  <th className="fl-cell !px-3 whitespace-nowrap">Source</th>
                  <th className="fl-cell !px-2.5 whitespace-nowrap">
                    Default Category
                  </th>
                  <th className="fl-cell !px-2.5 whitespace-nowrap">
                    Default Method
                  </th>
                  <th className="fl-cell !px-2 text-right whitespace-nowrap">
                    Entries
                  </th>
                  <th className="fl-cell !px-2.5 text-right whitespace-nowrap">
                    Total Spend
                  </th>
                  <th className="fl-cell !px-3 text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.045]">
                {filteredSources.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyStateBox
                        title="No saved sources match this view"
                        subtitle="Sources are saved automatically when you log transactions."
                      />
                    </td>
                  </tr>
                ) : (
                  filteredSources.map((src) => {
                    const isEditing = editingSourceId === src.id;
                    if (isEditing) {
                      return (
                        <tr
                          key={src.id}
                          className="bg-emerald-50/50 dark:bg-white/[0.025]"
                        >
                          <td className="fl-cell !px-3">
                            <input
                              type="text"
                              value={editSourceName}
                              onChange={(e) =>
                                setEditSourceName(e.target.value)
                              }
                              className="w-full min-w-[8rem] h-8 px-2.5 rounded-lg orven-input text-xs"
                            />
                          </td>
                          <td className="fl-cell !px-2.5">
                            <OrvenSelect
                              size="sm"
                              value={editSourceCatId}
                              onChange={setEditSourceCatId}
                              options={categoryOptions}
                              className="min-w-[8.5rem]"
                            />
                          </td>
                          <td className="fl-cell !px-2.5">
                            <OrvenSelect
                              size="sm"
                              value={editSourcePmId}
                              onChange={setEditSourcePmId}
                              options={paymentMethodOptions}
                              className="min-w-[7.5rem]"
                            />
                          </td>
                          <td
                            colSpan={3}
                            className="fl-cell !px-3 text-right whitespace-nowrap"
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <ActionButton
                                variant="emerald"
                                size="sm"
                                onClick={async () => {
                                  await onRenameSource(
                                    src.id,
                                    editSourceName,
                                    editSourceCatId,
                                    editSourcePmId
                                  );
                                  setEditingSourceId(null);
                                }}
                              >
                                Save
                              </ActionButton>
                              <ActionButton
                                variant="glass"
                                size="sm"
                                onClick={() => setEditingSourceId(null)}
                              >
                                Cancel
                              </ActionButton>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr
                        key={src.id}
                        onContextMenu={(e) => {
                          const entries: OrvenContextMenuEntry[] = [
                            {
                              type: "header",
                              label: src.name,
                              sublabel: `${src.txCount} ${
                                src.txCount === 1 ? "entry" : "entries"
                              }`,
                            },
                            ...(onFilterLedgerBySource
                              ? [
                                  {
                                    id: "src-filter",
                                    label: "View in Ledger",
                                    icon: <Filter className="w-3.5 h-3.5" />,
                                    onSelect: () =>
                                      onFilterLedgerBySource(src.name),
                                  } as OrvenContextMenuEntry,
                                ]
                              : []),
                            {
                              id: "src-edit",
                              label: "Edit Source",
                              icon: <Edit3 className="w-3.5 h-3.5" />,
                              onSelect: () => {
                                setEditingSourceId(src.id);
                                setEditSourceName(src.name);
                                setEditSourceCatId(
                                  src.defaultCategoryId || "cat-food"
                                );
                                setEditSourcePmId(
                                  src.lastPaymentMethodId || "pm-upi"
                                );
                              },
                            },
                            {
                              id: "src-archive",
                              label: src.isArchived ? "Restore" : "Archive",
                              icon: <Archive className="w-3.5 h-3.5" />,
                              onSelect: () =>
                                onToggleArchiveSource(src.id, !src.isArchived),
                            },
                            { type: "divider" },
                            {
                              id: "src-delete",
                              label: "Delete",
                              icon: <Trash2 className="w-3.5 h-3.5" />,
                              danger: true,
                              onSelect: () => {
                                if (src.txCount === 0) {
                                  onDeleteSource(src.id);
                                } else {
                                  setConfirmState({
                                    title: `Delete source "${src.name}"?`,
                                    description: `This source has ${src.txCount} transaction(s). Deleting it removes it from auto-fill suggestions while keeping your past transactions intact.`,
                                    confirmLabel: "Delete Source",
                                    onConfirm: () => onDeleteSource(src.id),
                                  });
                                }
                              },
                            },
                          ];
                          openContextMenu(e, entries);
                        }}
                        className={`${
                          src.isArchived ? "opacity-50" : ""
                        } hover:bg-slate-50/80 dark:hover:bg-white/[0.02]`}
                      >
                        <td className="fl-cell !px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          <span
                            className="block max-w-[11rem] truncate"
                            title={src.name}
                          >
                            {src.name}
                          </span>
                        </td>
                        <td className="fl-cell !px-2.5 text-slate-600 dark:text-zinc-300 whitespace-nowrap">
                          {src.defaultCategoryName || "General"}
                        </td>
                        <td className="fl-cell !px-2.5 text-slate-600 dark:text-zinc-300 whitespace-nowrap">
                          {src.lastPaymentMethodName || "UPI"}
                        </td>
                        <td className="fl-cell !px-2 text-right tabular-nums text-slate-500 dark:text-zinc-400">
                          {src.txCount}
                        </td>
                        <td className="fl-cell !px-2.5 text-right tabular-nums font-semibold whitespace-nowrap text-slate-900 dark:text-white">
                          {formatCurrency(src.totalSpent, currency)}
                        </td>
                        <td className="fl-cell !px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <IconActionButton
                              size="sm"
                              onClick={() => {
                                setEditingSourceId(src.id);
                                setEditSourceName(src.name);
                                setEditSourceCatId(
                                  src.defaultCategoryId || "cat-food"
                                );
                                setEditSourcePmId(
                                  src.lastPaymentMethodId || "pm-upi"
                                );
                              }}
                              title="Edit source defaults"
                              aria-label="Edit source defaults"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </IconActionButton>
                            <IconActionButton
                              size="sm"
                              variant="amber"
                              onClick={() =>
                                onToggleArchiveSource(src.id, !src.isArchived)
                              }
                              title={
                                src.isArchived
                                  ? "Unarchive source"
                                  : "Archive source"
                              }
                              aria-label={
                                src.isArchived
                                  ? "Unarchive source"
                                  : "Archive source"
                              }
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </IconActionButton>
                            <IconActionButton
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                if (src.txCount === 0) {
                                  onDeleteSource(src.id);
                                } else {
                                  setConfirmState({
                                    title: `Delete source "${src.name}"?`,
                                    description: `This source has ${src.txCount} transaction(s). Deleting it removes it from auto-fill suggestions while keeping your past transactions intact.`,
                                    confirmLabel: "Delete Source",
                                    onConfirm: () => onDeleteSource(src.id),
                                  });
                                }
                              }}
                              title={
                                src.txCount === 0
                                  ? "Delete unused source"
                                  : "Delete source"
                              }
                              aria-label="Delete source"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </IconActionButton>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          )}
        </SurfaceCard>
      </div>

      {/* Right 5 Columns: Categories & Monthly Budgets */}
      <div className="fl-col-5 fl-stack min-w-0">
        <SurfaceCard className="space-y-3.5">
          <SectionHeader
            icon={<Tag className="w-4 h-4" />}
            title="Categories & Monthly Budgets"
            description="Manage categories and optional monthly spending targets."
          />

          <form onSubmit={handleSaveCategoryForm} className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <OrvenInput
                size="md"
                type="text"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                onClear={() => setCatName("")}
                clearTitle="Clear category name"
                placeholder="Category name..."
                containerClassName="flex-1 min-w-[10rem]"
              />
              <OrvenInput
                size="md"
                type="number"
                value={catBudget}
                onChange={(e) => setCatBudget(e.target.value)}
                onClear={() => setCatBudget("")}
                clearTitle="Clear monthly target"
                placeholder={`Monthly target (${
                  CURRENCY_CONFIG[currency]?.symbol.trim() || currency
                })`}
                className="tabular-nums"
                containerClassName="flex-1 min-w-[8.75rem] max-w-[12rem]"
              />
              <div className="flex gap-1.5 shrink-0">
                <ActionButton
                  type="submit"
                  variant="pearl"
                  size="md"
                  title={
                    catId
                      ? "Save changes to this category (Enter)"
                      : "Create new category with optional monthly target (Enter)"
                  }
                  className="!px-3.5"
                >
                  {catId ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Update
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" /> Add
                    </>
                  )}
                </ActionButton>
                {(catId ||
                  catName.trim() !== "" ||
                  catBudget.trim() !== "") && (
                  <ActionButton
                    type="button"
                    variant="glass"
                    size="md"
                    title="Clear category form"
                    aria-label="Clear category form"
                    className="w-9 !p-0"
                    onClick={() => {
                      setCatId(null);
                      setCatName("");
                      setCatBudget("");
                    }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </ActionButton>
                )}
              </div>
            </div>

            <div className="px-2.5 py-2 rounded-xl bg-slate-100/70 dark:bg-white/[0.025] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-400 dark:text-zinc-500 mr-1">
                  Color:
                </span>
                {PRESET_COLORS.map((hex) => {
                  const active = catColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setCatColor(hex)}
                      aria-label={`Select color ${hex}`}
                      className={`w-4 h-4 rounded-full transition-all cursor-pointer ${
                        active
                          ? "ring-2 ring-offset-2 ring-slate-900 dark:ring-white ring-offset-white dark:ring-offset-[#13161b] scale-110"
                          : "opacity-65 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
              {catMsg && (
                <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                  {catMsg}
                </span>
              )}
            </div>
          </form>

          <div className="divide-y divide-slate-200/60 dark:divide-white/[0.045]">
            {categories.map((cat) => {
              const budget = cat.monthlyBudget || 0;
              const pct =
                budget > 0
                  ? Math.min(
                      100,
                      Math.round((cat.currentMonthSpent / budget) * 100)
                    )
                  : 0;
              return (
                <div
                  key={cat.id}
                  onContextMenu={(e) => {
                    const entries: OrvenContextMenuEntry[] = [
                      {
                        type: "header",
                        label: cat.name,
                        sublabel:
                          budget > 0
                            ? `${formatCurrency(
                                cat.currentMonthSpent,
                                currency
                              )} / ${formatCurrency(budget, currency)}`
                            : formatCurrency(cat.currentMonthSpent, currency),
                      },
                      ...(onFilterLedgerByCategory
                        ? [
                            {
                              id: "cat-filter",
                              label: "View in Ledger",
                              icon: <Filter className="w-3.5 h-3.5" />,
                              onSelect: () => onFilterLedgerByCategory(cat.id),
                            } as OrvenContextMenuEntry,
                          ]
                        : []),
                      {
                        id: "cat-edit",
                        label: "Edit Category",
                        icon: <Edit3 className="w-3.5 h-3.5" />,
                        onSelect: () => {
                          setCatId(cat.id);
                          setCatName(cat.name);
                          setCatKind(cat.kind);
                          setCatColor(cat.color);
                          setCatBudget(
                            cat.monthlyBudget ? String(cat.monthlyBudget) : ""
                          );
                        },
                      },
                      { type: "divider" },
                      {
                        id: "cat-delete",
                        label: "Delete",
                        icon: <Trash2 className="w-3.5 h-3.5" />,
                        danger: true,
                        onSelect: () =>
                          setConfirmState({
                            title: `Delete category "${cat.name}"?`,
                            description:
                              "Existing transactions in this category will remain intact and fall back to Uncategorized.",
                            confirmLabel: "Delete Category",
                            onConfirm: () => onDeleteCategory(cat.id),
                          }),
                      },
                    ];
                    openContextMenu(e, entries);
                  }}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                      <div className="flex items-center gap-2.5 font-medium text-slate-800 dark:text-zinc-100 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate" title={cat.name}>
                          {cat.name}
                        </span>
                      </div>
                      <span className="tabular-nums text-xs text-slate-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
                        {budget > 0 ? (
                          <>
                            <strong className="font-semibold text-slate-700 dark:text-zinc-200">
                              {formatCurrency(cat.currentMonthSpent, currency)}
                            </strong>{" "}
                            / {formatCurrency(budget, currency)}
                          </>
                        ) : cat.currentMonthSpent > 0 ? (
                          <strong className="font-semibold text-slate-700 dark:text-zinc-200">
                            {formatCurrency(cat.currentMonthSpent, currency)}
                          </strong>
                        ) : (
                          <span className="text-slate-400 dark:text-zinc-500">
                            No target
                          </span>
                        )}
                      </span>
                    </div>
                    {budget > 0 && (
                      <SegmentedMeter percent={pct} segments={22} />
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <IconActionButton
                      size="sm"
                      onClick={() => {
                        setCatId(cat.id);
                        setCatName(cat.name);
                        setCatKind(cat.kind);
                        setCatColor(cat.color);
                        setCatBudget(
                          cat.monthlyBudget ? String(cat.monthlyBudget) : ""
                        );
                      }}
                      title="Edit category"
                      aria-label="Edit category"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </IconActionButton>
                    <IconActionButton
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        setConfirmState({
                          title: `Delete category "${cat.name}"?`,
                          description:
                            "Existing transactions in this category will remain intact and fall back to Uncategorized.",
                          confirmLabel: "Delete Category",
                          onConfirm: () => onDeleteCategory(cat.id),
                        })
                      }
                      title="Delete category"
                      aria-label="Delete category"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </IconActionButton>
                  </div>
                </div>
              );
            })}
          </div>
        </SurfaceCard>
      </div>

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ""}
        description={confirmState?.description || ""}
        confirmLabel={confirmState?.confirmLabel || "Confirm"}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
