import {ClerkProvider} from '@clerk/nextjs';
import './style.css';
export const metadata={title:'Avalon Cloud — Gestão da loja',description:'Gestão online integrada ao Avalon para Windows.'};
export default function Layout({children}){
  return <html lang="pt-BR"><body>{process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?<ClerkProvider>{children}</ClerkProvider>:children}</body></html>;
}
