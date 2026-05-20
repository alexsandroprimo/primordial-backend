// src/routes/index.js — Registra todas as rotas do sistema
const { createCrudRouter } = require('../services/crudFactory');
const { supabase } = require('../db/supabase');
const { authMiddleware, requireRole } = require('../middleware/auth');

// ── GALPÕES ────────────────────────────────────────────────────
const galpoes = createCrudRouter('galpoes', {
  camposLeitura: '*, condominios(id, nome, codigo)',
  camposObrigatorios: ['codigo', 'nome'],
  filtrosPermitidos: ['status', 'condominio_id'],
  ordenacaoPadrao: 'codigo',
  callbacks: {
    beforeList: async (q, req) => {
      if (req.query.disponivel === 'true') return q.eq('status', 'disponivel');
      return q;
    },
  },
});

// Rota especial: atualizar só o status
galpoes.patch('/:id/status', authMiddleware, requireRole('admin','gestor'), async (req, res) => {
  const { status } = req.body;
  const valid = ['disponivel','locado','negociacao','manutencao','reservado'];
  if (!valid.includes(status)) return res.status(400).json({ error: 'Status inválido' });
  const { data, error } = await supabase.from('galpoes')
    .update({ status }).eq('id', req.params.id).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// ── CLIENTES ───────────────────────────────────────────────────
const clientes = createCrudRouter('clientes', {
  camposObrigatorios: ['razao_social'],
  filtrosPermitidos: ['segmento'],
});

// ── PROPOSTAS ──────────────────────────────────────────────────
const propostas = createCrudRouter('propostas', {
  camposLeitura: '*, clientes(id, razao_social), galpoes(id, codigo, nome, abl)',
  camposObrigatorios: ['cliente_id', 'galpao_id', 'valor_mensal'],
  filtrosPermitidos: ['status', 'cliente_id', 'galpao_id'],
  callbacks: {
    beforeCreate: async (payload) => {
      // Auto-gera número sequencial
      const { count } = await supabase.from('propostas')
        .select('*', { count: 'exact', head: true })
        .eq('empresa_id', payload.empresa_id);
      const ano = new Date().getFullYear();
      payload.numero = `PRO-${ano}-${String((count || 0) + 1).padStart(3, '0')}`;
    },
  },
});

// ── CONTRATOS ──────────────────────────────────────────────────
const contratos = createCrudRouter('contratos', {
  camposLeitura: '*, clientes(id, razao_social, cnpj), galpoes(id, codigo, nome)',
  camposObrigatorios: ['cliente_id', 'galpao_id', 'valor_mensal', 'data_inicio', 'data_fim'],
  filtrosPermitidos: ['status', 'cliente_id', 'galpao_id'],
  callbacks: {
    beforeCreate: async (payload) => {
      const { count } = await supabase.from('contratos')
        .select('*', { count: 'exact', head: true }).eq('empresa_id', payload.empresa_id);
      const ano = new Date().getFullYear();
      payload.numero = `CT-${ano}-${String((count || 0) + 1).padStart(3, '0')}`;
      payload.prazo_meses = Math.round(
        (new Date(payload.data_fim) - new Date(payload.data_inicio)) / (1000 * 60 * 60 * 24 * 30)
      );
    },
    afterCreate: async (contrato) => {
      // Atualiza status do galpão para 'locado'
      await supabase.from('galpoes').update({ status: 'locado' }).eq('id', contrato.galpao_id);
      // Gera cobranças mensais automaticamente
      await gerarCobrancas(contrato);
    },
  },
});

// Gerar cobranças mensais para um contrato
async function gerarCobrancas(contrato) {
  const inicio  = new Date(contrato.data_inicio);
  const fim     = new Date(contrato.data_fim);
  const cobrancas = [];
  let atual = new Date(inicio);

  while (atual <= fim) {
    const venc = new Date(atual.getFullYear(), atual.getMonth(),
      contrato.dia_vencimento || 10);
    cobrancas.push({
      empresa_id:       contrato.empresa_id,
      contrato_id:      contrato.id,
      competencia:      `${atual.getFullYear()}-${String(atual.getMonth()+1).padStart(2,'0')}`,
      data_vencimento:  venc.toISOString().split('T')[0],
      valor_principal:  contrato.valor_mensal,
      status:           'pendente',
    });
    atual.setMonth(atual.getMonth() + 1);
  }

  if (cobrancas.length > 0) {
    await supabase.from('cobrancas').insert(cobrancas);
    console.log(`  💰 ${cobrancas.length} cobranças geradas para ${contrato.numero}`);
  }
}

// Exportar para uso externo
contratos._gerarCobrancas = gerarCobrancas;

// ── VISTORIAS ──────────────────────────────────────────────────
const vistorias = createCrudRouter('vistorias', {
  camposLeitura: '*, contratos(id, numero), galpoes(id, codigo, nome)',
  camposObrigatorios: ['galpao_id', 'tipo', 'data_agendada'],
  callbacks: {
    beforeCreate: async (payload) => {
      const { count } = await supabase.from('vistorias')
        .select('*', { count: 'exact', head: true }).eq('empresa_id', payload.empresa_id);
      const ano = new Date().getFullYear();
      payload.numero = `VIS-${ano}-${String((count || 0) + 1).padStart(3, '0')}`;
    },
  },
});

// ── GARANTIAS ──────────────────────────────────────────────────
const garantias = createCrudRouter('garantias', {
  camposLeitura: '*, contratos(id, numero, clientes(razao_social))',
  camposObrigatorios: ['contrato_id', 'tipo', 'data_vencimento'],
  filtrosPermitidos: ['status', 'contrato_id'],
});

// ── DOCUMENTOS ─────────────────────────────────────────────────
const documentos = createCrudRouter('documentos', {
  camposObrigatorios: ['entidade_tipo', 'entidade_id', 'tipo', 'nome'],
  filtrosPermitidos: ['entidade_tipo', 'entidade_id', 'tipo'],
});

// ── FINANCEIRO — COBRANÇAS ─────────────────────────────────────
const cobrancas = createCrudRouter('cobrancas', {
  camposLeitura: '*, contratos(id, numero, clientes(id, razao_social))',
  filtrosPermitidos: ['status', 'contrato_id'],
  ordenacaoPadrao: 'data_vencimento',
});

// Marcar cobrança como paga
cobrancas.post('/:id/pagar', authMiddleware, requireRole('admin','gestor','analista'), async (req, res) => {
  const { data_pagamento, comprovante_url } = req.body;
  const { data, error } = await supabase.from('cobrancas')
    .update({ status: 'pago', data_pagamento: data_pagamento || new Date().toISOString().split('T')[0], comprovante_url })
    .eq('id', req.params.id).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// ── OCORRÊNCIAS ────────────────────────────────────────────────
const ocorrencias = createCrudRouter('ocorrencias', {
  camposLeitura: '*, contratos(id, numero)',
  camposObrigatorios: ['tipo', 'titulo'],
  filtrosPermitidos: ['tipo', 'status', 'contrato_id'],
});

// ── NOTIFICAÇÕES ───────────────────────────────────────────────
const notificacoes = createCrudRouter('notificacoes', {
  filtrosPermitidos: ['tipo', 'status', 'contrato_id'],
  ordenacaoPadrao: 'criado_em',
});

// ── REAJUSTES ──────────────────────────────────────────────────
const reajustes = createCrudRouter('reajustes', {
  camposLeitura: '*, contratos(id, numero, valor_mensal)',
  filtrosPermitidos: ['contrato_id', 'aplicado'],
  ordenacaoPadrao: 'data_vigencia',
  callbacks: {
    beforeCreate: async (payload) => {
      const { data: ct } = await supabase.from('contratos')
        .select('valor_mensal').eq('id', payload.contrato_id).single();
      if (ct) payload.valor_anterior = ct.valor_mensal;
    },
    afterCreate: async (reajuste) => {
      if (reajuste.aplicado && reajuste.valor_reajustado) {
        await supabase.from('contratos')
          .update({ valor_mensal: reajuste.valor_reajustado })
          .eq('id', reajuste.contrato_id);
      }
    },
  },
});

// ── DASHBOARD ──────────────────────────────────────────────────
const dashboardRouter = require('express').Router();

dashboardRouter.get('/kpis', authMiddleware, async (req, res) => {
  const { data, error } = await supabase
    .from('vw_dashboard_kpis')
    .select('*')
    .eq('empresa_id', req.user.empresa_id)
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

dashboardRouter.get('/alertas', authMiddleware, async (req, res) => {
  const { data, error } = await supabase
    .from('vw_alertas')
    .select('*')
    .eq('empresa_id', req.user.empresa_id)
    .order('dias_restantes', { ascending: true })
    .limit(20);
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

dashboardRouter.get('/receita-mensal', authMiddleware, async (req, res) => {
  const { data, error } = await supabase
    .from('cobrancas')
    .select('competencia, valor_principal, status')
    .eq('empresa_id', req.user.empresa_id)
    .order('competencia', { ascending: true });
  if (error) return res.status(500).json({ error: error.message });

  // Agrupa por competência
  const grouped = data.reduce((acc, r) => {
    if (!acc[r.competencia]) acc[r.competencia] = { total: 0, pago: 0, pendente: 0 };
    acc[r.competencia].total     += Number(r.valor_principal);
    acc[r.competencia][r.status] = (acc[r.competencia][r.status] || 0) + Number(r.valor_principal);
    return acc;
  }, {});

  res.json(Object.entries(grouped).map(([mes, vals]) => ({ mes, ...vals })));
});

module.exports = {
  galpoes, clientes, propostas, contratos,
  vistorias, garantias, documentos, cobrancas,
  ocorrencias, notificacoes, reajustes,
  dashboard: dashboardRouter,
};
