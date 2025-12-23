/**
 * Ticket Template Definitions
 * Enterprise ticket system with predefined templates for different categories
 */

import { TicketCategory, TicketQuestion } from '../types';

export class TicketTemplates {
  /**
   * Get all ticket templates
   */
  static getAllTemplates(): TicketCategory[] {
    return [
      this.getTechnicalSupportTemplate(),
      this.getBusinessInquiryTemplate(),
      this.getBugReportTemplate(),
      this.getFeatureRequestTemplate(),
      this.getGeneralQuestionTemplate()
    ];
  }

  /**
   * Get template by ID
   */
  static getTemplateById(id: string): TicketCategory | null {
    const templates = this.getAllTemplates();
    return templates.find(t => t.id === id) || null;
  }

  /**
   * 1. Technical Support Template
   * Auto-assign to Tech Support role (round-robin)
   * Private category: TECH SUPPORT TICKETS
   */
  static getTechnicalSupportTemplate(): TicketCategory {
    return {
      id: 'tech_support',
      name: '🛠️ Technical Support',
      emoji: '🛠️',
      description: 'Get technical support and assistance with Lokus',
      color: 0x00CEC9, // Cyan
      staffRoles: [], // Will be populated with Tech Support role IDs
      autoAssign: true,
      defaultPriority: 'medium',
      questions: [
        {
          id: 'issue_type',
          question: 'Issue Type',
          required: true,
          type: 'select',
          options: ['Bug', 'Feature Request', 'Installation', 'Performance', 'Configuration', 'Other']
        },
        {
          id: 'platform',
          question: 'Affected Platform',
          required: true,
          type: 'select',
          options: ['Windows', 'macOS', 'Linux', 'All Platforms']
        },
        {
          id: 'version',
          question: 'Lokus Version (if known)',
          required: false,
          type: 'text',
          maxLength: 50
        },
        {
          id: 'expected_behavior',
          question: 'Expected Behavior',
          required: true,
          type: 'multiline',
          maxLength: 500
        },
        {
          id: 'actual_behavior',
          question: 'Actual Behavior',
          required: true,
          type: 'multiline',
          maxLength: 500
        },
        {
          id: 'reproduction_steps',
          question: 'Steps to Reproduce',
          required: true,
          type: 'multiline',
          maxLength: 1000
        }
      ]
    };
  }

  /**
   * 2. Business Inquiries Template
   * Auto-assign to Business Team role
   * Private category: BUSINESS TICKETS
   */
  static getBusinessInquiryTemplate(): TicketCategory {
    return {
      id: 'business',
      name: '💰 Business Inquiry',
      emoji: '💰',
      description: 'Partnership, licensing, and enterprise inquiries',
      color: 0xFDCB6E, // Gold
      staffRoles: [], // Will be populated with Business Team role IDs
      autoAssign: true,
      defaultPriority: 'high',
      questions: [
        {
          id: 'inquiry_type',
          question: 'Inquiry Type',
          required: true,
          type: 'select',
          options: ['Partnership', 'Licensing', 'Enterprise', 'Investment', 'Media', 'Other']
        },
        {
          id: 'company_name',
          question: 'Company Name',
          required: true,
          type: 'text',
          maxLength: 100
        },
        {
          id: 'contact_email',
          question: 'Contact Email',
          required: true,
          type: 'text',
          maxLength: 100
        },
        {
          id: 'company_size',
          question: 'Company Size',
          required: true,
          type: 'select',
          options: ['1-10', '11-50', '51-200', '201-1000', '1000+']
        },
        {
          id: 'budget_range',
          question: 'Budget Range (if applicable)',
          required: false,
          type: 'select',
          options: ['Under $10K', '$10K-$50K', '$50K-$100K', '$100K-$500K', '$500K+', 'Not Applicable']
        },
        {
          id: 'timeline',
          question: 'Timeline',
          required: true,
          type: 'select',
          options: ['ASAP', 'Within 1 month', 'Within 3 months', '6+ months', 'Flexible']
        }
      ]
    };
  }

  /**
   * 3. Bug Reports Template
   * Auto-assign to developers with lowest active bug count
   * GitHub integration - auto-creates GitHub issue
   * Private category: BUG INVESTIGATION
   */
  static getBugReportTemplate(): TicketCategory {
    return {
      id: 'bug',
      name: '🐛 Bug Report',
      emoji: '🐛',
      description: 'Report bugs and technical issues',
      color: 0xFF4757, // Red
      staffRoles: [], // Will be populated with Developer role IDs
      autoAssign: true,
      defaultPriority: 'high',
      questions: [
        {
          id: 'severity',
          question: 'Severity',
          required: true,
          type: 'select',
          options: ['Critical', 'High', 'Medium', 'Low']
        },
        {
          id: 'reproducibility',
          question: 'Reproducibility',
          required: true,
          type: 'select',
          options: ['Always', 'Sometimes', 'Rarely', 'Once']
        },
        {
          id: 'environment',
          question: 'Environment (OS, Browser, Version)',
          required: true,
          type: 'text',
          maxLength: 200
        },
        {
          id: 'bug_description',
          question: 'Bug Description',
          required: true,
          type: 'multiline',
          maxLength: 1000
        },
        {
          id: 'expected_result',
          question: 'Expected Result',
          required: true,
          type: 'multiline',
          maxLength: 500
        },
        {
          id: 'actual_result',
          question: 'Actual Result',
          required: true,
          type: 'multiline',
          maxLength: 500
        }
      ]
    };
  }

