import {auth} from '@clerk/nextjs/server';
import Dashboard from './panel';
export const dynamic='force-dynamic';
export default async function Page(){
  if(!process.env.CLERK_SECRET_KEY||!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)
    return <main><h1>Avalon Cloud</h1><p>O painel está preparado. Configure a autenticação Clerk e o banco Turso para ativar o acesso online.</p></main>;
  const {userId}=await auth();
  if(!userId)return <main><img src="/avalon.png" alt="Logo Avalon" width="90"/><h1>Sua loja, conectada.</h1><p>Gerencie os dados pelo site e sincronize com o Avalon Windows.</p><a className="button" href="/sign-in">Entrar na minha loja</a><a href="/sign-up">Criar conta</a></main>;
  return <Dashboard/>;
}
