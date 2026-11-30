/* Reserva — PWA de prescrição e monitoramento da musculação por RIR e PSE. v0.2.0
   Dois modos: "nuvem" (Firebase, quando firebase-config.js está preenchido) e "local" (dados no aparelho, troca por código). */
import { firebaseConfig } from './firebase-config.js';
import * as Cloud from './cloud.js';

const VERSION = '0.2.0';
const C = window.Calc;
const MODO = firebaseConfig ? 'nuvem' : 'local';
const KEY = 'reserva.v1';

/* ================= utilidades ================= */
const mem = {};
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return mem[k] ?? null; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) {} }
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = (o) => JSON.parse(JSON.stringify(o));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => (n === null || n === undefined || !isFinite(n)) ? '—' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x) => x === null || x === undefined ? '—' : `${Math.round(x * 100)}%`;
const kgN = (n) => fmt(n, n % 1 ? 1 : 0);
const kg = (n) => `${kgN(n)} kg`;
const dataCurta = (iso) => new Date(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
const dataDet = (d = new Date()) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.');
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
const descTxt = (s) => s >= 60 ? `${Math.floor(s / 60)}'${s % 60 ? String(s % 60).padStart(2, '0') + '"' : ''}` : `${s}"`;
const dois = (n) => String(n).padStart(2, '0');

const GRUPOS = ['Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Quadríceps', 'Posterior de coxa', 'Glúteos', 'Panturrilha', 'Core', 'Tornozelo', 'Aeróbio', 'Outro'];
const NIVEIS = { iniciante: 'Iniciante (< 1 ano)', intermediario: 'Intermediário', avancado: 'Avançado' };
const PSE_CR10 = [[0, 'Repouso'], [1, 'Muito, muito fácil'], [2, 'Fácil'], [3, 'Moderado'], [4, 'Um pouco difícil'], [5, 'Difícil'], [6, ''], [7, 'Muito difícil'], [8, ''], [9, ''], [10, 'Máximo']];
const RIR_OPC = [0, 1, 2, 3, 4, 5];
const rirLbl = (r) => r >= 5 ? '5+' : String(r);
const CLASSE = { leve: ['Leve', 'leve'], no_alvo: ['No alvo', 'ok'], pesada: ['Pesada', 'pesada'] };
const AVISO = {
  familiarizacao: 'Aluno em familiarização: use a sugestão com cautela (Helms et al., 2016).',
  reps_altas: 'Séries acima de 12 repetições: estimativa de RIR menos precisa (Halperin et al., 2022).',
  rir_5mais: 'RIR 5+ relatado: longe da falha, estimativa imprecisa.',
  passo_minimo: 'Passo mínimo do incremento disponível.'
};

/* ícones em traço, mesma espessura em tudo */
const IC = {
  barra: '<svg viewBox="0 0 32 32" aria-hidden="true" class="ic-barra"><rect x="2" y="12" width="4" height="8" rx="1"/><rect x="6" y="8" width="4" height="16" rx="1"/><rect x="22" y="8" width="4" height="16" rx="1"/><rect x="26" y="12" width="4" height="8" rx="1"/><rect x="10" y="15" width="12" height="2"/></svg>',
  painel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/></svg>',
  metodo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3"/></svg>',
  receber: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  ajustes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  treinar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12"/></svg>',
  historico: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4M12 8v4l3 2"/></svg>',
  escala: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16h18v4H3zM6 16v-3M9 16v-2M12 16v-4M15 16v-2M18 16v-3"/></svg>',
  sol: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  lua: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
  auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4v16" /><path d="M12 4a8 8 0 0 1 0 16z" class="cheio"/></svg>'
};
const ILUSTRA_BARRA = `<svg class="ilustra" viewBox="0 0 240 90" aria-hidden="true">
  <line x1="10" y1="45" x2="230" y2="45" class="haste"/>
  <rect x="44" y="14" width="12" height="62" rx="2" class="anilha-g"/><rect x="58" y="22" width="9" height="46" rx="2" class="anilha-m"/>
  <rect x="184" y="14" width="12" height="62" rx="2" class="anilha-g"/><rect x="173" y="22" width="9" height="46" rx="2" class="anilha-m"/>
  <rect x="68" y="40" width="4" height="10" class="trava"/><rect x="168" y="40" width="4" height="10" class="trava"/>
  <text x="120" y="86" text-anchor="middle" class="cota">← 220 mm →</text></svg>`;

/* ================= tema claro / escuro ================= */
const TEMAS = { auto: 'Automático', claro: 'Claro', escuro: 'Escuro' };
function aplicarTema(t = store.get('reserva.tema') || 'auto') {
  const r = document.documentElement;
  if (t === 'claro') r.dataset.theme = 'light'; else if (t === 'escuro') r.dataset.theme = 'dark'; else delete r.dataset.theme;
  const escuro = t === 'escuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', escuro ? '#0B111C' : '#F1F3F6');
}
function trocarTema(t) { store.set('reserva.tema', t); aplicarTema(t); render(); }
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => aplicarTema()); } catch (e) {}
aplicarTema();

/* ================= metodologia padrão e semente ================= */
const metodoPadrao = () => ({ obj: clone(C.OBJETIVOS), concord: 1, cap: 0.10 });
function exS(name, group, objective, sets, repMin, repMax, load, inc, rest, extra = {}) {
  const o = C.OBJETIVOS[objective];
  return { id: uid(), kind: 'series', name, group, objective, sets, repMin, repMax, load, inc, rest, rirMin: o.rirMin, rirMax: o.rirMax, block: '', calib: false, notes: '', ...extra };
}
const exT = (name, group, dur, notes = '') => ({ id: uid(), kind: 'tempo', name, group, dur, notes });
function semente() {
  const fA = { id: uid(), name: 'Ficha A — Membros superiores', plannedPSE: 6, notes: 'Ênfase em multiarticulares para a parte superior, seguidos de isolados para os braços.', ex: [
    exT('Esteira caminhando', 'Aeróbio', '10 min', 'Obrigatório antes de qualquer exercício.'),
    exS('Crucifixo com halteres', 'Peito', 'hipertrofia', 3, 8, 8, 9, 1, 0, { block: 'A' }),
    exS('Supino reto com halteres', 'Peito', 'hipertrofia', 3, 12, 12, 9, 1, 90, { block: 'A', notes: 'Conjugado com o crucifixo.' }),
    exS('Desenvolvimento com halteres', 'Ombros', 'hipertrofia', 3, 12, 12, 9, 1, 90),
    exS('Remada na máquina fechada', 'Costas', 'hipertrofia', 3, 12, 12, 50, 5, 90),
    exS('Rosca bíceps com halteres', 'Bíceps', 'hipertrofia', 3, 12, 12, 9, 1, 90),
    exS('Tríceps francês', 'Tríceps', 'hipertrofia', 3, 12, 12, 11, 1, 90, { notes: 'Na polia ou com halter.' }),
    exT('Prancha', 'Core', '1 min'),
    exT('Bicicleta leve pós-treino', 'Aeróbio', '10 min')] };
  const fB = { id: uid(), name: 'Ficha B — Membros inferiores', plannedPSE: 6, notes: 'Grandes grupamentos das pernas, com movimentos de alta transferência para o dia a dia.', ex: [
    exT('Esteira caminhando', 'Aeróbio', '10 min', 'Obrigatório antes de qualquer exercício.'),
    exS('Dorsiflexão e flexão plantar com elástico', 'Tornozelo', 'resistencia', 3, 10, 10, 0, 1, 30, { rirMin: 2, rirMax: 4, notes: 'Sentado, perna estendida. Fortalecimento pré-treino.' }),
    exS('Agachamento livre', 'Quadríceps', 'hipertrofia', 3, 12, 12, 20, 2, 90),
    exS('Levantamento terra', 'Posterior de coxa', 'hipertrofia', 3, 12, 12, 20, 2, 90),
    exS('Flexão plantar em pé', 'Panturrilha', 'hipertrofia', 3, 12, 12, 20, 2, 90),
    exS('Abdominal', 'Core', 'resistencia', 4, 20, 20, 0, 1, 60),
    exT('Bicicleta leve pós-treino', 'Aeróbio', '10 min')] };
  return { id: uid(), name: 'Oruan', level: 'iniciante', goal: 'Saúde e hipertrofia', notes: 'Fichas originais da planilha (A e B).', fichas: [fA, fB], sessions: [] };
}
const estadoLocal = () => ({ v: 1, role: null, trainer: { name: '', method: metodoPadrao(), students: [semente()] }, student: { me: null, fichas: [], sessions: [], active: null } });
const estadoVazio = () => ({ v: 1, role: null, trainer: { name: '', method: metodoPadrao(), students: [] }, student: { me: null, fichas: [], sessions: [], active: null } });

/* ================= estado ================= */
let S = MODO === 'local' ? (store.get(KEY) || estadoLocal()) : estadoVazio();
let U = null;                    // usuário da nuvem: { uid, email, name, role, trainerId, studentId }
let FASE = MODO === 'local' ? 'app' : 'carregando';   // carregando | entrar | criar | convite | app
let ERRO_INI = '';
const chaveAtivo = () => MODO === 'local' ? null : `reserva.ativo.${U?.uid}`;
function save() {
  if (MODO === 'local') store.set(KEY, S);
  else if (U) store.set(chaveAtivo(), S.student.active);
}
const falhou = (e) => { console.error(e); toast(Cloud.mensagemErro(e)); };

/* Gravações: no modo local salvam o estado inteiro; na nuvem, cada coisa no seu documento.
   O Firestore guarda no aparelho e envia quando houver internet. */
const P = {
  treinador() { save(); if (MODO === 'nuvem') Cloud.salvarTreinador(U.uid, { name: S.trainer.name, method: S.trainer.method }).catch(falhou); },
  aluno(a) { save(); if (MODO === 'nuvem') Cloud.salvarAluno(U.uid, { ...a, trainerName: S.trainer.name }).catch(falhou); },
  async novoAluno(a) { save(); if (MODO === 'nuvem') { Cloud.criarAluno(U.uid, { ...a, trainerName: S.trainer.name }).catch(falhou); } },
  async apagarAluno(a) { save(); if (MODO === 'nuvem') await Cloud.apagarAluno(U.uid, a).catch(falhou); },
  sessaoTreinador(a, s, campos) { Object.assign(s, campos); save(); if (MODO === 'nuvem') Cloud.atualizarSessaoTreinador(U.uid, a.id, s, campos).catch(falhou); },
  apagarSessaoT(a, s) { save(); if (MODO === 'nuvem') Cloud.apagarSessao(U.uid, a.id, s).catch(falhou); },
  minhaSessao(s) { save(); if (MODO === 'nuvem') Cloud.salvarMinhaSessao(U.trainerId, U.studentId, U.uid, s).catch(falhou); },
  atualizarMinhaSessao(s, campos) { Object.assign(s, campos); save(); if (MODO === 'nuvem') Cloud.atualizarMinhaSessao(U.trainerId, U.studentId, s, campos).catch(falhou); },
  apagarMinhaSessao(s) { save(); if (MODO === 'nuvem') Cloud.apagarSessao(U.trainerId, U.studentId, s).catch(falhou); }
};

