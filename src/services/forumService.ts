/**
 * Forum Service - Manages forum posts, discussions, and community content
 * Handles post creation, updates, quality tracking, and engagement metrics
 */

import { ForumModel } from '../database/models/forum';
import { UserModel } from '../database/models/user';
import { postQualityScorer } from './postQualityScorer';
import { aiCategorization } from './aiCategorization';
import logger from '../utils/logger';

export interface ForumPostData {
  userId: number;
  title: string;
  content: string;
  category?: string;
  channelId?: string;
  threadId?: string;
  messageId?: string;
  tags?: string[];
}

export interface ForumPostUpdate {
  title?: string;
  content?: string;
  category?: string;
  status?: string;
  pinned?: boolean;
  locked?: boolean;
  tags?: string[];
}

export interface ForumStats {
  totalPosts: number;
  qualityScore: number;
  solutionCount: number;
  helpfulCount: number;
  totalViews: number;
  totalReplies: number;
  averageQuality: number;
}

export interface QualityTier {
  tier: 'premium' | 'good' | 'basic' | 'needs-help';
  emoji: string;
  description: string;
  score: number;
}

class ForumService {
  /**
   * Create a new forum post with AI categorization
   */
  async createPost(data: ForumPostData): Promise<any> {
    try {
      // Auto-categorize if category not provided
      let category = data.category;
      let tags = data.tags || [];

      if (!category || tags.length === 0) {
        const categorization = await aiCategorization.categorizePost(
          data.title,
          data.content
        );
        category = category || categorization.category;
        tags = tags.length > 0 ? tags : categorization.tags;
      }

      // Calculate initial quality score
      const qualityData = await postQualityScorer.calculateScore({
        content: data.content,
        title: data.title,
        hasCodeExamples: this.hasCodeBlock(data.content),
        hasImages: this.hasImageLinks(data.content),
        reactionCount: 0,
        replyCount: 0,
        markedAsSolution: false,
      });

      // Create post in database
      const post = await ForumModel.create({
        user_id: data.userId,
        title: data.title,
        content: data.content,
        category: category,
        channel_id: data.channelId,
        thread_id: data.threadId,
        message_id: data.messageId,
        quality_score: qualityData.score,
        has_code_examples: this.hasCodeBlock(data.content),
        has_images: this.hasImageLinks(data.content),
        word_count: this.countWords(data.content),
        tags: JSON.stringify(tags),
      });

      logger.info('Forum post created', {
        postId: post.id,
        userId: data.userId,
        category,
        qualityScore: qualityData.score,
      });

      return {
        ...post,
        qualityTier: this.getQualityTier(qualityData.score),
        suggestions: qualityData.suggestions,
      };
    } catch (error) {
      logger.error('Error creating forum post:', error);
      throw error;
    }
  }

  /**
   * Update an existing forum post
   */
  async updatePost(postId: number, updates: ForumPostUpdate): Promise<any> {
    try {
      const post = await ForumModel.update(postId, updates);

      // Recalculate quality if content changed
      if (updates.content || updates.title) {
        await this.recalculateQualityScore(postId);
      }

      logger.info('Forum post updated', { postId, updates });
      return post;
    } catch (error) {
      logger.error('Error updating forum post:', error);
      throw error;
    }
  }

  /**
   * Mark a post as solution
   */
  async markAsSolution(postId: number): Promise<void> {
    try {
      await ForumModel.markAsSolution(postId);

      // Recalculate quality score (solutions get +25 points)
      await this.recalculateQualityScore(postId);

      // Get post to update user stats
      const post = await ForumModel.getById(postId);
      if (post) {
        // Award XP to the user who wrote the solution
        await UserModel.addXP(post.user_id, 50);

        logger.info('Post marked as solution', {
          postId,
          userId: post.user_id,
        });
      }
    } catch (error) {
      logger.error('Error marking post as solution:', error);
      throw error;
    }
  }

  /**
   * Increment view count for a post
   */
  async incrementViews(postId: number): Promise<void> {
    try {
      await ForumModel.incrementViews(postId);
    } catch (error) {
      logger.error('Error incrementing post views:', error);
    }
  }

  /**
   * Update engagement metrics (reactions, replies)
   */
  async updateEngagement(
    postId: number,
    data: {
      reactionCount?: number;
      replyCount?: number;
      helpfulCount?: number;
    }
  ): Promise<void> {
    try {
      await ForumModel.updateEngagement(postId, data);

      // Recalculate quality score based on engagement
      await this.recalculateQualityScore(postId);

      logger.info('Post engagement updated', { postId, data });
    } catch (error) {
      logger.error('Error updating post engagement:', error);
      throw error;
    }
  }

