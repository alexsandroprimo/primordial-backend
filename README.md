# PRIMORDIAL — Back End API

Stack: **Node.js + Express + Supabase (PostgreSQL)**

---

## ⚡ Setup em 5 passos

### 1. Criar projeto no Supabase
1. Acesse [supabase.com](https://supabase.com) → **New Project**
2. Anote: `Project URL`, `anon key` e `service_role key`
   (Settings → API)

### 2. Instalar dependências
```bash
cd primordial-backend
npm install
```

### 3. Configurar variáveis de ambiente
```bash
cp .env.example .env
# Edite o .env com suas chaves do Supabase
```

### 4. Criar banco de dados
No Supabase Dashboard → **SQL Editor** → cole e execute o arquivo:
```
src/db/schema.sql
```

### 5. Popular dados demo (opcional)
```bash
npm run seed
```

### Rodar o servidor
```bash
npm run dev    # desenvolvimento (com hot-reload)
npm start      # produção
```

---

## 📡 Endpoints da API

### Autenticação
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/auth/login` | Login → retorna JWT |
| POST | `/auth/register` | Criar empresa + admin |
| GET  | `/auth/me` | Dados do usuário logado |
| POST | `/auth/change-password` | Alterar senha |

### Todos os módulos seguem o padrão REST:
```
GET    /api/{modulo}          → listar (paginado)
GET    /api/{modulo}/:id      → detalhe
POST   /api/{modulo}          → criar
PATCH  /api/{modulo}/:id      → atualizar
DELETE /api/{modulo}/:id      → excluir (soft delete)
```

### Módulos disponíveis
| Rota | Módulo |
|------|--------|
| `/api/galpoes` | Unidades logísticas |
| `/api/clientes` | Locatários e leads |
| `/api/propostas` | Propostas comerciais |
| `/api/contratos` | Contratos de locação |
| `/api/vistorias` | Vistorias e laudos |
| `/api/garantias` | Garantias locatícias |
| `/api/documentos` | Documentos anexos |
| `/api/cobrancas` | Cobranças mensais |
| `/api/ocorrencias` | Ocorrências e notificações |
| `/api/reajustes` | Histórico de reajustes |
| `/api/dashboard/kpis` | KPIs consolidados |
| `/api/dashboard/alertas` | Alertas críticos |
| `/api/dashboard/receita-mensal` | Gráfico de receita |

### Parâmetros de consulta (todos os módulos)
```
?page=1&limit=20          Paginação
?order=criado_em&sort=desc  Ordenação
?status=ativo              Filtro por status
?contrato_id=xxx           Filtro por relacionamento
```

### Rotas especiais
```
PATCH  /api/galpoes/:id/status    Atualizar status do galpão
POST   /api/cobrancas/:id/pagar   Registrar pagamento
```

---

## 🔐 Autenticação

Todas as rotas `/api/*` exigem JWT no header:
```
Authorization: Bearer <token>
```

Roles disponíveis (em ordem de permissão):
- `admin` — acesso total
- `gestor` — leitura + escrita
- `analista` — leitura + algumas escritas
- `viewer` — somente leitura

---

## 🏗️ Estrutura do projeto

```
primordial-backend/
├── src/
│   ├── index.js              ← Servidor Express
│   ├── db/
│   │   ├── supabase.js       ← Cliente Supabase
│   │   ├── schema.sql        ← Schema completo do banco
│   │   └── seed.js           ← Dados demo
│   ├── middleware/
│   │   └── auth.js           ← JWT + roles + multi-tenant
│   ├── routes/
│   │   ├── auth.js           ← Login / register / me
│   │   └── index.js          ← Todos os módulos
│   └── services/
│       └── crudFactory.js    ← CRUD genérico reutilizável
├── .env.example
└── package.json
```

---

## 🚀 Deploy

### Opção A — Railway (recomendado, grátis até $5/mês)
```bash
npm install -g @railway/cli
railway login
railway init
railway up
railway variables set SUPABASE_URL=xxx SUPABASE_SERVICE_ROLE_KEY=xxx JWT_SECRET=xxx
```

### Opção B — Render
1. Conecte seu repositório GitHub
2. New Web Service → `npm start`
3. Adicione as variáveis de ambiente no painel

### Opção C — VPS (DigitalOcean / Hetzner)
```bash
# Instalar Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Clonar e instalar
git clone seu-repo && cd primordial-backend
npm install --production

# PM2 para processo persistente
npm install -g pm2
pm2 start src/index.js --name primordial-api
pm2 startup && pm2 save
```

---

## 🔌 Conectar o protótipo HTML ao back end

Adicione ao início do `primordial-prototype.html`:

```html
<script>
const API = 'http://localhost:3001'; // trocar pelo URL de produção
let _token = localStorage.getItem('primordial_token');

async function apiGet(rota, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`${API}${rota}${qs ? '?'+qs : ''}`, {
    headers: { Authorization: `Bearer ${_token}` }
  });
  if (r.status === 401) { logout(); return null; }
  return r.json();
}

async function apiPost(rota, body) {
  const r = await fetch(`${API}${rota}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${_token}` },
    body: JSON.stringify(body),
  });
  return r.json();
}

async function login(email, senha) {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, senha }),
  });
  const data = await r.json();
  if (data.token) {
    _token = data.token;
    localStorage.setItem('primordial_token', _token);
  }
  return data;
}

function logout() {
  localStorage.removeItem('primordial_token');
  location.reload();
}
</script>
```

---

## 📊 Schema — tabelas principais

| Tabela | Registros |
|--------|-----------|
| `empresas` | Clientes PRIMORDIAL (multi-tenant) |
| `usuarios` | Usuários por empresa |
| `condominios` | VM5, Via Expressa I, II |
| `galpoes` | Unidades logísticas |
| `clientes` | Locatários e leads |
| `propostas` | Propostas comerciais |
| `contratos` | Contratos de locação |
| `vistorias` | Vistorias e laudos |
| `garantias` | Garantias (seguro, carta fiança) |
| `documentos` | Arquivos e documentos |
| `cobrancas` | Cobranças mensais (geradas automaticamente) |
| `ocorrencias` | Ocorrências e notificações |
| `reajustes` | Histórico de reajustes |
| `notificacoes` | Notificações enviadas |
| `vw_dashboard_kpis` | VIEW — KPIs consolidados |
| `vw_alertas` | VIEW — Alertas críticos automáticos |
