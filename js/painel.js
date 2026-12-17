/* Painel: visão geral do mês, alertas e mapa do sistema */
(function () {
  const { brl, data, kpi, pagina, card, graficoMensal, barrasH, badge, STATUS_PED, TOM_PED, esc, ICO, acoes, refresh } = UI;

  /* Logo da marca */
  function logoHero() {
    return `<img src="assets/logo-siena.jpg" alt="Siena Crochê" class="painel-logo">`;
  }

  /* Mapa rápido: cada módulo como card clicável */
  function mapaModulos() {
    const modulos = [
      { href: '#/pedidos', nome: 'Pedidos', desc: 'Kanban de vendas', tom: 'caramel', ico: ICO.pedidos },
      { href: '#/receitas', nome: 'Receitas', desc: 'Tutoriais de peças', tom: 'sage', ico: ICO.receitas },
      { href: '#/pecas', nome: 'Peças', desc: 'Estoque e catálogo', tom: 'ink', ico: ICO.pecas },
      { href: '#/estoque', nome: 'Materiais', desc: 'Fios e insumos', tom: 'gold', ico: ICO.estoque },
      { href: '#/compras', nome: 'Compras', desc: 'Reposições', tom: 'terra', ico: ICO.compras },
      { href: '#/faturamento', nome: 'Faturamento', desc: 'Receitas do mês', tom: 'sage', ico: ICO.faturamento },
      { href: '#/financeiro', nome: 'Lançamentos', desc: 'Entradas e saídas', tom: 'caramel', ico: ICO.financeiro },
      { href: '#/clientes', nome: 'Clientes', desc: 'Base de contatos', tom: 'gold', ico: ICO.clientes },
    ];
    return `<div class="modulos-grid">${modulos.map((m) => `
      <a href="${m.href}" class="mod-card">
        <span class="mod-ico tom-${m.tom}">${m.ico}</span>
        <div class="mod-txt"><strong>${m.nome}</strong><small>${m.desc}</small></div>
      </a>`).join('')}</div>`;
  }

  /* Calendário de entregas (usado tanto no painel mini quanto na página completa) */
  function calendarioEntregas(fullPage) {
    const hoje = Db.hoje();
    const [anoStr, mesStr] = hoje.split('-');
    let ano = parseInt(anoStr, 10), mes = parseInt(mesStr, 10) - 1;
    const calEl = document.querySelector('[data-cal-ano]');
    if (calEl) { ano = +calEl.dataset.calAno; mes = +calEl.dataset.calMes; }
    const primeiro = new Date(ano, mes, 1);
    const ultimo = new Date(ano, mes + 1, 0);
    const diasMes = ultimo.getDate();
    const inicioSem = primeiro.getDay();
    const ymFmt = `${ano}-${String(mes + 1).padStart(2, '0')}`;
    const nomeMes = primeiro.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });

    const pedidos = Db.all('pedidos').filter((p) => p.entregaPrevista && p.entregaPrevista.startsWith(ymFmt));
    const porDia = {};
    pedidos.forEach((p) => {
      const d = parseInt(p.entregaPrevista.split('-')[2], 10);
      if (!porDia[d]) porDia[d] = [];
      porDia[d].push(p);
    });

    const semanas = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    let cells = semanas.map((s) => `<span class="cal-head">${s}</span>`).join('');
    for (let i = 0; i < inicioSem; i++) cells += '<span class="cal-vazio"></span>';
    for (let d = 1; d <= diasMes; d++) {
      const dStr = `${ymFmt}-${String(d).padStart(2, '0')}`;
      const isHoje = dStr === hoje;
      const peds = porDia[d];
      let evts = '';
      if (peds) {
        evts = peds.slice(0, 3).map((p) => {
          const cli = Db.find('clientes', p.clienteId) || {};
          const atrasado = dStr < hoje && !Regras.FECHADOS.includes(p.status);
          /* Busca imagem da primeira peça do pedido */
          const primeiraImagem = (p.itens || []).reduce((img, it) => {
            if (img) return img;
            const pc = Db.find('produtos', it.produtoId);
            return pc && pc.foto ? pc.foto : '';
          }, '');
          return `<a href="#/pedidos?id=${p.id}" class="cal-evento ${atrasado ? 'cal-atrasado' : ''}" title="${esc(p.codigo)}">
            ${primeiraImagem ? `<img class="cal-ev-img" src="${esc(primeiraImagem)}" alt="">` : ''}
            <span class="cal-ev-nome">${esc(cli.nome || p.codigo)}</span>
          </a>`;
        }).join('');
        if (peds.length > 3) evts += `<span class="cal-ev-mais">+${peds.length - 3}</span>`;
      }
      cells += `<span class="cal-dia ${isHoje ? 'hoje' : ''} ${peds ? 'com-entrega' : ''}"><span class="cal-num">${d}</span>${evts ? `<span class="cal-eventos">${evts}</span>` : ''}</span>`;
    }
    const prevMes = mes === 0 ? 11 : mes - 1;
    const prevAno = mes === 0 ? ano - 1 : ano;
    const nextMes = mes === 11 ? 0 : mes + 1;
    const nextAno = mes === 11 ? ano + 1 : ano;

    return `
      <div class="cal-wrap ${fullPage ? 'cal-full' : ''}" data-cal-ano="${ano}" data-cal-mes="${mes}">
        <div class="cal-nav">
          <button class="link" data-act="cal:nav" data-ano="${prevAno}" data-mes="${prevMes}">← </button>
          <strong>${nomeMes}</strong>
          <button class="link" data-act="cal:nav" data-ano="${nextAno}" data-mes="${nextMes}"> →</button>
        </div>
        <div class="cal-grid">${cells}</div>
        <div class="cal-legenda"><span class="cal-ev-leg"></span> Entrega <span class="cal-ev-leg cal-atrasado"></span> Atrasado</div>
      </div>`;
  }

  function passos() {
    return [
      ['Cadastrar fornecedores', 'Fornecedores', Db.all('fornecedores').length > 0],
      ['Cadastrar materiais e fios', 'Materiais', Db.all('materiais').length > 0],
      ['Cadastrar as peças do catálogo', 'Peças e estoque', Db.all('produtos').length > 0],
      ['Registrar uma compra (aumenta o estoque)', 'Compras', Db.all('compras').length > 0],
      ['Criar e fechar o primeiro pedido', 'Pedidos', Db.all('pedidos').some((p) => Regras.FECHADOS.includes(p.status))],
    ];
  }

  UI.modulos.painel = {
    titulo: 'Painel',
    render() {
      const ym = Db.ymAtual();
      const r = Fin.resumo(ym);
      const serie = Fin.serie(6);
      const pedidos = Db.all('pedidos');
      const abertos = pedidos.filter((p) => p.status === 'orcamento' || p.status === 'producao');
      const hoje = Db.hoje();
      const atrasados = abertos.filter((p) => p.entregaPrevista && p.entregaPrevista < hoje);
      const proximas = abertos.filter((p) => p.entregaPrevista).sort((a, b) => a.entregaPrevista.localeCompare(b.entregaPrevista)).slice(0, 5);
      const unidades = Db.all('produtos').filter((p) => p.status === 'pronta').reduce((a, p) => a + (Number(p.estoque) || 0), 0);
      const baixos = Db.all('materiais').filter((m) => Number(m.quantidade) <= Number(m.minimo));
      const top = Fin.vendasPorPeca(ym + '-01').slice(0, 5).map((v) => ({ nome: v.nome, valor: v.qtd }));
      const lista = passos();
      const feitos = lista.filter((x) => x[2]).length;

      const hero = `
      <section class="painel-hero">
        <div class="painel-hero-txt">
          <h1>Olá! Bem-vinda ao Siena Gestão</h1>
          <p>Seu ateliê organizado em um só lugar.<br>
          <strong style="color:var(--caramel)">${abertos.length}</strong> pedidos em andamento · <strong style="color:#96B08F">${unidades}</strong> peças prontas · ${UI.mesNome(ym)}</p>
        </div>
        <div class="painel-hero-ilust">${logoHero()}</div>
      </section>`;

      const kpis = `
      <div class="kpis">
        ${kpi({ rotulo: 'Receitas do mês', valor: brl(r.receitas), ajuda: 'Vendas e outras entradas', tom: 'sage' })}
        ${kpi({ rotulo: 'Despesas do mês', valor: brl(r.despesas), ajuda: 'Compras e custos fixos', tom: 'terra' })}
        ${kpi({ rotulo: 'Lucro do mês', valor: brl(r.lucro), ajuda: r.lucro >= 0 ? 'No azul' : 'No vermelho', tom: r.lucro >= 0 ? 'sage' : 'terra' })}
        ${kpi({ rotulo: 'A receber', valor: brl(r.aReceber), ajuda: 'Lançamentos pendentes' })}
        ${kpi({ rotulo: 'Peças prontas', valor: unidades, ajuda: 'Unidades em estoque' })}
        ${kpi({ rotulo: 'Pedidos em produção', valor: abertos.length, ajuda: atrasados.length ? `${atrasados.length} com prazo vencido` : 'Dentro do prazo', tom: atrasados.length ? 'terra' : '' })}
      </div>`;

      const alertas = [];
      atrasados.forEach((p) => alertas.push(`Pedido <strong>${p.codigo}</strong> passou do prazo (${data(p.entregaPrevista)}).`));
      baixos.forEach((m) => alertas.push(`<strong>${esc(m.nome)}</strong> está em ${m.quantidade} ${esc(m.unidade)} (mínimo ${m.minimo}).`));
      Db.all('produtos').filter((p) => p.ativo !== false && !p.receitaId).forEach((p) => alertas.push(`<strong>${esc(p.nome)}</strong> ainda não tem receita cadastrada.`));

      const corpo = `
      ${hero}
      ${kpis}
      <h2 style="margin:4px 0 12px;font-size:1.1rem;">Acesso rápido</h2>
      ${mapaModulos()}
      <div class="grid-principal">
        ${card('Receitas x despesas', graficoMensal(serie), `<span class="muted pequeno">Últimos 6 meses</span>`)}
        ${card('Alertas', alertas.length
          ? `<ul class="alertas">${alertas.map((a) => `<li>${a}</li>`).join('')}</ul>`
          : '<p class="muted">Nenhum alerta. Tudo em ordem.</p>')}
      </div>
      <div class="grid-2">
        ${card('Calendário de entregas', calendarioEntregas())}
        ${card('Peças mais vendidas no mês', barrasH(top, (v) => `${v} un.`))}
      </div>
      <div class="grid-2">
        ${card('Próximas entregas', proximas.length
          ? `<ul class="lista">${proximas.map((p) => `<li><span><strong>${p.codigo}</strong> ${badge(STATUS_PED[p.status], TOM_PED[p.status])}</span><span class="pequeno">${data(p.entregaPrevista)}</span></li>`).join('')}</ul>`
          : '<p class="muted">Nenhuma entrega agendada.</p>')}
      </div>
      ${feitos < lista.length ? card('Primeiros passos', `
        <p class="muted">Siga estes passos para deixar o sistema pronto para o dia a dia (${feitos} de ${lista.length} concluídos).</p>
        <ol class="passos">${lista.map(([txt, onde, ok]) => `
          <li class="${ok ? 'feito' : ''}"><span class="check">${ok ? '✓' : ''}</span><div><strong>${txt}</strong><br><a href="#/${onde === 'Fornecedores' ? 'fornecedores' : onde === 'Materiais' ? 'estoque' : onde === 'Peças e estoque' ? 'pecas' : onde === 'Compras' ? 'compras' : 'pedidos'}">Ir para ${onde} →</a></div></li>`).join('')}
        </ol>`) : ''}`;

      return pagina({
        titulo: '',
        sub: '',
        acoesHtml: `<a class="btn" href="#/pedidos?novo=1">+ Novo pedido</a>`,
        corpo,
      });
    },
  };
  /* ====== Página completa do calendário ====== */
  UI.modulos.calendario = {
    titulo: 'Calendário de entregas',
    render() {
      const hoje = Db.hoje();
      const pedidos = Db.all('pedidos').filter((p) => p.entregaPrevista);
      const abertos = pedidos.filter((p) => !Regras.FECHADOS.includes(p.status));
      const atrasados = abertos.filter((p) => p.entregaPrevista < hoje);
      const esteMes = abertos.filter((p) => p.entregaPrevista.startsWith(hoje.slice(0, 7)));

      return pagina({
        titulo: 'Calendário de entregas',
        sub: 'Visualize todas as entregas do mês',
        acoesHtml: `<a class="btn ghost" href="#/painel">Painel</a>`,
        corpo: `
          <div class="kpis">
            ${kpi({ rotulo: 'Entregas este mês', valor: esteMes.length, tom: 'sage' })}
            ${kpi({ rotulo: 'Atrasados', valor: atrasados.length, tom: atrasados.length ? 'terra' : 'sage' })}
            ${kpi({ rotulo: 'Total agendado', valor: abertos.length })}
          </div>
          ${calendarioEntregas(true)}`,
      });
    },
  };

  /* Navegação do calendário */
  acoes['cal:nav'] = (el) => {
    const wrap = document.querySelector('.cal-wrap');
    if (wrap) { wrap.dataset.calAno = el.dataset.ano; wrap.dataset.calMes = el.dataset.mes; }
    refresh();
  };
})();
