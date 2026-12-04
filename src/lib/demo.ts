import type { MeshyTask } from "./meshy";

type DemoTask = {
  id: string;
  prompt: string;
  createdAt: number;
  modelIndex: number;
};

const DEMO_PENDING_MS = 4_000;
const DEMO_DURATION_MS = 45_000;

const DEMO_MODELS = [
  {
    glb: "https://modelviewer.dev/shared-assets/models/Astronaut.glb",
  },
  {
    glb: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Duck/glTF-Binary/Duck.glb",
  },
  {
    glb: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/BoomBox/glTF-Binary/BoomBox.glb",
  },
];

const tasks = new Map<string, DemoTask>();

export function isDemoTaskId(id: string): boolean {
  return id.startsWith("demo-");
}

export function demoEnabled(): boolean {
  return Boolean(process.env.DEMO_MODE) || !process.env.MESHY_API_KEY;
}

function pickModelIndex(prompt: string): number {
  let hash = 0;
  for (const char of prompt) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return Math.abs(hash) % DEMO_MODELS.length;
}

export function createDemoTask(prompt: string): DemoTask {
  const id = `demo-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const task: DemoTask = {
    id,
    prompt,
    createdAt: Date.now(),
    modelIndex: pickModelIndex(prompt),
  };
  tasks.set(id, task);
  return task;
}

export function getDemoTask(id: string): MeshyTask | null {
  const task = tasks.get(id);
  if (!task) return null;

  const elapsed = Date.now() - task.createdAt;
  const input = { prompt: task.prompt };

  if (elapsed < DEMO_PENDING_MS) {
    return { id, status: "PENDING", progress: 0, task_error: null, input, output: null };
  }

  if (elapsed < DEMO_DURATION_MS) {
    const progress = Math.min(
      99,
      Math.floor(((elapsed - DEMO_PENDING_MS) / (DEMO_DURATION_MS - DEMO_PENDING_MS)) * 100),
    );
    return { id, status: "IN_PROGRESS", progress, task_error: null, input, output: null };
  }

  return {
    id,
    status: "SUCCEEDED",
    progress: 100,
    task_error: null,
    input,
    output: {
      model_urls: { glb: DEMO_MODELS[task.modelIndex].glb },
      thumbnail_url: "/demo-thumbnail.svg",
    },
  };
}

export function getDemoModelGlb(id: string): string | null {
  const task = tasks.get(id);
  return task ? DEMO_MODELS[task.modelIndex].glb : null;
}
