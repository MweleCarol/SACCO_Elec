import { z } from "zod";

// What an administrator may change. Every field is optional: only the ones
// given are changed. The limits keep each setting safe whatever is chosen.
export const settingsChangeSchema = z
  .object({
    // 2 to 5. Never below 2, so opening voting or publishing results always
    // needs at least two people besides the one who asks.
    minimumApprovals: z.coerce
      .number()
      .int()
      .min(2, "At least 2.")
      .max(5, "At most 5.")
      .optional(),
    // 0 turns the reminder off; otherwise 1 to 72 hours before voting closes.
    closingReminderHours: z.coerce
      .number()
      .int()
      .min(0, "0 to 72.")
      .max(72, "0 to 72.")
      .optional(),
    memberAssistantEnabled: z.boolean().optional(),
    staffCopilotEnabled: z.boolean().optional(),
    reason: z
      .string()
      .trim()
      .min(
        10,
        "Explain the reason in at least 10 characters. The approver will see it.",
      )
      .max(500, "Keep the reason under 500 characters."),
  })
  .refine(
    (d) =>
      [
        "minimumApprovals",
        "closingReminderHours",
        "memberAssistantEnabled",
        "staffCopilotEnabled",
      ].some((k) => d[k as keyof typeof d] !== undefined),
    { message: "Change at least one setting.", path: ["minimumApprovals"] },
  );

export type SettingsChangeInput = z.infer<typeof settingsChangeSchema>;
