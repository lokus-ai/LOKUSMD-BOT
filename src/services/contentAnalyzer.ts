import OpenAI from 'openai';
import { Message, Attachment } from 'discord.js';
import { config } from '../utils/config';
import logger from '../utils/logger';
import database from '../utils/database';

/**
 * Advanced AI Content Analysis Service
 *
 * Features:
 * 1. Toxicity Detection using OpenAI Moderation API
 * 2. Spam Pattern Recognition (frequency, similarity, timing)
 * 3. Context-Aware Moderation (understands sarcasm, technical discussions)
 * 4. Image Content Scanning (NSFW detection)
 */

export interface ContentAnalysisResult {
  safe: boolean;
  violations: string[];
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  reasons: string[];
  suggestedAction: 'none' | 'warn' | 'timeout' | 'kick' | 'ban';
  metadata?: Record<string, any>;
}

export interface SpamPattern {
  userId: string;
  messages: Array<{
    content: string;
    timestamp: number;
    channelId: string;
  }>;
  lastCheck: number;
}

export interface ToxicityScore {
  overall: number;
  categories: {
    hate: number;
    harassment: number;
    selfHarm: number;
    sexual: number;
    violence: number;
  };
}

export class ContentAnalyzer {
  private static instance: ContentAnalyzer;
  private openai?: OpenAI;
  private isEnabled: boolean;
  private spamPatterns: Map<string, SpamPattern> = new Map();
  private messageHistory: Map<string, string[]> = new Map(); // userId -> recent message contents

  // Configuration thresholds
  private readonly SPAM_TIME_WINDOW = 30000; // 30 seconds
  private readonly SPAM_MESSAGE_THRESHOLD = 5; // messages
  private readonly SIMILARITY_THRESHOLD = 0.8; // 80% similar
  private readonly TOXICITY_THRESHOLD = 0.7; // 70% confidence
  private readonly HISTORY_SIZE = 20; // messages to keep in memory
  private readonly PATTERN_CLEANUP_INTERVAL = 300000; // 5 minutes

  private constructor() {
    this.isEnabled = !!config.openaiApiKey;

    if (this.isEnabled && config.openaiApiKey) {
      this.openai = new OpenAI({
        apiKey: config.openaiApiKey,
      });
      logger.info('Content Analyzer initialized with OpenAI');
    } else {
      logger.warn('Content Analyzer disabled - no OpenAI API key provided');
    }

    // Cleanup old patterns periodically
    setInterval(() => this.cleanupOldPatterns(), this.PATTERN_CLEANUP_INTERVAL);
  }

  static getInstance(): ContentAnalyzer {
    if (!ContentAnalyzer.instance) {
      ContentAnalyzer.instance = new ContentAnalyzer();
    }
    return ContentAnalyzer.instance;
  }

  /**
   * Comprehensive content analysis
   */
  async analyzeContent(message: Message): Promise<ContentAnalysisResult> {
    const violations: string[] = [];
    const reasons: string[] = [];
    let maxSeverity: 'low' | 'medium' | 'high' | 'critical' = 'low';
    let confidence = 0;

    try {
      // 1. Toxicity Detection via OpenAI Moderation
      const toxicityResult = await this.checkToxicity(message.content);
      if (!toxicityResult.safe) {
        violations.push('toxicity');
        reasons.push(...toxicityResult.reasons);
        if (toxicityResult.severity === 'high' || toxicityResult.severity === 'critical') {
          maxSeverity = toxicityResult.severity;
        }
        confidence = Math.max(confidence, toxicityResult.confidence);
      }

      // 2. Spam Pattern Recognition
      const spamResult = await this.detectSpamPatterns(message);
      if (!spamResult.safe) {
        violations.push('spam');
        reasons.push(...spamResult.reasons);
        maxSeverity = this.escalateSeverity(maxSeverity, spamResult.severity);
        confidence = Math.max(confidence, spamResult.confidence);
      }

      // 3. Context-Aware Analysis (only if enabled and content is flagged)
      if (violations.length > 0 && this.isEnabled) {
        const contextResult = await this.contextAwareAnalysis(message);
        if (contextResult.isFalsePositive) {
          // Reduce severity or clear violations for false positives
          logger.info('Context analysis flagged as false positive', {
            userId: message.author.id,
            originalViolations: violations,
            reason: contextResult.reason
          });

          // Remove low-confidence violations
          if (confidence < 0.8) {
            violations.length = 0;
            reasons.length = 0;
            reasons.push('Context analysis: likely false positive');
          } else {
            maxSeverity = 'low';
          }
        }
      }

      // 4. Image Content Scanning (if attachments present)
      if (message.attachments.size > 0) {
        const imageResult = await this.scanImages(message.attachments);
        if (!imageResult.safe) {
          violations.push('inappropriate_image');
          reasons.push(...imageResult.reasons);
          maxSeverity = this.escalateSeverity(maxSeverity, imageResult.severity);
          confidence = Math.max(confidence, imageResult.confidence);
        }
      }

      // Determine suggested action based on severity and violations
      const suggestedAction = this.determineSuggestedAction(maxSeverity, violations.length);

      return {
        safe: violations.length === 0,
        violations,
        severity: maxSeverity,
        confidence,
        reasons,
        suggestedAction,
        metadata: {
          messageId: message.id,
          channelId: message.channelId,
          timestamp: Date.now()
        }
      };

    } catch (error) {
      logger.error('Error analyzing content:', error);
      return {
        safe: true,
        violations: [],
        severity: 'low',
        confidence: 0,
        reasons: ['Analysis error - defaulting to safe'],
        suggestedAction: 'none'
      };
    }
  }

