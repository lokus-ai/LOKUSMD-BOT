/**
 * Forum Model Operations
 * Handles all database operations for forum posts and expert badges
 */

import { query } from '../utils';
import logger from '../../utils/logger';

export class ForumModel {
  /**
   * Create a new forum post
   */
  static async create(data: {
    user_id: number;
    title: string;
    content: string;
    category: string;
    channel_id?: string;
    thread_id?: string;
    message_id?: string;
    quality_score?: number;
    has_code_examples?: boolean;
    has_images?: boolean;
    word_count?: number;
    tags?: string;
  }): Promise<any> {
    try {
      const result = await query(`
        INSERT INTO forum_posts (
          user_id,
          title,
          content,
          category,
          channel_id,
          thread_id,
          message_id,
          quality_score,
          has_code_examples,
          has_images,
          word_count,
          tags
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *
      `).execute(
        data.user_id,
        data.title,
        data.content,
        data.category,
        data.channel_id,
        data.thread_id,
        data.message_id,
        data.quality_score || 0,
        data.has_code_examples || false,
        data.has_images || false,
        data.word_count || 0,
        data.tags || '[]'
      );

      return result.rows[0];
    } catch (error) {
      logger.error('Error creating forum post:', error);
      throw error;
    }
  }

  /**
   * Get post by ID
   */
  static async getById(id: number): Promise<any> {
    try {
      const result = await query(`
        SELECT * FROM forum_posts
        WHERE id = $1
      `).execute(id);

      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error getting forum post by ID:', error);
      throw error;
    }
  }

  /**
   * Get posts by user ID
   */
  static async getByUserId(userId: number): Promise<any[]> {
    try {
      const result = await query(`
        SELECT * FROM forum_posts
        WHERE user_id = $1
        ORDER BY created_at DESC
      `).execute(userId);

      return result.rows;
    } catch (error) {
      logger.error('Error getting forum posts by user:', error);
      throw error;
    }
  }

  /**
   * Get posts by category
   */
  static async getByCategory(category: string, limit: number = 50): Promise<any[]> {
    try {
      const result = await query(`
        SELECT * FROM forum_posts
        WHERE category = $1 AND status = 'active'
        ORDER BY created_at DESC
        LIMIT $2
      `).execute(category, limit);

      return result.rows;
    } catch (error) {
      logger.error('Error getting forum posts by category:', error);
      throw error;
    }
  }

  /**
   * Get top quality posts
   */
  static async getTopQuality(limit: number = 10): Promise<any[]> {
    try {
      const result = await query(`
        SELECT * FROM forum_posts
        WHERE status = 'active'
        ORDER BY quality_score DESC, created_at DESC
        LIMIT $1
      `).execute(limit);

      return result.rows;
    } catch (error) {
      logger.error('Error getting top quality posts:', error);
      throw error;
    }
  }

  /**
   * Search posts by title and content
   */
  static async search(searchQuery: string, limit: number = 20): Promise<any[]> {
    try {
      const result = await query(`
        SELECT *,
          ts_rank(
            to_tsvector('english', title || ' ' || content),
            plainto_tsquery('english', $1)
          ) as rank
        FROM forum_posts
        WHERE
          to_tsvector('english', title || ' ' || content) @@ plainto_tsquery('english', $1)
          AND status = 'active'
        ORDER BY rank DESC, created_at DESC
        LIMIT $2
      `).execute(searchQuery, limit);

      return result.rows;
    } catch (error) {
      logger.error('Error searching forum posts:', error);
      throw error;
    }
  }

  /**
   * Update post
   */
  static async update(id: number, data: {
    title?: string;
    content?: string;
    category?: string;
    quality_score?: number;
    status?: string;
    pinned?: boolean;
    locked?: boolean;
    tags?: string;
  }): Promise<any> {
    try {
      const fields: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (data.title !== undefined) {
        fields.push(`title = $${paramIndex++}`);
        values.push(data.title);
      }
      if (data.content !== undefined) {
        fields.push(`content = $${paramIndex++}`);
        values.push(data.content);
      }
      if (data.category !== undefined) {
        fields.push(`category = $${paramIndex++}`);
        values.push(data.category);
      }
      if (data.quality_score !== undefined) {
        fields.push(`quality_score = $${paramIndex++}`);
        values.push(data.quality_score);
      }
      if (data.status !== undefined) {
        fields.push(`status = $${paramIndex++}`);
        values.push(data.status);
      }
      if (data.pinned !== undefined) {
        fields.push(`pinned = $${paramIndex++}`);
        values.push(data.pinned);
      }
      if (data.locked !== undefined) {
        fields.push(`locked = $${paramIndex++}`);
        values.push(data.locked);
      }
      if (data.tags !== undefined) {
        fields.push(`tags = $${paramIndex++}`);
        values.push(data.tags);
      }

      if (fields.length === 0) {
        return this.getById(id);
      }

      fields.push(`updated_at = CURRENT_TIMESTAMP`);
      values.push(id);

      const result = await query(`
        UPDATE forum_posts
        SET ${fields.join(', ')}
        WHERE id = $${paramIndex}
        RETURNING *
      `).execute(...values);

      return result.rows[0];
    } catch (error) {
      logger.error('Error updating forum post:', error);
      throw error;
    }
  }

  /**
   * Mark post as solution
   */
  static async markAsSolution(id: number): Promise<void> {
    try {
      await query(`
        UPDATE forum_posts
        SET
          marked_as_solution = TRUE,
          solution_marked_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
      `).execute(id);

      logger.info('Post marked as solution', { id });
    } catch (error) {
      logger.error('Error marking post as solution:', error);
      throw error;
    }
  }

