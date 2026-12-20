"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

interface PlatformStats {
  verifiedTutors: number;
  registeredAccounts: number;
}

interface PlatformStatsState {
  stats: PlatformStats | null;
  error: boolean;
}

export function usePlatformStats(): PlatformStatsState {
  const [state, setState] = useState<PlatformStatsState>({
    stats: null,
    error: false,
  });

  useEffect(() => {
    let isMounted = true;

    const loadStats = async () => {
      try {
        const supabase = createClient();
        const [tutorResult, accountResult] = await Promise.all([
          supabase
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("role", "TUTOR")
            .eq("is_verified", true),
          supabase
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .in("role", ["STUDENT", "PARENT"]),
        ]);

        if (tutorResult.error) throw tutorResult.error;
        if (accountResult.error) throw accountResult.error;

        if (isMounted) {
          setState({
            stats: {
              verifiedTutors: tutorResult.count ?? 0,
              registeredAccounts: accountResult.count ?? 0,
            },
            error: false,
          });
        }
      } catch (error) {
        console.error("Failed to load platform statistics:", error);
        if (isMounted) {
          setState({ stats: null, error: true });
        }
      }
    };

    void loadStats();
    return () => {
      isMounted = false;
    };
  }, []);

  return state;
}
