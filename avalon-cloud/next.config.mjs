export default {poweredByHeader:false,distDir:'build',experimental:{cpus:1}, async headers(){return [{source:'/(.*)',headers:[
  {key:'X-Content-Type-Options',value:'nosniff'},
  {key:'Referrer-Policy',value:'same-origin'},
  {key:'X-Frame-Options',value:'DENY'},
]}];}};
