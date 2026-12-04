import type { NextRequest } from "next/server";
import { ApiError, buildTaskPayload, meshyFetch, type GenerateInput } from "@/lib/meshy";
import { createDemoTask, demoEnabled } from "@/lib/demo";

const AI_MODELS = new Set([
  "latest",
  "meshy-7.1",
  "meshy-6",
  "meshy-6-lite",
  "meshy-t2.5",
  "meshy-t2",
]);
const TEXTURE_MODELS = new Set(["meshy-7", "meshy-6-lite", "meshy-n1"]);

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      return Response.json({ error: "Décrivez le modèle à générer." }, { status: 400 });
    }
    if (prompt.length > 800) {
      return Response.json({ error: "Le prompt ne doit pas dépasser 800 caractères." }, { status: 400 });
    }

    const aiModel = typeof body.aiModel === "string" && AI_MODELS.has(body.aiModel) ? body.aiModel : "latest";
    const textureModel =
      typeof body.textureModel === "string" && TEXTURE_MODELS.has(body.textureModel)
        ? body.textureModel
        : "meshy-7";

    const rawPolycount = Number(body.targetPolycount);
    const targetPolycount =
      Number.isFinite(rawPolycount) && rawPolycount > 0 ? Math.floor(rawPolycount) : undefined;
    if (targetPolycount !== undefined && (targetPolycount < 100 || targetPolycount > 300000)) {
      return Response.json(
        { error: "Le nombre de polygones doit être entre 100 et 300 000." },
        { status: 400 },
      );
    }

    const texturePrompt = typeof body.texturePrompt === "string" ? body.texturePrompt.trim() : "";

    const input: GenerateInput = {
      prompt,
      aiModel,
      textureModel,
      enablePbr: body.enablePbr === true,
      topology: body.topology === "quad" ? "quad" : "triangle",
      targetPolycount,
      texturePrompt: texturePrompt || undefined,
    };

    if (demoEnabled()) {
      const demoTask = createDemoTask(prompt);
      return Response.json({ id: demoTask.id, status: "PENDING" }, { status: 202 });
    }

    const task = await meshyFetch<{ id: string; status: string }>("/text-to-3d", {
      method: "POST",
      body: JSON.stringify(buildTaskPayload(input)),
    });

    return Response.json({ id: task.id, status: task.status }, { status: 202 });
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Erreur inattendue lors de la création de la tâche." }, { status: 500 });
  }
}