  /**
   * Toxicity detection using OpenAI Moderation API
   */
  private async checkToxicity(content: string): Promise<ContentAnalysisResult> {
    if (!this.isEnabled || !this.openai) {
      return {
        safe: true,
        violations: [],
        severity: 'low',
        confidence: 0,
        reasons: [],
        suggestedAction: 'none'
      };
    }

    try {
      const response = await this.openai.moderations.create({
        input: content,
      });

      const result = response.results[0];

      if (result.flagged) {
        const violations: string[] = [];
        const reasons: string[] = [];
        let maxScore = 0;

        // Check each category
        const categories = result.categories;
        const scores = result.category_scores;

        if (categories.hate || categories['hate/threatening']) {
          violations.push('hate_speech');
          reasons.push('Hate speech or threatening content detected');
          maxScore = Math.max(maxScore, scores.hate || 0, scores['hate/threatening'] || 0);
        }

        if (categories.harassment || categories['harassment/threatening']) {
          violations.push('harassment');
          reasons.push('Harassment or threatening behavior detected');
          maxScore = Math.max(maxScore, scores.harassment || 0, scores['harassment/threatening'] || 0);
        }

        if (categories['self-harm'] || categories['self-harm/intent'] || categories['self-harm/instructions']) {
          violations.push('self_harm');
          reasons.push('Self-harm related content detected');
          maxScore = Math.max(maxScore, scores['self-harm'] || 0);
        }

        if (categories.sexual || categories['sexual/minors']) {
          violations.push('sexual_content');
          reasons.push('Inappropriate sexual content detected');
          maxScore = Math.max(maxScore, scores.sexual || 0, scores['sexual/minors'] || 0);
        }

        if (categories.violence || categories['violence/graphic']) {
          violations.push('violence');
          reasons.push('Violent or graphic content detected');
          maxScore = Math.max(maxScore, scores.violence || 0, scores['violence/graphic'] || 0);
        }

        // Determine severity based on score
        let severity: 'low' | 'medium' | 'high' | 'critical' = 'medium';
        if (maxScore > 0.9) severity = 'critical';
        else if (maxScore > 0.8) severity = 'high';
        else if (maxScore > 0.6) severity = 'medium';
        else severity = 'low';

        return {
          safe: false,
          violations,
          severity,
          confidence: maxScore,
          reasons,
          suggestedAction: severity === 'critical' ? 'ban' : severity === 'high' ? 'timeout' : 'warn'
        };
      }

      return {
        safe: true,
        violations: [],
        severity: 'low',
        confidence: 1 - Math.max(...Object.values(result.category_scores)),
        reasons: [],
        suggestedAction: 'none'
      };

    } catch (error) {
      logger.error('Error checking toxicity:', error);
      return {
        safe: true,
        violations: [],
        severity: 'low',
        confidence: 0,
        reasons: ['Toxicity check failed'],
        suggestedAction: 'none'
      };
    }
  }

