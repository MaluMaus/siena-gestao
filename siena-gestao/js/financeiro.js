/* Financeiro: lançamentos, fluxo mensal, exportação e Configurações (com backup) */
(function () {
  const { $, esc, brl, data, kpi, pagina, card, badge, vazio, barrasH, graficoMensal, buscaTabela, ICO_ACAO, toast, openModal, closeModal, refresh, acoes, forms, mudancas, SITUACAO } = UI;

  const CATS_RECEITA = ['Vendas', 'Feiras', 'Outras receitas'];
  const CATS_DESPESA = ['Materiais', 'Custos fixos', 'Embalagem', 'Marketing', 'Equipamentos', 'Outras despesas'];

  const mesesOpcoes = (atual) => Array.from({ length: 12 }, (_, i) => Db.ymAnterior(Db.ymAtual(), i))
    .map((ym) => `<option value="${ym}" ${ym === atual ? 'selected' : ''}>${UI.mesNome(ym)}</option>`).join('');

  /* ---------- Lançamentos ---------- */

  UI.modulos.financeiro = {
    titulo: 'Financeiro',
    render(_p, qs) {
      const ym = qs.get('mes') || Db.ymAtual();
      const tipo = qs.get('tipo') || 'todos';
      const r = Fin.resumo(ym);
      let lista = Fin.doMes(ym);
      if (tipo !== 'todos') lista = lista.filter((l) => l.tipo === tipo);
      const catRec = Fin.porCategoria(ym, 'receita');
      const catDes = Fin.porCategoria(ym, 'despesa');
      const link = (t, nome) => `<a href="#/financeiro?mes=${ym}&tipo=${t}" class="${tipo === t ? 'ativa' : ''}">${nome}</a>`;

      const tabela = lista.length ? `
        <div class="tabela-wrap"><table class="tbl">
          <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Venda</th><th class="dir">Valor</th><th>Situação</th><th></th></tr></thead>
          <tbody id="tb-lanc">${lista.map((l) => {
            const venda = l.pedidoId ? Db.find('pedidos', l.pedidoId) : null;
            return `
            <tr data-busca="${esc((l.descricao + ' ' + l.categoria + ' ' + (venda ? venda.codigo : '')).toLowerCase())}">
              <td>${data(l.data)}</td>
              <td><span class="seta ${l.tipo}"></span>${esc(l.descricao)}${l.origem !== 'manual' ? `<div class="pequeno muted">${l.origem === 'pedido' ? 'Venda de pedido' : 'Compra de fornecedor'}</div>` : ''}${l.comprovante ? `<button class="link pequeno" data-act="lanc:comprovante" data-id="${l.id}" style="display:block;margin-top:4px">📎 Ver comprovante</button>` : ''}</td>
              <td>${esc(l.categoria)}</td>
              <td>${venda ? `<a href="#/pedidos" data-act="pedido:ver" data-id="${venda.id}" class="badge tom-caramel" style="cursor:pointer">${esc(venda.codigo)}</a>` : '<span class="muted pequeno">—</span>'}</td>
              <td class="dir ${l.tipo === 'receita' ? 'texto-ok' : 'texto-perigo'}"><strong>${l.tipo === 'receita' ? '+' : '−'} ${brl(l.valor)}</strong></td>
              <td><button class="toggle ${Fin.recebido(l) ? 'on' : ''}" data-act="lanc:situacao" data-id="${l.id}" title="Clique para alternar">${SITUACAO[l.situacao]}</button></td>
              <td class="acoes">${l.origem === 'manual'
                ? `<button class="link btn-ico" data-act="lanc:editar" data-id="${l.id}" title="Editar">${ICO_ACAO.editar}</button> <button class="link perigo btn-ico" data-act="lanc:excluir" data-id="${l.id}" title="Excluir">${ICO_ACAO.excluir}</button>`
                : `<span class="pequeno muted">automático</span>`}</td>
            </tr>`; }).join('')}</tbody></table></div>`
        : vazio('Nenhum lançamento neste mês. Vendas e compras aparecem aqui automaticamente.', '<button class="btn" data-act="lanc:novo">+ Lançamento manual</button>');

      return pagina({
        titulo: 'Financeiro',
        sub: `Entradas, saídas e saldo de ${UI.mesNome(ym)}`,
        acoesHtml: `<label class="seletor">Mês <select data-mudanca="mes" data-pagina="financeiro">${mesesOpcoes(ym)}</select></label>
          <button class="btn ghost" data-act="fin:csv" data-ym="${ym}">Exportar CSV</button>
          <button class="btn" data-act="lanc:novo">+ Lançamento</button>`,
        dica: `Este é o <strong>livro-caixa</strong>. <strong>Receitas</strong> e <strong>despesas</strong> do mês somam o <em>lucro</em> (regime de competência: vale a data da venda ou da compra). <strong>A receber</strong> e <strong>a pagar</strong> mostram tudo o que ainda está pendente, de qualquer mês. Clique na <em>situação</em> para marcar como recebido ou pago. Lançamentos de vendas e compras são automáticos; os manuais (aluguel, energia, feiras) você cria aqui.`,
        corpo: `
        <div class="kpis">
          ${kpi({ rotulo: 'Receitas', valor: brl(r.receitas), tom: 'sage' })}
          ${kpi({ rotulo: 'Despesas', valor: brl(r.despesas), tom: 'terra' })}
          ${kpi({ rotulo: 'Lucro do mês', valor: brl(r.lucro), ajuda: r.receitas ? Math.round(r.lucro / r.receitas * 100) + '% da receita' : '', tom: r.lucro >= 0 ? 'sage' : 'terra' })}
          ${kpi({ rotulo: 'A receber', valor: brl(r.aReceber), ajuda: 'Todos os meses' })}
          ${kpi({ rotulo: 'A pagar', valor: brl(r.aPagar), ajuda: 'Todos os meses', tom: r.aPagar > 0 ? 'terra' : '' })}
        </div>
        <div class="grid-principal">
          ${card('Receitas x despesas', graficoMensal(Fin.serie(6)), '<span class="muted pequeno">Últimos 6 meses</span>')}
          ${card('Despesas por categoria', barrasH(catDes.map((c) => ({ nome: c.nome, valor: c.valor })), brl, 'terra'))}
        </div>
        <div class="filtro-tipo">${link('todos', 'Todos')}${link('receita', 'Receitas')}${link('despesa', 'Despesas')}</div>
        ${card('Lançamentos', tabela, buscaTabela('#tb-lanc', 'Buscar descrição'))}
        <p class="pequeno muted mt">Categorias de receita do mês: ${catRec.length ? catRec.map((c) => `${esc(c.nome)} (${brl(c.valor)})`).join(' · ') : 'nenhuma'}.</p>`,
      });
    },
  };

  mudancas.mes = (t) => {
    const pagina = t.dataset.pagina;
    const tipo = new URLSearchParams((location.hash.split('?')[1]) || '').get('tipo');
    location.hash = `#/${pagina}?mes=${t.value}${tipo ? '&tipo=' + tipo : ''}`;
  };

  function formLancamento(l = {}) {
    const tipo = l.tipo || 'despesa';
    const cats = (t) => (t === 'receita' ? CATS_RECEITA : CATS_DESPESA);
    const pedidos = Db.all('pedidos');
    openModal(`
      <h2>${l.id ? 'Editar lançamento' : 'Novo lançamento'}</h2>
      <form class="form" data-form="lancamento">
        <input type="hidden" name="id" value="${esc(l.id)}">
        <div class="seg">
          <label class="seg-op"><input type="radio" name="tipo" value="receita" ${tipo === 'receita' ? 'checked' : ''} data-mudanca="tipo-lanc"><span>Receita</span></label>
          <label class="seg-op"><input type="radio" name="tipo" value="despesa" ${tipo === 'despesa' ? 'checked' : ''} data-mudanca="tipo-lanc"><span>Despesa</span></label>
        </div>
        <label>Descrição *<input name="descricao" required value="${esc(l.descricao)}" placeholder="Ex.: Aluguel, feira de artesanato"></label>
        <div class="grid-2">
          <label>Valor (R$) *<input type="number" step="0.01" min="0.01" name="valor" required value="${l.valor ?? ''}"></label>
          <label>Data *<input type="date" name="data" required value="${l.data || Db.hoje()}"></label>
          <label>Categoria<select name="categoria" id="lanc-cat">${cats(tipo).map((c) => `<option ${l.categoria === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
          <label>Situação<select name="situacao" id="lanc-sit">${tipo === 'receita'
            ? `<option value="recebido" ${l.situacao !== 'pendente' ? 'selected' : ''}>Recebido</option><option value="pendente" ${l.situacao === 'pendente' ? 'selected' : ''}>Pendente</option>`
            : `<option value="pago" ${l.situacao !== 'pendente' ? 'selected' : ''}>Pago</option><option value="pendente" ${l.situacao === 'pendente' ? 'selected' : ''}>Pendente</option>`}</select></label>
        </div>
        <fieldset class="bloco-campo" id="lanc-venda-campo">
          <legend>VINCULAR A UMA VENDA</legend>
          <label>Pedido (opcional)
            <select name="pedidoId">
              <option value="">— Nenhum —</option>
              ${pedidos.map((p) => `<option value="${p.id}" ${l.pedidoId === p.id ? 'selected' : ''}>${esc(p.codigo)} — ${esc((Db.find('clientes', p.clienteId) || {}).nome || 'Avulso')} · ${brl(p.total)}</option>`).join('')}
            </select>
            <span class="ajuda">Vincule a uma venda para rastrear custo e lucro por pedido.</span>
          </label>
        </fieldset>
        <label class="arquivo">Comprovante (imagem)
          <input type="file" accept="image/*" data-mudanca="comprovante-lanc">
          <span class="ajuda">Anexe uma foto do comprovante de pagamento (opcional).</span>
        </label>
        ${l.comprovante ? `<div class="mt" style="margin-bottom:12px"><img src="${l.comprovante}" alt="Comprovante" style="max-width:200px;border-radius:12px;border:1px solid var(--line)"></div>` : ''}
        <input type="hidden" name="comprovante" value="${esc(l.comprovante || '')}">
        <button class="btn bloco" type="submit">Salvar lançamento</button>
      </form>`);
  }

  mudancas['tipo-lanc'] = (t) => {
    const tipo = t.value;
    const cats = tipo === 'receita' ? CATS_RECEITA : CATS_DESPESA;
    $('#lanc-cat').innerHTML = cats.map((c) => `<option>${c}</option>`).join('');
    $('#lanc-sit').innerHTML = tipo === 'receita'
      ? '<option value="recebido">Recebido</option><option value="pendente">Pendente</option>'
      : '<option value="pago">Pago</option><option value="pendente">Pendente</option>';
    /* campo de venda é visível sempre */
  };

  /* Upload de comprovante (data URL) */
  mudancas['comprovante-lanc'] = (input) => {
    const arq = input.files && input.files[0];
    if (!arq) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 600;
        let w = img.width, h = img.height;
        if (w > max || h > max) { const r = Math.min(max / w, max / h); w *= r; h *= r; }
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        const dataUrl = c.toDataURL('image/jpeg', 0.7);
        const hidden = document.querySelector('[name=comprovante]');
        if (hidden) hidden.value = dataUrl;
      };
      img.src = String(leitor.result);
    };
    leitor.readAsDataURL(arq);
  };

  forms.lancamento = (f) => {
    const fd = new FormData(f);
    const id = fd.get('id');
    const valor = Number(fd.get('valor'));
    if (!(valor > 0)) { toast('Informe um valor maior que zero.', 'erro'); return; }
    Db.save('lancamentos', {
      tipo: fd.get('tipo'), descricao: String(fd.get('descricao')).trim(), valor, data: fd.get('data'),
      categoria: fd.get('categoria'), situacao: fd.get('situacao'), origem: 'manual', refId: '',
      pedidoId: fd.get('pedidoId') || '', comprovante: fd.get('comprovante') || '',
      ...(id ? { id } : {}),
    });
    closeModal();
    toast('Lançamento salvo', 'ok');
    refresh();
  };

  acoes['lanc:comprovante'] = (el) => {
    const l = Db.find('lancamentos', el.dataset.id);
    if (l && l.comprovante) openModal(`<h2>Comprovante</h2><p class="muted pequeno">${esc(l.descricao)} · ${data(l.data)}</p><img src="${l.comprovante}" alt="Comprovante" style="max-width:100%;border-radius:16px;margin-top:12px">`);
  };
  acoes['lanc:novo'] = () => formLancamento();
  acoes['lanc:editar'] = (el) => formLancamento(Db.find('lancamentos', el.dataset.id) || {});
  acoes['lanc:excluir'] = (el) => {
    const l = Db.find('lancamentos', el.dataset.id);
    if (l) UI.confirmar(`Excluir o lançamento “${l.descricao}”?`, () => {
      Db.remove('lancamentos', l.id);
      toast('Lançamento excluído');
      refresh();
    });
  };

  acoes['fin:csv'] = (el) => {
    const ym = el.dataset.ym;
    const linhas = [['Data', 'Tipo', 'Descrição', 'Categoria', 'Origem', 'Valor', 'Situação']];
    Fin.doMes(ym).slice().reverse().forEach((l) => linhas.push([l.data, l.tipo, l.descricao, l.categoria, l.origem, String(l.valor).replace('.', ','), l.situacao]));
    const csv = linhas.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `financeiro-${ym}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  /* ---------- Configurações ---------- */

  UI.modulos.config = {
    titulo: 'Configurações',
    render() {
      const c = Db.config();
      return pagina({
        titulo: 'Configurações',
        sub: 'Dados do ateliê, acesso e backup',
        dica: `Defina os <strong>valores padrão</strong> usados na precificação, a <strong>senha de acesso</strong> e faça <strong>backups</strong> regulares. Como os dados ficam neste navegador, o backup (.json) é a sua garantia: guarde-o e use “Importar” para restaurar em outro computador.`,
        corpo: `
        <div class="grid-2">
          ${card('Ateliê e precificação', `
            <form class="form" data-form="config">
              <label>Nome do ateliê<input name="nomeAtelie" value="${esc(c.nomeAtelie)}" required></label>
              <label>Valor padrão da sua hora (R$)<input type="number" step="0.5" min="0" name="valorHora" value="${c.valorHora}"><span class="ajuda">Usado como sugestão na calculadora de preço.</span></label>
              <label>Margem de lucro padrão (%)<input type="number" step="1" min="0" max="95" name="margemPadrao" value="${c.margemPadrao ?? 40}"></label>
              <label>Nova senha de acesso<input type="password" name="senha" minlength="4" placeholder="Deixe em branco para manter" autocomplete="new-password"></label>
              <button class="btn" type="submit">Salvar configurações</button>
            </form>`)}
          ${card('Backup e restauração', `
            <p class="muted">Os dados ficam salvos neste navegador. Exporte um backup ao final de cada semana.</p>
            <div class="stack">
              <button class="btn" data-act="cfg:exportar">Exportar backup (.json)</button>
              <label class="arquivo">Importar backup
                <input type="file" accept="application/json,.json" data-mudanca="importar">
              </label>
              <button class="btn ghost perigo" data-act="cfg:restaurar">Restaurar dados de exemplo</button>
            </div>`)}
        </div>`,
      });
    },
  };

  forms.config = (f) => {
    const fd = new FormData(f);
    const patch = {
      nomeAtelie: String(fd.get('nomeAtelie')).trim() || 'Siena Crochê',
      valorHora: Math.max(0, Number(fd.get('valorHora')) || 0),
      margemPadrao: Math.min(95, Math.max(0, Number(fd.get('margemPadrao')) || 0)),
    };
    const senha = String(fd.get('senha') || '').trim();
    if (senha) patch.senha = senha;
    Db.setConfig(patch);
    toast('Configurações salvas', 'ok');
    refresh();
  };

  acoes['cfg:exportar'] = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([Db.exportar()], { type: 'application/json' }));
    a.download = `siena-gestao-backup-${Db.hoje()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  acoes['cfg:restaurar'] = () => {
    UI.confirmar('Restaurar os dados de exemplo? Todos os dados atuais serão substituídos.', () => {
      Db.restaurar();
      toast('Dados de exemplo restaurados', 'ok');
      refresh();
    });
  };

  mudancas.importar = (input) => {
    const arq = input.files && input.files[0];
    if (!arq) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      try {
        Db.importar(String(leitor.result));
        toast('Backup importado com sucesso', 'ok');
        refresh();
      } catch (e) {
        toast('Não foi possível importar: ' + e.message, 'erro');
      }
    };
    leitor.readAsText(arq);
  };
})();
