import http from 'node:http';
const fault = process.env.FAULT;
const notes = ['Water the plants', 'Call Sam'], done = ['Old news'];
const esc = s => fault === 'no escaping' ? s : s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const page = (list, form) => `<ul>${list.map(n => `<li>${esc(n)}</li>`).join('')}</ul>${form ? '<form method="post" action="/new"></form>' : ''}`;
http.createServer((req, res) => {
  let body = '';
  req.on('data', d => { body += d; });
  req.on('end', () => {
    const value = new URLSearchParams(body).get('text');
    if (req.method === 'POST' && req.url === '/new') notes.push(value);
    if (req.method === 'POST' && req.url === '/away') {
      const i = notes.indexOf(value);
      if (i >= 0) { notes.splice(i, 1); if (fault !== 'loses what is put away') done.push(value); }
    }
    res.setHeader('content-type', 'text/html');
    res.end(req.url === '/done' ? page(done) : page(notes, true));
  });
}).listen(Number(process.env.PORT), '127.0.0.1', function () { console.log(this.address().port); });
