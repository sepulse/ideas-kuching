(() => {
 const hero=document.querySelector('.hero');
 const photo=hero.querySelector('img.panorama');
 const canvas=document.createElement('canvas');
 const c=canvas.getContext('2d');
 if(!c || !window.IntersectionObserver) return;
 const english=document.documentElement.lang.startsWith('en');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let paused=reduced.matches, visible=false, frame, time=0, last=0;
 const scene=document.createElement('div');
 scene.className='panorama scene';
 photo.before(scene);
 canvas.className='panorama';
 canvas.setAttribute('aria-hidden','true');
 scene.append(photo,canvas);
 const control=document.createElement('button');
 control.className='sunset-control';
 control.type='button';
 hero.append(control);
 const {sin,cos,PI}=Math;
 let seed=47;
 const rand=()=> (seed=seed*16807%2147483647)/2147483647;
 const glints=Array.from({length:440},()=>{
   const d=rand();
   return {x:rand()<.6?810+(rand()+rand()-1)*(155+d*180):470+rand()*730,
     y:299+d*172,phase:rand()*6.28,speed:1.6+rand()*2.1,w:(3+rand()*14)*(.42+d),d};
 });
 // Stage coordinates use the original illustration's proportions.
 let scaleX,scaleY;
 const plate=document.createElement('canvas');
 const base=plate.getContext('2d');
 // Leave the original sampan untouched. Clip only the animated river highlights.
 const river=new Path2D('M390 297H1200V472H390Z M776 325L812 304H968L1019 337L1024 359L1086 362L1030 412L841 398L789 381Z');
 // Sample nearby sky behind the flock.
 function patch(x,y,w,h,sx,sy){
   const tile=document.createElement('canvas');
   tile.width=w*2;tile.height=h*2;
   const g=tile.getContext('2d');
   g.scale(2,2);
   g.drawImage(photo,sx*scaleX,sy*scaleY,w*scaleX,h*scaleY,0,0,w,h);
   g.globalCompositeOperation='destination-in';
   for(const [dx,dy] of [[w,0],[0,h]]){
     const a=g.createLinearGradient(0,0,dx,dy);
     a.addColorStop(0,'transparent');a.addColorStop(.2,'black');a.addColorStop(.8,'black');a.addColorStop(1,'transparent');
     g.fillStyle=a;g.fillRect(0,0,w,h);
   }
   base.drawImage(tile,x,y,w,h);
 }
 function prepare(){
   canvas.width=plate.width=photo.naturalWidth;
   canvas.height=plate.height=photo.naturalHeight;
   const sx=canvas.width/1200,sy=canvas.height/472;
   scaleX=sx;scaleY=sy;
   base.scale(sx,sy);c.scale(sx,sy);
   base.drawImage(photo,0,0,1200,472);
   patch(745,84,32,25,742,60);
   patch(769,96,27,21,796,94);
   patch(719,110,29,29,692,112);
   patch(749,126,19,18,765,131);
   patch(755,112,24,18,775,110);
 }
 function flight(t){
   const k=t%26;
   if(k>19)return;
   const x=708+9*k, y=105+29*sin(k*.156)+4*sin(.75*k);
   for(let i=0;i<5;i++){
     const u=t*(10+i*.6)+i*1.8;
     const flap=sin(u)*(.55+.45*cos(t*1.7+i));
     const span=6+2*cos(i*2);
     c.save();
     c.translate(x+[0,24,-22,-42,8][i]+4*sin(.63*t+i),y+[0,10,14,24,29][i]+2*sin(.85*t+i));
     c.rotate(-.25+.2*sin(t*.64+i));
     c.globalAlpha=.91*Math.min(1,(19-k)/3,k/2);
     c.fillStyle='#162e24';
     c.beginPath();
     c.moveTo(-span,-2-flap*5);
     c.quadraticCurveTo(-3,-3-flap*2,0,0);
     c.quadraticCurveTo(3,-3-flap*2,span,-2-flap*5);
     c.quadraticCurveTo(4,-1-flap*2,1,1);
     c.lineTo(-2,2);c.lineTo(-1,.5);
     c.quadraticCurveTo(-4,-1-flap*2,-span,-2-flap*5);
     c.fill();c.restore();
   }
 }
 function clouds(t){
   c.save();
   c.clip(new Path2D('M422 6H848L866 47L900 64L862 141L735 162L622 145L421 147Z'));
   for(let i=0;i<2;i++){
     const dx=sin(t*(i?.092:.068))*(i?35:56);


     const band=cloudBands[i];
     c.globalAlpha=.85;
     c.drawImage(band,460+dx,i*52-10,440,132);
   }
   c.restore();
 }

 const cloudBands=[];
 function prepareClouds(){
   for(let i=0;i<2;i++){
     const band=document.createElement('canvas');
     band.width=880;band.height=264;
     const b=band.getContext('2d');b.scale(2,2);
     b.drawImage(plate,-460,10-i*52,1200,472);
     b.globalCompositeOperation='destination-in';
     b.translate(220,66);b.scale(1,.28);
     const mask=b.createRadialGradient(0,0,40,0,0,213);
     mask.addColorStop(0,'white');mask.addColorStop(1,'transparent');
     b.fillStyle=mask;b.fillRect(-220,-240,440,480);
     cloudBands.push(band);
   }
 }
 function paint(t){
   if(!cloudBands.length){prepare();prepareClouds()}
   // Keep the original river and boat on the still photograph below the canvas.
   c.clearRect(0,0,1200,472);
   c.drawImage(plate,0,0,plate.width,plate.height/2,0,0,1200,236);
   clouds(t);
   c.save();c.globalCompositeOperation='screen';
   const sun=c.createRadialGradient(811,145,15,811,145,138);
   sun.addColorStop(0,'#ffde88');sun.addColorStop(.35,'#ffad41a0');sun.addColorStop(1,'#ff9c2400');
   c.globalAlpha=.33+.18*sin(t*.85);c.fillStyle=sun;c.fillRect(670,4,282,282);
   c.clip(river,'evenodd');
   c.fillStyle='#ffdc82';
   for(const g of glints){
     const a=t*g.speed+g.phase, shine=(.5+.5*sin(a))**4;
     c.globalAlpha=shine*(.14+.68*Math.exp(-Math.abs(g.x-810)/145));
     c.beginPath();c.ellipse(g.x+sin(a*.6)*(4+8*g.d),g.y+cos(a)*(.4+g.d),g.w*(.48+shine),.42+g.d*.68,sin(g.phase)*.045,0,PI*2);c.fill();
   }
   c.restore();c.clearRect(818,319,151,63);flight(t+3);
   photo.style.transform=canvas.style.transform='scale('+(1+.036*(.5-.5*cos(t*.32)))+')';
 }
 function parallax(){
   const y=Math.max(0,-hero.getBoundingClientRect().top);
   scene.style.transform=paused?'': 'translateY('+Math.min(y*.14,scene.clientHeight*.13)+'px)';
 }
 function tick(now){
   if(now-last>=1000/60-1){
     if(last)time+=Math.min(80,now-last)/1000;
     last=now;paint(time);
   }
   frame=requestAnimationFrame(tick);
 }
 function update(){
   cancelAnimationFrame(frame);last=0;
   control.classList.toggle('play',paused);
   control.title=paused?(english?'Play animation':'Mainkan animasi'):(english?'Pause animation':'Jeda animasi');
   control.setAttribute('aria-label',control.title);
   if(!paused&&visible&&!document.hidden)frame=requestAnimationFrame(tick);
   parallax();
 }
 control.onclick=()=>{paused=!paused;update()};
 reduced.onchange=()=>{paused=reduced.matches;update()};
 document.addEventListener('visibilitychange',update);
 window.addEventListener('scroll',()=>{if(visible&&!paused)parallax()},{passive:true});
 window.addEventListener('resize',parallax);
 photo.decode().then(()=>{

   if(!paused)paint(0);
   new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update()}).observe(hero);
   update();
 }).catch(()=>{control.remove();canvas.remove()});
})();
