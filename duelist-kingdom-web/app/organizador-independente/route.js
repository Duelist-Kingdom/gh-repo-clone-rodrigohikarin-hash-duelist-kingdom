import arena from '../arena.html?raw';
import { protectedHtml } from '../../lib/protected-html.mjs';
import { withIndependentNavigation } from '../../lib/independent-navigation.mjs';

const html = arena
  .replace('<head>', '<head><script>window.AVALON_SPACE="organizer";</script>')
  .replace(
    'Avalon Tournament Store Manager • Central de torneios',
    'Avalon • Organizador independente',
  )
  .replace('TORNEIOS · LOJA · COMUNIDADE', 'TORNEIOS · RANKING · COMUNIDADE')
  .replace('ESPAÇO DO ORGANIZADOR', 'ORGANIZADOR INDEPENDENTE')
  .replace(
    '<a href="/lojas.html?mode=organizer" class="text">Minha loja</a>',
    '<a href="/conta" class="text">Minha conta</a><a href="/calendario#manage" class="text">Publicar na agenda</a>',
  )
  .replace(
    'href="/" class="text">Trocar perfil',
    'href="/inicio" class="text">Trocar perfil',
  )
  .replace(
    'href="/organizador" aria-current="page"',
    'href="/organizador-independente" aria-current="page"',
  )
  .replace(
    '<script src="store-context.js"></script>',
    '<script src="/organizer-context.js"></script><script src="store-context.js"></script>',
  );

const page = withIndependentNavigation(html);
export const GET = (request) => protectedHtml(request, page);
