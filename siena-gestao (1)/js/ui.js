/* Interface: layout, login, roteamento, componentes, gráficos e despacho de ações */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const brlCurto = (v) => { const n = Number(v || 0); return Math.abs(n) >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + 'k' : String(Math.round(n)); };
  const num = (v) => Number(v) || 0;
  const data = (iso) => (iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('pt-BR') : '—');
  const mesNome = (ym) => new Date(ym + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const mesCurto = (ym) => new Date(ym + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  const digits = (s) => String(s ?? '').replace(/\D/g, '');
  const codigo = () => {
    const peds = (window.Db && Db.all('pedidos')) || [];
    const nums = peds.map((p) => parseInt(String(p.codigo).replace(/\D/g, ''), 10) || 0);
    const proximo = (Math.max(0, ...nums) + 1);
    return 'SC-' + String(proximo).padStart(4, '0');
  };

  const STATUS_PED = { orcamento: 'Orçamento', producao: 'Em produção', finalizado: 'Finalizado', enviado: 'Enviado' };
  const TOM_PED = { orcamento: 'neutro', producao: 'caramel', finalizado: 'sage', enviado: 'ink' };
  const ORIGEM = { site: 'Site', encomenda: 'Encomenda', admin: 'Manual' };
  const TIPO_MAT_BASE = { fio: 'Fio / novelo', enchimento: 'Enchimento', acessorio: 'Acessório', embalagem: 'Embalagem', agulha: 'Agulha', aviamento: 'Aviamento', ferramenta: 'Ferramenta' };
  const tiposMat = () => {
    const custom = (window.Db && Db.config('tiposCustom')) || {};
    return { ...TIPO_MAT_BASE, ...custom };
  };
  const SITUACAO = { recebido: 'Recebido', pago: 'Pago', pendente: 'Pendente' };
  const ENVIO = { correio: 'Correio', uber: 'Uber / Motoboy', retira: 'Cliente retira', '': 'Não definido' };
  const COND_PAG = { pix: 'Pix', cartao: 'Cartão', boleto: 'Boleto', dinheiro: 'Dinheiro', parcelado: 'Parcelado', '': 'Não definido' };
  const SESSAO = 'siena-gestao:sessao';

  const acoes = {}, forms = {}, mudancas = {}, entradas = {}, modulos = {};

  /* ---------- Feedback ---------- */

  function toast(msg, tom = '') {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show ' + tom;
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.remove('show'), 3000);
  }

  function closeModal() {
    $('#modal-root').innerHTML = '';
  }

  function openModal(html, largura = '') {
    const root = $('#modal-root');
    root.innerHTML = `<div class="overlay" data-fechar><div class="modal ${largura}" role="dialog" aria-modal="true"><button class="modal-x" data-fechar aria-label="Fechar">×</button>${html}</div></div>`;
    root.querySelector('.overlay').addEventListener('click', (e) => { if (e.target.hasAttribute('data-fechar')) closeModal(); });
  }

  /* Confirmação dentro do sistema (a caixa nativa do navegador é bloqueada em visualizadores,
     e a ação era cancelada em silêncio). Chame: confirmar(mensagem, () => { ...ação... }) */
  let pendente = null;
  const confirmar = (msg, aoConfirmar, rotulo = 'Confirmar') => {
    pendente = aoConfirmar;
    openModal(`
      <div class="confirma">
        <span class="confirma-icone" aria-hidden="true">!</span>
        <h2>Tem certeza?</h2>
        <p>${esc(msg)}</p>
        <div class="row gap end mt">
          <button type="button" class="btn ghost" data-act="confirma:nao">Cancelar</button>
          <button type="button" class="btn perigo-sol" data-act="confirma:sim">${esc(rotulo)}</button>
        </div>
      </div>`, 'modal-p');
  };

  /* ---------- Componentes ---------- */

  /** Cabeçalho de página com texto de ajuda (dica) recolhível para orientar quem está começando. */
  function pagina({ titulo, sub = '', acoesHtml = '', dica = '', corpo = '' }) {
    return `
    <header class="pagina-head">
      <div><h1>${titulo}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>
      <div class="acoes-head">${acoesHtml}</div>
    </header>
    ${dica ? `<details class="dica"><summary>Como usar esta página</summary><div class="dica-corpo">${dica}</div></details>` : ''}
    ${corpo}`;
  }

  const kpi = ({ rotulo, valor, ajuda = '', tom = '' }) =>
    `<div class="kpi ${tom}"><span class="kpi-rot">${rotulo}</span><strong class="kpi-val">${valor}</strong>${ajuda ? `<small>${ajuda}</small>` : ''}</div>`;

  const badge = (texto, tom = 'neutro') => `<span class="badge tom-${tom}">${texto}</span>`;

  const vazio = (msg, cta = '') => `<div class="vazio"><p>${msg}</p>${cta}</div>`;

  const card = (titulo, corpo, extra = '') => `<section class="card"><div class="card-head"><h2>${titulo}</h2>${extra}</div>${corpo}</section>`;

  /** Gráfico de barras agrupadas (receitas x despesas) em SVG. */
  function graficoMensal(serie) {
    const W = 680, H = 250, PL = 56, PB = 32, PT = 14, PR = 8;
    const max = Math.max(1, ...serie.flatMap((s) => [s.receitas, s.despesas]));
    const altura = (v) => ((H - PB - PT) * v) / max;
    const grupo = (W - PL - PR) / serie.length;
    const bw = Math.min(26, grupo * 0.32);
    let grade = '';
    for (let i = 0; i <= 4; i++) {
      const v = (max * i) / 4;
      const y = H - PB - altura(v);
      grade += `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" class="grade"/><text x="${PL - 10}" y="${y + 4}" class="eixo" text-anchor="end">${brlCurto(v)}</text>`;
    }
    let barras = '';
    serie.forEach((s, i) => {
      const cx = PL + i * grupo + grupo / 2;
      const hr = altura(s.receitas), hd = altura(s.despesas);
      barras += `<rect class="bar-r" x="${cx - bw - 2}" y="${H - PB - hr}" width="${bw}" height="${hr}" rx="6"><title>Receitas ${mesCurto(s.ym)}: ${brl(s.receitas)}</title></rect>`;
      barras += `<rect class="bar-d" x="${cx + 2}" y="${H - PB - hd}" width="${bw}" height="${hd}" rx="6"><title>Despesas ${mesCurto(s.ym)}: ${brl(s.despesas)}</title></rect>`;
      barras += `<text x="${cx}" y="${H - 10}" class="eixo" text-anchor="middle">${mesCurto(s.ym)}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" class="grafico" role="img" aria-label="Receitas e despesas por mês">${grade}${barras}</svg>
      <div class="legenda"><span><i class="sw sw-r"></i>Receitas</span><span><i class="sw sw-d"></i>Despesas</span></div>`;
  }

  /** Barras horizontais proporcionais (ranking). */
  function barrasH(itens, fmt = brl, tom = 'ink') {
    if (!itens.length) return '<p class="muted">Sem dados neste período.</p>';
    const max = Math.max(...itens.map((i) => i.valor), 1);
    return `<ul class="barras-h">${itens.map((i) => `
      <li><div class="bh-topo"><span>${esc(i.nome)}</span><strong>${fmt(i.valor)}</strong></div>
      <div class="bh-trilho"><div class="bh-barra tom-${tom}" style="width:${((i.valor / max) * 100).toFixed(1)}%"></div></div></li>`).join('')}</ul>`;
  }

  /** Campo de busca que filtra linhas de uma tabela (sem recarregar a página). */
  const buscaTabela = (alvo, placeholder = 'Buscar…') =>
    `<div class="busca"><input type="search" placeholder="${placeholder}" data-entrada="busca" data-alvo="${alvo}" aria-label="${placeholder}"></div>`;

  /* ---------- Login e casca do sistema ---------- */

  const logado = () => sessionStorage.getItem(SESSAO) === '1';

  function telaLogin() {
    return `
    <div class="login-wrap">
      <section class="login-card">
        <img src="assets/logo.png" alt="Siena" class="login-logo">
        <h1>Sistema interno</h1>
        <p class="sub">Gestão de pedidos, estoque, compras e finanças do ateliê.</p>
        <form class="form" data-form="login">
          <label>Senha de acesso<input type="password" name="senha" required autocomplete="current-password" autofocus></label>
          <button class="btn bloco" type="submit">Entrar</button>
        </form>
        <p class="pequeno muted">Senha inicial: a definida em Configurações (padrão de demonstração).</p>
      </section>
    </div>`;
  }

  /* Ícones SVG estilo SF Symbols (Apple) para a barra lateral */
  const ICO = {
    painel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
    pedidos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18"/><path d="M9 3v18"/></svg>',
    receitas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M8 7h8M8 11h5"/></svg>',
    faturamento: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
    pecas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    clientes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    estoque: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    compras: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
    fornecedores: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2 8h20"/><path d="M8 4v4"/><path d="M16 4v4"/><circle cx="12" cy="15" r="2"/><path d="M9 20c0-1.66 1.34-3 3-3s3 1.34 3 3"/></svg>',
    financeiro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    precificacao: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="16" y1="14" x2="16" y2="18"/><line x1="8" y1="10" x2="8" y2="10.01"/><line x1="12" y1="10" x2="12" y2="10.01"/><line x1="16" y1="10" x2="16" y2="10.01"/><line x1="8" y1="14" x2="8" y2="14.01"/><line x1="12" y1="14" x2="12" y2="14.01"/><line x1="8" y1="18" x2="8" y2="18.01"/><line x1="12" y1="18" x2="12" y2="18.01"/></svg>',
    config: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    calendario: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><rect x="8" y="14" width="3" height="3" rx=".5"/></svg>',
  };

  /* Ícones de ação (editar, excluir, histórico) */
  const ICO_ACAO = {
    editar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>',
    excluir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>',
    historico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m2 17 3.5-5L2 7"/><circle cx="19" cy="4" r="2"/><circle cx="19" cy="20" r="2"/><path d="M19 6v4c0 2-2 4-5 4"/><path d="M19 18v-4c0-2-2-4-5-4"/></svg>',
  };

  const GRUPOS = [
    { nome: 'Visão geral', itens: [['painel', 'Painel'], ['calendario', 'Calendário']] },
    { nome: 'Vendas', itens: [['pedidos', 'Pedidos'], ['pecas', 'Peças e estoque'], ['receitas', 'Receitas']] },
    { nome: 'Contatos', itens: [['clientes', 'Clientes'], ['fornecedores', 'Fornecedores']] },
    { nome: 'Estoque', itens: [['estoque', 'Materiais'], ['compras', 'Compras']] },
    { nome: 'Financeiro', itens: [['faturamento', 'Faturamento'], ['financeiro', 'Lançamentos'], ['precificacao', 'Precificação']] },
    { nome: 'Sistema', itens: [['config', 'Configurações']] },
  ];

  function casca(ativo, corpo) {
    return `
    <div class="app">
      <aside class="side" id="side">
        <div class="side-brand"><img src="assets/logo.png" alt="Siena"><div><strong>Siena Gestão</strong><small>Sistema interno</small></div></div>
        <nav class="side-nav">
          ${GRUPOS.map((g) => `
            <p class="grupo-nome">${g.nome}</p>
            ${g.itens.map(([id, nome]) => `<a href="#/${id}" class="${ativo === id ? 'ativo' : ''}"><span class="nav-icon">${ICO[id] || ''}</span>${nome}</a>`).join('')}`).join('')}
        </nav>
        <div class="side-foot">
          <span class="muted pequeno">${esc(Db.config().nomeAtelie)}</span>
          <div class="side-foot-acoes">
            <button class="link tema-btn" data-act="tema" title="Alternar claro/escuro">${document.documentElement.dataset.tema === 'escuro' ? '☀️' : '🌙'}</button>
            <button class="link" data-act="sair">Sair</button>
          </div>
        </div>
      </aside>
      <div class="conteudo">
        <div class="mobile-bar"><button class="btn ghost pequeno" data-act="menu" aria-label="Abrir menu">Menu</button><strong>Siena Gestão</strong></div>
        ${Db.armazenamento && !Db.armazenamento.ok ? `<div class="aviso-save" role="alert"><strong>Atenção: as alterações não estão sendo guardadas.</strong> Este navegador bloqueou o armazenamento (${esc(Db.armazenamento.erro)}). Abra o sistema em uma aba normal do navegador, fora de visualizadores ou modo privado, ou exporte um backup em Configurações.</div>` : ''}
        <main class="principal">${corpo}</main>
      </div>
    </div>`;
  }

  /* ---------- Roteamento ---------- */

  function rota() {
    const app = $('#app');
    closeModal();
    if (!logado()) {
      app.innerHTML = telaLogin();
      document.title = 'Entrar · Siena Gestão';
      return;
    }
    const [caminho = '', query = ''] = (location.hash || '#/painel').slice(1).split('?');
    const partes = caminho.split('/').filter(Boolean);
    const nome = partes[0] || 'painel';
    const mod = modulos[nome] || modulos.painel;
    const conteudo = mod.render(partes.slice(1), new URLSearchParams(query));
    app.innerHTML = casca(modulos[nome] ? nome : 'painel', conteudo);
    document.title = `${mod.titulo || 'Painel'} · Siena Gestão`;
    $$('.side a.ativo, .side a[aria-current]').forEach((a) => a.scrollIntoView({ block: 'nearest' }));
  }

  /** Re-renderiza a tela atual mantendo a rolagem. */
  function refresh() {
    const y = window.scrollY;
    rota();
    window.scrollTo(0, y);
  }

  /* ---------- Despacho de eventos (delegação) ---------- */

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (el && acoes[el.dataset.act]) acoes[el.dataset.act](el, e);
    const f = e.target.closest('[data-fechar]');
    if (f && e.target === f) closeModal();
  });
  document.addEventListener('submit', (e) => {
    const nome = e.target.dataset && e.target.dataset.form;
    if (!nome || !forms[nome]) return;
    e.preventDefault();
    if (!e.target.checkValidity()) { e.target.reportValidity(); return; }
    forms[nome](e.target);
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.mudanca && mudancas[t.dataset.mudanca]) mudancas[t.dataset.mudanca](t);
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.entrada && entradas[t.dataset.entrada]) entradas[t.dataset.entrada](t);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  /* ---------- Ações globais ---------- */

  acoes.sair = () => { sessionStorage.removeItem(SESSAO); refresh(); };
  acoes.menu = () => document.body.classList.toggle('menu-aberto');
  acoes.tema = () => {
    const html = document.documentElement;
    const novo = html.dataset.tema === 'escuro' ? 'claro' : 'escuro';
    html.dataset.tema = novo;
    try { localStorage.setItem('siena-gestao:tema', novo); } catch (e) {}
    refresh();
  };
  /* Restaurar tema salvo */
  try { const t = localStorage.getItem('siena-gestao:tema'); if (t) document.documentElement.dataset.tema = t; } catch (e) {}
  acoes['confirma:sim'] = () => { const f = pendente; pendente = null; closeModal(); if (f) f(); };
  acoes['confirma:nao'] = () => { pendente = null; closeModal(); };
  acoes.ignorar = () => {};
  forms.login = (f) => {
    if (new FormData(f).get('senha') === Db.config().senha) {
      sessionStorage.setItem(SESSAO, '1');
      refresh();
    } else {
      toast('Senha incorreta.', 'erro');
    }
  };
  entradas.busca = (t) => {
    const termo = t.value.trim().toLowerCase();
    document.querySelectorAll(`${t.dataset.alvo} [data-busca]`).forEach((el) => {
      el.hidden = !!termo && !el.dataset.busca.includes(termo);
    });
  };
  window.addEventListener('hashchange', () => {
    document.body.classList.remove('menu-aberto');
    window.scrollTo(0, 0);
    rota();
  });

  window.UI = {
    $, $$, esc, brl, brlCurto, num, data, mesNome, mesCurto, digits, codigo,
    STATUS_PED, TOM_PED, ORIGEM, TIPO_MAT: TIPO_MAT_BASE, tiposMat, SITUACAO, ENVIO, COND_PAG, ICO, ICO_ACAO,
    acoes, forms, mudancas, entradas, modulos,
    toast, openModal, closeModal, confirmar, refresh,
    pagina, kpi, badge, vazio, card, graficoMensal, barrasH, buscaTabela,
  };

  document.addEventListener('DOMContentLoaded', rota);
})();
