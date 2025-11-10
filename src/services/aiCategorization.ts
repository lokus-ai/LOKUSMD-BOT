/**
 * AI Categorization Service - Auto-categorizes forum posts using OpenAI
 * Analyzes content and assigns appropriate category and tags
 */

import OpenAI from 'openai';
import { config } from '../utils/config';
import logger from '../utils/logger';

export interface CategorizationResult {
  category: string;
  tags: string[];
  confidence: number;
}

class AICategorization {
  private openai?: OpenAI;
  private isEnabled: boolean;

  // Category mappings
  private categories = {
    ideas: {
      name: 'ideas',
      label: 'Ideas & Suggestions',
      emoji: '💡',
      keywords: [
        'feature request',
        'suggestion',
        'idea',
        'enhancement',
        'improvement',
        'proposal',
        'wish',
        'would be nice',
        'could you add',
      ],
    },
    technical: {
      name: 'technical',
      label: 'Technical Discussions',
      emoji: '🔧',
      keywords: [
        'help',
        'issue',
        'problem',
        'error',
        'bug',
        'crash',
        'not working',
        'technical',
        'debug',
        'troubleshoot',
        'api',
        'code',
        'implementation',
      ],
    },
    'ui-ux': {
      name: 'ui-ux',
      label: 'UI/UX Feedback',
      emoji: '🎨',
      keywords: [
        'design',
        'ui',
        'ux',
        'interface',
        'user experience',
        'usability',
        'layout',
        'theme',
        'appearance',
        'visual',
        'button',
        'menu',
        'navigation',
      ],
    },
    tutorial: {
      name: 'tutorial',
      label: 'Tutorials & Guides',
      emoji: '📚',
      keywords: [
        'tutorial',
        'guide',
        'how to',
        'walkthrough',
        'step by step',
        'learn',
        'teach',
        'explain',
        'documentation',
        'instructions',
        'example',
      ],
    },
    showcase: {
      name: 'showcase',
      label: 'Community Showcases',
      emoji: '🤝',
      keywords: [
        'showcase',
        'share',
        'made',
        'created',
        'built',
        'project',
        'demo',
        'check out',
        'look at',
        'my',
        'our',
        'plugin',
        'theme',
      ],
    },
  };

  constructor() {
    this.isEnabled = !!config.openaiApiKey;

    if (this.isEnabled && config.openaiApiKey) {
      this.openai = new OpenAI({
        apiKey: config.openaiApiKey,
      });
      logger.info('AI Categorization Service initialized');
    } else {
      logger.warn(
        'AI Categorization Service disabled - no OpenAI API key provided'
      );
    }
  }

  /**
   * Categorize a forum post using AI
   */
  async categorizePost(
    title: string,
    content: string
  ): Promise<CategorizationResult> {
    // Try keyword-based categorization first (faster and free)
    const keywordResult = this.categorizeByKeywords(title, content);

    // If AI is enabled and keyword confidence is low, use AI
    if (this.isEnabled && this.openai && keywordResult.confidence < 0.7) {
      try {
        return await this.categorizeWithAI(title, content);
      } catch (error) {
        logger.error('AI categorization failed, using keyword fallback:', error);
        return keywordResult;
      }
    }

    return keywordResult;
  }

  /**
   * Categorize using OpenAI
   */
  private async categorizeWithAI(
    title: string,
    content: string
  ): Promise<CategorizationResult> {
    if (!this.openai) {
      throw new Error('OpenAI not initialized');
    }

    try {
      const prompt = `Analyze this Discord forum post and categorize it.

Post Title: "${title}"
Post Content: "${content.substring(0, 1000)}" ${content.length > 1000 ? '...' : ''}

Available categories:
1. "ideas" - Feature requests and suggestions for improvements
2. "technical" - Technical help, issues, bugs, and discussions
3. "ui-ux" - Design, interface, and user experience feedback
4. "tutorial" - Educational content, guides, and how-tos
5. "showcase" - User projects, creations, and demonstrations

Respond with a JSON object in this exact format:
{
  "category": "one of: ideas, technical, ui-ux, tutorial, showcase",
  "tags": ["2-3 relevant tags as an array"],
  "reasoning": "brief explanation"
}

Choose the most appropriate category and suggest 2-3 relevant tags.`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content:
              'You are an expert at categorizing forum posts. Always respond with valid JSON only.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        max_tokens: 200,
        temperature: 0.3,
        response_format: { type: 'json_object' },
      });

      const result = response.choices[0]?.message?.content;
      if (!result) {
        throw new Error('No response from AI');
      }

