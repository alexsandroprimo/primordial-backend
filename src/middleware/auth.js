// src/middleware/auth.js
const jwt = require('jsonwebtoken');
const { supabase } = require('../db/supabase');

// ── Verifica JWT emitido pelo nosso próprio servidor ──
async function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token não fornecido' });
  }

  const token = header.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { id, empresa_id, email, role }
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError')
      return res.status(401).json({ error: 'Token expirado' });
    return res.status(401).json({ error: 'Token inválido' });
  }
}

// ── Verifica role mínima ──
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({
        error: 'Permissão insuficiente',
        required: roles,
        current: req.user?.role,
      });
    }
    next();
  };
}

// ── Injeta empresa_id em todos os queries (segurança multi-tenant) ──
function tenantFilter(req, res, next) {
  req.empresaId = req.user.empresa_id;
  next();
}

module.exports = { authMiddleware, requireRole, tenantFilter };
