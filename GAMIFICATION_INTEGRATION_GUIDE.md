# Gamification System - Quick Integration Guide

## 🚀 Quick Start

### 1. Initialize Achievements (Run Once)
```typescript
import { AchievementSystem } from './src/services/achievementSystem';

// On bot startup
await AchievementSystem.initializeAchievements();
```

### 2. Initialize Progression Roles (Per Guild)
```typescript
import { UserProgressionService } from './src/services/userProgressionService';

// When guild becomes available
client.on('guildCreate', async (guild) => {
  await UserProgressionService.initializeProgressionRoles(guild);
});
```

### 3. Hook Up Event Listeners

#### Message Events
```typescript
import { handleMessageForXP } from './src/services/gamificationService';
import { AchievementSystem } from './src/services/achievementSystem';
import { UserProgressionService } from './src/services/userProgressionService';

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  // Award XP and track messages
  await handleMessageForXP(message);

  // Check for new achievements
  const newAchievements = await AchievementSystem.checkAchievements(message.author.id);

  // Notify user of new achievements
  if (newAchievements.length > 0) {
    for (const achievement of newAchievements) {
      // Send achievement notification
      await message.channel.send({
        content: `Congratulations ${message.author}! You unlocked: **${achievement.achievement.name}**!`
      });
    }
  }

  // Update user roles if needed
  const member = message.member;
  if (member) {
    const user = await UserModel.getByDiscordId(message.author.id);
    if (user) {
      const roleUpdate = await UserProgressionService.updateUserRoles(member, user);

      if (roleUpdate.updated && roleUpdate.newRole) {
        await UserProgressionService.notifyRoleProgression(
          member,
          roleUpdate.newRole,
          roleUpdate.oldRole
        );
      }
    }
  }
});
```

#### Voice State Events
```typescript
import { handleVoiceStateUpdate } from './src/services/gamificationService';

client.on('voiceStateUpdate', async (oldState, newState) => {
  await handleVoiceStateUpdate(oldState, newState);
});
```

#### Reaction Events
```typescript
import { GamificationService } from './src/services/gamificationService';

client.on('messageReactionAdd', async (reaction, user) => {
  if (user.bot) return;

  // Award XP to the message author (who received the reaction)
  const message = reaction.message;
  if (message.author && !message.author.bot) {
    await GamificationService.awardReactionXP(message.author.id);
  }
});
```

### 4. Register Commands

Add to your command handler:
```typescript
import * as levelCmd from './commands/gamification/level';
import * as leaderboardCmd from './commands/gamification/leaderboard';
import * as achievementsCmd from './commands/gamification/achievements';
import * as shopCmd from './commands/gamification/shop';
import * as dailyCmd from './commands/gamification/daily';
import * as buyCmd from './commands/gamification/buy';
import * as giveCmd from './commands/gamification/give';

// Register commands
client.commands.set('level', levelCmd);
client.commands.set('leaderboard', leaderboardCmd);
client.commands.set('achievements', achievementsCmd);
client.commands.set('shop', shopCmd);
client.commands.set('daily', dailyCmd);
client.commands.set('buy', buyCmd);
client.commands.set('give', giveCmd);
```

---

## 📋 Essential Functions

### Award XP Manually
```typescript
import { GamificationService } from './src/services/gamificationService';

// Award event XP
await GamificationService.awardEventXP(userId, 'major'); // 'minor' | 'regular' | 'major'

// Award helpful XP
await GamificationService.awardHelpfulXP(userId, 'solution', 100);
```

### Award Custom Achievements
```typescript
import { AchievementSystem } from './src/services/achievementSystem';

// Award special achievement
await AchievementSystem.awardCustomAchievement(userId, 'bug_hunter');
```

### Manage Coins
```typescript
import { VirtualEconomy } from './src/services/virtualEconomy';

// Add coins (with reason)
await VirtualEconomy.addCoins(userId, 500, 'Event winner', { event_id: 'event-123' });

// Deduct coins
await VirtualEconomy.deductCoins(userId, 100, 'Shop purchase', { item_id: 'custom_color' });

// Get balance
const balance = await VirtualEconomy.getBalance(userId);
```

