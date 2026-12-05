import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type ModalSubmitInteraction,
} from 'discord.js';
import { getAppBaseUrl } from '../../server/discordOAuth';
import { getDraft, saveDraft, updateDraft } from '../../server/draftStore';
import { generateServerBlueprint, refineServerBlueprint } from '../../server/geminiService';
import { buildQueueManager } from '../../server/queueManager';
import { verifyBotHierarchy } from '../../server/serverBuilder';
import type { BuildJob, ServerBlueprint } from '../../shared/types';

export const buildServerCommand = new SlashCommandBuilder()
  .setName('build-server')
  .setDescription('تصميم وبناء سيرفر ديسكورد كامل بالذكاء الاصطناعي (Gemini AI)')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .setDMPermission(false)
  .addStringOption((opt) =>
    opt
      .setName('description')
      .setDescription('وصف اختياري لفكرة السيرفر (اتركه فارغاً لفتح نافذة التصميم)')
      .setRequired(false)
      .setMaxLength(800)
  );

function renderProgressBar(progress: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const filled = Math.round(clamped / 10);
  return `[${'█'.repeat(filled)}${'░'.repeat(10 - filled)}] ${clamped}%`;
}

function buildBlueprintEmbed(blueprint: ServerBlueprint, draftId: string): EmbedBuilder {
  const totalChannels = blueprint.categories.reduce((acc, c) => acc + c.channels.length, 0);
  const categoriesPreview = blueprint.categories
    .slice(0, 6)
    .map((cat) => {
      const chList = cat.channels
        .slice(0, 6)
        .map((ch) => `• ${ch.type === 'voice' ? '🔊' : ch.type === 'stage' ? '🎙️' : ch.type === 'forum' ? '💬' : ch.type === 'announcement' ? '📣' : '#'} \`${ch.name}\``)
        .join('\n');
      return `**${cat.name}${cat.isPrivate ? ' (خاص)' : ''}**\n${chList}`;
    })
    .join('\n\n');

  const rolesPreview = blueprint.roles
    .slice(0, 8)
    .map((r) => `• **${r.name}** (\`${r.color}\`) — ${r.permissions.length} صلاحيات`)
    .join('\n');

  return new EmbedBuilder()
    .setTitle(`مخطط السيرفر المقترح: ${blueprint.serverName}`)
    .setDescription(blueprint.summary)
    .setColor(parseInt(blueprint.themeColor.replace('#', ''), 16))
    .addFields(
      {
        name: `التصنيفات والقنوات (${blueprint.categories.length} تصنيفات · ${totalChannels} قناة)`,
        value: categoriesPreview.slice(0, 1020) || 'لا توجد قنوات',
      },
      {
        name: `الرتب (${blueprint.roles.length})`,
        value: rolesPreview.slice(0, 1020) || 'لا توجد رتب',
      },
      {
        name: 'الإعدادات الأساسية',
        value: `التحقق: \`${blueprint.settings.verificationLevel}\` · الإشعارات: \`${blueprint.settings.defaultMessageNotifications}\` · المسودة: \`${draftId}\``,
      }
    )
    .setFooter({ text: 'اختر التعديل أو الموافقة والبدء بأمان (يتم حفظ Snapshot JSON تلقائياً)' });
}

function buildBlueprintActionRows(draftId: string) {
  const dashboardUrl = `${getAppBaseUrl()}/?draft=${encodeURIComponent(draftId)}`;

  const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`arch:refine:${draftId}`)
      .setLabel('تعديل بالذكاء الاصطناعي')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setLabel('تعديل يدوي عبر لوحة التحكم')
      .setStyle(ButtonStyle.Link)
      .setURL(dashboardUrl),
    new ButtonBuilder()
      .setCustomId(`arch:cancel:${draftId}`)
      .setLabel('إلغاء')
      .setStyle(ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`arch:build_safe:${draftId}`)
      .setLabel('موافقة وبناء (Safe Mode)')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`arch:wipe_prompt:${draftId}`)
      .setLabel('تنظيف وبناء من الصفر (Wipe Mode)')
      .setStyle(ButtonStyle.Danger)
  );

  return [row1, row2];
}

