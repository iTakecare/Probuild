"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Bell, Plus, MessageSquare, Check } from "lucide-react";
import { useNotifications } from "@/lib/hooks/useNotifications";
import { formatRelativeTime } from "@/lib/utils/format";

interface HeaderProps {
  title: string;
  subtitle?: string;
}

export default function Header({ title, subtitle }: HeaderProps) {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [showNotifications, setShowNotifications] = useState(false);

  return (
    <header className="flex items-center justify-between h-16 px-8 border-b border-dashboard-border bg-dashboard-bg/80 backdrop-blur-xl sticky top-0 z-40">
      <div>
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-3">
        {/* Quick Actions */}
        <Link href="/devis/nouveau" className="btn-primary text-xs py-2">
          <Plus className="w-4 h-4" />
          Nouveau devis
        </Link>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="relative p-2.5 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-all"
          >
            <Bell className="w-4 h-4 text-slate-400" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-accent-red rounded-full text-[9px] text-on-accent flex items-center justify-center font-bold">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Dropdown */}
          {showNotifications && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowNotifications(false)} />
              <div className="absolute right-0 top-full mt-2 w-80 glass-card overflow-hidden z-50 shadow-xl shadow-black/20">
                <div className="flex items-center justify-between p-4 border-b border-dashboard-border">
                  <h3 className="text-sm font-semibold text-white">Notifications</h3>
                  {unreadCount > 0 && (
                    <button
                      onClick={() => markAllAsRead()}
                      className="text-xs text-accent-blue hover:text-blue-300 transition-colors"
                    >
                      Tout marquer comme lu
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center">
                      <Bell className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                      <p className="text-sm text-slate-500">Aucune notification</p>
                    </div>
                  ) : (
                    notifications.slice(0, 8).map((notif) => (
                      <div
                        key={notif.id}
                        onClick={() => {
                          if (!notif.is_read) markAsRead(notif.id);
                          setShowNotifications(false);
                        }}
                        className={`p-3 border-b border-dashboard-border hover:bg-dashboard-cardHover cursor-pointer transition-colors ${
                          !notif.is_read ? "bg-accent-blue/5" : ""
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {!notif.is_read && (
                            <div className="w-2 h-2 rounded-full bg-accent-blue mt-1.5 flex-shrink-0" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-white truncate">{notif.title}</p>
                            {notif.message && (
                              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{notif.message}</p>
                            )}
                            <p className="text-[10px] text-slate-600 mt-1">
                              {formatRelativeTime(notif.created_at)}
                            </p>
                          </div>
                          {notif.is_read && <Check className="w-3 h-3 text-slate-600 flex-shrink-0 mt-1" />}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Messages */}
        <Link
          href="/portail"
          className="relative p-2.5 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-all"
        >
          <MessageSquare className="w-4 h-4 text-slate-400" />
        </Link>
      </div>
    </header>
  );
}