### Check User Progress
```typescript
import { UserProgressionService } from './src/services/userProgressionService';
import { GamificationService } from './src/services/gamificationService';

// Get progression stats
const stats = UserProgressionService.getProgressionStats(user);
console.log(`Current: ${stats.currentRole?.name}`);
console.log(`Next: ${stats.nextRole?.name}`);
console.log(`Progress: ${stats.progress}%`);

// Get level progress
const levelProgress = GamificationService.calculateLevelProgress(user.xp);
console.log(`Level ${levelProgress.currentLevel}`);
console.log(`${levelProgress.progressXP}/${levelProgress.nextLevelXP - levelProgress.currentLevelXP} XP to next level`);
```

---

## 🎮 Common Use Cases

### 1. Solution Marked in Forum
```typescript
// When a solution is marked
const user = await UserModel.getByDiscordId(solutionAuthorId);

// Track solution
await GamificationService.trackSolutionMarked(solutionAuthorId);

// Award XP
await GamificationService.awardHelpfulXP(solutionAuthorId, 'solution');

// Check achievements
await AchievementSystem.checkAchievements(solutionAuthorId);
```

### 2. User Helps with Ticket
```typescript
// When ticket is resolved by user
await GamificationService.awardHelpfulXP(userId, 'ticket');
await GamificationService.trackHelpfulAction(userId);
await AchievementSystem.checkAchievements(userId);
```

### 3. Event Attendance
```typescript
// After event ends
for (const participantId of eventParticipants) {
  await GamificationService.awardEventXP(participantId, 'major');
  await AchievementSystem.checkAchievements(participantId);
}
```

### 4. Special Recognition
```typescript
// Award custom achievement and bonus coins
await AchievementSystem.awardCustomAchievement(userId, 'feature_champion');
await VirtualEconomy.addCoins(userId, 500, 'Outstanding contribution');
```

### 5. Bulk Role Update (Maintenance)
```typescript
// Update all user roles (run periodically or after XP adjustments)
const result = await UserProgressionService.updateAllUserRoles(guild);
console.log(`Updated ${result.updated} users, ${result.errors} errors`);
```

---

## 🔧 Configuration

### Adjust XP Rates
Edit in `src/services/gamificationService.ts`:
```typescript
export const XP_CONFIG = {
  MESSAGE_MIN: 15,        // Min XP per message
  MESSAGE_MAX: 25,        // Max XP per message
  REACTION_RECEIVED: 5,   // XP per reaction
  VOICE_PER_MINUTE: 10,   // XP per minute in voice
  MESSAGE_COOLDOWN: 60,   // Seconds between message XP
};
```

### Adjust Role Thresholds
Edit in `src/services/userProgressionService.ts`:
```typescript
export const PROGRESSION_ROLES: RoleProgression[] = [
  { name: 'New Member', minXP: 0, maxXP: 99, ... },
  { name: 'Active Member', minXP: 100, maxXP: 499, ... },
  // ... edit as needed
];
```

### Add Shop Items
Edit in `src/services/virtualEconomy.ts`:
```typescript
export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'new_item',
    name: 'My New Item',
    description: 'Description',
    price: 300,
    category: 'perks',
    emoji: '✨'
  },
  // ... add more
];
```

---

## 📊 Monitoring & Analytics

### Check System Health
```typescript
// Get economy stats
const economyStats = await TransactionModel.getStats(userId, 30);
console.log('Last 30 days:', economyStats);

// Get achievement completion rates
const completionRate = await UserAchievementModel.getCompletionRate(userId);
console.log(`${completionRate.percentage}% complete`);

// Get role distribution
const distribution = await UserProgressionService.getRoleDistribution();
for (const [role, count] of distribution) {
  console.log(`${role}: ${count} users`);
}
```

### Leaderboard Caching (Optional)
```typescript
// Cache leaderboards every 5 minutes
setInterval(async () => {
  const xpLeaderboard = await GamificationService.getLeaderboard('xp', 100);
  const coinsLeaderboard = await GamificationService.getLeaderboard('coins', 100);

  // Store in Redis or update database
  await LeaderboardModel.upsert({
    leaderboard_type: 'xp',
    period: 'daily',
    period_start: new Date(),
    period_end: new Date(),
    rankings: xpLeaderboard.map(entry => ({
      user_id: entry.user.id,
      username: entry.user.username,
      score: entry.user.xp,
      rank: entry.rank
    }))
  });
}, 5 * 60 * 1000);
```

