import React from 'react';
import { Bell, Check } from 'lucide-react';
import { markNotificationRead } from '../services/foodBridgeService';
import { NotificationRecord } from '../types';

interface Props {
  notifications: NotificationRecord[];
}

export const NotificationsPanel: React.FC<Props> = ({ notifications }) => {
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-emerald-700" />
          <h3 className="text-sm font-semibold text-slate-900">Smart Notifications</h3>
        </div>
        <span className="text-xs text-slate-500 font-mono-num tabular-nums">
          {unreadCount} unread
        </span>
      </div>

      {notifications.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500">
          No notifications yet. Smart alerts appear when AI matches donations, NGOs request pickups, or badges unlock.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
          {notifications.map((n) => (
            <div
              key={n.notificationId}
              className={`px-5 py-3.5 flex items-start justify-between gap-4 ${
                n.read ? 'bg-white' : 'bg-emerald-50/50'
              }`}
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{n.message}</p>
              </div>
              {!n.read && (
                <button
                  type="button"
                  onClick={() => void markNotificationRead(n.notificationId)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-900 px-2.5 py-1 border border-emerald-200 rounded-lg bg-white shrink-0 whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
