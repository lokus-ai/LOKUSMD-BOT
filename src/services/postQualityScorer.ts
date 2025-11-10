/**
 * Post Quality Scorer - Calculates quality scores for forum posts
 * Scoring system: 0-100 points based on multiple factors
 */

import logger from '../utils/logger';

export interface QualityScoreInput {
  content: string;
  title: string;
  hasCodeExamples: boolean;
  hasImages: boolean;
  reactionCount: number;
  replyCount: number;
  markedAsSolution: boolean;
}

export interface QualityScoreResult {
  score: number;
  breakdown: {
    lengthAndDetail: number;
    codeAndMedia: number;
    engagement: number;
    solution: number;
  };
  suggestions: string[];
}

class PostQualityScorer {
  /**
   * Calculate comprehensive quality score for a post
   * Total: 0-100 points
   */
  async calculateScore(input: QualityScoreInput): Promise<QualityScoreResult> {
    try {
      const breakdown = {
        lengthAndDetail: this.calculateLengthScore(input.content, input.title),
        codeAndMedia: this.calculateMediaScore(
          input.hasCodeExamples,
          input.hasImages
        ),
        engagement: this.calculateEngagementScore(
          input.reactionCount,
          input.replyCount
        ),
        solution: this.calculateSolutionScore(input.markedAsSolution),
      };

      const totalScore = Math.min(
        100,
        breakdown.lengthAndDetail +
          breakdown.codeAndMedia +
          breakdown.engagement +
          breakdown.solution
      );

      const suggestions = this.generateSuggestions(breakdown, input);

      logger.debug('Quality score calculated', {
        score: totalScore,
        breakdown,
      });

      return {
        score: totalScore,
        breakdown,
        suggestions,
      };
    } catch (error) {
      logger.error('Error calculating quality score:', error);
      return {
        score: 0,
        breakdown: {
          lengthAndDetail: 0,
          codeAndMedia: 0,
          engagement: 0,
          solution: 0,
        },
        suggestions: [],
      };
    }
  }

  /**
   * Calculate length and detail score (0-25 points)
   * - <50 chars: 0 points
   * - 50-200 chars: 10 points
   * - 200-500 chars: 18 points
   * - 500+ chars: 25 points
   */
  private calculateLengthScore(content: string, title: string): number {
    const totalLength = content.length + title.length;
    const wordCount = content.trim().split(/\s+/).length;

    let score = 0;

    // Base score on length
    if (totalLength < 50) {
      score = 0;
    } else if (totalLength < 200) {
      score = 10;
    } else if (totalLength < 500) {
      score = 18;
    } else {
      score = 25;
    }

    // Bonus for well-structured content
    const hasParagraphs = content.split('\n\n').length > 1;
    const hasBulletPoints = /[-*•]\s/.test(content);
    const hasNumberedList = /\d+\.\s/.test(content);

    if (hasParagraphs && wordCount > 50) {
      score += 2;
    }
    if (hasBulletPoints || hasNumberedList) {
      score += 1;
    }

    // Title quality bonus
    const titleWords = title.trim().split(/\s+/).length;
    if (titleWords >= 5 && titleWords <= 15) {
      score += 2;
    }

    return Math.min(25, score);
  }

  /**
   * Calculate code examples and media score (0-20 points)
   * - Has code block: +10 points
   * - Has screenshot/image: +10 points
   */
  private calculateMediaScore(
    hasCodeExamples: boolean,
    hasImages: boolean
  ): number {
    let score = 0;

    if (hasCodeExamples) {
      score += 10;
    }

    if (hasImages) {
      score += 10;
    }

    return score;
  }

  /**
   * Calculate community engagement score (0-30 points)
   * - Reactions: reactions * 2 (max 20 points)
   * - Replies: replies * 1 (max 10 points)
   */
  private calculateEngagementScore(
    reactionCount: number,
    replyCount: number
  ): number {
    const reactionScore = Math.min(20, reactionCount * 2);
    const replyScore = Math.min(10, replyCount * 1);

    return reactionScore + replyScore;
  }

  /**
   * Calculate solution score (0-25 points)
   * - Marked as solution: +25 points
   */
  private calculateSolutionScore(markedAsSolution: boolean): number {
    return markedAsSolution ? 25 : 0;
  }

