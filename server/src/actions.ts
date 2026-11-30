import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { and, eq } from "drizzle-orm";
import * as schema from "./schema";

const progressRow = z.object({
  languageCode: z.string(),
  stage: z.string(),
  lessonIndex: z.number(),
  completedAt: z.string(),
});

const stateResponse = z.object({
  progress: z.array(progressRow),
  favorites: z.array(z.string()),
  enrolled: z.array(z.string()),
});

export const Actions = {
  getState: defineAction({
    description: "Returns the learner's completed lessons, favorite languages, and enrolled languages.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [progress, favs, enr] = await Promise.all([
        db.select().from(schema.lessonProgress),
        db.select().from(schema.favorites),
        db.select().from(schema.enrolled),
      ]);
      return {
        progress: progress.map((r) => ({
          languageCode: r.languageCode,
          stage: r.stage,
          lessonIndex: r.lessonIndex,
          completedAt: r.completedAt.toISOString(),
        })),
        favorites: favs.map((r) => r.languageCode),
        enrolled: enr.map((r) => r.languageCode),
      };
    },
  }),

  toggleLesson: defineAction({
    description: "Marks a lesson complete, or un-marks it if it was already complete.",
    request: z.object({
      languageCode: z.string().min(2).max(4),
      stage: z.string().min(1).max(12),
      lessonIndex: z.number().int().min(0).max(200),
    }),
    response: z.object({ completed: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.lessonProgress)
        .where(
          and(
            eq(schema.lessonProgress.languageCode, args.languageCode),
            eq(schema.lessonProgress.stage, args.stage),
            eq(schema.lessonProgress.lessonIndex, args.lessonIndex),
          ),
        );
      if (existing.length > 0) {
        await db
          .delete(schema.lessonProgress)
          .where(
            and(
              eq(schema.lessonProgress.languageCode, args.languageCode),
              eq(schema.lessonProgress.stage, args.stage),
              eq(schema.lessonProgress.lessonIndex, args.lessonIndex),
            ),
          );
        ctx.invalidateQueries();
        return { completed: false };
      }
      await db.insert(schema.lessonProgress).values({
        languageCode: args.languageCode,
        stage: args.stage,
        lessonIndex: args.lessonIndex,
      });
      await db
        .insert(schema.enrolled)
        .values({ languageCode: args.languageCode })
        .onConflictDoNothing();
      ctx.invalidateQueries();
      return { completed: true };
    },
  }),

  toggleFavorite: defineAction({
    description: "Adds or removes a language from the learner's favorites.",
    request: z.object({ languageCode: z.string().min(2).max(4) }),
    response: z.object({ favorite: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.favorites)
        .where(eq(schema.favorites.languageCode, args.languageCode));
      if (existing.length > 0) {
        await db
          .delete(schema.favorites)
          .where(eq(schema.favorites.languageCode, args.languageCode));
        ctx.invalidateQueries();
        return { favorite: false };
      }
      await db.insert(schema.favorites).values({ languageCode: args.languageCode });
      ctx.invalidateQueries();
      return { favorite: true };
    },
  }),

  enroll: defineAction({
    description: "Enrolls the learner in a language so it appears in My Languages.",
    request: z.object({ languageCode: z.string().min(2).max(4) }),
    response: z.object({ enrolled: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.enrolled)
        .values({ languageCode: args.languageCode })
        .onConflictDoNothing();
      ctx.invalidateQueries();
      return { enrolled: true };
    },
  }),

  resetLanguageProgress: defineAction({
    description: "Deletes all completed lessons for one language so the learner can start over.",
    request: z.object({ languageCode: z.string().min(2).max(4) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.lessonProgress)
        .where(eq(schema.lessonProgress.languageCode, args.languageCode));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
