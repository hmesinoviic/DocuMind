export const dynamic = "force-dynamic";
export function GET() {
  const api = new URL(process.env.API_URL || "http://127.0.0.1:8080");
  return Response.json({ origin: api.protocol === "https:" ? api.origin : "" });
}