  /**
   * Increment view count
   */
  static async incrementViews(id: number): Promise<void> {
    try {
      await query(`
        UPDATE forum_posts
        SET view_count = view_count + 1
        WHERE id = $1
      `).execute(id);
    } catch (error) {
      logger.error('Error incrementing view count:', error);
      throw error;
    }
  }

  /**
   * Update engagement metrics
   */
  static async updateEngagement(
    id: number,
    data: {
      reactionCount?: number;
      replyCount?: number;
      helpfulCount?: number;
    }
  ): Promise<void> {
    try {
      const fields: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (data.reactionCount !== undefined) {
        fields.push(`reaction_count = $${paramIndex++}`);
        values.push(data.reactionCount);
      }
      if (data.replyCount !== undefined) {
        fields.push(`reply_count = $${paramIndex++}`);
        values.push(data.replyCount);
      }
      if (data.helpfulCount !== undefined) {
        fields.push(`helpful_count = $${paramIndex++}`);
        values.push(data.helpfulCount);
      }

      if (fields.length === 0) {
        return;
      }

      values.push(id);

      await query(`
        UPDATE forum_posts
        SET ${fields.join(', ')}
        WHERE id = $${paramIndex}
      `).execute(...values);

      logger.debug('Engagement updated', { id, data });
    } catch (error) {
      logger.error('Error updating engagement:', error);
      throw error;
    }
  }

  /**
   * Delete post (soft delete by setting status to deleted)
   */
  static async delete(id: number): Promise<void> {
    try {
      await query(`
        UPDATE forum_posts
        SET status = 'deleted', updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
      `).execute(id);

      logger.info('Post deleted', { id });
    } catch (error) {
      logger.error('Error deleting post:', error);
      throw error;
    }
  }

  /**
   * Get recent posts
   */
  static async getRecent(limit: number = 20): Promise<any[]> {
    try {
      const result = await query(`
        SELECT * FROM forum_posts
        WHERE status = 'active'
        ORDER BY created_at DESC
        LIMIT $1
      `).execute(limit);

      return result.rows;
    } catch (error) {
      logger.error('Error getting recent posts:', error);
      throw error;
    }
  }

  /**
   * Get pinned posts
   */
  static async getPinned(): Promise<any[]> {
    try {
      const result = await query(`
        SELECT * FROM forum_posts
        WHERE pinned = TRUE AND status = 'active'
        ORDER BY created_at DESC
      `).execute();

      return result.rows;
    } catch (error) {
      logger.error('Error getting pinned posts:', error);
      throw error;
    }
  }

  /**
   * Get solution posts
   */
  static async getSolutions(limit: number = 50): Promise<any[]> {
    try {
      const result = await query(`
        SELECT * FROM forum_posts
        WHERE marked_as_solution = TRUE AND status = 'active'
        ORDER BY solution_marked_at DESC
        LIMIT $1
      `).execute(limit);

      return result.rows;
    } catch (error) {
      logger.error('Error getting solution posts:', error);
      throw error;
    }
  }

  /**
   * Get posts by tag
   */
  static async getByTag(tag: string, limit: number = 50): Promise<any[]> {
    try {
      const result = await query(`
        SELECT * FROM forum_posts
        WHERE tags::jsonb @> $1::jsonb AND status = 'active'
        ORDER BY created_at DESC
        LIMIT $2
      `).execute(JSON.stringify([tag]), limit);

      return result.rows;
    } catch (error) {
      logger.error('Error getting posts by tag:', error);
      throw error;
    }
  }

  /**
   * Get post statistics
   */
  static async getStats(): Promise<{
    total: number;
    byCategory: Record<string, number>;
    averageQuality: number;
    totalSolutions: number;
  }> {
    try {
      const result = await query(`
        SELECT
          COUNT(*) as total,
          AVG(quality_score) as average_quality,
          COUNT(*) FILTER (WHERE marked_as_solution = TRUE) as total_solutions
        FROM forum_posts
        WHERE status = 'active'
      `).execute();

      const categoryResult = await query(`
        SELECT category, COUNT(*) as count
        FROM forum_posts
        WHERE status = 'active'
        GROUP BY category
      `).execute();

      const byCategory: Record<string, number> = {};
      for (const row of categoryResult.rows) {
        byCategory[row.category] = parseInt(row.count);
      }

      return {
        total: parseInt(result.rows[0]?.total || '0'),
        byCategory,
        averageQuality: Math.round(parseFloat(result.rows[0]?.average_quality || '0')),
        totalSolutions: parseInt(result.rows[0]?.total_solutions || '0'),
      };
    } catch (error) {
      logger.error('Error getting forum stats:', error);
      throw error;
    }
  }

  /**
   * Get post by message ID (Discord message)
   */
  static async getByMessageId(messageId: string): Promise<any> {
    try {
      const result = await query(`
        SELECT * FROM forum_posts
        WHERE message_id = $1
      `).execute(messageId);

      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error getting post by message ID:', error);
      throw error;
    }
  }

  /**
   * Get post by thread ID (Discord thread)
   */
  static async getByThreadId(threadId: string): Promise<any> {
    try {
      const result = await query(`
        SELECT * FROM forum_posts
        WHERE thread_id = $1
      `).execute(threadId);

      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error getting post by thread ID:', error);
      throw error;
    }
  }
}

export default ForumModel;
