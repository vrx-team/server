import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';

export interface PlayTimeStats {
  totalSeconds: number;
  totalSessions: number;
  averageSessionSeconds: number;
  todaySeconds: number;
  weekSeconds: number;
  monthSeconds: number;
}

export interface InstanceActivityStats {
  worldId: string;
  worldName?: string;
  visitCount: number;
  totalTimeSeconds: number;
  averageTimeSeconds: number;
  lastVisit: Date;
}

export interface FriendActivityStats {
  userId: string;
  displayName?: string;
  timeTogetherSeconds: number;
  encounterCount: number;
  lastSeen: Date;
}

/**
 * VRChat Statistics Manager
 * Calculates play time, instance activity, friend activity stats
 * Based on VRCX Charts features
 */
export class VRChatStatisticsManager {
  private logger = Logger.getInstance();

  constructor(private storage: StorageManager) {}

  /**
   * Get total play time statistics
   */
  public async getPlayTimeStats(): Promise<PlayTimeStats> {
    const sessions = await this.storage.get('sessions', { game: 'vrchat' });

    const totalSessions = (sessions as any[]).length;
    const totalSeconds = (sessions as any[]).reduce((sum, s) => sum + (s.duration_seconds || 0), 0);

    // Today's play time
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todaySessions = (sessions as any[]).filter((s) => new Date(s.joined_at) >= today);
    const todaySeconds = todaySessions.reduce((sum, s) => sum + (s.duration_seconds || 0), 0);

    // This week's play time
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekSessions = (sessions as any[]).filter((s) => new Date(s.joined_at) >= weekAgo);
    const weekSeconds = weekSessions.reduce((sum, s) => sum + (s.duration_seconds || 0), 0);

    // This month's play time
    const monthAgo = new Date();
    monthAgo.setMonth(monthAgo.getMonth() - 1);
    const monthSessions = (sessions as any[]).filter((s) => new Date(s.joined_at) >= monthAgo);
    const monthSeconds = monthSessions.reduce((sum, s) => sum + (s.duration_seconds || 0), 0);

    return {
      totalSeconds,
      totalSessions,
      averageSessionSeconds: totalSessions > 0 ? Math.floor(totalSeconds / totalSessions) : 0,
      todaySeconds,
      weekSeconds,
      monthSeconds,
    };
  }

  /**
   * Get instance activity statistics
   */
  public async getInstanceActivityStats(limit = 50): Promise<InstanceActivityStats[]> {
    const sessions = await this.storage.get('sessions', { game: 'vrchat' });

    // Group by world ID
    const worldStats = new Map<string, { visits: any[]; totalTime: number }>();

    for (const session of sessions as any[]) {
      if (!session.world_id) continue;

      if (!worldStats.has(session.world_id)) {
        worldStats.set(session.world_id, { visits: [], totalTime: 0 });
      }

      const stats = worldStats.get(session.world_id)!;
      stats.visits.push(session);
      stats.totalTime += session.duration_seconds || 0;
    }

    // Convert to array and sort by total time
    const results: InstanceActivityStats[] = [];

    for (const [worldId, stats] of worldStats) {
      const lastVisit = stats.visits.reduce((latest, s) => {
        const joined = new Date(s.joined_at);
        return joined > latest ? joined : latest;
      }, new Date(0));

      results.push({
        worldId,
        visitCount: stats.visits.length,
        totalTimeSeconds: stats.totalTime,
        averageTimeSeconds: Math.floor(stats.totalTime / stats.visits.length),
        lastVisit,
      });
    }

    // Sort by total time descending
    results.sort((a, b) => b.totalTimeSeconds - a.totalTimeSeconds);

    return results.slice(0, limit);
  }

  /**
   * Get friend activity statistics
   */
  public async getFriendActivityStats(currentUserId: string, limit = 50): Promise<FriendActivityStats[]> {
    // Get all game logs where friends joined/left
    const logs = await this.storage.get('game_logs', { game: 'vrchat' });

    const friendTime = new Map<string, { username: string; encounters: Date[]; totalTime: number }>();

    // Track friend encounters (simplified - would need more complex logic to track actual time together)
    for (const log of logs as any[]) {
      const data = log.data ? JSON.parse(log.data) : {};
      
      if (log.event_type === 'player_joined' && data.username) {
        if (!friendTime.has(data.username)) {
          friendTime.set(data.username, { username: data.username, encounters: [], totalTime: 0 });
        }
        friendTime.get(data.username)!.encounters.push(new Date(log.timestamp));
      }
    }

    const results: FriendActivityStats[] = [];

    for (const [userId, data] of friendTime) {
      if (data.encounters.length === 0) continue;

      results.push({
        userId,
        displayName: data.username,
        timeTogetherSeconds: data.totalTime,
        encounterCount: data.encounters.length,
        lastSeen: data.encounters[data.encounters.length - 1],
      });
    }

    // Sort by encounter count
    results.sort((a, b) => b.encounterCount - a.encounterCount);

    return results.slice(0, limit);
  }

  /**
   * Get daily activity chart data
   */
  public async getDailyActivity(days = 30): Promise<Array<{ date: string; seconds: number; sessions: number }>> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const sessions = await this.storage.get('sessions', { game: 'vrchat' });

    const dailyStats = new Map<string, { seconds: number; sessions: number }>();

    for (const session of sessions as any[]) {
      const joinedAt = new Date(session.joined_at);
      if (joinedAt < startDate) continue;

      const dateKey = joinedAt.toISOString().split('T')[0];

      if (!dailyStats.has(dateKey)) {
        dailyStats.set(dateKey, { seconds: 0, sessions: 0 });
      }

      const stats = dailyStats.get(dateKey)!;
      stats.seconds += session.duration_seconds || 0;
      stats.sessions += 1;
    }

    const results: Array<{ date: string; seconds: number; sessions: number }> = [];

    for (const [date, stats] of dailyStats) {
      results.push({
        date,
        seconds: stats.seconds,
        sessions: stats.sessions,
      });
    }

    // Sort by date
    results.sort((a, b) => a.date.localeCompare(b.date));

    return results;
  }
}
