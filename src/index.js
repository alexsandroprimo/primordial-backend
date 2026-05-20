// src/index.js — Servidor principal PRIMORDIAL API
require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const morgan     = require('morgan');
const rateLimit  = require('express-rate-limit');

const app = express();

// ── SEGURANÇA ────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));

// Rate limiting global
app.use(rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 300,
  message: { error: 'Muitas requisições. Tente novamente em 15 minutos.' },
}));

// Rate limiting extra para auth
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Muitas tentativas de login.' },
});

// ── MIDDLEWARES ───────────────────────────────────────────────
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── HEALTH CHECK ──────────────────────────────────────────────
app.get('/health', (req, res) => res.json({
  status: 'ok',
  version: '1.0.0',
  timestamp: new Date().toISOString(),
  env: process.env.NODE_ENV,
}));

// ── ROTAS ─────────────────────────────────────────────────────
const routes = require('./routes/index');

app.use('/auth',          authLimiter,      require('./routes/auth'));
app.use('/api/dashboard', routes.dashboard);
app.use('/api/galpoes',   routes.galpoes);
app.use('/api/clientes',  routes.clientes);
app.use('/api/propostas', routes.propostas);
app.use('/api/contratos', routes.contratos);
app.use('/api/vistorias', routes.vistorias);
app.use('/api/garantias', routes.garantias);
app.use('/api/documentos',routes.documentos);
app.use('/api/cobrancas', routes.cobrancas);
app.use('/api/ocorrencias',routes.ocorrencias);
app.use('/api/notificacoes',routes.notificacoes);
app.use('/api/reajustes', routes.reajustes);

// ── 404 ───────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Rota não encontrada: ${req.method} ${req.path}` });
});

// ── ERRO GLOBAL ───────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error('❌ Erro não tratado:', err);
  res.status(500).json({
    error: process.env.NODE_ENV === 'production'
      ? 'Erro interno do servidor'
      : err.message,
  });
});

// ── START ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════╗
║  PRIMORDIAL API — rodando na porta ${PORT}       ║
║  Ambiente: ${(process.env.NODE_ENV || 'development').padEnd(10)}                   ║
║  Health:   http://localhost:${PORT}/health       ║
╚══════════════════════════════════════════════╝
  `);
});

module.exports = app;
