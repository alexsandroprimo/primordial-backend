// src/db/seed.js — Dados demo da PRIMORDIAL
const { supabase } = require('./supabase');

async function seed() {
  console.log('🌱 Iniciando seed...');

  // 1. Empresa
  const { data: empresa } = await supabase.from('empresas').insert({
    nome: 'PRIMORDIAL Gestão de Propriedades Ltda.',
    cnpj: '00.000.000/0001-00',
    email: 'contato@gestaoprimordial.com.br',
    telefone: '(31) 99999-0000',
    cidade: 'Contagem', estado: 'MG',
  }).select().single();
  console.log('✓ Empresa:', empresa.id);

  // 2. Admin
  const bcrypt = require('bcryptjs');
  await supabase.from('usuarios').insert({
    empresa_id: empresa.id,
    nome: 'Alex Primo',
    email: 'alex@gestaoprimordial.com.br',
    senha_hash: await bcrypt.hash('primordial2025', 12),
    role: 'admin',
  });
  console.log('✓ Usuário admin criado');

  // 3. Condomínios
  const condominios = [
    { empresa_id: empresa.id, nome: 'Centro Logístico VM5', codigo: 'VM5',
      endereco: 'Av. Vereador Joaquim Costa, 1405', cep: '32150-240', cidade: 'Contagem', estado: 'MG' },
    { empresa_id: empresa.id, nome: 'Via Expressa I', codigo: 'VE1',
      endereco: 'Av. Ápio Cardoso, 100', cep: '32371-615', cidade: 'Contagem', estado: 'MG' },
    { empresa_id: empresa.id, nome: 'Via Expressa II', codigo: 'VE2',
      endereco: 'Via Expressa de Contagem, 3115', cep: '32070-005', cidade: 'Contagem', estado: 'MG' },
  ];
  const { data: conds } = await supabase.from('condominios').insert(condominios).select();
  console.log('✓ Condomínios:', conds.length);

  const vm5 = conds.find(c => c.codigo === 'VM5');
  const ve1 = conds.find(c => c.codigo === 'VE1');
  const ve2 = conds.find(c => c.codigo === 'VE2');

  // 4. Galpões (dados reais)
  const galpoes = [
    {
      empresa_id: empresa.id, condominio_id: vm5.id,
      codigo: 'VM5-G5', nome: 'G5 Módulos A+B',
      status: 'disponivel', abl: 6609, area_total: 6945,
      area_armazem: 5464, area_mezanino: 724, area_docas_m2: 421,
      pe_direito: 12, num_docas: 16, carga_piso: 6,
      energia: 'Subestação 13.800V · 380V trifásico',
      endereco: 'Av. Vereador Joaquim Costa, 1405 — Campina Verde', cep: '32150-240',
      classificacao: 'Classe A', avcb: 'AVCB J3',
      features: ['Módulos A e B','Alta Densidade de Docas','Distribuição','16 Docas Cobertas','12m Pé-direito'],
      perfil_operacao: ['CD Regional','Armazenagem','E-commerce','Last Mile','Cross Docking','Distribuidoras','Atacadistas'],
      descricao: 'Galpão logístico de alto padrão, com excelente eficiência de armazenagem, infraestrutura moderna e operação estruturada.',
    },
    {
      empresa_id: empresa.id, condominio_id: vm5.id,
      codigo: 'VM5-G6', nome: 'G6 Monousuário',
      status: 'disponivel', abl: 3583, area_total: 4038,
      area_armazem: 2821, area_mezanino: 498, area_docas_m2: 264,
      pe_direito: 12, num_docas: 9, carga_piso: 6,
      energia: 'Subestação 13.800V · 380V trifásico',
      endereco: 'Av. Vereador Joaquim Costa, 1405 — Campina Verde', cep: '32150-240',
      classificacao: 'Classe A', avcb: 'AVCB J3',
      features: ['Monousuário','Distribuição Regional','Atacado','9 Docas Cobertas','12m Pé-direito'],
      perfil_operacao: ['CD Regional','Armazenagem','E-commerce','Last Mile','Atacadistas'],
    },
    {
      empresa_id: empresa.id, condominio_id: ve1.id,
      codigo: 'VE1-G2', nome: 'G2 Módulo A',
      status: 'disponivel', abl: 592.67, area_total: 607,
      area_armazem: 432.92, area_mezanino: 59.23, area_docas_m2: 100.52,
      pe_direito: 8, num_docas: 4, carga_piso: 6,
      energia: 'Energia Solar + Gerador 24h',
      endereco: 'Av. Ápio Cardoso, 100 — Pq São João', cep: '32371-615',
      classificacao: 'Classe A', avcb: 'AVCB J3',
      features: ['Last Mile','Distribuição Urbana','4 Docas Cobertas','8m Pé-direito','Energia Solar','Gerador 24h'],
      perfil_operacao: ['Last Mile','Distribuição Urbana','CD Compacto','E-commerce'],
    },
    {
      empresa_id: empresa.id, condominio_id: ve2.id,
      codigo: 'VE2-G5', nome: 'G5 Grande Porte',
      status: 'disponivel', abl: 9013, area_total: 9233,
      area_armazem: 7380.20, area_mezanino: 847.90, area_docas_m2: 785.40,
      pe_direito: 12, num_docas: 13, carga_piso: 6,
      energia: 'Energia Solar + Subestação 380V',
      endereco: 'Via Expressa de Contagem, 3115 — Bernardo Monteiro', cep: '32070-005',
      classificacao: 'Classe A', avcb: 'AVCB J3',
      features: ['Grande Porte','CD Regional','13 Docas Acesso Exclusivo','85 Vagas','12m Pé-direito'],
      perfil_operacao: ['CD Regional','Armazenagem','E-commerce','Last Mile','Atacadistas'],
    },
  ];
  const { data: galps } = await supabase.from('galpoes').insert(galpoes).select();
  console.log('✓ Galpões:', galps.length);

  console.log('\n✅ Seed concluído!');
  console.log('   Login: alex@gestaoprimordial.com.br / primordial2025');
}

seed().catch(err => { console.error('❌ Seed falhou:', err.message); process.exit(1); });
