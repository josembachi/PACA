import { createClient } from "@/lib/supabase";
import type { StudentProfile, TutorProfile, TutorProfileInput } from "@/lib/types";

export const profileService = {
  /**
   * Retrieves the complete dual profile of a user.
   */
  async getFullProfile(userId: string) {
    const supabase = createClient();

    const [studentRes, tutorRes] = await Promise.all([
      supabase.from("student_profiles").select("*").eq("user_id", userId).single(),
      supabase.from("tutor_profiles").select("*").eq("user_id", userId).single(),
    ]);

    return {
      student: studentRes.data,
      teacher: tutorRes.data,
    };
  },

  /**
   * Updates the student profile.
   */
  async updateStudentProfile(userId: string, updates: Partial<StudentProfile>) {
    const supabase = createClient();
    
    // Remove userId from updates to prevent modification
    const { userId: _, ...cleanUpdates } = updates;

    const { data, error } = await supabase
      .from("student_profiles")
      .update(cleanUpdates)
      .eq("user_id", userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Updates or creates the teacher profile (Tutor Mode).
   */
  async updateTeacherProfile(userId: string, updates: TutorProfileInput) {
    const supabase = createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!user || user.id !== userId) throw new Error("Cannot update another user's tutor profile");

    const { data, error } = await supabase.rpc("upsert_mobile_tutor_profile", {
      p_bio: updates.bio ?? null,
      p_subjects: updates.subjects ?? [],
      p_languages: updates.languages ?? [],
      p_hourly_rate: updates.hourlyRate ?? null,
      p_location: updates.location ?? null,
    });

    if (error) throw error;
    return data;
  },

  /**
   * Deactivates teacher mode without deleting the tutor profile or its history.
   */
  async deactivateTeacherMode(userId: string) {
    const supabase = createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!user || user.id !== userId) throw new Error("Cannot deactivate another user's tutor profile");

    const { error } = await supabase.rpc("deactivate_mobile_tutor_profile");
    if (error) throw error;
    return { success: true };
  },
};
