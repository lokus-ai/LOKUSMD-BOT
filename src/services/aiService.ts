import OpenAI from 'openai';
import { config } from '../utils/config';
import { AIPrompt } from '../types';
import logger from '../utils/logger';

export class AIService {
  private openai?: OpenAI;
  private isEnabled: boolean;

  constructor() {
    this.isEnabled = !!config.openaiApiKey;
    
    if (this.isEnabled && config.openaiApiKey) {
      this.openai = new OpenAI({
        apiKey: config.openaiApiKey,
      });
      logger.info('AI Service initialized with OpenAI', {
        keyLength: config.openaiApiKey.length,
        keyPrefix: config.openaiApiKey.substring(0, 10)
      });
    } else {
      logger.warn('AI Service disabled - no OpenAI API key provided');
    }
  }

  async askQuestion(question: string, context?: string): Promise<string> {
    if (!this.isEnabled || !this.openai) {
      return "AI service is not available. Please configure OpenAI API key.";
    }

    logger.info('Making OpenAI API call', { question: question.substring(0, 50) });

    try {
      const messages: AIPrompt[] = [
        {
          role: 'system',
          content: `You are a helpful AI assistant for the Lokus community. Lokus is a local-first, high-performance markdown note-taking application built with React and Rust.

Key information about Lokus:
- 100x faster search than alternatives
- Built-in AI with 68+ tools via MCP (Model Context Protocol)
- 3D knowledge graphs for visual knowledge organization
- Notion-like database views with YAML frontmatter
- Infinite canvas for spatial thinking
- Local-first architecture (data stays on user's device)
- Cross-platform: Windows, macOS, Linux
- Open source (MIT license)
- Plugin ecosystem with VS Code-level extensibility

You should help users with:
- Questions about Lokus features and capabilities
- Troubleshooting and technical support
- Best practices for note-taking and knowledge management
- Plugin development guidance
- General productivity and workflow advice

Be helpful, concise, and friendly. If you don't know something specific about Lokus, say so and suggest they check the documentation or ask the community.`
        },
        {
          role: 'user',
          content: context ? `Context: ${context}\n\nQuestion: ${question}` : question
        }
      ];

      const response = await this.openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: messages,
        max_tokens: 500,
        temperature: 0.7,
      });

      return response.choices[0]?.message?.content || "I couldn't generate a response. Please try again.";
    } catch (error) {
      logger.error('Error in AI service:', {
        error: error instanceof Error ? error.message : error,
        stack: error instanceof Error ? error.stack : undefined,
        question: question.substring(0, 50)
      });
      return "I'm having trouble processing your request right now. Please try again later.";
    }
  }

  async summarizeText(text: string, maxLength: number = 200): Promise<string> {
    if (!this.isEnabled || !this.openai) {
      return "AI service is not available.";
    }

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: `Summarize the provided text concisely. Focus on the main points and keep it under ${maxLength} characters.`
          },
          {
            role: 'user',
            content: text
          }
        ],
        max_tokens: Math.floor(maxLength / 3), // Rough estimate for token limit
        temperature: 0.3,
      });

      return response.choices[0]?.message?.content || "Couldn't generate summary.";
    } catch (error) {
      logger.error('Error summarizing text:', error);
      return "Error generating summary.";
    }
  }

  async analyzeCode(code: string, language: string = 'unknown'): Promise<string> {
    if (!this.isEnabled || !this.openai) {
      return "AI service is not available.";
    }

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: `You are a code reviewer. Analyze the provided ${language} code and provide:
1. Brief overview of what the code does
2. Potential issues or improvements
3. Code quality assessment
4. Suggestions for optimization or best practices

Keep the analysis concise and helpful.`
          },
          {
            role: 'user',
            content: `Language: ${language}\n\nCode:\n\`\`\`${language}\n${code}\n\`\`\``
          }
        ],
        max_tokens: 600,
        temperature: 0.4,
      });

      return response.choices[0]?.message?.content || "Couldn't analyze the code.";
    } catch (error) {
      logger.error('Error analyzing code:', error);
      return "Error analyzing code.";
    }
  }

  async generateChannelDescription(channelName: string, purpose: string): Promise<string> {
    if (!this.isEnabled || !this.openai) {
      return `Channel for ${purpose}`;
    }

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: 'Generate a concise, professional Discord channel description. Keep it under 100 characters and make it clear what the channel is for.'
          },
          {
            role: 'user',
            content: `Channel name: ${channelName}\nPurpose: ${purpose}\n\nGenerate a description for this Discord channel in the Lokus community server.`
          }
        ],
        max_tokens: 50,
        temperature: 0.6,
      });

      const description = response.choices[0]?.message?.content || `Channel for ${purpose}`;
      return description.length > 100 ? description.substring(0, 97) + '...' : description;
    } catch (error) {
      logger.error('Error generating channel description:', error);
      return `Channel for ${purpose}`;
    }
  }

  async moderateContent(content: string): Promise<{ isSafe: boolean; reason?: string }> {
    if (!this.isEnabled || !this.openai) {
      return { isSafe: true }; // Default to safe if AI not available
    }

    try {
      const response = await this.openai.moderations.create({
        input: content,
      });

      const result = response.results[0];
      
      if (result.flagged) {
        const categories = Object.entries(result.categories)
          .filter(([_, flagged]) => flagged)
          .map(([category, _]) => category);
        
        return {
          isSafe: false,
          reason: `Content flagged for: ${categories.join(', ')}`
        };
      }

      return { isSafe: true };
    } catch (error) {
      logger.error('Error moderating content:', error);
      return { isSafe: true }; // Default to safe on error
    }
  }

  isServiceEnabled(): boolean {
    return this.isEnabled;
  }
}