  /**
   * Detect spam patterns (frequency, similarity, timing)
   */
  private async detectSpamPatterns(message: Message): Promise<ContentAnalysisResult> {
    const userId = message.author.id;
    const now = Date.now();
    const violations: string[] = [];
    const reasons: string[] = [];

    // Get or create spam pattern tracking
    if (!this.spamPatterns.has(userId)) {
      this.spamPatterns.set(userId, {
        userId,
        messages: [],
        lastCheck: now
      });
    }

    const pattern = this.spamPatterns.get(userId)!;

    // Add current message
    pattern.messages.push({
      content: message.content,
      timestamp: now,
      channelId: message.channelId
    });

    // Remove messages outside time window
    pattern.messages = pattern.messages.filter(
      msg => now - msg.timestamp < this.SPAM_TIME_WINDOW
    );

    let severity: 'low' | 'medium' | 'high' | 'critical' = 'low';
    let confidence = 0;

    // Check 1: Message frequency
    if (pattern.messages.length >= this.SPAM_MESSAGE_THRESHOLD) {
      violations.push('message_frequency');
      reasons.push(`${pattern.messages.length} messages in ${this.SPAM_TIME_WINDOW / 1000}s`);
      severity = 'medium';
      confidence = Math.min(pattern.messages.length / (this.SPAM_MESSAGE_THRESHOLD * 2), 1);
    }

    // Check 2: Message similarity (duplicate/near-duplicate messages)
    const similarities = this.calculateMessageSimilarities(pattern.messages);
    if (similarities.maxSimilarity > this.SIMILARITY_THRESHOLD && similarities.count >= 3) {
      violations.push('duplicate_messages');
      reasons.push(`${similarities.count} similar messages detected`);
      severity = this.escalateSeverity(severity, 'high');
      confidence = Math.max(confidence, similarities.maxSimilarity);
    }

    // Check 3: Cross-channel spam
    const uniqueChannels = new Set(pattern.messages.map(m => m.channelId));
    if (uniqueChannels.size >= 3 && pattern.messages.length >= 5) {
      violations.push('cross_channel_spam');
      reasons.push(`Spamming across ${uniqueChannels.size} channels`);
      severity = 'high';
      confidence = Math.max(confidence, 0.9);
    }

    // Check 4: Rapid-fire pattern (messages less than 1 second apart)
    const rapidFireCount = this.countRapidFireMessages(pattern.messages);
    if (rapidFireCount >= 5) {
      violations.push('rapid_fire');
      reasons.push(`${rapidFireCount} messages sent in rapid succession`);
      severity = this.escalateSeverity(severity, 'high');
      confidence = Math.max(confidence, 0.85);
    }

    pattern.lastCheck = now;

    if (violations.length > 0) {
      return {
        safe: false,
        violations,
        severity,
        confidence,
        reasons,
        suggestedAction: severity === 'high' ? 'timeout' : 'warn'
      };
    }

    return {
      safe: true,
      violations: [],
      severity: 'low',
      confidence: 0,
      reasons: [],
      suggestedAction: 'none'
    };
  }

