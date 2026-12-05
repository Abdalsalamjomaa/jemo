import 'dotenv/config';
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { buildQueueManager } from '../server/queueManager';
import {
  handleArchitectButton,
  handleArchitectModal,
  handleBuildServerSlash,
} from './commands/buildServer';

let activeBotClient: Client | null = null;

export function getActiveDiscordBot(): Client | null {
  return activeBotClient;
}

export async function startDiscordBot(): Promise<Client | null> {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token || token === 'YOUR_DISCORD_BOT_TOKEN') {
    console.info('[Discord Bot] DISCORD_BOT_TOKEN not set — running dashboard in web/sandbox mode.');
    return null;
  }

  if (activeBotClient) return activeBotClient;

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  client.once(Events.ClientReady, (readyClient) => {
    console.info(`[Discord Bot] Ready as ${readyClient.user.tag} across ${readyClient.guilds.cache.size} guilds.`);
    buildQueueManager.setGuildResolver((guildId) => readyClient.guilds.cache.get(guildId) ?? null);
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isChatInputCommand() && interaction.commandName === 'build-server') {
        await handleBuildServerSlash(interaction);
      } else if (interaction.isModalSubmit() && interaction.customId.startsWith('arch:modal:')) {
        await handleArchitectModal(interaction);
      } else if (interaction.isButton() && interaction.customId.startsWith('arch:')) {
        await handleArchitectButton(interaction);
      }
    } catch (err) {
      console.error('[Discord Bot] Interaction error:', err);
    }
  });

  await client.login(token);
  activeBotClient = client;
  return client;
}

// Allow running standalone via `npm run bot`
if (process.argv[1] && process.argv[1].endsWith('index.ts')) {
  void startDiscordBot();
}
