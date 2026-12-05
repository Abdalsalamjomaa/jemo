import { Type, type Schema } from '@google/genai';
import { DISCORD_V14_PERMISSIONS } from './discordPermissions';

const ALLOWED_PERMISSION_KEYS = DISCORD_V14_PERMISSIONS.map((p) => p.key);

/**
 * Strict Structured Output responseSchema for @google/genai.
 * Guarantees valid, directly parseable JSON matching ServerBlueprint.
 */
export const SERVER_BLUEPRINT_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['serverName', 'summary', 'themeColor', 'settings', 'roles', 'categories', 'messages'],
  properties: {
    serverName: {
      type: Type.STRING,
      description: 'Short, memorable Discord server name matching the requested community language.',
    },
    summary: {
      type: Type.STRING,
      description: 'Concise 1-2 sentence overview of the server architecture and purpose.',
    },
    themeColor: {
      type: Type.STRING,
      description: 'Primary server accent hex color in #RRGGBB format (e.g. #5865F2).',
    },
    settings: {
      type: Type.OBJECT,
      required: ['verificationLevel', 'defaultMessageNotifications', 'preferredLocale'],
      properties: {
        verificationLevel: {
          type: Type.STRING,
          enum: ['None', 'Low', 'Medium', 'High', 'VeryHigh'],
          description: 'Discord GuildVerificationLevel setting.',
        },
        defaultMessageNotifications: {
          type: Type.STRING,
          enum: ['AllMessages', 'OnlyMentions'],
          description: 'Discord GuildDefaultMessageNotifications setting.',
        },
        preferredLocale: {
          type: Type.STRING,
          description: 'Preferred Discord locale code such as ar, en-US, or fr.',
        },
      },
    },
    roles: {
      type: Type.ARRAY,
      description: 'Ordered list of roles from highest hierarchy to lowest (4 to 8 roles).',
      items: {
        type: Type.OBJECT,
        required: ['id', 'name', 'color', 'hoist', 'mentionable', 'permissions', 'description'],
        properties: {
          id: {
            type: Type.STRING,
            description: 'Unique kebab-case identifier (e.g. role-admin).',
          },
          name: {
            type: Type.STRING,
            description: 'Display name of the Discord role.',
          },
          color: {
            type: Type.STRING,
            description: 'Hex color string in #RRGGBB format.',
          },
          hoist: {
            type: Type.BOOLEAN,
            description: 'Whether to display role members separately in the sidebar.',
          },
          mentionable: {
            type: Type.BOOLEAN,
            description: 'Whether anyone can @mention this role.',
          },
          permissions: {
            type: Type.ARRAY,
            description: 'Array of valid discord.js v14 PermissionFlagsBits names.',
            items: {
              type: Type.STRING,
              enum: ALLOWED_PERMISSION_KEYS,
            },
          },
          description: {
            type: Type.STRING,
            description: 'Short role purpose description.',
          },
        },
      },
    },
    categories: {
      type: Type.ARRAY,
      description: 'Ordered Discord categories (3 to 6 categories) containing channels.',
      items: {
        type: Type.OBJECT,
        required: ['id', 'name', 'isPrivate', 'allowedRoles', 'channels'],
        properties: {
          id: {
            type: Type.STRING,
            description: 'Unique kebab-case category ID (e.g. cat-welcome).',
          },
          name: {
            type: Type.STRING,
            description: 'Category header name.',
          },
          isPrivate: {
            type: Type.BOOLEAN,
            description: 'True if restricted to specific roles (e.g. Staff or VIP).',
          },
          allowedRoles: {
            type: Type.ARRAY,
            description: 'Role names permitted to view this category when isPrivate is true.',
            items: { type: Type.STRING },
          },
          channels: {
            type: Type.ARRAY,
            description: 'Channels inside this category (2 to 6 channels).',
            items: {
              type: Type.OBJECT,
              required: [
                'id',
                'name',
                'type',
                'topic',
                'nsfw',
                'slowmodeSeconds',
                'isPrivate',
                'allowedRoles',
              ],
              properties: {
                id: {
                  type: Type.STRING,
                  description: 'Unique kebab-case channel ID.',
                },
                name: {
                  type: Type.STRING,
                  description: 'Channel name (lowercase hyphenated for text/forum/announcement).',
                },
                type: {
                  type: Type.STRING,
                  enum: ['text', 'voice', 'forum', 'announcement', 'stage'],
                  description: 'Valid Discord channel type.',
                },
                topic: {
                  type: Type.STRING,
                  description: 'Short channel topic / purpose.',
                },
                nsfw: {
                  type: Type.BOOLEAN,
                  description: 'Always false unless explicitly appropriate.',
                },
                slowmodeSeconds: {
                  type: Type.INTEGER,
                  description: 'Rate limit per user in seconds (0 to 120).',
                },
                userLimit: {
                  type: Type.INTEGER,
                  description: 'Optional voice/stage user limit (0 for unlimited).',
                },
                isPrivate: {
                  type: Type.BOOLEAN,
                  description: 'True if channel overrides @everyone ViewChannel=false.',
                },
                allowedRoles: {
                  type: Type.ARRAY,
                  description: 'Role names allowed access when isPrivate is true.',
                  items: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    },
    messages: {
      type: Type.OBJECT,
      required: [
        'rulesChannelName',
        'rulesTitle',
        'rulesContent',
        'welcomeChannelName',
        'welcomeTitle',
        'welcomeContent',
      ],
      properties: {
        rulesChannelName: {
          type: Type.STRING,
          description: 'Name of the text channel where the rules embed will be posted.',
        },
        rulesTitle: {
          type: Type.STRING,
          description: 'Title for the rules embed.',
        },
        rulesContent: {
          type: Type.STRING,
          description: 'Formatted bullet list of 5-7 clear community rules.',
        },
        welcomeChannelName: {
          type: Type.STRING,
          description: 'Name of the channel where the welcome embed will be posted.',
        },
        welcomeTitle: {
          type: Type.STRING,
          description: 'Title for the welcome message.',
        },
        welcomeContent: {
          type: Type.STRING,
          description: 'Friendly onboarding welcome message guiding new members.',
        },
      },
    },
  },
};
