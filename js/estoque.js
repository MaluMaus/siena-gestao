/* Estoque: Materiais, Compras e Fornecedores */
(function () {
  const { $, $$, esc, brl, data, digits, kpi, pagina, card, badge, vazio, buscaTabela, ICO_ACAO, toast, openModal, closeModal, confirmar, refresh, acoes, forms, mudancas, entradas, tiposMat } = UI;

  const FORMAS = ['Pix', 'Cartão', 'Boleto', 'Transferência', 'Dinheiro'];
  const abaisoMinimo = (m) => Number(m.quantidade) <= Number(m.minimo);
  /** Aceita apenas links http(s); qualquer outra coisa vira vazio. */
  const safeUrl = (v) => { const s = String(v || '').trim(); return /^https?:\/\//i.test(s) ? s : ''; };
  const fornecedorDe = (id) => Db.find('fornecedores', id);
  const nomeForn = (id) => (fornecedorDe(id) || {}).nome || 'Sem fornecedor';
  const totalCompras = (fid) => Db.all('compras').filter((c) => c.fornecedorId === fid).reduce((a, c) => a + c.itens.reduce((s, i) => s + i.qtd * i.custoUnit, 0), 0);
  const valorCompra = (c) => c.itens.reduce((a, i) => a + i.qtd * i.custoUnit, 0);

  /* ---------- Materiais ---------- */

  UI.modulos.estoque = {
    titulo: 'Materiais',
    render() {
      const mats = Db.all('materiais');
      const valor = mats.reduce((a, m) => a + Number(m.quantidade) * Number(m.custoUnit), 0);
      const baixos = mats.filter(abaisoMinimo);
      const linhas = mats.map((m) => `
        <tr data-busca="${esc((m.nome + ' ' + nomeForn(m.fornecedorId)).toLowerCase())}">
          <td>
            <div class="mat-cel">
              ${miniatura(m)}
              <div>
                <strong>${esc(m.nome)}</strong>
                <small>${esc(m.marca || 'Marca não informada')}${m.modelo ? ' · ' + esc(m.modelo) : ''} · ${esc(nomeForn(m.fornecedorId))}</small>
                ${m.siteOficial ? `<div><a class="link-oficial" href="${esc(m.siteOficial)}" target="_blank" rel="noopener">Site oficial ↗</a></div>` : ''}
              </div>
            </div>
          </td>
          <td>${tiposMat()[m.tipo] || esc(m.tipo)}</td>
          <td><div class="stepper">
            <button data-act="mat:ajustar" data-id="${m.id}" data-d="-1" aria-label="Registrar saída">−</button>
            <span>${Number(m.quantidade)} ${esc(m.unidade)}</span>
            <button data-act="mat:ajustar" data-id="${m.id}" data-d="1" aria-label="Registrar entrada">+</button>
          </div></td>
          <td>${m.minimo}</td>
          <td class="dir">${brl(m.custoUnit)}</td>
          <td class="dir">${brl(Number(m.quantidade) * Number(m.custoUnit))}</td>
          <td>${abaisoMinimo(m) ? badge('Abaixo do mínimo', 'terra') : badge('OK', 'sage')}</td>
          <td class="acoes"><button class="link btn-ico" data-act="mat:editar" data-id="${m.id}" title="Editar">${ICO_ACAO.editar}</button> <button class="link perigo btn-ico" data-act="mat:excluir" data-id="${m.id}" title="Excluir">${ICO_ACAO.excluir}</button></td>
        </tr>`).join('');
      return pagina({
        titulo: 'Materiais',
        sub: 'Fios, enchimentos, acessórios e embalagens',
        acoesHtml: `${buscaTabela('#tb-mat', 'Buscar material ou fornecedor')}<a class="btn ghost" href="#/compras?nova=1">Registrar compra</a><button class="btn" data-act="mat:novo">+ Novo material</button>`,
        dica: `Aqui fica o <strong>saldo</strong> de cada material. Os botões <strong>+</strong> e <strong>−</strong> registram ajustes rápidos (ex.: uma contagem). Para repor estoque com nota e pagamento, use <a href="#/compras">Compras</a>, que aumenta o saldo e lança a despesa automaticamente. O <em>mínimo</em> dispara o alerta de reposição.`,
        corpo: `
        <div class="kpis">
          ${kpi({ rotulo: 'Materiais cadastrados', valor: mats.length })}
          ${kpi({ rotulo: 'Valor em estoque', valor: brl(valor), tom: 'sage' })}
          ${kpi({ rotulo: 'Abaixo do mínimo', valor: baixos.length, ajuda: baixos.length ? 'Repor em breve' : 'Tudo certo', tom: baixos.length ? 'terra' : '' })}
        </div>
        ${mats.length ? `<div class="tabela-wrap"><table class="tbl">
          <thead><tr><th>Material</th><th>Tipo</th><th>Saldo</th><th>Mínimo</th><th class="dir">Custo unit.</th><th class="dir">Valor</th><th>Situação</th><th></th></tr></thead>
          <tbody id="tb-mat">${linhas}</tbody></table></div>`
          : vazio('Nenhum material cadastrado ainda.', '<button class="btn" data-act="mat:novo">Cadastrar primeiro material</button>')}`,
      });
    },
  };

  /** Miniatura: foto oficial da linha (quando informada) ou inicial da marca. */
  function miniatura(m, grande = false) {
    const cls = grande ? 'thumb lg' : 'thumb';
    if (m.foto) return `<div class="${cls}"><img src="${esc(m.foto)}" alt="${esc(m.nome)}" loading="lazy" onerror="this.style.display='none'"></div>`;
    const inicial = (m.marca || m.nome || '?').trim().charAt(0).toUpperCase();
    return `<div class="${cls}"><span>${esc(inicial)}</span></div>`;
  }

  function formMaterial(m = {}) {
    const forns = Db.all('fornecedores');
    openModal(`
      <h2>${m.id ? 'Editar material' : 'Novo material'}</h2>
      <form class="form" data-form="material">
        <input type="hidden" name="id" value="${esc(m.id)}">
        <label>Nome *<input name="nome" required value="${esc(m.nome)}" placeholder="Ex.: Cordone 4 · cor 3201"></label>
        <div class="grid-2">
          <label>Marca<input name="marca" value="${esc(m.marca)}" placeholder="Ex.: Círculo"></label>
          <label>Linha / modelo<input name="modelo" value="${esc(m.modelo)}" placeholder="Ex.: Cordone"></label>
          <label>Site oficial da marca<input name="siteOficial" type="url" value="${esc(m.siteOficial)}" placeholder="https://…"></label>
          <label>Link da foto oficial<input name="foto" type="url" value="${esc(m.foto)}" placeholder="Cole o endereço da imagem"></label>
        </div>
        <p class="fonte-foto">Para a foto: abra a página oficial da linha, clique com o botão direito na imagem do produto e escolha “Copiar endereço da imagem”. Cole aqui.</p>
        <div class="grid-2 mt">
          <label>Tipo<select name="tipo" data-mudanca="tipo-mat">${Object.entries(tiposMat()).map(([k, v]) => `<option value="${k}" ${m.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}<option value="__novo__">＋ Criar novo tipo…</option></select></label>
          <label id="lbl-tipo-custom" hidden>Novo tipo<input name="tipoCustom" placeholder="Ex.: Tecido"></label>
          <label>Unidade<input name="unidade" value="${esc(m.unidade || 'novelo')}" placeholder="novelo, pacote, un"></label>
          <label>Saldo atual<input type="number" step="0.01" min="0" name="quantidade" value="${m.quantidade ?? 0}"><span class="ajuda">Quantidade que você tem agora.</span></label>
          <label>Estoque mínimo<input type="number" step="0.01" min="0" name="minimo" value="${m.minimo ?? 1}"><span class="ajuda">Abaixo disso, o painel avisa.</span></label>
          <label>Custo por unidade (R$)<input type="number" step="0.01" min="0" name="custoUnit" value="${m.custoUnit ?? 0}"></label>
          <label>Fornecedor principal<select name="fornecedorId"><option value="">— nenhum —</option>${forns.map((f) => `<option value="${f.id}" ${m.fornecedorId === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></label>
        </div>
        <button class="btn bloco" type="submit">Salvar material</button>
      </form>`);
  }

  mudancas['tipo-mat'] = (sel) => {
    const lbl = document.getElementById('lbl-tipo-custom');
    if (!lbl) return;
    if (sel.value === '__novo__') { lbl.hidden = false; lbl.querySelector('input').focus(); }
    else lbl.hidden = true;
  };

  forms.material = (f) => {
    const fd = new FormData(f);
    const id = fd.get('id');
    let tipo = fd.get('tipo');
    if (tipo === '__novo__') {
      const nome = String(fd.get('tipoCustom') || '').trim();
      if (!nome) { toast('Informe o nome do novo tipo.', 'erro'); return; }
      const chave = nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_');
      const custom = Db.config('tiposCustom') || {};
      custom[chave] = nome;
      Db.setConfig('tiposCustom', custom);
      tipo = chave;
      toast(`Tipo "${nome}" criado!`, 'ok');
    }
    Db.save('materiais', {
      nome: String(fd.get('nome')).trim(), tipo, unidade: fd.get('unidade') || 'un',
      quantidade: Math.max(0, Number(fd.get('quantidade')) || 0), minimo: Math.max(0, Number(fd.get('minimo')) || 0),
      custoUnit: Math.max(0, Number(fd.get('custoUnit')) || 0), fornecedorId: fd.get('fornecedorId') || '',
      marca: fd.get('marca') || '', modelo: fd.get('modelo') || '',
      siteOficial: safeUrl(fd.get('siteOficial')), foto: safeUrl(fd.get('foto')),
      ...(id ? { id } : {}),
    });
    closeModal();
    toast('Material salvo', 'ok');
    refresh();
  };

  acoes['mat:novo'] = () => formMaterial();
  acoes['mat:editar'] = (el) => formMaterial(Db.find('materiais', el.dataset.id) || {});
  acoes['mat:ajustar'] = (el) => {
    const m = Db.find('materiais', el.dataset.id);
    if (!m) return;
    Db.save('materiais', { id: m.id, quantidade: Math.max(0, Math.round((Number(m.quantidade) + Number(el.dataset.d)) * 100) / 100) });
    refresh();
  };
  acoes['mat:excluir'] = (el) => {
    const m = Db.find('materiais', el.dataset.id);
    if (m) UI.confirmar(`Excluir o material “${m.nome}”? Compras antigas continuam registradas.`, () => {
      Db.remove('materiais', m.id);
      toast('Material excluído');
      refresh();
    });
  };

  /* ---------- Compras ---------- */

  const linhaCompra = (mats) => `
    <div class="linha-item linha-compra">
      <select name="material" data-entrada="compra-total">${mats.map((m) => `<option value="${m.id}" data-custo="${m.custoUnit}">${esc(m.nome)}</option>`).join('')}</select>
      <input type="number" name="qtd" min="0.01" step="0.01" value="1" class="qtd" data-entrada="compra-total" aria-label="Quantidade">
      <input type="number" name="custo" min="0" step="0.01" value="${mats[0] ? mats[0].custoUnit : 0}" class="qtd-larga" data-entrada="compra-total" aria-label="Custo unitário (R$)">
      <button type="button" class="link perigo" data-act="compra:remover-linha">remover</button>
    </div>`;

  UI.modulos.compras = {
    titulo: 'Compras',
    render(_p, qs) {
      const compras = Db.all('compras').slice().sort((a, b) => b.data.localeCompare(a.data));
      const pendentes = compras.filter((c) => !c.pago);
      const aPagar = pendentes.reduce((a, c) => a + valorCompra(c), 0);
      const mesAtual = Db.ymAtual();
      const gastoMes = compras.filter((c) => c.data.startsWith(mesAtual)).reduce((a, c) => a + valorCompra(c), 0);
      const linhas = compras.map((c) => `
        <tr data-busca="${esc((nomeForn(c.fornecedorId) + ' ' + c.itens.map((i) => i.nome).join(' ')).toLowerCase())}">
          <td>${data(c.data)}</td>
          <td><strong>${esc(nomeForn(c.fornecedorId))}</strong><div class="pequeno muted">${esc(c.forma || '')}</div></td>
          <td class="pequeno">${c.itens.map((i) => `${i.qtd} × ${esc(i.nome)}`).join('<br>')}</td>
          <td class="dir"><strong>${brl(valorCompra(c))}</strong></td>
          <td><button class="toggle ${c.pago ? 'on' : ''}" data-act="compra:pago" data-id="${c.id}">${c.pago ? 'Paga' : 'A pagar'}</button></td>
          <td class="acoes"><button class="link perigo btn-ico" data-act="compra:excluir" data-id="${c.id}" title="Excluir">${ICO_ACAO.excluir}</button></td>
        </tr>`).join('');
      if (qs.get('nova')) {
        // Limpa o parâmetro para o formulário não reabrir a cada atualização da tela
        history.replaceState(null, '', '#/compras');
        setTimeout(() => formCompra(), 0);
      }
      return pagina({
        titulo: 'Compras',
        sub: 'Reposição de materiais vinda dos fornecedores',
        acoesHtml: `${buscaTabela('#tb-compras', 'Buscar fornecedor ou item')}<button class="btn" data-act="compra:nova">+ Nova compra</button>`,
        dica: `Registre cada nota de compra. Ao salvar, o <strong>saldo dos materiais aumenta</strong> e uma <strong>despesa</strong> entra no financeiro. Marque como <em>A pagar</em> enquanto não quitar; ao clicar, vira <em>Paga</em> e sai das contas pendentes.`,
        corpo: `
        <div class="kpis">
          ${kpi({ rotulo: 'Compras no mês', valor: brl(gastoMes), tom: 'terra' })}
          ${kpi({ rotulo: 'A pagar', valor: brl(aPagar), ajuda: `${pendentes.length} compra(s) em aberto`, tom: aPagar > 0 ? 'terra' : '' })}
          ${kpi({ rotulo: 'Total de compras', valor: compras.length, ajuda: 'Registradas no sistema' })}
        </div>
        ${compras.length ? `<div class="tabela-wrap"><table class="tbl">
          <thead><tr><th>Data</th><th>Fornecedor</th><th>Itens</th><th class="dir">Total</th><th>Pagamento</th><th></th></tr></thead>
          <tbody id="tb-compras">${linhas}</tbody></table></div>`
          : vazio('Nenhuma compra registrada. Quando você repor fios ou embalagens, registre aqui.', '<button class="btn" data-act="compra:nova">Registrar primeira compra</button>')}`,
      });
    },
  };

  function formCompra() {
    const mats = Db.all('materiais');
    const forns = Db.all('fornecedores');
    if (!forns.length || !mats.length) {
      openModal(`<h2>Antes de comprar</h2><p>${!forns.length ? 'Cadastre um fornecedor' : 'Cadastre materiais'} para registrar a compra.</p>
        <a class="btn" href="#/${!forns.length ? 'fornecedores' : 'estoque'}" data-fechar>Ir cadastrar</a>`);
      return;
    }
    openModal(`
      <h2>Nova compra</h2>
      <form class="form" data-form="compra">
        <div class="grid-2">
          <label>Fornecedor *<select name="fornecedorId" required>${forns.map((f) => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select></label>
          <label>Data da compra<input type="date" name="data" value="${Db.hoje()}" required></label>
          <label>Forma de pagamento<select name="forma">${FORMAS.map((x) => `<option>${x}</option>`).join('')}</select></label>
          <label class="check-linha"><input type="checkbox" name="pago" checked> Já paga</label>
        </div>
        <fieldset class="itens"><legend>Itens comprados</legend>
          <div class="cab-linha pequeno muted"><span>Material</span><span>Quantidade</span><span>Custo un.</span><span></span></div>
          <div id="compra-linhas">${linhaCompra(mats)}</div>
          <button type="button" class="link" data-act="compra:linha">+ incluir item</button>
        </fieldset>
        <div class="total-box"><span class="pequeno muted">Total da compra</span><strong id="compra-total">${brl(0)}</strong></div>
        <label>Observações<textarea name="obs" rows="2"></textarea></label>
        <p class="pequeno muted">Ao salvar, o saldo dos materiais aumenta e o custo unitário passa a ser o desta compra.</p>
        <button class="btn bloco" type="submit">Registrar compra</button>
      </form>`, 'modal-l');
    recalcCompra();
  }

  function recalcCompra() {
    const tot = $$('#compra-linhas .linha-compra').reduce((a, l) => {
      const q = Number(l.querySelector('[name=qtd]').value) || 0;
      const c = Number(l.querySelector('[name=custo]').value) || 0;
      return a + q * c;
    }, 0);
    const el = $('#compra-total');
    if (el) el.textContent = brl(tot);
  }

  entradas['compra-total'] = (t) => {
    // Ao trocar o material, preenche o último custo cadastrado
    if (t.name === 'material') {
      const opt = t.selectedOptions[0];
      const linha = t.closest('.linha-compra');
      const custo = linha.querySelector('[name=custo]');
      const m = Db.find('materiais', t.value);
      if (m) custo.value = m.custoUnit;
    }
    recalcCompra();
  };

  acoes['compra:nova'] = () => formCompra();
  acoes['compra:linha'] = () => {
    const mats = Db.all('materiais');
    if (mats.length) $('#compra-linhas').insertAdjacentHTML('beforeend', linhaCompra(mats));
    recalcCompra();
  };
  acoes['compra:remover-linha'] = (el) => { el.closest('.linha-compra').remove(); recalcCompra(); };

  forms.compra = (f) => {
    const fd = new FormData(f);
    const itens = $$('#compra-linhas .linha-compra').map((l) => {
      const m = Db.find('materiais', l.querySelector('[name=material]').value);
      const qtd = Number(l.querySelector('[name=qtd]').value) || 0;
      const custoUnit = Math.max(0, Number(l.querySelector('[name=custo]').value) || 0);
      return m && qtd > 0 ? { materialId: m.id, nome: m.nome, qtd, custoUnit } : null;
    }).filter(Boolean);
    if (!itens.length) { toast('Inclua ao menos um item com quantidade.', 'erro'); return; }
    Regras.registrarCompra({
      fornecedorId: fd.get('fornecedorId'), data: fd.get('data'), itens,
      pago: fd.has('pago'), forma: fd.get('forma'), obs: fd.get('obs'),
    });
    closeModal();
    toast('Compra registrada. Estoque e financeiro atualizados.', 'ok');
    refresh();
  };

  acoes['compra:pago'] = (el) => {
    const c = Db.find('compras', el.dataset.id);
    if (!c) return;
    const pago = !c.pago;
    Db.save('compras', { id: c.id, pago });
    Regras.lancamentosDe('compra', c.id).forEach((l) => Db.save('lancamentos', { id: l.id, situacao: pago ? 'pago' : 'pendente' }));
    refresh();
  };

  acoes['compra:excluir'] = (el) => {
    const c = Db.find('compras', el.dataset.id);
    if (c) UI.confirmar('Excluir esta compra? O estoque dos materiais será reduzido e a despesa removida.', () => {
      Regras.excluirCompra(c.id);
      toast('Compra excluída');
      refresh();
    });
  };

  /* ---------- Fornecedores ---------- */

  UI.modulos.fornecedores = {
    titulo: 'Fornecedores',
    render() {
      const forns = Db.all('fornecedores');
      const totalGeral = forns.reduce((a, f) => a + totalCompras(f.id), 0);
      const linhas = forns.map((f) => `
        <tr data-busca="${esc((f.nome + ' ' + (f.insumos || '') + ' ' + (f.contato || '')).toLowerCase())}">
          <td><strong>${esc(f.nome)}</strong><div class="pequeno muted">${esc(f.insumos || '')}</div></td>
          <td>${esc(f.contato || '—')}<div class="pequeno muted">${f.telefone ? esc(f.telefone) : ''}</div></td>
          <td>${f.prazoDias ? f.prazoDias + ' dia(s)' : '—'}</td>
          <td>${esc(f.condicoes || '—')}</td>
          <td class="dir">${brl(totalCompras(f.id))}</td>
          <td class="acoes"><button class="link" data-act="forn:ver" data-id="${f.id}">Detalhes</button> <button class="link btn-ico" data-act="forn:editar" data-id="${f.id}" title="Editar">${ICO_ACAO.editar}</button> <button class="link perigo btn-ico" data-act="forn:excluir" data-id="${f.id}" title="Excluir">${ICO_ACAO.excluir}</button></td>
        </tr>`).join('');
      return pagina({
        titulo: 'Fornecedores',
        sub: `${forns.length} fornecedor(es) · ${brl(totalGeral)} em compras`,
        acoesHtml: `${buscaTabela('#tb-forn', 'Buscar fornecedor ou insumo')}<button class="btn" data-act="forn:novo">+ Novo fornecedor</button>`,
        dica: `Guarde <strong>contato</strong>, <strong>prazo de entrega</strong> e <strong>condições de pagamento</strong> de cada fornecedor. Os <em>Detalhes</em> mostram o histórico de compras e os materiais fornecidos, útil para comparar preços e planejar a reposição.`,
        corpo: forns.length ? `<div class="tabela-wrap"><table class="tbl">
          <thead><tr><th>Fornecedor</th><th>Contato</th><th>Prazo</th><th>Condições</th><th class="dir">Total comprado</th><th></th></tr></thead>
          <tbody id="tb-forn">${linhas}</tbody></table></div>`
          : vazio('Nenhum fornecedor cadastrado. Cadastre quem vende os seus fios e embalagens.', '<button class="btn" data-act="forn:novo">Cadastrar fornecedor</button>'),
      });
    },
  };

  function formFornecedor(f = {}) {
    openModal(`
      <h2>${f.id ? 'Editar fornecedor' : 'Novo fornecedor'}</h2>
      <form class="form" data-form="fornecedor">
        <input type="hidden" name="id" value="${esc(f.id)}">
        <label>Nome da empresa ou fornecedor *<input name="nome" required value="${esc(f.nome)}"></label>
        <div class="grid-2">
          <label>CNPJ ou CPF<input name="documento" value="${esc(f.documento)}"></label>
          <label>Pessoa de contato<input name="contato" value="${esc(f.contato)}"></label>
          <label>WhatsApp<input name="telefone" inputmode="tel" value="${esc(f.telefone)}"></label>
          <label>E-mail<input type="email" name="email" value="${esc(f.email)}"></label>
          <label>Prazo de entrega (dias)<input type="number" min="0" name="prazoDias" value="${f.prazoDias ?? 5}"></label>
          <label>Condições de pagamento<input name="condicoes" value="${esc(f.condicoes)}" placeholder="Ex.: 30 dias, Pix à vista"></label>
        </div>
        <label>Insumos que fornece<input name="insumos" value="${esc(f.insumos)}" placeholder="Ex.: fios de algodão, embalagens"></label>
        <label>Observações<textarea name="obs" rows="2">${esc(f.obs)}</textarea></label>
        <button class="btn bloco" type="submit">Salvar fornecedor</button>
      </form>`);
  }

  forms.fornecedor = (f) => {
    const fd = new FormData(f);
    const id = fd.get('id');
    Db.save('fornecedores', {
      nome: String(fd.get('nome')).trim(), documento: fd.get('documento') || '', contato: fd.get('contato') || '',
      telefone: fd.get('telefone') || '', email: fd.get('email') || '', prazoDias: Math.max(0, parseInt(fd.get('prazoDias'), 10) || 0),
      condicoes: fd.get('condicoes') || '', insumos: fd.get('insumos') || '', obs: fd.get('obs') || '', ...(id ? { id } : {}),
    });
    closeModal();
    toast('Fornecedor salvo', 'ok');
    refresh();
  };

  acoes['forn:novo'] = () => formFornecedor();
  acoes['forn:editar'] = (el) => formFornecedor(Db.find('fornecedores', el.dataset.id) || {});
  acoes['forn:ver'] = (el) => {
    const f = Db.find('fornecedores', el.dataset.id);
    if (!f) return;
    const compras = Db.all('compras').filter((c) => c.fornecedorId === f.id).sort((a, b) => b.data.localeCompare(a.data));
    const mats = Db.all('materiais').filter((m) => m.fornecedorId === f.id);
    openModal(`
      <h2>${esc(f.nome)}</h2>
      <p class="muted pequeno">${esc(f.insumos || 'Sem insumos informados')}</p>
      <dl class="resumo-lista">
        <div><dt>Contato</dt><dd>${esc(f.contato || '—')}</dd></div>
        <div><dt>WhatsApp</dt><dd>${f.telefone ? `<a href="https://wa.me/55${digits(f.telefone)}" target="_blank" rel="noopener">${esc(f.telefone)}</a>` : '—'}</dd></div>
        <div><dt>E-mail</dt><dd>${esc(f.email || '—')}</dd></div>
        <div><dt>Documento</dt><dd>${esc(f.documento || '—')}</dd></div>
        <div><dt>Prazo / pagamento</dt><dd>${f.prazoDias || 0} dia(s) · ${esc(f.condicoes || '—')}</dd></div>
        <div><dt>Total comprado</dt><dd><strong>${brl(totalCompras(f.id))}</strong></dd></div>
      </dl>
      <h3 class="mt">Materiais fornecidos</h3>
      ${mats.length ? `<ul class="lista">${mats.map((m) => `<li><span>${esc(m.nome)}</span><span class="pequeno">${brl(m.custoUnit)}/${esc(m.unidade)}</span></li>`).join('')}</ul>` : '<p class="muted pequeno">Nenhum material vinculado.</p>'}
      <h3 class="mt">Compras</h3>
      ${compras.length ? `<ul class="lista">${compras.map((c) => `<li><span>${data(c.data)} · ${c.itens.length} item(ns)</span><span class="pequeno">${c.pago ? 'Paga' : 'A pagar'} · ${brl(valorCompra(c))}</span></li>`).join('')}</ul>` : '<p class="muted pequeno">Sem compras ainda.</p>'}
      <div class="row gap mt"><button class="btn ghost" data-act="forn:editar" data-id="${f.id}">Editar</button><a class="btn" href="#/compras?nova=1" data-fechar>Registrar compra</a></div>`, 'modal-l');
  };

  acoes['forn:excluir'] = (el) => {
    const f = Db.find('fornecedores', el.dataset.id);
    if (!f) return;
    if (Db.all('compras').some((c) => c.fornecedorId === f.id) || Db.all('materiais').some((m) => m.fornecedorId === f.id)) {
      toast('Este fornecedor tem compras ou materiais vinculados. Edite-o em vez de excluir.', 'erro');
      return;
    }
    UI.confirmar(`Excluir o fornecedor “${f.nome}”?`, () => {
      Db.remove('fornecedores', f.id);
      toast('Fornecedor excluído');
      refresh();
    });
  };
})();
