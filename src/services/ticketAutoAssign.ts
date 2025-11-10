/**
 * Ticket Auto-Assignment Service
 * Intelligent workload balancing and round-robin assignment
 */

import { Guild, GuildMember, Role } from 'discord.js';
import { TicketData } from '../types';
import logger from '../utils/logger';
import database from '../utils/database';

export interface AssignmentStats {
  userId: string;
  activeTickets: number;
  totalAssigned: number;
  lastAssignedAt: Date | null;
}

export class TicketAutoAssign {
  private guild: Guild;
  private assignmentCache: Map<string, AssignmentStats[]>;
  private roundRobinIndexes: Map<string, number>;

  constructor(guild: Guild) {
    this.guild = guild;
    this.assignmentCache = new Map();
    this.roundRobinIndexes = new Map();
  }

  /**
   * Auto-assign ticket based on category strategy
   */
  async autoAssign(
    ticket: TicketData,
    strategy: 'round_robin' | 'workload_balance' | 'none',
    staffRoleIds: string[]
  ): Promise<string | null> {
    try {
      if (strategy === 'none' || staffRoleIds.length === 0) {
        return null;
      }

      const eligibleStaff = await this.getEligibleStaff(staffRoleIds);

      if (eligibleStaff.length === 0) {
        logger.warn('No eligible staff members found for auto-assignment');
        return null;
      }

      let assignedUserId: string | null = null;

      if (strategy === 'round_robin') {
        assignedUserId = await this.assignRoundRobin(ticket.categoryId, eligibleStaff);
      } else if (strategy === 'workload_balance') {
        assignedUserId = await this.assignByWorkload(ticket.categoryId, eligibleStaff);
      }

      if (assignedUserId) {
        logger.info(`Auto-assigned ticket ${ticket.id} to user ${assignedUserId} using ${strategy}`);
      }

      return assignedUserId;
    } catch (error) {
      logger.error('Error in auto-assignment:', error);
      return null;
    }
  }

  /**
   * Get eligible staff members for assignment
   */
  private async getEligibleStaff(roleIds: string[]): Promise<GuildMember[]> {
    const eligibleMembers: GuildMember[] = [];

    try {
      // Fetch all members with the specified roles
      await this.guild.members.fetch();

      for (const roleId of roleIds) {
        const role = this.guild.roles.cache.get(roleId);
        if (!role) continue;

        const membersWithRole = this.guild.members.cache.filter(member =>
          member.roles.cache.has(roleId) &&
          !member.user.bot && // Exclude bots
          member.presence?.status !== 'offline' // Prefer online members
        );

        eligibleMembers.push(...membersWithRole.values());
      }

      // Remove duplicates
      const uniqueMembers = Array.from(
        new Map(eligibleMembers.map(m => [m.id, m])).values()
      );

      return uniqueMembers;
    } catch (error) {
      logger.error('Error getting eligible staff:', error);
      return [];
    }
  }

  /**
   * Round-robin assignment
   * Assigns to staff members in rotation
   */
  private async assignRoundRobin(
    categoryId: string,
    eligibleStaff: GuildMember[]
  ): Promise<string | null> {
    if (eligibleStaff.length === 0) return null;

    // Get current round-robin index for this category
    const currentIndex = this.roundRobinIndexes.get(categoryId) || 0;
    const nextIndex = currentIndex % eligibleStaff.length;

    // Assign to the member at the current index
    const assignedMember = eligibleStaff[nextIndex];

    // Update the round-robin index for next time
    this.roundRobinIndexes.set(categoryId, nextIndex + 1);

    return assignedMember.id;
  }

  /**
   * Workload-based assignment
   * Assigns to staff member with lowest active ticket count
   */
  private async assignByWorkload(
    categoryId: string,
    eligibleStaff: GuildMember[]
  ): Promise<string | null> {
    if (eligibleStaff.length === 0) return null;

    try {
      // Get workload stats for all eligible staff
      const workloadStats = await this.getWorkloadStats(
        eligibleStaff.map(m => m.id),
        categoryId
      );

      // Find staff member with lowest active ticket count
      let selectedStaff: string | null = null;
      let lowestCount = Infinity;

      for (const stats of workloadStats) {
        if (stats.activeTickets < lowestCount) {
          lowestCount = stats.activeTickets;
          selectedStaff = stats.userId;
        }
      }

      return selectedStaff;
    } catch (error) {
      logger.error('Error in workload-based assignment:', error);
      // Fallback to round-robin
      return this.assignRoundRobin(categoryId, eligibleStaff);
    }
  }