  /**
   * Generate improvement suggestions based on score breakdown
   */
  private generateSuggestions(
    breakdown: QualityScoreResult['breakdown'],
    input: QualityScoreInput
  ): string[] {
    const suggestions: string[] = [];

    // Length and detail suggestions
    if (breakdown.lengthAndDetail < 15) {
      const contentLength = input.content.length;
      if (contentLength < 50) {
        suggestions.push(
          'Add more detail to your post (at least 50 characters)'
        );
      } else if (contentLength < 200) {
        suggestions.push(
          'Expand your explanation with more context and details'
        );
      } else if (contentLength < 500) {
        suggestions.push(
          'Consider adding more comprehensive information and examples'
        );
      }
    }

    // Formatting suggestions
    const hasParagraphs = input.content.split('\n\n').length > 1;
    const hasBulletPoints = /[-*•]\s/.test(input.content);

    if (!hasParagraphs && input.content.length > 200) {
      suggestions.push('Break your content into paragraphs for better readability');
    }

    if (!hasBulletPoints && input.content.length > 300) {
      suggestions.push('Use bullet points or numbered lists to organize information');
    }

    // Media suggestions
    if (breakdown.codeAndMedia === 0) {
      suggestions.push(
        'Add code examples or screenshots to illustrate your point'
      );
    } else if (breakdown.codeAndMedia < 20) {
      if (!input.hasCodeExamples && /code|function|method|api|bug|error/i.test(input.content)) {
        suggestions.push('Include code examples to demonstrate the issue/solution');
      }
      if (!input.hasImages && /ui|design|layout|visual|screenshot/i.test(input.content)) {
        suggestions.push('Add screenshots or images to show the visual aspect');
      }
    }

    // Engagement suggestions
    if (breakdown.engagement < 10) {
      suggestions.push(
        'Encourage discussion by asking questions or seeking feedback'
      );
    }

    // Title suggestions
    const titleWords = input.title.trim().split(/\s+/).length;
    if (titleWords < 3) {
      suggestions.push('Use a more descriptive title (at least 3-5 words)');
    } else if (titleWords > 20) {
      suggestions.push('Shorten your title to be more concise (under 20 words)');
    }

    // Overall quality suggestions
    const totalScore =
      breakdown.lengthAndDetail +
      breakdown.codeAndMedia +
      breakdown.engagement +
      breakdown.solution;

    if (totalScore < 40) {
      suggestions.push(
        'Consider providing more comprehensive information to help others understand your post better'
      );
    }

    // Limit to top 5 most relevant suggestions
    return suggestions.slice(0, 5);
  }

  /**
   * Get quality tier name based on score
   */
  getQualityTier(score: number): string {
    if (score >= 80) {
      return 'premium';
    } else if (score >= 60) {
      return 'good';
    } else if (score >= 40) {
      return 'basic';
    } else {
      return 'needs-help';
    }
  }

  /**
   * Get quality tier description
   */
  getQualityTierDescription(score: number): {
    tier: string;
    emoji: string;
    name: string;
    description: string;
    color: number;
  } {
    if (score >= 80) {
      return {
        tier: 'premium',
        emoji: '🏆',
        name: 'Premium Quality',
        description: 'Featured posts with excellent content and engagement',
        color: 0xffd700, // Gold
      };
    } else if (score >= 60) {
      return {
        tier: 'good',
        emoji: '⭐',
        name: 'Good Quality',
        description: 'Well-written posts with good engagement',
        color: 0x3498db, // Blue
      };
    } else if (score >= 40) {
      return {
        tier: 'basic',
        emoji: '📝',
        name: 'Basic Quality',
        description: 'Acceptable posts that meet minimum standards',
        color: 0x95a5a6, // Gray
      };
    } else {
      return {
        tier: 'needs-help',
        emoji: '❓',
        name: 'Needs Improvement',
        description: 'Posts that could benefit from more detail',
        color: 0xe74c3c, // Red
      };
    }
  }

  /**
   * Calculate score breakdown percentage
   */
  getScoreBreakdownPercentage(breakdown: QualityScoreResult['breakdown']): {
    lengthAndDetail: number;
    codeAndMedia: number;
    engagement: number;
    solution: number;
  } {
    return {
      lengthAndDetail: Math.round((breakdown.lengthAndDetail / 25) * 100),
      codeAndMedia: Math.round((breakdown.codeAndMedia / 20) * 100),
      engagement: Math.round((breakdown.engagement / 30) * 100),
      solution: Math.round((breakdown.solution / 25) * 100),
    };
  }

  /**
   * Get score progress bar
   */
  getScoreProgressBar(score: number, maxLength: number = 20): string {
    const filled = Math.round((score / 100) * maxLength);
    const empty = maxLength - filled;
    return '█'.repeat(filled) + '░'.repeat(empty);
  }
}

export const postQualityScorer = new PostQualityScorer();
