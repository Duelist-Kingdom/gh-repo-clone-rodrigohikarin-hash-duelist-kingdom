// Presentation only: preserve the API's order, positions, titles and scores.
export const RANKING_THEMES = {
  yugioh: {
    name: 'Yu-Gi-Oh!',
    accent: '#60ddeb',
    gold: '#f3d17a',
    bg: '#091b29',
    motif: 'circuit',
  },
  pokemon: {
    name: 'Pokémon',
    accent: '#69c6f3',
    gold: '#ffdc67',
    bg: '#102b48',
    motif: 'stadium',
  },
  onepiece: {
    name: 'One Piece',
    accent: '#d5ae68',
    gold: '#f5d27b',
    bg: '#122737',
    motif: 'nautical',
  },
  lorcana: {
    name: 'Disney Lorcana',
    accent: '#c89be8',
    gold: '#ecd19a',
    bg: '#201a39',
    motif: 'magic',
  },
  magic: {
    name: 'Magic: The Gathering',
    accent: '#d8a968',
    gold: '#f5ce80',
    bg: '#202426',
    motif: 'stone',
  },
  digimon: {
    name: 'Digimon Card Game',
    accent: '#50d4e8',
    gold: '#f7cc69',
    bg: '#08263d',
    motif: 'digital',
  },
  riftbound: {
    name: 'Riftbound',
    accent: '#b79aff',
    gold: '#ebca87',
    bg: '#1a203b',
    motif: 'crystal',
  },
  gundam: {
    name: 'Gundam Card Game',
    accent: '#ffb65c',
    gold: '#f5ca76',
    bg: '#202f38',
    motif: 'hangar',
  },
};
const PAGE_SIZE = 15; // Image pagination only; never limits the displayed ranking.
const medal = (rank, theme) =>
  rank === 1
    ? theme.gold
    : rank === 2
      ? '#ccd8e3'
      : rank === 3
        ? '#d69a70'
        : theme.accent;

