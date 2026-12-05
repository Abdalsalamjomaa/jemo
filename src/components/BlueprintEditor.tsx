import {
  ArrowDown,
  ArrowUp,
  FolderPlus,
  GripVertical,
  Hash,
  Lock,
  Megaphone,
  MessageSquare,
  Plus,
  Radio,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import {
  addCategory,
  addChannelToCategory,
  deleteCategory,
  deleteChannel,
  moveChannel,
  reorderCategories,
  updateChannel,
} from '../shared/blueprintHelpers';
import { CHANNEL_TYPE_LABELS } from '../shared/discordPermissions';
import type {
  BlueprintCategory,
  BlueprintChannelType,
  ServerBlueprint,
} from '../shared/types';
import { ChannelInspector } from './ChannelInspector';
import { MessagesEditor } from './MessagesEditor';
import { RolesManager } from './RolesManager';

type EditorTab = 'channels' | 'roles' | 'messages' | 'json';

interface BlueprintEditorProps {
  blueprint: ServerBlueprint;
  aiGenerating: boolean;
  aiRefining: boolean;
  aiError: string | null;
  onChangeBlueprint: (next: ServerBlueprint) => void;
  onGenerateBlueprint: (prompt: string) => void;
  onRefineBlueprint: (feedback: string) => void;
}

type DragPayload =
  | { kind: 'category'; index: number }
  | { kind: 'channel'; sourceCategoryId: string; channelId: string };

function ChannelTypeIcon({ type }: { type: BlueprintChannelType }) {
  const cls = 'w-4 h-4 text-[#8B98B0] shrink-0';
  switch (type) {
    case 'voice':
      return <Volume2 className={cls} aria-hidden="true" />;
    case 'forum':
      return <MessageSquare className={cls} aria-hidden="true" />;
    case 'announcement':
      return <Megaphone className={cls} aria-hidden="true" />;
    case 'stage':
      return <Radio className={cls} aria-hidden="true" />;
    default:
      return <Hash className={cls} aria-hidden="true" />;
  }
}

export function BlueprintEditor({
  blueprint,
  aiGenerating,
  aiRefining,
  aiError,
  onChangeBlueprint,
  onGenerateBlueprint,
  onRefineBlueprint,
}: BlueprintEditorProps) {
  const [activeTab, setActiveTab] = useState<EditorTab>('channels');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    blueprint.categories[0]?.id ?? null
  );
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(
    blueprint.categories[0]?.channels[0]?.id ?? null
  );
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const totalChannels = blueprint.categories.reduce((acc, c) => acc + c.channels.length, 0);

  const handleUpdateCategory = (categoryId: string, patch: Partial<BlueprintCategory>) => {
    onChangeBlueprint({
      ...blueprint,
      categories: blueprint.categories.map((c) => (c.id === categoryId ? { ...c, ...patch } : c)),
    });
  };

  const handleAddCategory = () => {
    const next = addCategory(blueprint, `قسم-${blueprint.categories.length + 1}`);
    onChangeBlueprint(next);
    const created = next.categories[next.categories.length - 1];
    if (created) {
      setSelectedCategoryId(created.id);
      setSelectedChannelId(null);
    }
  };

  const handleAddChannel = (categoryId: string) => {
    const { blueprint: next, newChannelId } = addChannelToCategory(blueprint, categoryId, {
      name: 'قناة-جديدة',
      type: 'text',
      topic: 'وصف القناة الجديدة',
      nsfw: false,
      slowmodeSeconds: 0,
      isPrivate: false,
      allowedRoles: [],
    });
    onChangeBlueprint(next);
    setSelectedCategoryId(categoryId);
    setSelectedChannelId(newChannelId);
  };

  const handleDropOnCategory = (targetCategoryIndex: number, targetCategoryId: string) => {
    if (!dragPayload) return;
    if (dragPayload.kind === 'category') {
      onChangeBlueprint(reorderCategories(blueprint, dragPayload.index, targetCategoryIndex));
    } else if (dragPayload.kind === 'channel') {
      onChangeBlueprint(
        moveChannel(blueprint, dragPayload.sourceCategoryId, dragPayload.channelId, targetCategoryId)
      );
      setSelectedCategoryId(targetCategoryId);
      setSelectedChannelId(dragPayload.channelId);
    }
    setDragPayload(null);
    setDropTargetId(null);
  };

  const handleDropOnChannel = (targetCategoryId: string, targetChannelIndex: number) => {
    if (!dragPayload || dragPayload.kind !== 'channel') return;
    onChangeBlueprint(
      moveChannel(
        blueprint,
        dragPayload.sourceCategoryId,
        dragPayload.channelId,
        targetCategoryId,
        targetChannelIndex
      )
    );
    setSelectedCategoryId(targetCategoryId);
    setSelectedChannelId(dragPayload.channelId);
    setDragPayload(null);
    setDropTargetId(null);
  };

  return (
    <div className="space-y-6">
      {/* Blueprint Header & Segmented Editor Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#272E3F]">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight text-balance">
            {blueprint.serverName}
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1 max-w-2xl">{blueprint.summary}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#8B98B0] tabular-nums">
            <span>{blueprint.categories.length} تصنيفات</span>
            <span aria-hidden="true">·</span>
            <span>{totalChannels} قناة</span>
            <span aria-hidden="true">·</span>
            <span>{blueprint.roles.length} رتب</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Verification: {blueprint.settings.verificationLevel}</span>
          </div>
        </div>

        {/* Interactive Segmented Control */}
        <div
          role="tablist"
          aria-label="أقسام المحرر المرئي"
          className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-lg bg-[#141821] border border-[#272E3F] w-full sm:w-auto"
        >
          {(
            [
              { id: 'channels', label: 'القنوات والتصنيفات' },
              { id: 'roles', label: 'الرتب والصلاحيات' },
              { id: 'messages', label: 'القوانين والترحيب' },
              { id: 'json', label: 'مخطط JSON' },
            ] as Array<{ id: EditorTab; label: string }>
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium text-center whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-[#5865F2] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Visual Drag & Drop Channels + AI Inspector */}
      {activeTab === 'channels' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Visual Discord Structure Canvas */}
          <div className="xl:col-span-8 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  هيكل القنوات والتصنيفات (سحب وإفلات)
                </h2>
                <p className="text-xs text-[#8B98B0]">
                  اسحب أي تصنيف أو قناة لإعادة الترتيب أو النقل بين الأقسام، أو استخدم أزرار التحريك
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddCategory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1F2B] hover:bg-[#232A3B] border border-[#272E3F] text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إضافة تصنيف</span>
              </button>
            </div>

            <div className="space-y-3" data-testid="blueprint-categories-list">
              {blueprint.categories.map((category, catIndex) => {
                const isCatSelected =
                  selectedCategoryId === category.id && selectedChannelId === null;
                const isDropOver = dropTargetId === category.id;

                return (
                  <div
                    key={category.id}
                    draggable
                    onDragStart={() => setDragPayload({ kind: 'category', index: catIndex })}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropTargetId(category.id);
                    }}
                    onDragLeave={() => {
                      if (dropTargetId === category.id) setDropTargetId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropOnCategory(catIndex, category.id);
                    }}
                    className={`rounded-lg bg-[#141821] border transition-colors ${
                      isDropOver
                        ? 'border-[#5865F2] bg-[#1A2033]'
                        : isCatSelected
                          ? 'border-[#5865F2]/70'
                          : 'border-[#272E3F]'
                    }`}
                  >
                    {/* Category Header */}
                    <div className="px-4 py-3 border-b border-[#272E3F] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <GripVertical
                          className="w-4 h-4 text-[#64748B] cursor-grab shrink-0"
                          aria-hidden="true"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCategoryId(category.id);
                            setSelectedChannelId(null);
                          }}
                          className="text-sm font-semibold text-white hover:text-[#A5B4FC] truncate text-right"
                        >
                          {category.name}
                        </button>
                        {category.isPrivate && (
                          <Lock
                            className="w-3.5 h-3.5 text-[#F59E0B] shrink-0"
                            aria-label="تصنيف خاص"
                          />
                        )}
                        <span className="text-xs text-[#64748B] font-mono tabular-nums">
                          ({category.channels.length})
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeBlueprint(reorderCategories(blueprint, catIndex, catIndex - 1))
                          }
                          disabled={catIndex === 0}
                          aria-label={`نقل تصنيف ${category.name} لأعلى`}
                          className="p-1.5 text-[#8B98B0] hover:text-white disabled:opacity-30 rounded"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeBlueprint(reorderCategories(blueprint, catIndex, catIndex + 1))
                          }
                          disabled={catIndex === blueprint.categories.length - 1}
                          aria-label={`نقل تصنيف ${category.name} لأسفل`}
                          className="p-1.5 text-[#8B98B0] hover:text-white disabled:opacity-30 rounded"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddChannel(category.id)}
                          aria-label={`إضافة قناة في ${category.name}`}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs text-[#CBD5E1] hover:text-white hover:bg-[#1E2534] rounded transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>قناة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeBlueprint(deleteCategory(blueprint, category.id))}
                          disabled={blueprint.categories.length <= 1}
                          aria-label={`حذف تصنيف ${category.name}`}
                          className="p-1.5 text-[#8B98B0] hover:text-[#EF4444] disabled:opacity-30 rounded transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Channels Inside Category */}
                    <div className="divide-y divide-[#202636]">
                      {category.channels.length === 0 ? (
                        <div className="px-4 py-4 text-xs text-[#64748B]">
                          لا توجد قنوات في هذا التصنيف. اسحب قناة هنا أو اضغط "+ قناة".
                        </div>
                      ) : (
                        category.channels.map((channel, chIndex) => {
                          const isChSelected =
                            selectedCategoryId === category.id &&
                            selectedChannelId === channel.id;

                          return (
                            <div
                              key={channel.id}
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                setDragPayload({
                                  kind: 'channel',
                                  sourceCategoryId: category.id,
                                  channelId: channel.id,
                                });
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleDropOnChannel(category.id, chIndex);
                              }}
                              className={`px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                                isChSelected ? 'bg-[#1D2436]' : 'hover:bg-[#181D29]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <GripVertical
                                  className="w-3.5 h-3.5 text-[#475569] cursor-grab shrink-0"
                                  aria-hidden="true"
                                />
                                <ChannelTypeIcon type={channel.type} />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCategoryId(category.id);
                                    setSelectedChannelId(channel.id);
                                  }}
                                  className="text-right min-w-0 flex-1"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium text-[#E6EDF3] truncate">
                                      {channel.name}
                                    </span>
                                    {channel.isPrivate && (
                                      <Lock
                                        className="w-3 h-3 text-[#F59E0B] shrink-0"
                                        aria-label="قناة خاصة"
                                      />
                                    )}
                                  </div>
                                  <p className="text-xs text-[#8B98B0] truncate">
                                    {CHANNEL_TYPE_LABELS[channel.type].en}
                                    {channel.topic ? ` · ${channel.topic}` : ''}
                                  </p>
                                </button>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChangeBlueprint(
                                      moveChannel(
                                        blueprint,
                                        category.id,
                                        channel.id,
                                        category.id,
                                        chIndex - 1
                                      )
                                    )
                                  }
                                  disabled={chIndex === 0}
                                  aria-label={`تحريك قناة ${channel.name} لأعلى`}
                                  className="p-1 text-[#8B98B0] hover:text-white disabled:opacity-25 rounded"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChangeBlueprint(
                                      moveChannel(
                                        blueprint,
                                        category.id,
                                        channel.id,
                                        category.id,
                                        chIndex + 1
                                      )
                                    )
                                  }
                                  disabled={chIndex === category.channels.length - 1}
                                  aria-label={`تحريك قناة ${channel.name} لأسفل`}
                                  className="p-1 text-[#8B98B0] hover:text-white disabled:opacity-25 rounded"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onChangeBlueprint(
                                      deleteChannel(blueprint, category.id, channel.id)
                                    );
                                    if (selectedChannelId === channel.id) {
                                      setSelectedChannelId(null);
                                    }
                                  }}
                                  aria-label={`حذف قناة ${channel.name}`}
                                  className="p-1 text-[#8B98B0] hover:text-[#EF4444] rounded transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Studio Panel: AI Generator + Inspector */}
          <div className="xl:col-span-4">
            <ChannelInspector
              blueprint={blueprint}
              selectedCategoryId={selectedCategoryId}
              selectedChannelId={selectedChannelId}
              aiGenerating={aiGenerating}
              aiRefining={aiRefining}
              aiError={aiError}
              onGenerateBlueprint={onGenerateBlueprint}
              onRefineBlueprint={onRefineBlueprint}
              onUpdateCategory={handleUpdateCategory}
              onUpdateChannel={(catId, chId, patch) =>
                onChangeBlueprint(updateChannel(blueprint, catId, chId, patch))
              }
            />
          </div>
        </div>
      )}

      {/* Tab 2: Roles & Permissions */}
      {activeTab === 'roles' && (
        <RolesManager blueprint={blueprint} onChange={onChangeBlueprint} />
      )}

      {/* Tab 3: Messages & Settings */}
      {activeTab === 'messages' && (
        <MessagesEditor blueprint={blueprint} onChange={onChangeBlueprint} />
      )}

      {/* Tab 4: Structured Output JSON Inspector */}
      {activeTab === 'json' && (
        <div className="border border-[#272E3F] rounded-lg bg-[#141821] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#272E3F] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">مخطط السيرفر الخام (Structured JSON)</h2>
              <p className="text-xs text-[#8B98B0]">
                متوافق بالكامل مع responseSchema الخاص بـ @google/genai و discord.js v14
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([JSON.stringify(blueprint, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `discord-blueprint-${Date.now()}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="px-3 py-1.5 rounded-md bg-[#232A3B] hover:bg-[#2D364D] text-xs font-medium text-white whitespace-nowrap"
            >
              تصدير JSON
            </button>
          </div>
          <pre
            dir="ltr"
            className="p-4 text-xs font-mono text-[#CBD5E1] overflow-x-auto max-h-[600px] leading-relaxed"
          >
            {JSON.stringify(blueprint, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
