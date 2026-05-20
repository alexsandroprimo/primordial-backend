// src/services/crudFactory.js
// Gera CRUD completo + paginação + filtros para qualquer tabela
const { supabase } = require('../db/supabase');

function createCrudRouter(tabela, opts = {}) {
  const router = require('express').Router();
  const { authMiddleware, requireRole } = require('../middleware/auth');
  const { query, validationResult } = require('express-validator');

  const {
    camposLeitura   = '*',
    camposObrigatorios = [],
    rolesEscrita    = ['admin', 'gestor'],
    rolesLeitura    = ['admin', 'gestor', 'analista', 'viewer'],
    ordenacaoPadrao = 'criado_em',
    callbacks       = {},
  } = opts;

  // ── LIST / SEARCH ──────────────────────────────────────────
  router.get('/', authMiddleware, requireRole(...rolesLeitura), [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('q').optional().isString(),
    query('status').optional().isString(),
    query('order').optional().isString(),
    query('sort').optional().isIn(['asc', 'desc']),
  ], async (req, res) => {
    const erros = validationResult(req);
    if (!erros.isEmpty()) return res.status(400).json({ errors: erros.array() });

    const page   = parseInt(req.query.page  || 1);
    const limit  = parseInt(req.query.limit || 20);
    const offset = (page - 1) * limit;
    const ordem  = req.query.order || ordenacaoPadrao;
    const sort   = req.query.sort  || 'desc';

    let q = supabase
      .from(tabela)
      .select(camposLeitura, { count: 'exact' })
      .eq('empresa_id', req.user.empresa_id)
      .order(ordem, { ascending: sort === 'asc' })
      .range(offset, offset + limit - 1);

    if (req.query.status) q = q.eq('status', req.query.status);

    // Filtros extras passados como query params (ex: ?galpao_id=xxx)
    const filtrosExtras = Object.entries(req.query).filter(([k]) =>
      k.endsWith('_id') || opts.filtrosPermitidos?.includes(k)
    );
    filtrosExtras.forEach(([k, v]) => { q = q.eq(k, v); });

    if (callbacks.beforeList) q = await callbacks.beforeList(q, req);

    const { data, count, error } = await q;
    if (error) return res.status(500).json({ error: error.message });

    res.json({
      data,
      meta: { total: count, page, limit, pages: Math.ceil(count / limit) },
    });
  });

  // ── GET BY ID ──────────────────────────────────────────────
  router.get('/:id', authMiddleware, requireRole(...rolesLeitura), async (req, res) => {
    const { data, error } = await supabase
      .from(tabela)
      .select(camposLeitura)
      .eq('id', req.params.id)
      .eq('empresa_id', req.user.empresa_id)
      .single();

    if (error || !data) return res.status(404).json({ error: 'Não encontrado' });
    res.json(data);
  });

  // ── CREATE ─────────────────────────────────────────────────
  router.post('/', authMiddleware, requireRole(...rolesEscrita), async (req, res) => {
    const payload = { ...req.body, empresa_id: req.user.empresa_id };

    for (const campo of camposObrigatorios) {
      if (!payload[campo])
        return res.status(400).json({ error: `Campo obrigatório: ${campo}` });
    }

    if (callbacks.beforeCreate) await callbacks.beforeCreate(payload, req);

    const { data, error } = await supabase
      .from(tabela).insert(payload).select(camposLeitura).single();

    if (error) return res.status(400).json({ error: error.message });
    if (callbacks.afterCreate) await callbacks.afterCreate(data, req);

    res.status(201).json(data);
  });

  // ── UPDATE ─────────────────────────────────────────────────
  router.patch('/:id', authMiddleware, requireRole(...rolesEscrita), async (req, res) => {
    // Garante que só atualiza registros da própria empresa
    const { data: existe } = await supabase
      .from(tabela).select('id').eq('id', req.params.id).eq('empresa_id', req.user.empresa_id).single();
    if (!existe) return res.status(404).json({ error: 'Não encontrado' });

    const payload = { ...req.body };
    delete payload.empresa_id; // nunca permite mover entre empresas

    if (callbacks.beforeUpdate) await callbacks.beforeUpdate(payload, req);

    const { data, error } = await supabase
      .from(tabela).update(payload).eq('id', req.params.id).select(camposLeitura).single();

    if (error) return res.status(400).json({ error: error.message });
    res.json(data);
  });

  // ── DELETE (soft delete via ativo=false quando disponível) ──
  router.delete('/:id', authMiddleware, requireRole('admin', 'gestor'), async (req, res) => {
    const { data: existe } = await supabase
      .from(tabela).select('id, ativo').eq('id', req.params.id).eq('empresa_id', req.user.empresa_id).single();
    if (!existe) return res.status(404).json({ error: 'Não encontrado' });

    let error;
    if ('ativo' in existe) {
      // Soft delete
      ({ error } = await supabase.from(tabela).update({ ativo: false }).eq('id', req.params.id));
    } else {
      ({ error } = await supabase.from(tabela).delete().eq('id', req.params.id));
    }

    if (error) return res.status(400).json({ error: error.message });
    res.json({ message: 'Excluído com sucesso' });
  });

  return router;
}

module.exports = { createCrudRouter };
