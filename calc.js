/* Reserva — motor de cálculo (funções puras, testáveis fora do navegador).
   Cada função corresponde a uma equação ou regra descrita no memorial científico (seção 3). */
(function (root) {
  'use strict';

  const RIR_CAP = 5; // "5+" é registrado como 5

  const OBJETIVOS = {
    forca:          { label: 'Força',                repMin: 1,  repMax: 6,  rirMin: 1, rirMax: 3, rest: 180 },
    hipertrofia:    { label: 'Hipertrofia',          repMin: 6,  repMax: 12, rirMin: 1, rirMax: 3, rest: 120 },
    resistencia:    { label: 'Resistência muscular', repMin: 12, repMax: 25, rirMin: 0, rirMax: 2, rest: 60 },
    potencia:       { label: 'Potência',             repMin: 1,  repMax: 5,  rirMin: 4, rirMax: 5, rest: 180 },
    familiarizacao: { label: 'Familiarização',       repMin: 8,  repMax: 15, rirMin: 3, rirMax: 4, rest: 90 }
  };

  const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
  const round = (x, d = 0) => { const p = 10 ** d; return Math.round(x * p) / p; };
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const median = (a) => {
    if (!a.length) return null;
    const b = [...a].sort((x, y) => x - y), m = Math.floor(b.length / 2);
    return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
  };
  const sdSample = (a) => {
    if (a.length < 2) return null;
    const m = mean(a);
    return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
  };

  /* Série válida = marcada como feita e com repetições > 0 */
  const valida = (s) => !!s && s.done && num(s.reps) !== null && s.reps > 0;
  /* Série que entra na análise de RIR: válida, com RIR, e não é a série até a falha da calibração */
  const comRir = (s) => valida(s) && num(s.rir) !== null && !s.failure;

  /* Eq. 1 — Volume-carga (kg) = Σ reps × kg */
  function volumeCarga(sets) {
    return sets.filter(valida).reduce((a, s) => a + s.reps * (num(s.load) || 0), 0);
  }

  /* Eq. 2 — Carga interna da sessão (UA) = PSE × duração (min) — Foster et al. (2001) */
  function cargaInterna(pse, minutos) {
    if (num(pse) === null || !num(minutos)) return null;
    return pse * minutos;
  }

  const noAlvo = (rir, ex) => rir >= ex.rirMin && rir <= ex.rirMax;

  /* Eq. 3 — Aderência ao alvo de RIR (0–1) */
  function aderencia(sets, ex) {
    const v = sets.filter(comRir);
    if (!v.length) return null;
    return v.filter((s) => noAlvo(Math.min(s.rir, RIR_CAP), ex)).length / v.length;
  }

  /* Desvio médio de RIR em relação ao ponto médio do alvo (+ = leve, − = pesada) */
  function desvioRir(sets, ex) {
    const v = sets.filter(comRir);
    if (!v.length) return null;
    const mid = (ex.rirMin + ex.rirMax) / 2;
    return mean(v.map((s) => Math.min(s.rir, RIR_CAP) - mid));
  }

  /* Eq. 4 — 1RM estimado (Epley com RIR): carga × (1 + (reps + RIR)/30) */
  function e1rm(load, reps, rir) {
    return load * (1 + (reps + Math.min(rir, RIR_CAP)) / 30);
  }

  /* Regra 1 — classificação do exercício na sessão: 'leve' | 'no_alvo' | 'pesada' | null */
  function classificar(ex, sets) {
    const v = sets.filter(comRir);
    if (!v.length) return null;
    const m = mean(v.map((s) => Math.min(s.rir, RIR_CAP)));
    if (ex.objective === 'potencia') return v.some((s) => s.rir < 4) ? 'pesada' : 'no_alvo';
    const repsAbaixo = v.some((s) => s.reps < ex.repMin);
    if (repsAbaixo || m < ex.rirMin) return 'pesada';
    if (m > ex.rirMax) return 'leve';
    return 'no_alvo';
  }

  /* Regras 2 e 3 — sugestão de carga para a próxima sessão (o treinador aprova).
     ctx: { cap (fração, ex. 0.10), iniciante (bool) } */
  function sugerirCarga(ex, sets, ctx = {}) {
    const cap = num(ctx.cap) !== null ? ctx.cap : 0.10;
    const cls = classificar(ex, sets);
    const avisos = [];
    if (ex.kind === 'tempo' || cls === null) return null;
    const v = sets.filter(comRir);
    if (ctx.iniciante || ex.objective === 'familiarizacao') avisos.push('familiarizacao');
    if (v.some((s) => s.reps > 12)) avisos.push('reps_altas');
    if (v.some((s) => s.rir >= RIR_CAP)) avisos.push('rir_5mais');

    if (ex.objective === 'potencia') {
      return { tipo: 'potencia', classe: cls, avisos,
        texto: cls === 'pesada' ? 'Perto demais da falha para potência: reduza a carga ou as repetições.' : 'Dentro do teto de esforço para potência.' };
    }
    if (!(num(ex.load) > 0)) {
      return { tipo: 'corporal', classe: cls, avisos,
        texto: cls === 'leve' ? 'Leve para o alvo: aumente repetições, resistência do elástico ou a variação do exercício.'
             : cls === 'pesada' ? 'Pesado para o alvo: reduza repetições ou use uma variação mais fácil.'
             : 'No alvo: manter.' };
    }
    const atual = ex.load;
    if (cls === 'no_alvo') return { tipo: 'carga', classe: cls, de: atual, para: atual, avisos, e1rm: null };

    const comCarga = v.filter((s) => num(s.load) > 0);
    if (!comCarga.length) return null;
    const est = median(comCarga.map((s) => e1rm(s.load, s.reps, s.rir)));
    const rAlvo = ex.repMax;
    const rirAlvo = (ex.rirMin + ex.rirMax) / 2;
    const bruto = est / (1 + (rAlvo + rirAlvo) / 30);
    const lim = Math.min(Math.max(bruto, atual * (1 - cap)), atual * (1 + cap));
    const inc = num(ex.inc) > 0 ? ex.inc : 1;
    let para = round(Math.round(lim / inc) * inc, 2);
    let passoMinimo = false;
    if (cls === 'leve' && para <= atual) { para = round(atual + inc, 2); passoMinimo = true; }
    if (cls === 'pesada' && para >= atual) { para = round(Math.max(atual - inc, 0), 2); passoMinimo = true; }
    if (passoMinimo) avisos.push('passo_minimo');
    return { tipo: 'carga', classe: cls, de: atual, para, bruto: round(bruto, 1), e1rm: round(est, 1),
      variacao: atual ? (para - atual) / atual : null, avisos };
  }

  /* Seção 3.6 — erro de calibração E = RIR estimado (penúltima) − (reps falha − reps penúltima) */
  function calibracao(ex, sets) {
    if (!ex.calib) return null;
    const feitas = sets.filter(valida);
    if (feitas.length < 2) return null;
    const ult = feitas[feitas.length - 1], pen = feitas[feitas.length - 2];
    if (!ult.failure || num(pen.rir) === null) return null;
    const real = Math.max(ult.reps - pen.reps, 0);
    return { estimado: pen.rir, real, erro: pen.rir - real };
  }

  /* Concordância planejado × percebido */
  function deltaPse(planejada, percebida) {
    if (num(planejada) === null || num(percebida) === null) return null;
    return percebida - planejada;
  }

  /* Semana (segunda a domingo) que contém a data */
  function inicioSemana(d) {
    const x = new Date(d); x.setHours(0, 0, 0, 0);
    const dia = (x.getDay() + 6) % 7; x.setDate(x.getDate() - dia); return x;
  }
  const chaveDia = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

  /* Foster (1998) — carga semanal, monotonia (média/DP diário, 7 dias com zeros) e strain */
  function semana(sessoes, inicio) {
    const ini = inicioSemana(inicio);
    const dias = Array.from({ length: 7 }, (_, i) => { const d = new Date(ini); d.setDate(d.getDate() + i); return chaveDia(d); });
    const cargas = dias.map(() => 0);
    let comPse = 0, n = 0;
    for (const s of sessoes) {
      const i = dias.indexOf(chaveDia(s.start));
      if (i < 0) continue;
      n++;
      const ci = cargaInterna(s.pse, s.durMin);
      if (ci !== null) { cargas[i] += ci; comPse++; }
    }
    const total = cargas.reduce((a, b) => a + b, 0);
    const dp = sdSample(cargas);
    const mono = dp ? mean(cargas) / dp : null;
    return { inicio: ini, dias, cargas, total, monotonia: mono, strain: mono !== null ? total * mono : null, sessoes: n, comPse };
  }

  /* Séries diretas por grupamento na semana (exercícios por série) */
  function seriesPorGrupo(sessoes, inicio) {
    const ini = inicioSemana(inicio).getTime(), fim = ini + 7 * 864e5;
    const out = {};
    for (const s of sessoes) {
      const t = new Date(s.start).getTime();
      if (t < ini || t >= fim) continue;
      for (const ex of s.ex) {
        if (ex.kind === 'tempo') continue;
        const g = ex.group || 'Outro';
        const feitas = ex.sets.filter(valida);
        if (!out[g]) out[g] = { series: 0, proximas: 0 };
        out[g].series += feitas.length;
        out[g].proximas += feitas.filter((x) => num(x.rir) !== null && x.rir <= 3).length;
      }
    }
    return out;
  }

  /* Resumo de uma sessão inteira */
  function resumoSessao(s) {
    let vc = 0, tot = 0, alvo = 0;
    const porEx = s.ex.map((ex) => {
      if (ex.kind === 'tempo') return { ex, tempo: true };
      const vcx = volumeCarga(ex.sets);
      vc += vcx;
      const v = ex.sets.filter(comRir);
      tot += v.length;
      alvo += v.filter((x) => noAlvo(Math.min(x.rir, RIR_CAP), ex)).length;
      return { ex, vc: vcx, ader: aderencia(ex.sets, ex), desvio: desvioRir(ex.sets, ex), classe: classificar(ex, ex.sets), calib: calibracao(ex, ex.sets) };
    });
    return {
      vc, ci: cargaInterna(s.pse, s.durMin), ader: tot ? alvo / tot : null,
      seriesRir: tot, dPse: deltaPse(s.plannedPSE, s.pse), porEx
    };
  }

  const api = { RIR_CAP, OBJETIVOS, round, mean, median, sdSample, valida, comRir, volumeCarga, cargaInterna, noAlvo,
    aderencia, desvioRir, e1rm, classificar, sugerirCarga, calibracao, deltaPse, inicioSemana, chaveDia, semana,
    seriesPorGrupo, resumoSessao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof window !== 'undefined' ? window : globalThis);