  /**
   * Context-aware analysis to reduce false positives
   */
  private async contextAwareAnalysis(message: Message): Promise<{ isFalsePositive: boolean; reason?: string }> {
    if (!this.isEnabled || !this.openai) {
      return { isFalsePositive: false };
    }

    try {
      // Get recent messages for context
      const recentMessages = await message.channel.messages.fetch({ limit: 5, before: message.id });
      const context = recentMessages.map(m => `${m.author.username}: ${m.content}`).join('\n');

      const response = await this.openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: `You are a content moderation assistant. Analyze if the flagged message is a false positive.
Consider:
- Technical discussions (code snippets, error messages)
- Sarcasm and humor in context
- Educational content
- Community-specific jargon
- Quoted content being discussed critically

Respond with JSON: { "isFalsePositive": boolean, "reason": "explanation" }`
          },
          {
            role: 'user',
            content: `Recent context:\n${context}\n\nFlagged message: "${message.content}"\n\nIs this a false positive?`
          }
        ],
        max_tokens: 150,
        temperature: 0.3,
        response_format: { type: 'json_object' }
      });

      const result = JSON.parse(response.choices[0]?.message?.content || '{"isFalsePositive":false}');
      return result;

    } catch (error) {
      logger.error('Error in context-aware analysis:', error);
      return { isFalsePositive: false };
    }
  }

  /**
   * Scan images for inappropriate content
   */
  private async scanImages(attachments: Message['attachments']): Promise<ContentAnalysisResult> {
    // Note: OpenAI's GPT-4 Vision or similar service would be needed for actual image analysis
    // For now, we'll check file types and sizes

    const violations: string[] = [];
    const reasons: string[] = [];
    let severity: 'low' | 'medium' | 'high' | 'critical' = 'low';

    for (const [_, attachment] of attachments) {
      // Check for suspicious file types
      const suspiciousExtensions = ['.exe', '.bat', '.cmd', '.sh', '.scr', '.vbs', '.js'];
      const ext = attachment.name?.toLowerCase() || '';

      if (suspiciousExtensions.some(sus => ext.endsWith(sus))) {
        violations.push('suspicious_file');
        reasons.push(`Potentially dangerous file type: ${ext}`);
        severity = 'high';
      }

      // Check for extremely large files
      if (attachment.size > 50 * 1024 * 1024) { // 50MB
        violations.push('large_file');
        reasons.push('Unusually large file detected');
        severity = this.escalateSeverity(severity, 'medium');
      }
    }

    return {
      safe: violations.length === 0,
      violations,
      severity,
      confidence: violations.length > 0 ? 0.8 : 0,
      reasons,
      suggestedAction: severity === 'high' ? 'warn' : 'none'
    };
  }

  /**
   * Helper: Calculate message similarities
   */
  private calculateMessageSimilarities(messages: SpamPattern['messages']): { maxSimilarity: number; count: number } {
    if (messages.length < 2) return { maxSimilarity: 0, count: 0 };

    let maxSimilarity = 0;
    let similarCount = 0;

    for (let i = 0; i < messages.length - 1; i++) {
      for (let j = i + 1; j < messages.length; j++) {
        const similarity = this.calculateStringSimilarity(messages[i].content, messages[j].content);
        if (similarity > this.SIMILARITY_THRESHOLD) {
          similarCount++;
          maxSimilarity = Math.max(maxSimilarity, similarity);
        }
      }
    }

    return { maxSimilarity, count: similarCount };
  }

  /**
   * Helper: Calculate string similarity (Levenshtein distance)
   */
  private calculateStringSimilarity(str1: string, str2: string): number {
    if (str1 === str2) return 1;
    if (!str1 || !str2) return 0;

    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;

    if (longer.length === 0) return 1;

    const editDistance = this.levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
  }

  /**
   * Helper: Levenshtein distance algorithm
   */
  private levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  /**
   * Helper: Count rapid-fire messages
   */
  private countRapidFireMessages(messages: SpamPattern['messages']): number {
    let count = 0;
    for (let i = 1; i < messages.length; i++) {
      if (messages[i].timestamp - messages[i - 1].timestamp < 1000) {
        count++;
      }
    }
    return count;
  }

  /**
   * Helper: Escalate severity
   */
  private escalateSeverity(
    current: 'low' | 'medium' | 'high' | 'critical',
    newSeverity: 'low' | 'medium' | 'high' | 'critical'
  ): 'low' | 'medium' | 'high' | 'critical' {
    const levels = { low: 0, medium: 1, high: 2, critical: 3 };
    const currentLevel = levels[current];
    const newLevel = levels[newSeverity];

    if (newLevel > currentLevel) {
      return newSeverity;
    }
    return current;
  }

  /**
   * Helper: Determine suggested action
   */
  private determineSuggestedAction(
    severity: 'low' | 'medium' | 'high' | 'critical',
    violationCount: number
  ): 'none' | 'warn' | 'timeout' | 'kick' | 'ban' {
    if (severity === 'critical') return 'ban';
    if (severity === 'high' && violationCount >= 2) return 'timeout';
    if (severity === 'high') return 'warn';
    if (severity === 'medium' && violationCount >= 3) return 'timeout';
    if (severity === 'medium') return 'warn';
    return 'none';
  }

  /**
   * Cleanup old spam patterns
   */
  private cleanupOldPatterns(): void {
    const now = Date.now();
    const cutoff = now - (this.SPAM_TIME_WINDOW * 5); // Keep patterns for 5x the window

    for (const [userId, pattern] of this.spamPatterns.entries()) {
      if (pattern.lastCheck < cutoff) {
        this.spamPatterns.delete(userId);
      }
    }

    logger.debug(`Cleaned up spam patterns. Remaining: ${this.spamPatterns.size}`);
  }

  /**
   * Get user's spam pattern info (for debugging/admin)
   */
  getUserPattern(userId: string): SpamPattern | undefined {
    return this.spamPatterns.get(userId);
  }

  /**
   * Clear user's spam pattern (after successful moderation action)
   */
  clearUserPattern(userId: string): void {
    this.spamPatterns.delete(userId);
  }

  /**
   * Check if service is enabled
   */
  isServiceEnabled(): boolean {
    return this.isEnabled;
  }
}

export default ContentAnalyzer.getInstance();
