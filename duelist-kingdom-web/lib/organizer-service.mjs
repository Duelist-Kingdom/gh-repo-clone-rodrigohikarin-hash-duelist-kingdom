import { storeAccess } from './store-access.js';
import { getEvents, saveEvent } from './events-service.js';
import { getRanking } from './ranking-service.js';

const json = (data, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export async function organizer(db, req) {
  try {
    const context = await storeAccess(db, req);
    const path = new URL(req.url).pathname;
    if (!context.organizer) return json({ error: 'Área inválida.' }, 403);
    if (path === '/api/organizer/context' && req.method === 'GET')
      return json({
        accountId: context.user,
        role: 'organizer',
        independent: true,
        store: null,
        capabilities: { tournaments: true, ranking: true, credits: false },
      });
    if (path === '/api/organizer/events') {
      if (req.method === 'GET') return getEvents(db, req);
      if (req.method === 'PUT') return saveEvent(db, req);
      return json({ error: 'Método não permitido.' }, 405);
    }
    if (path === '/api/organizer/ranking') {
      if (req.method === 'GET') return getRanking(db, req);
      return json({ error: 'O ranking é calculado pelos resultados dos torneios.' }, 405);
    }
    if (/^\/api\/organizer\/(credits|wallets|shop|league|ledger)(\/|$)/.test(path))
      return json(
        { error: 'Organizadores independentes não podem gerar ou movimentar créditos.' },
        403,
      );
    return json({ error: 'Operação não disponível nesta área.' }, 404);
  } catch (error) {
    return json(
      { error: error.status ? error.message : 'Não foi possível abrir sua organização.' },
      error.status || 500,
    );
  }
}
