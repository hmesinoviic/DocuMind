import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{path: string[]}> };

async function proxy(request: NextRequest, {params}: Context) {
  const {path} = await params;
  // Segment encoding prevents using the proxy to access an arbitrary upstream.
  const target = new URL("/api/" + path.map(encodeURIComponent).join("/"), process.env.API_URL || "http://127.0.0.1:8080");
  target.search = request.nextUrl.search;
  const headers = new Headers();
  for (const name of ["authorization","content-type","accept","paddle-signature","user-agent"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name,value);
  }
  const limit = 51 * 1024 * 1024;
  if (Number(request.headers.get("content-length")) > limit) return Response.json({error:"Request too large."},{status:413});
  let body: ArrayBuffer | undefined;
  if (!["GET","HEAD"].includes(request.method) && request.body) {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let length=0;
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) {
        await reader.cancel();
        return Response.json({error:"Request too large."},{status:413});
      }
      chunks.push(value);
    }
    const bytes=new Uint8Array(length);
    let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    body=bytes.buffer;
  }
  try {
    const upstream = await fetch(target,{method:request.method,headers,body,cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(195000)});
    const resultHeaders=new Headers({"cache-control":"no-store","x-content-type-options":"nosniff"});
    for(const name of ["content-type","content-disposition"]) {
      const value=upstream.headers.get(name);if(value)resultHeaders.set(name,value);
    }
    return new Response(upstream.status===204?null:upstream.body,{status:upstream.status,headers:resultHeaders});
  } catch {
    return Response.json({error:"Cannot reach the DocuMind API. Check Docker service status."},{status:502});
  }
}
export {proxy as GET,proxy as POST,proxy as DELETE};
