import { after } from 'next/server';
import { getRuntime } from './vercel-runtime.mjs';
import { avalonApi } from './avalon-api.mjs';
export async function handle(request) {
  try {
    return await avalonApi(getRuntime(task=>after(()=>task)),request);
  } catch {
    return Response.json(
      { error: 'A conta Avalon ainda não foi configurada neste servidor.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