/* ================= codificação (modo local) ================= */
const b64u = (buf) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; };
async function codificar(obj) {
  const json = JSON.stringify(obj);
  try { if ('CompressionStream' in window) { const st = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'RSV1z.' + b64u(await new Response(st).arrayBuffer()); } } catch (e) {}
  return 'RSV1j.' + b64u(new TextEncoder().encode(json));
}
async function decodificar(txt) {
  const m = String(txt).match(/RSV1([zj])\.([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('Código não reconhecido.');
  const bytes = unb64u(m[2]);
  const json = m[1] === 'z' ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(bytes);
  const o = JSON.parse(json);
  if (!o || (o.t !== 'fichas' && o.t !== 'registros')) throw new Error('Conteúdo inválido.');
  return o;
}
const baseUrl = () => { try { return location.protocol.startsWith('http') && !/claude|claudeusercontent/.test(location.host) ? location.origin + location.pathname : null; } catch (e) { return null; } };

/* ================= navegação e render ================= */
let V = { view: 'inicio', p: {} };
const app = document.getElementById('app');
const go = (view, p = {}) => { V = { view, p }; render(); window.scrollTo(0, 0); };

let renderPendente = false, renderT = null;
function agendarRender() {
  const f = document.activeElement;
  if (f && (app.contains(f) || dlg.contains(f)) && /INPUT|TEXTAREA|SELECT/.test(f.tagName)) { renderPendente = true; return; }
  clearTimeout(renderT); renderT = setTimeout(render, 30); /* junta várias atualizações da nuvem num só desenho */
}
document.addEventListener('focusout', () => { if (renderPendente) { renderPendente = false; setTimeout(() => { if (!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) render(); else renderPendente = true; }, 0); } });

/* ================= diálogos ================= */
const dlg = document.getElementById('dlg');
function abrirDialogo(html, onOpen) {
  dlg.innerHTML = `<div class="dlg-card glass-card" role="dialog" aria-modal="true">${html}</div>`;
  dlg.hidden = false; onOpen && onOpen(dlg);
  const f = dlg.querySelector('[autofocus]') || dlg.querySelector('button,input,textarea'); f && f.focus();
}
function fecharDialogo() { dlg.hidden = true; dlg.innerHTML = ''; }
dlg.addEventListener('click', (e) => { if (e.target === dlg) fecharDialogo(); });
function confirmar(msg, ok, rotulo = 'Confirmar', perigo = false) {
  abrirDialogo(`<p class="dlg-msg">${esc(msg)}</p><div class="row end"><button class="btn sec" data-x="no">Cancelar</button><button class="btn ${perigo ? 'perigo' : 'pri'}" data-x="ok">${esc(rotulo)}</button></div>`, (d) => {
    d.querySelector('[data-x=no]').onclick = fecharDialogo;
    d.querySelector('[data-x=ok]').onclick = () => { fecharDialogo(); ok(); };
  });
}
let toastT;
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2800); }
async function copiar(txt) { try { await navigator.clipboard.writeText(txt); toast('Copiado.'); return true; } catch (e) { toast('Não foi possível copiar: selecione o texto e copie.'); return false; } }

/* ================= dados ================= */
const aluno = (id) => S.trainer.students.find((a) => a.id === id);
const fichaDe = (a, id) => a.fichas.find((f) => f.id === id);
const ordenar = (arr) => [...arr].sort((a, b) => new Date(b.start) - new Date(a.start));
const metodoObj = (k) => { const o = S.trainer.method.obj[k]; return { repMin: o.repMin, repMax: o.repMax, rirMin: o.rirMin, rirMax: o.rirMax, rest: o.rest }; };
function snapshotEx(ex) {
  const base = { exId: ex.id, kind: ex.kind, name: ex.name, group: ex.group, notes: ex.notes || '' };
  if (ex.kind === 'tempo') return { ...base, dur: ex.dur, done: false, sets: [] };
  return { ...base, objective: ex.objective, repMin: ex.repMin, repMax: ex.repMax, load: ex.load, inc: ex.inc, rest: ex.rest, rirMin: ex.rirMin, rirMax: ex.rirMax, block: ex.block || '', calib: !!ex.calib,
    sets: Array.from({ length: ex.sets }, (_, i) => ({ reps: ex.repMax, load: ex.load, rir: null, done: false, failure: !!ex.calib && i === ex.sets - 1 })) };
}
/* próxima ficha = a seguinte à do último treino */
function proximaFicha(fichas, sessoes) {
  if (!fichas.length) return null;
  const ult = ordenar(sessoes)[0];
  if (!ult) return fichas[0];
  const i = fichas.findIndex((f) => f.id === ult.fichaId);
  return fichas[(i + 1) % fichas.length] || fichas[0];
}
/* última execução de um exercício (para mostrar ao aluno durante o treino) */
function ultimaVez(exId, sessoes, excetoId) {
  for (const s of ordenar(sessoes)) {
    if (s.id === excetoId) continue;
    const e = s.ex.find((x) => x.exId === exId && x.kind === 'series');
    if (e && e.sets.some((x) => x.done)) return { s, e };
  }
  return null;
}
const statusVinculo = (a) => MODO === 'local' ? null : a.uid ? 'conectado' : a.inviteCode ? 'convite' : 'sem';

/* ================= componentes ================= */
function regua(ex, sets = []) {
  const cont = RIR_OPC.map((r) => sets.filter((s) => C.comRir(s) && Math.min(s.rir, 5) === r).length);
  return `<div class="regua" aria-label="Régua de RIR: alvo ${ex.rirMin} a ${rirLbl(ex.rirMax)}"><span class="regua-t detail">RIR</span>${RIR_OPC.map((r, i) => {
    const alvo = r >= ex.rirMin && r <= ex.rirMax;
    const ini = alvo && r === ex.rirMin, fim = alvo && (r === ex.rirMax || r === 5);
    return `<span class="rg ${alvo ? 'alvo' : ''} ${ini ? 'ini' : ''} ${fim ? 'fim' : ''}"><b>${rirLbl(r)}</b>${cont[i] ? `<i>${'●'.repeat(Math.min(cont[i], 6))}</i>` : ''}</span>`;
  }).join('')}</div>`;
}
const anilha = (load) => load > 0 ? `<span class="anilha" aria-label="${kg(load)}"><b>${kgN(load)}</b><small>kg</small></span>` : `<span class="anilha vazia" aria-label="sem carga"><small>corpo</small></span>`;
const selo = (cls) => cls ? `<span class="selo ${CLASSE[cls][1]}">${CLASSE[cls][0]}</span>` : '<span class="selo nd">Sem RIR</span>';
const repsTxt = (ex) => ex.repMin === ex.repMax ? ex.repMax : `${ex.repMin}–${ex.repMax}`;
const prescricao = (ex) => ex.kind === 'tempo' ? esc(ex.dur) : `${ex.sets} × ${repsTxt(ex)} · RIR ${ex.rirMin}–${rirLbl(ex.rirMax)}${ex.rest ? ` · ${descTxt(ex.rest)}` : ''}`;
const medidor = (frac, cls = '') => `<span class="medidor ${cls}"><span style="width:${Math.max(0, Math.min(1, frac || 0)) * 100}%"></span></span>`;
const cantos = '<span class="corner-bl"></span><span class="corner-br"></span>';
const titulo = (det, h, extra = '') => `<div class="cab"><div><p class="detail">${det}</p><h1>${h}</h1></div>${extra}</div>`;

/* ================= RENDER ================= */
function render() {
  if (MODO === 'nuvem' && FASE !== 'app') return renderAuth();
  if (!S.role) return renderPapel();
  document.body.dataset.role = S.role;
  const t = S.role === 'treinador';
  const nav = t
    ? [['inicio', 'Painel', IC.painel], ['metodo', 'Método', IC.metodo], ...(MODO === 'local' ? [['importar', 'Receber', IC.receber]] : []), ['config', 'Ajustes', IC.ajustes]]
    : [['inicio', 'Treinar', IC.treinar], ['historico', 'Histórico', IC.historico], ['ajuda', 'Escala', IC.escala], ['config', 'Ajustes', IC.ajustes]];
  const fn = (t ? VT : VA)[V.view] || (t ? VT : VA).inicio;
  const ativo = { aluno: 'inicio', ficha: 'inicio', sessao: 'inicio', treino: 'inicio', sessaoA: 'historico' }[V.view] || V.view;
  const tema = store.get('reserva.tema') || 'auto';
  app.innerHTML = `
  <header class="topo">
    <div class="marca">${IC.barra}<span class="wordmark">Reserva</span></div>
    <div class="topo-d">
      <span class="detail">${t ? 'Treinador' : 'Aluno'} · ${MODO === 'nuvem' ? 'nuvem' : 'local'}</span>
      ${S.role === 'aluno' && S.student.active && V.view !== 'treino' ? '<button class="btn mini aviso" data-act="retomar">Treino em andamento</button>' : ''}
      <button class="btn-ic" data-act="cicloTema" aria-label="Tema: ${TEMAS[tema]}. Trocar">${tema === 'claro' ? IC.sol : tema === 'escuro' ? IC.lua : IC.auto}</button>
    </div>
  </header>
  <main class="conteudo">${fn()}</main>
  <nav class="nav" style="grid-template-columns:repeat(${nav.length},minmax(0,1fr))">${nav.map(([v, l, i]) => `<button data-nav="${v}" class="${ativo === v ? 'on' : ''}" ${ativo === v ? 'aria-current="page"' : ''}>${i}<span>${l}</span></button>`).join('')}</nav>`;
  if (V.view === 'treino') iniciarRelogio(); else pararRelogio();
}

function renderPapel() {
  document.body.dataset.role = '';
  app.innerHTML = `<main class="conteudo papel">
    <div class="papel-topo bounding-box glass-card">${cantos}
      <p class="detail">X 00 · Y 00 · v${VERSION}</p>
      ${ILUSTRA_BARRA}
      <h1 class="wordmark grande">Reserva</h1>
      <p>Prescrição e monitoramento da musculação por repetições em reserva (RIR) e percepção de esforço (PSE).</p>
    </div>
    <div class="papel-ops">
      <button class="cartao-op glass-card" data-act="papel" data-v="treinador"><span class="detail">Perfil 01</span><b>Sou treinador</b><span>Monto as fichas, defino o alvo de esforço e acompanho se a carga está adequada.</span></button>
      <button class="cartao-op glass-card" data-act="papel" data-v="aluno"><span class="detail">Perfil 02</span><b>Sou aluno</b><span>Recebo a ficha, registro cada série com o RIR e digo como foi o treino.</span></button>
    </div>
    <p class="nota">Modo local: os dados ficam neste aparelho.</p></main>`;
}

/* ================= TELAS DE ACESSO (nuvem) ================= */
function renderAuth() {
  document.body.dataset.role = '';
  const convite = sessionStorage.getItem('reserva.convite') || '';
  let corpo = '';
  if (FASE === 'carregando') corpo = `<p class="detail centro">Carregando…</p>${ERRO_INI ? `<p class="alerta-txt centro">${esc(ERRO_INI)}</p>` : ''}`;
  else if (FASE === 'entrar') corpo = `
    <form class="form" data-form="entrar">
      <p class="detail">Acesso</p><h1>Entrar</h1>
      ${convite ? `<p class="nota">Você recebeu um convite (${esc(convite)}). Entre ou crie sua conta para se conectar ao treinador.</p>` : ''}
      <label>E-mail<input name="email" type="email" autocomplete="email" required></label>
      <label>Senha<input name="senha" type="password" autocomplete="current-password" required></label>
      <button class="btn pri cheio" type="submit">Entrar</button>
      <div class="row between wrap"><button type="button" class="link" data-act="faseCriar">Criar conta</button><button type="button" class="link" data-act="esqueci">Esqueci a senha</button></div>
    </form>`;
  else if (FASE === 'criar') corpo = `
    <form class="form" data-form="criar">
      <p class="detail">Cadastro</p><h1>Criar conta</h1>
      <fieldset class="seg" aria-label="Perfil"><legend class="detail">Eu sou</legend>
        <label><input type="radio" name="papel" value="treinador" ${convite ? '' : 'checked'}><span>Treinador</span></label>
        <label><input type="radio" name="papel" value="aluno" ${convite ? 'checked' : ''}><span>Aluno</span></label></fieldset>
      <label>Nome<input name="nome" autocomplete="name" value="${esc(Cloud.usuarioAtual()?.displayName || '')}" required></label>
      ${Cloud.usuarioAtual() ? `<p class="nota">Conta: ${esc(Cloud.usuarioAtual().email)}</p>` : `<label>E-mail<input name="email" type="email" autocomplete="email" required></label>
      <label>Senha<input name="senha" type="password" autocomplete="new-password" minlength="6" required><small>Pelo menos 6 caracteres.</small></label>`}
      <label class="so-aluno">Código de convite<input name="convite" value="${esc(convite)}" autocapitalize="characters" placeholder="Enviado pelo seu treinador"></label>
      <button class="btn pri cheio" type="submit">Criar conta</button>
      ${Cloud.usuarioAtual() ? '<button type="button" class="link" data-act="sair">Sair da conta</button>' : '<button type="button" class="link" data-act="faseEntrar">Já tenho conta</button>'}
    </form>`;
  else if (FASE === 'convite') corpo = `
    <form class="form" data-form="convite">
      <p class="detail">Vínculo</p><h1>Conecte-se ao seu treinador</h1>
      <p class="lead">Digite o código de convite que o seu treinador enviou. Ele liga sua conta às suas fichas.</p>
      <label>Código de convite<input name="convite" value="${esc(convite)}" autocapitalize="characters" required></label>
      <button class="btn pri cheio" type="submit">Conectar</button>
      <button type="button" class="link" data-act="sair">Sair da conta</button>
    </form>`;
  app.innerHTML = `<main class="conteudo auth"><div class="auth-marca">${IC.barra}<span class="wordmark">Reserva</span></div><div class="glass-card bounding-box auth-card">${cantos}${corpo}</div>
    <p class="nota centro">v${VERSION} · RIR e PSE na musculação</p></main>`;
  const f = app.querySelector('form'); if (f) { f.addEventListener('submit', enviarForm); atualizarCampoPapel(f); f.addEventListener('change', () => atualizarCampoPapel(f)); }
}
function atualizarCampoPapel(f) { const so = f.querySelector('.so-aluno'); if (so) so.hidden = f.querySelector('input[name=papel]:checked')?.value !== 'aluno'; }

async function enviarForm(e) {
  e.preventDefault();
  const f = e.target, d = Object.fromEntries(new FormData(f)), btn = f.querySelector('[type=submit]');
  btn.disabled = true;
  try {
    if (f.dataset.form === 'entrar') await Cloud.entrar(d.email.trim(), d.senha);
    else if (f.dataset.form === 'criar') {
      const nome = d.nome.trim();
      const user = Cloud.usuarioAtual() || await Cloud.criarConta(nome, d.email.trim(), d.senha);
      if (d.papel === 'treinador') {
        await Cloud.criarUsuario(user.uid, { role: 'treinador', name: nome, email: user.email });
        await Cloud.criarTreinador(user.uid, nome, metodoPadrao());
      } else {
        await Cloud.criarUsuario(user.uid, { role: 'aluno', name: nome, email: user.email });
        if (d.convite?.trim()) { await Cloud.usarConvite(user.uid, user.email, nome, d.convite); sessionStorage.removeItem('reserva.convite'); }
      }
      await carregarUsuario(user);
    } else if (f.dataset.form === 'convite') {
      await Cloud.usarConvite(U.uid, U.email, U.name, d.convite);
      sessionStorage.removeItem('reserva.convite');
      await carregarUsuario(Cloud.usuarioAtual());
    }
  } catch (err) {
    toast(err.code === 'convite' ? err.message : Cloud.mensagemErro(err)); btn.disabled = false;
    /* conta criada mas o convite falhou: segue para a tela de convite */
    if (f.dataset.form === 'criar' && err.code === 'convite' && Cloud.usuarioAtual()) await carregarUsuario(Cloud.usuarioAtual());
  }
}

/* ================= TREINADOR ================= */
const VT = {
  inicio() {
    const al = S.trainer.students;
    const novas = [];
    for (const a of al) for (const s of a.sessions) if (!s.reviewed) novas.push({ a, s });
    novas.sort((x, y) => new Date(y.s.start) - new Date(x.s.start));
    const nome = (S.trainer.name || '').split(' ')[0];
    return `${titulo(`Painel // ${dataDet()}`, nome ? `Olá, ${esc(nome)}` : 'Painel', '<button class="btn pri" data-act="novoAluno">Novo aluno</button>')}
    ${novas.length ? `<section class="next-card"><p class="detail">Para revisar · ${novas.length}</p>
      <div class="rev-lista">${novas.slice(0, 6).map(({ a, s }) => { const r = C.resumoSessao(s); const n = { leve: 0, pesada: 0 }; r.porEx.forEach((p) => { if (p.classe === 'leve') n.leve++; if (p.classe === 'pesada') n.pesada++; });
        return `<button class="rev" data-act="abrirSessaoDe" data-a="${a.id}" data-s="${s.id}"><span><b>${esc(a.name)}</b> · ${esc(s.fichaName.split('—')[0].trim())} · ${dataCurta(s.start)}</span>
        <span class="rev-tags">${n.leve ? `<span class="selo leve">${n.leve} leve${n.leve > 1 ? 's' : ''}</span>` : ''}${n.pesada ? `<span class="selo pesada">${n.pesada} pesada${n.pesada > 1 ? 's' : ''}</span>` : ''}${!n.leve && !n.pesada ? '<span class="selo ok">tudo no alvo</span>' : ''}</span></button>`; }).join('')}</div></section>`
      : al.length ? '<p class="nota">Nada novo para revisar.</p>' : ''}
    <h2 class="h2s">Alunos <span class="detail">${dois(al.length)}</span></h2>
    ${al.length ? `<div class="lista">${al.map((a, i) => {
      const ss = ordenar(a.sessions); const ult = ss[0]; const r = ult ? C.resumoSessao(ult) : null; const st = statusVinculo(a);
      return `<button class="item glass-card" data-act="abrirAluno" data-id="${a.id}"><span class="item-n detail">${dois(i + 1)}</span>
        <span class="item-l"><b>${esc(a.name)}</b><span>${esc(NIVEIS[a.level] || '')} · ${a.fichas.length} ficha${a.fichas.length === 1 ? '' : 's'} · ${ss.length} sess${ss.length === 1 ? 'ão' : 'ões'}</span>
        <span>${ult ? `Último treino ${dataCurta(ult.start)} · aderência ${pct(r.ader)}` : 'Ainda sem registros'}</span></span>
        <span class="item-r">${st === 'convite' ? '<span class="chip aviso">Convite pendente</span>' : st === 'sem' ? '<span class="chip aviso">Sem convite</span>' : st === 'conectado' ? '<span class="chip ok">Conectado</span>' : ''}</span></button>`;
    }).join('')}</div>` : `<div class="vazio glass-card">${ILUSTRA_BARRA}<p>Nenhum aluno ainda.</p><div class="row centro wrap"><button class="btn pri" data-act="novoAluno">Novo aluno</button><button class="btn sec" data-act="seedOruan">Começar com as fichas do Oruan</button></div></div>`}
    <details class="bloco"><summary>Como funciona</summary><ol class="passos">
      <li>Monte as fichas com o objetivo e a faixa de RIR de cada exercício.</li>
      <li>${MODO === 'nuvem' ? 'Envie o convite ao aluno: ele cria a conta e já recebe as fichas.' : 'Envie o código das fichas para o aluno (link ou WhatsApp).'}</li>
      <li>O aluno registra reps, carga e RIR por série e a PSE da sessão.</li>
      <li>${MODO === 'nuvem' ? 'Os treinos chegam aqui sozinhos' : 'Ele devolve o código dos registros'}: você vê se a carga ficou leve, no alvo ou pesada, e aprova os ajustes.</li></ol></details>`;
  },

  aluno() {
    const a = aluno(V.p.id); if (!a) return VT.inicio();
    const tab = V.p.tab || 'fichas';
    const st = statusVinculo(a);
    let vinc = '';
    if (st === 'conectado') vinc = `<div class="vinculo ok"><span class="detail">Conta</span><span>Conectado${a.studentEmail ? ' · ' + esc(a.studentEmail) : ''}</span><button class="btn mini sec" data-act="reconvidar">Trocar conta</button></div>`;
    else if (st === 'convite') vinc = `<div class="vinculo aviso"><span class="detail">Convite</span><span class="codigo">${esc(a.inviteCode)}</span><button class="btn mini pri" data-act="mostrarConvite">Enviar convite</button></div>`;
    else if (st === 'sem') vinc = `<div class="vinculo aviso"><span class="detail">Convite</span><span>O aluno ainda não tem acesso.</span><button class="btn mini pri" data-act="gerarConvite">Gerar convite</button></div>`;
    let corpo = '';
    if (tab === 'fichas') {
      corpo = `${a.fichas.map((f, fi) => `<div class="glass-card cartao"><div class="cab2"><div><p class="detail">Ficha ${String.fromCharCode(65 + fi)} · ${dois(f.ex.length)} itens · PSE plan. ${f.plannedPSE ?? '—'}</p><h3>${esc(f.name)}</h3></div>
          <button class="btn mini sec" data-act="editarFicha" data-id="${f.id}">Editar</button></div>
          <ol class="mini-ex">${f.ex.map((e, i) => `<li><span class="detail">${dois(i + 1)}</span><span class="mx-n">${e.block ? `<i class="bl">${esc(e.block)}</i>` : ''}${esc(e.name)}</span><span class="mx-p">${e.kind === 'series' ? `<b>${e.load > 0 ? kg(e.load) : '—'}</b> ` : ''}${prescricao(e)}</span></li>`).join('')}</ol></div>`).join('')}
        <div class="row wrap"><button class="btn sec" data-act="novaFicha">Nova ficha</button>
        ${MODO === 'local' ? `<button class="btn pri" data-act="enviarFichas" ${a.fichas.length ? '' : 'disabled'}>Enviar fichas ao aluno</button><button class="btn sec" data-act="testarComoAluno">Testar como aluno</button>` : ''}</div>
        ${MODO === 'nuvem' ? '<p class="nota">As fichas aparecem para o aluno assim que você salva.</p>' : ''}`;
    } else if (tab === 'sessoes') {
      const ss = ordenar(a.sessions);
      corpo = ss.length ? `<div class="lista">${ss.map((s) => { const r = C.resumoSessao(s);
        return `<button class="item glass-card" data-act="abrirSessao" data-id="${s.id}"><span class="item-l"><b>${dataCurta(s.start)} · ${esc(s.fichaName)}</b>
          <span>${fmt(s.durMin)} min · PSE ${s.pse ?? 'pendente'} · ${r.ci !== null ? fmt(r.ci) + ' UA' : '— UA'} · ${fmt(r.vc)} kg</span>
          <span class="ader">Aderência ${pct(r.ader)} ${medidor(r.ader, 'ok')}</span></span>
          <span class="item-r">${s.demo ? '<span class="chip">exemplo</span>' : ''}${!s.reviewed ? '<span class="chip aviso">nova</span>' : ''}</span></button>`; }).join('')}</div>`
        : `<div class="vazio glass-card"><p>Nenhuma sessão ainda. ${MODO === 'nuvem' ? 'Os treinos do aluno aparecem aqui assim que ele finaliza.' : 'Quando o aluno enviar o código dos registros, cole em <b>Receber</b>.'}</p></div>`;
    } else corpo = analiseAluno(a);
    return `<button class="voltar" data-nav="inicio">Painel</button>
      ${titulo(`Aluno // ${esc(NIVEIS[a.level] || '')}`, esc(a.name), '<button class="btn mini sec" data-act="editarAluno">Perfil</button>')}
      ${a.goal ? `<p class="sub">${esc(a.goal)}</p>` : ''}${vinc}
      <div class="tabs" role="tablist">${[['fichas', 'Fichas'], ['sessoes', 'Sessões'], ['analise', 'Análise']].map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" data-act="tab" data-v="${k}">${l}</button>`).join('')}</div>${corpo}`;
  },

  ficha() {
    const a = aluno(V.p.aid); const f = a && fichaDe(a, V.p.fid); if (!f) return VT.inicio();
    const M = S.trainer.method.obj;
    return `<button class="voltar" data-act="voltarAluno">${esc(a.name)}</button>
    ${titulo('Ficha // edição', 'Editar ficha', '<button class="btn perigo mini" data-act="apagarFicha">Apagar</button>')}
    <div class="form glass-card cartao">
      <label>Nome da ficha<input data-f="name" value="${esc(f.name)}"></label>
      <label>PSE planejada da sessão (0–10)<input data-f="plannedPSE" type="number" min="0" max="10" step="1" inputmode="numeric" value="${f.plannedPSE ?? ''}"><small>O que você espera que o aluno sinta. Será comparada com a PSE da sessão dele.</small></label>
      <label>Observações<textarea data-f="notes" rows="2">${esc(f.notes || '')}</textarea></label>
    </div>
    <h2 class="h2s">Exercícios <span class="detail">${dois(f.ex.length)}</span></h2>
    ${f.ex.map((e, i) => `<details class="glass-card cartao ex-ed" data-i="${i}" data-id="${e.id}" ${(V.p.open || []).includes(e.id) ? 'open' : ''}>
      <summary><span class="detail num">${dois(i + 1)}</span><span class="sum-t"><b>${e.block ? `<i class="bl">${esc(e.block)}</i>` : ''}${esc(e.name)}</b><span class="sub">${e.kind === 'series' ? (e.load > 0 ? kg(e.load) + ' · ' : 'sem carga · ') : ''}${prescricao(e)}${e.calib ? ' · calibração' : ''}</span></span><span class="abrir" aria-hidden="true"></span></summary>
      <div class="cab2 ed-top"><input class="nome" data-e="name" value="${esc(e.name)}" aria-label="Nome do exercício">
        <div class="ord"><button class="btn-ic" data-act="moverEx" data-d="-1" aria-label="Subir">↑</button><button class="btn-ic" data-act="moverEx" data-d="1" aria-label="Descer">↓</button><button class="btn-ic" data-act="dupEx" aria-label="Duplicar">⧉</button><button class="btn-ic perigo" data-act="apagarEx" aria-label="Apagar">✕</button></div></div>
      <div class="grade">
        <label>Tipo<select data-e="kind"><option value="series" ${e.kind === 'series' ? 'selected' : ''}>Séries</option><option value="tempo" ${e.kind === 'tempo' ? 'selected' : ''}>Por tempo</option></select></label>
        <label>Grupamento<select data-e="group">${GRUPOS.map((g) => `<option ${e.group === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
        ${e.kind === 'tempo' ? `<label class="l2">Duração<input data-e="dur" value="${esc(e.dur || '')}" placeholder="10 min"></label>` : `
        <label class="l2">Objetivo<select data-e="objective">${Object.entries(M).map(([k, o]) => `<option value="${k}" ${e.objective === k ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>
        <label>Séries<input data-e="sets" type="number" min="1" max="12" inputmode="numeric" value="${e.sets}"></label>
        <label>Reps mín.<input data-e="repMin" type="number" min="1" inputmode="numeric" value="${e.repMin}"></label>
        <label>Reps máx.<input data-e="repMax" type="number" min="1" inputmode="numeric" value="${e.repMax}"></label>
        <label>Carga (kg)<input data-e="load" type="number" min="0" step="0.5" inputmode="decimal" value="${e.load}"></label>
        <label>Incremento (kg)<input data-e="inc" type="number" min="0.25" step="0.25" inputmode="decimal" value="${e.inc}"></label>
        <label>Descanso (s)<input data-e="rest" type="number" min="0" step="15" inputmode="numeric" value="${e.rest}"></label>
        <label>RIR mín.<select data-e="rirMin">${RIR_OPC.map((r) => `<option value="${r}" ${e.rirMin === r ? 'selected' : ''}>${rirLbl(r)}</option>`).join('')}</select></label>
        <label>RIR máx.<select data-e="rirMax">${RIR_OPC.map((r) => `<option value="${r}" ${e.rirMax === r ? 'selected' : ''}>${rirLbl(r)}</option>`).join('')}</select></label>
        <label>Bloco conjugado<input data-e="block" value="${esc(e.block || '')}" maxlength="3" placeholder="ex.: A"></label>
        <label class="chk l2"><input type="checkbox" data-e="calib" ${e.calib ? 'checked' : ''}> Calibração: última série até a falha</label>`}
        <label class="l3">Observação<input data-e="notes" value="${esc(e.notes || '')}"></label>
      </div>${e.kind === 'series' ? regua(e) : ''}</details>`).join('')}
    <div class="row wrap"><button class="btn sec" data-act="novoEx" data-k="series">+ Exercício</button><button class="btn sec" data-act="novoEx" data-k="tempo">+ Item por tempo</button></div>
    <p class="nota">As alterações são salvas automaticamente.${MODO === 'local' ? ' Depois de mudar, envie as fichas de novo ao aluno.' : ' O aluno vê a ficha atualizada na hora.'}</p>`;
  },

  sessao() {
    const a = aluno(V.p.aid); const s = a && a.sessions.find((x) => x.id === V.p.sid); if (!s) return VT.inicio();
    if (!s.reviewed) P.sessaoTreinador(a, s, { reviewed: true });
    const r = C.resumoSessao(s), conc = S.trainer.method.concord, dp = r.dPse;
    const iniciante = a.level === 'iniciante' && a.sessions.length < 6;
    return `<button class="voltar" data-act="voltarAluno" data-tab="sessoes">${esc(a.name)}</button>
    ${titulo(`Sessão // ${dataCurta(s.start)} · ${hora(s.start)}${s.demo ? ' · exemplo' : ''}`, esc(s.fichaName))}
    <div class="kpis">
      <div class="glass-card"><span class="detail">Carga interna</span><b>${r.ci !== null ? fmt(r.ci) : '—'}</b><small>UA · PSE ${s.pse ?? '—'} × ${fmt(s.durMin)} min</small></div>
      <div class="glass-card"><span class="detail">Volume-carga</span><b>${fmt(r.vc)}</b><small>kg</small></div>
      <div class="glass-card"><span class="detail">Aderência RIR</span><b>${pct(r.ader)}</b><small>${r.seriesRir} séries com RIR</small></div>
      <div class="glass-card ${dp === null ? '' : Math.abs(dp) <= conc ? 'ok' : 'alerta'}"><span class="detail">Plan. × percebido</span><b>${dp === null ? '—' : (dp > 0 ? '+' : '') + dp}</b><small>PSE ${s.pse ?? '—'} vs ${s.plannedPSE ?? '—'} planejada</small></div>
    </div>
    ${s.pse === null || s.pse === undefined ? '<p class="alerta-txt">PSE da sessão ainda não informada: carga interna indisponível.</p>' : (s.pseLagMin !== undefined && s.pseLagMin !== null ? `<p class="nota">PSE respondida ${fmt(s.pseLagMin)} min após o fim (recomendado: cerca de 30).</p>` : '')}
    ${s.notes ? `<p class="obs">“${esc(s.notes)}”</p>` : ''}
    ${r.porEx.map(({ ex, tempo, vc, ader, desvio, classe, calib }, i) => {
      if (tempo) return `<div class="glass-card cartao tempo"><span class="detail">${dois(i + 1)}</span><b>${esc(ex.name)}</b><span class="sub">${esc(ex.dur)} · ${ex.done ? 'feito' : 'não marcado'}</span></div>`;
      const sug = C.sugerirCarga(ex, ex.sets, { cap: S.trainer.method.cap, iniciante });
      const dec = (s.decisions || {})[ex.exId];
      return `<div class="glass-card cartao">
        <div class="cab2"><div class="ex-cab">${anilha(ex.load)}<div><p class="detail">${dois(i + 1)} · ${esc(ex.group || '')}${ex.block ? ' · bloco ' + esc(ex.block) : ''}</p><h3>${esc(ex.name)}</h3>
        <span class="sub">${esc(S.trainer.method.obj[ex.objective]?.label || ex.objective)} · ${ex.sets.length} × ${repsTxt(ex)} · RIR ${ex.rirMin}–${rirLbl(ex.rirMax)}</span></div></div>${selo(classe)}</div>
        ${regua(ex, ex.sets)}
        <table class="series"><thead><tr><th>Série</th><th>Reps</th><th>kg</th><th>RIR</th></tr></thead><tbody>
        ${ex.sets.map((x, j) => `<tr class="${!x.done ? 'nf' : ''}"><td class="detail">S${j + 1}${x.failure ? ' · falha' : ''}</td><td class="n">${x.done ? x.reps : '—'}</td><td class="n">${x.done ? kgN(x.load) : '—'}</td>
          <td class="n">${x.done && x.rir !== null && !x.failure ? `<span class="rir ${C.noAlvo(Math.min(x.rir, 5), ex) ? 'ok' : x.rir > ex.rirMax ? 'leve' : 'pesada'}">${rirLbl(x.rir)}</span>` : x.failure && x.done ? '0' : '—'}</td></tr>`).join('')}
        </tbody></table>
        <div class="linha-met"><span>Aderência <b>${pct(ader)}</b></span><span>Desvio de RIR <b>${desvio === null ? '—' : (desvio > 0 ? '+' : '') + fmt(desvio, 1)}</b></span><span>Volume <b>${fmt(vc)} kg</b></span></div>
        ${calib ? `<div class="calib">Calibração: estimou RIR ${calib.estimado}, real ≈ ${calib.real} → erro <b>${calib.erro > 0 ? '+' : ''}${calib.erro}</b> ${calib.erro > 0 ? '(superestimou a reserva)' : calib.erro < 0 ? '(subestimou a reserva)' : '(exato)'}</div>` : ''}
        ${sug ? blocoSugestao(sug, ex, dec) : ''}</div>`;
    }).join('')}
    <div class="row wrap"><button class="btn perigo" data-act="apagarSessao">Apagar sessão</button></div>`;
  },

  metodo() {
    const M = S.trainer.method;
    return `${titulo('Metodologia // faixas por objetivo', 'Seu método')}
    <p class="lead">Ao escolher um objetivo na ficha, estes valores são preenchidos. Ajuste ao seu jeito de prescrever.</p>
    ${Object.entries(M.obj).map(([k, o], i) => `<div class="glass-card cartao"><p class="detail">Objetivo ${dois(i + 1)}</p><h3>${esc(o.label)}</h3><div class="grade">
      <label>Reps mín.<input type="number" data-m="${k}.repMin" value="${o.repMin}" inputmode="numeric"></label>
      <label>Reps máx.<input type="number" data-m="${k}.repMax" value="${o.repMax}" inputmode="numeric"></label>
      <label>RIR mín.<select data-m="${k}.rirMin">${RIR_OPC.map((r) => `<option value="${r}" ${o.rirMin === r ? 'selected' : ''}>${rirLbl(r)}</option>`).join('')}</select></label>
      <label>RIR máx.<select data-m="${k}.rirMax">${RIR_OPC.map((r) => `<option value="${r}" ${o.rirMax === r ? 'selected' : ''}>${rirLbl(r)}</option>`).join('')}</select></label>
      <label>Descanso (s)<input type="number" data-m="${k}.rest" value="${o.rest}" step="15" inputmode="numeric"></label></div>${regua(o)}</div>`).join('')}
    <div class="glass-card cartao"><p class="detail">Regras</p><h3>Análise</h3><div class="grade">
      <label class="l2">Concordância de PSE (± pontos)<input type="number" data-mg="concord" value="${M.concord}" min="0" max="5" step="0.5" inputmode="decimal"></label>
      <label class="l2">Limite da sugestão de carga (%)<input type="number" data-mg="cap" value="${Math.round(M.cap * 100)}" min="2" max="30" step="1" inputmode="numeric"></label></div></div>
    <button class="btn sec" data-act="restaurarMetodo">Restaurar padrão da literatura</button>
    <p class="nota">Base: Helms et al. (2016); Zourdos et al. (2016); Robinson et al. (2024); ACSM (2026).</p>`;
  },
  importar() { return `${titulo('Receber // código', 'Registros do aluno')}<p class="lead">Cole o código ou o link que o aluno enviou.</p>${blocoImportar()}`; },
  config() { return telaConfig(); }
};

function blocoSugestao(sug, ex, dec) {
  const avisos = sug.avisos.map((a) => `<li>${esc(AVISO[a] || a)}</li>`).join('');
  if (sug.tipo !== 'carga') return `<div class="sug"><p class="detail">Leitura</p><p>${esc(sug.texto)}</p>${avisos ? `<ul class="avisos">${avisos}</ul>` : ''}</div>`;
  if (sug.para === sug.de) return `<div class="sug ok"><p class="detail">Carga adequada</p><p>Manter ${kg(sug.de)}.</p></div>`;
  const varp = sug.variacao !== null ? ` (${sug.variacao > 0 ? '+' : ''}${Math.round(sug.variacao * 100)}%)` : '';
  return `<div class="sug ${sug.classe}"><p class="detail">Sugestão para a próxima sessão</p>
    <div class="sug-n">${anilha(sug.de)}<span class="seta">→</span>${anilha(sug.para)}<span class="sub">${varp}</span></div>
    <small>1RM estimado ${kg(sug.e1rm)}; carga calculada para ${ex.repMax} reps com RIR ${fmt((ex.rirMin + ex.rirMax) / 2, 1)}: ${kg(sug.bruto)}.</small>
    ${avisos ? `<ul class="avisos">${avisos}</ul>` : ''}
    ${dec ? `<p class="decisao">${dec === 'aceita' ? 'Aplicada na ficha.' : 'Mantida a carga atual.'}</p>` :
      `<div class="row"><button class="btn pri mini" data-act="aplicarSug" data-ex="${ex.exId}" data-v="${sug.para}">Aplicar na ficha</button><button class="btn sec mini" data-act="recusarSug" data-ex="${ex.exId}">Manter</button></div>`}</div>`;
}

function analiseAluno(a) {
  const ss = ordenar(a.sessions);
  if (!ss.length) return `<div class="vazio glass-card"><p>Sem sessões para analisar.</p>${MODO === 'local' ? '<button class="btn sec" data-act="gerarExemplo">Gerar 3 semanas de exemplo</button><p class="nota">Os exemplos ficam marcados e podem ser removidos.</p>' : ''}</div>`;
  const hoje = new Date();
  const semanas = [3, 2, 1, 0].map((k) => { const d = new Date(hoje); d.setDate(d.getDate() - 7 * k); return C.semana(a.sessions, d); });
  const maxW = Math.max(1, ...semanas.map((w) => w.total)); const atual = semanas[3];
  const gk = Object.entries(C.seriesPorGrupo(a.sessions, hoje)).sort((x, y) => y[1].series - x[1].series);
  const calibs = [];
  for (const s of [...ss].reverse()) for (const ex of s.ex) { const c = ex.kind === 'series' ? C.calibracao(ex, ex.sets) : null; if (c) calibs.push({ d: s.start, n: ex.name, ...c }); }
  const ult = ss.slice(0, 8).reverse();
  return `
  <section class="glass-card cartao"><p class="detail">01 · Carga interna semanal</p><h3>Semanas</h3>
    <div class="barras">${semanas.map((w) => `<div class="bl-row"><span class="detail">${w.inicio.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</span>${medidor(w.total / maxW)}<b>${fmt(w.total)} UA</b></div>`).join('')}</div>
    <div class="kpis k3"><div><span class="detail">Sessões na semana</span><b>${atual.sessoes}</b></div><div><span class="detail">Monotonia</span><b>${atual.monotonia === null ? '—' : fmt(atual.monotonia, 2)}</b></div><div><span class="detail">Strain</span><b>${atual.strain === null ? '—' : fmt(atual.strain)}</b></div></div>
    <p class="nota">Carga = PSE × minutos (Foster et al., 2001). Monotonia = média ÷ DP das cargas diárias; strain = carga × monotonia (Foster, 1998).</p></section>
  <section class="glass-card cartao"><p class="detail">02 · Prescrição</p><h3>Aderência ao RIR e planejado × percebido</h3>
    <table class="series"><thead><tr><th>Sessão</th><th>Aderência</th><th>ΔPSE</th></tr></thead><tbody>
    ${ult.map((s) => { const r = C.resumoSessao(s); return `<tr><td>${dataCurta(s.start)}<br><small>${esc(s.fichaName.split('—')[0])}</small></td><td><span class="ader">${medidor(r.ader, 'ok')} ${pct(r.ader)}</span></td><td class="n ${r.dPse !== null && Math.abs(r.dPse) > S.trainer.method.concord ? 'alerta-txt' : ''}">${r.dPse === null ? '—' : (r.dPse > 0 ? '+' : '') + r.dPse}</td></tr>`; }).join('')}
    </tbody></table></section>
  <section class="glass-card cartao"><p class="detail">03 · Volume</p><h3>Séries nesta semana por grupamento</h3>
    ${gk.length ? `<div class="barras">${gk.map(([g, v]) => `<div class="bl-row"><span>${esc(g)}</span>${medidor(v.series / 20, v.series >= 10 ? 'ok' : '')}<b>${v.series} <small>(${v.proximas} RIR ≤ 3)</small></b></div>`).join('')}</div>
    <p class="nota">Referência para hipertrofia: cerca de 10 séries por grupamento por semana (ACSM, 2026). Barra cheia = 20.</p>` : '<p class="nota">Sem séries nesta semana.</p>'}</section>
  <section class="glass-card cartao"><p class="detail">04 · Acurácia</p><h3>Calibração do RIR</h3>
    ${calibs.length ? `<table class="series"><thead><tr><th>Data</th><th>Exercício</th><th>Erro</th></tr></thead><tbody>${calibs.slice(-8).map((c) => `<tr><td>${dataCurta(c.d)}</td><td>${esc(c.n)}</td><td class="n">${c.erro > 0 ? '+' : ''}${c.erro}</td></tr>`).join('')}</tbody></table>
    <p class="nota">Erro positivo: o aluno disse ter mais reserva do que tinha.</p>` : '<p class="nota">Nenhuma série de calibração. Marque “Calibração” em um exercício da ficha para medir a acurácia do aluno (Helms et al., 2016).</p>'}</section>
  ${a.sessions.some((s) => s.demo) ? '<button class="btn perigo" data-act="removerExemplo">Remover dados de exemplo</button>' : ''}`;
}

/* ================= ALUNO ================= */
const VA = {
  inicio() {
    const st = S.student;
    const pend = st.sessions.filter((s) => s.pse === null || s.pse === undefined);
    const naoEnv = MODO === 'local' ? st.sessions.filter((s) => !s.sent) : [];
    if (!st.fichas.length) return `${titulo('Treinar', 'Seus treinos')}<div class="vazio glass-card">${ILUSTRA_BARRA}<p>${MODO === 'nuvem' ? 'Seu treinador ainda não montou suas fichas. Elas aparecem aqui assim que ele salvar.' : 'Peça ao seu treinador o código das fichas e cole abaixo.'}</p></div>${MODO === 'local' ? blocoImportar() : ''}`;
    const prox = proximaFicha(st.fichas, st.sessions);
    const ult = ordenar(st.sessions)[0];
    const nome = (st.me?.name || '').split(' ')[0];
    const ini = C.inicioSemana(new Date()); const dias = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
    const feitos = new Set(st.sessions.map((s) => C.chaveDia(s.start)));
    return `${titulo(`Treinar // ${dataDet()}`, nome ? `Bora, ${esc(nome)}` : 'Seus treinos')}
    ${st.me?.trainer ? `<p class="sub">Treinador: ${esc(st.me.trainer)}</p>` : ''}
    <div class="semana" aria-label="Treinos nesta semana">${dias.map((l, i) => { const d = new Date(ini); d.setDate(d.getDate() + i); const k = C.chaveDia(d); const hoje = k === C.chaveDia(new Date());
      return `<span class="dia ${feitos.has(k) ? 'feito' : ''} ${hoje ? 'hoje' : ''}"><small>${l}</small><b>${d.getDate()}</b></span>`; }).join('')}</div>
    ${pend.map((s) => { const min = Math.round((Date.now() - new Date(s.end).getTime()) / 60000); return `<button class="pend" data-act="responderPse" data-id="${s.id}"><span class="detail">PSE pendente</span><b>Como foi o treino de ${dataCurta(s.start)}?</b><span>Terminou há ${min < 60 ? min + ' min' : Math.round(min / 60) + ' h'}${min < 25 ? ' · o ideal é responder por volta de 30 min' : ''}</span></button>`; }).join('')}
    ${naoEnv.length ? `<div class="glass-card cartao envio"><div><b>${naoEnv.length} treino${naoEnv.length > 1 ? 's' : ''} para enviar ao treinador</b><span class="sub">${pend.length ? 'Responda a PSE antes, se puder.' : 'Tudo pronto.'}</span></div><button class="btn pri" data-act="enviarRegistros">Enviar</button></div>` : ''}
    <section class="next-card">
      <p class="detail">Próximo treino${ult ? ' · último: ' + esc(ult.fichaName.split('—')[0].trim()) + ' em ' + dataCurta(ult.start) : ''}</p>
      <h2>${esc(prox.name)}</h2>
      <p class="sub">${prox.ex.filter((e) => e.kind === 'series').length} exercícios · ${prox.ex.reduce((n, e) => n + (e.kind === 'series' ? e.sets : 0), 0)} séries${prox.plannedPSE !== null && prox.plannedPSE !== undefined ? ` · esforço planejado ${prox.plannedPSE}/10` : ''}</p>
      <button class="btn pri cheio grande" data-act="iniciar" data-id="${prox.id}" ${st.active ? 'disabled' : ''}>Iniciar treino</button>
    </section>
    <h2 class="h2s">Suas fichas <span class="detail">${dois(st.fichas.length)}</span></h2>
    ${st.fichas.map((f, fi) => `<details class="glass-card cartao ficha-a"><summary><span><span class="detail">Ficha ${String.fromCharCode(65 + fi)}</span><b>${esc(f.name)}</b></span><span class="abrir" aria-hidden="true"></span></summary>
      <ol class="mini-ex">${f.ex.map((e, i) => `<li><span class="detail">${dois(i + 1)}</span><span class="mx-n">${e.block ? `<i class="bl">${esc(e.block)}</i>` : ''}${esc(e.name)}</span><span class="mx-p">${e.kind === 'series' ? `<b>${e.load > 0 ? kg(e.load) : '—'}</b> ` : ''}${prescricao(e)}</span></li>`).join('')}</ol>
      ${f.id !== prox.id ? `<button class="btn sec" data-act="iniciar" data-id="${f.id}" ${st.active ? 'disabled' : ''}>Iniciar esta ficha</button>` : ''}</details>`).join('')}
    ${MODO === 'local' ? `<details class="bloco"><summary>Recebeu fichas novas?</summary>${blocoImportar()}</details>` : ''}`;
  },

  treino() {
    const s = S.student.active; if (!s) return VA.inicio();
    const tot = s.ex.reduce((n, e) => n + e.sets.length, 0), feitas = s.ex.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0);
    let atualMarcado = false;
    return `<div class="treino-top glass-card"><div class="tt-l"><p class="detail" id="relogio">00:00</p><b>${esc(s.fichaName.split('—')[0].trim())}</b></div>
      <div class="tt-r"><span class="detail">Séries ${dois(feitas)}/${dois(tot)}</span><button class="btn pri" data-act="finalizar">Finalizar</button></div>
      <div class="progresso" aria-hidden="true">${s.ex.flatMap((e) => e.sets.map((x) => `<span class="${x.done ? 'f' : ''}"></span>`)).join('')}</div></div>
    ${s.ex.map((ex, i) => {
      if (ex.kind === 'tempo') return `<div class="glass-card cartao tempo ${ex.done ? 'feito' : ''}"><label class="chk"><input type="checkbox" data-act="tempoFeito" data-i="${i}" ${ex.done ? 'checked' : ''}><span><span class="detail">${dois(i + 1)} · ${esc(ex.group)}</span><b>${esc(ex.name)}</b> <span class="sub">${esc(ex.dur)}</span></span></label>${ex.notes ? `<small class="sub">${esc(ex.notes)}</small>` : ''}</div>`;
      const nFeitas = ex.sets.filter((x) => x.done).length;
      const uv = ultimaVez(ex.exId, S.student.sessions, s.id);
      return `<div class="glass-card cartao ex-a ${nFeitas === ex.sets.length ? 'feito' : ''}" data-i="${i}">
        <div class="cab2"><div class="ex-cab">${anilha(ex.load)}<div><p class="detail">${dois(i + 1)} · ${esc(ex.group)}${ex.block ? ' · bloco ' + esc(ex.block) : ''}</p><h3>${esc(ex.name)}</h3>
          <span class="sub">${ex.sets.length} × ${repsTxt(ex)} · ${ex.rest ? 'descanso ' + descTxt(ex.rest) : 'sem descanso: conjugado'}</span></div></div>
          <span class="alvo-tag"><small class="detail">Alvo RIR</small>${ex.rirMin}–${rirLbl(ex.rirMax)}</span></div>
        ${uv ? `<p class="ultima"><span class="detail">Última vez · ${dataCurta(uv.s.start)}</span> ${uv.e.sets.filter((x) => x.done).map((x) => `${x.reps}×${kgN(x.load)}${x.failure ? ' falha' : x.rir !== null ? ' @' + rirLbl(x.rir) : ''}`).join(' · ')}</p>` : ''}
        ${ex.notes ? `<p class="sub">${esc(ex.notes)}</p>` : ''}
        ${ex.sets.map((x, j) => { const atual = !x.done && !atualMarcado; if (atual) atualMarcado = true;
          return `<div class="serie ${x.done ? 'feita' : ''} ${atual ? 'atual bounding-box' : ''}" data-j="${j}" ${atual ? 'id="serie-atual"' : ''}>${atual ? cantos : ''}
          <div class="serie-l"><span class="sn detail">S${j + 1}</span>${x.failure ? '<span class="falha">até a falha</span>' : ''}
            <label><span class="detail">reps</span><span class="step"><button data-act="passo" data-c="reps" data-d="-1" aria-label="menos repetições">−</button><input type="number" inputmode="numeric" data-s="reps" value="${x.reps ?? ''}" aria-label="repetições"><button data-act="passo" data-c="reps" data-d="1" aria-label="mais repetições">+</button></span></label>
            ${ex.load > 0 || x.load > 0 ? `<label><span class="detail">kg</span><span class="step"><button data-act="passo" data-c="load" data-d="-1" aria-label="menos carga">−</button><input type="number" inputmode="decimal" step="0.5" data-s="load" value="${x.load ?? ''}" aria-label="carga em kg"><button data-act="passo" data-c="load" data-d="1" aria-label="mais carga">+</button></span></label>` : ''}
          </div>
          ${x.failure ? '' : `<div class="rir-pick" role="radiogroup" aria-label="Quantas repetições você ainda faria? Série ${j + 1}">${RIR_OPC.map((r) => `<button role="radio" aria-checked="${x.rir === r}" class="${x.rir === r ? 'on' : ''} ${r >= ex.rirMin && r <= ex.rirMax ? 'alvo' : ''}" data-act="rir" data-v="${r}"><b>${rirLbl(r)}</b><small>${r === 0 ? 'falha' : r >= 5 ? 'leve' : 'PSE ' + (10 - r)}</small></button>`).join('')}</div>`}
          <button class="btn ${x.done ? 'ok' : 'pri'} cheio" data-act="marcar">${x.done ? `Série ${j + 1} feita ✓` : `Marcar série ${j + 1}`}</button></div>`; }).join('')}
      </div>`;
    }).join('')}
    <label class="form obs-t">Observações do treino<textarea data-act-input="notasTreino" rows="2" placeholder="Dor, aparelho ocupado, troca de exercício…">${esc(s.notes || '')}</textarea></label>
    <div class="row wrap"><button class="btn pri" data-act="finalizar">Finalizar treino</button><button class="btn perigo" data-act="descartar">Descartar</button></div>
    <div id="descanso" class="descanso" hidden><span class="detail">Descanso</span><b id="desc-t">0:00</b><button class="btn mini sec" data-act="maisDesc">+15 s</button><button class="btn mini sec" data-act="pularDesc">Pular</button></div>`;
  },

  historico() {
    const ss = ordenar(S.student.sessions);
    return `${titulo('Histórico', 'Seus treinos')}${ss.length ? `<div class="lista">${ss.map((s) => { const r = C.resumoSessao(s);
      return `<button class="item glass-card" data-act="abrirSessaoA" data-id="${s.id}"><span class="item-l"><b>${dataCurta(s.start)} · ${esc(s.fichaName)}</b>
        <span>${fmt(s.durMin)} min · PSE ${s.pse ?? 'pendente'}${r.ci !== null ? ' · ' + fmt(r.ci) + ' UA' : ''} · séries no alvo ${pct(r.ader)}</span></span>
        <span class="item-r">${MODO === 'local' ? (s.sent ? '<span class="chip">enviado</span>' : '<span class="chip aviso">não enviado</span>') : (s.reviewed ? '<span class="chip ok">visto pelo treinador</span>' : '')}</span></button>`; }).join('')}</div>`
      : '<div class="vazio glass-card"><p>Seus treinos registrados aparecem aqui.</p></div>'}`;
  },

  sessaoA() {
    const s = S.student.sessions.find((x) => x.id === V.p.id); if (!s) return VA.historico();
    const r = C.resumoSessao(s);
    return `<button class="voltar" data-nav="historico">Histórico</button>${titulo(`Sessão // ${dataCurta(s.start)} · ${fmt(s.durMin)} min`, esc(s.fichaName))}
      <div class="kpis"><div class="glass-card"><span class="detail">PSE da sessão</span><b>${s.pse ?? '—'}</b></div><div class="glass-card"><span class="detail">Carga interna</span><b>${r.ci !== null ? fmt(r.ci) : '—'}</b><small>UA</small></div><div class="glass-card"><span class="detail">Volume-carga</span><b>${fmt(r.vc)}</b><small>kg</small></div><div class="glass-card"><span class="detail">Séries no alvo</span><b>${pct(r.ader)}</b></div></div>
      ${s.pse === null || s.pse === undefined ? `<button class="btn pri" data-act="responderPse" data-id="${s.id}">Responder PSE</button>` : ''}
      ${r.porEx.filter((p) => !p.tempo).map(({ ex, classe }) => `<div class="glass-card cartao"><div class="cab2"><div class="ex-cab">${anilha(ex.load)}<h3>${esc(ex.name)}</h3></div>${selo(classe)}</div>${regua(ex, ex.sets)}
        <p class="sub">${ex.sets.filter((x) => x.done).map((x) => `${x.reps}×${kgN(x.load)}kg${x.failure ? ' (falha)' : x.rir !== null ? ' @RIR ' + rirLbl(x.rir) : ''}`).join(' · ') || 'Sem séries'}</p></div>`).join('')}
      <div class="row wrap"><button class="btn perigo" data-act="apagarSessaoA">Apagar registro</button></div>`;
  },

  ajuda() {
    const linhas = [['10', '0', 'Esforço máximo: não faria mais nenhuma.'], ['9', '1', 'Faria mais 1 repetição.'], ['8', '2', 'Faria mais 2.'], ['7', '3', 'Faria mais 3.'], ['5–6', '4–6', 'Faria mais 4 a 6.'], ['3–4', '—', 'Esforço leve.'], ['1–2', '—', 'Pouco ou nenhum esforço.']];
    return `${titulo('Escala // RIR e PSE', 'Como responder')}
    <p class="lead">RIR é quantas repetições você ainda conseguiria fazer, com boa técnica, ao terminar a série.</p>
    <div class="glass-card cartao">${regua({ rirMin: 1, rirMax: 3 })}<p class="nota">Exemplo: alvo RIR 1–3 destacado na régua. Os pontos mostram suas séries.</p>
    <table class="series"><thead><tr><th>PSE</th><th>RIR</th><th>O que significa</th></tr></thead><tbody>${linhas.map((l) => `<tr><td class="n">${l[0]}</td><td class="n">${l[1]}</td><td>${l[2]}</td></tr>`).join('')}</tbody></table>
    <p class="nota">Escala de Zourdos et al. (2016), aplicada por Helms et al. (2016).</p></div>
    <section class="glass-card cartao"><p class="detail">Dicas</p><h3>Para acertar o RIR</h3><ul class="passos">
      <li>Responda logo ao terminar a série, antes de descansar.</li>
      <li>Pense: “se alguém me pagasse, quantas mais eu faria com técnica?”.</li>
      <li>Quanto mais perto da falha, mais fácil acertar. Longe dela, use 5+.</li>
      <li>Na série “até a falha”, vá até não conseguir completar outra com técnica: ela mede o quanto você acerta.</li></ul></section>
    <section class="glass-card cartao"><p class="detail">Sessão</p><h3>PSE da sessão</h3><p>Cerca de 30 minutos depois do treino, responda: “Como foi o seu treino?”, de 0 (repouso) a 10 (máximo). Vale o treino inteiro, não a última série.</p></section>`;
  },
  config() { return telaConfig(); }
};

function blocoImportar() { return `<div class="form imp"><textarea id="imp-txt" rows="3" placeholder="Cole o código (começa com RSV1) ou o link"></textarea><button class="btn pri" data-act="importar">Importar</button></div>`; }

function telaConfig() {
  const t = S.role === 'treinador';
  const tema = store.get('reserva.tema') || 'auto';
  return `${titulo('Ajustes', 'Ajustes')}
  <section class="glass-card cartao"><p class="detail">Aparência</p><h3>Tema</h3>
    <div class="seg" role="radiogroup" aria-label="Tema">${Object.entries(TEMAS).map(([k, l]) => `<button role="radio" aria-checked="${tema === k}" class="${tema === k ? 'on' : ''}" data-act="tema" data-v="${k}">${k === 'claro' ? IC.sol : k === 'escuro' ? IC.lua : IC.auto}<span>${l}</span></button>`).join('')}</div>
    <p class="nota">Automático segue o tema do celular.</p></section>
  <section class="glass-card cartao"><p class="detail">Perfil</p><div class="form">${t ? `<label>Seu nome (aparece para o aluno)<input data-cfg="tname" value="${esc(S.trainer.name)}"></label>` : `<label>Seu nome<input data-cfg="sname" value="${esc(S.student.me?.name || '')}" ${MODO === 'nuvem' ? 'disabled' : ''}></label>`}</div>
    ${MODO === 'nuvem' ? `<p class="nota">Conta: ${esc(U?.email || '')}</p><button class="btn sec" data-act="sair">Sair da conta</button>` : ''}</section>
  <section class="glass-card cartao"><p class="detail">Dados</p><h3>Exportar e copiar</h3><div class="row wrap">
    ${t ? '<button class="btn sec" data-act="exportCsv">Exportar CSV para pesquisa</button>' : ''}
    ${MODO === 'local' ? '<button class="btn sec" data-act="backup">Cópia de segurança</button><button class="btn sec" data-act="restaurar">Restaurar cópia</button>' : ''}</div>
    <p class="nota">${MODO === 'nuvem' ? 'Seus dados ficam na nuvem e também neste aparelho, para funcionar sem internet.' : 'Os dados ficam só neste aparelho. Faça uma cópia antes de trocar de celular.'}</p></section>
  ${MODO === 'local' ? `<section class="glass-card cartao"><p class="detail">Modo</p><button class="btn sec" data-act="trocarPapel">Usar como ${t ? 'aluno' : 'treinador'}</button><p class="nota">Os dados de treinador e de aluno ficam separados; trocar não apaga nada.</p></section>` : ''}
  <section class="glass-card cartao"><p class="detail">Sobre · v${VERSION}</p><p class="nota">Cálculos e referências no memorial científico do projeto. Ferramenta de apoio: não substitui o julgamento do profissional.</p>
  ${MODO === 'local' ? '<button class="btn perigo" data-act="zerar">Apagar todos os dados</button>' : ''}</section>`;
}

/* ================= relógios ================= */
let relT = null, descFim = 0;
function iniciarRelogio() {
  pararRelogio();
  const tick = () => {
    const s = S.student.active; const el = document.getElementById('relogio'); if (!s || !el) return;
    el.textContent = `${mmss((Date.now() - new Date(s.start).getTime()) / 1000)} de treino`;
    const box = document.getElementById('descanso'); if (!box) return;
    const rest = (descFim - Date.now()) / 1000;
    if (descFim && rest > -1) { box.hidden = false; document.getElementById('desc-t').textContent = mmss(Math.max(0, Math.ceil(rest))); } else box.hidden = true;
    if (descFim && rest <= 0) { descFim = 0; try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {} toast('Descanso terminado. Próxima série!'); }
  };
  tick(); relT = setInterval(tick, 1000);
}
function pararRelogio() { if (relT) clearInterval(relT); relT = null; }

/* ================= AÇÕES ================= */
const A = {
  papel(el) { S.role = el.dataset.v; save(); go('inicio'); },
  trocarPapel() { S.role = S.role === 'treinador' ? 'aluno' : 'treinador'; save(); go('inicio'); },
  retomar() { go('treino'); },
  tema(el) { trocarTema(el.dataset.v); },
  cicloTema() { const o = ['auto', 'claro', 'escuro']; const t = store.get('reserva.tema') || 'auto'; const n = o[(o.indexOf(t) + 1) % 3]; trocarTema(n); toast(`Tema: ${TEMAS[n]}`); },
  faseCriar() { FASE = 'criar'; render(); },
  faseEntrar() { FASE = 'entrar'; render(); },
  async esqueci() {
    const email = app.querySelector('input[name=email]')?.value.trim();
    if (!email) { toast('Digite seu e-mail no campo acima.'); return; }
    try { await Cloud.recuperarSenha(email); toast('Enviamos um e-mail para redefinir a senha.'); } catch (e) { toast(Cloud.mensagemErro(e)); }
  },
  sair() { confirmar('Sair da conta neste aparelho?', async () => { pararOuvintes(); await Cloud.sair(); }, 'Sair'); },

  /* treinador */
  novoAluno() { formAluno(null); },
  editarAluno() { formAluno(aluno(V.p.id)); },
  seedOruan() { const a = semente(); S.trainer.students.push(a); P.novoAluno(a); go('aluno', { id: a.id, tab: 'fichas' }); },
  abrirAluno(el) { go('aluno', { id: el.dataset.id, tab: 'fichas' }); },
  abrirSessaoDe(el) { go('sessao', { aid: el.dataset.a, sid: el.dataset.s }); },
  tab(el) { go('aluno', { ...V.p, tab: el.dataset.v }); },
  voltarAluno(el) { go('aluno', { id: V.p.aid, tab: el.dataset.tab || 'fichas' }); },
  async gerarConvite() { const a = aluno(V.p.id); try { a.inviteCode = await Cloud.criarConvite(U.uid, a, S.trainer.name); render(); mostrarConvite(a); } catch (e) { falhou(e); } },
  mostrarConvite() { mostrarConvite(aluno(V.p.id)); },
  reconvidar() {
    const a = aluno(V.p.id);
    confirmar(`Gerar um novo convite desconecta a conta atual de ${a.name}. Continuar?`, async () => {
      try { a.inviteCode = await Cloud.criarConvite(U.uid, a, S.trainer.name, true); a.uid = null; render(); mostrarConvite(a); } catch (e) { falhou(e); }
    }, 'Gerar novo convite', true);
  },
  novaFicha() { const a = aluno(V.p.id); const f = { id: uid(), name: `Ficha ${String.fromCharCode(65 + a.fichas.length)}`, plannedPSE: 6, notes: '', ex: [] }; a.fichas.push(f); P.aluno(a); go('ficha', { aid: a.id, fid: f.id }); },
  editarFicha(el) { go('ficha', { aid: V.p.id, fid: el.dataset.id }); },
  apagarFicha() { confirmar('Apagar esta ficha? Os registros já feitos continuam salvos.', () => { const a = aluno(V.p.aid); a.fichas = a.fichas.filter((f) => f.id !== V.p.fid); P.aluno(a); go('aluno', { id: a.id, tab: 'fichas' }); }, 'Apagar', true); },
  novoEx(el) {
    const a = aluno(V.p.aid); const f = fichaDe(a, V.p.fid);
    const novo = el.dataset.k === 'tempo' ? exT('Novo item', 'Aeróbio', '10 min') : exS('Novo exercício', 'Outro', 'hipertrofia', 3, 8, 12, 10, 1, 90, metodoObj('hipertrofia'));
    f.ex.push(novo); V.p.open = [...(V.p.open || []), novo.id]; P.aluno(a); render();
  },
  moverEx(el) { const a = aluno(V.p.aid); const f = fichaDe(a, V.p.fid); const i = +el.closest('[data-i]').dataset.i; const j = i + +el.dataset.d; if (j < 0 || j >= f.ex.length) return; [f.ex[i], f.ex[j]] = [f.ex[j], f.ex[i]]; P.aluno(a); render(); },
  dupEx(el) { const a = aluno(V.p.aid); const f = fichaDe(a, V.p.fid); const i = +el.closest('[data-i]').dataset.i; f.ex.splice(i + 1, 0, { ...clone(f.ex[i]), id: uid() }); P.aluno(a); render(); },
  apagarEx(el) { const a = aluno(V.p.aid); const f = fichaDe(a, V.p.fid); const i = +el.closest('[data-i]').dataset.i; confirmar(`Remover “${f.ex[i].name}”?`, () => { f.ex.splice(i, 1); P.aluno(a); render(); }, 'Remover', true); },
  async enviarFichas() {
    const a = aluno(V.p.id);
    const code = await codificar({ t: 'fichas', v: 1, at: new Date().toISOString(), trainer: S.trainer.name, student: { id: a.id, name: a.name, level: a.level }, fichas: a.fichas });
    telaCodigo(`Fichas de ${a.name}`, code, `Suas fichas de treino${S.trainer.name ? ' (' + S.trainer.name + ')' : ''}. Abra o link ou cole o código no app Reserva:`);
  },
  testarComoAluno() { const a = aluno(V.p.id); S.student.me = { id: a.id, name: a.name, trainer: S.trainer.name || 'você mesmo', local: true }; S.student.fichas = clone(a.fichas); S.role = 'aluno'; save(); toast('Fichas carregadas no modo aluno.'); go('inicio'); },
  abrirSessao(el) { go('sessao', { aid: V.p.id, sid: el.dataset.id }); },
  aplicarSug(el) {
    const a = aluno(V.p.aid); const s = a.sessions.find((x) => x.id === V.p.sid); const exId = el.dataset.ex; const v = +el.dataset.v;
    let achou = false; for (const f of a.fichas) for (const e of f.ex) if (e.id === exId) { e.load = v; achou = true; }
    if (achou) P.aluno(a);
    P.sessaoTreinador(a, s, { decisions: { ...(s.decisions || {}), [exId]: 'aceita' } }); render();
    toast(achou ? `Carga atualizada para ${kg(v)}.${MODO === 'local' ? ' Envie as fichas ao aluno.' : ''}` : 'Exercício não encontrado na ficha atual.');
  },
  recusarSug(el) { const a = aluno(V.p.aid); const s = a.sessions.find((x) => x.id === V.p.sid); P.sessaoTreinador(a, s, { decisions: { ...(s.decisions || {}), [el.dataset.ex]: 'recusada' } }); render(); },
  apagarSessao() { confirmar('Apagar esta sessão?', () => { const a = aluno(V.p.aid); const s = a.sessions.find((x) => x.id === V.p.sid); a.sessions = a.sessions.filter((x) => x !== s); P.apagarSessaoT(a, s); go('aluno', { id: a.id, tab: 'sessoes' }); }, 'Apagar', true); },
  restaurarMetodo() { confirmar('Restaurar as faixas padrão da literatura?', () => { S.trainer.method = metodoPadrao(); P.treinador(); render(); }); },
  gerarExemplo() { gerarExemplo(aluno(V.p.id)); save(); render(); toast('Dados de exemplo criados.'); },
  removerExemplo() { const a = aluno(V.p.id); a.sessions = a.sessions.filter((s) => !s.demo); save(); render(); },
  exportCsv() { exportarCsv(); },

  /* aluno */
  iniciar(el) {
    const f = S.student.fichas.find((x) => x.id === el.dataset.id);
    S.student.active = { id: uid(), fichaId: f.id, fichaName: f.name, plannedPSE: f.plannedPSE ?? null, start: new Date().toISOString(), notes: '', ex: f.ex.map(snapshotEx) };
    save(); go('treino');
  },
  tempoFeito(el) { const ex = S.student.active.ex[+el.dataset.i]; ex.done = el.checked; save(); render(); },
  passo(el) { const { ex, x } = serieDe(el); const c = el.dataset.c; const inc = c === 'load' ? (ex.inc || 1) : 1; x[c] = Math.max(0, C.round((+x[c] || 0) + +el.dataset.d * inc, 2)); save(); render(); },
  rir(el) { const { x } = serieDe(el); x.rir = +el.dataset.v; save(); render(); },
  marcar(el) {
    const { ex, x } = serieDe(el);
    if (!x.done && !x.failure && x.rir === null) { toast('Toque no RIR antes de marcar a série.'); return; }
    if (!x.done && !(x.reps > 0)) { toast('Informe as repetições.'); return; }
    x.done = !x.done; if (x.done && x.failure) x.rir = 0;
    if (x.done) {
      const i = ex.sets.indexOf(x);
      ex.sets.slice(i + 1).forEach((y) => { if (!y.done) y.load = x.load; }); // carga ajustada vale para as próximas séries
      if (ex.rest) descFim = Date.now() + ex.rest * 1000;
    }
    save(); render();
    if (x.done) { const prox = document.getElementById('serie-atual'); if (prox) prox.scrollIntoView({ block: 'center' }); }
  },
  maisDesc() { if (descFim) descFim += 15000; },
  pularDesc() { descFim = 0; const b = document.getElementById('descanso'); if (b) b.hidden = true; },
  descartar() { confirmar('Descartar este treino? Nada será salvo.', () => { S.student.active = null; descFim = 0; save(); go('inicio'); }, 'Descartar', true); },
  finalizar() {
    const s = S.student.active;
    const feitas = s.ex.reduce((n, e) => n + (e.kind === 'tempo' ? 0 : e.sets.filter((x) => x.done).length), 0);
    const min = Math.max(1, Math.round((Date.now() - new Date(s.start).getTime()) / 60000));
    abrirDialogo(`<p class="detail">Fim do treino</p><h2>Finalizar treino</h2><p class="dlg-msg">${feitas} série${feitas === 1 ? '' : 's'} registrada${feitas === 1 ? '' : 's'}.</p>
      <label class="form">Duração (min)<input id="f-dur" type="number" inputmode="numeric" min="1" value="${min}"></label>
      <p class="nota">A PSE da sessão é mais fiel cerca de 30 minutos depois do treino. Você pode responder agora ou mais tarde.</p>
      <div class="row end wrap"><button class="btn sec" data-x="no">Continuar treinando</button><button class="btn sec" data-x="depois">Responder depois</button><button class="btn pri" data-x="agora">Responder agora</button></div>`, (d) => {
      d.querySelector('[data-x=no]').onclick = fecharDialogo;
      const fim = (agora) => {
        s.durMin = Math.max(1, +d.querySelector('#f-dur').value || min); s.end = new Date().toISOString(); s.pse = null; s.sent = MODO === 'nuvem';
        S.student.sessions.push(s); S.student.active = null; descFim = 0; P.minhaSessao(s); fecharDialogo(); go('inicio');
        if (agora) dialogoPse(s.id); else toast(MODO === 'nuvem' ? 'Treino salvo e enviado ao treinador.' : 'Treino salvo.');
      };
      d.querySelector('[data-x=depois]').onclick = () => fim(false);
      d.querySelector('[data-x=agora]').onclick = () => fim(true);
    });
  },
  responderPse(el) { dialogoPse(el.dataset.id); },
  async enviarRegistros() {
    const st = S.student; const lista = st.sessions.filter((s) => !s.sent);
    const code = await codificar({ t: 'registros', v: 1, at: new Date().toISOString(), studentId: st.me?.id || null, studentName: st.me?.name || '', sessions: lista });
    telaCodigo('Registros para o treinador', code, `Meus registros de treino (${lista.length}). Cole o código no app Reserva:`, () => { lista.forEach((s) => { s.sent = true; }); save(); render(); }, st.me?.local);
  },
  abrirSessaoA(el) { go('sessaoA', { id: el.dataset.id }); },
  apagarSessaoA() { confirmar('Apagar este registro?', () => { const s = S.student.sessions.find((x) => x.id === V.p.id); S.student.sessions = S.student.sessions.filter((x) => x !== s); P.apagarMinhaSessao(s); go('historico'); }, 'Apagar', true); },

  /* comuns */
  async importar() { const t = document.getElementById('imp-txt'); if (!t || !t.value.trim()) { toast('Cole o código primeiro.'); return; } await importarCodigo(t.value); },
  backup() {
    const txt = JSON.stringify(S);
    abrirDialogo(`<h2>Cópia de segurança</h2><p class="nota">Guarde este texto (numa nota ou e-mail para você). Para restaurar, use “Restaurar cópia”.</p><textarea class="cod" rows="6" readonly>${esc(txt)}</textarea>
      <div class="row end wrap"><button class="btn sec" data-x="f">Fechar</button><button class="btn sec" data-x="b">Baixar arquivo</button><button class="btn pri" data-x="c">Copiar</button></div>`, (d) => {
      d.querySelector('[data-x=f]').onclick = fecharDialogo; d.querySelector('[data-x=c]').onclick = () => copiar(txt); d.querySelector('[data-x=b]').onclick = () => baixar(`reserva-copia-${C.chaveDia(new Date())}.json`, txt, 'application/json');
    });
  },
  restaurar() {
    abrirDialogo(`<h2>Restaurar cópia</h2><p class="nota">Isto substitui todos os dados deste aparelho.</p><textarea id="rest-txt" class="cod" rows="6"></textarea><div class="row end"><button class="btn sec" data-x="f">Cancelar</button><button class="btn perigo" data-x="r">Restaurar</button></div>`, (d) => {
      d.querySelector('[data-x=f]').onclick = fecharDialogo;
      d.querySelector('[data-x=r]').onclick = () => { try { const o = JSON.parse(d.querySelector('#rest-txt').value); if (!o.trainer || !o.student) throw 0; S = o; save(); fecharDialogo(); go('inicio'); toast('Cópia restaurada.'); } catch (e) { toast('Cópia inválida.'); } };
    });
  },
  zerar() { confirmar('Apagar todos os dados deste aparelho? Não dá para desfazer.', () => { S = estadoLocal(); save(); go('inicio'); }, 'Apagar tudo', true); }
};

function serieDe(el) { const ex = S.student.active.ex[+el.closest('[data-i]').dataset.i]; return { ex, x: ex.sets[+el.closest('[data-j]').dataset.j] }; }

function mostrarConvite(a) {
  const link = `${location.origin}${location.pathname}?convite=${a.inviteCode}`;
  const texto = `Oi, ${a.name}! Seu acesso ao Reserva${S.trainer.name ? ' com ' + S.trainer.name : ''}: abra o link, crie sua conta e suas fichas já aparecem.\n${link}\nCódigo de convite: ${a.inviteCode}`;
  abrirDialogo(`<p class="detail">Convite</p><h2>${esc(a.name)}</h2><p class="nota">Envie o link. O aluno cria a conta com e-mail e senha e já fica conectado às fichas dele.</p>
    <p class="codigo grande">${esc(a.inviteCode)}</p><textarea class="cod" rows="3" readonly>${esc(link)}</textarea>
    <div class="row end wrap"><button class="btn sec" data-x="f">Fechar</button><button class="btn sec" data-x="c">Copiar</button>${navigator.share ? '<button class="btn sec" data-x="s">Compartilhar</button>' : ''}<a class="btn pri" href="https://wa.me/?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">WhatsApp</a></div>`, (d) => {
    d.querySelector('[data-x=f]').onclick = fecharDialogo; d.querySelector('[data-x=c]').onclick = () => copiar(texto);
    const sh = d.querySelector('[data-x=s]'); if (sh) sh.onclick = async () => { try { await navigator.share({ title: 'Convite Reserva', text: texto }); } catch (e) {} };
  });
}

function formAluno(a) {
  const n = !a;
  abrirDialogo(`<p class="detail">${n ? 'Cadastro' : 'Perfil'}</p><h2>${n ? 'Novo aluno' : esc(a.name)}</h2><div class="form">
    <label>Nome<input id="fa-n" value="${esc(a?.name || '')}" autofocus></label>
    <label>Experiência<select id="fa-l">${Object.entries(NIVEIS).map(([k, l]) => `<option value="${k}" ${a?.level === k ? 'selected' : ''}>${l}</option>`).join('')}</select><small>Iniciantes recebem aviso de familiarização nas sugestões (Helms et al., 2016).</small></label>
    <label>Objetivo geral<input id="fa-g" value="${esc(a?.goal || '')}"></label>
    <label>Observações<textarea id="fa-o" rows="2">${esc(a?.notes || '')}</textarea></label></div>
    <div class="row end wrap">${!n ? '<button class="btn perigo" data-x="del">Apagar aluno</button>' : ''}<button class="btn sec" data-x="no">Cancelar</button><button class="btn pri" data-x="ok">Salvar</button></div>`, (d) => {
    d.querySelector('[data-x=no]').onclick = fecharDialogo;
    const del = d.querySelector('[data-x=del]');
    if (del) del.onclick = () => { fecharDialogo(); confirmar(`Apagar ${a.name} e todos os registros?`, async () => { S.trainer.students = S.trainer.students.filter((x) => x !== a); await P.apagarAluno(a); go('inicio'); }, 'Apagar', true); };
    d.querySelector('[data-x=ok]').onclick = async () => {
      const nome = d.querySelector('#fa-n').value.trim(); if (!nome) { toast('Informe o nome.'); return; }
      const dados = { name: nome, level: d.querySelector('#fa-l').value, goal: d.querySelector('#fa-g').value.trim(), notes: d.querySelector('#fa-o').value.trim() };
      if (n) {
        const novo = { id: uid(), fichas: [], sessions: [], ...dados }; S.trainer.students.push(novo); await P.novoAluno(novo); fecharDialogo(); go('aluno', { id: novo.id, tab: 'fichas' });
        if (MODO === 'nuvem') { try { novo.inviteCode = await Cloud.criarConvite(U.uid, novo, S.trainer.name); render(); } catch (e) { falhou(e); } }
      } else { Object.assign(a, dados); P.aluno(a); fecharDialogo(); render(); }
    };
  });
}

function dialogoPse(id) {
  const s = S.student.sessions.find((x) => x.id === id); if (!s) return;
  abrirDialogo(`<p class="detail">PSE da sessão · CR-10</p><h2>Como foi o seu treino?</h2><p class="nota">Pense no treino inteiro de ${dataCurta(s.start)} (${esc(s.fichaName)}).</p>
    <div class="cr10" role="radiogroup" aria-label="PSE da sessão">${PSE_CR10.map(([v, l]) => `<button role="radio" aria-checked="false" data-v="${v}" class="n${v}"><b>${v}</b><span>${esc(l)}</span></button>`).join('')}</div>
    <div class="row end"><button class="btn sec" data-x="no">Depois</button></div>`, (d) => {
    d.querySelector('[data-x=no]').onclick = fecharDialogo;
    d.querySelectorAll('.cr10 button').forEach((b) => { b.onclick = () => {
      P.atualizarMinhaSessao(s, { pse: +b.dataset.v, pseAt: new Date().toISOString(), pseLagMin: Math.round((Date.now() - new Date(s.end).getTime()) / 60000) });
      fecharDialogo(); render(); toast(`PSE ${s.pse} registrada.`);
    }; });
  });
}

function telaCodigo(tit, code, msg, aoEnviar, local) {
  const base = baseUrl(); const link = base ? `${base}?i=${code}` : null; const texto = `${msg}\n${link || code}`;
  abrirDialogo(`<h2>${esc(tit)}</h2><p class="nota">Envie por WhatsApp ou copie. ${link ? 'O link abre o app já com os dados.' : 'Quem receber cola o código no app.'}</p>
    <textarea class="cod" rows="4" readonly>${esc(link || code)}</textarea>
    <div class="row end wrap"><button class="btn sec" data-x="f">Fechar</button>${local ? '<button class="btn sec" data-x="loc">Entregar ao modo treinador</button>' : ''}<button class="btn sec" data-x="c">Copiar</button>${navigator.share ? '<button class="btn sec" data-x="s">Compartilhar</button>' : ''}<a class="btn pri" data-x="w" href="https://wa.me/?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">WhatsApp</a></div>`, (d) => {
    const feito = () => { aoEnviar && aoEnviar(); };
    d.querySelector('[data-x=f]').onclick = fecharDialogo;
    d.querySelector('[data-x=c]').onclick = async () => { if (await copiar(texto)) feito(); };
    d.querySelector('[data-x=w]').onclick = () => feito();
    const sh = d.querySelector('[data-x=s]'); if (sh) sh.onclick = async () => { try { await navigator.share({ title: tit, text: texto }); feito(); } catch (e) {} };
    const lc = d.querySelector('[data-x=loc]'); if (lc) lc.onclick = async () => { if (await aplicarImport(await decodificar(code), 'treinador')) { feito(); fecharDialogo(); S.role = 'treinador'; save(); go('inicio'); } };
  });
}
async function importarCodigo(txt) {
  let o; try { o = await decodificar(txt); } catch (e) { toast(e.message || 'Código inválido.'); return; }
  if (o.t === 'fichas' && S.role !== 'aluno') { confirmar('Este código tem fichas para um aluno. Abrir no modo aluno?', async () => { S.role = 'aluno'; await aplicarImport(o, 'aluno'); go('inicio'); }, 'Abrir como aluno'); return; }
  if (o.t === 'registros' && S.role !== 'treinador') { confirmar('Este código tem registros para o treinador. Abrir no modo treinador?', async () => { S.role = 'treinador'; await aplicarImport(o, 'treinador'); go('inicio'); }, 'Abrir como treinador'); return; }
  await aplicarImport(o, S.role); go('inicio');
}
async function aplicarImport(o, papel) {
  if (papel === 'aluno' && o.t === 'fichas') { S.student.me = { ...(S.student.me || {}), id: o.student.id, name: S.student.me?.name || o.student.name, trainer: o.trainer || '' }; S.student.fichas = o.fichas; save(); toast(o.fichas.length === 1 ? '1 ficha recebida.' : `${o.fichas.length} fichas recebidas.`); return true; }
  if (papel === 'treinador' && o.t === 'registros') {
    let a = S.trainer.students.find((x) => x.id === o.studentId);
    if (!a) { a = { id: o.studentId || uid(), name: o.studentName || 'Aluno', level: 'iniciante', goal: '', notes: 'Criado ao receber registros.', fichas: [], sessions: [] }; S.trainer.students.push(a); }
    let novos = 0;
    for (const s of o.sessions) { const i = a.sessions.findIndex((x) => x.id === s.id); if (i >= 0) a.sessions[i] = { ...a.sessions[i], ...s, sent: true }; else { a.sessions.push({ ...s, reviewed: false }); novos++; } }
    save(); toast(novos === 1 ? `1 sessão nova de ${a.name}.` : `${novos} sessões novas de ${a.name}.`); return true;
  }
  toast('Este código não é para este modo.'); return false;
}
function baixar(nome, conteudo, tipo) {
  try { const url = URL.createObjectURL(new Blob([conteudo], { type: tipo })); const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
  catch (e) { toast('Download indisponível aqui: use Copiar.'); }
}
function exportarCsv() {
  const cab = ['aluno_id', 'aluno', 'nivel', 'sessao_id', 'exemplo', 'data', 'ficha', 'duracao_min', 'pse_sessao', 'pse_planejada', 'atraso_pse_min', 'carga_interna_ua', 'exercicio', 'grupamento', 'objetivo', 'serie', 'falha', 'reps', 'kg', 'rir', 'rep_min', 'rep_max', 'rir_min', 'rir_max', 'no_alvo', 'carga_prescrita'];
  const linhas = [cab]; const q = (v) => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  S.trainer.students.forEach((a, ai) => { for (const s of a.sessions) for (const ex of s.ex) { if (ex.kind === 'tempo') continue; ex.sets.forEach((x, i) => { if (!x.done) return;
    linhas.push([`A${ai + 1}`, a.name, a.level, s.id, s.demo ? 1 : 0, s.start, s.fichaName, s.durMin, s.pse ?? '', s.plannedPSE ?? '', s.pseLagMin ?? '', C.cargaInterna(s.pse, s.durMin) ?? '', ex.name, ex.group, ex.objective, i + 1, x.failure ? 1 : 0, x.reps, x.load, x.failure ? '' : x.rir, ex.repMin, ex.repMax, ex.rirMin, ex.rirMax, x.failure || x.rir === null ? '' : (C.noAlvo(Math.min(x.rir, 5), ex) ? 1 : 0), ex.load]); }); } });
  const csv = linhas.map((l) => l.map(q).join(',')).join('\n');
  abrirDialogo(`<h2>Exportar CSV</h2><p class="nota">${linhas.length - 1} séries, uma por linha. Para publicar, use o código A1, A2… no lugar do nome.</p><textarea class="cod" rows="6" readonly>${esc(csv)}</textarea>
    <div class="row end wrap"><button class="btn sec" data-x="f">Fechar</button><button class="btn sec" data-x="b">Baixar .csv</button><button class="btn pri" data-x="c">Copiar</button></div>`, (d) => {
    d.querySelector('[data-x=f]').onclick = fecharDialogo; d.querySelector('[data-x=c]').onclick = () => copiar(csv); d.querySelector('[data-x=b]').onclick = () => baixar(`reserva-series-${C.chaveDia(new Date())}.csv`, csv, 'text/csv');
  });
}
function gerarExemplo(a) {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const hoje = new Date();
  for (let k = 5; k >= 0; k--) {
    const f = a.fichas[k % a.fichas.length]; if (!f) return;
    const d = new Date(hoje); d.setDate(d.getDate() - k * 3); d.setHours(7, 30, 0, 0); if (d > hoje) d.setTime(hoje.getTime() - 3 * 3600e3);
    const ex = f.ex.map(snapshotEx);
    ex.forEach((e) => { if (e.kind === 'tempo') { e.done = true; return; } e.sets.forEach((x, i) => { x.done = true; x.reps = e.repMax - (rnd() < 0.2 ? 1 : 0); x.load = e.load; x.rir = x.failure ? 0 : Math.max(0, Math.min(5, Math.round(4 - (5 - k) * 0.4 - i * 0.6 + rnd()))); if (x.failure) x.reps = e.repMax + 2; }); });
    a.sessions.push({ id: uid(), demo: true, reviewed: true, fichaId: f.id, fichaName: f.name, plannedPSE: f.plannedPSE, start: d.toISOString(), end: new Date(d.getTime() + 55 * 60000).toISOString(), durMin: 50 + Math.round(rnd() * 15), pse: Math.max(3, Math.min(9, Math.round(5 + (5 - k) * 0.4 + rnd()))), pseLagMin: 25 + Math.round(rnd() * 15), notes: '', ex, sent: true });
  }
}

/* ================= NUVEM: sessão e ouvintes ================= */
let ouvintes = [];
const ouvSessoes = new Map();
function pararOuvintes() { ouvintes.forEach((f) => f()); ouvintes = []; ouvSessoes.forEach((f) => f()); ouvSessoes.clear(); }
const erroOuvinte = (e) => { console.error(e); toast(Cloud.mensagemErro(e)); };

async function carregarUsuario(user) {
  pararOuvintes();
  if (!user) { U = null; S = estadoVazio(); FASE = 'entrar'; render(); return; }
  let doc = null;
  try { doc = await Cloud.lerUsuario(user.uid); } catch (e) { erroOuvinte(e); }
  U = { uid: user.uid, email: user.email, name: doc?.name || user.displayName || '', role: doc?.role || null, trainerId: doc?.trainerId || null, studentId: doc?.studentId || null };
  S = estadoVazio(); S.role = U.role;
  if (!U.role) { FASE = 'criar'; toast('Termine o cadastro escolhendo o seu perfil.'); render(); return; }
  if (U.role === 'treinador') {
    S.trainer.name = U.name;
    ouvintes.push(Cloud.ouvirTreinador(U.uid, (t) => { if (t) { S.trainer.name = t.name || S.trainer.name; if (t.method) S.trainer.method = t.method; } agendarRender(); }, erroOuvinte));
    ouvintes.push(Cloud.ouvirAlunos(U.uid, (docs) => {
      const antes = new Map(S.trainer.students.map((a) => [a.id, a]));
      S.trainer.students = docs.sort((x, y) => String(x.createdAt || '').localeCompare(String(y.createdAt || ''))).map((d) => ({ fichas: [], ...d, sessions: antes.get(d.id)?.sessions || [] }));
      const ids = new Set(docs.map((d) => d.id));
      for (const [id, f] of ouvSessoes) if (!ids.has(id)) { f(); ouvSessoes.delete(id); }
      for (const d of docs) if (!ouvSessoes.has(d.id)) ouvSessoes.set(d.id, Cloud.ouvirSessoes(U.uid, d.id, (ss) => { const a = aluno(d.id); if (a) { a.sessions = ss; agendarRender(); } }, erroOuvinte));
      agendarRender();
    }, erroOuvinte));
  } else {
    if (!U.trainerId) { FASE = 'convite'; render(); return; }
    S.student.me = { id: U.studentId, name: U.name, trainer: '' };
    S.student.active = store.get(chaveAtivo());
    ouvintes.push(Cloud.ouvirMinhaFicha(U.trainerId, U.studentId, (d) => {
      if (!d) { toast('Sua ficha não foi encontrada. Fale com o treinador.'); return; }
      S.student.fichas = d.fichas || []; S.student.me = { id: d.id, name: U.name || d.name, trainer: d.trainerName || '' }; agendarRender();
    }, erroOuvinte));
    ouvintes.push(Cloud.ouvirSessoes(U.trainerId, U.studentId, (ss) => { S.student.sessions = ss; agendarRender(); }, erroOuvinte));
  }
  FASE = 'app'; V = { view: 'inicio', p: {} }; render();
}

/* ================= EVENTOS ================= */
app.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]'); if (nav) { go(nav.dataset.nav); return; }
  const el = e.target.closest('[data-act]');
  if (!el || (el.tagName === 'INPUT' && el.type === 'checkbox' && el.dataset.act !== 'tempoFeito')) return;
  const fn = A[el.dataset.act]; if (fn) fn(el, e);
});
app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.act === 'tempoFeito') return;
  if (t.dataset.f) { const a = aluno(V.p.aid); const f = fichaDe(a, V.p.fid); f[t.dataset.f] = t.type === 'number' ? (t.value === '' ? null : +t.value) : t.value; P.aluno(a); return; }
  if (t.dataset.e) {
    const a = aluno(V.p.aid); const f = fichaDe(a, V.p.fid); const ex = f.ex[+t.closest('[data-i]').dataset.i]; const k = t.dataset.e;
    if (!(V.p.open || []).includes(ex.id)) V.p.open = [...(V.p.open || []), ex.id];
    if (t.type === 'checkbox') ex[k] = t.checked;
    else if (['sets', 'repMin', 'repMax', 'load', 'inc', 'rest', 'rirMin', 'rirMax'].includes(k)) ex[k] = +t.value || 0;
    else ex[k] = t.value;
    if (k === 'objective') Object.assign(ex, metodoObj(t.value));
    if (k === 'kind' && t.value === 'series' && !ex.objective) Object.assign(ex, { objective: 'hipertrofia', sets: 3, load: 0, inc: 1, block: '', calib: false }, metodoObj('hipertrofia'));
    if (k === 'kind' && t.value === 'tempo' && !ex.dur) ex.dur = '10 min';
    if (ex.rirMin > ex.rirMax) ex.rirMax = ex.rirMin;
    if (ex.repMin > ex.repMax) ex.repMax = ex.repMin;
    P.aluno(a); if (['objective', 'kind', 'rirMin', 'rirMax', 'repMin', 'repMax'].includes(k)) render(); return;
  }
  if (t.dataset.s) { const { x } = serieDe(t); x[t.dataset.s] = t.value === '' ? null : +t.value; save(); return; }
  if (t.dataset.m) { const [k, c] = t.dataset.m.split('.'); S.trainer.method.obj[k][c] = +t.value; const o = S.trainer.method.obj[k]; if (o.rirMin > o.rirMax) o.rirMax = o.rirMin; P.treinador(); render(); return; }
  if (t.dataset.mg) { S.trainer.method[t.dataset.mg] = t.dataset.mg === 'cap' ? (+t.value || 10) / 100 : +t.value; P.treinador(); return; }
  if (t.dataset.cfg === 'tname') { S.trainer.name = t.value.trim(); P.treinador(); return; }
  if (t.dataset.cfg === 'sname') { S.student.me = { ...(S.student.me || {}), name: t.value.trim() }; save(); return; }
});
app.addEventListener('toggle', (e) => { const d = e.target; if (!d.classList || !d.classList.contains('ex-ed')) return; const set = new Set(V.p.open || []); d.open ? set.add(d.dataset.id) : set.delete(d.dataset.id); V.p.open = [...set]; }, true);
app.addEventListener('input', (e) => { if (e.target.dataset.actInput === 'notasTreino' && S.student.active) { S.student.active.notes = e.target.value; save(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dlg.hidden) fecharDialogo(); });

/* ================= INÍCIO ================= */
(async () => {
  let cod = null;
  try { const q = new URLSearchParams(location.search); cod = q.get('i'); const cv = q.get('convite'); if (cv) sessionStorage.setItem('reserva.convite', cv.toUpperCase()); if (cod || cv) history.replaceState(null, '', location.pathname); } catch (e) {}
  if (MODO === 'local') {
    render();
    if (cod) { if (!S.role) { try { const o = await decodificar(cod); S.role = o.t === 'fichas' ? 'aluno' : 'treinador'; save(); } catch (e) {} } await importarCodigo(cod); }
  } else {
    render();
    try {
      await Cloud.iniciar(firebaseConfig);
      let primeiro = true;
      Cloud.aoMudarUsuario(async (user) => {
        if (user && FASE === 'criar' && !primeiro) return; // cadastro em andamento: enviarForm conclui
        primeiro = false;
        await carregarUsuario(user);
        if (!user && sessionStorage.getItem('reserva.convite')) { FASE = 'criar'; render(); }
      });
    } catch (e) { console.error(e); ERRO_INI = 'Não foi possível conectar ao Firebase. Verifique a internet e a configuração.'; render(); }
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') { try { await navigator.serviceWorker.register('sw.js'); } catch (e) {} }
})();
