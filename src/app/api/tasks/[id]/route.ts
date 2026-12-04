import type { NextRequest } from "next/server";
import { ApiError, meshyFetch, type MeshyTask } from "@/lib/meshy";
import { getDemoTask, isDemoTaskId } from "@/lib/demo";

const TASK_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/api/tasks/[id]">,
) {
  try {
    const { id } = await ctx.params;
    if (!TASK_ID_PATTERN.test(id)) {
      return Response.json({ error: "Identifiant de tâche invalide." }, { status: 400 });
    }

    if (isDemoTaskId(id)) {
      const demoTask = getDemoTask(id);
      if (!demoTask) {
        return Response.json(
          { error: "Tâche de démo introuvable (le serveur a été redémarré)." },
          { status: 404 },
        );
      }
      return Response.json({
        id: demoTask.id,
        status: demoTask.status,
        progress: demoTask.progress,
        error: null,
        prompt: demoTask.input?.prompt ?? null,
        thumbnailUrl: demoTask.output?.thumbnail_url ?? null,
        modelUrls: demoTask.output?.model_urls ?? null,
        credits: null,
      });
    }

    const task = await meshyFetch<MeshyTask>(`/tasks/${id}`);

    return Response.json({
      id: task.id,
      status: task.status,
      progress: task.progress,
      error: task.status === "FAILED" ? (task.task_error?.message ?? "La génération a échoué.") : null,
      prompt: task.input?.prompt ?? null,
      thumbnailUrl: task.output?.thumbnail_url ?? null,
      modelUrls: task.output?.model_urls ?? null,
      credits: task.consumed_credits ?? null,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Erreur inattendue." }, { status: 500 });
  }
}
