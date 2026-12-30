// The command of Work's own that serves a web page that needs no server, on PORT (canon/app/work/verifying.md).
import { plainServer } from './made.js'
plainServer(process.cwd(), process.argv[2] ?? 'index.html').listen(Number(process.env.PORT), '127.0.0.1')
