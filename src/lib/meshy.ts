const MESHY_API_BASE = "https://api.meshy.ai/openapi/v2";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function requireApiKey(): string {
  const key = process.env.MESHY_API_KEY;
  if (!key) {
    throw new ApiError(
      "La clé API Meshy n'est pas configurée. Créez un fichier .env.local avec MESHY_API_KEY=votre-clé (voir README).",
      500,
    );
  }
  return key;
}

export async function meshyFetch<T = unknown>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const apiKey = requireApiKey();

  let response: Response;
  try {
    response = await fetch(`${MESHY_API_BASE}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError("Impossible de joindre l'API Meshy.", 502);
  }

  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = (await response.json()) as { message?: string };
      if (body?.message) detail = body.message;
    } catch {
      // keep statusText
    }
    throw new ApiError(`Erreur Meshy (${response.status}) : ${detail}`, response.status);
  }

  return (await response.json()) as T;
}

export type GenerateInput = {
  prompt: string;
  aiModel: string;
  textureModel: string;
  enablePbr: boolean;
  topology: "triangle" | "quad";
  targetPolycount?: number;
  texturePrompt?: string;
};

const SMART_TOPOLOGY_MODELS = new Set(["meshy-t2", "meshy-t2.5", "meshy-smart-topology-latest"]);
const TARGET_FORMATS = ["glb", "obj", "fbx", "stl", "usdz"] as const;

export function buildTaskPayload(input: GenerateInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    prompt: input.prompt,
    ai_model: input.aiModel,
    should_texture: true,
    texture_model: input.textureModel,
    enable_pbr: input.enablePbr,
    target_formats: TARGET_FORMATS,
  };

  if (!SMART_TOPOLOGY_MODELS.has(input.aiModel)) {
    payload.topology = input.topology;
  }

  if (input.targetPolycount !== undefined) {
    payload.target_polycount = input.targetPolycount;
  }

  if (input.texturePrompt) {
    payload.texture_prompt = input.texturePrompt;
  }

  return payload;
}

export type MeshyTask = {
  id: string;
  status: "PENDING" | "IN_PROGRESS" | "SUCCEEDED" | "FAILED";
  progress: number;
  consumed_credits?: number;
  task_error?: { message?: string } | null;
  input?: { prompt?: string };
  output?: {
    model_urls?: Record<string, string>;
    thumbnail_url?: string;
  } | null;
};
