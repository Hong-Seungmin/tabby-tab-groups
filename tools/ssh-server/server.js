// PoC용 로컬 SSH 서버 (127.0.0.1:2222). 접속·인증 시도를 events.log에 시각과 함께 기록한다.
// user* 계정: 비밀번호 'poc' 필요 / auto* 계정: 인증 없이 통과 (인증정보가 저장된 상황 재현)
const fs = require('fs'), path = require('path')
const { Server, utils } = require('ssh2')
// 호스트 키는 저장소에 넣지 않는다. 없으면 처음 실행할 때 만든다 (.gitignore 대상)
const KEY = path.join(__dirname, 'hostkey')
if (!fs.existsSync(KEY)) fs.writeFileSync(KEY, utils.generateKeyPairSync('ed25519').private)
const LOG = path.join(__dirname, 'events.log')
const log = (ev, d = {}) => { const line = JSON.stringify({ t: Date.now(), ev, ...d }); console.log(line); fs.appendFileSync(LOG, line + '\n') }
let n = 0
new Server({ hostKeys: [fs.readFileSync(KEY)] }, client => {
  const id = ++n
  log('tcp-connect', { id })
  client.on('authentication', ctx => {
    log('auth-attempt', { id, user: ctx.username, method: ctx.method })
    if (ctx.username.startsWith('auto')) return ctx.accept()
    if (ctx.method === 'password' && ctx.password === 'poc') return ctx.accept()
    if (ctx.method === 'keyboard-interactive') {
      return ctx.prompt([{ prompt: 'Password: ', echo: false }], answers => answers[0] === 'poc' ? ctx.accept() : ctx.reject())
    }
    ctx.reject(['password', 'keyboard-interactive'])
  }).on('ready', () => {
    log('auth-ok', { id })
    client.on('session', accept => {
      const session = accept()
      session.on('pty', a => a && a())
      session.on('window-change', a => a && a())
      session.on('env', a => a && a())
      session.on('shell', accept => {
        const ch = accept()
        ch.write(`poc ssh session #${id}\r\n$ `)
        ch.on('data', d => ch.write(d.toString().replace(/\r/g, '\r\n$ ')))
      })
    })
  }).on('close', () => log('close', { id })).on('error', e => log('error', { id, msg: e.message }))
}).listen(2222, '127.0.0.1', () => log('listening', { port: 2222 }))
