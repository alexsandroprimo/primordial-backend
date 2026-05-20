// src/routes/auth.js
const router  = require('express').Router();
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const { supabase } = require('../db/supabase');
const { authMiddleware } = require('../middleware/auth');

// ── POST /auth/login ──────────────────────────────────────────
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('senha').isLength({ min: 6 }),
], async (req, res) => {
  const erros = validationResult(req);
  if (!erros.isEmpty()) return res.status(400).json({ errors: erros.array() });

  const { email, senha } = req.body;

  const { data: usuario, error } = await supabase
    .from('usuarios')
    .select('*, empresas(id, nome, cnpj, logo_url)')
    .eq('email', email)
    .eq('ativo', true)
    .single();

  if (error || !usuario)
    return res.status(401).json({ error: 'Credenciais inválidas' });

  const senhaOk = await bcrypt.compare(senha, usuario.senha_hash);
  if (!senhaOk)
    return res.status(401).json({ error: 'Credenciais inválidas' });

  // Atualiza último acesso
  await supabase.from('usuarios')
    .update({ ultimo_acesso: new Date().toISOString() })
    .eq('id', usuario.id);

  const token = jwt.sign(
    {
      id:         usuario.id,
      empresa_id: usuario.empresa_id,
      email:      usuario.email,
      role:       usuario.role,
      nome:       usuario.nome,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

  res.json({
    token,
    usuario: {
      id:       usuario.id,
      nome:     usuario.nome,
      email:    usuario.email,
      role:     usuario.role,
      empresa:  usuario.empresas,
    },
  });
});

// ── POST /auth/register (criar nova empresa + admin) ──────────
router.post('/register', [
  body('empresa_nome').notEmpty(),
  body('nome').notEmpty(),
  body('email').isEmail().normalizeEmail(),
  body('senha').isLength({ min: 8 }),
], async (req, res) => {
  const erros = validationResult(req);
  if (!erros.isEmpty()) return res.status(400).json({ errors: erros.array() });

  const { empresa_nome, empresa_cnpj, nome, email, senha } = req.body;

  // Verifica se email já existe
  const { data: existente } = await supabase
    .from('usuarios').select('id').eq('email', email).single();
  if (existente) return res.status(409).json({ error: 'Email já cadastrado' });

  // Cria empresa
  const { data: empresa, error: errEmpresa } = await supabase
    .from('empresas')
    .insert({ nome: empresa_nome, cnpj: empresa_cnpj })
    .select().single();
  if (errEmpresa) return res.status(500).json({ error: errEmpresa.message });

  // Cria usuário admin
  const senha_hash = await bcrypt.hash(senha, 12);
  const { data: usuario, error: errUser } = await supabase
    .from('usuarios')
    .insert({ empresa_id: empresa.id, nome, email, senha_hash, role: 'admin' })
    .select().single();
  if (errUser) return res.status(500).json({ error: errUser.message });

  const token = jwt.sign(
    { id: usuario.id, empresa_id: empresa.id, email, role: 'admin', nome },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

  res.status(201).json({ token, usuario: { id: usuario.id, nome, email, role: 'admin', empresa } });
});

// ── GET /auth/me ──────────────────────────────────────────────
router.get('/me', authMiddleware, async (req, res) => {
  const { data: usuario } = await supabase
    .from('usuarios')
    .select('id, nome, email, role, avatar_url, ultimo_acesso, empresas(id, nome, cnpj, logo_url)')
    .eq('id', req.user.id)
    .single();
  res.json(usuario);
});

// ── POST /auth/change-password ────────────────────────────────
router.post('/change-password', authMiddleware, [
  body('senha_atual').notEmpty(),
  body('nova_senha').isLength({ min: 8 }),
], async (req, res) => {
  const { senha_atual, nova_senha } = req.body;
  const { data: u } = await supabase.from('usuarios').select('senha_hash').eq('id', req.user.id).single();
  if (!await bcrypt.compare(senha_atual, u.senha_hash))
    return res.status(400).json({ error: 'Senha atual incorreta' });
  await supabase.from('usuarios').update({ senha_hash: await bcrypt.hash(nova_senha, 12) }).eq('id', req.user.id);
  res.json({ message: 'Senha alterada com sucesso' });
});

module.exports = router;
