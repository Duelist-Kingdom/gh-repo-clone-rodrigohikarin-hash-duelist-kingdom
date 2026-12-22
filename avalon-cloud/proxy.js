import { clerkMiddleware } from '@clerk/nextjs/server';
import {NextResponse} from 'next/server';
const handler=clerkMiddleware();
export default function proxy(request,event){
  // Dispositivos Windows usam a própria autenticação da API, sem sessão Clerk.
  if(request.nextUrl.pathname==='/api/sync'||request.nextUrl.pathname.startsWith('/api/sync/'))return NextResponse.next();
  if(!process.env.CLERK_SECRET_KEY||!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)return NextResponse.next();
  return handler(request,event);
}
export const config={matcher:['/((?!_next|.*\\.(?:png|ico|css|js)$).*)','/api/(.*)']};
