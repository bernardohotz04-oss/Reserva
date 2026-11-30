/* Reserva — camada de nuvem (Firebase Auth + Cloud Firestore).
   Estrutura no Firestore:
     users/{uid}                                  papel, nome, e-mail; aluno guarda trainerId e studentId
     trainers/{uid}                               nome e metodologia do treinador
     trainers/{uid}/students/{sid}                perfil, fichas, convite e uid do aluno vinculado
     trainers/{uid}/students/{sid}/sessions/{id}  sessões registradas pelo aluno
     invites/{codigo}                             código de convite → treinador e aluno
   As regras de acesso estão em firestore.rules. */
const V = '12.15.0';
const URL_SDK = `https://www.gstatic.com/firebasejs/${V}`;

let F = null;      // funções do SDK
let app, auth, db;

export async function iniciar(config) {
  const [a, au, fs] = await Promise.all([
    import(`${URL_SDK}/firebase-app.js`),
    import(`${URL_SDK}/firebase-auth.js`),
    import(`${URL_SDK}/firebase-firestore.js`)
  ]);
  F = { ...a, ...au, ...fs };
  app = F.initializeApp(config);
  try {
    auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence] });
  } catch (e) { auth = F.getAuth(app); }
  auth.languageCode = 'pt';
  try {
    db = F.initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() })
    });
  } catch (e) {
    db = F.initializeFirestore(app, { ignoreUndefinedProperties: true });
  }
  return true;
}

/* ---------- autenticação ---------- */
export const aoMudarUsuario = (cb) => F.onAuthStateChanged(auth, cb);
export const usuarioAtual = () => auth?.currentUser || null;
export async function entrar(email, senha) { return F.signInWithEmailAndPassword(auth, email, senha); }
export async function criarConta(nome, email, senha) {
  const c = await F.createUserWithEmailAndPassword(auth, email, senha);
  try { await F.updateProfile(c.user, { displayName: nome }); } catch (e) {}
  return c.user;
}
export const recuperarSenha = (email) => F.sendPasswordResetEmail(auth, email);
export const sair = () => F.signOut(auth);

export function mensagemErro(e) {
  const c = e?.code || '';
  const m = {
    'auth/invalid-email': 'E-mail inválido.',
    'auth/missing-password': 'Informe a senha.',
    'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
    'auth/email-already-in-use': 'Já existe uma conta com este e-mail. Entre com ela.',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
    'auth/network-request-failed': 'Sem conexão. Verifique a internet.',
    'permission-denied': 'Sem permissão para esta ação.',
    'not-found': 'Não encontrado.',
    'unavailable': 'Servidor indisponível no momento. Os dados serão enviados quando a conexão voltar.'
  };
  return m[c] || (e?.message ? `Erro: ${e.message}` : 'Algo deu errado.');
}

/* ---------- documentos ---------- */
const d = (...p) => F.doc(db, ...p);
const col = (...p) => F.collection(db, ...p);
const agora = () => new Date().toISOString();
const limpo = (o) => JSON.parse(JSON.stringify(o)); // remove undefined e funções

export async function lerUsuario(uid) {
  const s = await F.getDoc(d('users', uid));
  return s.exists() ? s.data() : null;
}
export async function criarUsuario(uid, dados) {
  await F.setDoc(d('users', uid), { ...dados, createdAt: agora() }, { merge: true });
}
export async function criarTreinador(uid, nome, method) {
  await F.setDoc(d('trainers', uid), { name: nome, method, createdAt: agora() }, { merge: true });
}

/* ---------- treinador ---------- */
export function ouvirTreinador(uid, cb, erro) {
  return F.onSnapshot(d('trainers', uid), { includeMetadataChanges: false }, (s) => cb(s.exists() ? s.data() : null, s.metadata), erro);
}
export function ouvirAlunos(uid, cb, erro) {
  return F.onSnapshot(col('trainers', uid, 'students'), (q) => cb(q.docs.map((x) => ({ id: x.id, ...x.data() })), q.metadata), erro);
}
export function ouvirSessoes(tid, sid, cb, erro) {
  return F.onSnapshot(col('trainers', tid, 'students', sid, 'sessions'), (q) => cb(q.docs.map((x) => ({ id: x.id, ...x.data() })), q.metadata), erro);
}
export const salvarTreinador = (uid, dados) => F.setDoc(d('trainers', uid), limpo(dados), { merge: true });

