export type TaskStatus = "PENDING" | "IN_PROGRESS" | "SUCCEEDED" | "FAILED";

export type TaskRecord = {
  id: string;
  prompt: string;
  createdAt: number;
  status: TaskStatus;
  progress: number;
  error: string | null;
  thumbnailUrl: string | null;
  modelUrls: Record<string, string> | null;
};

export const AI_MODELS = [
  { value: "latest", label: "Meshy 7.1 (dernière génération)" },
  { value: "meshy-6", label: "Meshy 6" },
  { value: "meshy-6-lite", label: "Meshy 6 Lite (rapide)" },
  { value: "meshy-t2.5", label: "Meshy T2.5 (topologie intelligente)" },
  { value: "meshy-t2", label: "Meshy T2 (topologie intelligente)" },
] as const;

export const TEXTURE_MODELS = [
  { value: "meshy-7", label: "Meshy 7 — PBR, jusqu'à 8K" },
  { value: "meshy-6-lite", label: "Meshy 6 Lite — 2K" },
] as const;

export const TASK_STORAGE_KEY = "forge3d.tasks.v1";

export function isSmartTopology(aiModel: string): boolean {
  return aiModel.startsWith("meshy-t");
}
