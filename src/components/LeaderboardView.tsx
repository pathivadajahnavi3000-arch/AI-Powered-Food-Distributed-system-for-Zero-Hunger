import React, { useMemo, useState } from 'react';
import { Award, Flame, Trophy } from 'lucide-react';
import { PublicProfile, ROLE_LABELS, UserRole } from '../types';

interface Props {
  profiles: PublicProfile[];
  currentUserId?: string;
}

type LeaderboardFilter = 'all' | 'individual_donor' | 'restaurant' | 'event_organizer';

export const LeaderboardView: React.FC<Props> = ({ profiles, currentUserId }) => {
  const [roleFilter, setRoleFilter] = useState<LeaderboardFilter>('all');

  const donorProfiles = useMemo(() => {
    return profiles
      .filter((p) => p.role !== 'ngo' && p.accountStatus === 'active')
      .filter((p) => (roleFilter === 'all' ? true : p.role === roleFilter))
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        return b.totalMeals - a.totalMeals;
      });
  }, [profiles, roleFilter]);

  const myIndex = currentUserId
    ? donorProfiles.findIndex((p) => p.uid === currentUserId)
    : -1;
  const myProfile = myIndex >= 0 ? donorProfiles[myIndex] : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Visakhapatnam Zero-Hunger Leaderboard
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ranked by verified impact points and total meals distributed across Visakhapatnam
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'all', label: 'All Donors' },
              { id: 'individual_donor', label: 'Individuals' },
              { id: 'restaurant', label: 'Restaurants' },
              { id: 'event_organizer', label: 'Event Organizers' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                roleFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {myProfile && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-6 h-6 text-orange-600 shrink-0" />
            <div>
              <p className="text-xs font-medium text-emerald-800">Your Current Standing</p>
              <p className="text-sm font-bold text-slate-900">
                Rank #{myIndex + 1} · {myProfile.displayName} ({myProfile.locality})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-6 text-sm font-mono-num tabular-nums">
            <div>
              <span className="text-xs text-slate-500 block">Points</span>
              <span className="font-bold text-slate-900">{myProfile.points}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Meals</span>
              <span className="font-bold text-slate-900">{myProfile.totalMeals}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Streak</span>
              <span className="font-bold text-orange-700">{myProfile.currentStreak}d</span>
            </div>
          </div>
        </div>
      )}

      {donorProfiles.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Trophy className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-700">No donor rankings recorded yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Contributors appear here as soon as they join AI powered Food Distributed system for Zero Hunger in Visakhapatnam.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Contributor</th>
                  <th className="py-3 px-4">Category & Area</th>
                  <th className="py-3 px-4 text-right">Meals</th>
                  <th className="py-3 px-4 text-right">Points</th>
                  <th className="py-3 px-4 text-right">Streak</th>
                  <th className="py-3 px-4">Badges</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {donorProfiles.map((p, index) => {
                  const isMe = p.uid === currentUserId;
                  return (
                    <tr
                      key={p.uid}
                      className={`hover:bg-slate-50 transition-colors ${
                        isMe ? 'bg-emerald-50/50' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono-num tabular-nums font-bold text-slate-700">
                        #{index + 1}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {p.displayName}
                        {isMe && (
                          <span className="ml-2 text-xs text-emerald-700 font-semibold">(You)</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <span>{ROLE_LABELS[p.role as UserRole]}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{p.locality}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num tabular-nums font-medium text-slate-800">
                        {p.totalMeals.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num tabular-nums font-bold text-emerald-700">
                        {p.points.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num tabular-nums text-orange-700">
                        <span className="inline-flex items-center gap-1 justify-end">
                          <Flame className="w-3.5 h-3.5" />
                          {p.currentStreak}d
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {p.badges && p.badges.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-slate-700">
                            <Award className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                            {p.badges.join(' · ')}
                          </span>
                        ) : (
                          <span className="text-slate-400">None yet</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