export function decorateRanking(root, data) {
  const table = root.querySelector('table');
  if (!table || !data?.standings?.length) return;
  const theme = RANKING_THEMES[data.game] || RANKING_THEMES.yugioh;
  root.classList.add('ranking-board');
  root.dataset.rankingGame = data.game;
  root.style.setProperty('--ranking-accent', theme.accent);
  root.style.setProperty('--ranking-gold', theme.gold);
  root.style.setProperty('--ranking-bg', theme.bg);
  const header = document.createElement('header');
  header.className = 'ranking-board-heading';
  const game = document.createElement('span');
  game.textContent = theme.name;
  const title = document.createElement('h2');
  title.textContent = 'Ranking mensal';
  const period = document.createElement('p');
  period.textContent =
    data.month.split('-').reverse().join('/') + ' · Classificação da liga Avalon';
  header.append(game, title, period);
  root.prepend(header);
  [...table.tBodies[0].rows].forEach((row, i) => {
    const rank = data.standings[i].rank;
    row.dataset.rank = rank;
    row.style.setProperty('--ranking-medal', medal(rank, theme));
    row.cells[0].classList.add('ranking-position');
    row.cells[0].textContent = '#' + String(rank).padStart(2, '0');
  });
  const toolbar = document.createElement('div');
  toolbar.className = 'ranking-image-tools';
  const pages = Math.ceil(data.standings.length / PAGE_SIZE);
  const label = document.createElement('label');
  label.textContent = 'Imagem do ranking ';
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Jogadores incluídos na imagem');
  for (let page = 0; page < pages; page++) {
    const option = document.createElement('option');
    option.value = page;
    option.textContent =
      'Jogadores ' +
      (page * PAGE_SIZE + 1) +
      ' a ' +
      Math.min((page + 1) * PAGE_SIZE, data.standings.length);
    select.append(option);
  }
  label.append(select);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary';
  button.textContent = 'Baixar imagem PNG';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  button.onclick = async () => {
    button.disabled = true;
    try {
      const page = Number(select.value);
      const canvas = rankingCanvas(data, table, page);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw Error('Falha ao gerar imagem.');
      const url = URL.createObjectURL(blob),
        link = document.createElement('a');
      link.href = url;
      link.download = `ranking-${data.game}-${data.month}-${page + 1}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = 'Imagem gerada.';
    } catch {
      status.textContent = 'Não foi possível gerar a imagem. Tente novamente.';
    } finally {
      button.disabled = false;
    }
  };
  toolbar.append(label, button, status);
  root.append(toolbar);
}

function rankingCanvas(data, table, page) {
  const theme = RANKING_THEMES[data.game] || RANKING_THEMES.yugioh;
  const start = page * PAGE_SIZE,
    rows = [...table.tBodies[0].rows].slice(start, start + PAGE_SIZE);
  const canvas = document.createElement('canvas');
  canvas.width = 2000;
  canvas.height = 290 + rows.length * 190;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Native canvas ornaments: no sample names, scores or official qualification claims.
  const glow = ctx.createRadialGradient(1000, 0, 0, 1000, 0, 1600);
  glow.addColorStop(0, theme.accent + '30');
  glow.addColorStop(1, theme.bg);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = theme.accent + '35';
  ctx.lineWidth = 2;
  for (let x = 20; x < 2000; x += 100) {
    ctx.beginPath();
    if (['circuit', 'digital', 'hangar'].includes(theme.motif)) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 100, 70);
      ctx.lineTo(x + 100, 130);
    } else if (['nautical', 'magic'].includes(theme.motif)) {
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x - 80, 55, x + 180, 95, x + 100, 150);
    } else if (theme.motif === 'crystal') {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 50, 100);
      ctx.lineTo(x + 100, 0);
    } else {
      ctx.arc(x, -40, 160, 0, Math.PI);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = theme.accent;
  ctx.strokeRect(18, 18, 1964, canvas.height - 36);
  const text = (value, x, y, width, size, color = '#f5f7fb', bold = false) => {
    ctx.font = `${bold ? 'bold ' : ''}${size}px Arial, sans-serif`;
    ctx.fillStyle = color;
    // Wrap without truncation; fit exceptionally long names/IDs on their own line.
    const words = String(value).split(/\s+/),
      lines = [];
    let line = '';
    for (const word of words) {
      const next = line ? line + ' ' + word : word;
      if (ctx.measureText(next).width > width && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
    const fitted = Math.min(size, 44 / lines.length - 2);
    ctx.font = `${bold ? 'bold ' : ''}${fitted}px Arial, sans-serif`;
    lines.forEach((line, i) => ctx.fillText(line, x, y + i * (fitted + 2), width));
  };
  text(theme.name.toUpperCase(), 70, 80, 1860, 36, theme.accent, true);
  text('RANKING MENSAL', 70, 142, 1860, 52, theme.gold, true);
  text(
    data.month.split('-').reverse().join('/') +
      ' · Liga Avalon · Jogadores ' +
      (start + 1) +
      ' a ' +
      (start + rows.length),
    70,
    187,
    1860,
    25,
  );
  const headings = [...table.tHead.rows[0].cells].map((c) => c.textContent.trim());
  // Two bands per row preserve every existing table column at readable sizes.
  rows.forEach((row, i) => {
    const y = 220 + i * 190,
      rank = data.standings[start + i].rank,
      color = medal(rank, theme);
    ctx.fillStyle = rank === 1 ? theme.gold + '18' : '#ffffff07';
    ctx.fillRect(55, y, 1890, 172);
    ctx.strokeStyle = color;
    ctx.lineWidth = rank === 1 ? 3 : 1.5;
    ctx.strokeRect(55, y, 1890, 172);
    text('#' + String(rank).padStart(2, '0'), 78, y + 82, 155, 48, color, true);
    const cells = [...row.cells];
    text(cells[1].textContent.trim(), 250, y + 48, 1580, 32, '#ffffff', true);
    const rest = cells.slice(2),
      width = 1640 / rest.length;
    rest.forEach((cell, j) => {
      text(headings[j + 2], 250 + j * width, y + 92, width - 20, 19, color);
      text(
        cell.textContent.trim(),
        250 + j * width,
        y + 128,
        width - 20,
        23,
        '#f5f7fb',
        true,
      );
    });
  });
  text(
    'Avalon · Pontuação e títulos conforme as regras da liga',
    70,
    canvas.height - 28,
    1860,
    21,
    '#c8d2e0',
  );
  return canvas;
}
