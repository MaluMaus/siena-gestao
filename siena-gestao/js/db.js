/*
 * Dados e regras de negócio do Siena Gestão.
 * Hoje: localStorage no navegador. Em produção, troque Db.* por chamadas à API.
 *
 * Regras principais:
 *  - Pedido vira RECEITA quando é marcado como Finalizado ou Enviado (e volta atrás se desfeito).
 *  - Compra de fornecedor aumenta o ESTOQUE de materiais e gera uma DESPESA.
 *  - Peça pronta sai do estoque quando o pedido é fechado.
 */
(function () {
  const KEY = 'siena-gestao:v1';
  const FECHADOS = ['finalizado', 'enviado'];

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const iso = (d) => d.toISOString().slice(0, 10);
  const hoje = () => iso(new Date());
  const offset = (dias) => { const d = new Date(); d.setDate(d.getDate() + dias); return iso(d); };
  const ymAtual = () => hoje().slice(0, 7);
  const ymAnterior = (ym, n) => { const [a, m] = ym.split('-').map(Number); const d = new Date(a, m - 1 - n, 15); return iso(d).slice(0, 7); };

  function seed() {
    const fornecedores = [
      { id: 'f1', nome: 'Fios Vale Verde', documento: '12.345.678/0001-90', contato: 'Marina Costa', telefone: '11933331000', email: 'vendas@valeverde.exemplo', insumos: 'Fios de algodão e mercerizado', prazoDias: 5, condicoes: '30 dias', obs: 'Pedido mínimo de 5 novelos' },
      { id: 'f2', nome: 'Juta & Cia', documento: '', contato: 'Rafael Lima', telefone: '21988882222', email: '', insumos: 'Juta e sisal', prazoDias: 7, condicoes: 'Pix à vista', obs: '' },
      { id: 'f3', nome: 'Embalagens Kraft Ltda', documento: '98.765.432/0001-10', contato: 'Sônia', telefone: '11977773333', email: 'contato@kraft.exemplo', insumos: 'Embalagens, etiquetas e enchimento', prazoDias: 3, condicoes: '2x no cartão', obs: '' },
    ];
    const materiais = [
      { id: 'm1', nome: 'Fio Algodão Terracota 500 m', tipo: 'fio', unidade: 'novelo', quantidade: 6, minimo: 2, custoUnit: 22.5, fornecedorId: 'f1' },
      { id: 'm2', nome: 'Fio Algodão Sálvia 500 m', tipo: 'fio', unidade: 'novelo', quantidade: 1, minimo: 2, custoUnit: 24, fornecedorId: 'f1' },
      { id: 'm3', nome: 'Fio Mercerizado Off-white', tipo: 'fio', unidade: 'novelo', quantidade: 4, minimo: 2, custoUnit: 31, fornecedorId: 'f1' },
      { id: 'm4', nome: 'Fio de Juta natural', tipo: 'fio', unidade: 'novelo', quantidade: 3, minimo: 1, custoUnit: 18, fornecedorId: 'f2' },
      { id: 'm5', nome: 'Enchimento siliconizado 100 g', tipo: 'enchimento', unidade: 'pacote', quantidade: 2, minimo: 1, custoUnit: 15, fornecedorId: 'f3' },
      { id: 'm6', nome: 'Olhos de segurança 6 mm', tipo: 'acessorio', unidade: 'par', quantidade: 20, minimo: 10, custoUnit: 1.2, fornecedorId: 'f3' },
      { id: 'm7', nome: 'Embalagem kraft com etiqueta', tipo: 'embalagem', unidade: 'un', quantidade: 30, minimo: 10, custoUnit: 0.9, fornecedorId: 'f3' },
    ];
    const categorias = [
      { id: 'c-amigurumi', nome: 'Amigurumis' }, { id: 'c-praia', nome: 'Moda praia' },
      { id: 'c-decor', nome: 'Decoração' }, { id: 'c-bolsas', nome: 'Bolsas' },
    ];
    const produtos = [
      { id: 'p1', nome: 'Ursinho Mel', categoriaId: 'c-amigurumi', fio: 'Algodão 100%', tamanho: '20 cm', preco: 85, custo: 28, status: 'pronta', estoque: 4, prazoDias: 0, cor: '#C9A27E', ativo: true, destaque: true, descricao: 'Ursinho macio com olhos de segurança.' },
      { id: 'p2', nome: 'Conjunto Biquíni Maré', categoriaId: 'c-praia', fio: 'Algodão mercerizado', tamanho: 'P / M / G', preco: 149.9, custo: 52, status: 'encomenda', estoque: 0, prazoDias: 10, cor: '#7F9479', ativo: true, destaque: true, descricao: 'Top e calcinha em ponto baixo.' },
      { id: 'p3', nome: 'Tapete Sálvia', categoriaId: 'c-decor', fio: 'Malha (trapilho)', tamanho: '60 cm', preco: 220, custo: 96, status: 'encomenda', estoque: 0, prazoDias: 15, cor: '#A7B59B', ativo: true, destaque: true, descricao: 'Tapete redondo em malha.' },
      { id: 'p4', nome: 'Bolsa Terracota', categoriaId: 'c-bolsas', fio: 'Juta natural', tamanho: '30 x 25 cm', preco: 178, custo: 61, status: 'pronta', estoque: 2, prazoDias: 0, cor: '#A9583A', ativo: true, destaque: true, descricao: 'Bolsa de ombro em juta.' },
      { id: 'p5', nome: 'Almofada Bege', categoriaId: 'c-decor', fio: 'Algodão 100%', tamanho: '40 x 40 cm', preco: 120, custo: 41, status: 'encomenda', estoque: 0, prazoDias: 7, cor: '#D9C3A5', ativo: true, destaque: false, descricao: 'Capa de almofada em ponto alto.' },
      { id: 'p6', nome: 'Chapéu Verão', categoriaId: 'c-praia', fio: 'Algodão 100%', tamanho: 'Único', preco: 98, custo: 33, status: 'pronta', estoque: 3, prazoDias: 0, cor: '#E3B58F', ativo: true, destaque: false, descricao: 'Chapéu de praia leve.' },
      { id: 'p7', nome: 'Coelhinha Aurora', categoriaId: 'c-amigurumi', fio: 'Algodão 100%', tamanho: '25 cm', preco: 92, custo: 31, status: 'encomenda', estoque: 0, prazoDias: 5, cor: '#EDE0CF', ativo: true, destaque: false, descricao: 'Coelhinha com vestido de bolinhas.' },
    ];
    const clientes = [
      { id: 'c1', nome: 'Ana Luiza', telefone: '11987654321', email: 'ana@exemplo.com', endereco: '', obs: '' },
      { id: 'c2', nome: 'Bruna Souza', telefone: '21976543210', email: '', endereco: '', obs: 'Prefere cores neutras' },
      { id: 'c3', nome: 'Carla Mendes', telefone: '11955554444', email: '', endereco: '', obs: '' },
      { id: 'c4', nome: 'Diana Ribeiro', telefone: '11944445555', email: '', endereco: '', obs: 'Compra presentes no fim do ano' },
    ];

    // Pedidos de exemplo (histórico + em andamento)
    const P = Object.fromEntries(produtos.map((p) => [p.id, p]));
    const pedidos = [];
    const pedido = (n, clienteId, itens, diasAtras, status, extra = {}) => {
      const linhas = itens.map(([pid, qtd]) => ({ produtoId: pid, nome: P[pid].nome, qtd, preco: P[pid].preco, custoUnit: P[pid].custo }));
      pedidos.push({
        id: 'o' + n, codigo: 'SC-' + String(n).padStart(4, '0'), clienteId, origem: extra.origem || 'site',
        itens: linhas, total: linhas.reduce((a, l) => a + l.qtd * l.preco, 0), status,
        criadoEm: new Date(Date.now() - diasAtras * 86400000).toISOString(),
        entregaPrevista: extra.entrega || '', estoqueBaixado: FECHADOS.includes(status), detalhes: extra.detalhes || {},
      });
    };
    pedido(1, 'c1', [['p1', 2]], 150, 'enviado');
    pedido(2, 'c2', [['p2', 1]], 140, 'enviado');
    pedido(3, 'c3', [['p3', 1]], 128, 'finalizado');
    pedido(4, 'c1', [['p4', 1]], 110, 'enviado');
    pedido(5, 'c4', [['p5', 2]], 96, 'enviado');
    pedido(6, 'c2', [['p6', 2]], 80, 'finalizado');
    pedido(7, 'c3', [['p2', 1], ['p6', 1]], 62, 'enviado');
    pedido(8, 'c4', [['p1', 1], ['p7', 1]], 45, 'enviado');
    pedido(9, 'c1', [['p5', 1]], 30, 'finalizado');
    pedido(10, 'c2', [['p4', 1]], 18, 'enviado');
    pedido(11, 'c3', [['p7', 2]], 9, 'finalizado');
    pedido(12, 'c4', [['p3', 1]], 4, 'producao', { entrega: offset(6), origem: 'encomenda' });
    pedido(13, 'c1', [['p2', 1]], 2, 'orcamento');
    pedido(14, 'c2', [['p1', 3]], 1, 'producao', { entrega: offset(3) });

    // Compras de fornecedores (históricas e em aberto)
    const compras = [
      { id: 'k1', data: iso(new Date(Date.now() - 150 * 864e5)), fornecedorId: 'f1', itens: [{ materialId: 'm1', nome: 'Fio Algodão Terracota 500 m', qtd: 6, custoUnit: 22.5 }, { materialId: 'm3', nome: 'Fio Mercerizado Off-white', qtd: 4, custoUnit: 31 }], pago: true, forma: 'Pix', obs: '' },
      { id: 'k2', data: iso(new Date(Date.now() - 120 * 864e5)), fornecedorId: 'f2', itens: [{ materialId: 'm4', nome: 'Fio de Juta natural', qtd: 3, custoUnit: 18 }], pago: true, forma: 'Pix', obs: '' },
      { id: 'k3', data: iso(new Date(Date.now() - 100 * 864e5)), fornecedorId: 'f3', itens: [{ materialId: 'm5', nome: 'Enchimento siliconizado 100 g', qtd: 2, custoUnit: 15 }, { materialId: 'm6', nome: 'Olhos de segurança 6 mm', qtd: 20, custoUnit: 1.2 }, { materialId: 'm7', nome: 'Embalagem kraft com etiqueta', qtd: 30, custoUnit: 0.9 }], pago: true, forma: 'Cartão', obs: '' },
      { id: 'k4', data: iso(new Date(Date.now() - 60 * 864e5)), fornecedorId: 'f1', itens: [{ materialId: 'm1', nome: 'Fio Algodão Terracota 500 m', qtd: 6, custoUnit: 22.5 }, { materialId: 'm2', nome: 'Fio Algodão Sálvia 500 m', qtd: 4, custoUnit: 24 }], pago: true, forma: 'Boleto', obs: '' },
      { id: 'k5', data: iso(new Date(Date.now() - 20 * 864e5)), fornecedorId: 'f3', itens: [{ materialId: 'm7', nome: 'Embalagem kraft com etiqueta', qtd: 30, custoUnit: 0.9 }, { materialId: 'm5', nome: 'Enchimento siliconizado 100 g', qtd: 2, custoUnit: 15 }], pago: false, forma: 'Cartão', obs: 'Pagar até dia 15' },
      { id: 'k6', data: iso(new Date(Date.now() - 3 * 864e5)), fornecedorId: 'f1', itens: [{ materialId: 'm2', nome: 'Fio Algodão Sálvia 500 m', qtd: 4, custoUnit: 24 }], pago: false, forma: 'Boleto', obs: '' },
    ];

    // Lançamentos financeiros: derivados de pedidos e compras + lançamentos manuais
    const lancamentos = [];
    pedidos.filter((p) => FECHADOS.includes(p.status)).forEach((p) => {
      lancamentos.push({ id: 'l-' + p.id, data: p.criadoEm.slice(0, 10), tipo: 'receita', categoria: 'Vendas', descricao: `Pedido ${p.codigo}`, valor: p.total, origem: 'pedido', refId: p.id, situacao: p.id === 'o11' ? 'pendente' : 'recebido' });
    });
    compras.forEach((c) => {
      const f = fornecedores.find((x) => x.id === c.fornecedorId);
      const valor = c.itens.reduce((a, i) => a + i.qtd * i.custoUnit, 0);
      lancamentos.push({ id: 'l-' + c.id, data: c.data, tipo: 'despesa', categoria: 'Materiais', descricao: `Compra · ${f.nome}`, valor, origem: 'compra', refId: c.id, situacao: c.pago ? 'pago' : 'pendente' });
    });
    const ultimos = [4, 3, 2, 1, 0].map((n) => ymAnterior(ymAtual(), n));
    ultimos.forEach((ym) => {
      lancamentos.push({ id: 'l-aluguel-' + ym, data: `${ym}-05`, tipo: 'despesa', categoria: 'Custos fixos', descricao: 'Aluguel do ateliê', valor: 800, origem: 'manual', refId: '', situacao: 'pago' });
      lancamentos.push({ id: 'l-energia-' + ym, data: `${ym}-10`, tipo: 'despesa', categoria: 'Custos fixos', descricao: 'Energia e internet', valor: 210, origem: 'manual', refId: '', situacao: 'pago' });
    });
    lancamentos.push({ id: 'l-feira', data: `${ymAnterior(ymAtual(), 2)}-22`, tipo: 'receita', categoria: 'Feiras', descricao: 'Venda avulsa na feira de artesanato', valor: 380, origem: 'manual', refId: '', situacao: 'recebido' });
    lancamentos.push({ id: 'l-marketing', data: `${ymAnterior(ymAtual(), 1)}-18`, tipo: 'despesa', categoria: 'Marketing', descricao: 'Impulsionamento no Instagram', valor: 150, origem: 'manual', refId: '', situacao: 'pendente' });

    // Receitas (tutoriais) de exemplo: uma para cada peça
    const receitasBase = [
      { id: 'r1', produtoId: 'p1', nome: 'Ursinho Mel', dificuldade: 'medio', tempoHoras: 6, tamanho: '20 cm', agulha: '3 mm', cor: '#C9A27E', descricao: 'Corpo em espiral, focinho bordado e orelhinhas separadas.', materiais: [{ materialId: 'm3', qtd: 1 }, { materialId: 'm5', qtd: 1 }, { materialId: 'm6', qtd: 1 }], ferramentas: ['Agulha de crochê 3 mm', 'Agulha de tapeçaria', 'Marcador de pontos', 'Tesoura'], passos: ['Anel mágico com 6 pb. Aumente 2 pb em cada ponto até 36 pontos.', 'Mantenha sem aumentos por 8 carreiras para o corpo arredondar.', 'Diminua gradualmente e feche o corpo, deixando fio para costurar.', 'Recheie aos poucos e fixe os olhos de segurança na carreira 16.', 'Faça as orelhas (2 peças) e costure no topo da cabeça.'], capa: '', galeria: [] },
      { id: 'r2', produtoId: 'p2', nome: 'Biquíni Maré', dificuldade: 'medio', tempoHoras: 10, tamanho: 'P / M / G', agulha: '2,5 mm', cor: '#7F9479', descricao: 'Top e calcinha em ponto baixo, com alças de laço.', materiais: [{ materialId: 'm3', qtd: 2 }], ferramentas: ['Agulha 2,5 mm', 'Tesoura', 'Fita de ajuste'], passos: ['Inicie com corrente de 40 pontos para a base do top.', 'Faça 5 carreiras de ponto baixo em espiral, ajustando pela medida.', 'Na calcinha, trabalhe em espiral e diminua nas laterais.', 'Passe a fita pelos vãos e feche as alças com laço.'], capa: '', galeria: [] },
      { id: 'r3', produtoId: 'p3', nome: 'Tapete Sálvia', dificuldade: 'facil', tempoHoras: 14, tamanho: '60 cm', agulha: '8 mm', cor: '#A7B59B', descricao: 'Tapete redondo em malha, com aumentos regulares.', materiais: [{ materialId: 'm2', qtd: 3 }], ferramentas: ['Agulha 8 mm', 'Tesoura', 'Pino de costura'], passos: ['Anel mágico com 6 pb e aumentos em todas as carreiras.', 'Mantenha o círculo plano com 6 aumentos a cada volta.', 'Ao atingir 60 cm, faça o arremate e esconda as pontas.'], capa: '', galeria: [] },
      { id: 'r4', produtoId: 'p4', nome: 'Bolsa Terracota', dificuldade: 'avancado', tempoHoras: 12, tamanho: '30 x 25 cm', agulha: '5 mm', cor: '#A9583A', descricao: 'Bolsa de ombro em juta, com base oval e forro.', materiais: [{ materialId: 'm4', qtd: 2 }], ferramentas: ['Agulha 5 mm', 'Forro de tecido', 'Alça de couro'], passos: ['Base oval com corrente e pontos baixos, aumentando nas pontas.', 'Laterais em ponto alto, sem aumentos, até a altura desejada.', 'Costure o forro e fixe as alças pelo lado de dentro.'], capa: '', galeria: [] },
      { id: 'r5', produtoId: 'p5', nome: 'Almofada Bege', dificuldade: 'facil', tempoHoras: 8, tamanho: '40 x 40 cm', agulha: '4 mm', cor: '#D9C3A5', descricao: 'Capa de almofada em ponto alto, com fechamento em zíper.', materiais: [{ materialId: 'm3', qtd: 2 }], ferramentas: ['Agulha 4 mm', 'Zíper ou botões', 'Refil de almofada'], passos: ['Faça 2 quadrados de 40 cm em ponto alto.', 'Una as bordas pelo avesso com ponto corrido.', 'Feche com zíper ou botões e insira o refil.'], capa: '', galeria: [] },
      { id: 'r6', produtoId: 'p6', nome: 'Chapéu Verão', dificuldade: 'facil', tempoHoras: 4, tamanho: 'Único', agulha: '4 mm', cor: '#E3B58F', descricao: 'Chapéu de praia leve com aba em aumentos.', materiais: [{ materialId: 'm3', qtd: 1 }], ferramentas: ['Agulha 4 mm', 'Tesoura'], passos: ['Anel mágico com 8 pb e aumente até formar a copa.', 'Mantenha a altura da copa e faça a aba com aumentos.', 'Finalize com acabamento em ponto baixo na borda.'], capa: '', galeria: [] },
      { id: 'r7', produtoId: 'p7', nome: 'Coelhinha Aurora', dificuldade: 'medio', tempoHoras: 7, tamanho: '25 cm', agulha: '3 mm', cor: '#EDE0CF', descricao: 'Coelhinha com orelhas longas e vestido de bolinhas.', materiais: [{ materialId: 'm3', qtd: 1 }, { materialId: 'm5', qtd: 1 }, { materialId: 'm6', qtd: 1 }], ferramentas: ['Agulha 3 mm', 'Agulha de tapeçaria', 'Enchimento'], passos: ['Faça corpo e cabeça em peças separadas, com anel mágico.', 'Faça as orelhas longas e recheie com cuidado.', 'Bordar a carinha e o vestido de bolinhas com ponto atrás.'], capa: '', galeria: [] },
    ];
    const receitas = receitasBase.map(({ produtoId, ...r }) => r);
    produtos.forEach((p) => { const b = receitasBase.find((x) => x.produtoId === p.id); p.receitaId = b ? b.id : ''; });

    return {
      config: { nomeAtelie: 'Siena Crochê', valorHora: 25, senha: 'siena2026', margemPadrao: 40 },
      fornecedores, materiais, categorias, produtos, clientes, pedidos, compras, lancamentos, receitas,
    };
  }

  const armazenamento = { ok: true, erro: '' };

  let state = load();

  /* Estado do armazenamento: se o navegador bloquear ou estourar o espaço,
     o sistema avisa na tela em vez de fingir que salvou. */

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (!s.receitas) {
          // Migração: dados antigos ganham o catálogo de receitas de exemplo
          const base = seed();
          s.receitas = base.receitas;
          (s.produtos || []).forEach((p) => {
            const b = base.produtos.find((x) => x.id === p.id);
            if (b && !p.receitaId) p.receitaId = b.receitaId;
          });
        }
        return s;
      }
    } catch (e) {
      console.warn('Dados salvos ilegíveis; carregando exemplo.', e);
    }
    return persist(seed());
  }

  function persist(s) {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
      armazenamento.ok = true;
      armazenamento.erro = '';
    } catch (e) {
      armazenamento.ok = false;
      armazenamento.erro = (e && e.name) || 'erro';
      console.warn('Armazenamento indisponível neste navegador.', e);
    }
    return s;
  }

  const commit = () => persist(state);

  const Db = {
    uid, hoje, iso, offset, ymAtual, ymAnterior, armazenamento,
    all: (col) => state[col] || [],
    find: (col, id) => (state[col] || []).find((x) => x.id === id) || null,
    save(col, item) {
      const lista = state[col] || (state[col] = []);
      if (!item.id) {
        item.id = uid();
        lista.push(item);
      } else {
        const i = lista.findIndex((x) => x.id === item.id);
        if (i >= 0) lista[i] = { ...lista[i], ...item };
        else lista.push(item);
      }
      commit();
      return item;
    },
    remove(col, id) {
      state[col] = (state[col] || []).filter((x) => x.id !== id);
      commit();
    },
    config: () => state.config,
    setConfig(patch) {
      state.config = { ...state.config, ...patch };
      commit();
    },
    exportar: () => JSON.stringify(state, null, 2),
    importar(texto) {
      const obj = JSON.parse(texto);
      if (!obj || !Array.isArray(obj.pedidos) || !Array.isArray(obj.lancamentos)) throw new Error('Arquivo de backup inválido');
      state = obj;
      commit();
    },
    restaurar() {
      state = seed();
      commit();
    },
  };

  /* ---------- Regras de negócio ---------- */

  const Regras = {
    FECHADOS,

    lancamentosDe(origem, refId) {
      return Db.all('lancamentos').filter((l) => l.origem === origem && l.refId === refId);
    },

    /** Muda o status do pedido e aplica os efeitos em estoque e financeiro. */
    mudarStatusPedido(id, novo) {
      const p = Db.find('pedidos', id);
      if (!p || p.status === novo) return;
      const eraFechado = FECHADOS.includes(p.status);
      const agoraFechado = FECHADOS.includes(novo);

      if (agoraFechado && !eraFechado) {
        if (!p.estoqueBaixado) {
          p.itens.forEach((i) => {
            const prod = Db.find('produtos', i.produtoId);
            if (prod && prod.status === 'pronta') Db.save('produtos', { id: prod.id, estoque: Math.max(0, (Number(prod.estoque) || 0) - i.qtd) });
          });
        }
        if (!this.lancamentosDe('pedido', id).length) {
          Db.save('lancamentos', { data: hoje(), tipo: 'receita', categoria: 'Vendas', descricao: `Pedido ${p.codigo}`, valor: p.total, origem: 'pedido', refId: id, situacao: 'pendente' });
        }
        Db.save('pedidos', { id, status: novo, estoqueBaixado: true });
      } else if (!agoraFechado && eraFechado) {
        // Desfazer o fechamento: devolve estoque e remove a receita automática
        if (p.estoqueBaixado) {
          p.itens.forEach((i) => {
            const prod = Db.find('produtos', i.produtoId);
            if (prod && prod.status === 'pronta') Db.save('produtos', { id: prod.id, estoque: (Number(prod.estoque) || 0) + i.qtd });
          });
        }
        this.lancamentosDe('pedido', id).forEach((l) => Db.remove('lancamentos', l.id));
        Db.save('pedidos', { id, status: novo, estoqueBaixado: false });
      } else {
        Db.save('pedidos', { id, status: novo });
      }
    },

    excluirPedido(id) {
      const p = Db.find('pedidos', id);
      if (!p) return;
      if (FECHADOS.includes(p.status)) this.mudarStatusPedido(id, 'orcamento');
      Db.remove('pedidos', id);
    },

    /** Registra compra: aumenta estoque dos materiais e cria a despesa. */
    registrarCompra({ fornecedorId, data, itens, pago, forma, obs }) {
      const f = Db.find('fornecedores', fornecedorId);
      itens.forEach((i) => {
        const m = Db.find('materiais', i.materialId);
        if (m) Db.save('materiais', { id: m.id, quantidade: (Number(m.quantidade) || 0) + i.qtd, custoUnit: i.custoUnit });
      });
      const compra = Db.save('compras', {
        fornecedorId, data, pago: !!pago, forma, obs: obs || '',
        itens: itens.map((i) => ({ materialId: i.materialId, nome: i.nome, qtd: i.qtd, custoUnit: i.custoUnit })),
      });
      const valor = itens.reduce((a, i) => a + i.qtd * i.custoUnit, 0);
      Db.save('lancamentos', {
        data, tipo: 'despesa', categoria: 'Materiais', descricao: `Compra · ${f ? f.nome : 'Fornecedor'}`,
        valor, origem: 'compra', refId: compra.id, situacao: pago ? 'pago' : 'pendente',
      });
      return compra;
    },

    excluirCompra(id) {
      const c = Db.find('compras', id);
      if (!c) return;
      c.itens.forEach((i) => {
        const m = Db.find('materiais', i.materialId);
        if (m) Db.save('materiais', { id: m.id, quantidade: Math.max(0, (Number(m.quantidade) || 0) - i.qtd) });
      });
      this.lancamentosDe('compra', id).forEach((l) => Db.remove('lancamentos', l.id));
      Db.remove('compras', id);
    },
  };

  /* ---------- Números para painéis e relatórios ---------- */

  const Fin = {
    recebido: (l) => l.situacao === 'recebido' || l.situacao === 'pago',

    doMes(ym) {
      return Db.all('lancamentos').filter((l) => l.data.startsWith(ym)).sort((a, b) => b.data.localeCompare(a.data));
    },

    resumo(ym) {
      const l = this.doMes(ym);
      const receitas = l.filter((x) => x.tipo === 'receita').reduce((a, x) => a + x.valor, 0);
      const despesas = l.filter((x) => x.tipo === 'despesa').reduce((a, x) => a + x.valor, 0);
      const pend = Db.all('lancamentos').filter((x) => x.situacao === 'pendente');
      return {
        receitas, despesas, lucro: receitas - despesas,
        aReceber: pend.filter((x) => x.tipo === 'receita').reduce((a, x) => a + x.valor, 0),
        aPagar: pend.filter((x) => x.tipo === 'despesa').reduce((a, x) => a + x.valor, 0),
      };
    },

    /** Últimos n meses (inclui o atual): [{ym, receitas, despesas}] */
    serie(n = 6) {
      const out = [];
      for (let i = n - 1; i >= 0; i--) {
        const ym = Db.ymAnterior(Db.ymAtual(), i);
        const r = this.resumo(ym);
        out.push({ ym, receitas: r.receitas, despesas: r.despesas });
      }
      return out;
    },

    porCategoria(ym, tipo) {
      const mapa = {};
      this.doMes(ym).filter((x) => x.tipo === tipo).forEach((x) => { mapa[x.categoria] = (mapa[x.categoria] || 0) + x.valor; });
      return Object.entries(mapa).map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor);
    },

    /** Vendas por peça no período (pedidos fechados). desdeIso = 'YYYY-MM-DD' ou '' para tudo */
    vendasPorPeca(desdeIso = '') {
      const mapa = {};
      Db.all('pedidos').filter((p) => FECHADOS.includes(p.status) && (!desdeIso || p.criadoEm.slice(0, 10) >= desdeIso)).forEach((p) => {
        p.itens.forEach((i) => {
          const m = mapa[i.produtoId] || (mapa[i.produtoId] = { produtoId: i.produtoId, nome: i.nome, qtd: 0, receita: 0, custo: 0 });
          m.qtd += i.qtd;
          m.receita += i.qtd * i.preco;
          m.custo += i.qtd * (i.custoUnit || 0);
        });
      });
      return Object.values(mapa).sort((a, b) => b.qtd - a.qtd);
    },
  };

  window.Db = Db;
  window.Regras = Regras;
  window.Fin = Fin;
})();