---

## 🐛 Troubleshooting

### Users Not Gaining XP
1. Check cooldown (60 seconds between message XP)
2. Verify database connection
3. Check user exists in database
4. Verify event listeners are set up

### Achievements Not Unlocking
1. Run `AchievementSystem.initializeAchievements()`
2. Call `checkAchievements()` after XP gains
3. Check achievement requirements match user stats
4. Verify database transactions are committing

### Roles Not Updating
1. Check bot has "Manage Roles" permission
2. Verify bot's role is higher than progression roles
3. Run `initializeProgressionRoles()` for guild
4. Check `updateUserRoles()` is called after XP changes

### Shop Items Not Working
1. Verify user has sufficient balance
2. Check level requirements are met
3. Ensure transaction is committing
4. Check for database errors in logs

---

## 📚 API Reference

### GamificationService
- `awardMessageXP(userId, guildId)` - Award XP for messages
- `awardReactionXP(userId)` - Award XP for reactions
- `awardVoiceXP(userId, minutes)` - Award XP for voice time
- `awardEventXP(userId, importance)` - Award XP for events
- `awardHelpfulXP(userId, type, value?)` - Award XP for helpful actions
- `calculateLevel(xp)` - Get level from XP
- `calculateXPForLevel(level)` - Get XP needed for level
- `calculateLevelProgress(xp)` - Get progress to next level
- `getUserRank(userId)` - Get user's rank
- `getLeaderboard(type, limit)` - Get leaderboard

### AchievementSystem
- `initializeAchievements()` - Initialize achievement database
- `checkAchievements(discordId)` - Check and award achievements
- `getUserAchievements(userId)` - Get user's achievements
- `getAchievementProgress(userId, key)` - Get progress for achievement
- `awardCustomAchievement(userId, key)` - Manually award achievement

### VirtualEconomy
- `getBalance(discordId)` - Get user's coin balance
- `addCoins(discordId, amount, reason, metadata?)` - Add coins
- `deductCoins(discordId, amount, reason, metadata?)` - Remove coins
- `transferCoins(fromId, toId, amount, reason?)` - Transfer coins
- `awardDailyCoins(discordId)` - Award daily reward
- `purchaseItem(discordId, itemId)` - Purchase shop item
- `getTransactionHistory(discordId, limit)` - Get transactions

### UserProgressionService
- `initializeProgressionRoles(guild)` - Create progression roles
- `updateUserRoles(member, user)` - Update user's role
- `updateAllUserRoles(guild)` - Bulk update roles
- `getProgressionStats(user)` - Get progression statistics
- `getRoleForXP(xp)` - Get role for XP amount
- `getNextRole(xp)` - Get next role to unlock
- `hasRolePerk(user, perk)` - Check if user has perk

---

## ✅ Integration Checklist

- [ ] Initialize achievements on bot startup
- [ ] Initialize progression roles per guild
- [ ] Hook up messageCreate event
- [ ] Hook up voiceStateUpdate event
- [ ] Hook up messageReactionAdd event
- [ ] Register all 8 gamification commands
- [ ] Test XP gaining from messages
- [ ] Test level ups and role progression
- [ ] Test daily rewards
- [ ] Test shop purchases
- [ ] Test achievement unlocking
- [ ] Set up leaderboard caching (optional)
- [ ] Configure monitoring/analytics
- [ ] Test moderator commands
- [ ] Document any custom additions

---

## 🎯 Next Steps

1. **Test in Development**: Use a test server to verify all systems work
2. **Adjust Balance**: Fine-tune XP rates and coin economy based on testing
3. **Monitor Launch**: Watch for edge cases in first week
4. **Gather Feedback**: Collect user feedback on gamification features
5. **Iterate**: Add new achievements and shop items based on usage

---

**Need Help?** Check the main completion report (`GAMIFICATION_COMPLETION_REPORT.md`) for detailed information about each component.
