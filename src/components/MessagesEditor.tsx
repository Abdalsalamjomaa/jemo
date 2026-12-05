import type {
  DefaultNotificationsName,
  ServerBlueprint,
  VerificationLevelName,
} from '../shared/types';

interface MessagesEditorProps {
  blueprint: ServerBlueprint;
  onChange: (next: ServerBlueprint) => void;
}

export function MessagesEditor({ blueprint, onChange }: MessagesEditorProps) {
  const textChannelNames = blueprint.categories
    .flatMap((c) => c.channels)
    .filter((ch) => ch.type === 'text' || ch.type === 'announcement')
    .map((ch) => ch.name);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Settings & Editors */}
      <div className="xl:col-span-7 space-y-6">
        {/* Core Server Settings */}
        <section className="border border-[#272E3F] rounded-lg bg-[#141821] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">الإعدادات الأساسية للسيرفر</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="srv-name" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                اسم السيرفر المقترح
              </label>
              <input
                id="srv-name"
                type="text"
                value={blueprint.serverName}
                onChange={(e) => onChange({ ...blueprint, serverName: e.target.value })}
                className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white focus:outline-none focus:border-[#5865F2]"
              />
            </div>

            <div>
              <label htmlFor="srv-color" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                لون هوية رسائل Embed
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="srv-color"
                  type="color"
                  value={blueprint.themeColor}
                  onChange={(e) =>
                    onChange({ ...blueprint, themeColor: e.target.value.toUpperCase() })
                  }
                  className="h-9 w-11 rounded bg-[#0E1117] border border-[#272E3F] cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={blueprint.themeColor}
                  onChange={(e) => onChange({ ...blueprint, themeColor: e.target.value })}
                  aria-label="كود لون الهوية"
                  className="flex-1 px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-xs font-mono text-white focus:outline-none focus:border-[#5865F2]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="srv-verif" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                مستوى التحقق (VerificationLevel)
              </label>
              <select
                id="srv-verif"
                value={blueprint.settings.verificationLevel}
                onChange={(e) =>
                  onChange({
                    ...blueprint,
                    settings: {
                      ...blueprint.settings,
                      verificationLevel: e.target.value as VerificationLevelName,
                    },
                  })
                }
                className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white focus:outline-none focus:border-[#5865F2]"
              >
                <option value="None">بدون قيود (None)</option>
                <option value="Low">منخفض — بريد موثق (Low)</option>
                <option value="Medium">متوسط — حساب مسجل +5 دقائق (Medium)</option>
                <option value="High">عالي — عضو +10 دقائق (High)</option>
                <option value="VeryHigh">أقصى حماية — هاتف موثق (VeryHigh)</option>
              </select>
            </div>

            <div>
              <label htmlFor="srv-notif" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                الإشعارات الافتراضية
              </label>
              <select
                id="srv-notif"
                value={blueprint.settings.defaultMessageNotifications}
                onChange={(e) =>
                  onChange({
                    ...blueprint,
                    settings: {
                      ...blueprint.settings,
                      defaultMessageNotifications: e.target.value as DefaultNotificationsName,
                    },
                  })
                }
                className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white focus:outline-none focus:border-[#5865F2]"
              >
                <option value="OnlyMentions">المنشن فقط (OnlyMentions)</option>
                <option value="AllMessages">جميع الرسائل (AllMessages)</option>
              </select>
            </div>
          </div>
        </section>

        {/* Rules Embed Editor */}
        <section className="border border-[#272E3F] rounded-lg bg-[#141821] p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-sm font-semibold text-white">رسالة القوانين التلقائية</h3>
            <select
              aria-label="قناة نشر القوانين"
              value={blueprint.messages.rulesChannelName}
              onChange={(e) =>
                onChange({
                  ...blueprint,
                  messages: { ...blueprint.messages, rulesChannelName: e.target.value },
                })
              }
              className="px-2.5 py-1.5 rounded-md bg-[#0E1117] border border-[#272E3F] text-xs text-white"
            >
              {textChannelNames.map((name) => (
                <option key={name} value={name}>
                  #{name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rules-title" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              عنوان القوانين
            </label>
            <input
              id="rules-title"
              type="text"
              value={blueprint.messages.rulesTitle}
              onChange={(e) =>
                onChange({
                  ...blueprint,
                  messages: { ...blueprint.messages, rulesTitle: e.target.value },
                })
              }
              className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white focus:outline-none focus:border-[#5865F2]"
            />
          </div>

          <div>
            <label htmlFor="rules-body" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              نص القوانين
            </label>
            <textarea
              id="rules-body"
              rows={5}
              value={blueprint.messages.rulesContent}
              onChange={(e) =>
                onChange({
                  ...blueprint,
                  messages: { ...blueprint.messages, rulesContent: e.target.value },
                })
              }
              className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white leading-relaxed focus:outline-none focus:border-[#5865F2]"
            />
          </div>
        </section>

        {/* Welcome Embed Editor */}
        <section className="border border-[#272E3F] rounded-lg bg-[#141821] p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-sm font-semibold text-white">رسالة الترحيب التلقائية</h3>
            <select
              aria-label="قناة نشر الترحيب"
              value={blueprint.messages.welcomeChannelName}
              onChange={(e) =>
                onChange({
                  ...blueprint,
                  messages: { ...blueprint.messages, welcomeChannelName: e.target.value },
                })
              }
              className="px-2.5 py-1.5 rounded-md bg-[#0E1117] border border-[#272E3F] text-xs text-white"
            >
              {textChannelNames.map((name) => (
                <option key={name} value={name}>
                  #{name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="welcome-title" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              عنوان الترحيب
            </label>
            <input
              id="welcome-title"
              type="text"
              value={blueprint.messages.welcomeTitle}
              onChange={(e) =>
                onChange({
                  ...blueprint,
                  messages: { ...blueprint.messages, welcomeTitle: e.target.value },
                })
              }
              className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white focus:outline-none focus:border-[#5865F2]"
            />
          </div>

          <div>
            <label htmlFor="welcome-body" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              نص الترحيب
            </label>
            <textarea
              id="welcome-body"
              rows={4}
              value={blueprint.messages.welcomeContent}
              onChange={(e) =>
                onChange({
                  ...blueprint,
                  messages: { ...blueprint.messages, welcomeContent: e.target.value },
                })
              }
              className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white leading-relaxed focus:outline-none focus:border-[#5865F2]"
            />
          </div>
        </section>
      </div>

      {/* Live Discord Embed Preview */}
      <div className="xl:col-span-5 space-y-6">
        <div className="border border-[#272E3F] rounded-lg bg-[#141821] p-5 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-white">معاينة رسائل Discord Embed</h3>
            <p className="text-xs text-[#8B98B0] mt-0.5">
              تُنشر تلقائياً بواسطة البوت بعد انتهاء إنشاء القنوات
            </p>
          </div>

          {/* Rules Preview */}
          <div className="space-y-1.5">
            <p className="text-xs font-mono text-[#8B98B0]">
              #{blueprint.messages.rulesChannelName}
            </p>
            <div className="rounded-md bg-[#1A1F2B] border border-[#272E3F] p-4 space-y-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: blueprint.themeColor }}
                  aria-hidden="true"
                />
                <h4 className="text-sm font-bold text-white">{blueprint.messages.rulesTitle}</h4>
              </div>
              <p className="text-xs text-[#CBD5E1] whitespace-pre-line leading-6">
                {blueprint.messages.rulesContent}
              </p>
              <p className="text-[11px] text-[#8B98B0] pt-2 border-t border-[#272E3F]">
                {blueprint.serverName}
              </p>
            </div>
          </div>

          {/* Welcome Preview */}
          <div className="space-y-1.5">
            <p className="text-xs font-mono text-[#8B98B0]">
              #{blueprint.messages.welcomeChannelName}
            </p>
            <div className="rounded-md bg-[#1A1F2B] border border-[#272E3F] p-4 space-y-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: blueprint.themeColor }}
                  aria-hidden="true"
                />
                <h4 className="text-sm font-bold text-white">{blueprint.messages.welcomeTitle}</h4>
              </div>
              <p className="text-xs text-[#CBD5E1] whitespace-pre-line leading-6">
                {blueprint.messages.welcomeContent}
              </p>
              <p className="text-[11px] text-[#8B98B0] pt-2 border-t border-[#272E3F]">
                {blueprint.serverName}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
