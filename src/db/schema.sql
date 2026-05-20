-- ══════════════════════════════════════════════════════════════════
-- PRIMORDIAL — Schema PostgreSQL Completo
-- Execute no Supabase: Dashboard → SQL Editor → Run
-- ══════════════════════════════════════════════════════════════════

-- Extensões
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── ENUM TYPES ──────────────────────────────────────────────────
CREATE TYPE user_role      AS ENUM ('admin', 'gestor', 'analista', 'viewer');
CREATE TYPE galpao_status  AS ENUM ('disponivel', 'locado', 'negociacao', 'manutencao', 'reservado');
CREATE TYPE proposta_status AS ENUM ('rascunho', 'enviada', 'em_negociacao', 'aprovada', 'recusada', 'expirada');
CREATE TYPE contrato_status AS ENUM ('rascunho', 'assinado', 'ativo', 'vencendo', 'encerrado', 'rescindido');
CREATE TYPE vistoria_status AS ENUM ('agendada', 'em_andamento', 'concluida', 'cancelada');
CREATE TYPE garantia_tipo  AS ENUM ('seguro_fianca', 'carta_fianca', 'deposito', 'aval', 'titulo');
CREATE TYPE garantia_status AS ENUM ('ativa', 'vencendo', 'vencida', 'renovada', 'cancelada');
CREATE TYPE ocorrencia_tipo AS ENUM ('adaptacao', 'inspecao', 'notificacao', 'lgpd', 'inadimplencia', 'manutencao', 'outro');
CREATE TYPE documento_tipo AS ENUM ('habite_se', 'avcb', 'alvara', 'apolice', 'art', 'contrato', 'proposta', 'laudo', 'outro');
CREATE TYPE pagamento_status AS ENUM ('pendente', 'pago', 'atrasado', 'cancelado');
CREATE TYPE segmento_tipo  AS ENUM ('ecommerce', 'alimentos', 'farmaceutico', 'transportes', 'industria', 'varejo', 'tecnologia', 'outro');

