// A scriptable SMTP server for tests. It is test infrastructure, not part of the exercise.
import net from 'node:net';

export async function startFakeSmtp(options = {}) {
  const {
    greeting = '220 fake.local ESMTP ready',
    ehlo = ['fake.local at your service', 'SIZE 100000', 'AUTH PLAIN LOGIN', '8BITMIME'],
    ehloReply = null, // overrides the whole EHLO reply, e.g. '502 not implemented'
    credentials = null, // { user, pass } -> AUTH must succeed
    mailReply = '250 OK',
    rcptReplies = {}, // address -> reply line
    dataReply = '354 go ahead',
    finalReply = '250 OK queued as ABC123',
    silent = false, // never send the greeting
    dropOn = null, // close the connection when this command verb arrives
    chunked = false, // write replies one byte at a time
  } = options;

  const state = { commands: [], messages: [], connections: 0, sockets: new Set() };

  const server = net.createServer((socket) => {
    state.connections++;
    state.sockets.add(socket);
    socket.on('close', () => state.sockets.delete(socket));
    socket.on('error', () => {});
    socket.setEncoding('utf8');
    const write = (text) => {
      if (socket.destroyed) return;
      if (chunked) for (const ch of text) socket.write(ch);
      else socket.write(text);
    };
    const reply = (line) => write(`${line}\r\n`);
    let buffer = '';
    let mode = 'command';
    let session = { from: null, rcpts: [] };
    let data = '';

    if (!silent) reply(greeting);

    socket.on('data', (chunk) => {
      buffer += chunk;
      for (;;) {
        if (mode === 'data') {
          const end = buffer.indexOf('\r\n.\r\n');
          if (end === -1) {
            if (buffer === '.\r\n') { buffer = ''; data = ''; finishData(); }
            return;
          }
          data = buffer.slice(0, end + 2);
          buffer = buffer.slice(end + 5);
          finishData();
          continue;
        }
        const nl = buffer.indexOf('\r\n');
        if (nl === -1) return;
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 2);
        handle(line);
        if (socket.destroyed) return;
      }
    });

    function finishData() {
      const unstuffed = data.replace(/(^|\r\n)\.\./g, '$1.');
      state.messages.push({ from: session.from, to: [...session.rcpts], data: unstuffed, raw: data });
      mode = 'command';
      session = { from: null, rcpts: [] };
      reply(finalReply);
    }

    function handle(line) {
      state.commands.push(line);
      const verb = line.split(/[ :]/)[0].toUpperCase();
      if (dropOn && verb === dropOn) { socket.destroy(); return; }
      switch (verb) {
        case 'EHLO':
          if (ehloReply) return reply(ehloReply);
          ehlo.forEach((text, i) => reply(`250${i === ehlo.length - 1 ? ' ' : '-'}${text}`));
          return;
        case 'HELO': return reply('250 fake.local');
        case 'AUTH': {
          const [, mech, initial] = line.split(' ');
          if (mech !== 'PLAIN' || !initial) return reply('504 unsupported mechanism');
          const [, user, pass] = Buffer.from(initial, 'base64').toString().split('\0');
          if (credentials && (user !== credentials.user || pass !== credentials.pass)) return reply('535 5.7.8 Authentication credentials invalid');
          return reply('235 2.7.0 Authentication successful');
        }
        case 'MAIL': {
          const m = /^MAIL FROM:<([^>]*)>/i.exec(line);
          if (!m) return reply('501 syntax error');
          const r = typeof mailReply === 'function' ? mailReply(m[1]) : mailReply;
          if (r.startsWith('250')) session.from = m[1];
          return reply(r);
        }
        case 'RCPT': {
          const m = /^RCPT TO:<([^>]*)>/i.exec(line);
          if (!m) return reply('501 syntax error');
          if (!session.from) return reply('503 need MAIL first');
          const r = rcptReplies[m[1]] ?? '250 OK';
          if (r.startsWith('250') || r.startsWith('251')) session.rcpts.push(m[1]);
          return reply(r);
        }
        case 'DATA':
          if (!session.from || session.rcpts.length === 0) return reply('503 need RCPT first');
          reply(dataReply);
          if (dataReply.startsWith('354')) { mode = 'data'; data = ''; }
          return;
        case 'RSET': session = { from: null, rcpts: [] }; return reply('250 OK');
        case 'NOOP': return reply('250 OK');
        case 'QUIT': reply('221 bye'); socket.end(); return;
        default: return reply('500 command not recognized');
      }
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: server.address().port,
    state,
    commands: state.commands,
    messages: state.messages,
    close() {
      for (const s of state.sockets) s.destroy();
      server.close();
    },
  };
}
