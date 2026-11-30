/* Reserva — PWA de prescrição e monitoramento da musculação por RIR e PSE. v0.1.0 */
{
'use strict';
const VERSION = '0.1.0';
const C = window.Calc;
const KEY = 'reserva.v1';

/* ---------------- armazenamento ---------------- */
const mem = {};
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return mem[k] || null; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento: segue em memória */ } }
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = (o) => JSON.parse(JSON.stringify(o));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => (n === null || n === undefined || !isFinite(n)) ? '—' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x) => x === null || x === undefined ? '—' : `${Math.round(x * 100)}%`;
const kg = (n) => `${fmt(n, n % 1 ? 1 : 0)} kg`;
const dataCurta = (iso) => new Date(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
const descTxt = (s) => s >= 60 ? `${Math.floor(s / 60)}'${s % 60 ? String(s % 60).padStart(2, '0') + '"' : ''}` : `${s}"`;

const GRUPOS = ['Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Quadríceps', 'Posterior de coxa', 'Glúteos', 'Panturrilha', 'Core', 'Tornozelo', 'Aeróbio', 'Outro'];
const NIVEIS = { iniciante: 'Iniciante (< 1 ano)', intermediario: 'Intermediário', avancado: 'Avançado' };
const PSE_CR10 = [
  [0, 'Repouso'], [1, 'Muito, muito fácil'], [2, 'Fácil'], [3, 'Moderado'], [4, 'Um pouco difícil'],
  [5, 'Difícil'], [6, ''], [7, 'Muito difícil'], [8, ''], [9, ''], [10, 'Máximo']
];
const RIR_OPC = [0, 1, 2, 3, 4, 5];
const rirLbl = (r) => r >= 5 ? '5+' : String(r);
const CLASSE = { leve: ['Leve', 'leve'], no_alvo: ['No alvo', 'ok'], pesada: ['Pesada', 'pesada'] };
const AVISO = {
  familiarizacao: 'Aluno em familiarização: use a sugestão com cautela (Helms et al., 2016).',
  reps_altas: 'Séries acima de 12 repetições: estimativa de RIR menos precisa (Halperin et al., 2022).',
  rir_5mais: 'RIR 5+ relatado: longe da falha, estimativa imprecisa.',
  passo_minimo: 'Passo mínimo do incremento disponível.'
};

/* ---------------- metodologia padrão e semente ---------------- */
function metodoPadrao() { return { obj: clone(C.OBJETIVOS), concord: 1, cap: 0.10 }; }

function exS(name, group, objective, sets, repMin, repMax, load, inc, rest, extra = {}) {
  const o = C.OBJETIVOS[objective];
  return { id: uid(), kind: 'series', name, group, objective, sets, repMin, repMax, load, inc, rest,
    rirMin: o.rirMin, rirMax: o.rirMax, block: '', calib: false, notes: '', ...extra };
}
function exT(name, group, dur, notes = '') { return { id: uid(), kind: 'tempo', name, group, dur, notes }; }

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
    exT('Bicicleta leve pós-treino', 'Aeróbio', '10 min')
  ] };
  const fB = { id: uid(), name: 'Ficha B — Membros inferiores', plannedPSE: 6, notes: 'Grandes grupamentos das pernas, com movimentos de alta transferência para o dia a dia.', ex: [
    exT('Esteira caminhando', 'Aeróbio', '10 min', 'Obrigatório antes de qualquer exercício.'),
    exS('Dorsiflexão e flexão plantar com elástico', 'Tornozelo', 'resistencia', 3, 10, 10, 0, 1, 30, { rirMin: 2, rirMax: 4, notes: 'Sentado, perna estendida. Fortalecimento pré-treino.' }),
    exS('Agachamento livre', 'Quadríceps', 'hipertrofia', 3, 12, 12, 20, 2, 90),
    exS('Levantamento terra', 'Posterior de coxa', 'hipertrofia', 3, 12, 12, 20, 2, 90),
    exS('Flexão plantar em pé', 'Panturrilha', 'hipertrofia', 3, 12, 12, 20, 2, 90),
    exS('Abdominal', 'Core', 'resistencia', 4, 20, 20, 0, 1, 60),
    exT('Bicicleta leve pós-treino', 'Aeróbio', '10 min')
  ] };
  return { id: uid(), name: 'Oruan', level: 'iniciante', goal: 'Saúde e hipertrofia', notes: 'Fichas originais da planilha (A e B).', fichas: [fA, fB], sessions: [] };
}

function estadoInicial() {
  return { v: 1, role: null,
    trainer: { name: '', method: metodoPadrao(), students: [semente()] },
    student: { me: null, fichas: [], sessions: [], active: null } };
}

let S = store.get(KEY) || estadoInicial();
const save = () => store.set(KEY, S);