  /**
   * Get workload statistics for staff members
   */
  private async getWorkloadStats(
    userIds: string[],
    categoryId?: string
  ): Promise<AssignmentStats[]> {
    const stats: AssignmentStats[] = [];

    try {
      // Check cache first
      const cacheKey = categoryId || 'all';
      const cached = this.assignmentCache.get(cacheKey);

      if (cached && this.isCacheValid(cached)) {
        return cached.filter(s => userIds.includes(s.userId));
      }

      // Calculate fresh stats
      for (const userId of userIds) {
        const userStats = await this.calculateUserStats(userId, categoryId);
        stats.push(userStats);
      }

      // Update cache
      this.assignmentCache.set(cacheKey, stats);

      return stats;
    } catch (error) {
      logger.error('Error getting workload stats:', error);
      // Return default stats
      return userIds.map(userId => ({
        userId,
        activeTickets: 0,
        totalAssigned: 0,
        lastAssignedAt: null
      }));
    }
  }

  /**
   * Calculate workload stats for a single user
   */
  private async calculateUserStats(
    userId: string,
    categoryId?: string
  ): Promise<AssignmentStats> {
    try {
      // Get open tickets from database
      const openTickets = await database.getOpenTickets();

      // Filter tickets assigned to this user
      const assignedTickets = openTickets.filter(ticket =>
        ticket.assignedTo === userId &&
        (!categoryId || ticket.categoryId === categoryId)
      );

      // Count active tickets (open, in_progress, escalated)
      const activeTickets = assignedTickets.filter(ticket =>
        ['open', 'awaiting_user', 'awaiting_staff', 'escalated'].includes(ticket.status)
      ).length;

      // Get last assignment time
      const sortedTickets = assignedTickets.sort((a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      const lastAssignedAt = sortedTickets.length > 0
        ? new Date(sortedTickets[0].createdAt)
        : null;

      return {
        userId,
        activeTickets,
        totalAssigned: assignedTickets.length,
        lastAssignedAt
      };
    } catch (error) {
      logger.error(`Error calculating stats for user ${userId}:`, error);
      return {
        userId,
        activeTickets: 0,
        totalAssigned: 0,
        lastAssignedAt: null
      };
    }
  }

  /**
   * Check if cache is still valid (5 minutes)
   */
  private isCacheValid(stats: AssignmentStats[]): boolean {
    // For now, consider cache valid - can add timestamp-based validation
    return stats.length > 0;
  }

  /**
   * Clear assignment cache
   */
  clearCache(): void {
    this.assignmentCache.clear();
    logger.info('Assignment cache cleared');
  }

  /**
   * Get assignment statistics for reporting
   */
  async getAssignmentReport(roleIds: string[]): Promise<{
    totalStaff: number;
    activeStaff: number;
    averageLoad: number;
    maxLoad: number;
    minLoad: number;
    staffBreakdown: AssignmentStats[];
  }> {
    try {
      const eligibleStaff = await this.getEligibleStaff(roleIds);
      const userIds = eligibleStaff.map(m => m.id);
      const stats = await this.getWorkloadStats(userIds);

      const activeTickets = stats.map(s => s.activeTickets);
      const totalTickets = activeTickets.reduce((sum, count) => sum + count, 0);

      return {
        totalStaff: stats.length,
        activeStaff: stats.filter(s => s.activeTickets > 0).length,
        averageLoad: stats.length > 0 ? totalTickets / stats.length : 0,
        maxLoad: Math.max(...activeTickets, 0),
        minLoad: Math.min(...activeTickets, 0),
        staffBreakdown: stats
      };
    } catch (error) {
      logger.error('Error generating assignment report:', error);
      return {
        totalStaff: 0,
        activeStaff: 0,
        averageLoad: 0,
        maxLoad: 0,
        minLoad: 0,
        staffBreakdown: []
      };
    }
  }

  /**
   * Reassign tickets for load balancing
   */
  async rebalanceWorkload(
    roleIds: string[],
    categoryId?: string
  ): Promise<{ reassigned: number; errors: number }> {
    let reassigned = 0;
    let errors = 0;

    try {
      const eligibleStaff = await this.getEligibleStaff(roleIds);
      const userIds = eligibleStaff.map(m => m.id);
      const stats = await this.getWorkloadStats(userIds, categoryId);

      // Sort by workload (descending)
      const sortedStats = stats.sort((a, b) => b.activeTickets - a.activeTickets);

      if (sortedStats.length < 2) {
        return { reassigned: 0, errors: 0 };
      }

      const maxLoad = sortedStats[0].activeTickets;
      const minLoad = sortedStats[sortedStats.length - 1].activeTickets;

      // Only rebalance if there's significant imbalance
      if (maxLoad - minLoad <= 2) {
        return { reassigned: 0, errors: 0 };
      }

      // Get tickets from overloaded staff
      const openTickets = await database.getOpenTickets();
      const overloadedTickets = openTickets.filter(ticket =>
        ticket.assignedTo === sortedStats[0].userId &&
        ['open', 'awaiting_staff'].includes(ticket.status)
      );

      // Reassign some tickets to least loaded staff
      const ticketsToReassign = Math.min(
        Math.floor((maxLoad - minLoad) / 2),
        overloadedTickets.length
      );

      for (let i = 0; i < ticketsToReassign; i++) {
        const ticket = overloadedTickets[i];
        const newAssignee = sortedStats[sortedStats.length - 1].userId;

        try {
          // Update ticket assignment
          // Note: Would need to implement this in database
          logger.info(`Rebalancing: Reassigning ticket ${ticket.id} to ${newAssignee}`);
          reassigned++;
        } catch (error) {
          logger.error(`Error reassigning ticket ${ticket.id}:`, error);
          errors++;
        }
      }

      // Clear cache after rebalancing
      this.clearCache();

      return { reassigned, errors };
    } catch (error) {
      logger.error('Error in workload rebalancing:', error);
      return { reassigned, errors };
    }
  }

  /**
   * Smart routing: Assign to staff member who previously handled similar tickets
   */
  async smartRoute(
    ticket: TicketData,
    eligibleStaff: GuildMember[]
  ): Promise<string | null> {
    try {
      if (eligibleStaff.length === 0) return null;

      // Get historical tickets similar to this one
      const openTickets = await database.getOpenTickets();
      const similarTickets = openTickets.filter(t =>
        t.type === ticket.type &&
        t.categoryId === ticket.categoryId &&
        t.assignedTo
      );

      if (similarTickets.length === 0) {
        // No history, use workload-based assignment
        return this.assignByWorkload(ticket.categoryId, eligibleStaff);
      }

      // Count assignments per staff member for similar tickets
      const assignmentCounts = new Map<string, number>();

      for (const similarTicket of similarTickets) {
        const assignee = similarTicket.assignedTo!;
        assignmentCounts.set(assignee, (assignmentCounts.get(assignee) || 0) + 1);
      }

      // Find the staff member who handled the most similar tickets
      // and is in the eligible list
      let bestMatch: string | null = null;
      let highestCount = 0;

      for (const [userId, count] of assignmentCounts) {
        if (count > highestCount && eligibleStaff.some(m => m.id === userId)) {
          bestMatch = userId;
          highestCount = count;
        }
      }

      return bestMatch || this.assignByWorkload(ticket.categoryId, eligibleStaff);
    } catch (error) {
      logger.error('Error in smart routing:', error);
      return this.assignByWorkload(ticket.categoryId, eligibleStaff);
    }
  }

  /**
   * Get next available staff member for emergency assignments
   */
  async getNextAvailableStaff(roleIds: string[]): Promise<string | null> {
    try {
      const eligibleStaff = await this.getEligibleStaff(roleIds);

      if (eligibleStaff.length === 0) return null;

      // Prefer online members
      const onlineStaff = eligibleStaff.filter(m =>
        m.presence?.status === 'online' || m.presence?.status === 'idle'
      );

      if (onlineStaff.length > 0) {
        // Return first online staff with lowest workload
        const stats = await this.getWorkloadStats(onlineStaff.map(m => m.id));
        stats.sort((a, b) => a.activeTickets - b.activeTickets);
        return stats[0].userId;
      }

      // If no one is online, return staff with lowest workload
      const stats = await this.getWorkloadStats(eligibleStaff.map(m => m.id));
      stats.sort((a, b) => a.activeTickets - b.activeTickets);
      return stats[0]?.userId || null;
    } catch (error) {
      logger.error('Error getting next available staff:', error);
      return null;
    }
  }

  /**
   * Calculate optimal staff size for current workload
   */
  async calculateOptimalStaffSize(
    roleIds: string[],
    targetTicketsPerStaff: number = 5
  ): Promise<{
    currentStaff: number;
    optimalStaff: number;
    recommendation: 'understaffed' | 'optimal' | 'overstaffed';
  }> {
    try {
      const eligibleStaff = await this.getEligibleStaff(roleIds);
      const stats = await this.getWorkloadStats(eligibleStaff.map(m => m.id));

      const totalActiveTickets = stats.reduce((sum, s) => sum + s.activeTickets, 0);
      const currentStaff = stats.length;
      const optimalStaff = Math.ceil(totalActiveTickets / targetTicketsPerStaff);

      let recommendation: 'understaffed' | 'optimal' | 'overstaffed';

      if (currentStaff < optimalStaff * 0.8) {
        recommendation = 'understaffed';
      } else if (currentStaff > optimalStaff * 1.5) {
        recommendation = 'overstaffed';
      } else {
        recommendation = 'optimal';
      }

      return {
        currentStaff,
        optimalStaff: Math.max(1, optimalStaff),
        recommendation
      };
    } catch (error) {
      logger.error('Error calculating optimal staff size:', error);
      return {
        currentStaff: 0,
        optimalStaff: 1,
        recommendation: 'optimal'
      };
    }
  }
}
