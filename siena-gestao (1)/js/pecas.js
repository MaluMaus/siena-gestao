/* Peças e estoque: catálogo, vendidas x estoque e precificação */
(function () {
  const { $, $$, esc, brl, kpi, pagina, card, badge, vazio, buscaTabela, ICO_ACAO, toast, openModal, closeModal, refresh, acoes, forms, mudancas, entradas } = UI;

  const PERIODOS = [['30', 'Últimos 30 dias'], ['90', 'Últimos 90 dias'], ['365', 'Últimos 12 meses'], ['0', 'Todo o período']];

  function desdeDe(dias) {
    if (dias === '0') return '';
    const d = new Date();
    d.setDate(d.getDate() - Number(dias));
    return d.toISOString().slice(0, 10);
  }

  function situacaoEstoque(p) {
    if (p.status === 'encomenda') return badge('Sob encomenda', 'caramel');
    const e = Number(p.estoque) || 0;
    if (e === 0) return badge('Esgotado', 'terra');
    if (e <= 2) return badge('Baixo', 'caramel');
    return badge('OK', 'sage');
  }

  /* ---------- Página: Peças e estoque ---------- */

  function paginaPecas(_partes, qs) {
    const aba = qs.get('aba') === 'catalogo' ? 'catalogo' : 'estoque';
    const tabs = `
      <nav class="abas">
        <a href="#/pecas?aba=estoque" class="${aba === 'estoque' ? 'ativa' : ''}">Vendidas x estoque</a>
        <a href="#/pecas?aba=catalogo" class="${aba === 'catalogo' ? 'ativa' : ''}">Catálogo de peças</a>
      </nav>`;
    return aba === 'estoque' ? telaVendidasEstoque(qs, tabs) : telaCatalogo(tabs);
  }

  function telaVendidasEstoque(qs, tabs) {
    const dias = qs.get('periodo') || '30';
    const vendas = Fin.vendasPorPeca(desdeDe(dias));
    const produtos = Db.all('produtos').filter((p) => p.ativo !== false);
    const linhas = produtos.map((p) => {
      const v = vendas.find((x) => x.produtoId === p.id) || { qtd: 0, receita: 0, custo: 0 };
      return { p, qtd: v.qtd, receita: v.receita, custo: v.custo, lucro: v.receita - v.custo, estoque: p.status === 'pronta' ? Number(p.estoque) || 0 : 0 };
    }).sort((a, b) => b.qtd - a.qtd);
    const totalVendido = linhas.reduce((a, l) => a + l.qtd, 0);
    const totalReceita = linhas.reduce((a, l) => a + l.receita, 0);
    const totalLucro = linhas.reduce((a, l) => a + l.lucro, 0);
    const unidadesEstoque = linhas.reduce((a, l) => a + l.estoque, 0);
    const esgotados = linhas.filter((l) => l.p.status === 'pronta' && l.estoque === 0).length;
    const maxRef = Math.max(1, ...linhas.map((l) => Math.max(l.qtd, l.estoque)));

    const comparativo = linhas.length ? linhas.map((l) => `
      <div class="comp-linha">
        <div class="comp-nome"><strong>${esc(l.p.nome)}</strong><span class="pequeno muted">${l.qtd} vendida(s) · ${l.p.status === 'pronta' ? l.estoque + ' em estoque' : 'sob encomenda'}</span></div>
        <div class="comp-barras">
          <div class="comp-trilho"><div class="comp-barra tom-caramel" style="width:${(l.qtd / maxRef * 100).toFixed(1)}%" title="Vendidas: ${l.qtd}"></div></div>
          <div class="comp-trilho"><div class="comp-barra tom-sage" style="width:${(l.estoque / maxRef * 100).toFixed(1)}%" title="Em estoque: ${l.estoque}"></div></div>
        </div>
      </div>`).join('') : vazio('Cadastre peças para acompanhar vendas e estoque.');

    return pagina({
      titulo: 'Peças e estoque',
      sub: 'Quanto vendemos de cada peça e quanto ainda temos pronto',
      acoesHtml: `<label class="seletor">Período <select data-mudanca="periodo" data-pagina="pecas">${PERIODOS.map(([v, n]) => `<option value="${v}" ${v === dias ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`,
      dica: `<strong>Vendidas</strong> conta as unidades de pedidos finalizados ou enviados no período. <strong>Em estoque</strong> são as peças prontas disponíveis agora. Barras <em>caramelo</em> = vendidas; barras <em>verdes</em> = em estoque. Peças vendidas e sem estoque aparecem como <em>Esgotado</em>: é hora de produzir mais.`,
      corpo: `${tabs}
        <div class="kpis">
          ${kpi({ rotulo: 'Peças vendidas', valor: totalVendido, ajuda: 'No período' })}
          ${kpi({ rotulo: 'Receita', valor: brl(totalReceita), tom: 'sage' })}
          ${kpi({ rotulo: 'Lucro bruto', valor: brl(totalLucro), ajuda: totalReceita ? Math.round(totalLucro / totalReceita * 100) + '% de margem' : '', tom: totalLucro >= 0 ? 'sage' : 'terra' })}
          ${kpi({ rotulo: 'Unidades em estoque', valor: unidadesEstoque, ajuda: esgotados ? `${esgotados} peça(s) esgotada(s)` : 'Nenhuma esgotada', tom: esgotados ? 'terra' : '' })}
        </div>
        <div>
          ${card('Vendidas x estoque',`<div class="legenda-inline"><span><i class="sw sw-c"></i>Vendidas</span><span><i class="sw sw-s"></i>Em estoque</span></div>${comparativo}`)}
          ${card('Detalhamento', linhas.length ? `
            <div class="tabela-wrap"><table class="tbl compacta">
              <thead><tr><th>Peça</th><th>Vendidas</th><th class="dir">Receita</th><th class="dir">Lucro</th><th>Estoque</th><th>Situação</th></tr></thead>
              <tbody>${linhas.map((l) => `<tr>
                <td><span class="swatch" style="background:${esc(l.p.cor || '#D9C3A5')}"></span>${esc(l.p.nome)}</td>
                <td>${l.qtd}</td>
                <td class="dir">${brl(l.receita)}</td>
                <td class="dir ${l.lucro < 0 ? 'texto-alerta' : ''}">${brl(l.lucro)}</td>
                <td>${l.p.status === 'pronta' ? l.estoque : '—'}</td>
                <td>${situacaoEstoque(l.p)}</td>
              </tr>`).join('')}</tbody></table></div>` : '')}
        </div>`,
    });
  }

  function telaCatalogo(tabs) {
    const cats = Db.all('categorias');
    const linhas = Db.all('produtos').map((p) => {
      const c = cats.find((x) => x.id === p.categoriaId);
      const ativo = p.ativo !== false;
      const margem = p.preco ? Math.round((p.preco - (p.custo || 0)) / p.preco * 100) : 0;
      return `<tr data-busca="${esc((p.nome + ' ' + (c ? c.nome : '')).toLowerCase())}" class="${ativo ? '' : 'inativa'}">
        <td><span class="swatch" style="background:${esc(p.cor || '#D9C3A5')}"></span><strong>${esc(p.nome)}</strong>${p.destaque ? ' <span class="tag">destaque</span>' : ''}<div class="pequeno muted">${esc(p.fio)} · ${esc(p.tamanho)}</div></td>
        <td>${c ? esc(c.nome) : '—'}</td>
        <td class="dir">${brl(p.preco)}</td>
        <td class="dir">${brl(p.custo || 0)} <span class="pequeno muted">(${margem}%)</span></td>
        <td>${badge(p.status === 'pronta' ? 'Pronta entrega' : `Encomenda · ${Number(p.prazoDias) || 0} d`, p.status === 'pronta' ? 'sage' : 'caramel')}</td>
        <td>${p.status === 'pronta' ? Number(p.estoque) || 0 : '—'}</td>
        <td><button class="toggle ${ativo ? 'on' : ''}" data-act="peca:ativo" data-id="${p.id}">${ativo ? 'Ativa' : 'Inativa'}</button></td>
        <td class="acoes"><button class="link btn-ico" data-act="peca:editar" data-id="${p.id}" title="Editar">${ICO_ACAO.editar}</button> <button class="link" data-act="peca:precificar" data-id="${p.id}">Precificar</button> <button class="link perigo btn-ico" data-act="peca:excluir" data-id="${p.id}" title="Excluir">${ICO_ACAO.excluir}</button></td>
      </tr>`;
    }).join('');
    return pagina({
      titulo: 'Peças e estoque',
      sub: 'Catálogo de peças com preço, custo e disponibilidade',
      acoesHtml: `${buscaTabela('#tb-pecas', 'Buscar peça ou fio')}<button class="btn" data-act="peca:novo">+ Nova peça</button>`,
      dica: `Cadastre cada peça com <strong>preço de venda</strong> e <strong>custo</strong>. O custo vem da calculadora em <em>Precificação</em>. <em>Pronta entrega</em> controla estoque; <em>Encomenda</em> usa o prazo de produção. Peças <em>inativas</em> ficam fora de pedidos novos, mas mantêm o histórico.`,
      corpo: `${tabs}<div class="tabela-wrap"><table class="tbl">
        <thead><tr><th>Peça</th><th>Categoria</th><th class="dir">Preço</th><th class="dir">Custo</th><th>Disponibilidade</th><th>Estoque</th><th>Ativa</th><th></th></tr></thead>
        <tbody id="tb-pecas">${linhas || '<tr><td colspan="8" class="muted">Nenhuma peça cadastrada.</td></tr>'}</tbody>
      </table></div>`,
    });
  }

  UI.modulos.pecas = { titulo: 'Peças e estoque', render: paginaPecas };

  mudancas.periodo = (t) => { location.hash = `#/${t.dataset.pagina}?aba=estoque&periodo=${t.value}`; };

  /* ---------- Formulário de peça ---------- */

  function formPeca(p = {}) {
    const cats = Db.all('categorias');
    openModal(`
      <h2>${p.id ? 'Editar peça' : 'Nova peça'}</h2>
      <form class="form" data-form="peca">
        <input type="hidden" name="id" value="${esc(p.id)}">
        <label>Nome *<input name="nome" required value="${esc(p.nome)}"></label>
        <div class="grid-2">
          <label>Categoria<select name="categoriaId">${cats.map((c) => `<option value="${c.id}" ${p.categoriaId === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>
          <label>Disponibilidade
            <select name="status">
              <option value="pronta" ${p.status !== 'encomenda' ? 'selected' : ''}>Pronta entrega (controla estoque)</option>
              <option value="encomenda" ${p.status === 'encomenda' ? 'selected' : ''}>Sob encomenda (usa prazo)</option>
            </select>
          </label>
        </div>
        <label>Receita (tutorial desta peça)
          <select name="receitaId"><option value="">— sem receita ainda —</option>
            ${Db.all('receitas').map((r) => `<option value="${r.id}" ${p.receitaId === r.id ? 'selected' : ''}>${esc(r.nome)}</option>`).join('')}
          </select>
          <small class="ajuda-campo">Toda peça vendida precisa de uma receita, para padronizar o feito. Crie em <a href="#/receitas">Receitas</a>.</small>
        </label>
        <label>Descrição<textarea name="descricao" rows="2">${esc(p.descricao)}</textarea></label>
        <div class="grid-2">
          <label>Tipo de fio<input name="fio" value="${esc(p.fio)}"></label>
          <label>Tamanho<input name="tamanho" value="${esc(p.tamanho)}"></label>
          <label>Preço de venda (R$) *<input type="number" step="0.01" min="0" name="preco" required value="${p.preco ?? ''}"></label>
          <label>Custo estimado (R$)<input type="number" step="0.01" min="0" name="custo" value="${p.custo ?? 0}"></label>
          <label>Estoque (prontas)<input type="number" min="0" name="estoque" value="${p.estoque ?? 0}"></label>
          <label>Prazo de produção (dias)<input type="number" min="0" name="prazoDias" value="${p.prazoDias ?? 7}"></label>
        </div>
        <div class="grid-2">
          <label class="check"><input type="checkbox" name="destaque" ${p.destaque ? 'checked' : ''}> Destaque</label>
          <label class="check"><input type="checkbox" name="ativo" ${p.ativo !== false ? 'checked' : ''}> Peça ativa</label>
        </div>
        <label>Cor de identificação<input type="color" name="cor" value="${p.cor || '#C9A27E'}"></label>
        <button class="btn bloco" type="submit">Salvar peça</button>
      </form>`);
  }

  forms.peca = (f) => {
    const fd = new FormData(f);
    const id = fd.get('id');
    Db.save('produtos', {
      nome: String(fd.get('nome')).trim(), categoriaId: fd.get('categoriaId'), status: fd.get('status'),
      descricao: fd.get('descricao') || '', fio: fd.get('fio') || '', tamanho: fd.get('tamanho') || '', receitaId: fd.get('receitaId') || '',
      preco: Math.max(0, Number(fd.get('preco')) || 0), custo: Math.max(0, Number(fd.get('custo')) || 0),
      estoque: Math.max(0, parseInt(fd.get('estoque'), 10) || 0), prazoDias: Math.max(0, parseInt(fd.get('prazoDias'), 10) || 0),
      destaque: fd.has('destaque'), ativo: fd.has('ativo'), cor: fd.get('cor'), ...(id ? { id } : {}),
    });
    closeModal();
    toast('Peça salva', 'ok');
    refresh();
  };

  acoes['peca:novo'] = () => formPeca();
  acoes['peca:editar'] = (el) => formPeca(Db.find('produtos', el.dataset.id) || {});
  acoes['peca:precificar'] = (el) => { location.hash = `#/precificacao?produto=${el.dataset.id}`; };
  acoes['peca:ativo'] = (el) => {
    const p = Db.find('produtos', el.dataset.id);
    if (p) Db.save('produtos', { id: p.id, ativo: p.ativo === false });
    refresh();
  };
  acoes['peca:excluir'] = (el) => {
    const p = Db.find('produtos', el.dataset.id);
    const usada = Db.all('pedidos').some((x) => x.itens.some((i) => i.produtoId === el.dataset.id));
    if (usada) { toast('Esta peça já aparece em pedidos. Desative-a em vez de excluir.', 'erro'); return; }
    if (p) UI.confirmar(`Excluir “${p.nome}”?`, () => {
      Db.remove('produtos', p.id);
      toast('Peça excluída');
      refresh();
    });
  };

  /* ---------- Precificação ---------- */

  const linhaCalc = (mats) => `
    <div class="linha-item linha-calc">
      <select name="mat">${mats.map((m) => `<option value="${m.id}">${esc(m.nome)} · ${brl(m.custoUnit)}/${esc(m.unidade)}</option>`).join('')}</select>
      <input type="number" name="uso" step="0.01" min="0" value="0.5" class="qtd" title="Quanto do material foi usado (ex.: 0,5 de novelo)" aria-label="Quantidade usada">
      <button type="button" class="link perigo" data-act="calc:remover">remover</button>
    </div>`;

  /** Arredonda para cima mantendo final ,90 (ex.: 85,30 → 85,90). */
  function arredondar(x) {
    if (x <= 0) return 0;
    let r = Math.ceil(x) - 0.1;
    if (r < x) r += 1;
    return Math.round(r * 100) / 100;
  }

  UI.modulos.precificacao = {
    titulo: 'Precificação',
    render(_p, qs) {
      const mats = Db.all('materiais');
      const prods = Db.all('produtos');
      const alvo = prods.find((p) => p.id === qs.get('produto')) || null;
      const margemPadrao = Db.config().margemPadrao ?? 40;
      return pagina({
        titulo: 'Precificação',
        sub: alvo ? `Calculando o preço de “${esc(alvo.nome)}”` : 'Calcule o preço de venda com base em materiais, tempo e lucro',
        dica: `Preencha o que foi usado em uma peça: <strong>materiais</strong> (com a fração usada), <strong>outros custos</strong> (embalagem, etiqueta) e as <strong>horas</strong> de trabalho. O sistema soma tudo e calcula o preço para atingir a <em>margem</em> desejada. Depois, escolha uma peça e clique em <em>Aplicar preço</em> para salvar.`,
        corpo: `
        <div class="calc">
          <section class="card">
            <div class="card-head"><h2>Dados da peça</h2></div>
            <label>Nome da peça<input id="calc-nome" value="${esc(alvo ? alvo.nome : '')}" placeholder="Ex.: Ursinho Mel"></label>
            <fieldset class="itens"><legend>Materiais usados</legend>
              <div id="calc-linhas">${mats.length ? linhaCalc(mats) : '<p class="muted pequeno">Cadastre materiais em “Materiais” para usar a calculadora.</p>'}</div>
              <button type="button" class="link" data-act="calc:adicionar">+ incluir material</button>
            </fieldset>
            <div class="grid-2">
              <label>Outros custos (R$)<input type="number" step="0.01" min="0" id="calc-extra" value="0" data-entrada="calc"></label>
              <label>Horas de trabalho<input type="number" step="0.25" min="0" id="calc-horas" value="2" data-entrada="calc"></label>
              <label>Valor da sua hora (R$)<input type="number" step="0.5" min="0" id="calc-hora" value="${Db.config().valorHora}" data-entrada="calc"></label>
              <label>Margem de lucro (%)<input type="number" step="1" min="0" max="95" id="calc-margem" value="${margemPadrao}" data-entrada="calc"></label>
              <label>Taxas de venda / impostos (%)<input type="number" step="0.5" min="0" max="95" id="calc-taxa" value="0" data-entrada="calc"></label>
            </div>
            <button type="button" class="btn bloco" data-act="calc:calcular">Calcular preço</button>
          </section>
          <section class="card" id="calc-out"><div class="card-head"><h2>Resultado</h2></div><p class="muted">Preencha os dados e clique em “Calcular preço”.</p></section>
        </div>`,
      });
    },
  };

  function calcular() {
    const val = (sel) => Number($(sel).value) || 0;
    let materiais = 0;
    $$('#calc-linhas .linha-calc').forEach((l) => {
      const m = Db.find('materiais', l.querySelector('[name=mat]').value);
      if (m) materiais += (Number(m.custoUnit) || 0) * (Number(l.querySelector('[name=uso]').value) || 0);
    });
    const extra = val('#calc-extra'), horas = val('#calc-horas'), hora = val('#calc-hora');
    const margem = val('#calc-margem') / 100, taxa = val('#calc-taxa') / 100;
    if (margem + taxa >= 1) { toast('Margem somada às taxas precisa ser menor que 100%.', 'erro'); return; }
    const maoObra = horas * hora;
    const custo = materiais + extra + maoObra;
    const preco = arredondar(custo / (1 - margem - taxa));
    const lucro = preco * margem;
    const alvo = Db.all('produtos');
    const idAlvo = new URLSearchParams(location.hash.split('?')[1] || '').get('produto') || '';
    $('#calc-out').innerHTML = `
      <div class="card-head"><h2>Resultado</h2></div>
      <dl class="resumo-lista">
        <div><dt>Materiais</dt><dd>${brl(materiais)}</dd></div>
        <div><dt>Outros custos</dt><dd>${brl(extra)}</dd></div>
        <div><dt>Mão de obra (${horas.toLocaleString('pt-BR')} h × ${brl(hora)})</dt><dd>${brl(maoObra)}</dd></div>
        <div><dt>Custo total</dt><dd><strong>${brl(custo)}</strong></dd></div>
      </dl>
      <div class="destaque-preco">
        <span>Preço sugerido de venda</span>
        <strong>${brl(preco)}</strong>
        <small>Lucro estimado ${brl(lucro)} · taxas ${brl(preco * taxa)} · margem ${Math.round(margem * 100)}%</small>
      </div>
      <div class="row gap wrap mt">
        <select id="calc-prod" aria-label="Peça para aplicar o preço"><option value="">Aplicar em uma peça…</option>
          ${alvo.map((p) => `<option value="${p.id}" ${p.id === idAlvo ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}
        </select>
        <button class="btn" data-act="calc:aplicar" data-preco="${preco}" data-custo="${custo.toFixed(2)}">Aplicar preço</button>
      </div>
      <hr style="margin:20px 0;border:0;border-top:1px solid var(--line)">
      <h3 style="margin-bottom:12px">Gerar orçamento para cliente</h3>
      <div class="row gap wrap" style="margin-bottom:12px">
        <select id="calc-cliente" aria-label="Selecionar cliente" style="flex:1;min-width:180px">
          <option value="">Sem cliente / avulso</option>
          ${Db.all('clientes').sort((a,b) => a.nome.localeCompare(b.nome)).map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div style="margin-bottom:12px">
        <label class="pequeno" style="display:block;margin-bottom:6px;color:var(--muted)">Imagens de inspiração (opcional — pode selecionar várias)</label>
        <input type="file" id="calc-inspiracao" accept="image/*" multiple style="font-size:.85rem">
      </div>
      <button class="btn ghost" data-act="calc:orcamento" data-preco="${preco}" data-nome="${esc($('#calc-nome').value || 'Peça artesanal')}">📄 Gerar orçamento PDF</button>`;
  }

  acoes['calc:calcular'] = () => calcular();
  entradas.calc = () => { if ($('#calc-out') && $('#calc-out .destaque-preco')) calcular(); };
  acoes['calc:adicionar'] = () => {
    const mats = Db.all('materiais');
    if (mats.length) $('#calc-linhas').insertAdjacentHTML('beforeend', linhaCalc(mats));
  };
  acoes['calc:remover'] = (el) => el.closest('.linha-calc').remove();
  acoes['calc:orcamento'] = (el) => {
    const nomePeca = el.dataset.nome || 'Peça artesanal';
    const preco = Number(el.dataset.preco) || 0;
    const nomeAtelie = Db.config().nomeAtelie || 'Siena Crochê';
    const hoje = new Date();
    const dataFormatada = hoje.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
    const validade = new Date(hoje.getTime() + 15 * 86400000).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
    const numOrc = 'ORC-' + String(Date.now()).slice(-6);
    const logoImg = document.querySelector('.side-brand img');
    let logoSrc = 'assets/logo-siena.jpg';
    if (logoImg) logoSrc = logoImg.src;
    const clienteSel = $('#calc-cliente');
    const clienteId = clienteSel ? clienteSel.value : '';
    const cliente = clienteId ? Db.find('clientes', clienteId) : null;
    const nomeCliente = cliente ? esc(cliente.nome) : '';
    const telCliente = cliente && cliente.telefone ? esc(cliente.telefone) : '';
    /* Múltiplas imagens de inspiração */
    const fileInput = $('#calc-inspiracao');
    const inspoFiles = fileInput && fileInput.files ? Array.from(fileInput.files) : [];

    function gerarPDF(inspoUrls) {
      const temInspo = inspoUrls && inspoUrls.length > 0;
      const galCols = !temInspo ? 0 : inspoUrls.length === 1 ? 1 : inspoUrls.length === 2 ? 2 : inspoUrls.length === 3 ? 3 : 2;
      const inspoHtml = temInspo ? `
      <div class="inspo-bloco">
        <div class="inspo-label">Inspiração da cliente</div>
        <div class="inspo-galeria cols-${galCols}">
          ${inspoUrls.map((u) => `<img src="${u}" alt="Inspiração">`).join('')}
        </div>
      </div>` : '';

      const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Orçamento ${numOrc} — ${esc(nomeAtelie)}</title>
<style>
  @page { size: A4; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: "Aptos", "Segoe UI", system-ui, -apple-system, sans-serif; color: #3C1F15; background: #F5F1EC; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 210mm; min-height: 297mm; margin: 0 auto; position: relative; overflow: hidden; }

  /* ---- HERO TOPO ---- */
  .hero { background: #3C1F15; color: #F5F1EC; padding: 48px 56px 40px; position: relative; }
  .hero::after { content: ""; position: absolute; bottom: 0; left: 56px; right: 56px; height: 1px; background: rgba(201,169,110,.25); }
  .hero-top { display: flex; justify-content: space-between; align-items: flex-start; }
  .hero-logo { height: 56px; object-fit: contain; border-radius: 12px; }
  .hero-num { font-size: 10px; text-transform: uppercase; letter-spacing: .18em; color: rgba(201,169,110,.7); text-align: right; }
  .hero-num strong { display: block; color: #C9A96E; font-size: 12px; margin-top: 2px; letter-spacing: .08em; }
  .hero-titulo { margin-top: 28px; }
  .hero-titulo h1 { font-size: 42px; font-weight: 300; letter-spacing: -.5px; color: #F5F1EC; line-height: 1; }
  .hero-titulo h1 em { font-style: italic; color: #C9A96E; }
  .hero-sub { font-size: 12px; color: rgba(245,241,236,.5); margin-top: 8px; letter-spacing: .06em; }
  ${nomeCliente ? `.hero-cliente { margin-top: 20px; padding-top: 16px; border-top: 1px solid rgba(255,255,255,.08); }
  .hero-cliente .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .16em; color: #C9A96E; font-weight: 600; }
  .hero-cliente .nome { font-size: 16px; font-weight: 500; margin-top: 3px; }
  .hero-cliente .tel { font-size: 12px; color: rgba(245,241,236,.55); margin-top: 2px; }` : ''}

  /* ---- CORPO ---- */
  .corpo { padding: 32px 56px 40px; flex: 1; display: flex; flex-direction: column; }
  .sec-titulo { font-size: 9px; text-transform: uppercase; letter-spacing: .2em; color: #B8875B; font-weight: 700; margin-bottom: 12px; }

  /* Dados */
  .dados-row { display: flex; gap: 40px; margin-bottom: 28px; }
  .dados-item .k { font-size: 9px; text-transform: uppercase; letter-spacing: .12em; color: #8E7F76; font-weight: 600; margin-bottom: 3px; }
  .dados-item .v { font-size: 13px; font-weight: 500; }

  /* Item destaque */
  .item-box { background: #fff; border-radius: 14px; padding: 24px 28px; margin-bottom: 20px; box-shadow: 0 2px 12px rgba(60,31,21,.04); }
  .item-nome { font-size: 18px; font-weight: 600; }
  .item-desc { font-size: 12px; color: #8E7F76; margin-top: 4px; }
  .item-preco-row { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 16px; padding-top: 14px; border-top: 1px solid rgba(60,31,21,.06); }
  .item-qty { font-size: 12px; color: #8E7F76; }
  .item-preco { font-size: 30px; font-weight: 700; color: #3C1F15; letter-spacing: -.5px; }

  /* Pagamento */
  .pag { display: flex; gap: 16px; margin-bottom: 24px; }
  .pag-card { flex: 1; padding: 16px 20px; border-radius: 10px; border: 1px solid rgba(60,31,21,.08); background: rgba(60,31,21,.02); }
  .pag-card strong { font-size: 13px; display: block; margin-bottom: 2px; }
  .pag-card span { font-size: 11px; color: #8E7F76; }

  /* Inspiração galeria */
  .inspo-bloco { margin-bottom: 24px; }
  .inspo-label { font-size: 9px; text-transform: uppercase; letter-spacing: .2em; color: #B8875B; font-weight: 700; margin-bottom: 10px; }
  .inspo-galeria { display: grid; gap: 10px; }
  .inspo-galeria.cols-1 { grid-template-columns: 1fr; max-width: 220px; }
  .inspo-galeria.cols-2 { grid-template-columns: 1fr 1fr; }
  .inspo-galeria.cols-3 { grid-template-columns: 1fr 1fr 1fr; }
  .inspo-galeria img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 10px; }

  /* Observações */
  .obs { margin-top: auto; }
  .obs p { font-size: 10.5px; color: #8E7F76; line-height: 1.8; }

  /* Rodapé */
  .rodape { padding: 14px 56px; border-top: 1px solid rgba(60,31,21,.06); display: flex; justify-content: space-between; align-items: center; }
  .rodape-txt { font-size: 10px; color: #8E7F76; }
  .rodape-logo { height: 22px; opacity: .35; border-radius: 5px; }

  @media print { .page { width: 100%; } }
</style>
</head>
<body>
<div class="page">
  <div class="hero">
    <div class="hero-top">
      <img class="hero-logo" src="${esc(logoSrc)}" alt="${esc(nomeAtelie)}">
      <div class="hero-num">Nº orçamento<strong>${esc(numOrc)}</strong></div>
    </div>
    <div class="hero-titulo">
      <h1>Proposta <em>exclusiva</em></h1>
      <div class="hero-sub">Peça artesanal em crochê · feita à mão com carinho</div>
    </div>
    ${nomeCliente ? `<div class="hero-cliente">
      <div class="lbl">Preparado para</div>
      <div class="nome">${nomeCliente}</div>
      ${telCliente ? `<div class="tel">${telCliente}</div>` : ''}
    </div>` : ''}
  </div>

  <div class="corpo">
    <div class="dados-row">
      <div class="dados-item"><div class="k">Data</div><div class="v">${dataFormatada}</div></div>
      <div class="dados-item"><div class="k">Validade</div><div class="v">${validade}</div></div>
    </div>

    <div class="item-box">
      <div class="item-nome">${esc(nomePeca)}</div>
      <div class="item-desc">Peça artesanal em crochê · produção sob encomenda</div>
      <div class="item-preco-row">
        <div class="item-qty">Quantidade: 1 unidade</div>
        <div class="item-preco">${UI.brl(preco)}</div>
      </div>
    </div>

    <div class="sec-titulo">Formas de pagamento</div>
    <div class="pag">
      <div class="pag-card"><strong>Pix</strong><span>Transferência instantânea</span></div>
      <div class="pag-card"><strong>Cartão de crédito</strong><span>Sob juros consultar</span></div>
    </div>

    ${inspoHtml}

    <div class="obs">
      <div class="sec-titulo">Observações</div>
      <p>Orçamento válido por 15 dias · Prazo de produção a combinar após confirmação · Cores e detalhes personalizáveis sob consulta</p>
    </div>
  </div>

  <div class="rodape">
    <div class="rodape-txt">${esc(nomeAtelie)} · Artesanato em crochê</div>
    <img class="rodape-logo" src="${esc(logoSrc)}" alt="">
  </div>
</div>
<script>window.onload = () => setTimeout(() => window.print(), 400);<\/script>
</body>
</html>`;
      const w = window.open('', '_blank', 'width=800,height=1100');
      if (w) { w.document.write(html); w.document.close(); }
      else toast('Permita popups para gerar o orçamento.', 'erro');
    }

    if (inspoFiles.length) {
      const urls = [];
      let loaded = 0;
      inspoFiles.forEach((f) => {
        const r = new FileReader();
        r.onload = (ev) => { urls.push(ev.target.result); loaded++; if (loaded === inspoFiles.length) gerarPDF(urls); };
        r.readAsDataURL(f);
      });
    } else {
      gerarPDF([]);
    }
  };

  acoes['calc:aplicar'] = (el) => {
    const id = $('#calc-prod').value;
    if (!id) { toast('Escolha a peça que receberá este preço.', 'erro'); return; }
    Db.save('produtos', { id, preco: Number(el.dataset.preco), custo: Number(el.dataset.custo) });
    toast('Preço e custo aplicados à peça', 'ok');
    location.hash = '#/pecas?aba=catalogo';
  };
})();
