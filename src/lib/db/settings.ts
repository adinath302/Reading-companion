import "server-only";

import { prisma } from "@/lib/db/prisma";
import type { ExplanationLevel, SupportedLanguage } from "@/types/domain";

export interface UserSettingsData {
  preferredLanguage: SupportedLanguage;
  explanationLevel: ExplanationLevel;
  ttsVoice: string;
  ttsSpeed: number;
  autoPlayAnswers: boolean;
}

/**
 * Get or create user settings.
 */
export async function getOrCreateSettings(
  userId: string,
): Promise<UserSettingsData> {
  const existing = await prisma.userSettings.findUnique({
    where: { userId },
  });

  if (existing) {
    return {
      preferredLanguage: existing.preferredLanguage as SupportedLanguage,
      explanationLevel: existing.explanationLevel as ExplanationLevel,
      ttsVoice: existing.ttsVoice,
      ttsSpeed: existing.ttsSpeed,
      autoPlayAnswers: existing.autoPlayAnswers,
    };
  }

  const created = await prisma.userSettings.create({
    data: { userId },
  });

  return {
    preferredLanguage: created.preferredLanguage as SupportedLanguage,
    explanationLevel: created.explanationLevel as ExplanationLevel,
    ttsVoice: created.ttsVoice,
    ttsSpeed: created.ttsSpeed,
    autoPlayAnswers: created.autoPlayAnswers,
  };
}

/**
 * Update user settings.
 */
export async function updateSettings(
  userId: string,
  data: Partial<UserSettingsData>,
): Promise<UserSettingsData> {
  const updated = await prisma.userSettings.upsert({
    where: { userId },
    update: {
      ...(data.preferredLanguage && { preferredLanguage: data.preferredLanguage }),
      ...(data.explanationLevel && { explanationLevel: data.explanationLevel }),
      ...(data.ttsVoice && { ttsVoice: data.ttsVoice }),
      ...(data.ttsSpeed !== undefined && { ttsSpeed: data.ttsSpeed }),
      ...(data.autoPlayAnswers !== undefined && { autoPlayAnswers: data.autoPlayAnswers }),
    },
    create: {
      userId,
      preferredLanguage: data.preferredLanguage ?? "en",
      explanationLevel: data.explanationLevel ?? "simple",
      ttsVoice: data.ttsVoice ?? "alloy",
      ttsSpeed: data.ttsSpeed ?? 1.0,
      autoPlayAnswers: data.autoPlayAnswers ?? true,
    },
  });

  return {
    preferredLanguage: updated.preferredLanguage as SupportedLanguage,
    explanationLevel: updated.explanationLevel as ExplanationLevel,
    ttsVoice: updated.ttsVoice,
    ttsSpeed: updated.ttsSpeed,
    autoPlayAnswers: updated.autoPlayAnswers,
  };
}