/* Aluno: grava o perfil e as fichas. Sessões ficam na subcoleção; os campos do vínculo
   (uid, convite) nunca são regravados aqui, para não desfazer um vínculo feito pelo aluno. */
const CAMPOS_VINCULO = ['sessions', 'id', 'uid', 'claimCode', 'linkedAt', 'studentEmail', 'inviteCode'];
export function salvarAluno(tid, a) {
  const dados = {}; for (const [k, v] of Object.entries(a)) if (!CAMPOS_VINCULO.includes(k)) dados[k] = v;
  return F.setDoc(d('trainers', tid, 'students', a.id), limpo({ ...dados, updatedAt: agora() }), { merge: true });
}
export function criarAluno(tid, a) {
  const dados = {}; for (const [k, v] of Object.entries(a)) if (!CAMPOS_VINCULO.includes(k)) dados[k] = v;
  return F.setDoc(d('trainers', tid, 'students', a.id), limpo({ ...dados, uid: null, inviteCode: null, createdAt: agora(), updatedAt: agora() }));
}
export async function apagarAluno(tid, a) {
  const q = await F.getDocs(col('trainers', tid, 'students', a.id, 'sessions'));
  const lote = F.writeBatch(db);
  q.docs.forEach((x) => lote.delete(x.ref));
  if (a.inviteCode) lote.delete(d('invites', a.inviteCode));
  lote.delete(d('trainers', tid, 'students', a.id));
  await lote.commit();
}
export async function criarConvite(tid, a, nomeTreinador, desvincular = false) {
  const codigo = gerarCodigo();
  const lote = F.writeBatch(db);
  if (a.inviteCode) lote.delete(d('invites', a.inviteCode));
  lote.set(d('invites', codigo), { trainerId: tid, studentId: a.id, studentName: a.name, trainerName: nomeTreinador || '', createdAt: agora() });
  const campos = { inviteCode: codigo };
  if (desvincular) Object.assign(campos, { uid: null, claimCode: null, linkedAt: null, studentEmail: null });
  lote.set(d('trainers', tid, 'students', a.id), campos, { merge: true });
  await lote.commit();
  return codigo;
}
export const atualizarSessaoTreinador = (tid, sid, sessao, campos) =>
  F.updateDoc(d('trainers', tid, 'students', sid, 'sessions', sessao.id), limpo(campos));
export const apagarSessao = (tid, sid, sessao) => F.deleteDoc(d('trainers', tid, 'students', sid, 'sessions', sessao.id));

/* ---------- aluno ---------- */
export async function usarConvite(uid, email, nome, codigo) {
  codigo = String(codigo || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const inv = await F.getDoc(d('invites', codigo));
  if (!inv.exists()) throw Object.assign(new Error('Convite não encontrado. Confira o código com o seu treinador.'), { code: 'convite' });
  const { trainerId, studentId } = inv.data();
  try {
    await F.updateDoc(d('trainers', trainerId, 'students', studentId), { uid, claimCode: codigo, linkedAt: agora(), studentEmail: email || '' });
  } catch (e) {
    throw Object.assign(new Error('Este convite já foi usado por outra conta. Peça um novo ao seu treinador.'), { code: 'convite' });
  }
  await F.setDoc(d('users', uid), { role: 'aluno', name: nome || '', email: email || '', trainerId, studentId, linkedAt: agora() }, { merge: true });
  return { trainerId, studentId };
}
export function ouvirMinhaFicha(tid, sid, cb, erro) {
  return F.onSnapshot(d('trainers', tid, 'students', sid), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null, s.metadata), erro);
}
export const salvarMinhaSessao = (tid, sid, uid, sessao) =>
  F.setDoc(d('trainers', tid, 'students', sid, 'sessions', sessao.id), limpo({ ...sessao, authorUid: uid, reviewed: false, decisions: {} }));
export const atualizarMinhaSessao = (tid, sid, sessao, campos) =>
  F.updateDoc(d('trainers', tid, 'students', sid, 'sessions', sessao.id), limpo(campos));

function gerarCodigo() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O e 1/I
  const r = new Uint32Array(8); crypto.getRandomValues(r);
  return Array.from(r, (x) => A[x % A.length]).join('');
}
