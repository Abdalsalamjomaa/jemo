import { AlertCircle, Loader2, RefreshCw, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { CHANNEL_TYPE_LABELS } from '../shared/discordPermissions';
import type {
  BlueprintCategory,
  BlueprintChannel,
  BlueprintChannelType,
  ServerBlueprint,
} from '../shared/types';

interface ChannelInspectorProps {
  blueprint: ServerBlueprint;
  selectedCategoryId: string | null;
  selectedChannelId: string | null;
  aiGenerating: boolean;
  aiRefining: boolean;
  aiError: string | null;
  onGenerateBlueprint: (prompt: string) => void;
  onRefineBlueprint: (feedback: string) => void;
  onUpdateCategory: (categoryId: string, patch: Partial<BlueprintCategory>) => void;
  onUpdateChannel: (
    categoryId: string,
    channelId: string,
    patch: Partial<BlueprintChannel>
  ) => void;
}

export function ChannelInspector({
  blueprint,
  selectedCategoryId,
  selectedChannelId,
  aiGenerating,
  aiRefining,
  aiError,
  onGenerateBlueprint,
  onRefineBlueprint,
  onUpdateCategory,
  onUpdateChannel,
}: ChannelInspectorProps) {
  const [promptText, setPromptText] = useState(
    'مجتمع برمجة عربي لتطوير الويب والذكاء الاصطناعي مع منتدى أسئلة ورومات صوتية للورش ومنطقة للإدارة'
  );
  const [feedbackText, setFeedbackText] = useState('');

  const selectedCategory =
    blueprint.categories.find((c) => c.id === selectedCategoryId) ?? null;
  const selectedChannel =
    selectedCategory?.channels.find((ch) => ch.id === selectedChannelId) ?? null;

  const handleGenerateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGenerateBlueprint(promptText);
  };

  const handleRefineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackText.trim()) return;
    onRefineBlueprint(feedbackText);
    setFeedbackText('');
  };

  const toggleChannelRole = (roleName: string) => {
    if (!selectedCategory || !selectedChannel) return;
    const exists = selectedChannel.allowedRoles.includes(roleName);
    const nextRoles = exists
      ? selectedChannel.allowedRoles.filter((r) => r !== roleName)
      : [...selectedChannel.allowedRoles, roleName];
    onUpdateChannel(selectedCategory.id, selectedChannel.id, { allowedRoles: nextRoles });
  };

  const toggleCategoryRole = (roleName: string) => {
    if (!selectedCategory) return;
    const exists = selectedCategory.allowedRoles.includes(roleName);
    const nextRoles = exists
      ? selectedCategory.allowedRoles.filter((r) => r !== roleName)
      : [...selectedCategory.allowedRoles, roleName];
    onUpdateCategory(selectedCategory.id, { allowedRoles: nextRoles });
  };

  return (
    <div className="space-y-6">
      {/* AI Blueprint Generator (Gemini Structured Outputs) */}
      <section className="border border-[#272E3F] rounded-lg bg-[#141821] p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-white">توليد مخطط جديد بالذكاء الاصطناعي</h3>
          <p className="text-xs text-[#8B98B0] mt-0.5">
            يولّد هيكل JSON كامل (تصنيفات، قنوات، رتب، قوانين) محمي ضد اختراق الأوامر
          </p>
        </div>

        <form onSubmit={handleGenerateSubmit} className="space-y-3">
          <div>
            <label htmlFor="ai-prompt-input" className="sr-only">
              وصف فكرة السيرفر
            </label>
            <textarea
              id="ai-prompt-input"
              rows={3}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="صف فكرة السيرفر: مثلاً سيرفر ألعاب، مجتمع برمجة، متجر رقمي..."
              className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white leading-relaxed placeholder:text-[#64748B] focus:outline-none focus:border-[#5865F2]"
            />
          </div>

          <button
            type="submit"
            disabled={aiGenerating || aiRefining}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            {aiGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>جارٍ توليد المخطط عبر Gemini...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" aria-hidden="true" />
                <span>توليد المخطط بالذكاء الاصطناعي</span>
              </>
            )}
          </button>
        </form>

        {/* Iterative AI Refinement */}
        <form onSubmit={handleRefineSubmit} className="pt-3 border-t border-[#272E3F] space-y-2.5">
          <label htmlFor="ai-refine-input" className="block text-xs font-medium text-[#CBD5E1]">
            تحسين تكراري على المخطط الحالي
          </label>
          <div className="flex gap-2">
            <input
              id="ai-refine-input"
              type="text"
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="مثال: أضف قسم بطولات وروم صوتي خاص بالـ VIP"
              className="flex-1 min-w-0 px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#5865F2]"
            />
            <button
              type="submit"
              disabled={aiRefining || aiGenerating || !feedbackText.trim()}
              aria-label="تطبيق التحسين بالذكاء الاصطناعي"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#232A3B] hover:bg-[#2D364D] disabled:opacity-45 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              {aiRefining ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>تحسين</span>
            </button>
          </div>
        </form>

        {aiError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 rounded-md bg-[#2A1619] border border-[#DC2626] text-xs text-[#FCA5A5] leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{aiError}</span>
          </div>
        )}
      </section>

      {/* Selected Channel or Category Inspector */}
      <section className="border border-[#272E3F] rounded-lg bg-[#141821] p-4 space-y-4">
        {selectedChannel && selectedCategory ? (
          <>
            <div>
              <h3 className="text-sm font-semibold text-white">خصائص القناة المحددة</h3>
              <p className="text-xs text-[#8B98B0] mt-0.5">
                التصنيف: {selectedCategory.name}
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="ch-name-edit" className="block text-xs font-medium text-[#CBD5E1] mb-1">
                  اسم القناة
                </label>
                <input
                  id="ch-name-edit"
                  type="text"
                  value={selectedChannel.name}
                  onChange={(e) =>
                    onUpdateChannel(selectedCategory.id, selectedChannel.id, {
                      name: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white focus:outline-none focus:border-[#5865F2]"
                />
              </div>

              <div>
                <label htmlFor="ch-type-edit" className="block text-xs font-medium text-[#CBD5E1] mb-1">
                  نوع القناة (ChannelType)
                </label>
                <select
                  id="ch-type-edit"
                  value={selectedChannel.type}
                  onChange={(e) =>
                    onUpdateChannel(selectedCategory.id, selectedChannel.id, {
                      type: e.target.value as BlueprintChannelType,
                    })
                  }
                  className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white focus:outline-none focus:border-[#5865F2]"
                >
                  {(Object.keys(CHANNEL_TYPE_LABELS) as BlueprintChannelType[]).map((key) => (
                    <option key={key} value={key}>
                      {CHANNEL_TYPE_LABELS[key].ar} ({CHANNEL_TYPE_LABELS[key].en})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ch-topic-edit" className="block text-xs font-medium text-[#CBD5E1] mb-1">
                  وصف القناة (Topic)
                </label>
                <textarea
                  id="ch-topic-edit"
                  rows={2}
                  value={selectedChannel.topic}
                  onChange={(e) =>
                    onUpdateChannel(selectedCategory.id, selectedChannel.id, {
                      topic: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-xs text-white focus:outline-none focus:border-[#5865F2]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {selectedChannel.type === 'voice' || selectedChannel.type === 'stage' ? (
                  <div>
                    <label htmlFor="ch-limit-edit" className="block text-xs font-medium text-[#CBD5E1] mb-1">
                      حد المستخدمين (0 = مفتوح)
                    </label>
                    <input
                      id="ch-limit-edit"
                      type="number"
                      min={0}
                      max={99}
                      value={selectedChannel.userLimit ?? 0}
                      onChange={(e) =>
                        onUpdateChannel(selectedCategory.id, selectedChannel.id, {
                          userLimit: Math.max(0, Math.min(99, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-md bg-[#0E1117] border border-[#272E3F] text-xs font-mono text-white tabular-nums"
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="ch-slow-edit" className="block text-xs font-medium text-[#CBD5E1] mb-1">
                      الوضع البطيء (ثانية)
                    </label>
                    <input
                      id="ch-slow-edit"
                      type="number"
                      min={0}
                      max={21600}
                      value={selectedChannel.slowmodeSeconds}
                      onChange={(e) =>
                        onUpdateChannel(selectedCategory.id, selectedChannel.id, {
                          slowmodeSeconds: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-md bg-[#0E1117] border border-[#272E3F] text-xs font-mono text-white tabular-nums"
                    />
                  </div>
                )}

                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedChannel.isPrivate}
                      onChange={(e) =>
                        onUpdateChannel(selectedCategory.id, selectedChannel.id, {
                          isPrivate: e.target.checked,
                        })
                      }
                      className="accent-[#5865F2]"
                    />
                    <span>قناة خاصة</span>
                  </label>
                </div>
              </div>

              {selectedChannel.isPrivate && (
                <div className="pt-2 border-t border-[#272E3F]">
                  <p className="text-xs font-medium text-[#CBD5E1] mb-2">الرتب المسموح لها بالرؤية</p>
                  <div className="flex flex-wrap gap-2">
                    {blueprint.roles.map((role) => {
                      const active = selectedChannel.allowedRoles.includes(role.name);
                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() => toggleChannelRole(role.name)}
                          className={`px-2.5 py-1 rounded text-xs border transition-colors ${
                            active
                              ? 'bg-[#1D2436] border-[#5865F2] text-white'
                              : 'bg-[#0E1117] border-[#272E3F] text-[#94A3B8]'
                          }`}
                        >
                          {role.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : selectedCategory ? (
          <>
            <div>
              <h3 className="text-sm font-semibold text-white">خصائص التصنيف المحدد</h3>
              <p className="text-xs text-[#8B98B0] mt-0.5 font-mono tabular-nums">
                {selectedCategory.channels.length} قنوات داخل التصنيف
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="cat-name-edit" className="block text-xs font-medium text-[#CBD5E1] mb-1">
                  اسم التصنيف
                </label>
                <input
                  id="cat-name-edit"
                  type="text"
                  value={selectedCategory.name}
                  onChange={(e) =>
                    onUpdateCategory(selectedCategory.id, { name: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white focus:outline-none focus:border-[#5865F2]"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedCategory.isPrivate}
                  onChange={(e) =>
                    onUpdateCategory(selectedCategory.id, { isPrivate: e.target.checked })
                  }
                  className="accent-[#5865F2]"
                />
                <span>تصنيف خاص محصور برتب محددة</span>
              </label>

              {selectedCategory.isPrivate && (
                <div className="pt-2 border-t border-[#272E3F]">
                  <p className="text-xs font-medium text-[#CBD5E1] mb-2">الرتب المسموح لها</p>
                  <div className="flex flex-wrap gap-2">
                    {blueprint.roles.map((role) => {
                      const active = selectedCategory.allowedRoles.includes(role.name);
                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() => toggleCategoryRole(role.name)}
                          className={`px-2.5 py-1 rounded text-xs border transition-colors ${
                            active
                              ? 'bg-[#1D2436] border-[#5865F2] text-white'
                              : 'bg-[#0E1117] border-[#272E3F] text-[#94A3B8]'
                          }`}
                        >
                          {role.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            انقر على أي تصنيف أو قناة من المخطط المرئي لتعديل خصائصها، أو اسحب القنوات وأفلتها لإعادة الترتيب بين الأقسام.
          </p>
        )}
      </section>
    </div>
  );
}