export async function handleBuildServerSlash(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({
      content: 'هذا الأمر متاح فقط لأعضاء السيرفر الذين يملكون صلاحية Administrator.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const hierarchy = verifyBotHierarchy(interaction.guild);
  if (!hierarchy.ok) {
    await interaction.reply({
      content: `تعذر المتابعة: ${hierarchy.reason}`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const inlineDescription = interaction.options.getString('description');
  if (!inlineDescription) {
    const modal = new ModalBuilder()
      .setCustomId('arch:modal:generate')
      .setTitle('تصميم سيرفر ديسكورد بالذكاء الاصطناعي');

    const ideaInput = new TextInputBuilder()
      .setCustomId('server_idea')
      .setLabel('صف فكرة السيرفر والأقسام والرتب المطلوبة')
      .setPlaceholder('مثال: مجتمع برمجة عربي مع منتدى للأسئلة ورومات صوتية للورش ومنطقة للإدارة')
      .setStyle(TextInputStyle.Paragraph)
      .setMinLength(10)
      .setMaxLength(800)
      .setRequired(true);

    modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(ideaInput));
    await interaction.showModal(modal);
    return;
  }

  await interaction.deferReply();
  try {
    const blueprint = await generateServerBlueprint(inlineDescription);
    const draft = saveDraft(interaction.guild.id, inlineDescription, blueprint);
    await interaction.editReply({
      embeds: [buildBlueprintEmbed(blueprint, draft.id)],
      components: buildBlueprintActionRows(draft.id),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'حدث خطأ أثناء التوليد.';
    await interaction.editReply({ content: `تعذر توليد المخطط: ${message}` });
  }
}

export async function handleArchitectModal(interaction: ModalSubmitInteraction): Promise<void> {
  if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({
      content: 'تحتاج إلى صلاحية Administrator لتنفيذ هذا الإجراء.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (interaction.customId === 'arch:modal:generate') {
    const idea = interaction.fields.getTextInputValue('server_idea');
    await interaction.deferReply();
    try {
      const blueprint = await generateServerBlueprint(idea);
      const draft = saveDraft(interaction.guild.id, idea, blueprint);
      await interaction.editReply({
        embeds: [buildBlueprintEmbed(blueprint, draft.id)],
        components: buildBlueprintActionRows(draft.id),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'حدث خطأ أثناء التوليد.';
      await interaction.editReply({ content: `تعذر توليد المخطط: ${message}` });
    }
    return;
  }

  if (interaction.customId.startsWith('arch:modal:refine:')) {
    const draftId = interaction.customId.replace('arch:modal:refine:', '');
    const draft = getDraft(draftId);
    if (!draft) {
      await interaction.reply({ content: 'انتهت صلاحية المسودة المطلوبة.', flags: MessageFlags.Ephemeral });
      return;
    }

    const feedback = interaction.fields.getTextInputValue('refine_feedback');
    await interaction.deferReply();
    try {
      const updated = await refineServerBlueprint(draft.blueprint, feedback);
      updateDraft(draftId, updated);
      await interaction.editReply({
        embeds: [buildBlueprintEmbed(updated, draftId)],
        components: buildBlueprintActionRows(draftId),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'تعذر تعديل المخطط.';
      await interaction.editReply({ content: `فشل التعديل بالذكاء الاصطناعي: ${message}` });
    }
  }
}

export async function handleArchitectButton(interaction: ButtonInteraction): Promise<void> {
  if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({
      content: 'هذا الإجراء محصور بالمسؤولين (Administrator) فقط.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const [, action, targetId] = interaction.customId.split(':');

  if (action === 'cancel') {
    await interaction.update({
      content: 'تم إلغاء بناء المخطط بناءً على طلبك.',
      embeds: [],
      components: [],
    });
    return;
  }

  if (action === 'refine') {
    const modal = new ModalBuilder()
      .setCustomId(`arch:modal:refine:${targetId}`)
      .setTitle('تحسين المخطط بالذكاء الاصطناعي');

    const feedbackInput = new TextInputBuilder()
      .setCustomId('refine_feedback')
      .setLabel('ما التعديلات التي تريد إضافتها أو تغييرها؟')
      .setPlaceholder('مثال: أضف قسم للبطولات مع روم صوتي خاص برتبة VIP')
      .setStyle(TextInputStyle.Paragraph)
      .setMinLength(5)
      .setMaxLength(600)
      .setRequired(true);

    modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(feedbackInput));
    await interaction.showModal(modal);
    return;
  }

  if (action === 'wipe_prompt') {
    const confirmRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`arch:build_wipe_confirm:${targetId}`)
        .setLabel('تأكيد نهائي: امسح الحالي وابنِ من الصفر')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`arch:cancel:${targetId}`)
        .setLabel('تراجع وإلغاء')
        .setStyle(ButtonStyle.Secondary)
    );

    await interaction.reply({
      content:
        'تحذير التأكيد المزدوج (Wipe Mode): سيؤدي هذا الخيار إلى حذف القنوات والرتب الحالية (الأدنى من رتبة البوت) بعد أخذ نسخة احتياطية Snapshot JSON. هل أنت متأكد؟',
      components: [confirmRow],
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (action === 'rollback') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const rolled = await buildQueueManager.rollbackJob(targetId);
      await interaction.editReply({
        content: `تم تنفيذ التراجع (Rollback) بنجاح للمهمة \`${rolled.id}\`.`,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'تعذر تنفيذ التراجع.';
      await interaction.editReply({ content: `فشل التراجع: ${message}` });
    }
    return;
  }

  if (action === 'build_safe' || action === 'build_wipe_confirm') {
    const draft = getDraft(targetId);
    if (!draft) {
      await interaction.reply({ content: 'لم يتم العثور على المسودة.', flags: MessageFlags.Ephemeral });
      return;
    }

    const mode = action === 'build_wipe_confirm' ? 'wipe' : 'safe';
    const job = buildQueueManager.enqueue({
      guildId: interaction.guild.id,
      guildName: interaction.guild.name,
      requestedBy: interaction.user.tag,
      tier: 'free',
      mode,
      blueprint: draft.blueprint,
      liveGuild: interaction.guild,
    });

    const initialEmbed = new EmbedBuilder()
      .setTitle(`جاري تنفيذ البناء (${mode === 'wipe' ? 'Wipe Mode' : 'Safe Mode'})`)
      .setDescription(`\`${renderProgressBar(job.progress)}\`\n${job.currentStep}`)
      .setColor(0x5865f2)
      .addFields({ name: 'رقم المهمة', value: `\`${job.id}\``, inline: true });

    await interaction.reply({ embeds: [initialEmbed] });

    // Subscribe to live queue updates and throttle message edits safely
    let lastEditAt = 0;
    const listener = async (updated: BuildJob) => {
      if (updated.id !== job.id) return;
      const now = Date.now();
      const isTerminal =
        updated.status === 'completed' ||
        updated.status === 'failed' ||
        updated.status === 'cancelled';

      if (!isTerminal && now - lastEditAt < 1800) return;
      lastEditAt = now;

      const statusEmbed = new EmbedBuilder()
        .setTitle(
          updated.status === 'completed'
            ? 'اكتمل بناء السيرفر بنجاح'
            : updated.status === 'failed'
              ? 'فشل بناء السيرفر'
              : `جاري البناء (${updated.mode === 'wipe' ? 'Wipe Mode' : 'Safe Mode'})`
        )
        .setDescription(`\`${renderProgressBar(updated.progress)}\`\n${updated.currentStep}`)
        .setColor(
          updated.status === 'completed'
            ? 0x16a34a
            : updated.status === 'failed'
              ? 0xdc2626
              : 0x5865f2
        )
        .addFields(
          { name: 'العمليات', value: `${updated.completedOperations}/${updated.totalOperations}`, inline: true },
          { name: 'النسخة الاحتياطية', value: updated.snapshot?.snapshotId ?? 'قيد الالتقاط', inline: true }
        );

      const components =
        updated.status === 'completed' || updated.status === 'failed'
          ? [
              new ActionRowBuilder<ButtonBuilder>().addComponents(
                new ButtonBuilder()
                  .setCustomId(`arch:rollback:${updated.id}`)
                  .setLabel('تراجع واستعادة (Rollback)')
                  .setStyle(ButtonStyle.Danger)
              ),
            ]
          : [];

      try {
        await interaction.editReply({ embeds: [statusEmbed], components });
      } catch {
        // Channel might have been deleted in Wipe Mode; ignore edit errors cleanly
      }

      if (isTerminal) {
        buildQueueManager.off('job:updated', listener);
      }
    };

    buildQueueManager.on('job:updated', listener);
  }
}
