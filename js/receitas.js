/* Receitas: catálogo de tutoriais de cada peça (materiais, ferramentas, passos e fotos).
   Cada peça aponta para a sua receita; os pedidos mostram a receita e os materiais necessários. */
(function () {
  const { $, $$, esc, brl, kpi, pagina, card, badge, vazio, buscaTabela, ICO_ACAO, toast, openModal, closeModal, confirmar, refresh, acoes, forms, mudancas, entradas, modulos, tiposMat } = UI;

  const DIF = { facil: 'Fácil', medio: 'Médio', avancado: 'Avançado' };
  const TOM_DIF = { facil: 'sage', medio: 'caramel', avancado: 'terra' };

  const linhas = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const pecasDa = (r) => Db.all('produtos').filter((p) => p.receitaId === r.id);
  const custoReceita = (r) => (r.materiais || []).reduce((a, l) => {
    const m = Db.find('materiais', l.materialId);
    return a + (m ? (Number(m.custoUnit) || 0) * (Number(l.qtd) || 0) : 0);
  }, 0);

  /* Foto da receita: foto enviada, link, ou capa colorida gerada (com novelo em SVG) */
  function capa(r, classe = '') {
    if (r.capa) return `<div class="capa ${classe}"><img src="${esc(r.capa)}" alt="Foto de ${esc(r.nome)}" loading="lazy"></div>`;
    return `<div class="capa capa-gen ${classe}" style="--cor:${esc(r.cor || '#C9A27E')}">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="42" class="novelo"/>
        <path d="M24 48 C44 28, 80 34, 98 60" class="fio"/>
        <path d="M26 78 C50 62, 72 92, 96 68" class="fio"/>
        <path d="M42 20 C32 46, 54 96, 46 104" class="fio"/>
        <path d="M72 18 C84 48, 66 92, 86 102" class="fio"/>
      </svg></div>`;
  }

  /* Ligações com pedidos: cada peça vendida mostra a receita (ou alerta se não tiver) */
  function linksPedido(p) {
    return (p.itens || []).map((i) => {
      const prod = Db.find('produtos', i.produtoId);
      if (!prod) return '';
      const r = prod.receitaId && Db.find('receitas', prod.receitaId);
      return r
        ? `<a class="chip-link" data-act="ignorar" href="#/receitas/${r.id}">Receita: ${esc(r.nome)}</a>`
        : `<span class="chip-alerta">Sem receita: ${esc(prod.nome)}</span>`;
    }).join('');
  }

  /* Materiais que o pedido consome, somando as receitas das peças */
  function blocoPedido(p) {
    const need = {};
    (p.itens || []).forEach((i) => {
      const prod = Db.find('produtos', i.produtoId);
      const r = prod && prod.receitaId && Db.find('receitas', prod.receitaId);
      if (!r) return;
      (r.materiais || []).forEach((l) => { need[l.materialId] = (need[l.materialId] || 0) + (Number(l.qtd) || 0) * i.qtd; });
    });
    const ids = Object.keys(need);
    if (!ids.length) return '<p class="pequeno muted mt">Sem receita cadastrada para estas peças. Cadastre em Receitas para ver os materiais.</p>';
    return `<h3 class="mt">Materiais para produzir</h3><ul class="lista">${ids.map((id) => {
      const m = Db.find('materiais', id) || { nome: 'Material removido', unidade: '', quantidade: 0 };
      const falta = Math.max(0, need[id] - (Number(m.quantidade) || 0));
      return `<li><span>${esc(m.nome)}</span><span class="pequeno">${need[id]} ${esc(m.unidade)} ${falta ? badge('faltam ' + falta, 'terra') : badge('em estoque', 'sage')}</span></li>`;
    }).join('')}</ul>`;
  }

  /* ---------- Lista de receitas ---------- */

  const cardReceita = (r) => {
    const pecas = pecasDa(r);
    const busca = [r.nome, (r.materiais || []).map((l) => (Db.find('materiais', l.materialId) || {}).nome).join(' '), pecas.map((p) => p.nome).join(' ')].join(' ').toLowerCase();
    return `
    <article class="rcard" data-busca="${esc(busca)}">
      <a href="#/receitas/${r.id}" class="rcard-link" aria-label="Abrir receita ${esc(r.nome)}">${capa(r)}</a>
      <div class="rcard-corpo">
        <div class="row between wrap gap">${badge(DIF[r.dificuldade] || '—', TOM_DIF[r.dificuldade] || 'neutro')}<span class="pequeno muted">${r.tempoHoras ? r.tempoHoras + ' h' : ''}</span></div>
        <h3>${esc(r.nome)}</h3>
        <p class="pequeno muted">${esc(r.descricao || '')}</p>
        <div class="rcard-meta"><span>Agulha ${esc(r.agulha || '—')}</span><span>${esc(r.tamanho || '—')}</span><span>${(r.passos || []).length} passos</span></div>
        <p class="pequeno rcard-rod">${pecas.length ? 'Peça: ' + pecas.map((p) => esc(p.nome)).join(', ') : '<span class="texto-alerta">Não vinculada a nenhuma peça</span>'}</p>
      </div>
    </article>`;
  };

  function lista(qs) {
    const todas = Db.all('receitas');
    const filtro = qs.get('dif') || '';
    const itens = todas.filter((r) => !filtro || r.dificuldade === filtro).sort((a, b) => a.nome.localeCompare(b.nome));
    const produtos = Db.all('produtos').filter((p) => p.ativo !== false);
    const semReceita = produtos.filter((p) => !p.receitaId).length;
    const chip = (v, t) => `<a href="#/receitas${v ? '?dif=' + v : ''}" class="filtro-chip ${filtro === v ? 'on' : ''}">${t}</a>`;
    return pagina({
      titulo: 'Receitas',
      sub: 'Tutoriais de cada peça: materiais, ferramentas, passos e fotos',
      acoesHtml: `${buscaTabela('.grade-receitas', 'Buscar receita, material ou peça')}<button class="btn" data-act="receita:novo">+ Nova receita</button>`,
      dica: `Cada <strong>receita</strong> é o tutorial de uma peça. Ela reúne materiais por peça, ferramentas, passos e fotos do processo. Toda peça vinculada a uma receita aparece nos pedidos, com os materiais que a produção precisa. Vincule uma receita em <a href="#/pecas">Peças e estoque</a>.`,
      corpo: `
        <div class="kpis">
          ${kpi({ rotulo: 'Receitas', valor: todas.length, ajuda: 'Tutoriais cadastrados', tom: 'sage' })}
          ${kpi({ rotulo: 'Peças com receita', valor: produtos.length - semReceita, ajuda: 'de ' + produtos.length + ' peças ativas' })}
          ${kpi({ rotulo: 'Sem receita', valor: semReceita, ajuda: semReceita ? 'Cadastre antes de vender' : 'Tudo padronizado', tom: semReceita ? 'terra' : '' })}
        </div>
        <div class="filtro-linha">${chip('', 'Todas')}${chip('facil', 'Fácil')}${chip('medio', 'Médio')}${chip('avancado', 'Avançado')}</div>
        ${itens.length ? `<div class="grade-receitas">${itens.map(cardReceita).join('')}</div>`
          : vazio('Nenhuma receita nesta categoria.', '<button class="btn ghost" data-act="receita:novo">Cadastrar receita</button>')}`,
    });
  }

  /* ---------- Detalhe da receita ---------- */

  function detalhe(id) {
    const r = Db.find('receitas', id);
    if (!r) return pagina({ titulo: 'Receita não encontrada', corpo: '<a class="btn ghost" href="#/receitas">Voltar às receitas</a>' });
    const pecas = pecasDa(r);
    const mats = (r.materiais || []).map((l) => {
      const m = Db.find('materiais', l.materialId) || { nome: 'Material removido', unidade: '', quantidade: 0, custoUnit: 0 };
      const falta = Math.max(0, (Number(l.qtd) || 0) - (Number(m.quantidade) || 0));
      return { nome: m.nome, qtd: l.qtd, unidade: m.unidade, custo: (Number(m.custoUnit) || 0) * (Number(l.qtd) || 0), falta, ico: (m.nome || '?').charAt(0) };
    });
    const logoImg = document.querySelector('.side-brand img');
    const logoSrc = logoImg ? logoImg.src : 'assets/logo-siena.jpg';

    /* ---- PDF preview inline ---- */
    const pdfMats = mats.map((m) => `
      <div class="pdf-mat">
        <span class="pdf-mat-ico">${esc(m.ico)}</span>
        <div class="pdf-mat-info">
          <strong>${esc(m.nome)}</strong>
          <span>${m.qtd} ${esc(m.unidade)}</span>
        </div>
      </div>`).join('') || '<p class="pdf-muted">Nenhum material</p>';

    const pdfFerramentas = (r.ferramentas || []).length
      ? `<div class="pdf-chips">${r.ferramentas.map((f) => `<span class="pdf-chip">${esc(f)}</span>`).join('')}</div>`
      : '<p class="pdf-muted">Nenhuma ferramenta</p>';

    const pdfPassos = (r.passos || []).map((t, i) => `
      <div class="pdf-passo">
        <span class="pdf-passo-n">${i + 1}</span>
        <p>${esc(t)}</p>
      </div>`).join('') || '<p class="pdf-muted">Nenhum passo cadastrado</p>';

    const pdfGaleria = (r.galeria || []).length
      ? `<div class="pdf-galeria">${r.galeria.map((src, i) => `<img src="${esc(src)}" alt="Foto ${i + 1}" loading="lazy">`).join('')}</div>`
      : '';

    const pdfPecas = pecas.length
      ? pecas.map((p) => `<span class="pdf-chip">${esc(p.nome)} · ${brl(p.preco)}</span>`).join('')
      : '<span class="pdf-muted">Nenhuma peça vinculada</span>';

    /* Preview: PDF embed (se tiver) + documento visual sempre */
    const pdfEmbed = r.pdf
      ? `<div class="pdf-embed-wrap">
           <div class="pdf-embed-head">
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="20" height="20"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/></svg>
             <span>Tutorial em PDF</span>
           </div>
           <embed src="${r.pdf}" type="application/pdf" class="pdf-embed">
         </div>`
      : '';

    const previewContent = `
      ${pdfEmbed}
      <div class="pdf-preview-wrap">
        <!-- Página 1: capa + info -->
        <div class="pdf-page">
          <div class="pdf-hero" style="--cor:${esc(r.cor || '#C9A27E')}">
            ${r.capa ? `<img class="pdf-hero-img" src="${esc(r.capa)}" alt="">` : `<div class="pdf-hero-gen"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="42" fill="rgba(255,255,255,.18)" stroke="rgba(255,255,255,.6)" stroke-width="2"/><path d="M24 48 C44 28,80 34,98 60" fill="none" stroke="rgba(255,255,255,.8)" stroke-width="3" stroke-linecap="round"/><path d="M26 78 C50 62,72 92,96 68" fill="none" stroke="rgba(255,255,255,.8)" stroke-width="3" stroke-linecap="round"/></svg></div>`}
            <div class="pdf-hero-overlay">
              <img class="pdf-logo" src="${esc(logoSrc)}" alt="Siena">
              <h1>${esc(r.nome)}</h1>
              <p>${esc(r.descricao || 'Receita artesanal em crochê')}</p>
            </div>
          </div>
          <div class="pdf-body">
            <div class="pdf-info-row">
              <div class="pdf-info"><span class="pdf-label">Dificuldade</span><strong>${DIF[r.dificuldade] || '—'}</strong></div>
              <div class="pdf-info"><span class="pdf-label">Tempo</span><strong>${r.tempoHoras ? r.tempoHoras + ' horas' : '—'}</strong></div>
              <div class="pdf-info"><span class="pdf-label">Agulha</span><strong>${esc(r.agulha || '—')}</strong></div>
              <div class="pdf-info"><span class="pdf-label">Tamanho</span><strong>${esc(r.tamanho || '—')}</strong></div>
            </div>
            <div class="pdf-info-row" style="margin-top:12px">
              <div class="pdf-info"><span class="pdf-label">Custo estimado</span><strong>${brl(custoReceita(r))}</strong></div>
              <div class="pdf-info" style="flex:2"><span class="pdf-label">Peças que usam esta receita</span><div style="margin-top:4px">${pdfPecas}</div></div>
            </div>
          </div>
        </div>

        <!-- Página 2: materiais + ferramentas -->
        <div class="pdf-page">
          <div class="pdf-body pdf-body-full">
            <div class="pdf-sec-head">Materiais necessários</div>
            <div class="pdf-mats-grid">${pdfMats}</div>
            <div class="pdf-sep"></div>
            <div class="pdf-sec-head">Ferramentas</div>
            ${pdfFerramentas}
          </div>
        </div>

        <!-- Página 3: passo a passo -->
        <div class="pdf-page">
          <div class="pdf-body pdf-body-full">
            <div class="pdf-sec-head">Passo a passo</div>
            <div class="pdf-passos">${pdfPassos}</div>
          </div>
        </div>

        ${pdfGaleria ? `
        <!-- Página 4: galeria -->
        <div class="pdf-page">
          <div class="pdf-body pdf-body-full">
            <div class="pdf-sec-head">Galeria do processo</div>
            ${pdfGaleria}
          </div>
        </div>` : ''}
      </div>`;

    return pagina({
      titulo: esc(r.nome),
      sub: `${DIF[r.dificuldade] || ''} · ${r.tempoHoras ? r.tempoHoras + ' h de trabalho' : 'tempo não informado'}`,
      acoesHtml: `<a class="btn ghost" href="#/receitas">Voltar</a><button class="btn ghost btn-ico" data-act="receita:editar" data-id="${r.id}" title="Editar receita">${ICO_ACAO.editar}</button><button class="btn ghost perigo btn-ico" data-act="receita:excluir" data-id="${r.id}" title="Excluir">${ICO_ACAO.excluir}</button>`,
      corpo: previewContent,
    });
  }

  modulos.receitas = {
    titulo: 'Receitas',
    render(partes, qs) {
      return partes[0] ? detalhe(partes[0]) : lista(qs);
    },
  };

  /* ---------- Formulário ---------- */

  const linhaMat = (l) => `
    <div class="linha-item linha-mat">
      <select name="mat" aria-label="Material">${Db.all('materiais').map((m) => `<option value="${m.id}" ${m.id === l.materialId ? 'selected' : ''}>${esc(m.nome)} (${esc(m.unidade)})</option>`).join('')}</select>
      <input type="number" name="mq" min="0" step="0.5" value="${l.qtd}" class="qtd" aria-label="Quantidade">
      <button type="button" class="link danger" data-act="receita:remover-mat">remover</button>
    </div>`;

  const lerGaleria = () => { try { return JSON.parse($('#rc-galeria').value || '[]'); } catch (e) { return []; } };

  function galeriaEdit() {
    const g = lerGaleria();
    $('#rc-galeria-view').innerHTML = g.map((src, i) => `
      <div class="thumb-g"><img src="${esc(src)}" alt="Foto ${i + 1}"><button type="button" class="link danger" data-act="receita:tirar-foto" data-i="${i}">remover</button></div>`).join('')
      || '<p class="pequeno muted">Nenhuma foto do processo ainda.</p>';
  }

  function formReceita(r = {}) {
    const mats = (r.materiais && r.materiais.length ? r.materiais : [{ materialId: '', qtd: 1 }]).map(linhaMat).join('');
    openModal(`
      <div class="modal-topo"><span class="tag-tec">${r.id ? 'EDITAR · ' + esc(r.id) : 'NOVA RECEITA'}</span></div>
      <h2>${r.id ? esc(r.nome) : 'Nova receita'}</h2>
      <form class="form" data-form="receita">
        <input type="hidden" name="id" value="${esc(r.id || '')}">
        <input type="hidden" name="capa" id="rc-capa" value="${esc(r.capa || '')}">
        <input type="hidden" name="galeria" id="rc-galeria" value="${esc(JSON.stringify(r.galeria || []))}">

        <fieldset class="bloco-campo">
          <legend>Capa</legend>
          <div class="capa-edit">
            <div id="rc-preview" class="capa-prev">${capa({ capa: r.capa, nome: r.nome, cor: r.cor })}</div>
            <div class="capa-campos">
              <label class="arquivo">Enviar foto do computador<input type="file" accept="image/*" data-mudanca="receita-capa"></label>
              <label>ou link da imagem<input placeholder="https://..." value="${esc(r.capa && !r.capa.startsWith('data:') ? r.capa : '')}" data-entrada="capa-url"></label>
              <p class="pequeno muted">Sem foto, a peça ganha uma capa colorida automática.</p>
            </div>
          </div>
        </fieldset>

        <fieldset class="bloco-campo">
          <legend>Dados</legend>
          <div class="grid-2">
            <label>Nome da receita *<input name="nome" required value="${esc(r.nome)}"></label>
            <label>Dificuldade<select name="dificuldade">${Object.entries(DIF).map(([v, t]) => `<option value="${v}" ${r.dificuldade === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label>Tempo estimado (horas)<input type="number" step="0.5" min="0" name="tempoHoras" value="${r.tempoHoras ?? ''}"></label>
            <label>Tamanho final<input name="tamanho" value="${esc(r.tamanho)}"></label>
            <label>Agulha<input name="agulha" placeholder="Ex.: 3 mm" value="${esc(r.agulha)}"></label>
            <label>Cor de identificação<input type="color" name="cor" value="${r.cor || '#C9A27E'}"></label>
          </div>
          <label>Descrição curta<textarea name="descricao" rows="2">${esc(r.descricao)}</textarea></label>
        </fieldset>

        <fieldset class="bloco-campo">
          <legend>Materiais por peça</legend>
          <div id="rc-mats">${mats}</div>
          <div class="mat-acoes-row">
            <button type="button" class="link" data-act="receita:linha-mat">+ incluir material existente</button>
            <button type="button" class="link" data-act="receita:novo-mat-inline">+ criar novo material</button>
          </div>
          <div id="rc-novo-mat" class="novo-mat-inline" style="display:none">
            <div class="grid-2">
              <label>Nome *<input id="rc-nm-nome" placeholder="Ex.: Linha Barroco"></label>
              <label>Unidade *<input id="rc-nm-unidade" placeholder="Ex.: metros, gramas, unidade"></label>
              <label>Tipo<select id="rc-nm-tipo">${Object.entries(tiposMat()).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
              <label>Custo unitário<input type="number" step="0.01" min="0" id="rc-nm-custo" value="0"></label>
            </div>
            <div class="mat-acoes-row" style="margin-top:8px">
              <button type="button" class="btn pequeno" data-act="receita:salvar-novo-mat">Salvar e incluir</button>
              <button type="button" class="link" data-act="receita:cancelar-novo-mat">cancelar</button>
            </div>
          </div>
        </fieldset>

        <fieldset class="bloco-campo">
          <legend>Ferramentas e passo a passo</legend>
          <label>Ferramentas (uma por linha)<textarea name="ferramentas" rows="3">${esc((r.ferramentas || []).join('\n'))}</textarea></label>
          <label>Passos (um por linha, na ordem)<textarea name="passos" rows="6">${esc((r.passos || []).join('\n'))}</textarea></label>
        </fieldset>

        <fieldset class="bloco-campo">
          <legend>PDF do tutorial</legend>
          <input type="hidden" name="pdf" id="rc-pdf" value="${esc(r.pdf || '')}">
          <label class="arquivo">Anexar PDF da receita<input type="file" accept="application/pdf" data-mudanca="receita-pdf"></label>
          <div id="rc-pdf-view">${r.pdf ? '<p class="pequeno texto-ok">✓ PDF anexado</p>' : '<p class="pequeno muted">Nenhum PDF anexado.</p>'}</div>
          ${r.pdf ? '<button type="button" class="link danger" data-act="receita:tirar-pdf">remover PDF</button>' : ''}
        </fieldset>

        <fieldset class="bloco-campo">
          <legend>Galeria do processo</legend>
          <label class="arquivo">Adicionar fotos (até 8 por vez)<input type="file" accept="image/*" multiple data-mudanca="receita-galeria"></label>
          <div id="rc-galeria-view" class="galeria-edit"></div>
        </fieldset>

        <button class="btn bloco" type="submit">Salvar receita</button>
      </form>`, 'modal-l');
    galeriaEdit();
  }

  /* Lê a imagem, reduz para 900 px e devolve JPEG em data URL (cabe no armazenamento) */
  function lerImagem(file, cb) {
    if (!file) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 900 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        cb(c.toDataURL('image/jpeg', 0.82));
      };
      img.src = leitor.result;
    };
    leitor.readAsDataURL(file);
  }

  mudancas['receita-capa'] = (t) => lerImagem(t.files[0], (src) => {
    $('#rc-capa').value = src;
    $('#rc-preview').innerHTML = capa({ capa: src });
  });

  mudancas['receita-galeria'] = (t) => {
    const arquivos = [...t.files].slice(0, 8);
    const g = lerGaleria();
    let pendentes = arquivos.length;
    arquivos.forEach((file) => lerImagem(file, (src) => {
      g.push(src);
      if (--pendentes === 0) {
        $('#rc-galeria').value = JSON.stringify(g);
        galeriaEdit();
      }
    }));
    t.value = '';
  };

  mudancas['receita-pdf'] = (t) => {
    const file = t.files[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { toast('PDF muito grande (máx 8 MB)', 'erro'); t.value = ''; return; }
    const leitor = new FileReader();
    leitor.onload = () => {
      $('#rc-pdf').value = leitor.result;
      $('#rc-pdf-view').innerHTML = '<p class="pequeno texto-ok">✓ PDF anexado (' + (file.size / 1024 / 1024).toFixed(1) + ' MB)</p>';
    };
    leitor.readAsDataURL(file);
    t.value = '';
  };

  acoes['receita:tirar-pdf'] = () => {
    $('#rc-pdf').value = '';
    $('#rc-pdf-view').innerHTML = '<p class="pequeno muted">Nenhum PDF anexado.</p>';
  };

  entradas['capa-url'] = (t) => {
    const v = t.value.trim();
    $('#rc-capa').value = v;
    $('#rc-preview').innerHTML = capa({ capa: v });
  };

  acoes['receita:novo'] = () => formReceita();
  acoes['receita:editar'] = (el) => formReceita(Db.find('receitas', el.dataset.id) || {});
  acoes['receita:linha-mat'] = () => { $('#rc-mats').insertAdjacentHTML('beforeend', linhaMat({ materialId: '', qtd: 1 })); };

  /* Criar novo material inline sem sair do form */
  acoes['receita:novo-mat-inline'] = () => {
    const box = $('#rc-novo-mat');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
  };
  acoes['receita:cancelar-novo-mat'] = () => { $('#rc-novo-mat').style.display = 'none'; };
  acoes['receita:salvar-novo-mat'] = () => {
    const nome = ($('#rc-nm-nome').value || '').trim();
    const unidade = ($('#rc-nm-unidade').value || '').trim();
    if (!nome || !unidade) { toast('Preencha nome e unidade do material.', 'erro'); return; }
    const novoMat = Db.save('materiais', {
      nome,
      unidade,
      tipo: $('#rc-nm-tipo').value || 'fio',
      custoUnit: Math.max(0, Number($('#rc-nm-custo').value) || 0),
      quantidade: 0,
    });
    toast('Material "' + nome + '" criado!', 'ok');
    /* Atualiza todos os selects de material no form */
    $$('#rc-mats select[name=mat]').forEach((sel) => {
      sel.insertAdjacentHTML('beforeend', `<option value="${novoMat.id}">${esc(novoMat.nome)} (${esc(novoMat.unidade)})</option>`);
    });
    /* Já adiciona uma linha com o novo material selecionado */
    $('#rc-mats').insertAdjacentHTML('beforeend', linhaMat({ materialId: novoMat.id, qtd: 1 }));
    /* Seleciona o novo material na última linha */
    const selects = $$('#rc-mats select[name=mat]');
    if (selects.length) selects[selects.length - 1].value = novoMat.id;
    /* Limpa e fecha */
    $('#rc-nm-nome').value = '';
    $('#rc-nm-unidade').value = '';
    $('#rc-nm-custo').value = '0';
    $('#rc-novo-mat').style.display = 'none';
  };
  acoes['receita:remover-mat'] = (el) => el.closest('.linha-mat').remove();
  acoes['receita:tirar-foto'] = (el) => {
    const g = lerGaleria();
    g.splice(Number(el.dataset.i), 1);
    $('#rc-galeria').value = JSON.stringify(g);
    galeriaEdit();
  };

  acoes['receita:excluir'] = (el) => {
    const r = Db.find('receitas', el.dataset.id);
    if (!r) return;
    const n = pecasDa(r).length;
    confirmar(`Excluir a receita "${r.nome}"?${n ? ` As ${n} peça(s) que usam ela ficarão sem receita.` : ''}`, () => {
      pecasDa(r).forEach((p) => Db.save('produtos', { id: p.id, receitaId: '' }));
      Db.remove('receitas', r.id);
      toast('Receita excluída', 'ok');
      location.hash = '#/receitas';
    }, 'Excluir');
  };

  forms.receita = (f) => {
    const fd = new FormData(f);
    const nome = String(fd.get('nome') || '').trim();
    if (!nome) { toast('Dê um nome para a receita.', 'erro'); return; }
    const materiais = $$('#rc-mats .linha-mat').map((l) => ({
      materialId: l.querySelector('[name=mat]').value,
      qtd: Math.max(0, Number(l.querySelector('[name=mq]').value) || 0),
    })).filter((x) => x.materialId && x.qtd > 0);
    const id = String(fd.get('id') || '');
    const salva = Db.save('receitas', {
      ...(id ? { id } : {}),
      nome,
      dificuldade: fd.get('dificuldade') || 'facil',
      tempoHoras: Math.max(0, Number(fd.get('tempoHoras')) || 0),
      tamanho: fd.get('tamanho') || '',
      agulha: fd.get('agulha') || '',
      cor: fd.get('cor') || '#C9A27E',
      descricao: fd.get('descricao') || '',
      materiais,
      ferramentas: linhas(fd.get('ferramentas')),
      passos: linhas(fd.get('passos')),
      capa: fd.get('capa') || '',
      pdf: fd.get('pdf') || '',
      galeria: lerGaleria(),
    });
    closeModal();
    toast(id ? 'Receita atualizada' : 'Receita criada', 'ok');
    if (!id) { location.hash = '#/receitas/' + salva.id; } else { refresh(); }
  };

  window.Receitas = { linksPedido, blocoPedido, capa, pecasDa };
})();
