// what is printed or applied on the dial, as masks (white = there): 4096 px for the square -1.3..1.3
const {chromium}=require('playwright'),fs=require('fs');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:2048,height:2048},deviceScaleFactor:2});
const logo=fs.readFileSync('logo.svg','utf8').replace(/<defs>.*?<\/defs>/,'').replace(/url\(#g\)/g,'#fff');const u=2048/2.6,C=1024;
const t=(n,r1,r2,w,skip)=>Array.from({length:n},(_,i)=>skip&&i%skip==0?'':`<path d="M0 ${-r1*u}V${-r2*u}" transform="translate(${C} ${C}) rotate(${i*360/n})" stroke="#fff" stroke-width="${w}"/>`).join('');
const shot=async(f,h)=>{await p.setContent(`<body style="margin:0;background:#000;position:relative">${h}`);await p.screenshot({path:f})};
for(const [f,z,y] of [['logo.png',.9,.73],['logo2.png',.8,.69]]){const W=u*z;await shot(f,logo.replace('<svg',`<svg style="position:absolute;width:${W}px;left:${C-W/2}px;top:${C-y*u}px"`))}
await shot('track.png',`<svg width="2048" height="2048" viewBox="0 0 2048 2048">${t(240,1.2,1.225,1.3)}${t(60,1.185,1.235,4)}</svg>`);
await b.close()})()
