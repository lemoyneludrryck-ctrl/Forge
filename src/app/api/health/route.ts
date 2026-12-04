export async function GET() {
  return Response.json({ apiKeyConfigured: Boolean(process.env.MESHY_API_KEY) });
}
