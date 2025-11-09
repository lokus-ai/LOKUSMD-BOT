import dotenv from 'dotenv';
import { BotConfig } from '../types';

dotenv.config();

export const config: BotConfig = {
  token: process.env.DISCORD_TOKEN || '',
  clientId: process.env.DISCORD_CLIENT_ID || '',
  guildId: process.env.GUILD_ID || '',
  prefix: process.env.BOT_PREFIX || '!',
  githubToken: process.env.GITHUB_TOKEN,
  githubRepo: {
    owner: process.env.GITHUB_REPO_OWNER || '',
    name: process.env.GITHUB_REPO_NAME || '',
  },
  openaiApiKey: process.env.OPENAI_API_KEY,
  websiteUrl: process.env.WEBSITE_URL || 'https://lokus.dev',
  docsUrl: process.env.DOCS_URL || 'https://docs.lokus.dev',
  channels: {
    logs: process.env.LOGS_CHANNEL_ID || '',
    announcements: process.env.ANNOUNCEMENTS_CHANNEL_ID || '',
    github: process.env.GITHUB_CHANNEL_ID || '',
    status: process.env.STATUS_CHANNEL_ID || '',
  },
  database: {
    path: process.env.DATABASE_PATH || './data/bot.db',
  },
};

export function validateConfig(): boolean {
  const required = ['token', 'clientId', 'guildId'];
  const missing = required.filter(key => !config[key as keyof BotConfig]);
  
  if (missing.length > 0) {
    console.error('Missing required environment variables:', missing);
    return false;
  }
  
  return true;
}