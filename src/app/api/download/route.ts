import type { NextRequest } from "next/server";
import { ApiError, meshyFetch, type MeshyTask } from "@/lib/meshy";
import { getDemoModelGlb, isDemoTaskId } from "@/lib/demo";

const TASK_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const FORMATS = new Set(["glb", "obj", "fbx", "stl", "usdz"]);

export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id") ?? "";
    const format = request.nextUrl.searchParams.get("format") ?? "glb";
    const inline = request.nextUrl.searchParams.get("inline") === "1";

    if (!TASK_ID_PATTERN.test(id)) {
      return Response.json({ error: "Identifiant de tâche invalide." }, { status: 400 });
    }
    if (!FORMATS.has(format)) {
      return Response.json({ error: "Format non pris en charge." }, { status: 400 });
    }

    if (isDemoTaskId(id)) {
      const demoUrl = format === "glb" ? getDemoModelGlb(id) : null;
      if (!demoUrl) {
        return Response.json(
          { error: "En mode démo, seul le format GLB est disponible." },
          { status: 404 },
        );
      }
      const demoFile = await fetch(demoUrl, { cache: "no-store" });
      if (!demoFile.ok || !demoFile.body) {
        return Response.json({ error: "Modèle de démo indisponible." }, { status: 502 });
      }
      return new Response(demoFile.body, {
        headers: {
          "Content-Type": "model/gltf-binary",
          "Content-Disposition": `inline; filename="forge3d-demo.glb"`,
          "Cache-Control": "private, max-age=600",
        },
      });
    }

    const task = await meshyFetch<MeshyTask>(`/tasks/${id}`);
    const url = task.output?.model_urls?.[format];
    if (!url) {
      return Response.json({ error: "Fichier indisponible pour cette tâche." }, { status: 404 });
    }

    const upstream = await fetch(url, { cache: "no-store" });
    if (!upstream.ok || !upstream.body) {
      return Response.json({ error: "Le fichier n'est plus disponible (URL expirée)." }, { status: 502 });
    }

    return new Response(upstream.body, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="forge3d-${id}.${format}"`,
        "Cache-Control": "private, max-age=600",
      },
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Erreur inattendue." }, { status: 500 });
  }
}