      const parsed = JSON.parse(result);

      // Validate category
      const validCategories = Object.keys(this.categories);
      const category = validCategories.includes(parsed.category)
        ? parsed.category
        : 'technical';

      // Ensure tags is an array
      const tags = Array.isArray(parsed.tags)
        ? parsed.tags.slice(0, 3)
        : this.getDefaultTags(category);

      logger.info('AI categorization successful', {
        category,
        tags,
        reasoning: parsed.reasoning,
      });

      return {
        category,
        tags,
        confidence: 0.9,
      };
    } catch (error) {
      logger.error('Error in AI categorization:', error);
      throw error;
    }
  }

  /**
   * Categorize using keyword matching (fallback method)
   */
  private categorizeByKeywords(
    title: string,
    content: string
  ): CategorizationResult {
    const text = (title + ' ' + content).toLowerCase();
    const scores: Record<string, number> = {};

    // Calculate scores for each category
    for (const [categoryKey, categoryData] of Object.entries(this.categories)) {
      scores[categoryKey] = 0;

      for (const keyword of categoryData.keywords) {
        const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
        const matches = text.match(regex);
        if (matches) {
          scores[categoryKey] += matches.length;
        }
      }
    }

    // Find category with highest score
    let bestCategory = 'technical'; // default
    let maxScore = 0;
    let totalScore = 0;

    for (const [category, score] of Object.entries(scores)) {
      totalScore += score;
      if (score > maxScore) {
        maxScore = score;
        bestCategory = category;
      }
    }

    // Calculate confidence (0-1)
    const confidence =
      totalScore > 0 ? Math.min(maxScore / totalScore, 1) : 0.3;

    // Generate tags based on keywords found
    const tags = this.extractTags(text, bestCategory);

    logger.info('Keyword categorization', {
      category: bestCategory,
      confidence,
      tags,
    });

    return {
      category: bestCategory,
      tags,
      confidence,
    };
  }

  /**
   * Extract relevant tags from text
   */
  private extractTags(text: string, category: string): string[] {
    const tags: string[] = [];

    // Common technical tags
    const technicalTags = [
      'bug',
      'crash',
      'error',
      'performance',
      'installation',
      'api',
      'plugin',
      'sync',
      'search',
      'export',
      'import',
    ];

    // Common feature tags
    const featureTags = [
      'feature-request',
      'enhancement',
      'mobile',
      'desktop',
      'collaboration',
      'automation',
      'integration',
    ];

    // Common design tags
    const designTags = [
      'ui',
      'ux',
      'theme',
      'dark-mode',
      'layout',
      'styling',
      'icons',
      'accessibility',
    ];

    let relevantTags: string[] = [];

    if (category === 'technical') {
      relevantTags = technicalTags;
    } else if (category === 'ideas') {
      relevantTags = featureTags;
    } else if (category === 'ui-ux') {
      relevantTags = designTags;
    } else if (category === 'tutorial') {
      relevantTags = ['tutorial', 'guide', 'how-to', 'documentation', 'tips'];
    } else if (category === 'showcase') {
      relevantTags = [
        'showcase',
        'project',
        'plugin',
        'theme',
        'workflow',
        'community',
      ];
    }

    // Find matching tags
    for (const tag of relevantTags) {
      if (text.includes(tag.replace('-', ' ')) || text.includes(tag)) {
        tags.push(tag);
        if (tags.length >= 3) break;
      }
    }

    // If no tags found, use defaults
    if (tags.length === 0) {
      tags.push(...this.getDefaultTags(category));
    }

    return tags.slice(0, 3);
  }

  /**
   * Get default tags for a category
   */
  private getDefaultTags(category: string): string[] {
    const defaults: Record<string, string[]> = {
      ideas: ['feature-request', 'enhancement', 'suggestion'],
      technical: ['help', 'question', 'technical'],
      'ui-ux': ['design', 'ui', 'feedback'],
      tutorial: ['tutorial', 'guide', 'how-to'],
      showcase: ['showcase', 'project', 'community'],
    };

    return defaults[category] || ['general', 'discussion', 'community'];
  }

  /**
   * Get category information
   */
  getCategoryInfo(categoryKey: string) {
    return this.categories[categoryKey as keyof typeof this.categories];
  }

  /**
   * Get all categories
   */
  getAllCategories() {
    return Object.values(this.categories);
  }

  /**
   * Check if service is enabled
   */
  isServiceEnabled(): boolean {
    return this.isEnabled;
  }
}

export const aiCategorization = new AICategorization();
