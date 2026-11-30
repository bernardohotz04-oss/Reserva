# Reserva

PWA de prescrição e monitoramento da musculação por **repetições em reserva (RIR)** e **percepção subjetiva de esforço (PSE)**. O treinador monta as fichas com uma faixa-alvo de RIR por exercício; o aluno registra reps, carga e RIR em cada série e a PSE da sessão; o app calcula volume-carga, carga interna (PSE × minutos), aderência ao RIR, planejado × percebido e sugere ajustes de carga que o treinador aprova.

A fundamentação científica e as equações estão no memorial do projeto.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `index.html` | Casca do app (fontes, tema, scripts) |
| `styles.css` | Sistema visual (irmão do PacePrint), claro e escuro |
| `calc.js` | Motor de cálculo: funções puras, testadas em `tests/` |
| `app.js` | Telas e regras do app (módulo ES) |
| `cloud.js` | Firebase: login por e-mail e senha, Firestore, convites |
| `firebase-config.js` | Chaves do projeto Firebase (`null` = modo local) |
| `firestore.rules` | Regras de segurança do Firestore |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA: instalação e funcionamento offline |

## Modos

- **Nuvem** (quando `firebase-config.js` está preenchido): login por e-mail e senha; o treinador convida cada aluno por código; fichas e treinos sincronizam sozinhos e funcionam sem internet (cache do Firestore).
- **Local** (quando `firebaseConfig = null`): dados só no aparelho; troca de fichas e registros por código ou link.

## Configurar o Firebase (uma vez)

1. Em [console.firebase.google.com](https://console.firebase.google.com), crie um projeto novo (ex.: `reserva-app`). O Analytics é opcional.
2. **Authentication → Método de login → E-mail/senha → Ativar.**
3. **Firestore Database → Criar banco de dados** → modo de produção → região `southamerica-east1` (São Paulo).
4. **Firestore → Regras**: cole o conteúdo de `firestore.rules` e publique.
5. **Configurações do projeto → Geral → Seus apps → Web (`</>`)**: registre o app e copie o objeto `firebaseConfig`.
6. Cole o objeto em `firebase-config.js` no lugar de `null` e faça o commit. As chaves web do Firebase não são secretas; a proteção vem das regras.
7. **Authentication → Configurações → Domínios autorizados**: adicione o domínio da Vercel (ex.: `reserva-pwa-v010.vercel.app`).

## Deploy

Site estático: na Vercel, importe este repositório (sem comando de build, diretório raiz). Cada `push` na `main` publica uma nova versão. Ao mudar arquivos, atualize o nome do cache em `sw.js` (`reserva-x.y.z`).

## Testes

```bash
node tests/calc.test.js
```
