import http from 'node:http';
const target='127.0.0.1', port=9998;
const s=http.createServer((req,res)=>{
 if(!req.url.startsWith('/auth/v1/')){res.writeHead(404).end();return}
 const upstream=http.request({hostname:target,port,method:req.method,path:req.url.slice('/auth/v1'.length),headers:{...req.headers,host:target+':'+port}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)});
 upstream.on('error',()=>res.writeHead(502).end());req.pipe(upstream);
});
s.listen(9997,'127.0.0.1',()=>console.log('ISOLATED_AUTH_GATEWAY_READY'));