  /**
   * Recalculate quality score for a post
   */
  async recalculateQualityScore(postId: number): Promise<number> {
    try {
      const post = await ForumModel.getById(postId);
      if (!post) {
        throw new Error('Post not found');
      }

      const qualityData = await postQualityScorer.calculateScore({
        content: post.content,
        title: post.title,
        hasCodeExamples: post.has_code_examples,
        hasImages: post.has_images,
        reactionCount: post.reaction_count,
        replyCount: post.reply_count,
        markedAsSolution: post.marked_as_solution,
      });

      await ForumModel.update(postId, {
        quality_score: qualityData.score,
      });

      logger.info('Quality score recalculated', {
        postId,
        oldScore: post.quality_score,
        newScore: qualityData.score,
      });

      return qualityData.score;
    } catch (error) {
      logger.error('Error recalculating quality score:', error);
      throw error;
    }
  }

  /**
   * Get post with quality tier information
   */
  async getPostWithQuality(postId: number): Promise<any> {
    try {
      const post = await ForumModel.getById(postId);
      if (!post) {
        return null;
      }

      const qualityTier = this.getQualityTier(post.quality_score);
      const qualityData = await postQualityScorer.calculateScore({
        content: post.content,
        title: post.title,
        hasCodeExamples: post.has_code_examples,
        hasImages: post.has_images,
        reactionCount: post.reaction_count,
        replyCount: post.reply_count,
        markedAsSolution: post.marked_as_solution,
      });

      return {
        ...post,
        qualityTier,
        breakdown: qualityData.breakdown,
        suggestions: qualityData.suggestions,
      };
    } catch (error) {
      logger.error('Error getting post with quality:', error);
      throw error;
    }
  }

  /**
   * Get user's forum statistics
   */
  async getUserStats(userId: number): Promise<ForumStats> {
    try {
      const posts = await ForumModel.getByUserId(userId);

      const totalPosts = posts.length;
      const qualityScores = posts.map((p: any) => p.quality_score);
      const solutionCount = posts.filter(
        (p: any) => p.marked_as_solution
      ).length;
      const totalViews = posts.reduce(
        (sum: number, p: any) => sum + p.view_count,
        0
      );
      const totalReplies = posts.reduce(
        (sum: number, p: any) => sum + p.reply_count,
        0
      );
      const helpfulCount = posts.reduce(
        (sum: number, p: any) => sum + p.helpful_count,
        0
      );

      const averageQuality =
        totalPosts > 0
          ? qualityScores.reduce((a: number, b: number) => a + b, 0) /
            totalPosts
          : 0;

      return {
        totalPosts,
        qualityScore: Math.round(averageQuality),
        solutionCount,
        helpfulCount,
        totalViews,
        totalReplies,
        averageQuality: Math.round(averageQuality),
      };
    } catch (error) {
      logger.error('Error getting user forum stats:', error);
      throw error;
    }
  }

  /**
   * Get posts by category
   */
  async getPostsByCategory(
    category: string,
    limit: number = 50
  ): Promise<any[]> {
    try {
      return await ForumModel.getByCategory(category, limit);
    } catch (error) {
      logger.error('Error getting posts by category:', error);
      throw error;
    }
  }

  /**
   * Get top quality posts
   */
  async getTopQualityPosts(limit: number = 10): Promise<any[]> {
    try {
      return await ForumModel.getTopQuality(limit);
    } catch (error) {
      logger.error('Error getting top quality posts:', error);
      throw error;
    }
  }

  /**
   * Search posts
   */
  async searchPosts(query: string, limit: number = 20): Promise<any[]> {
    try {
      return await ForumModel.search(query, limit);
    } catch (error) {
      logger.error('Error searching posts:', error);
      throw error;
    }
  }

  /**
   * Get quality tier for a score
   */
  getQualityTier(score: number): QualityTier {
    if (score >= 80) {
      return {
        tier: 'premium',
        emoji: '🏆',
        description: 'Premium Quality',
        score,
      };
    } else if (score >= 60) {
      return {
        tier: 'good',
        emoji: '⭐',
        description: 'Good Quality',
        score,
      };
    } else if (score >= 40) {
      return {
        tier: 'basic',
        emoji: '📝',
        description: 'Basic Quality',
        score,
      };
    } else {
      return {
        tier: 'needs-help',
        emoji: '❓',
        description: 'Needs Improvement',
        score,
      };
    }
  }

  /**
   * Helper: Check if content has code blocks
   */
  private hasCodeBlock(content: string): boolean {
    return /```[\s\S]*?```|`[^`]+`/.test(content);
  }

  /**
   * Helper: Check if content has image links
   */
  private hasImageLinks(content: string): boolean {
    return /https?:\/\/.*\.(jpg|jpeg|png|gif|webp)/i.test(content);
  }

  /**
   * Helper: Count words in content
   */
  private countWords(content: string): number {
    return content.trim().split(/\s+/).length;
  }

  /**
   * Get all available categories
   */
  getCategories(): Array<{ value: string; label: string; emoji: string }> {
    return [
      { value: 'ideas', label: 'Ideas & Suggestions', emoji: '💡' },
      { value: 'technical', label: 'Technical Discussions', emoji: '🔧' },
      { value: 'ui-ux', label: 'UI/UX Feedback', emoji: '🎨' },
      { value: 'tutorial', label: 'Tutorials & Guides', emoji: '📚' },
      { value: 'showcase', label: 'Community Showcases', emoji: '🤝' },
    ];
  }
}

export const forumService = new ForumService();