  /**
   * 4. Feature Requests Template
   */
  static getFeatureRequestTemplate(): TicketCategory {
    return {
      id: 'feature',
      name: '💡 Feature Request',
      emoji: '💡',
      description: 'Request new features and improvements',
      color: 0x5865F2, // Discord Blue
      staffRoles: [],
      autoAssign: false,
      defaultPriority: 'low',
      questions: [
        {
          id: 'feature_title',
          question: 'Feature Title',
          required: true,
          type: 'text',
          maxLength: 100
        },
        {
          id: 'use_case',
          question: 'Use Case / Problem to Solve',
          required: true,
          type: 'multiline',
          maxLength: 500
        },
        {
          id: 'proposed_solution',
          question: 'Proposed Solution',
          required: true,
          type: 'multiline',
          maxLength: 1000
        },
        {
          id: 'alternatives',
          question: 'Current Workarounds/Alternatives',
          required: false,
          type: 'multiline',
          maxLength: 500
        },
        {
          id: 'impact',
          question: 'Who Would Benefit?',
          required: true,
          type: 'multiline',
          maxLength: 300
        }
      ]
    };
  }

  /**
   * 5. General Questions Template
   */
  static getGeneralQuestionTemplate(): TicketCategory {
    return {
      id: 'general',
      name: '❓ General Question',
      emoji: '❓',
      description: 'General questions and feedback',
      color: 0x74B9FF, // Light Blue
      staffRoles: [],
      autoAssign: false,
      defaultPriority: 'low',
      questions: [
        {
          id: 'question_type',
          question: 'Question Type',
          required: true,
          type: 'select',
          options: ['How-to', 'Product Info', 'Account', 'Billing', 'Documentation', 'Other']
        },
        {
          id: 'question',
          question: 'Your Question',
          required: true,
          type: 'multiline',
          maxLength: 1000
        },
        {
          id: 'context',
          question: 'Additional Context',
          required: false,
          type: 'multiline',
          maxLength: 500
        }
      ]
    };
  }

  /**
   * Get category name for display
   */
  static getCategoryDisplayName(categoryId: string): string {
    const template = this.getTemplateById(categoryId);
    return template ? template.name : 'Unknown Category';
  }

  /**
   * Get category emoji
   */
  static getCategoryEmoji(categoryId: string): string {
    const template = this.getTemplateById(categoryId);
    return template ? template.emoji : '🎫';
  }

  /**
   * Get private category channel name for a template
   */
  static getPrivateCategoryName(categoryId: string): string {
    const names: Record<string, string> = {
      'tech_support': '🔒 TECH SUPPORT TICKETS',
      'business': '💼 BUSINESS TICKETS',
      'bug': '🔬 BUG INVESTIGATION',
      'feature': '💭 FEATURE REQUESTS',
      'general': '❓ GENERAL INQUIRIES'
    };
    return names[categoryId] || '🎫 SUPPORT TICKETS';
  }

  /**
   * Check if category requires GitHub integration
   */
  static requiresGitHubIntegration(categoryId: string): boolean {
    return categoryId === 'bug';
  }

  /**
   * Check if category is private/confidential
   */
  static isPrivateCategory(categoryId: string): boolean {
    return ['tech_support', 'business', 'bug'].includes(categoryId);
  }

  /**
   * Get auto-assignment strategy for category
   */
  static getAssignmentStrategy(categoryId: string): 'round_robin' | 'workload_balance' | 'none' {
    const strategies: Record<string, 'round_robin' | 'workload_balance' | 'none'> = {
      'tech_support': 'round_robin',
      'business': 'round_robin',
      'bug': 'workload_balance', // Assign to developer with lowest active bug count
      'feature': 'none',
      'general': 'none'
    };
    return strategies[categoryId] || 'none';
  }

  /**
   * Get SLA response time in minutes for category
   */
  static getSLAResponseTime(categoryId: string, priority: 'low' | 'medium' | 'high' | 'critical'): number {
    // Base SLA times by priority (in minutes)
    const baseSLA: Record<string, number> = {
      'critical': 30,
      'high': 120,
      'medium': 480,
      'low': 1440
    };

    // Category multipliers
    const categoryMultipliers: Record<string, number> = {
      'business': 0.5, // Faster response for business inquiries
      'bug': 0.75, // Faster for bugs
      'tech_support': 1.0,
      'feature': 1.5,
      'general': 2.0
    };

    const multiplier = categoryMultipliers[categoryId] || 1.0;
    return Math.round(baseSLA[priority] * multiplier);
  }

  /**
   * Get helpful tips for category
   */
  static getCategoryTips(categoryId: string): string[] {
    const tips: Record<string, string[]> = {
      'tech_support': [
        'Provide detailed steps to reproduce the issue',
        'Include screenshots or screen recordings if possible',
        'Mention any error messages you\'re seeing',
        'Specify your operating system and Lokus version'
      ],
      'business': [
        'Please provide your company email for verification',
        'All business inquiries are treated confidentially',
        'Include your preferred contact method',
        'Mention any specific requirements or constraints'
      ],
      'bug': [
        'A GitHub issue will be automatically created',
        'Provide detailed reproduction steps',
        'Include system information and logs',
        'Attach screenshots or videos demonstrating the bug'
      ],
      'feature': [
        'Explain the problem you\'re trying to solve',
        'Describe your ideal solution',
        'Mention any similar features in other apps',
        'All feature requests are reviewed by the team'
      ],
      'general': [
        'Check our documentation first for quick answers',
        'Be as specific as possible with your question',
        'Include relevant context about your use case'
      ]
    };
    return tips[categoryId] || [];
  }
}
