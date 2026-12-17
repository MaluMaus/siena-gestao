/* Vendas: Pedidos (quadro Kanban), Receitas e Clientes */
(function () {
  const { $, $$, esc, brl, data, digits, kpi, pagina, card, badge, barrasH, buscaTabela, vazio, ORIGEM, STATUS_PED, TOM_PED, SITUACAO, ENVIO, COND_PAG, ICO_ACAO, toast, openModal, closeModal, confirmar, refresh, codigo, acoes, forms, mudancas, entradas } = UI;

  const COLUNAS = ['orcamento', 'producao', 'finalizado', 'enviado'];
  const PROXIMO = { orcamento: ['producao', 'Iniciar produção'], producao: ['finalizado', 'Marcar finalizado'], finalizado: ['enviado', 'Marcar enviado'] };
  const ANTERIOR = { producao: 'orcamento', finalizado: 'producao', enviado: 'finalizado' };
  const ABERTOS = ['orcamento', 'producao'];

  const cliNome = (id) => (Db.find('clientes', id) || {}).nome || 'Cliente avulso';
  const wa = (tel) => { const d = digits(tel); return 'https://wa.me/' + (d.length <= 11 ? '55' + d : d); };
  const resumoItens = (p) => (p.itens.length ? p.itens.map((i) => `${i.qtd}× ${i.nome}`).join(', ') : esc((p.detalhes && p.detalhes.tipoPeca) || 'Sob medida'));

  function salvarCliente(d) {
    const tel = digits(d.telefone);
    const existente = tel ? Db.all('clientes').find((c) => digits(c.telefone) === tel) : null;
    return Db.save('clientes', { ...(existente || {}), nome: d.nome, telefone: d.telefone || (existente && existente.telefone) || '' });
  }

  /* helpers de pagamento */
  const statusPagamento = (p) => {
    const lanc = Db.all('lancamentos').find((l) => l.origem === 'pedido' && l.refId === p.id);
    if (!lanc) return Regras.FECHADOS.includes(p.status) ? 'pendente' : '';
    return lanc.situacao === 'recebido' ? 'recebido' : 'pendente';
  };
  const badgePag = (p) => {
    const st = statusPagamento(p);
    if (!st) return '';
    return st === 'recebido'
      ? '<span class="badge tom-sage" style="font-size:.68rem">Pago</span>'
      : '<span class="badge tom-terra" style="font-size:.68rem">Pendente</span>';
  };
  const badgeEnvio = (p) => {
    if (!p.envio) return '';
    const ico = p.envio === 'correio' ? '📦' : p.envio === 'uber' ? '🛵' : '🏠';
    return `<span class="badge tom-neutro" style="font-size:.68rem">${ico} ${ENVIO[p.envio]}</span>`;
  };

  /* miniatura para kanban card */
  const thumbPeca = (itens) => {
    if (!itens || !itens.length) return '';
    const prod = Db.find('produtos', itens[0].produtoId);
    if (!prod) return '';
    const r = prod.receitaId && Db.find('receitas', prod.receitaId);
    if (r && r.capa) return `<img src="${r.capa}" alt="" class="kc-thumb">`;
    const cor = prod.cor || '#C9A27E';
    return `<div class="kc-thumb kc-thumb-gen" style="--cor:${cor}"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="18" class="novelo"/><path d="M20 28 Q30 16, 40 28" class="fio"/></svg></div>`;
  };

  /* ---------- Pedidos (Kanban) ---------- */

  /* prazo relativo */
  const prazoTexto = (ent, hoje) => {
    if (!ent) return '<span class="kc-prazo sem">Sem prazo</span>';
    const d1 = new Date(ent + 'T00:00:00'), d2 = new Date(hoje + 'T00:00:00');
    const diff = Math.round((d1 - d2) / 864e5);
    if (diff < 0) return `<span class="kc-prazo atrasado-txt">Atrasado ${Math.abs(diff)}d</span>`;
    if (diff === 0) return '<span class="kc-prazo hoje-txt">Entrega hoje</span>';
    if (diff <= 3) return `<span class="kc-prazo urgente-txt">${diff}d restante${diff > 1 ? 's' : ''}</span>`;
    return `<span class="kc-prazo">${data(ent)}</span>`;
  };

  /* barra de progresso mini */
  const progresso = (status) => {
    const idx = COLUNAS.indexOf(status);
    const pct = Math.round(((idx + 1) / COLUNAS.length) * 100);
    const cor = idx <= 1 ? 'var(--caramel)' : 'var(--sage)';
    return `<div class="kc-prog"><div class="kc-prog-bar" style="width:${pct}%;background:${cor}"></div></div>`;
  };

  function cartao(p) {
    const hoje = Db.hoje();
    const atrasado = ABERTOS.includes(p.status) && p.entregaPrevista && p.entregaPrevista < hoje;
    const prox = PROXIMO[p.status];
    const ant = ANTERIOR[p.status];
    const stPag = statusPagamento(p);
    const busca = (cliNome(p.clienteId) + " " + p.codigo + " " + resumoItens(p) + " " + (ENVIO[p.envio] || "") + " " + (stPag === "recebido" ? "pago" : "pendente")).toLowerCase();
    return `
    <article class="kcard ${atrasado ? 'atrasado' : ''}" data-act="pedido:ver" data-id="${p.id}" data-busca="${esc(busca)}" data-pag="${stPag || 'nenhum'}" data-envio="${p.envio || 'nenhum'}">
      <div class="kc-topo">
        ${thumbPeca(p.itens)}
        <div class="kc-info">
          <header><strong>${p.codigo}</strong>${badge(ORIGEM[p.origem] || p.origem, 'neutro')}</header>
          <p class="kc-cli">${esc(cliNome(p.clienteId))}</p>
          <p class="pequeno muted kc-itens">${resumoItens(p)}</p>
        </div>
      </div>
      ${progresso(p.status)}
      <div class="kc-tags">${badgePag(p)}${badgeEnvio(p)}</div>
      <div class="kc-links">${window.Receitas ? Receitas.linksPedido(p) : ''}</div>
      <div class="kc-rod"><strong>${brl(p.total)}</strong>${prazoTexto(p.entregaPrevista, hoje)}</div>
      ${Regras.FECHADOS.includes(p.status) ? (() => {
        const cm = p.itens.reduce((a, i) => a + (i.custoUnit || 0) * i.qtd, 0);
        const dv = Db.all('lancamentos').filter((l) => l.tipo === 'despesa' && l.pedidoId === p.id).reduce((a, l) => a + l.valor, 0);
        const lc = p.total - cm - dv;
        return lc !== p.total ? `<div class="kc-lucro ${lc >= 0 ? 'ok' : 'neg'}"><small>Lucro</small> <strong>${brl(lc)}</strong></div>` : '';
      })() : ''}
      <div class="kc-acoes">
        <button class="link" data-act="pedido:ver" data-id="${p.id}">Detalhes</button>
        ${ant ? `<button class="btn ghost pequeno" data-act="pedido:mover" data-id="${p.id}" data-para="${ant}" title="Voltar etapa">←</button>` : ''}
        ${prox ? `<button class="btn pequeno" data-act="pedido:mover" data-id="${p.id}" data-para="${prox[0]}">${prox[1]} →</button>` : ''}
      </div>
    </article>`;
  }

  function pedidosPagina(_partes, qs) {
    const pedidos = Db.all('pedidos');
    const hoje = Db.hoje();
    const abertos = pedidos.filter((p) => ABERTOS.includes(p.status));
    const atrasados = abertos.filter((p) => p.entregaPrevista && p.entregaPrevista < hoje);
    const totalValor = pedidos.reduce((a, p) => a + p.total, 0);
    const recebido = pedidos.filter((p) => statusPagamento(p) === 'recebido').reduce((a, p) => a + p.total, 0);

    const resumo = `
    <div class="ped-resumo">
      <div class="ped-stat">
        <span class="ped-stat-n">${pedidos.length}</span>
        <span class="ped-stat-lbl">Total de pedidos</span>
      </div>
      <div class="ped-stat">
        <span class="ped-stat-n tom-sage-txt">${brl(recebido)}</span>
        <span class="ped-stat-lbl">Recebido</span>
      </div>
      <div class="ped-stat">
        <span class="ped-stat-n tom-caramel-txt">${brl(totalValor - recebido)}</span>
        <span class="ped-stat-lbl">A receber</span>
      </div>
      <div class="ped-stat ${atrasados.length ? 'destaque-alerta' : ''}">
        <span class="ped-stat-n">${atrasados.length}</span>
        <span class="ped-stat-lbl">${atrasados.length === 1 ? 'Atrasado' : 'Atrasados'}</span>
      </div>
    </div>`;

    const filtros = `
    <div class="ped-filtros">
      <button class="chip ativo" data-act="ped:filtro" data-filtro="todos">Todos</button>
      <button class="chip" data-act="ped:filtro" data-filtro="pag-pendente">💰 Pgto pendente</button>
      <button class="chip" data-act="ped:filtro" data-filtro="pag-pago">✅ Pgto recebido</button>
      <button class="chip" data-act="ped:filtro" data-filtro="atrasado">⚠️ Atrasados</button>
      <button class="chip" data-act="ped:filtro" data-filtro="correio">📦 Correio</button>
      <button class="chip" data-act="ped:filtro" data-filtro="uber">🛵 Uber</button>
      <button class="chip" data-act="ped:filtro" data-filtro="retira">🏠 Retira</button>
    </div>`;

    const colunas = COLUNAS.map((st) => {
      const lista = pedidos.filter((p) => p.status === st).sort((a, b) => (a.entregaPrevista || '9999').localeCompare(b.entregaPrevista || '9999'));
      const total = lista.reduce((a, p) => a + p.total, 0);
      return `
      <section class="coluna tom-${TOM_PED[st]}">
        <header class="coluna-head">
          <h3>${STATUS_PED[st]}</h3>
          <span class="coluna-badge">${lista.length}<small> · ${brl(total)}</small></span>
        </header>
        <div class="coluna-corpo">${lista.map(cartao).join('') || '<p class="pequeno muted vazio-col">Nenhum pedido aqui.</p>'}</div>
      </section>`;
    }).join('');
    if (qs.get('novo')) {
      history.replaceState(null, '', '#/pedidos');
      setTimeout(() => formPedido(), 0);
    }
    return pagina({
      titulo: 'Pedidos',
      sub: 'Acompanhe cada pedido do orçamento à entrega',
      acoesHtml: `${buscaTabela('.kanban', 'Buscar cliente, código ou peça')}<button class="btn" data-act="pedido:novo">+ Novo pedido</button>`,
      corpo: `${resumo}${filtros}<div class="kanban">${colunas}</div>`,
    });
  }

  /* Filtro rápido do kanban */
  acoes['ped:filtro'] = (el) => {
    const filtro = el.dataset.filtro;
    document.querySelectorAll('.ped-filtros .chip').forEach((c) => c.classList.toggle('ativo', c === el));
    const cards = document.querySelectorAll('.kcard');
    const hoje = Db.hoje();
    cards.forEach((c) => {
      let show = true;
      if (filtro === 'pag-pendente') show = c.dataset.pag === 'pendente';
      else if (filtro === 'pag-pago') show = c.dataset.pag === 'recebido';
      else if (filtro === 'atrasado') show = c.classList.contains('atrasado');
      else if (filtro === 'correio') show = c.dataset.envio === 'correio';
      else if (filtro === 'uber') show = c.dataset.envio === 'uber';
      else if (filtro === 'retira') show = c.dataset.envio === 'retira';
      c.style.display = show ? '' : 'none';
    });
  };

  UI.modulos.pedidos = { titulo: 'Pedidos', render: pedidosPagina };

  const linhaPedido = (prods) => `
    <div class="linha-item">
      <select name="produto" data-entrada="recalc">${prods.map((p) => `<option value="${p.id}">${esc(p.nome)} — ${brl(p.preco)}</option>`).join('')}</select>
      <input type="number" name="qtd" min="1" value="1" class="qtd" data-entrada="recalc" aria-label="Quantidade">
      <button type="button" class="link danger" data-act="pedido:remover-linha">remover</button>
    </div>`;

  function formPedido() {
    const prods = Db.all('produtos').filter((p) => p.ativo !== false);
    const clientes = Db.all('clientes');
    openModal(`
      <h2>Novo pedido</h2>
      <form class="form" data-form="novo-pedido">
        <div class="grid-2">
          <label>Cliente
            <select name="clienteId" data-mudanca="sel-cliente">
              ${clientes.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}
              <option value="__novo__">＋ Criar novo cliente</option>
            </select>
          </label>
          <label>Origem
            <select name="origem"><option value="admin">Manual (balcão ou WhatsApp)</option><option value="site">Site</option><option value="encomenda">Encomenda personalizada</option></select>
          </label>
        </div>
        <fieldset class="bloco-campo" id="novo-cli-campos" hidden>
          <legend>NOVO CLIENTE</legend>
          <div class="grid-2">
            <label>Nome *<input name="nome" placeholder="Nome da cliente"></label>
            <label>WhatsApp<input name="telefone" inputmode="tel" placeholder="(11) 99999-0000"></label>
          </div>
        </fieldset>
        <fieldset class="itens"><legend>Peças do pedido</legend>
          <div id="pedido-linhas">${prods.length ? linhaPedido(prods) : '<p class="muted pequeno">Cadastre peças em “Peças e estoque” para incluí-las.</p>'}</div>
          <button type="button" class="link" data-act="pedido:linha">+ incluir peça</button>
        </fieldset>
        <div class="grid-2">
          <label>Etapa inicial
            <select name="status">${COLUNAS.map((s) => `<option value="${s}">${STATUS_PED[s]}</option>`).join('')}</select>
          </label>
          <label>Entrega prevista<input type="date" name="entrega"></label>
          <label>Forma de envio
            <select name="envio">${Object.entries(ENVIO).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>
          </label>
          <label>Condição de pagamento
            <select name="condicaoPag">${Object.entries(COND_PAG).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>
          </label>
          <label>Ajuste no total (R$)<input type="number" step="0.01" name="ajuste" value="0" data-entrada="recalc"></label>
          <div class="total-box"><span class="pequeno muted">Total do pedido</span><strong id="pedido-total">${brl(0)}</strong></div>
        </div>
        <label>Observações<textarea name="obs" rows="2"></textarea></label>
        <p class="pequeno muted">Dica: se escolher uma etapa fechada (Finalizado ou Enviado), a receita e a baixa do estoque já são registradas na criação.</p>
        <button class="btn bloco" type="submit">Criar pedido</button>
      </form>`, 'modal-l');
    recalc();
  }

  function recalc() {
    const tot = $$('#pedido-linhas .linha-item').reduce((a, l) => {
      const p = Db.find('produtos', l.querySelector('[name=produto]').value);
      const qtd = Math.max(1, parseInt(l.querySelector('[name=qtd]').value, 10) || 1);
      return a + (p ? p.preco * qtd : 0);
    }, 0);
    const ajuste = Number(($('[name=ajuste]') || {}).value) || 0;
    const el = $('#pedido-total');
    if (el) el.textContent = brl(Math.max(0, tot + ajuste));
  }

  forms['novo-pedido'] = (f) => {
    const fd = new FormData(f);
    let clienteId = fd.get('clienteId');
    if (!clienteId || clienteId === '__novo__') {
      if (!String(fd.get('nome') || '').trim()) { toast('Informe o nome do novo cliente.', 'erro'); return; }
      clienteId = salvarCliente({ nome: String(fd.get('nome')).trim(), telefone: fd.get('telefone') }).id;
    }
    const itens = $$('#pedido-linhas .linha-item').map((l) => {
      const p = Db.find('produtos', l.querySelector('[name=produto]').value);
      const qtd = Math.max(1, parseInt(l.querySelector('[name=qtd]').value, 10) || 1);
      return p ? { produtoId: p.id, nome: p.nome, qtd, preco: p.preco, custoUnit: p.custo || 0 } : null;
    }).filter(Boolean);
    if (!itens.length) { toast('Inclua ao menos uma peça no pedido.', 'erro'); return; }
    const total = Math.max(0, itens.reduce((a, i) => a + i.qtd * i.preco, 0) + (Number(fd.get('ajuste')) || 0));
    const alvo = fd.get('status');
    const pedido = Db.save('pedidos', {
      codigo: codigo(), origem: fd.get('origem'), clienteId, itens, total, status: 'orcamento',
      criadoEm: new Date().toISOString(), entregaPrevista: fd.get('entrega') || '', estoqueBaixado: false,
      envio: fd.get('envio') || '', condicaoPag: fd.get('condicaoPag') || '',
      detalhes: { obs: fd.get('obs') || '' },
    });
    if (alvo !== 'orcamento') Regras.mudarStatusPedido(pedido.id, alvo);
    closeModal();
    toast(`Pedido ${pedido.codigo} criado`, 'ok');
    refresh();
  };

  entradas.recalc = () => recalc();

  mudancas['sel-cliente'] = (t) => {
    const campos = document.getElementById('novo-cli-campos');
    if (campos) campos.hidden = t.value !== '__novo__';
  };

  acoes['pedido:novo'] = () => formPedido();
  acoes['pedido:linha'] = () => {
    const prods = Db.all('produtos').filter((p) => p.ativo !== false);
    if (prods.length) $('#pedido-linhas').insertAdjacentHTML('beforeend', linhaPedido(prods));
    recalc();
  };
  acoes['pedido:remover-linha'] = (el) => { el.closest('.linha-item').remove(); recalc(); };

  acoes['pedido:mover'] = (el) => {
    Regras.mudarStatusPedido(el.dataset.id, el.dataset.para);
    toast(`Pedido movido para ${STATUS_PED[el.dataset.para]}`, 'ok');
    refresh();
  };

  /* ---------- Detalhe do pedido: painel amplo com fotos, etapas, edição e exclusão ---------- */

  const fotoPeca = (produtoId) => {
    const prod = Db.find('produtos', produtoId) || {};
    const r = prod.receitaId && Db.find('receitas', prod.receitaId);
    return window.Receitas ? Receitas.capa(r || { nome: prod.nome, cor: prod.cor }, 'item-capa') : '';
  };

  const linkReceitaItem = (i) => (window.Receitas ? Receitas.linksPedido({ itens: [i] }) : '');

  function painelPedido(id, editando = false) {
    const p = Db.find('pedidos', id);
    if (!p) return;
    if (editando) return formPedidoEditar(p);
    const c = Db.find('clientes', p.clienteId) || {};
    const det = p.detalhes || {};
    const ordem = COLUNAS.indexOf(p.status);

    /* — Tab 1: Informações Gerais — */
    const etapas = `<ol class="etapas" aria-label="Etapas do pedido">${COLUNAS.map((s, i) => `
      <li class="${i === ordem ? 'atual' : ''} ${i < ordem ? 'feito' : ''}">
        <button type="button" data-act="pedido:etapa" data-id="${p.id}" data-para="${s}" ${s === p.status ? 'disabled' : ''}>
          <span class="etapa-n">${i + 1}</span>${STATUS_PED[s]}
        </button>
      </li>`).join('')}</ol>`;
    const info = (t, v) => `<div class="pp-info-card"><span class="pp-rot">${t}</span><p>${v}</p></div>`;
    const lancPed = Regras.FECHADOS.includes(p.status) ? Db.all('lancamentos').find((l) => l.origem === 'pedido' && l.refId === p.id) : null;
    const tabGeral = `
      ${etapas}
      <div class="pp-info-grid">
        ${info('Cliente', `<strong>${esc(c.nome || 'Avulso')}</strong>${c.telefone ? `<br><a class="link pp-wa-link" href="${wa(c.telefone)}" target="_blank" rel="noopener"><svg class="pp-wa-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 2C6.477 2 2 6.477 2 12c0 1.89.525 3.66 1.438 5.168L2 22l4.832-1.438A9.955 9.955 0 0 0 12 22c5.523 0 10-4.477 10-10S17.523 2 12 2zm0 18a8 8 0 0 1-4.29-1.24l-.308-.184-2.87.852.852-2.87-.184-.308A8 8 0 1 1 12 20z"/></svg> ${esc(c.telefone)}</a>` : ''}`)}
        ${info('Entrega prevista', p.entregaPrevista ? `<strong>${data(p.entregaPrevista)}</strong> <a href="#/painel" class="link pp-cal-link" title="Ver no calendário">📅</a>` : '<em>Sem data</em>')}
        ${info('Forma de envio', ENVIO[p.envio || ''] || 'Não definido')}
        ${info('Pagamento', `${COND_PAG[p.condicaoPag || ''] || 'Não definido'}<br>${badgePag(p)}`)}
        ${info('Origem', ORIGEM[p.origem] || p.origem)}
        ${lancPed ? info('Recebimento', `<button class="toggle ${lancPed.situacao === 'recebido' ? 'on' : ''}" data-act="lanc:situacao" data-id="${lancPed.id}">${SITUACAO[lancPed.situacao]}</button>`) : ''}
      </div>
      ${det.obs || det.entrega ? `<div class="pp-custo-secao"><h4>Observações</h4><p style="margin:0;line-height:1.5">${esc(det.obs || det.entrega)}</p></div>` : ''}
      ${det.tipoPeca ? `<div class="pp-custo-secao"><h4>Sob medida</h4><p style="margin:0">${esc(det.tipoPeca)}${det.medidas ? '<br>' + esc(det.medidas) : ''}</p></div>` : ''}`;

    /* — Tab 2: Peças & Receitas — */
    const itensHtml = p.itens.map((i) => `
      <div class="item-linha">
        ${fotoPeca(i.produtoId)}
        <div class="item-txt">
          <strong>${esc(i.nome)}</strong>
          <span class="pequeno muted">${i.qtd} × ${brl(i.preco)}</span>
          <div>${linkReceitaItem(i)}</div>
        </div>
        <strong class="item-sub">${brl(i.qtd * i.preco)}</strong>
      </div>`).join('');
    const alertaReceita = p.itens.some((i) => { const pr = Db.find('produtos', i.produtoId); return pr && !pr.receitaId; })
      ? '<div class="alerta-receita"><span>⚠️</span> Uma ou mais peças não possuem receita cadastrada. <a href="#/receitas">Cadastrar receita →</a></div>' : '';
    const tabPecas = `
      <div class="itens-lista">${itensHtml || '<p class="muted">Sem peças.</p>'}</div>
      ${alertaReceita}
      ${window.Receitas ? Receitas.blocoPedido(p) : ''}`;

    /* — Tab 3: Orçamento & Custos — */
    const custoMateriais = p.itens.reduce((a, i) => a + (i.custoUnit || 0) * i.qtd, 0);
    const despesasVinc = Db.all('lancamentos').filter((l) => l.tipo === 'despesa' && l.pedidoId === p.id).reduce((a, l) => a + l.valor, 0);
    const custoTotal = custoMateriais + despesasVinc;
    const lucro = p.total - custoTotal;
    const margemPct = p.total > 0 ? Math.round((lucro / p.total) * 100) : 0;
    const custoItens = p.itens.map((i) => `
      <div class="pp-custo-row">
        <span>${i.qtd}× ${esc(i.nome)}</span>
        <span>${brl(i.qtd * i.preco)}</span>
      </div>`).join('');
    const custoMatItens = p.itens.filter((i) => i.custoUnit > 0).map((i) => `
      <div class="pp-custo-row">
        <span class="pequeno">${i.qtd}× ${esc(i.nome)} (custo)</span>
        <span>${brl(i.custoUnit * i.qtd)}</span>
      </div>`).join('');
    const despItens = Db.all('lancamentos').filter((l) => l.tipo === 'despesa' && l.pedidoId === p.id).map((l) => `
      <div class="pp-custo-row">
        <span class="pequeno">${esc(l.descricao)}</span>
        <span>${brl(l.valor)}</span>
      </div>`).join('');
    const tabCusto = `
      <div class="pp-custo-secao">
        <h4>Receita do pedido</h4>
        ${custoItens}
        <div class="pp-custo-row total"><span>Total cobrado</span><strong>${brl(p.total)}</strong></div>
      </div>
      <div class="pp-custo-secao">
        <h4>Custos</h4>
        ${custoMatItens || '<div class="pp-custo-row"><span class="pequeno muted">Sem custos de material registrados</span><span>—</span></div>'}
        ${despItens}
        <div class="pp-custo-row" style="font-weight:600"><span>Total de custos</span><span>${brl(custoTotal)}</span></div>
      </div>
      <div class="pp-custo-secao" style="background:${lucro >= 0 ? 'rgba(150,176,143,.10)' : 'rgba(176,112,64,.08)'}">
        <h4>Resultado</h4>
        <div class="pp-custo-row total ${lucro >= 0 ? 'positivo' : 'negativo'}">
          <span>Lucro ${margemPct !== 0 ? `(${margemPct}%)` : ''}</span>
          <strong>${brl(lucro)}</strong>
        </div>
      </div>`;

    /* — Tab 4: Histórico — */
    const eventos = [];
    eventos.push({ ico: '📋', tom: 'caramel', txt: 'Pedido criado', data: p.criadoEm });
    if (p.entregaPrevista) eventos.push({ ico: '📅', tom: 'sage', txt: `Entrega prevista: ${data(p.entregaPrevista)}`, data: p.criadoEm });
    if (Regras.FECHADOS.includes(p.status)) eventos.push({ ico: '✅', tom: 'sage', txt: `Status: ${STATUS_PED[p.status]}`, data: p.criadoEm });
    if (lancPed) eventos.push({ ico: '💰', tom: lancPed.situacao === 'recebido' ? 'sage' : 'terra', txt: `Pagamento: ${SITUACAO[lancPed.situacao]}`, data: lancPed.data });
    const tabHist = eventos.length ? `<ul class="pp-hist">${eventos.map((e) => `
      <li>
        <div class="pp-hist-ico ${e.tom}">${e.ico}</div>
        <div class="pp-hist-txt">
          <strong>${e.txt}</strong>
          <small>${data(e.data)}</small>
        </div>
      </li>`).join('')}</ul>` : '<p class="muted">Nenhum evento registrado.</p>';

    openModal(`
      <div class="pp">
        <header class="pp-head">
          <div>
            <span class="tag-tec">PEDIDO ${esc(p.codigo)}</span>
            <h2>${esc(c.nome || 'Cliente avulso')}</h2>
            <p class="muted pequeno">Criado em ${data(p.criadoEm)} · ${badge(STATUS_PED[p.status], TOM_PED[p.status])}</p>
          </div>
          <div class="pp-total"><span class="pp-rot">Total</span><strong>${brl(p.total)}</strong></div>
        </header>
        <nav class="pp-tabs">
          <button class="pp-tab ativo" data-act="pp:tab" data-tab="geral">Informações Gerais</button>
          <button class="pp-tab" data-act="pp:tab" data-tab="pecas">Peças & Receitas</button>
          <button class="pp-tab" data-act="pp:tab" data-tab="custo">Orçamento & Custos</button>
          <button class="pp-tab" data-act="pp:tab" data-tab="hist">Histórico</button>
        </nav>
        <div class="pp-tab-painel ativo" data-painel="geral">${tabGeral}</div>
        <div class="pp-tab-painel" data-painel="pecas">${tabPecas}</div>
        <div class="pp-tab-painel" data-painel="custo">${tabCusto}</div>
        <div class="pp-tab-painel" data-painel="hist">${tabHist}</div>
        <footer class="pp-acoes">
          <button type="button" class="btn ghost perigo btn-ico" data-act="pedido:excluir" data-id="${p.id}" title="Excluir pedido">${ICO_ACAO.excluir}</button>
          <button type="button" class="btn btn-ico" data-act="pedido:editar" data-id="${p.id}" title="Editar pedido">${ICO_ACAO.editar}</button>
        </footer>
      </div>`, 'modal-pedido');
  }

  function formPedidoEditar(p) {
    const prods = Db.all('produtos').filter((x) => x.ativo !== false || p.itens.some((i) => i.produtoId === x.id));
    const clientes = Db.all('clientes');
    const det = p.detalhes || {};
    const linhas = p.itens.map((i) => `
      <div class="linha-item">
        <select name="produto" data-entrada="recalc">${prods.map((x) => `<option value="${x.id}" ${x.id === i.produtoId ? 'selected' : ''}>${esc(x.nome)} — ${brl(x.preco)}</option>`).join('')}</select>
        <input type="number" name="qtd" min="1" value="${i.qtd}" class="qtd" data-entrada="recalc" aria-label="Quantidade">
        <button type="button" class="link danger" data-act="pedido:remover-linha">remover</button>
      </div>`).join('');
    const ajuste = p.total - p.itens.reduce((a, i) => a + i.qtd * i.preco, 0);
    openModal(`
      <div class="pp">
        <header class="pp-head">
          <div>
            <span class="tag-tec">EDITAR · ${esc(p.codigo)}</span>
            <h2>Editar pedido</h2>
            <p class="muted pequeno">As alterações em peças e valores atualizam estoque e receita automaticamente.</p>
          </div>
        </header>
        <form class="form" data-form="pedido-editar">
          <input type="hidden" name="id" value="${p.id}">
          <div class="grid-2">
            <label>Cliente<select name="clienteId" data-mudanca="sel-cliente">${clientes.map((c) => `<option value="${c.id}" ${c.id === p.clienteId ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}<option value="__novo__">＋ Criar novo cliente</option></select></label>
            <label>Origem<select name="origem">${Object.entries(ORIGEM).map(([v, t]) => `<option value="${v}" ${v === p.origem ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label>Etapa<select name="status">${COLUNAS.map((s) => `<option value="${s}" ${s === p.status ? 'selected' : ''}>${STATUS_PED[s]}</option>`).join('')}</select></label>
            <label>Entrega prevista<input type="date" name="entrega" value="${p.entregaPrevista || ''}"></label>
            <label>Forma de envio<select name="envio">${Object.entries(ENVIO).map(([v, t]) => `<option value="${v}" ${v === (p.envio || '') ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label>Condição de pagamento<select name="condicaoPag">${Object.entries(COND_PAG).map(([v, t]) => `<option value="${v}" ${v === (p.condicaoPag || '') ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          </div>
          <fieldset class="bloco-campo" id="novo-cli-campos" hidden>
            <legend>NOVO CLIENTE</legend>
            <div class="grid-2">
              <label>Nome *<input name="nome" placeholder="Nome da cliente"></label>
              <label>WhatsApp<input name="telefone" inputmode="tel" placeholder="(11) 99999-0000"></label>
            </div>
          </fieldset>
          <fieldset class="bloco-campo">
            <legend>Peças</legend>
            <div id="pedido-linhas">${linhas || ''}</div>
            <button type="button" class="link" data-act="pedido:linha">+ incluir peça</button>
          </fieldset>
          <div class="grid-2">
            <label>Ajuste no total (R$)<input type="number" step="0.01" name="ajuste" value="${ajuste.toFixed(2)}" data-entrada="recalc"></label>
            <div class="total-box"><span class="pequeno muted">Total do pedido</span><strong id="pedido-total">${brl(p.total)}</strong></div>
          </div>
          <label>Observações<textarea name="obs" rows="2">${esc(det.obs || '')}</textarea></label>
          <div class="pp-acoes">
            <button type="button" class="btn ghost" data-act="pedido:ver" data-id="${p.id}">Cancelar</button>
            <button class="btn" type="submit">Salvar alterações</button>
          </div>
        </form>
      </div>`, 'modal-pedido');
  }

  forms['pedido-editar'] = (f) => {
    const fd = new FormData(f);
    const id = String(fd.get('id'));
    const p = Db.find('pedidos', id);
    if (!p) return;
    const itens = $$('#pedido-linhas .linha-item').map((l) => {
      const prod = Db.find('produtos', l.querySelector('[name=produto]').value);
      const qtd = Math.max(1, parseInt(l.querySelector('[name=qtd]').value, 10) || 1);
      return prod ? { produtoId: prod.id, nome: prod.nome, qtd, preco: prod.preco, custoUnit: prod.custo || 0 } : null;
    }).filter(Boolean);
    if (!itens.length) { toast('Inclua ao menos uma peça no pedido.', 'erro'); return; }
    const total = Math.max(0, itens.reduce((a, i) => a + i.qtd * i.preco, 0) + (Number(fd.get('ajuste')) || 0));
    const novoStatus = fd.get('status');
    let clienteIdEdit = fd.get('clienteId');
    if (clienteIdEdit === '__novo__') {
      const nomeNovo = String(fd.get('nome') || '').trim();
      if (!nomeNovo) { toast('Informe o nome do novo cliente.', 'erro'); return; }
      clienteIdEdit = salvarCliente({ nome: nomeNovo, telefone: fd.get('telefone') }).id;
    }
    const eraFechado = Regras.FECHADOS.includes(p.status);
    // Se já estava fechado, desfaz estoque e receita antes de mudar as peças; depois reaplica.
    if (eraFechado) Regras.mudarStatusPedido(id, 'orcamento');
    Db.save('pedidos', {
      id, clienteId: clienteIdEdit || p.clienteId, origem: fd.get('origem'), itens, total,
      entregaPrevista: fd.get('entrega') || '', envio: fd.get('envio') || '', condicaoPag: fd.get('condicaoPag') || '',
      detalhes: { ...(p.detalhes || {}), obs: fd.get('obs') || '' },
    });
    if (novoStatus !== Db.find('pedidos', id).status) Regras.mudarStatusPedido(id, novoStatus);
    else if (Regras.FECHADOS.includes(novoStatus)) {
      Db.all('lancamentos').filter((l) => l.origem === 'pedido' && l.refId === id).forEach((l) => Db.save('lancamentos', { id: l.id, valor: total }));
    }
    closeModal();
    toast('Pedido atualizado', 'ok');
    refresh();
  };

  acoes['pp:tab'] = (el) => {
    const tab = el.dataset.tab;
    document.querySelectorAll('.pp-tab').forEach((t) => t.classList.toggle('ativo', t === el));
    document.querySelectorAll('.pp-tab-painel').forEach((p) => p.classList.toggle('ativo', p.dataset.painel === tab));
  };

  acoes['pedido:ver'] = (el) => painelPedido(el.dataset.id);
  acoes['pedido:editar'] = (el) => painelPedido(el.dataset.id, true);

  acoes['pedido:etapa'] = (el) => {
    const id = el.dataset.id;
    Regras.mudarStatusPedido(id, el.dataset.para);
    toast(`Pedido movido para ${STATUS_PED[el.dataset.para]}`, 'ok');
    refresh();
    painelPedido(id);
  };

  acoes['pedido:excluir'] = (el) => {
    const p = Db.find('pedidos', el.dataset.id);
    if (!p) return;
    const aviso = Regras.FECHADOS.includes(p.status) ? ' A receita dele também será removida e o estoque devolvido.' : '';
    UI.confirmar(`Excluir o pedido ${p.codigo}?${aviso}`, () => {
      Regras.excluirPedido(p.id);
      closeModal();
      toast('Pedido excluído');
      refresh();
    }, 'Excluir pedido');
  };

  /* ---------- Faturamento (dinheiro que entrou por vendas e entradas) ---------- */

  const mesesOpcoes = (atual) => Array.from({ length: 12 }, (_, i) => Db.ymAnterior(Db.ymAtual(), i))
    .map((ym) => `<option value="${ym}" ${ym === atual ? 'selected' : ''}>${UI.mesNome(ym)}</option>`).join('');

  UI.modulos.faturamento = {
    titulo: 'Faturamento',
    render(_p, qs) {
      const ym = qs.get('mes') || Db.ymAtual();
      const lanc = Db.all('lancamentos').filter((l) => l.tipo === 'receita' && l.data.startsWith(ym)).sort((a, b) => b.data.localeCompare(a.data));
      const total = lanc.reduce((a, l) => a + l.valor, 0);
      const recebido = lanc.filter((l) => l.situacao === 'recebido').reduce((a, l) => a + l.valor, 0);
      const pendente = total - recebido;
      const vendasPedido = lanc.filter((l) => l.origem === 'pedido');
      const ticket = vendasPedido.length ? vendasPedido.reduce((a, l) => a + l.valor, 0) / vendasPedido.length : 0;
      const porMes = Array.from({ length: 12 }, (_, i) => Db.ymAnterior(Db.ymAtual(), i)).reverse()
        .map((m) => ({ nome: UI.mesNome(m), valor: Fin.resumo(m).receitas }));
      const porCat = Fin.porCategoria(ym, 'receita').map((c) => ({ nome: c.nome, valor: c.valor }));

      return pagina({
        titulo: 'Faturamento',
        sub: `Entradas de ${UI.mesNome(ym)}`,
        acoesHtml: `<label class="seletor">Mês <select data-mudanca="mes" data-pagina="faturamento">${mesesOpcoes(ym)}</select></label>`,
        dica: `As receitas (dinheiro que entra) aparecem aqui de duas formas: <strong>vendas de pedidos fechados</strong> (automáticas) e <strong>entradas manuais</strong>, como feiras, em <a href="#/financeiro">Lançamentos</a>. Use <em>Recebido</em> ou <em>Pendente</em> na tabela para controlar o que ainda falta receber.`,
        corpo: `
        <div class="kpis">
          ${kpi({ rotulo: 'Total de receitas', valor: brl(total), tom: 'sage' })}
          ${kpi({ rotulo: 'Recebido', valor: brl(recebido), ajuda: total ? Math.round((recebido / total) * 100) + '% do total' : '' })}
          ${kpi({ rotulo: 'Pendente', valor: brl(pendente), tom: pendente > 0 ? 'terra' : '' })}
          ${kpi({ rotulo: 'Ticket médio', valor: brl(ticket), ajuda: `${vendasPedido.length} venda(s) de pedido` })}
        </div>
        <div class="grid-2">
          ${card('Receita por mês (12 meses)', barrasH(porMes, brl, 'caramel'))}
          ${card('Receita por categoria', barrasH(porCat, brl, 'sage'))}
        </div>
        ${card('Lançamentos do mês', lanc.length ? `
          <div class="tabela-wrap"><table class="tbl">
            <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Origem</th><th class="dir">Valor</th><th>Situação</th></tr></thead>
            <tbody>${lanc.map((l) => `<tr>
              <td>${data(l.data)}</td>
              <td>${esc(l.descricao)}</td>
              <td>${esc(l.categoria)}</td>
              <td>${l.origem === 'pedido' ? `<a href="#/pedidos" class="link-suave">Pedido</a>` : l.origem === 'manual' ? 'Manual' : esc(l.origem)}</td>
              <td class="dir"><strong>${brl(l.valor)}</strong></td>
              <td><button class="toggle ${l.situacao === 'recebido' ? 'on' : ''}" data-act="lanc:situacao" data-id="${l.id}">${SITUACAO[l.situacao]}</button></td>
            </tr>`).join('')}</tbody>
          </table></div>` : vazio('Nenhuma receita neste mês.', '<a class="btn ghost" href="#/pedidos">Ir para Pedidos</a>'))}`,
      });
    },
  };

  mudancas.mes = (t) => { location.hash = `#/${t.dataset.pagina}?mes=${t.value}`; };

  /* ---------- Clientes ---------- */

  UI.modulos.clientes = {
    titulo: 'Clientes',
    render() {
      const clientes = Db.all('clientes');
      const linhas = clientes.map((c) => {
        const peds = Db.all('pedidos').filter((p) => p.clienteId === c.id);
        const fechados = peds.filter((p) => Regras.FECHADOS.includes(p.status));
        const total = fechados.reduce((a, p) => a + p.total, 0);
        return `<tr data-busca="${esc((c.nome + ' ' + (c.telefone || '')).toLowerCase())}">
          <td><strong>${esc(c.nome)}</strong><div class="pequeno muted">${esc(c.email || '')}</div></td>
          <td>${esc(c.telefone || '—')}</td>
          <td>${peds.length}</td>
          <td class="dir">${brl(total)}</td>
          <td class="acoes"><button class="link btn-ico" data-act="cli:ver" data-id="${c.id}" title="Histórico">${ICO_ACAO.historico}</button> <button class="link btn-ico" data-act="cli:editar" data-id="${c.id}" title="Editar">${ICO_ACAO.editar}</button> <button class="link perigo btn-ico" data-act="cli:excluir" data-id="${c.id}" title="Excluir">${ICO_ACAO.excluir}</button></td>
        </tr>`;
      }).join('');
      return pagina({
        titulo: 'Clientes',
        sub: `${clientes.length} cliente(s) cadastrado(s)`,
        acoesHtml: `${buscaTabela('#tb-clientes', 'Buscar nome ou telefone')}<button class="btn" data-act="cli:novo">+ Novo cliente</button>`,
        dica: `Cadastre quem compra com você. O valor <strong>total concluído</strong> soma apenas pedidos finalizados ou enviados. O <em>Histórico</em> mostra todos os pedidos da cliente.`,
        corpo: clientes.length ? `<div class="tabela-wrap"><table class="tbl">
          <thead><tr><th>Nome</th><th>WhatsApp</th><th>Pedidos</th><th class="dir">Total concluído</th><th></th></tr></thead>
          <tbody id="tb-clientes">${linhas}</tbody></table></div>`
          : vazio('Nenhum cliente ainda. Eles são criados automaticamente nos pedidos, ou você pode cadastrar agora.'),
      });
    },
  };

  function formCliente(c = {}) {
    openModal(`
      <h2>${c.id ? 'Editar cliente' : 'Novo cliente'}</h2>
      <form class="form" data-form="cliente">
        <input type="hidden" name="id" value="${esc(c.id)}">
        <label>Nome *<input name="nome" required value="${esc(c.nome)}"></label>
        <div class="grid-2">
          <label>WhatsApp<input name="telefone" inputmode="tel" value="${esc(c.telefone)}"></label>
          <label>E-mail<input type="email" name="email" value="${esc(c.email)}"></label>
        </div>
        <label>Endereço<input name="endereco" value="${esc(c.endereco)}"></label>
        <label>Observações<textarea name="obs" rows="3">${esc(c.obs)}</textarea></label>
        <button class="btn bloco" type="submit">Salvar cliente</button>
      </form>`);
  }

  acoes['cli:novo'] = () => formCliente();
  acoes['cli:editar'] = (el) => formCliente(Db.find('clientes', el.dataset.id) || {});
  forms.cliente = (f) => {
    const fd = new FormData(f);
    const id = fd.get('id');
    Db.save('clientes', {
      nome: String(fd.get('nome')).trim(), telefone: fd.get('telefone') || '', email: fd.get('email') || '',
      endereco: fd.get('endereco') || '', obs: fd.get('obs') || '', ...(id ? { id } : {}),
    });
    closeModal();
    toast('Cliente salvo', 'ok');
    refresh();
  };

  acoes['cli:ver'] = (el) => {
    const c = Db.find('clientes', el.dataset.id);
    if (!c) return;
    const peds = Db.all('pedidos').filter((p) => p.clienteId === c.id).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
    openModal(`
      <h2>${esc(c.nome)}</h2>
      <p class="muted pequeno">${esc(c.telefone || 'Sem telefone')}${c.email ? ' · ' + esc(c.email) : ''}</p>
      <div class="row gap wrap">
        ${c.telefone ? `<a class="btn ghost" href="${wa(c.telefone)}" target="_blank" rel="noopener">Chamar no WhatsApp</a>` : ''}
        <button class="btn ghost btn-ico" data-act="cli:editar" data-id="${c.id}" title="Editar dados">${ICO_ACAO.editar}</button>
      </div>
      <h3 class="mt">Histórico de pedidos</h3>
      ${peds.length ? `<ul class="lista">${peds.map((p) => `<li><span><strong>${p.codigo}</strong> · ${esc(resumoItens(p))}</span><span class="pequeno">${badge(STATUS_PED[p.status], TOM_PED[p.status])} ${brl(p.total)}</span></li>`).join('')}</ul>`
        : '<p class="muted">Sem pedidos ainda.</p>'}`, 'modal-l');
  };

  acoes['cli:excluir'] = (el) => {
    const c = Db.find('clientes', el.dataset.id);
    if (!c) return;
    const peds = Db.all('pedidos').filter((p) => p.clienteId === c.id);
    if (peds.length) {
      toast(`"${c.nome}" tem ${peds.length} pedido(s) vinculado(s). Exclua os pedidos primeiro ou edite o cliente.`, 'erro');
      return;
    }
    confirmar(`Excluir a cliente "${c.nome}"? Essa ação não pode ser desfeita.`, () => {
      Db.remove('clientes', c.id);
      closeModal();
      toast('Cliente excluída');
      refresh();
    }, 'Excluir cliente');
  };

  /* Ações de lançamento compartilhadas (usadas também em Receitas) */
  acoes['lanc:situacao'] = (el) => {
    const l = Db.find('lancamentos', el.dataset.id);
    if (!l) return;
    const proximo = l.tipo === 'receita'
      ? (l.situacao === 'recebido' ? 'pendente' : 'recebido')
      : (l.situacao === 'pago' ? 'pendente' : 'pago');
    Db.save('lancamentos', { id: l.id, situacao: proximo });
    refresh();
  };
})();
