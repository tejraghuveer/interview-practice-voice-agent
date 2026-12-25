const fs = require('node:fs');
for (const name of ['gsap','lenis']) {
  fs.copyFileSync('node_modules/'+name+'/dist/'+name+'.min.js','static/'+name+'.min.js');
}
