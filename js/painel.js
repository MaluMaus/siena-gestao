/* Painel: visão geral do mês, alertas e mapa do sistema */
(function () {
  const { brl, data, kpi, pagina, card, graficoMensal, barrasH, badge, STATUS_PED, TOM_PED, esc, ICO } = UI;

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
        ${card('Próximas entregas', proximas.length
          ? `<ul class="lista">${proximas.map((p) => `<li><span><strong>${p.codigo}</strong> ${badge(STATUS_PED[p.status], TOM_PED[p.status])}</span><span class="pequeno">${data(p.entregaPrevista)}</span></li>`).join('')}</ul>`
          : '<p class="muted">Nenhuma entrega agendada.</p>')}
        ${card('Peças mais vendidas no mês', barrasH(top, (v) => `${v} un.`))}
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
})();
