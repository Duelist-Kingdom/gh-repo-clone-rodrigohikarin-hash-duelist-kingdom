// Aplica a navegação somente ao portal independente; mantém os controles da arena.
export function withIndependentNavigation(html) {
  const theme = html.match(/<div class="theme-switch"[\s\S]*?<\/div>/)?.[0] || '';
  return html
    .replace('</head>', '<link rel="stylesheet" href="/account-navigation.css" /><link rel="stylesheet" href="/independent-navigation.css" /></head>')
    .replace('<body class="avalon-refresh">', '<body class="avalon-refresh independent-workspace"><a class="account-skip" href="#gameWorkspace">Ir para o conteúdo</a>')
    .replace('<aside>', '<aside class="account-sidebar" id="accountSidebar" aria-label="Menu do organizador independente"><div class="account-sidebar-brand">')
    .replace('<a class="brand" href="#">', '<a class="brand" href="/conta">')
    .replace(/<\/a>\s*<div class="edition">/, '</a><button id="accountMenuClose" type="button" aria-label="Fechar menu"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div><p class="account-nav-caption">SEU ESPAÇO NO AVALON</p><div class="edition">')
    .replace('<nav>', `<nav aria-label="Navegação do organizador independente">
      <p class="account-nav-group">Minha conta</p><a href="/conta">Minha conta</a>
      <a href="/jogador#performance">Meu desempenho</a><a href="/jogador#profile">Perfil e fotos</a>
      <p class="account-nav-group">Organizador independente</p>`)
    .replace('</nav>', `<p class="account-nav-group">Comunidade</p>
      <a href="/calendario">Calendário de eventos</a><a href="/calendario#manage">Publicar evento</a>
      <a href="/lojas.html?mode=organizer">Gerenciar lojas</a><a href="/conectar-windows">Computadores autorizados</a><a href="/inicio">Início</a></nav>`)
    .replace('</aside>', '</aside><button class="account-menu-backdrop" id="accountMenuBackdrop" type="button" aria-label="Fechar menu" tabindex="-1" hidden></button>')
    .replace(/<header>[\s\S]*?<\/header>/, `<header class="account-topbar">
      <button id="accountMenuToggle" type="button" aria-controls="accountSidebar" aria-expanded="false"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>Menu</button>
      <span>Organização <span class="account-topbar-separator">/</span> Independente</span>
      <div><a class="independent-account-link" href="/conta">Minha conta</a>${theme}</div></header>`)
    .replace('class="game-tabs"', 'class="game-tabs" data-menu-background')
    .replace('<main id="gameWorkspace"', '<main data-menu-main tabindex="-1" id="gameWorkspace"')
    .replace('</body>', '<script type="module" src="/account-navigation.js"></script><script type="module" src="/independent-navigation.js"></script></body>');
}
