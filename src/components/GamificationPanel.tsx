import React from 'react';
import { motion } from 'motion/react';
import { Award, Flame, ShieldCheck, Trophy } from 'lucide-react';
import { BADGE_DEFINITIONS, BadgeKey, BadgeRecord, RewardRecord, StreakRecord } from '../types';

interface Props {
  reward: RewardRecord | null;
  streak: StreakRecord | null;
  badges: BadgeRecord[];
  leaderboardRank: number | null;
}

const BADGE_ORDER: BadgeKey[] = ['first_donation', 'hunger_fighter', 'food_hero', 'points_1000'];

export const GamificationPanel: React.FC<Props> = ({
  reward,
  streak,
  badges,
  leaderboardRank,
}) => {
  const totalMeals = reward?.totalVerifiedMeals ?? 0;
  const points = reward?.points ?? 0;
  const currentStreak = streak?.currentStreak ?? 0;
  const longestStreak = streak?.longestStreak ?? 0;
  const activeDatesSet = new Set(streak?.activeDates ?? []);
  const unlockedKeys = new Set(badges.map((b) => b.badgeKey));

  // Build 42-day (6 weeks) visual streak calendar in IST
  const calendarDays: { dateStr: string; label: string; active: boolean }[] = [];
  const istNowMs = Date.now() + 5.5 * 60 * 60 * 1000;
  for (let i = 41; i >= 0; i--) {
    const d = new Date(istNowMs - i * 24 * 60 * 60 * 1000);
    const dateStr = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    calendarDays.push({ dateStr, label, active: activeDatesSet.has(dateStr) });
  }

  const milestones = [
    { key: 'm_5', label: '5 Meals Milestone', targetMeals: 5, rewardPts: 50 },
    { key: 'm_20', label: '20 Meals Milestone', targetMeals: 20, rewardPts: 200 },
    { key: 'm_50', label: '50 Meals Milestone', targetMeals: 50, rewardPts: 500 },
    { key: 'm_100', label: '100 Meals Milestone', targetMeals: 100, rewardPts: 500 },
  ];

  const awardedSet = new Set(reward?.awardedMilestones ?? []);

  return (
    <div className="space-y-6">
      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Reward Points</span>
            <Trophy className="w-4 h-4 text-orange-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
            {points.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Verified completed donations only
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Current Streak</span>
            <Flame className="w-4 h-4 text-orange-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
            {currentStreak} {currentStreak === 1 ? 'Day' : 'Days'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Longest streak: {longestStreak} {longestStreak === 1 ? 'day' : 'days'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Verified Meals</span>
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
            {totalMeals.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Across {reward?.totalCompletedDonations ?? 0} completed rescues
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Vizag Leaderboard</span>
            <Award className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
            {leaderboardRank ? `#${leaderboardRank}` : 'Unranked'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {unlockedKeys.size} of 4 badges unlocked
          </p>
        </div>
      </div>

      {/* Milestone Progress + Streak Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900">
            Cumulative Meal Milestones
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Points are awarded once per cumulative milestone when an NGO marks a donation as Distributed.
          </p>

          <div className="mt-5 space-y-4">
            {milestones.map((m) => {
              const achieved = awardedSet.has(m.key) || totalMeals >= m.targetMeals;
              const pct = Math.min(100, Math.round((totalMeals / m.targetMeals) * 100));
              return (
                <div key={m.key}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-800">
                      {m.label} · +{m.rewardPts} pts
                    </span>
                    <span className="font-mono-num tabular-nums text-slate-600">
                      {achieved ? 'Awarded' : `${Math.min(totalMeals, m.targetMeals)} / ${m.targetMeals} meals`}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        achieved ? 'bg-emerald-600' : 'bg-orange-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                6-Week Donation Streak Calendar
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Donate on consecutive days to grow your streak and build community impact.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs font-medium text-orange-700 font-mono-num tabular-nums">
                {activeDatesSet.size} active day(s)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 mt-5">
            {calendarDays.map((day) => (
              <div
                key={day.dateStr}
                title={`${day.label}: ${day.active ? 'Donation Completed' : 'No completed donation'}`}
                className={`h-9 rounded-lg border flex items-center justify-center text-[11px] font-mono-num tabular-nums transition-colors ${
                  day.active
                    ? 'bg-emerald-600 border-emerald-700 text-white font-semibold'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                {day.dateStr.slice(8)}
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <span>42 days ago</span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-slate-100 border border-slate-200 inline-block" />
                Inactive
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-600 inline-block" />
                Completed Rescue
              </span>
            </div>
            <span>Today</span>
          </div>
        </div>
      </div>

      {/* Badges Showcase */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Achievement Badges
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unverified or cancelled donations never trigger points, streaks, or badges.
            </p>
          </div>
          <img
            src="/src/assets/images/foodbridge_hero_seal_1795933036302.jpg"
            alt="AI powered Food Distributed system for Zero Hunger Social Impact Seal"
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-lg object-cover border border-slate-200"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {BADGE_ORDER.map((key) => {
            const def = BADGE_DEFINITIONS[key];
            const isUnlocked = unlockedKeys.has(key);
            return (
              <motion.div
                key={key}
                initial={{ opacity: 0.9, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.18 }}
                className={`rounded-xl border p-4 transition-colors ${
                  isUnlocked
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-slate-50 border-slate-200 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Award
                    className={`w-6 h-6 ${
                      isUnlocked ? 'text-orange-600' : 'text-slate-400'
                    }`}
                  />
                  <span
                    className={`text-xs font-medium ${
                      isUnlocked ? 'text-emerald-800' : 'text-slate-500'
                    }`}
                  >
                    {isUnlocked ? 'Unlocked' : 'Locked'}
                  </span>
                </div>
                <h4 className="text-sm font-semibold text-slate-900">{def.name}</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{def.description}</p>
                <p className="text-[11px] font-medium text-slate-500 mt-2 pt-2 border-t border-slate-200/70">
                  Target: {def.criterion}
                </p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
