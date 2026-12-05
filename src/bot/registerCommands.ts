import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { buildServerCommand } from './commands/buildServer';

async function registerCommands(): Promise<void> {
  const token = process.env.DISCORD_BOT_TOKEN;
  const clientId = process.env.DISCORD_CLIENT_ID;

  if (!token || token === 'YOUR_DISCORD_BOT_TOKEN' || !clientId || clientId === 'YOUR_DISCORD_CLIENT_ID') {
    console.error('Missing DISCORD_BOT_TOKEN or DISCORD_CLIENT_ID in environment.');
    process.exit(1);
  }

  const rest = new REST({ version: '10' }).setToken(token);
  const commands = [buildServerCommand.toJSON()];

  console.info(`Registering ${commands.length} global slash command(s)...`);
  await rest.put(Routes.applicationCommands(clientId), { body: commands });
  console.info('Successfully registered /build-server slash command.');
}

void registerCommands();