-- ────────────────────────────────────────────────────────────────
-- 1. EMPRESAS (multi-tenant: cada cliente PRIMORDIAL é uma empresa)
-- ────────────────────────────────────────────────────────────────
CREATE TABLE empresas (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nome         TEXT NOT NULL,
  cnpj         TEXT UNIQUE,
  email        TEXT,
  telefone     TEXT,
  endereco     TEXT,
  cidade       TEXT DEFAULT 'Contagem',
  estado       TEXT DEFAULT 'MG',
  logo_url     TEXT,
  ativo        BOOLEAN DEFAULT true,
  criado_em    TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 2. USUÁRIOS
-- ────────────────────────────────────────────────────────────────
CREATE TABLE usuarios (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id    UUID REFERENCES empresas(id) ON DELETE CASCADE,
  auth_id       UUID UNIQUE,  -- Supabase Auth UID
  nome          TEXT NOT NULL,
  email         TEXT UNIQUE NOT NULL,
  senha_hash    TEXT,         -- para auth própria sem Supabase Auth
  role          user_role DEFAULT 'analista',
  avatar_url    TEXT,
  ativo         BOOLEAN DEFAULT true,
  ultimo_acesso TIMESTAMPTZ,
  criado_em     TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 3. CONDOMÍNIOS / PORTFÓLIOS
-- ────────────────────────────────────────────────────────────────
CREATE TABLE condominios (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id    UUID REFERENCES empresas(id) ON DELETE CASCADE,
  nome          TEXT NOT NULL,
  codigo        TEXT,                    -- ex: VM5, VE1, VE2
  endereco      TEXT,
  cep           TEXT,
  cidade        TEXT DEFAULT 'Contagem',
  estado        TEXT DEFAULT 'MG',
  area_total    NUMERIC(12,2),           -- m²
  num_galpoes   INTEGER DEFAULT 0,
  ativo         BOOLEAN DEFAULT true,
  criado_em     TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 4. GALPÕES (unidades locáveis)
-- ────────────────────────────────────────────────────────────────
CREATE TABLE galpoes (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id       UUID REFERENCES empresas(id) ON DELETE CASCADE,
  condominio_id    UUID REFERENCES condominios(id),
  codigo           TEXT NOT NULL,          -- ex: GA-01, VM5-G5
  nome             TEXT NOT NULL,
  status           galpao_status DEFAULT 'disponivel',
  abl              NUMERIC(12,2),          -- Área Bruta Locável (m²)
  area_total       NUMERIC(12,2),          -- Área Bruta Total (m²)
  area_armazem     NUMERIC(12,2),
  area_mezanino    NUMERIC(12,2),
  area_docas_m2    NUMERIC(12,2),
  pe_direito       NUMERIC(5,2),           -- metros
  num_docas        INTEGER,
  carga_piso       NUMERIC(6,2),           -- ton/m²
  energia          TEXT,                   -- ex: Subestação 380V
  endereco         TEXT,
  cep              TEXT,
  latitude         NUMERIC(10,7),
  longitude        NUMERIC(10,7),
  classificacao    TEXT DEFAULT 'Classe A',-- Classe A, B, C
  avcb             TEXT,                   -- ex: AVCB J3
  features         TEXT[],                 -- array de features
  perfil_operacao  TEXT[],                 -- segmentos atendidos
  descricao        TEXT,
  infra            JSONB DEFAULT '[]',     -- array {icon, texto}
  fotos_urls       TEXT[],
  valor_locacao_m2 NUMERIC(10,2),
  valor_condo_m2   NUMERIC(10,2),
  valor_iptu_m2    NUMERIC(10,2),
  ativo            BOOLEAN DEFAULT true,
  criado_em        TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em    TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 5. CLIENTES (locatários e leads)
-- ────────────────────────────────────────────────────────────────
CREATE TABLE clientes (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id       UUID REFERENCES empresas(id) ON DELETE CASCADE,
  razao_social     TEXT NOT NULL,
  nome_fantasia    TEXT,
  cnpj             TEXT,
  inscricao_est    TEXT,
  email            TEXT,
  telefone         TEXT,
  whatsapp         TEXT,
  endereco         TEXT,
  cep              TEXT,
  cidade           TEXT,
  estado           TEXT,
  rep_legal_nome   TEXT,
  rep_legal_cpf    TEXT,
  rep_legal_email  TEXT,
  rep_legal_tel    TEXT,
  segmento         segmento_tipo,
  cnae             TEXT,
  operacao_tipo    TEXT,
  num_funcionarios INTEGER,
  area_necessaria  NUMERIC(12,2),
  pe_direito_min   NUMERIC(5,2),
  num_docas_min    INTEGER,
  turno_operacao   TEXT,
  certificacoes    TEXT[],
  observacoes      TEXT,
  ativo            BOOLEAN DEFAULT true,
  criado_em        TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em    TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 6. PROPOSTAS COMERCIAIS
-- ────────────────────────────────────────────────────────────────
CREATE TABLE propostas (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id       UUID REFERENCES empresas(id) ON DELETE CASCADE,
  numero           TEXT UNIQUE NOT NULL,   -- PRO-2024-001
  cliente_id       UUID REFERENCES clientes(id),
  galpao_id        UUID REFERENCES galpoes(id),
  responsavel_id   UUID REFERENCES usuarios(id),
  status           proposta_status DEFAULT 'rascunho',
  valor_mensal     NUMERIC(12,2),
  valor_m2         NUMERIC(10,2),
  prazo_meses      INTEGER,
  data_inicio      DATE,
  data_validade    DATE,
  desconto_pct     NUMERIC(5,2) DEFAULT 0,
  carencia_meses   INTEGER DEFAULT 0,
  reajuste_indice  TEXT DEFAULT '50% IGP-M + 50% IPCA',
  garantia_meses   INTEGER DEFAULT 5,
  observacoes      TEXT,
  pdf_url          TEXT,
  enviada_em       TIMESTAMPTZ,
  aprovada_em      TIMESTAMPTZ,
  criado_em        TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em    TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 7. CONTRATOS
-- ────────────────────────────────────────────────────────────────
CREATE TABLE contratos (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id          UUID REFERENCES empresas(id) ON DELETE CASCADE,
  numero              TEXT UNIQUE NOT NULL,  -- CT-2024-001
  proposta_id         UUID REFERENCES propostas(id),
  cliente_id          UUID REFERENCES clientes(id),
  galpao_id           UUID REFERENCES galpoes(id),
  responsavel_id      UUID REFERENCES usuarios(id),
  status              contrato_status DEFAULT 'rascunho',

  -- Partes
  locador_razao       TEXT,
  locador_cnpj        TEXT,
  locador_endereco    TEXT,
  locatario_razao     TEXT,
  locatario_cnpj      TEXT,
  locatario_endereco  TEXT,

  -- Condições financeiras
  valor_mensal        NUMERIC(12,2) NOT NULL,
  valor_m2            NUMERIC(10,2),
  reajuste_indice     TEXT DEFAULT '50% IGP-M + 50% IPCA',
  multa_inadimplencia NUMERIC(5,2) DEFAULT 2.0,   -- %
  juros_mes           NUMERIC(5,2) DEFAULT 1.0,   -- %
  dia_vencimento      INTEGER DEFAULT 10,

  -- Prazos
  data_inicio         DATE NOT NULL,
  data_fim            DATE NOT NULL,
  prazo_meses         INTEGER,
  irrevogabilidade_meses INTEGER DEFAULT 12,
  carencia_meses      INTEGER DEFAULT 0,

  -- Garantia (Cl. 5)
  garantia_tipo       garantia_tipo,
  garantia_valor      NUMERIC(12,2),
  garantia_meses      INTEGER DEFAULT 5,

  -- Seguro (Cl. 13)
  seguro_valor_min    NUMERIC(12,2),
  seguro_vencimento   DATE,

  -- Clausulas especiais
  adaptacoes_permitidas BOOLEAN DEFAULT false,
  observacoes         TEXT,

  -- Assinatura digital
  clicksign_doc_key   TEXT,
  assinado_em         TIMESTAMPTZ,
  pdf_url             TEXT,

  criado_em           TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em       TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 8. VISTORIAS
-- ────────────────────────────────────────────────────────────────
CREATE TABLE vistorias (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id       UUID REFERENCES empresas(id) ON DELETE CASCADE,
  numero           TEXT UNIQUE NOT NULL,   -- VIS-2025-001
  contrato_id      UUID REFERENCES contratos(id),
  galpao_id        UUID REFERENCES galpoes(id),
  responsavel_id   UUID REFERENCES usuarios(id),
  status           vistoria_status DEFAULT 'agendada',
  tipo             TEXT,                   -- entrega, devolução, periódica
  data_agendada    TIMESTAMPTZ,
  data_realizada   TIMESTAMPTZ,
  checklist        JSONB DEFAULT '[]',     -- [{item, checked, obs}]
  fotos            JSONB DEFAULT '[]',     -- [{url, area, condicao, obs, lat, lng}]
  laudo_texto      TEXT,
  pendencias       TEXT[],
  pdf_url          TEXT,
  criado_em        TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em    TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 9. GARANTIAS
-- ────────────────────────────────────────────────────────────────
CREATE TABLE garantias (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id       UUID REFERENCES empresas(id) ON DELETE CASCADE,
  contrato_id      UUID REFERENCES contratos(id) ON DELETE CASCADE,
  tipo             garantia_tipo NOT NULL,
  status           garantia_status DEFAULT 'ativa',
  valor            NUMERIC(12,2),
  data_inicio      DATE,
  data_vencimento  DATE,
  seguradora       TEXT,
  apolice_numero   TEXT,
  documento_url    TEXT,
  observacoes      TEXT,
  criado_em        TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em    TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 10. DOCUMENTOS
-- ────────────────────────────────────────────────────────────────
CREATE TABLE documentos (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id       UUID REFERENCES empresas(id) ON DELETE CASCADE,
  entidade_tipo    TEXT NOT NULL,          -- galpao, contrato, cliente, vistoria
  entidade_id      UUID NOT NULL,
  tipo             documento_tipo NOT NULL,
  nome             TEXT NOT NULL,
  descricao        TEXT,
  responsavel      TEXT,                   -- Locadora / Locatária
  data_emissao     DATE,
  data_vencimento  DATE,
  status           TEXT DEFAULT 'ok',
  arquivo_url      TEXT,
  arquivo_nome     TEXT,
  arquivo_tamanho  INTEGER,
  criado_em        TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em    TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 11. FINANCEIRO — COBRANÇAS
-- ────────────────────────────────────────────────────────────────
CREATE TABLE cobrancas (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id       UUID REFERENCES empresas(id) ON DELETE CASCADE,
  contrato_id      UUID REFERENCES contratos(id) ON DELETE CASCADE,
  competencia      TEXT NOT NULL,          -- ex: 2025-04
  data_vencimento  DATE NOT NULL,
  data_pagamento   DATE,
  valor_principal  NUMERIC(12,2) NOT NULL,
  valor_multa      NUMERIC(12,2) DEFAULT 0,
  valor_juros      NUMERIC(12,2) DEFAULT 0,
  valor_correcao   NUMERIC(12,2) DEFAULT 0,
  valor_total      NUMERIC(12,2) GENERATED ALWAYS AS
                   (valor_principal + valor_multa + valor_juros + valor_correcao) STORED,
  status           pagamento_status DEFAULT 'pendente',
  boleto_linha     TEXT,
  comprovante_url  TEXT,
  observacoes      TEXT,
  criado_em        TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em    TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 12. OCORRÊNCIAS
-- ────────────────────────────────────────────────────────────────
CREATE TABLE ocorrencias (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id       UUID REFERENCES empresas(id) ON DELETE CASCADE,
  contrato_id      UUID REFERENCES contratos(id),
  tipo             ocorrencia_tipo NOT NULL,
  titulo           TEXT NOT NULL,
  descricao        TEXT,
  status           TEXT DEFAULT 'aberta',  -- aberta, em_andamento, resolvida
  clausula_ref     TEXT,                   -- ex: Cl. 11, Cl. 24
  responsavel_id   UUID REFERENCES usuarios(id),
  prazo_resolucao  DATE,
  resolvida_em     TIMESTAMPTZ,
  anexos_urls      TEXT[],
  criado_em        TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em    TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 13. NOTIFICAÇÕES
-- ────────────────────────────────────────────────────────────────
CREATE TABLE notificacoes (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id       UUID REFERENCES empresas(id) ON DELETE CASCADE,
  contrato_id      UUID REFERENCES contratos(id),
  tipo             TEXT NOT NULL,          -- reajuste, garantia, seguro, etc.
  destinatario_email TEXT,
  destinatario_nome  TEXT,
  canal            TEXT DEFAULT 'email',   -- email, whatsapp, carta
  assunto          TEXT,
  corpo            TEXT,
  status           TEXT DEFAULT 'rascunho', -- rascunho, enviada, entregue
  enviada_em       TIMESTAMPTZ,
  criado_em        TIMESTAMPTZ DEFAULT NOW()
);

-- ────────────────────────────────────────────────────────────────
-- 14. REAJUSTES (histórico)
-- ────────────────────────────────────────────────────────────────
CREATE TABLE reajustes (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_id       UUID REFERENCES empresas(id) ON DELETE CASCADE,
  contrato_id      UUID REFERENCES contratos(id) ON DELETE CASCADE,
  competencia      TEXT NOT NULL,          -- ex: 2025-04
  indice_nome      TEXT,                   -- IGP-M, IPCA, misto
  indice_valor     NUMERIC(8,4),           -- %
  valor_anterior   NUMERIC(12,2),
  valor_reajustado NUMERIC(12,2),
  variacao_pct     NUMERIC(8,4),
  data_vigencia    DATE,
  aplicado         BOOLEAN DEFAULT false,
  criado_em        TIMESTAMPTZ DEFAULT NOW()
);

-- ════════════════════════════════════════════════════════════════
-- ÍNDICES DE PERFORMANCE
-- ════════════════════════════════════════════════════════════════
CREATE INDEX idx_galpoes_empresa      ON galpoes(empresa_id);
CREATE INDEX idx_galpoes_status       ON galpoes(status);
CREATE INDEX idx_galpoes_condominio   ON galpoes(condominio_id);
CREATE INDEX idx_clientes_empresa     ON clientes(empresa_id);
CREATE INDEX idx_propostas_empresa    ON propostas(empresa_id);
CREATE INDEX idx_propostas_status     ON propostas(status);
CREATE INDEX idx_contratos_empresa    ON contratos(empresa_id);
CREATE INDEX idx_contratos_status     ON contratos(status);
CREATE INDEX idx_contratos_cliente    ON contratos(cliente_id);
CREATE INDEX idx_contratos_galpao     ON contratos(galpao_id);
CREATE INDEX idx_cobrancas_contrato   ON cobrancas(contrato_id);
CREATE INDEX idx_cobrancas_status     ON cobrancas(status);
CREATE INDEX idx_cobrancas_vencimento ON cobrancas(data_vencimento);
CREATE INDEX idx_garantias_contrato   ON garantias(contrato_id);
CREATE INDEX idx_garantias_vencimento ON garantias(data_vencimento);
CREATE INDEX idx_vistorias_contrato   ON vistorias(contrato_id);
CREATE INDEX idx_documentos_entidade  ON documentos(entidade_tipo, entidade_id);
CREATE INDEX idx_ocorrencias_contrato ON ocorrencias(contrato_id);

-- ════════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY (RLS) — isolamento multi-tenant
-- ════════════════════════════════════════════════════════════════
ALTER TABLE empresas    ENABLE ROW LEVEL SECURITY;
ALTER TABLE usuarios    ENABLE ROW LEVEL SECURITY;
ALTER TABLE condominios ENABLE ROW LEVEL SECURITY;
ALTER TABLE galpoes     ENABLE ROW LEVEL SECURITY;
ALTER TABLE clientes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE propostas   ENABLE ROW LEVEL SECURITY;
ALTER TABLE contratos   ENABLE ROW LEVEL SECURITY;
ALTER TABLE vistorias   ENABLE ROW LEVEL SECURITY;
ALTER TABLE garantias   ENABLE ROW LEVEL SECURITY;
ALTER TABLE documentos  ENABLE ROW LEVEL SECURITY;
ALTER TABLE cobrancas   ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocorrencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE notificacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE reajustes   ENABLE ROW LEVEL SECURITY;

-- Política: usuário só acessa dados da sua empresa
CREATE POLICY "empresa_isolation" ON galpoes
  USING (empresa_id = (SELECT empresa_id FROM usuarios WHERE auth_id = auth.uid()));
CREATE POLICY "empresa_isolation" ON clientes
  USING (empresa_id = (SELECT empresa_id FROM usuarios WHERE auth_id = auth.uid()));
CREATE POLICY "empresa_isolation" ON contratos
  USING (empresa_id = (SELECT empresa_id FROM usuarios WHERE auth_id = auth.uid()));
CREATE POLICY "empresa_isolation" ON propostas
  USING (empresa_id = (SELECT empresa_id FROM usuarios WHERE auth_id = auth.uid()));
CREATE POLICY "empresa_isolation" ON cobrancas
  USING (empresa_id = (SELECT empresa_id FROM usuarios WHERE auth_id = auth.uid()));
CREATE POLICY "empresa_isolation" ON garantias
  USING (empresa_id = (SELECT empresa_id FROM usuarios WHERE auth_id = auth.uid()));
CREATE POLICY "empresa_isolation" ON vistorias
  USING (empresa_id = (SELECT empresa_id FROM usuarios WHERE auth_id = auth.uid()));
CREATE POLICY "empresa_isolation" ON documentos
  USING (empresa_id = (SELECT empresa_id FROM usuarios WHERE auth_id = auth.uid()));
CREATE POLICY "empresa_isolation" ON ocorrencias
  USING (empresa_id = (SELECT empresa_id FROM usuarios WHERE auth_id = auth.uid()));
CREATE POLICY "empresa_isolation" ON notificacoes
  USING (empresa_id = (SELECT empresa_id FROM usuarios WHERE auth_id = auth.uid()));

-- ════════════════════════════════════════════════════════════════
-- VIEWS ÚTEIS
-- ════════════════════════════════════════════════════════════════

-- Dashboard KPIs por empresa
CREATE OR REPLACE VIEW vw_dashboard_kpis AS
SELECT
  e.id AS empresa_id,
  COUNT(DISTINCT g.id) FILTER (WHERE g.ativo)           AS total_galpoes,
  COUNT(DISTINCT g.id) FILTER (WHERE g.status = 'locado') AS galpoes_locados,
  COUNT(DISTINCT g.id) FILTER (WHERE g.status = 'disponivel') AS galpoes_vagos,
  SUM(g.abl) FILTER (WHERE g.ativo)                     AS estoque_total_m2,
  SUM(g.abl) FILTER (WHERE g.status = 'locado')         AS area_locada_m2,
  ROUND(
    100.0 * SUM(g.abl) FILTER (WHERE g.status = 'locado')
    / NULLIF(SUM(g.abl) FILTER (WHERE g.ativo), 0), 1
  )                                                      AS taxa_ocupacao_pct,
  COUNT(DISTINCT ct.id) FILTER (WHERE ct.status = 'ativo') AS contratos_ativos,
  COUNT(DISTINCT ct.id) FILTER (
    WHERE ct.status = 'ativo' AND ct.data_fim <= CURRENT_DATE + INTERVAL '60 days'
  )                                                      AS contratos_vencendo,
  COALESCE(SUM(cb.valor_principal) FILTER (
    WHERE cb.status = 'pago'
    AND cb.competencia = TO_CHAR(NOW(), 'YYYY-MM')
  ), 0)                                                  AS receita_mes_atual,
  COALESCE(SUM(cb.valor_principal) FILTER (
    WHERE cb.status IN ('pendente', 'atrasado')
  ), 0)                                                  AS inadimplencia_total
FROM empresas e
LEFT JOIN galpoes g     ON g.empresa_id = e.id
LEFT JOIN contratos ct  ON ct.empresa_id = e.id
LEFT JOIN cobrancas cb  ON cb.empresa_id = e.id
GROUP BY e.id;

-- Alertas automáticos (contratos/garantias vencendo)
CREATE OR REPLACE VIEW vw_alertas AS
SELECT
  ct.empresa_id,
  'contrato_vencendo' AS tipo,
  ct.numero           AS referencia,
  ct.data_fim         AS data_critica,
  (ct.data_fim - CURRENT_DATE) AS dias_restantes,
  cl.razao_social     AS descricao
FROM contratos ct
JOIN clientes cl ON cl.id = ct.cliente_id
WHERE ct.status = 'ativo'
  AND ct.data_fim <= CURRENT_DATE + INTERVAL '90 days'

UNION ALL

SELECT
  g.empresa_id,
  'garantia_vencendo',
  g.apolice_numero,
  g.data_vencimento,
  (g.data_vencimento - CURRENT_DATE),
  'Garantia ' || g.tipo::TEXT
FROM garantias g
WHERE g.status = 'ativa'
  AND g.data_vencimento <= CURRENT_DATE + INTERVAL '30 days'

UNION ALL

SELECT
  cb.empresa_id,
  'cobranca_atrasada',
  ct.numero,
  cb.data_vencimento,
  (CURRENT_DATE - cb.data_vencimento),
  'Cobrança em atraso: R$ ' || cb.valor_principal::TEXT
FROM cobrancas cb
JOIN contratos ct ON ct.id = cb.contrato_id
WHERE cb.status = 'pendente'
  AND cb.data_vencimento < CURRENT_DATE;

-- ════════════════════════════════════════════════════════════════
-- TRIGGERS — updated_at automático
-- ════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION trigger_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.atualizado_em = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_empresas    BEFORE UPDATE ON empresas    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER set_updated_usuarios    BEFORE UPDATE ON usuarios    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER set_updated_galpoes     BEFORE UPDATE ON galpoes     FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER set_updated_clientes    BEFORE UPDATE ON clientes    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER set_updated_propostas   BEFORE UPDATE ON propostas   FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER set_updated_contratos   BEFORE UPDATE ON contratos   FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER set_updated_vistorias   BEFORE UPDATE ON vistorias   FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER set_updated_garantias   BEFORE UPDATE ON garantias   FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER set_updated_documentos  BEFORE UPDATE ON documentos  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER set_updated_cobrancas   BEFORE UPDATE ON cobrancas   FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER set_updated_ocorrencias BEFORE UPDATE ON ocorrencias FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
