"use client";

import { useI18n } from "../../providers";
import { usePlatformStats } from "@/hooks/usePlatformStats";

function UserGroupIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function AcademicCapIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c3 3 9 3 12 0v-5" />
    </svg>
  );
}

export function Stats() {
  const { t } = useI18n();
  const { stats: platformStats, error } = usePlatformStats();

  const stats = [
    {
      value: platformStats?.registeredAccounts.toLocaleString() ?? "—",
      label: t("home.stats.1.label"),
      icon: UserGroupIcon,
      color: "text-[var(--accent)]",
    },
    {
      value: platformStats?.verifiedTutors.toLocaleString() ?? "—",
      label: t("home.stats.2.label"),
      icon: AcademicCapIcon,
      color: "text-blue-500",
    },
  ];

  return (
    <section className="section-shell space-y-6 relative">
      <div className="grid gap-6 md:grid-cols-2">
        {stats.map((stat, index) => (
          <div
            key={stat.label}
            className="surface-panel p-8 card-hover animate-slide-up relative overflow-hidden"
            style={{ animationDelay: `${index * 100}ms` }}
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-[var(--accent)]/5 to-transparent rounded-full blur-2xl" />
            <div className="flex items-start justify-between mb-4 relative">
              <div className={`p-3.5 rounded-xl bg-gradient-to-br from-[var(--accent)]/10 to-[var(--accent)]/5 ${stat.color}`}>
                <stat.icon />
              </div>
            </div>
            <p className="text-4xl font-bold tracking-tight text-[var(--foreground)] bg-gradient-to-r from-[var(--foreground)] to-[var(--foreground)]/80 bg-clip-text text-transparent">
              {stat.value}
            </p>
            <p className="mt-3 text-sm ui-muted font-medium">{stat.label}</p>
          </div>
        ))}
      </div>
      {error && (
        <p className="text-sm text-rose-600" role="status">
          {t("home.stats.unavailable")}
        </p>
      )}
    </section>
  );
}
