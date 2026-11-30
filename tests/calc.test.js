const C = require('../calc.js');
const assert = require('assert');
const ex = { kind:'series', objective:'hipertrofia', repMin:12, repMax:12, rirMin:1, rirMax:3, load:9, inc:1 };
const S = (reps,load,rir,extra={}) => ({done:true,reps,load,rir,...extra});
// leve: 12 reps @9kg RIR 5
let sets=[S(12,9,5),S(12,9,5),S(12,9,4)];
assert.strictEqual(C.volumeCarga(sets), 324); // = planilha (3x12x9)
assert.strictEqual(C.classificar(ex,sets),'leve');
let sug=C.sugerirCarga(ex,sets,{cap:0.10});
console.log('leve', sug);
assert.ok(sug.para>9 && sug.para<=10);
// pesada: reps 10 @ RIR 0
sets=[S(12,9,1),S(10,9,0),S(9,9,0)];
assert.strictEqual(C.classificar(ex,sets),'pesada');
console.log('pesada', C.sugerirCarga(ex,sets,{}));
// no alvo
sets=[S(12,9,2),S(12,9,2),S(12,9,1)];
assert.strictEqual(C.classificar(ex,sets),'no_alvo');
assert.strictEqual(C.aderencia(sets,ex),1);
assert.strictEqual(C.sugerirCarga(ex,sets).para,9);
// big machine: remada 50 kg, inc 5, leve
const ex2={...ex,load:50,inc:5};
console.log('remada', C.sugerirCarga(ex2,[S(12,50,5),S(12,50,5),S(12,50,5)]));
// calibração
const ex3={...ex,calib:true};
console.log('calib', C.calibracao(ex3,[S(12,9,3),S(12,9,2),S(15,9,0,{failure:true})])); // est 2, real 3 => -1
assert.strictEqual(C.cargaInterna(7,60),420);
// semana
const now=new Date('2026-11-30T10:00:00');
const sess=[{start:'2026-11-30T10:00:00',pse:7,durMin:60,ex:[]},{start:'2026-12-02T10:00:00',pse:6,durMin:50,ex:[]},{start:'2026-12-05T10:00:00',pse:8,durMin:70,ex:[]}];
const w=C.semana(sess,now); console.log('semana', w.total, w.monotonia&&w.monotonia.toFixed(2), w.strain&&w.strain.toFixed(0), w.dias[0]);
assert.strictEqual(w.total,420+300+560);
// potencia
const exp={...ex,objective:'potencia',rirMin:4,rirMax:5,repMin:1,repMax:5};
console.log('pot', C.sugerirCarga(exp,[S(3,60,2)]));
console.log('OK');