/* ---------------- codificação para troca treinador ↔ aluno ---------------- */
const b64u = (buf) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; };
async function codificar(obj) {
  const json = JSON.stringify(obj);
  try {
    if ('CompressionStream' in window) {
      const st = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return 'RSV1z.' + b64u(await new Response(st).arrayBuffer());
    }
  } catch (e) { /* cai no formato simples */ }
  return 'RSV1j.' + b64u(new TextEncoder().encode(json));
}
async function decodificar(txt) {
  const m = String(txt).match(/RSV1([zj])\.([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('Código não reconhecido.');
  const bytes = unb64u(m[2]);
  let json;
  if (m[1] === 'z') {
    const st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    json = await new Response(st).text();
  } else json = new TextDecoder().decode(bytes);
  const o = JSON.parse(json);
  if (!o || (o.t !== 'fichas' && o.t !== 'registros')) throw new Error('Conteúdo inválido.');
  return o;
}
const baseUrl = () => { try { return location.protocol.startsWith('http') && !/claude|claudeusercontent/.test(location.host) ? location.origin + location.pathname : null; } catch (e) { return null; } };

/* ---------------- estado de navegação ---------------- */
let V = { view: 'inicio', p: {} };
const app = document.getElementById('app');
const go = (view, p = {}) => { V = { view, p }; render(); window.scrollTo(0, 0); };

/* ---------------- diálogos e avisos ---------------- */
const dlg = document.getElementById('dlg');
function abrirDialogo(html, onOpen) {
  dlg.innerHTML = `<div class="dlg-card" role="dialog" aria-modal="true">${html}</div>`;
  dlg.hidden = false;
  onOpen && onOpen(dlg);
  const f = dlg.querySelector('[autofocus],button,input,textarea');
  f && f.focus();
}
function fecharDialogo() { dlg.hidden = true; dlg.innerHTML = ''; }
dlg.addEventListener('click', (e) => { if (e.target === dlg) fecharDialogo(); });
function confirmar(msg, ok, rotulo = 'Confirmar', perigo = false) {
  abrirDialogo(`<p class="dlg-msg">${esc(msg)}</p><div class="row end"><button class="btn ghost" data-x="no">Cancelar</button><button class="btn ${perigo ? 'danger' : 'primary'}" data-x="ok">${esc(rotulo)}</button></div>`, (d) => {
    d.querySelector('[data-x=no]').onclick = fecharDialogo;
    d.querySelector('[data-x=ok]').onclick = () => { fecharDialogo(); ok(); };
  });
}
let toastT;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false; clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, 2600);
}
async function copiar(txt) {
  try { await navigator.clipboard.writeText(txt); toast('Copiado.'); return true; }
  catch (e) { toast('Não foi possível copiar: selecione o texto e copie.'); return false; }
}

/* ---------------- helpers de dados ---------------- */
const aluno = (id) => S.trainer.students.find((a) => a.id === id);
const fichaDe = (a, id) => a.fichas.find((f) => f.id === id);
const sessoesOrd = (arr) => [...arr].sort((a, b) => new Date(b.start) - new Date(a.start));

function snapshotEx(ex) {
  const base = { exId: ex.id, kind: ex.kind, name: ex.name, group: ex.group, notes: ex.notes || '' };
  if (ex.kind === 'tempo') return { ...base, dur: ex.dur, done: false, sets: [] };
  return { ...base, objective: ex.objective, repMin: ex.repMin, repMax: ex.repMax, load: ex.load, inc: ex.inc, rest: ex.rest,
    rirMin: ex.rirMin, rirMax: ex.rirMax, block: ex.block || '', calib: !!ex.calib,
    sets: Array.from({ length: ex.sets }, (_, i) => ({ reps: ex.repMax, load: ex.load, rir: null, done: false, failure: !!ex.calib && i === ex.sets - 1 })) };
}

/* ---------------- componentes visuais ---------------- */
function faixaRir(ex, sets = [], grande = false) {
  /* 0..5+ com a faixa-alvo destacada e um ponto por série relatada */
  const cont = RIR_OPC.map((r) => sets.filter((s) => C.comRir(s) && Math.min(s.rir, 5) === r).length);
  return `<div class="faixa ${grande ? 'g' : ''}" aria-label="Faixa de RIR: alvo ${ex.rirMin} a ${rirLbl(ex.rirMax)}">${RIR_OPC.map((r, i) => {
    const alvo = r >= ex.rirMin && r <= ex.rirMax;
    return `<span class="fx ${alvo ? 'alvo' : ''}"><b>${rirLbl(r)}</b>${cont[i] ? `<i>${'●'.repeat(Math.min(cont[i], 6))}</i>` : ''}</span>`;
  }).join('')}</div>`;
}
const selo = (cls) => cls ? `<span class="selo ${CLASSE[cls][1]}">${CLASSE[cls][0]}</span>` : '<span class="selo nd">Sem RIR</span>';
const prescricaoTxt = (ex) => ex.kind === 'tempo' ? esc(ex.dur) :
  `${ex.sets} × ${ex.repMin === ex.repMax ? ex.repMax : `${ex.repMin}–${ex.repMax}`} rep · ${ex.load > 0 ? kg(ex.load) : 'sem carga'} · RIR ${ex.rirMin}–${rirLbl(ex.rirMax)}${ex.rest ? ` · ${descTxt(ex.rest)}` : ''}`;
const barra = (frac, cls = '') => `<span class="barra ${cls}"><span style="width:${Math.max(0, Math.min(1, frac || 0)) * 100}%"></span></span>`;

/* ================= RENDER ================= */
function render() {
  if (!S.role) return renderPapel();
  document.body.dataset.role = S.role;
  const nav = S.role === 'treinador'
    ? [['inicio', 'Alunos'], ['metodo', 'Metodologia'], ['importar', 'Receber'], ['config', 'Ajustes']]
    : [['inicio', 'Treinos'], ['historico', 'Histórico'], ['ajuda', 'Escala RIR'], ['config', 'Ajustes']];
  const fn = (S.role === 'treinador' ? VIEWS_T : VIEWS_A)[V.view] || (S.role === 'treinador' ? VIEWS_T.inicio : VIEWS_A.inicio);
  const ativoNav = { aluno: 'inicio', ficha: 'inicio', sessao: 'inicio', treino: 'inicio', sessaoA: 'historico' }[V.view] || V.view;
  app.innerHTML = `
    <header class="top"><div class="marca"><svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="12" width="4" height="8" rx="1.5"/><rect x="25" y="12" width="4" height="8" rx="1.5"/><rect x="7" y="9" width="4" height="14" rx="1.5"/><rect x="21" y="9" width="4" height="14" rx="1.5"/><rect x="11" y="15" width="10" height="2" rx="1"/></svg><span>Reserva</span><em>${S.role === 'treinador' ? 'Treinador' : 'Aluno'}</em></div>
    ${S.role === 'aluno' && S.student.active && V.view !== 'treino' ? `<button class="btn mini aviso" data-act="retomar">Treino em andamento</button>` : ''}</header>
    <main class="conteudo">${fn()}</main>
    <nav class="nav">${nav.map(([v, l]) => `<button data-nav="${v}" class="${ativoNav === v ? 'on' : ''}">${l}</button>`).join('')}</nav>`;
  if (V.view === 'treino') iniciarRelogio(); else pararRelogio();
}

function renderPapel() {
  document.body.dataset.role = '';
  app.innerHTML = `<main class="conteudo papel">
    <div class="papel-topo">
      <svg class="papel-ic" viewBox="0 0 120 60" aria-hidden="true"><rect x="6" y="22" width="10" height="16" rx="3"/><rect x="104" y="22" width="10" height="16" rx="3"/><rect x="16" y="14" width="12" height="32" rx="3"/><rect x="92" y="14" width="12" height="32" rx="3"/><rect x="28" y="28" width="64" height="4" rx="2"/></svg>
      <h1>Reserva</h1>
      <p>Prescrição e monitoramento da musculação por repetições em reserva (RIR) e percepção de esforço (PSE).</p>
    </div>
    <div class="papel-ops">
      <button class="cartao-op" data-act="papel" data-v="treinador"><b>Sou treinador</b><span>Monto as fichas, defino o alvo de esforço e acompanho se a carga está adequada.</span></button>
      <button class="cartao-op" data-act="papel" data-v="aluno"><b>Sou aluno</b><span>Recebo a ficha, registro cada série com o RIR e digo como foi o treino.</span></button>
    </div>
    <p class="nota">Versão ${VERSION} para teste de campo. Os dados ficam neste aparelho.</p></main>`;
}

/* ================= TREINADOR ================= */
const VIEWS_T = {
  inicio() {
    const al = S.trainer.students;
    return `<div class="cab"><h1>Alunos</h1><button class="btn primary" data-act="novoAluno">Novo aluno</button></div>
    ${al.length ? `<div class="lista">${al.map((a) => {
      const ss = sessoesOrd(a.sessions);
      const ult = ss[0];
      const r = ult ? C.resumoSessao(ult) : null;
      const pend = ss.filter((s) => !s.reviewed).length;
      return `<button class="item" data-act="abrirAluno" data-id="${a.id}">
        <div class="item-l"><b>${esc(a.name)}</b><span>${esc(NIVEIS[a.level] || '')} · ${a.fichas.length} ficha${a.fichas.length === 1 ? '' : 's'} · ${ss.length} sessão${ss.length === 1 ? '' : 'ões'}</span>
        <span>${ult ? `Último treino ${dataCurta(ult.start)} · aderência ${pct(r.ader)}` : 'Ainda sem registros'}</span></div>
        ${pend ? `<span class="chip aviso">${pend} nova${pend > 1 ? 's' : ''}</span>` : ''}</button>`;
    }).join('')}</div>` : '<p class="vazio">Nenhum aluno ainda.</p>'}
    <section class="bloco"><h2>Como funciona</h2><ol class="passos">
      <li>Monte as fichas com o objetivo e a faixa de RIR de cada exercício.</li>
      <li>Envie o código das fichas para o aluno (link ou WhatsApp).</li>
      <li>O aluno registra reps, carga e RIR por série e a PSE da sessão.</li>
      <li>Ele devolve o código dos registros; você vê se a carga ficou leve, no alvo ou pesada, e aprova os ajustes.</li></ol></section>`;
  },

  aluno() {
    const a = aluno(V.p.id); if (!a) return VIEWS_T.inicio();
    const tab = V.p.tab || 'fichas';
    const tabs = [['fichas', 'Fichas'], ['sessoes', 'Sessões'], ['analise', 'Análise']];
    let corpo = '';
    if (tab === 'fichas') {
      corpo = `${a.fichas.map((f) => `<div class="cartao"><div class="cab2"><div><h3>${esc(f.name)}</h3><span class="sub">${f.ex.length} itens · PSE planejada ${f.plannedPSE ?? '—'}</span></div>
          <button class="btn mini" data-act="editarFicha" data-id="${f.id}">Editar</button></div>
          <ul class="mini-ex">${f.ex.map((e) => `<li><span>${e.block ? `<i class="bl">${esc(e.block)}</i>` : ''}${esc(e.name)}</span><span class="dim">${prescricaoTxt(e)}</span></li>`).join('')}</ul></div>`).join('')}
        <div class="row wrap"><button class="btn" data-act="novaFicha">Nova ficha</button>
        <button class="btn primary" data-act="enviarFichas" ${a.fichas.length ? '' : 'disabled'}>Enviar fichas ao aluno</button>
        <button class="btn ghost" data-act="testarComoAluno">Testar como aluno neste aparelho</button></div>`;
    } else if (tab === 'sessoes') {
      const ss = sessoesOrd(a.sessions);
      corpo = ss.length ? `<div class="lista">${ss.map((s) => {
        const r = C.resumoSessao(s);
        return `<button class="item" data-act="abrirSessao" data-id="${s.id}">
          <div class="item-l"><b>${dataCurta(s.start)} · ${esc(s.fichaName)}</b>
          <span>${fmt(s.durMin)} min · PSE ${s.pse ?? 'pendente'} · ${r.ci !== null ? fmt(r.ci) + ' UA' : '— UA'} · ${fmt(r.vc)} kg</span>
          <span class="ader">Aderência ${pct(r.ader)} ${barra(r.ader)}</span></div>
          <div class="item-r">${s.demo ? '<span class="chip">exemplo</span>' : ''}${!s.reviewed ? '<span class="chip aviso">nova</span>' : ''}</div></button>`;
      }).join('')}</div>` : `<p class="vazio">Nenhuma sessão recebida. Quando o aluno enviar o código dos registros, cole em <b>Receber</b>.</p>`;
    } else corpo = analiseAluno(a);
    return `<button class="voltar" data-nav="inicio">Alunos</button>
      <div class="cab"><div><h1>${esc(a.name)}</h1><span class="sub">${esc(NIVEIS[a.level] || '')}${a.goal ? ' · ' + esc(a.goal) : ''}</span></div>
      <button class="btn mini" data-act="editarAluno">Perfil</button></div>
      <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" data-act="tab" data-v="${k}">${l}</button>`).join('')}</div>${corpo}`;
  },

  ficha() {
    const a = aluno(V.p.aid); const f = a && fichaDe(a, V.p.fid); if (!f) return VIEWS_T.inicio();
    const M = S.trainer.method.obj;
    return `<button class="voltar" data-act="voltarAluno">${esc(a.name)}</button>
    <div class="cab"><h1>Editar ficha</h1><button class="btn danger mini" data-act="apagarFicha">Apagar</button></div>
    <div class="form">
      <label>Nome da ficha<input data-f="name" value="${esc(f.name)}"></label>
      <label>PSE planejada da sessão (0–10)<input data-f="plannedPSE" type="number" min="0" max="10" step="1" inputmode="numeric" value="${f.plannedPSE ?? ''}"><small>O que você espera que o aluno sinta. Será comparada com a PSE da sessão dele.</small></label>
      <label>Observações<textarea data-f="notes" rows="2">${esc(f.notes || '')}</textarea></label>
    </div>
    <h2 class="h2s">Exercícios</h2>
    ${f.ex.map((e, i) => `<details class="cartao ex-ed" data-i="${i}" data-id="${e.id}" ${(V.p.open || []).includes(e.id) ? 'open' : ''}>
      <summary><b class="num">${i + 1}</b><span class="sum-t"><b>${e.block ? `<i class="bl">${esc(e.block)}</i>` : ''}${esc(e.name)}</b><span class="dim">${prescricaoTxt(e)}${e.calib ? ' · calibração' : ''}</span></span><span class="abrir" aria-hidden="true"></span></summary>
      <div class="cab2 ed-top"><input class="nome" data-e="name" value="${esc(e.name)}" aria-label="Nome do exercício">
        <div class="ord"><button class="btn mini" data-act="moverEx" data-d="-1" aria-label="Subir">↑</button><button class="btn mini" data-act="moverEx" data-d="1" aria-label="Descer">↓</button><button class="btn mini" data-act="dupEx" aria-label="Duplicar">⧉</button><button class="btn mini danger" data-act="apagarEx" aria-label="Apagar">✕</button></div></div>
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
      </div>
      ${e.kind === 'series' ? faixaRir(e) : ''}</details>`).join('')}
    <div class="row wrap"><button class="btn" data-act="novoEx" data-k="series">+ Exercício</button><button class="btn" data-act="novoEx" data-k="tempo">+ Item por tempo</button></div>
    <p class="nota">As alterações são salvas automaticamente. Depois de mudar, envie as fichas de novo ao aluno.</p>`;
  },

  sessao() {
    const a = aluno(V.p.aid); const s = a && a.sessions.find((x) => x.id === V.p.sid); if (!s) return VIEWS_T.inicio();
    if (!s.reviewed) { s.reviewed = true; save(); }
    const r = C.resumoSessao(s);
    const conc = S.trainer.method.concord;
    const dp = r.dPse;
    const iniciante = a.level === 'iniciante' && a.sessions.length < 6;
    return `<button class="voltar" data-act="voltarAluno" data-tab="sessoes">${esc(a.name)}</button>
    <div class="cab"><div><h1>${esc(s.fichaName)}</h1><span class="sub">${dataCurta(s.start)} · ${hora(s.start)}${s.demo ? ' · dados de exemplo' : ''}</span></div></div>
    <div class="kpis">
      <div><span>Carga interna</span><b>${r.ci !== null ? fmt(r.ci) : '—'}</b><small>UA (PSE ${s.pse ?? '—'} × ${fmt(s.durMin)} min)</small></div>
      <div><span>Volume-carga</span><b>${fmt(r.vc)}</b><small>kg</small></div>
      <div><span>Aderência ao RIR</span><b>${pct(r.ader)}</b><small>${r.seriesRir} séries com RIR</small></div>
      <div class="${dp === null ? '' : Math.abs(dp) <= conc ? 'ok' : 'alerta'}"><span>Planejado × percebido</span><b>${dp === null ? '—' : (dp > 0 ? '+' : '') + dp}</b><small>PSE ${s.pse ?? '—'} vs ${s.plannedPSE ?? '—'} planejada</small></div>
    </div>
    ${s.pse === null || s.pse === undefined ? '<p class="alerta-txt">PSE da sessão não informada: carga interna indisponível.</p>' : (s.pseLagMin !== undefined && s.pseLagMin !== null ? `<p class="nota">PSE respondida ${fmt(s.pseLagMin)} min após o fim (recomendado: cerca de 30).</p>` : '')}
    ${s.notes ? `<p class="obs">“${esc(s.notes)}”</p>` : ''}
    ${r.porEx.map(({ ex, tempo, vc, ader, desvio, classe, calib }) => {
      if (tempo) return `<div class="cartao tempo"><b>${esc(ex.name)}</b><span class="dim">${esc(ex.dur)} · ${ex.done ? 'feito' : 'não marcado'}</span></div>`;
      const sug = C.sugerirCarga(ex, ex.sets, { cap: S.trainer.method.cap, iniciante });
      const dec = (s.decisions || {})[ex.exId];
      return `<div class="cartao">
        <div class="cab2"><div><h3>${ex.block ? `<i class="bl">${esc(ex.block)}</i>` : ''}${esc(ex.name)}</h3><span class="sub">${esc(S.trainer.method.obj[ex.objective]?.label || ex.objective)} · prescrito ${ex.sets.length} × ${ex.repMin === ex.repMax ? ex.repMax : ex.repMin + '–' + ex.repMax} · ${ex.load > 0 ? kg(ex.load) : 'sem carga'} · RIR ${ex.rirMin}–${rirLbl(ex.rirMax)}</span></div>${selo(classe)}</div>
        ${faixaRir(ex, ex.sets)}
        <table class="series"><thead><tr><th>Série</th><th>Reps</th><th>kg</th><th>RIR</th></tr></thead><tbody>
        ${ex.sets.map((x, i) => `<tr class="${!x.done ? 'nf' : ''}"><td>${i + 1}${x.failure ? ' <small>falha</small>' : ''}</td><td class="n">${x.done ? x.reps : '—'}</td><td class="n">${x.done ? fmt(x.load, x.load % 1 ? 1 : 0) : '—'}</td>
          <td class="n">${x.done && x.rir !== null && !x.failure ? `<span class="rir ${C.noAlvo(Math.min(x.rir, 5), ex) ? 'ok' : x.rir > ex.rirMax ? 'leve' : 'pesada'}">${rirLbl(x.rir)}</span>` : x.failure && x.done ? '0' : '—'}</td></tr>`).join('')}
        </tbody></table>
        <div class="linha-met"><span>Aderência <b>${pct(ader)}</b></span><span>Desvio de RIR <b>${desvio === null ? '—' : (desvio > 0 ? '+' : '') + fmt(desvio, 1)}</b></span><span>Volume <b>${fmt(vc)} kg</b></span></div>
        ${calib ? `<div class="calib">Calibração: estimou RIR ${calib.estimado}, real ≈ ${calib.real} → erro <b>${calib.erro > 0 ? '+' : ''}${calib.erro}</b> ${calib.erro > 0 ? '(superestimou a reserva)' : calib.erro < 0 ? '(subestimou a reserva)' : '(exato)'}</div>` : ''}
        ${sug ? blocoSugestao(sug, ex, dec) : ''}
      </div>`;
    }).join('')}
    <div class="row wrap"><button class="btn danger ghost" data-act="apagarSessao">Apagar sessão</button></div>`;
  },

  metodo() {
    const M = S.trainer.method;
    return `<div class="cab"><h1>Metodologia</h1></div>
    <p class="lead">Faixas padrão por objetivo. Ao escolher um objetivo na ficha, estes valores são preenchidos. Ajuste ao seu método.</p>
    ${Object.entries(M.obj).map(([k, o]) => `<div class="cartao"><h3>${esc(o.label)}</h3><div class="grade">
      <label>Reps mín.<input type="number" data-m="${k}.repMin" value="${o.repMin}" inputmode="numeric"></label>
      <label>Reps máx.<input type="number" data-m="${k}.repMax" value="${o.repMax}" inputmode="numeric"></label>
      <label>RIR mín.<select data-m="${k}.rirMin">${RIR_OPC.map((r) => `<option value="${r}" ${o.rirMin === r ? 'selected' : ''}>${rirLbl(r)}</option>`).join('')}</select></label>
      <label>RIR máx.<select data-m="${k}.rirMax">${RIR_OPC.map((r) => `<option value="${r}" ${o.rirMax === r ? 'selected' : ''}>${rirLbl(r)}</option>`).join('')}</select></label>
      <label>Descanso (s)<input type="number" data-m="${k}.rest" value="${o.rest}" step="15" inputmode="numeric"></label></div>${faixaRir(o)}</div>`).join('')}
    <div class="cartao"><h3>Regras de análise</h3><div class="grade">
      <label class="l2">Concordância de PSE (± pontos)<input type="number" data-mg="concord" value="${M.concord}" min="0" max="5" step="0.5" inputmode="decimal"></label>
      <label class="l2">Limite da sugestão de carga (%)<input type="number" data-mg="cap" value="${Math.round(M.cap * 100)}" min="2" max="30" step="1" inputmode="numeric"></label></div></div>
    <button class="btn ghost" data-act="restaurarMetodo">Restaurar padrão da literatura</button>
    <p class="nota">Base: Helms et al. (2016); Zourdos et al. (2016); Robinson et al. (2024); ACSM (2026).</p>`;
  },

  importar() { return telaImportar('Receber registros do aluno', 'Cole aqui o código ou o link que o aluno enviou.'); },
  config() { return telaConfig(); }
};

function blocoSugestao(sug, ex, dec) {
  const avisos = sug.avisos.map((a) => `<li>${esc(AVISO[a] || a)}</li>`).join('');
  if (sug.tipo !== 'carga') return `<div class="sug"><b>Leitura</b><p>${esc(sug.texto)}</p>${avisos ? `<ul class="avisos">${avisos}</ul>` : ''}</div>`;
  if (sug.para === sug.de) return `<div class="sug ok"><b>Carga adequada</b><p>Manter ${kg(sug.de)}.</p></div>`;
  const varp = sug.variacao !== null ? ` (${sug.variacao > 0 ? '+' : ''}${Math.round(sug.variacao * 100)}%)` : '';
  return `<div class="sug ${sug.classe}"><b>Sugestão para a próxima sessão</b>
    <p class="sug-n">${kg(sug.de)} → <strong>${kg(sug.para)}</strong>${varp}</p>
    <small>1RM estimado ${kg(sug.e1rm)}; carga calculada para ${ex.repMax} reps com RIR ${fmt((ex.rirMin + ex.rirMax) / 2, 1)}: ${kg(sug.bruto)}.</small>
    ${avisos ? `<ul class="avisos">${avisos}</ul>` : ''}
    ${dec ? `<p class="decisao">${dec === 'aceita' ? 'Aplicada na ficha.' : 'Mantida a carga atual.'}</p>` :
      `<div class="row"><button class="btn primary mini" data-act="aplicarSug" data-ex="${ex.exId}" data-v="${sug.para}">Aplicar na ficha</button><button class="btn mini" data-act="recusarSug" data-ex="${ex.exId}">Manter</button></div>`}
  </div>`;
}

function analiseAluno(a) {
  const ss = sessoesOrd(a.sessions);
  if (!ss.length) return `<p class="vazio">Sem sessões para analisar.</p><button class="btn ghost" data-act="gerarExemplo">Gerar 3 semanas de dados de exemplo</button><p class="nota">Os exemplos ficam marcados e podem ser removidos.</p>`;
  const hoje = new Date();
  const semanas = [3, 2, 1, 0].map((k) => { const d = new Date(hoje); d.setDate(d.getDate() - 7 * k); return C.semana(a.sessions, d); });
  const maxW = Math.max(1, ...semanas.map((w) => w.total));
  const atual = semanas[3];
  const grupos = C.seriesPorGrupo(a.sessions, hoje);
  const gk = Object.entries(grupos).sort((x, y) => y[1].series - x[1].series);
  const calibs = [];
  for (const s of [...ss].reverse()) for (const ex of s.ex) { const c = ex.kind === 'series' ? C.calibracao(ex, ex.sets) : null; if (c) calibs.push({ d: s.start, n: ex.name, ...c }); }
  const ult = ss.slice(0, 8).reverse();
  return `
  <section class="bloco"><h2>Carga interna semanal</h2>
    <div class="barras">${semanas.map((w) => `<div class="bl-row"><span>${w.inicio.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</span>${barra(w.total / maxW)}<b>${fmt(w.total)} UA</b></div>`).join('')}</div>
    <div class="kpis k3"><div><span>Sessões nesta semana</span><b>${atual.sessoes}</b></div><div><span>Monotonia</span><b>${atual.monotonia === null ? '—' : fmt(atual.monotonia, 2)}</b></div><div><span>Strain</span><b>${atual.strain === null ? '—' : fmt(atual.strain)}</b></div></div>
    <p class="nota">Carga = PSE × minutos (Foster et al., 2001). Monotonia = média ÷ DP das cargas diárias da semana; strain = carga × monotonia (Foster, 1998).</p></section>
  <section class="bloco"><h2>Aderência ao RIR e planejado × percebido</h2>
    <table class="series"><thead><tr><th>Sessão</th><th>Aderência</th><th>ΔPSE</th></tr></thead><tbody>
    ${ult.map((s) => { const r = C.resumoSessao(s); return `<tr><td>${dataCurta(s.start)}<br><small>${esc(s.fichaName.split('—')[0])}</small></td><td>${barra(r.ader)} ${pct(r.ader)}</td><td class="n ${r.dPse !== null && Math.abs(r.dPse) > S.trainer.method.concord ? 'alerta-txt' : ''}">${r.dPse === null ? '—' : (r.dPse > 0 ? '+' : '') + r.dPse}</td></tr>`; }).join('')}
    </tbody></table></section>
  <section class="bloco"><h2>Séries nesta semana por grupamento</h2>
    ${gk.length ? `<div class="barras">${gk.map(([g, v]) => `<div class="bl-row"><span>${esc(g)}</span>${barra(v.series / 20, v.series >= 10 ? 'ok' : '')}<b>${v.series} <small>(${v.proximas} com RIR ≤ 3)</small></b></div>`).join('')}</div>
    <p class="nota">Referência para hipertrofia: cerca de 10 séries por grupamento por semana (ACSM, 2026). A barra cheia equivale a 20.</p>` : '<p class="vazio">Sem séries nesta semana.</p>'}</section>
  <section class="bloco"><h2>Calibração do RIR</h2>
    ${calibs.length ? `<table class="series"><thead><tr><th>Data</th><th>Exercício</th><th>Erro</th></tr></thead><tbody>${calibs.slice(-8).map((c) => `<tr><td>${dataCurta(c.d)}</td><td>${esc(c.n)}</td><td class="n">${c.erro > 0 ? '+' : ''}${c.erro}</td></tr>`).join('')}</tbody></table>
    <p class="nota">Erro positivo: o aluno disse ter mais reserva do que tinha. Marque “Calibração” em um exercício da ficha para medir.</p>` : '<p class="vazio">Nenhuma série de calibração registrada. Marque “Calibração” em um exercício para medir a acurácia do aluno (Helms et al., 2016).</p>'}</section>
  ${a.sessions.some((s) => s.demo) ? '<button class="btn ghost danger" data-act="removerExemplo">Remover dados de exemplo</button>' : ''}`;
}

/* ================= ALUNO ================= */
const VIEWS_A = {
  inicio() {
    const st = S.student;
    const pend = st.sessions.filter((s) => s.pse === null || s.pse === undefined);
    const naoEnv = st.sessions.filter((s) => !s.sent);
    if (!st.fichas.length) return `<div class="cab"><h1>Seus treinos</h1></div>
      <p class="lead">Peça ao seu treinador o código das fichas e cole abaixo.</p>${blocoImportar()}`;
    return `<div class="cab"><div><h1>${st.me?.name ? 'Olá, ' + esc(st.me.name.split(' ')[0]) : 'Seus treinos'}</h1>${st.me?.trainer ? `<span class="sub">Treinador: ${esc(st.me.trainer)}</span>` : ''}</div></div>
    ${pend.map((s) => { const min = Math.round((Date.now() - new Date(s.end).getTime()) / 60000); return `<button class="pend" data-act="responderPse" data-id="${s.id}"><b>Como foi o treino de ${dataCurta(s.start)}?</b><span>PSE da sessão pendente · terminou há ${min < 60 ? min + ' min' : Math.round(min / 60) + ' h'}${min < 25 ? ' (ideal: por volta de 30 min)' : ''}</span></button>`; }).join('')}
    ${naoEnv.length ? `<div class="cartao envio"><div><b>${naoEnv.length} treino${naoEnv.length > 1 ? 's' : ''} para enviar ao treinador</b><span class="sub">${pend.length ? 'Responda a PSE antes, se puder.' : 'Tudo pronto.'}</span></div><button class="btn primary" data-act="enviarRegistros">Enviar</button></div>` : ''}
    <div class="lista fichas">${st.fichas.map((f) => {
      const ult = sessoesOrd(st.sessions).find((s) => s.fichaId === f.id);
      return `<div class="cartao ficha-a"><div class="cab2"><div><h3>${esc(f.name)}</h3><span class="sub">${f.ex.length} itens${ult ? ' · último em ' + dataCurta(ult.start) : ''}</span></div>
        <button class="btn primary" data-act="iniciar" data-id="${f.id}" ${S.student.active ? 'disabled' : ''}>Iniciar</button></div>
        <ul class="mini-ex">${f.ex.map((e) => `<li><span>${e.block ? `<i class="bl">${esc(e.block)}</i>` : ''}${esc(e.name)}</span><span class="dim">${prescricaoTxt(e)}</span></li>`).join('')}</ul></div>`;
    }).join('')}</div>
    <details class="bloco"><summary>Recebeu fichas novas?</summary>${blocoImportar()}</details>`;
  },

  treino() {
    const s = S.student.active; if (!s) return VIEWS_A.inicio();
    return `<div class="treino-top"><div><b>${esc(s.fichaName)}</b><span class="sub" id="relogio">00:00</span></div><button class="btn primary" data-act="finalizar">Finalizar</button></div>
    <p class="dica">Em cada série: confira reps e carga, toque no RIR — quantas repetições você ainda faria — e marque a série.</p>
    ${s.ex.map((ex, i) => {
      if (ex.kind === 'tempo') return `<div class="cartao tempo ${ex.done ? 'feito' : ''}"><label class="chk"><input type="checkbox" data-act="tempoFeito" data-i="${i}" ${ex.done ? 'checked' : ''}> <b>${esc(ex.name)}</b> <span class="dim">${esc(ex.dur)}</span></label>${ex.notes ? `<small class="dim">${esc(ex.notes)}</small>` : ''}</div>`;
      const feitas = ex.sets.filter((x) => x.done).length;
      return `<div class="cartao ex-a ${feitas === ex.sets.length ? 'feito' : ''}" data-i="${i}">
        <div class="cab2"><div><h3>${ex.block ? `<i class="bl">${esc(ex.block)}</i>` : ''}${esc(ex.name)}</h3><span class="sub">${ex.sets.length} × ${ex.repMin === ex.repMax ? ex.repMax : ex.repMin + '–' + ex.repMax} · ${ex.load > 0 ? kg(ex.load) : 'sem carga'} · ${ex.rest ? 'descanso ' + descTxt(ex.rest) : 'sem descanso (conjugado)'}</span></div>
        <span class="alvo-tag">Alvo RIR ${ex.rirMin}–${rirLbl(ex.rirMax)}</span></div>
        ${ex.notes ? `<small class="dim">${esc(ex.notes)}</small>` : ''}
        ${ex.sets.map((x, j) => `<div class="serie ${x.done ? 'feita' : ''}" data-j="${j}">
          <div class="serie-l"><span class="sn">${j + 1}</span>${x.failure ? '<span class="falha">até a falha</span>' : ''}
            <label>reps<span class="step"><button data-act="passo" data-c="reps" data-d="-1" aria-label="menos repetições">−</button><input type="number" inputmode="numeric" data-s="reps" value="${x.reps ?? ''}"><button data-act="passo" data-c="reps" data-d="1" aria-label="mais repetições">+</button></span></label>
            ${ex.load > 0 || x.load > 0 ? `<label>kg<span class="step"><button data-act="passo" data-c="load" data-d="-1" aria-label="menos carga">−</button><input type="number" inputmode="decimal" step="0.5" data-s="load" value="${x.load ?? ''}"><button data-act="passo" data-c="load" data-d="1" aria-label="mais carga">+</button></span></label>` : ''}
          </div>
          ${x.failure ? '' : `<div class="rir-pick" role="radiogroup" aria-label="RIR da série ${j + 1}">${RIR_OPC.map((r) => `<button role="radio" aria-checked="${x.rir === r}" class="${x.rir === r ? 'on' : ''} ${r >= ex.rirMin && r <= ex.rirMax ? 'alvo' : ''}" data-act="rir" data-v="${r}"><b>${rirLbl(r)}</b><small>PSE ${r >= 5 ? '≤5' : 10 - r}</small></button>`).join('')}</div>`}
          <button class="btn ${x.done ? 'ok' : 'primary'} marcar" data-act="marcar">${x.done ? 'Feita ✓' : 'Marcar série'}</button>
        </div>`).join('')}
      </div>`;
    }).join('')}
    <label class="form obs-t">Observações do treino<textarea data-act-input="notasTreino" rows="2" placeholder="Dor, equipamento ocupado, troca de exercício…">${esc(s.notes || '')}</textarea></label>
    <div class="row wrap"><button class="btn primary" data-act="finalizar">Finalizar treino</button><button class="btn ghost danger" data-act="descartar">Descartar</button></div>
    <div id="descanso" class="descanso" hidden><span>Descanso</span><b id="desc-t">0:00</b><button class="btn mini" data-act="pularDesc">Pular</button></div>`;
  },

  historico() {
    const ss = sessoesOrd(S.student.sessions);
    return `<div class="cab"><h1>Histórico</h1></div>${ss.length ? `<div class="lista">${ss.map((s) => {
      const r = C.resumoSessao(s);
      return `<button class="item" data-act="abrirSessaoA" data-id="${s.id}"><div class="item-l"><b>${dataCurta(s.start)} · ${esc(s.fichaName)}</b>
        <span>${fmt(s.durMin)} min · PSE ${s.pse ?? 'pendente'} · ${r.ci !== null ? fmt(r.ci) + ' UA' : ''} · séries no alvo ${pct(r.ader)}</span></div>
        <div class="item-r">${s.sent ? '<span class="chip">enviado</span>' : '<span class="chip aviso">não enviado</span>'}</div></button>`;
    }).join('')}</div>` : '<p class="vazio">Seus treinos registrados aparecem aqui.</p>'}`;
  },

  sessaoA() {
    const s = S.student.sessions.find((x) => x.id === V.p.id); if (!s) return VIEWS_A.historico();
    const r = C.resumoSessao(s);
    return `<button class="voltar" data-nav="historico">Histórico</button><div class="cab"><div><h1>${esc(s.fichaName)}</h1><span class="sub">${dataCurta(s.start)} · ${fmt(s.durMin)} min</span></div></div>
      <div class="kpis"><div><span>PSE da sessão</span><b>${s.pse ?? '—'}</b></div><div><span>Carga interna</span><b>${r.ci !== null ? fmt(r.ci) : '—'}</b><small>UA</small></div><div><span>Volume-carga</span><b>${fmt(r.vc)}</b><small>kg</small></div><div><span>Séries no alvo</span><b>${pct(r.ader)}</b></div></div>
      ${s.pse === null || s.pse === undefined ? '<button class="btn primary" data-act="responderPse" data-id="' + s.id + '">Responder PSE</button>' : ''}
      ${r.porEx.filter((p) => !p.tempo).map(({ ex, classe }) => `<div class="cartao"><div class="cab2"><h3>${esc(ex.name)}</h3>${selo(classe)}</div>${faixaRir(ex, ex.sets)}
        <p class="dim">${ex.sets.filter((x) => x.done).map((x) => `${x.reps}${x.load > 0 ? '×' + fmt(x.load, x.load % 1 ? 1 : 0) + 'kg' : ''}${x.failure ? ' (falha)' : x.rir !== null ? ' @RIR ' + rirLbl(x.rir) : ''}`).join(' · ') || 'Sem séries'}</p></div>`).join('')}
      <div class="row wrap"><button class="btn danger ghost" data-act="apagarSessaoA">Apagar registro</button></div>`;
  },

  ajuda() {
    const linhas = [['10', '0', 'Esforço máximo: não faria mais nenhuma.'], ['9', '1', 'Faria mais 1 repetição.'], ['8', '2', 'Faria mais 2.'], ['7', '3', 'Faria mais 3.'], ['5–6', '4–6', 'Faria mais 4 a 6.'], ['3–4', '—', 'Esforço leve.'], ['1–2', '—', 'Pouco ou nenhum esforço.']];
    return `<div class="cab"><h1>Escala RIR</h1></div>
    <p class="lead">RIR é quantas repetições você ainda conseguiria fazer, com boa técnica, ao terminar a série.</p>
    <table class="series"><thead><tr><th>PSE</th><th>RIR</th><th>O que significa</th></tr></thead><tbody>${linhas.map((l) => `<tr><td class="n">${l[0]}</td><td class="n">${l[1]}</td><td>${l[2]}</td></tr>`).join('')}</tbody></table>
    <p class="nota">Escala de Zourdos et al. (2016), aplicada por Helms et al. (2016).</p>
    <section class="bloco"><h2>Dicas para acertar</h2><ul class="passos">
      <li>Responda logo ao terminar a série, antes de descansar.</li>
      <li>Pense: “se alguém me pagasse, quantas mais eu faria com técnica?”.</li>
      <li>Quanto mais perto da falha, mais fácil acertar. Longe dela, use 5+.</li>
      <li>Na série “até a falha”, vá até não conseguir completar outra com técnica: ela mede o quanto você acerta.</li></ul></section>
    <section class="bloco"><h2>PSE da sessão</h2><p>Cerca de 30 minutos depois do treino, responda: “Como foi o seu treino?”, de 0 (repouso) a 10 (máximo). Vale o treino inteiro, não a última série.</p></section>`;
  },
  config() { return telaConfig(); }
};

function blocoImportar() {
  return `<div class="form imp"><textarea id="imp-txt" rows="3" placeholder="Cole o código (começa com RSV1) ou o link"></textarea><button class="btn primary" data-act="importar">Importar</button></div>`;
}
function telaImportar(t, sub) {
  return `<div class="cab"><h1>${esc(t)}</h1></div><p class="lead">${esc(sub)}</p>${blocoImportar()}`;
}
function telaConfig() {
  const t = S.role === 'treinador';
  return `<div class="cab"><h1>Ajustes</h1></div>
  <div class="form">${t ? `<label>Seu nome (aparece para o aluno)<input data-cfg="tname" value="${esc(S.trainer.name)}"></label>` : `<label>Seu nome<input data-cfg="sname" value="${esc(S.student.me?.name || '')}"></label>`}</div>
  <section class="bloco"><h2>Dados</h2><div class="row wrap">
    ${t ? '<button class="btn" data-act="exportCsv">Exportar CSV para pesquisa</button>' : ''}
    <button class="btn" data-act="backup">Cópia de segurança</button><button class="btn" data-act="restaurar">Restaurar cópia</button></div>
    <p class="nota">Os dados ficam só neste aparelho. Faça uma cópia antes de trocar de celular.</p></section>
  <section class="bloco"><h2>Modo</h2><div class="row wrap"><button class="btn" data-act="trocarPapel">Usar como ${t ? 'aluno' : 'treinador'}</button></div>
    <p class="nota">Os dados de treinador e de aluno ficam separados; trocar não apaga nada.</p></section>
  <section class="bloco"><h2>Sobre</h2><p class="nota">Reserva ${VERSION}. Cálculos e referências no memorial científico do projeto. Ferramenta de apoio: não substitui o julgamento do profissional.</p>
  <button class="btn ghost danger" data-act="zerar">Apagar todos os dados</button></section>`;
}

/* ================= RELÓGIOS ================= */
let relT = null, descFim = 0;
function iniciarRelogio() {
  pararRelogio();
  const tick = () => {
    const s = S.student.active; const el = document.getElementById('relogio');
    if (!s || !el) return;
    el.textContent = `${mmss((Date.now() - new Date(s.start).getTime()) / 1000)} de treino`;
    const box = document.getElementById('descanso');
    if (box) {
      const rest = (descFim - Date.now()) / 1000;
      if (descFim && rest > -1) { box.hidden = false; document.getElementById('desc-t').textContent = mmss(Math.max(0, Math.ceil(rest))); }
      else box.hidden = true;
      if (descFim && rest <= 0) { descFim = 0; try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {} toast('Descanso terminado.'); }
    }
  };
  tick(); relT = setInterval(tick, 1000);
}
function pararRelogio() { if (relT) clearInterval(relT); relT = null; }

/* ================= AÇÕES ================= */
const A = {
  papel(el) { S.role = el.dataset.v; save(); go('inicio'); },
  trocarPapel() { S.role = S.role === 'treinador' ? 'aluno' : 'treinador'; save(); go('inicio'); },
  retomar() { go('treino'); },

  /* treinador */
  novoAluno() { formAluno(null); },
  editarAluno() { formAluno(aluno(V.p.id)); },
  abrirAluno(el) { go('aluno', { id: el.dataset.id, tab: 'fichas' }); },
  tab(el) { go('aluno', { ...V.p, tab: el.dataset.v }); },
  voltarAluno(el) { go('aluno', { id: V.p.aid, tab: el.dataset.tab || 'fichas' }); },
  novaFicha() {
    const a = aluno(V.p.id); const f = { id: uid(), name: `Ficha ${String.fromCharCode(65 + a.fichas.length)}`, plannedPSE: 6, notes: '', ex: [] };
    a.fichas.push(f); save(); go('ficha', { aid: a.id, fid: f.id });
  },
  editarFicha(el) { go('ficha', { aid: V.p.id, fid: el.dataset.id }); },
  apagarFicha() {
    confirmar('Apagar esta ficha? Os registros já recebidos continuam salvos.', () => {
      const a = aluno(V.p.aid); a.fichas = a.fichas.filter((f) => f.id !== V.p.fid); save(); go('aluno', { id: a.id, tab: 'fichas' });
    }, 'Apagar', true);
  },
  novoEx(el) {
    const f = fichaDe(aluno(V.p.aid), V.p.fid);
    const novo = el.dataset.k === 'tempo' ? exT('Novo item', 'Aeróbio', '10 min') : exS('Novo exercício', 'Outro', 'hipertrofia', 3, 8, 12, 10, 1, 90, metodoObj('hipertrofia'));
    f.ex.push(novo); V.p.open = [...(V.p.open || []), novo.id]; save(); render();
  },
  moverEx(el) {
    const f = fichaDe(aluno(V.p.aid), V.p.fid); const i = +el.closest('[data-i]').dataset.i; const j = i + +el.dataset.d;
    if (j < 0 || j >= f.ex.length) return; [f.ex[i], f.ex[j]] = [f.ex[j], f.ex[i]]; save(); render();
  },
  dupEx(el) { const f = fichaDe(aluno(V.p.aid), V.p.fid); const i = +el.closest('[data-i]').dataset.i; f.ex.splice(i + 1, 0, { ...clone(f.ex[i]), id: uid() }); save(); render(); },
  apagarEx(el) { const f = fichaDe(aluno(V.p.aid), V.p.fid); const i = +el.closest('[data-i]').dataset.i; confirmar(`Remover “${f.ex[i].name}”?`, () => { f.ex.splice(i, 1); save(); render(); }, 'Remover', true); },
  async enviarFichas() {
    const a = aluno(V.p.id);
    const code = await codificar({ t: 'fichas', v: 1, at: new Date().toISOString(), trainer: S.trainer.name, student: { id: a.id, name: a.name, level: a.level }, fichas: a.fichas });
    telaCodigo(`Fichas de ${a.name}`, code, `Suas fichas de treino${S.trainer.name ? ' (' + S.trainer.name + ')' : ''}. Abra o link ou cole o código no app Reserva:`);
  },
  testarComoAluno() {
    const a = aluno(V.p.id);
    S.student.me = { id: a.id, name: a.name, trainer: S.trainer.name || 'você mesmo', local: true };
    S.student.fichas = clone(a.fichas); S.role = 'aluno'; save(); toast('Fichas carregadas no modo aluno.'); go('inicio');
  },
  abrirSessao(el) { go('sessao', { aid: V.p.id, sid: el.dataset.id }); },
  aplicarSug(el) {
    const a = aluno(V.p.aid); const s = a.sessions.find((x) => x.id === V.p.sid); const exId = el.dataset.ex; const v = +el.dataset.v;
    let achou = false;
    for (const f of a.fichas) for (const e of f.ex) if (e.id === exId) { e.load = v; achou = true; }
    s.decisions = { ...(s.decisions || {}), [exId]: 'aceita' }; save(); render();
    toast(achou ? `Carga atualizada para ${kg(v)}. Envie as fichas ao aluno.` : 'Exercício não encontrado na ficha atual.');
  },
  recusarSug(el) { const a = aluno(V.p.aid); const s = a.sessions.find((x) => x.id === V.p.sid); s.decisions = { ...(s.decisions || {}), [el.dataset.ex]: 'recusada' }; save(); render(); },
  apagarSessao() { confirmar('Apagar esta sessão?', () => { const a = aluno(V.p.aid); a.sessions = a.sessions.filter((x) => x.id !== V.p.sid); save(); go('aluno', { id: a.id, tab: 'sessoes' }); }, 'Apagar', true); },
  restaurarMetodo() { confirmar('Restaurar as faixas padrão da literatura?', () => { S.trainer.method = metodoPadrao(); save(); render(); }); },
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
  passo(el) {
    const { ex, x } = serieDe(el); const c = el.dataset.c; const d = +el.dataset.d;
    const inc = c === 'load' ? (ex.inc || 1) : 1;
    x[c] = Math.max(0, C.round((+x[c] || 0) + d * inc, 2)); save(); render();
  },
  rir(el) { const { x } = serieDe(el); x.rir = +el.dataset.v; save(); render(); },
  marcar(el) {
    const { ex, x } = serieDe(el);
    if (!x.done && !x.failure && x.rir === null) { toast('Toque no RIR antes de marcar a série.'); return; }
    if (!x.done && !(x.reps > 0)) { toast('Informe as repetições.'); return; }
    x.done = !x.done;
    if (x.done && x.failure) x.rir = 0;
    if (x.done && ex.rest) descFim = Date.now() + ex.rest * 1000;
    save(); render();
  },
  pularDesc() { descFim = 0; const b = document.getElementById('descanso'); if (b) b.hidden = true; },
  descartar() { confirmar('Descartar este treino? Nada será salvo.', () => { S.student.active = null; descFim = 0; save(); go('inicio'); }, 'Descartar', true); },
  finalizar() {
    const s = S.student.active;
    const feitas = s.ex.reduce((n, e) => n + (e.kind === 'tempo' ? 0 : e.sets.filter((x) => x.done).length), 0);
    const min = Math.max(1, Math.round((Date.now() - new Date(s.start).getTime()) / 60000));
    abrirDialogo(`<h2>Finalizar treino</h2><p class="dlg-msg">${feitas} série${feitas === 1 ? '' : 's'} registrada${feitas === 1 ? '' : 's'}.</p>
      <label class="form">Duração (min)<input id="f-dur" type="number" inputmode="numeric" min="1" value="${min}"></label>
      <p class="nota">A PSE da sessão é mais fiel cerca de 30 minutos depois do treino. Você pode responder agora ou mais tarde.</p>
      <div class="row end wrap"><button class="btn ghost" data-x="no">Continuar treinando</button><button class="btn" data-x="depois">Responder depois</button><button class="btn primary" data-x="agora">Responder agora</button></div>`, (d) => {
      d.querySelector('[data-x=no]').onclick = fecharDialogo;
      const fim = (agora) => {
        s.durMin = Math.max(1, +d.querySelector('#f-dur').value || min);
        s.end = new Date().toISOString(); s.pse = null; s.sent = false;
        S.student.sessions.push(s); S.student.active = null; descFim = 0; save(); fecharDialogo(); go('inicio');
        if (agora) dialogoPse(s.id);
      };
      d.querySelector('[data-x=depois]').onclick = () => fim(false);
      d.querySelector('[data-x=agora]').onclick = () => fim(true);
    });
  },
  responderPse(el) { dialogoPse(el.dataset.id); },
  async enviarRegistros() {
    const st = S.student; const lista = st.sessions.filter((s) => !s.sent);
    const code = await codificar({ t: 'registros', v: 1, at: new Date().toISOString(), studentId: st.me?.id || null, studentName: st.me?.name || '', sessions: lista });
    telaCodigo('Registros para o treinador', code, `Meus registros de treino (${lista.length}). Cole o código no app Reserva:`, () => {
      lista.forEach((s) => { s.sent = true; }); save(); render();
    }, st.me?.local);
  },
  abrirSessaoA(el) { go('sessaoA', { id: el.dataset.id }); },
  apagarSessaoA() { confirmar('Apagar este registro do seu aparelho?', () => { S.student.sessions = S.student.sessions.filter((s) => s.id !== V.p.id); save(); go('historico'); }, 'Apagar', true); },

  /* comuns */
  async importar() {
    const t = document.getElementById('imp-txt'); if (!t || !t.value.trim()) { toast('Cole o código primeiro.'); return; }
    await importarCodigo(t.value);
  },
  backup() {
    const txt = JSON.stringify(S);
    abrirDialogo(`<h2>Cópia de segurança</h2><p class="nota">Guarde este texto (por exemplo, numa nota ou e-mail para você). Para restaurar, use “Restaurar cópia”.</p><textarea class="cod" rows="6" readonly>${esc(txt)}</textarea>
      <div class="row end wrap"><button class="btn ghost" data-x="f">Fechar</button><button class="btn" data-x="b">Baixar arquivo</button><button class="btn primary" data-x="c">Copiar</button></div>`, (d) => {
      d.querySelector('[data-x=f]').onclick = fecharDialogo;
      d.querySelector('[data-x=c]').onclick = () => copiar(txt);
      d.querySelector('[data-x=b]').onclick = () => baixar(`reserva-copia-${C.chaveDia(new Date())}.json`, txt, 'application/json');
    });
  },
  restaurar() {
    abrirDialogo(`<h2>Restaurar cópia</h2><p class="nota">Isto substitui todos os dados deste aparelho.</p><textarea id="rest-txt" class="cod" rows="6"></textarea>
      <div class="row end"><button class="btn ghost" data-x="f">Cancelar</button><button class="btn danger" data-x="r">Restaurar</button></div>`, (d) => {
      d.querySelector('[data-x=f]').onclick = fecharDialogo;
      d.querySelector('[data-x=r]').onclick = () => {
        try { const o = JSON.parse(d.querySelector('#rest-txt').value); if (!o.trainer || !o.student) throw 0; S = o; save(); fecharDialogo(); go('inicio'); toast('Cópia restaurada.'); }
        catch (e) { toast('Cópia inválida.'); }
      };
    });
  },
  zerar() { confirmar('Apagar todos os dados deste aparelho? Não dá para desfazer.', () => { S = estadoInicial(); save(); go('inicio'); }, 'Apagar tudo', true); }
};

function serieDe(el) {
  const exEl = el.closest('[data-i]'); const sEl = el.closest('[data-j]');
  const ex = S.student.active.ex[+exEl.dataset.i]; return { ex, x: ex.sets[+sEl.dataset.j] };
}
function metodoObj(k) { const o = S.trainer.method.obj[k]; return { repMin: o.repMin, repMax: o.repMax, rirMin: o.rirMin, rirMax: o.rirMax, rest: o.rest }; }

function formAluno(a) {
  const n = !a;
  abrirDialogo(`<h2>${n ? 'Novo aluno' : 'Perfil do aluno'}</h2><div class="form">
    <label>Nome<input id="fa-n" value="${esc(a?.name || '')}" autofocus></label>
    <label>Experiência<select id="fa-l">${Object.entries(NIVEIS).map(([k, l]) => `<option value="${k}" ${a?.level === k ? 'selected' : ''}>${l}</option>`).join('')}</select><small>Iniciantes recebem aviso de familiarização nas sugestões (Helms et al., 2016).</small></label>
    <label>Objetivo geral<input id="fa-g" value="${esc(a?.goal || '')}"></label>
    <label>Observações<textarea id="fa-o" rows="2">${esc(a?.notes || '')}</textarea></label></div>
    <div class="row end wrap">${!n ? '<button class="btn ghost danger" data-x="del">Apagar aluno</button>' : ''}<button class="btn ghost" data-x="no">Cancelar</button><button class="btn primary" data-x="ok">Salvar</button></div>`, (d) => {
    d.querySelector('[data-x=no]').onclick = fecharDialogo;
    const del = d.querySelector('[data-x=del]');
    if (del) del.onclick = () => { fecharDialogo(); confirmar(`Apagar ${a.name} e todos os registros?`, () => { S.trainer.students = S.trainer.students.filter((x) => x !== a); save(); go('inicio'); }, 'Apagar', true); };
    d.querySelector('[data-x=ok]').onclick = () => {
      const nome = d.querySelector('#fa-n').value.trim(); if (!nome) { toast('Informe o nome.'); return; }
      const dados = { name: nome, level: d.querySelector('#fa-l').value, goal: d.querySelector('#fa-g').value.trim(), notes: d.querySelector('#fa-o').value.trim() };
      if (n) { const novo = { id: uid(), fichas: [], sessions: [], ...dados }; S.trainer.students.push(novo); save(); fecharDialogo(); go('aluno', { id: novo.id, tab: 'fichas' }); }
      else { Object.assign(a, dados); save(); fecharDialogo(); render(); }
    };
  });
}

function dialogoPse(id) {
  const s = S.student.sessions.find((x) => x.id === id); if (!s) return;
  abrirDialogo(`<h2>Como foi o seu treino?</h2><p class="nota">Pense no treino inteiro de ${dataCurta(s.start)} (${esc(s.fichaName)}).</p>
    <div class="cr10" role="radiogroup" aria-label="PSE da sessão">${PSE_CR10.map(([v, l]) => `<button role="radio" aria-checked="false" data-v="${v}" class="n${v}"><b>${v}</b><span>${esc(l)}</span></button>`).join('')}</div>
    <div class="row end"><button class="btn ghost" data-x="no">Depois</button></div>`, (d) => {
    d.querySelector('[data-x=no]').onclick = fecharDialogo;
    d.querySelectorAll('.cr10 button').forEach((b) => { b.onclick = () => {
      s.pse = +b.dataset.v; s.pseAt = new Date().toISOString();
      s.pseLagMin = Math.round((Date.now() - new Date(s.end).getTime()) / 60000);
      save(); fecharDialogo(); render(); toast(`PSE ${s.pse} registrada.`);
    }; });
  });
}

function telaCodigo(titulo, code, msg, aoEnviar, local) {
  const base = baseUrl();
  const link = base ? `${base}?i=${code}` : null;
  const texto = `${msg}\n${link || code}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(texto)}`;
  abrirDialogo(`<h2>${esc(titulo)}</h2><p class="nota">Envie por WhatsApp ou copie. ${link ? 'O link abre o app já com os dados.' : 'Quem receber cola o código no app.'}</p>
    <textarea class="cod" rows="4" readonly>${esc(link || code)}</textarea><p class="nota">${fmt(code.length)} caracteres.</p>
    <div class="row end wrap"><button class="btn ghost" data-x="f">Fechar</button>
    ${local ? '<button class="btn" data-x="loc">Entregar ao modo treinador (mesmo aparelho)</button>' : ''}
    <button class="btn" data-x="c">Copiar</button>${navigator.share ? '<button class="btn" data-x="s">Compartilhar</button>' : ''}<a class="btn primary" data-x="w" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a></div>`, (d) => {
    const feito = () => { aoEnviar && aoEnviar(); };
    d.querySelector('[data-x=f]').onclick = fecharDialogo;
    d.querySelector('[data-x=c]').onclick = async () => { if (await copiar(texto)) feito(); };
    d.querySelector('[data-x=w]').onclick = () => { feito(); };
    const sh = d.querySelector('[data-x=s]');
    if (sh) sh.onclick = async () => { try { await navigator.share({ title: titulo, text: texto }); feito(); } catch (e) {} };
    const lc = d.querySelector('[data-x=loc]');
    if (lc) lc.onclick = async () => { const ok = await aplicarImport(await decodificar(code), 'treinador'); if (ok) { feito(); fecharDialogo(); S.role = 'treinador'; save(); go('inicio'); } };
  });
}

async function importarCodigo(txt) {
  let o;
  try { o = await decodificar(txt); } catch (e) { toast(e.message || 'Código inválido.'); return; }
  if (o.t === 'fichas' && S.role !== 'aluno') {
    confirmar('Este código tem fichas para um aluno. Abrir no modo aluno neste aparelho?', async () => { S.role = 'aluno'; await aplicarImport(o, 'aluno'); go('inicio'); }, 'Abrir como aluno');
    return;
  }
  if (o.t === 'registros' && S.role !== 'treinador') {
    confirmar('Este código tem registros de treino para o treinador. Abrir no modo treinador?', async () => { S.role = 'treinador'; await aplicarImport(o, 'treinador'); go('inicio'); }, 'Abrir como treinador');
    return;
  }
  await aplicarImport(o, S.role);
  go('inicio');
}

async function aplicarImport(o, papel) {
  if (papel === 'aluno' && o.t === 'fichas') {
    S.student.me = { ...(S.student.me || {}), id: o.student.id, name: S.student.me?.name || o.student.name, trainer: o.trainer || '' };
    S.student.fichas = o.fichas; save(); toast(`${o.fichas.length} ficha${o.fichas.length > 1 ? 's' : ''} recebida${o.fichas.length > 1 ? 's' : ''}.`); return true;
  }
  if (papel === 'treinador' && o.t === 'registros') {
    let a = S.trainer.students.find((x) => x.id === o.studentId);
    if (!a) {
      a = { id: o.studentId || uid(), name: o.studentName || 'Aluno', level: 'iniciante', goal: '', notes: 'Criado ao receber registros.', fichas: [], sessions: [] };
      S.trainer.students.push(a);
    }
    let novos = 0;
    for (const s of o.sessions) {
      if (a.sessions.some((x) => x.id === s.id)) { const i = a.sessions.findIndex((x) => x.id === s.id); a.sessions[i] = { ...a.sessions[i], ...s, sent: true }; continue; }
      a.sessions.push({ ...s, reviewed: false }); novos++;
    }
    save(); toast(`${novos} sessão${novos === 1 ? '' : 'ões'} nova${novos === 1 ? '' : 's'} de ${a.name}.`); return true;
  }
  toast('Este código não é para este modo.'); return false;
}

function baixar(nome, conteudo, tipo) {
  try {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (e) { toast('Download indisponível aqui: use Copiar.'); }
}

function exportarCsv() {
  const cab = ['aluno_id', 'aluno', 'nivel', 'sessao_id', 'exemplo', 'data', 'ficha', 'duracao_min', 'pse_sessao', 'pse_planejada', 'atraso_pse_min', 'carga_interna_ua', 'exercicio', 'grupamento', 'objetivo', 'serie', 'falha', 'reps', 'kg', 'rir', 'rep_min', 'rep_max', 'rir_min', 'rir_max', 'no_alvo', 'carga_prescrita'];
  const linhas = [cab];
  const q = (v) => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  S.trainer.students.forEach((a, ai) => {
    for (const s of a.sessions) for (const ex of s.ex) {
      if (ex.kind === 'tempo') continue;
      ex.sets.forEach((x, i) => {
        if (!x.done) return;
        linhas.push([`A${ai + 1}`, a.name, a.level, s.id, s.demo ? 1 : 0, s.start, s.fichaName, s.durMin, s.pse ?? '', s.plannedPSE ?? '', s.pseLagMin ?? '', C.cargaInterna(s.pse, s.durMin) ?? '', ex.name, ex.group, ex.objective, i + 1, x.failure ? 1 : 0, x.reps, x.load, x.failure ? '' : x.rir, ex.repMin, ex.repMax, ex.rirMin, ex.rirMax,
          x.failure || x.rir === null ? '' : (C.noAlvo(Math.min(x.rir, 5), ex) ? 1 : 0), ex.load]);
      });
    }
  });
  const csv = linhas.map((l) => l.map(q).join(',')).join('\n');
  abrirDialogo(`<h2>Exportar CSV</h2><p class="nota">${linhas.length - 1} séries. Uma linha por série, pronta para planilha ou R. Para publicar, troque o nome pelo código A1, A2…</p><textarea class="cod" rows="6" readonly>${esc(csv)}</textarea>
    <div class="row end wrap"><button class="btn ghost" data-x="f">Fechar</button><button class="btn" data-x="b">Baixar .csv</button><button class="btn primary" data-x="c">Copiar</button></div>`, (d) => {
    d.querySelector('[data-x=f]').onclick = fecharDialogo;
    d.querySelector('[data-x=c]').onclick = () => copiar(csv);
    d.querySelector('[data-x=b]').onclick = () => baixar(`reserva-series-${C.chaveDia(new Date())}.csv`, csv, 'text/csv');
  });
}

/* Dados de exemplo: 3 semanas, 2 sessões por semana, com tendência de carga leve → ajustada */
function gerarExemplo(a) {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const hoje = new Date();
  for (let k = 5; k >= 0; k--) {
    const f = a.fichas[k % a.fichas.length]; if (!f) return;
    const d = new Date(hoje); d.setDate(d.getDate() - k * 3); d.setHours(7, 30, 0, 0); if (d > hoje) d.setTime(hoje.getTime() - 3 * 3600e3);
    const ex = f.ex.map(snapshotEx);
    ex.forEach((e) => {
      if (e.kind === 'tempo') { e.done = true; return; }
      e.sets.forEach((x, i) => {
        x.done = true; x.reps = e.repMax - (rnd() < 0.2 ? 1 : 0); x.load = e.load;
        x.rir = x.failure ? 0 : Math.max(0, Math.min(5, Math.round(4 - (5 - k) * 0.4 - i * 0.6 + rnd()))); if (x.failure) x.reps = e.repMax + 2;
      });
    });
    const pse = Math.max(3, Math.min(9, Math.round(5 + (5 - k) * 0.4 + rnd())));
    a.sessions.push({ id: uid(), demo: true, reviewed: true, fichaId: f.id, fichaName: f.name, plannedPSE: f.plannedPSE, start: d.toISOString(),
      end: new Date(d.getTime() + 55 * 60000).toISOString(), durMin: 50 + Math.round(rnd() * 15), pse, pseLagMin: 25 + Math.round(rnd() * 15), notes: '', ex, sent: true });
  }
}

/* ================= EVENTOS ================= */
app.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { go(nav.dataset.nav); return; }
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT' && el.type === 'checkbox' && el.dataset.act !== 'tempoFeito') return;
  const fn = A[el.dataset.act]; if (fn) fn(el, e);
});
app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.act === 'tempoFeito') return; // tratado no clique
  if (t.dataset.f) { const f = fichaDe(aluno(V.p.aid), V.p.fid); f[t.dataset.f] = t.type === 'number' ? (t.value === '' ? null : +t.value) : t.value; save(); return; }
  if (t.dataset.e) {
    const f = fichaDe(aluno(V.p.aid), V.p.fid); const ex = f.ex[+t.closest('[data-i]').dataset.i]; const k = t.dataset.e;
    if (!(V.p.open || []).includes(ex.id)) V.p.open = [...(V.p.open || []), ex.id];
    if (t.type === 'checkbox') ex[k] = t.checked;
    else if (['sets', 'repMin', 'repMax', 'load', 'inc', 'rest', 'rirMin', 'rirMax'].includes(k)) ex[k] = +t.value || 0;
    else ex[k] = t.value;
    if (k === 'objective') Object.assign(ex, metodoObj(t.value));
    if (k === 'kind' && t.value === 'series' && !ex.objective) Object.assign(ex, { objective: 'hipertrofia', sets: 3, load: 0, inc: 1, block: '', calib: false }, metodoObj('hipertrofia'));
    if (k === 'kind' && t.value === 'tempo' && !ex.dur) ex.dur = '10 min';
    if (ex.rirMin > ex.rirMax) ex.rirMax = ex.rirMin;
    if (ex.repMin > ex.repMax) ex.repMax = ex.repMin;
    save(); if (['objective', 'kind', 'rirMin', 'rirMax', 'repMin', 'repMax'].includes(k)) render(); return;
  }
  if (t.dataset.s) { const { x } = serieDe(t); x[t.dataset.s] = t.value === '' ? null : +t.value; save(); return; }
  if (t.dataset.m) { const [k, c] = t.dataset.m.split('.'); S.trainer.method.obj[k][c] = +t.value; const o = S.trainer.method.obj[k]; if (o.rirMin > o.rirMax) o.rirMax = o.rirMin; save(); render(); return; }
  if (t.dataset.mg) { S.trainer.method[t.dataset.mg] = t.dataset.mg === 'cap' ? (+t.value || 10) / 100 : +t.value; save(); return; }
  if (t.dataset.cfg === 'tname') { S.trainer.name = t.value.trim(); save(); return; }
  if (t.dataset.cfg === 'sname') { S.student.me = { ...(S.student.me || {}), name: t.value.trim() }; save(); return; }
});
app.addEventListener('toggle', (e) => {
  const d = e.target; if (!d.classList || !d.classList.contains('ex-ed')) return;
  const set = new Set(V.p.open || []); d.open ? set.add(d.dataset.id) : set.delete(d.dataset.id); V.p.open = [...set];
}, true);
app.addEventListener('input', (e) => { if (e.target.dataset.actInput === 'notasTreino' && S.student.active) { S.student.active.notes = e.target.value; save(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dlg.hidden) fecharDialogo(); });

/* ================= INÍCIO ================= */
(async () => {
  let cod = null;
  try { const q = new URLSearchParams(location.search); cod = q.get('i'); } catch (e) {}
  render();
  if (cod) {
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    if (!S.role) { try { const o = await decodificar(cod); S.role = o.t === 'fichas' ? 'aluno' : 'treinador'; save(); } catch (e) {} }
    await importarCodigo(cod);
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    try { await navigator.serviceWorker.register('sw.js'); } catch (e) { /* sem service worker neste ambiente */ }
  }
})();
}
