/* TaperWrap studio: flat templates, 3D preview, listing mockups, exports. Runs fully in the browser. */
(function(){
"use strict";
var TW=window.TW||{};
var PRESETS=TW.presets||{};
var $=function(id){return document.getElementById(id);};
var PI=Math.PI;
var BLEED_C="#2b6cb0",SEAM_C="#d9480f";
var reduceMotion=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;

var st={preset:TW.preset||"custom",unit:"in",meas:"circ",shape:"straight",top:9.25,bot:9.25,h:8.2,bleed:0.1,overlap:0.25,
  mug:false,mugD:0,mugH:0,fit:"stretch",place:"wrap",dtW:3,dtTop:1,dtX:0,dpi:300,mirror:false,guides:true,page:"exact",expGuides:false,
  src:null,srcName:"",copies:"1",cut:null,cutW:3,cutTop:1.5,cutX:0,recipe:null,sampleKind:"waves",view:TW.view||"flat",bg:0,layout:"single",fmt:"square"};

function applyPreset(key){
  var p=PRESETS[key];if(!p)return;
  st.preset=key;st.shape=p.shape;st.top=p.top;st.bot=p.bot;st.h=p.h;
  st.overlap=p.ov!==undefined?p.ov:0.25;
  st.mug=!!p.mug;st.mugD=p.D||0;st.mugH=p.H||0;
}
if(PRESETS[st.preset])applyPreset(st.preset);
else if(TW.start){for(var k in TW.start)st[k]=TW.start[k];}
if(TW.place)st.place=TW.place;
if(TW.dtW)st.dtW=TW.dtW;

var PREF_KEYS=["unit","meas","bleed","fit","dpi","mirror","guides","page","copies","expGuides","bg","layout","fmt"];
try{var saved=JSON.parse(localStorage.getItem("tw-prefs")||"null");if(saved){PREF_KEYS.forEach(function(k){if(saved[k]!==undefined)st[k]=saved[k];});}}catch(e){}
function savePrefs(){try{var o={};PREF_KEYS.forEach(function(k){o[k]=st[k];});localStorage.setItem("tw-prefs",JSON.stringify(o));}catch(e){}}

/* ---------- units ---------- */
function uf(){return st.unit==="mm"?25.4:1;}
function fmt(inches,dp){var v=inches*uf();return (st.unit==="mm"?v.toFixed(dp===undefined?1:dp):v.toFixed(dp===undefined?2:dp))+" "+st.unit;}
function fnum(inches){var v=inches*uf();return st.unit==="mm"?v.toFixed(1):v.toFixed(2);}
function diamMode(){return st.meas==="diam"&&!st.mug;}
// circumference fields may be shown as diameters
function toField(circIn){var v=circIn*uf();if(diamMode())v/=PI;return st.unit==="mm"?Math.round(v*10)/10:Math.round(v*1000)/1000;}
function fromField(id,isCirc){var v=parseFloat($(id).value);if(!isFinite(v))return NaN;v/=uf();if(isCirc&&diamMode())v*=PI;return v;}
function setField(id,inches,isCirc){var v=inches*uf();if(isCirc&&diamMode())v/=PI;$(id).value=st.unit==="mm"?Math.round(v*10)/10:Math.round(v*1000)/1000;}

/* ---------- geometry ---------- */
function geom(s){
  if(!(s.top>0)||!(s.h>0))return {error:"Enter a circumference and print height above zero."};
  var H=s.h,b=s.bleed,ov=s.overlap;
  if(s.shape==="tapered"&&!(s.bot>0))return {error:"Enter the bottom measurement."};
  if(s.shape==="straight"||Math.abs(s.top-s.bot)<0.02){
    var C=s.shape==="straight"?s.top:(s.top+s.bot)/2;
    return {type:"rect",C:C,W:C+ov,H:H+2*b,b:b,ov:ov,h:H,Hs:H,Ctop:C,Cbot:C};
  }
  var flip=s.bot>s.top;
  var Dbig=Math.max(s.top,s.bot)/PI,Dsm=Math.min(s.top,s.bot)/PI;
  var sl=Math.sqrt(H*H+Math.pow((Dbig-Dsm)/2,2));
  var Rin=sl*Dsm/(Dbig-Dsm),Rout=Rin+sl;
  var th0=PI*Dbig/Rout;
  var th=th0+ov/((Rin+Rout)/2);
  var Ro=Rout+b,Ri=Math.max(0,Rin-b),half=th/2;
  if(half>=PI*0.98)return {error:"That taper is too steep to unroll. Check your measurements."};
  var xMax=half>=PI/2?Ro:Ro*Math.sin(half);
  var yBot=Math.min(Ri*Math.cos(half),Ro*Math.cos(half));
  return {type:"arc",W:2*xMax,H:Ro-yBot,cx:xMax,cy:Ro,Ro:Ro,Ri:Ri,Rin:Rin,Rout:Rout,th:th,th0:th0,half:half,flip:flip,b:b,ov:ov,h:H,Hs:sl,Ctop:s.top,Cbot:s.bot};
}
function decalDims(S){return {w:st.dtW,h:st.dtW*S.height/S.width};}

/* ---------- artwork sampling (shared by flat template, 3D and mockups) ---------- */
function cropRect(g,S){
  var cw=S.width,ch=S.height,x0=0,y0=0;
  if(st.fit==="cover"){
    var ta=g.type==="rect"?g.C/g.H:(g.th0*(g.Ri+g.Ro)/2)/(g.Ro-g.Ri);
    var sa=S.width/S.height;
    if(sa>ta){cw=S.height*ta;x0=(S.width-cw)/2;}else{ch=S.width/ta;y0=(S.height-ch)/2;}
  }
  return {x0:x0,y0:y0,cw:cw,ch:ch};
}
// returns f(u,v,out)->bool. u across the wrap 0..1, v down the template 0..1 (bleed included, 0 = top of cup)
function makeSampler(g,S){
  var cr=cropRect(g,S),sw=S.width,sh=S.height,sd=S.data;
  var decal=st.place==="decal",dd=decalDims(S),b=g.b,tot=g.Hs+2*b,Hs=g.Hs;
  return function(u,v,o){
    var sx,sy;
    if(decal){
      var s=v*tot-b,fr=s/Hs;if(fr<0)fr=0;else if(fr>1)fr=1;
      var C=g.Ctop+(g.Cbot-g.Ctop)*fr;
      var xs=(u-0.5)*C-st.dtX,ix=(xs+dd.w/2)/dd.w,iy=(s-st.dtTop)/dd.h;
      if(ix<0||ix>1||iy<0||iy>1)return false;
      sx=ix*(sw-1);sy=iy*(sh-1);
    }else{
      sx=cr.x0+u*cr.cw-0.5;sy=cr.y0+v*cr.ch-0.5;
      if(sx<0)sx=0;else if(sx>sw-1)sx=sw-1;
      if(sy<0)sy=0;else if(sy>sh-1)sy=sh-1;
    }
    var x0=sx|0,y0=sy|0,x1=x0+1<sw?x0+1:x0,y1=y0+1<sh?y0+1:y0,fx=sx-x0,fy=sy-y0;
    var i00=(y0*sw+x0)*4,i10=(y0*sw+x1)*4,i01=(y1*sw+x0)*4,i11=(y1*sw+x1)*4;
    for(var c=0;c<4;c++){
      var t=sd[i00+c]+(sd[i10+c]-sd[i00+c])*fx,bt=sd[i01+c]+(sd[i11+c]-sd[i01+c])*fx;
      o[c]=t+(bt-t)*fy;
    }
    return o[3]>2;
  };
}

/* ---------- sample designs ---------- */
function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function makeSample(kind,aspect){
  var w=1600,h=Math.max(360,Math.round(w/aspect));
  var c=document.createElement("canvas");c.width=w;c.height=h;
  var x=c.getContext("2d"),R=rng(11+kind.length*17),u=h/1000;
  function wrapDraw(px,r,fn){fn(px);if(px-r<0)fn(px+w);if(px+r>w)fn(px-w);}
  if(kind==="waves"){
    var g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,"#2a1a5e");g.addColorStop(0.45,"#e0446a");g.addColorStop(0.8,"#ffb35c");g.addColorStop(1,"#ffe3a3");
    x.fillStyle=g;x.fillRect(0,0,w,h);
    var sg=x.createRadialGradient(w/2,h*0.52,0,w/2,h*0.52,h*0.3);sg.addColorStop(0,"#fff4c9");sg.addColorStop(0.55,"#ffd27a");sg.addColorStop(1,"rgba(255,210,122,0)");
    x.fillStyle=sg;x.fillRect(0,0,w,h);
    x.fillStyle="#fff1c4";x.beginPath();x.arc(w/2,h*0.52,h*0.12,0,2*PI);x.fill();
    var cols=["#f26a5b","#c23b6a","#7a2a78","#3b2a73","#16355c","#0f766e"];
    for(var i=0;i<cols.length;i++){
      var base=h*(0.55+i*0.085),amp=h*(0.035+i*0.006),k=2+i,ph=R()*6.28;
      x.fillStyle=cols[i];x.beginPath();x.moveTo(0,h);
      for(var px=0;px<=w;px+=8){x.lineTo(px,base+amp*Math.sin(2*PI*k*px/w+ph)+amp*0.4*Math.sin(2*PI*(k*2+1)*px/w));}
      x.lineTo(w,h);x.closePath();x.fill();
    }
  }else if(kind==="flowers"){
    var bg=x.createLinearGradient(0,0,0,h);bg.addColorStop(0,"#0e4a41");bg.addColorStop(1,"#082d28");x.fillStyle=bg;x.fillRect(0,0,w,h);
    var pal=["#ff6b6b","#ffd166","#f78fb3","#fff1d6","#ff9f1c","#c77dff"];
    for(var n=0;n<150;n++){
      var cx=R()*w,cy=R()*h,r=(26+R()*70)*u,pc=pal[(R()*pal.length)|0],np=6+((R()*4)|0),rot=R()*6.28;
      (function(cx,cy,r,pc,np,rot){wrapDraw(cx,r*1.6,function(px){
        x.save();x.translate(px,cy);x.rotate(rot);x.fillStyle=pc;
        for(var j=0;j<np;j++){x.save();x.rotate(j*2*PI/np);x.beginPath();x.ellipse(r*0.62,0,r*0.62,r*0.26,0,0,2*PI);x.fill();x.restore();}
        x.fillStyle="#3a1f12";x.beginPath();x.arc(0,0,r*0.22,0,2*PI);x.fill();x.restore();});})(cx,cy,r,pc,np,rot);
    }
  }else{
    x.fillStyle="#f3efe6";x.fillRect(0,0,w,h);
    var cp=["#0f766e","#f59e0b","#e76f51","#264653","#f4a6b8","#2a9d8f","#e9c46a"];
    for(var q=0;q<230;q++){
      var qx=R()*w,qy=R()*h,qr=(14+R()*52)*u,col=cp[(R()*cp.length)|0],pts=5+((R()*3)|0),pp=[];
      for(var a=0;a<pts;a++){var ang=a*2*PI/pts+R()*0.5,rr=qr*(0.6+R()*0.6);pp.push([Math.cos(ang)*rr,Math.sin(ang)*rr]);}
      (function(qx,qy,qr,col,pp){wrapDraw(qx,qr*1.3,function(px){x.fillStyle=col;x.beginPath();x.moveTo(px+pp[0][0],qy+pp[0][1]);for(var j=1;j<pp.length;j++)x.lineTo(px+pp[j][0],qy+pp[j][1]);x.closePath();x.fill();});})(qx,qy,qr,col,pp);
    }
  }
  return x.getImageData(0,0,w,h);
}
var sampleCache={};
function sampleFor(g){
  var aspect=g.error?1.2:((g.Ctop+g.Cbot)/2)/(g.Hs+2*g.b);
  var key=st.sampleKind+":"+Math.round(aspect*8);
  if(!sampleCache[key])sampleCache[key]=makeSample(st.sampleKind,aspect);
  return sampleCache[key];
}
function artFor(g){return st.src?{S:st.src,sample:false}:{S:sampleFor(g),sample:true};}

/* ---------- flat template drawing ---------- */
function flipT(ctx,g,Hp){if(g.type==="arc"&&g.flip){ctx.translate(0,Hp);ctx.scale(1,-1);}}
function shapePath(ctx,g,k){
  ctx.beginPath();
  if(g.type==="rect"){ctx.rect(0,0,g.W*k,g.H*k);return;}
  var a0=-PI/2-g.half,a1=-PI/2+g.half;
  ctx.arc(g.cx*k,g.cy*k,g.Ro*k,a0,a1,false);
  ctx.arc(g.cx*k,g.cy*k,g.Ri*k,a1,a0,true);
  ctx.closePath();
}
function paintArt(ctx,g,dpi,Wp,Hp,S){
  var smp=makeSampler(g,S),out=ctx.getImageData(0,0,Wp,Hp),od=out.data,o=[0,0,0,0];
  var Ht=Hp/dpi,isArc=g.type==="arc";
  var Ri2=isArc?g.Ri*g.Ri:0,Ro2=isArc?g.Ro*g.Ro:0,span=isArc?g.Ro-g.Ri:1;
  for(var py=0;py<Hp;py++){
    var yc=(py+0.5)/dpi;
    if(isArc&&g.flip)yc=Ht-yc;
    var y=isArc?g.cy-yc:0;
    for(var px=0;px<Wp;px++){
      var u,v;
      if(isArc){
        var x=(px+0.5)/dpi-g.cx,r2=x*x+y*y;
        if(r2<Ri2||r2>Ro2)continue;
        var phi=Math.atan2(x,y);
        if(phi<-g.half||phi>g.half)continue;
        var r=Math.sqrt(r2);
        u=((phi+g.half)/g.th0)%1;
        v=g.flip?(r-g.Ri)/span:(g.Ro-r)/span;
      }else{
        u=(((px+0.5)/dpi)/g.C)%1;
        v=yc/Ht;
      }
      if(!smp(u,v,o))continue;
      var i=(py*Wp+px)*4;od[i]=o[0];od[i+1]=o[1];od[i+2]=o[2];od[i+3]=o[3];
    }
  }
  ctx.putImageData(out,0,0);
}
function drawGuides(ctx,g,k,Hp,lw,halo){
  ctx.save();flipT(ctx,g,Hp);ctx.lineCap="butt";
  var a0=-PI/2-g.half,a1=-PI/2+g.half;
  function bleedPaths(){
    ctx.beginPath();
    if(g.type==="rect"){ctx.moveTo(0,g.b*k);ctx.lineTo(g.W*k,g.b*k);ctx.moveTo(0,(g.H-g.b)*k);ctx.lineTo(g.W*k,(g.H-g.b)*k);}
    else{ctx.arc(g.cx*k,g.cy*k,g.Rout*k,a0,a1);ctx.moveTo((g.cx+g.Rin*Math.sin(a0+PI/2))*k,(g.cy-g.Rin*Math.cos(a0+PI/2))*k);ctx.arc(g.cx*k,g.cy*k,g.Rin*k,a0,a1);}
  }
  function seamPath(){
    ctx.beginPath();
    if(g.type==="rect"){ctx.moveTo(g.C*k,0);ctx.lineTo(g.C*k,g.H*k);}
    else{var a=-g.half+g.th0;ctx.moveTo((g.cx+g.Ri*Math.sin(a))*k,(g.cy-g.Ri*Math.cos(a))*k);ctx.lineTo((g.cx+g.Ro*Math.sin(a))*k,(g.cy-g.Ro*Math.cos(a))*k);}
  }
  function pass(build,color){
    if(halo){ctx.setLineDash([]);ctx.lineWidth=lw*2.8;ctx.strokeStyle="rgba(255,255,255,.92)";build();ctx.stroke();}
    ctx.setLineDash(halo?[lw*6,lw*3.5]:[lw*4,lw*3]);ctx.lineWidth=lw;ctx.strokeStyle=color;build();ctx.stroke();
  }
  if(g.b>0)pass(bleedPaths,BLEED_C);
  if(g.ov>0)pass(seamPath,SEAM_C);
  ctx.restore();
}
function render(g,dpi,o,c){
  c=c||document.createElement("canvas");
  var Wp=Math.max(1,Math.round(g.W*dpi)),Hp=Math.max(1,Math.round(g.H*dpi));
  c.width=Wp;c.height=Hp;
  var ctx=c.getContext("2d");ctx.clearRect(0,0,Wp,Hp);
  if(o.fill){ctx.save();flipT(ctx,g,Hp);shapePath(ctx,g,dpi);ctx.fillStyle=o.fill;ctx.fill();ctx.restore();}
  if(st.src)paintArt(ctx,g,dpi,Wp,Hp,st.src);
  if(o.guides)drawGuides(ctx,g,dpi,Hp,o.lw,o.halo);
  if(o.outline){ctx.save();flipT(ctx,g,Hp);shapePath(ctx,g,dpi);ctx.setLineDash([]);ctx.lineWidth=o.lw;ctx.strokeStyle=o.outline;ctx.stroke();ctx.restore();}
  if(st.mirror){
    var t=document.createElement("canvas");t.width=Wp;t.height=Hp;t.getContext("2d").drawImage(c,0,0);
    ctx.save();ctx.clearRect(0,0,Wp,Hp);ctx.setTransform(-1,0,0,1,Wp,0);ctx.drawImage(t,0,0);ctx.restore();
  }
  return c;
}

/* ---------- 3D cup: small software ray caster (no libraries) ---------- */
function buildModel(g,showTaper){
  var segs=[],discs=[],m={segs:segs,discs:discs,handle:null},r;
  if(st.mug){
    var D=st.mugD||3.2,H=Math.max(st.mugH||3.8,st.h+0.1);r=D/2;
    m.mug=true;m.R=r;m.H=H;m.printH=st.h;m.printW=st.top;
    var cof=H-0.42;
    segs.push({kind:"mug",y0:0,y1:H,r0:r,r1:r});
    segs.push({kind:"inner",y0:cof,y1:H,r0:r-0.1,r1:r-0.1});
    discs.push({y:H,rmin:r-0.1,rmax:r,kind:"mugtop"});
    discs.push({y:cof,rmin:0,rmax:r-0.1,kind:"coffee"});
    m.handle={cx:r-0.22,cy:H*0.52,ax:0.95,ay:H*0.34,rm:0.15,xmin:r-0.2,xmax:r+1.25,ymin:H*0.12,ymax:H*0.92,r:r};
    m.ext=1.3;
  }else{
    var rt=st.top/(2*PI),rb=st.shape==="straight"?rt:st.bot/(2*PI);
    if(showTaper&&st.shape!=="straight"&&rb<rt){var q=rb/rt;if(q>0.85)rb=rt*Math.max(0.84,1-(1-q)*2.6);}
    var hp=st.h,bh=0.35,rimh=0.26,lidh=Math.min(0.6,hp*0.09+0.28),yl;
    segs.push({kind:"steel",y0:0,y1:bh,r0:rb*0.9,r1:rb});
    segs.push({kind:"art",y0:bh,y1:bh+hp,r0:rb,r1:rt});
    segs.push({kind:"steel",y0:bh+hp,y1:bh+hp+rimh,r0:rt,r1:rt});
    yl=bh+hp+rimh;
    segs.push({kind:"lid",y0:yl,y1:yl+lidh,r0:rt*1.015,r1:rt*0.95});
    discs.push({y:yl+lidh,rmin:0,rmax:rt*0.95,kind:"lid"});
    m.R=Math.max(rt,rb)*1.02;m.H=yl+lidh;m.bodyY0=bh;m.bodyY1=bh+hp;m.rb=rb;m.rt=rt;m.ext=0;
  }
  segs.forEach(function(s){s.k=(s.r1-s.r0)/(s.y1-s.y0);s.a=s.r0-s.k*s.y0;});
  m.g=g;m.baseR=segs[0].r0;
  return m;
}
function sdHandle(h,x,y,z){
  var qx=(x-h.cx)/h.ax,qy=(y-h.cy)/h.ay,l=Math.sqrt(qx*qx+qy*qy)-1,s=Math.min(h.ax,h.ay);
  var d=Math.sqrt(l*l*s*s+z*z)-h.rm;
  return Math.max(d,(h.r-0.12)-x);
}
function hitFrustum(s,ox,oy,oz,dx,dy,dz){
  var k=s.k,r0=s.a+k*oy,A=dx*dx+dz*dz-k*k*dy*dy,B=2*(ox*dx+oz*dz-k*r0*dy),C=ox*ox+oz*oz-r0*r0;
  var t1,t2;
  if(Math.abs(A)<1e-9){if(Math.abs(B)<1e-12)return -1;t1=t2=-C/B;}
  else{var disc=B*B-4*A*C;if(disc<0)return -1;var sq=Math.sqrt(disc);t1=(-B-sq)/(2*A);t2=(-B+sq)/(2*A);if(t1>t2){var tt=t1;t1=t2;t2=tt;}}
  var inner=s.kind==="inner";
  for(var i=0;i<2;i++){
    var t=i?t2:t1;if(t<1e-4)continue;
    var y=oy+t*dy;if(y<s.y0||y>s.y1)continue;
    var x=ox+t*dx,z=oz+t*dz,rr=s.a+k*y,nd=x*dx-k*rr*dy+z*dz;
    if(inner?nd>0:nd<0)return t;
  }
  return -1;
}
var LX=-0.45,LY=0.65,LZ=0.62,LN=Math.sqrt(LX*LX+LY*LY+LZ*LZ);LX/=LN;LY/=LN;LZ/=LN;
var HX=LX,HY=LY,HZ=LZ+1,HN=Math.sqrt(HX*HX+HY*HY+HZ*HZ);HX/=HN;HY/=HN;HZ/=HN;
function wrapPi(a){while(a>PI)a-=2*PI;while(a<-PI)a+=2*PI;return a;}
function shadeRGB(rgb,ks,shin,refl,nx,ny,nz,out){
  var diff=nx*LX+ny*LY+nz*LZ;if(diff<0)diff=0;
  var light=0.44+0.1*ny+0.62*diff;
  var nh=nx*HX+ny*HY+nz*HZ;if(nh<0)nh=0;
  var spec=ks*Math.pow(nh,shin);
  var rx=2*nz*nx,e=(rx+0.62)/0.13,band=Math.exp(-e*e)*refl+Math.exp(-Math.pow((rx-0.72)/0.2,2))*refl*0.35;
  var edge=0.78+0.22*Math.min(1,nz*1.4);
  for(var i=0;i<3;i++){
    var c=rgb[i]*light*edge;
    c=c*(1-band*0.55)+255*band*0.55+spec*255;
    out[i]=c>255?255:(c<0?0:c);
  }
}
var COL={steel:[198,206,208],lid:[238,243,243],mug:[247,247,245],inner:[236,236,232],mugtop:[247,247,245],coffee:[58,40,32],plain:[244,246,246]};
// renders into a new canvas with transparent background
function renderCup(m,W,Hh,ppi,yaw,pitch,art){
  var out=new ImageData(W,Hh),od=out.data;
  var cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  var dx=cp*sy,dy=-sp,dz=-cp*cy;
  var Rb=Math.sqrt(m.R*m.R+m.H*m.H/4)+(m.ext||0)+0.2,Z0=Rb*2,cyc=m.H/2;
  var smp=art?makeSampler(m.g,art):null,o4=[0,0,0,0],col=[0,0,0],segs=m.segs,discs=m.discs,hd=m.handle;
  for(var py=0;py<Hh;py++){
    var sy_=(Hh/2-py-0.5)/ppi;
    for(var px=0;px<W;px++){
      var sx=(px-W/2+0.5)/ppi;
      var zc=-sy_*sp+Z0*cp,ox=sx*cy-zc*sy,oy=sy_*cp+Z0*sp+cyc,oz=sx*sy+zc*cy;
      // bounding sphere reject
      var px0=ox,py0=oy-cyc,pz0=oz,pd=px0*dx+py0*dy+pz0*dz;
      if(px0*px0+py0*py0+pz0*pz0-pd*pd>Rb*Rb)continue;
      var best=1e9,kind=null,hs=null,hdisc=null,hhandle=false;
      for(var i=0;i<segs.length;i++){var t=hitFrustum(segs[i],ox,oy,oz,dx,dy,dz);if(t>0&&t<best){best=t;kind=segs[i].kind;hs=segs[i];hdisc=null;}}
      if(dy!==0){for(var j=0;j<discs.length;j++){var d=discs[j];if(dy<0&&d.kind!=="coffee"||dy<0){var t2=(d.y-oy)/dy;if(t2>0&&t2<best){var qx=ox+t2*dx,qz=oz+t2*dz,r2=qx*qx+qz*qz;if(r2<=d.rmax*d.rmax&&r2>=d.rmin*d.rmin){best=t2;kind=d.kind;hs=null;hdisc=d;}}}}}
      var nxo,nyo,nzo,hx=0,hy=0,hz=0;
      if(hd){
        // march the handle inside its bounding box
        var tmin=0,tmax=best<1e8?best:1e9;
        // box slab test on x,y,z
        var bmin=[hd.xmin,hd.ymin,-hd.rm-0.02],bmax=[hd.xmax,hd.ymax,hd.rm+0.02],o3=[ox,oy,oz],d3=[dx,dy,dz],ok=true,t0=0,t1=tmax;
        for(var a=0;a<3;a++){
          if(Math.abs(d3[a])<1e-9){if(o3[a]<bmin[a]||o3[a]>bmax[a]){ok=false;break;}}
          else{var ta=(bmin[a]-o3[a])/d3[a],tb=(bmax[a]-o3[a])/d3[a];if(ta>tb){var tq=ta;ta=tb;tb=tq;}if(ta>t0)t0=ta;if(tb<t1)t1=tb;if(t0>t1){ok=false;break;}}
        }
        if(ok){
          var tt=t0;
          for(var step=0;step<56&&tt<t1;step++){
            var sd=sdHandle(hd,ox+tt*dx,oy+tt*dy,oz+tt*dz);
            if(sd<0.004){if(tt<best){best=tt;kind="mug";hs=null;hdisc=null;hhandle=true;hx=ox+tt*dx;hy=oy+tt*dy;hz=oz+tt*dz;}break;}
            tt+=sd*0.7;
          }
        }
      }
      if(!kind)continue;
      var X=ox+best*dx,Y=oy+best*dy,Z=oz+best*dz;
      var rgb=COL[kind]||COL.plain,ks=0.25,shin=40,refl=0.1;
      if(hhandle){
        var e=0.01,c0=sdHandle(hd,X,Y,Z);
        nxo=sdHandle(hd,X+e,Y,Z)-c0;nyo=sdHandle(hd,X,Y+e,Z)-c0;nzo=sdHandle(hd,X,Y,Z+e)-c0;
        kind="mug";
      }else if(hs){
        var rr=hs.a+hs.k*Y;nxo=X;nyo=-hs.k*rr;nzo=Z;
        if(hs.kind==="inner"){nxo=-nxo;nyo=-nyo;nzo=-nzo;}
      }else{nxo=0;nyo=1;nzo=0;}
      var nl=Math.sqrt(nxo*nxo+nyo*nyo+nzo*nzo)||1;nxo/=nl;nyo/=nl;nzo/=nl;
      // texture on the print area
      if(kind==="art"){
        var tt_=(hs.y1-Y)/(hs.y1-hs.y0),g=m.g,v=(g.b+tt_*g.Hs)/(g.Hs+2*g.b),u=0.5+Math.atan2(X,Z)/(2*PI);
        if(smp&&smp(u,v,o4)){var al=o4[3]/255;rgb=[o4[0]*al+COL.plain[0]*(1-al),o4[1]*al+COL.plain[1]*(1-al),o4[2]*al+COL.plain[2]*(1-al)];}
        else rgb=COL.plain;
        ks=0.3;shin=50;refl=0.12;
      }else if(kind==="mug"){
        rgb=COL.mug;ks=0.35;shin=60;refl=0.16;
        if(!hhandle&&smp){
          var yp=(Y-(m.H-m.printH)/2)/m.printH;
          if(yp>=0&&yp<=1){
            var frac=m.printW/(2*PI*m.R),dphi=wrapPi(Math.atan2(X,Z)+PI/2);
            if(Math.abs(dphi)<PI*frac){
              var g2=m.g,u2=0.5+dphi/(2*PI*frac),v2=(g2.b+(1-yp)*g2.Hs)/(g2.Hs+2*g2.b);
              if(smp(u2,v2,o4)){var a2=o4[3]/255;rgb=[o4[0]*a2+COL.mug[0]*(1-a2),o4[1]*a2+COL.mug[1]*(1-a2),o4[2]*a2+COL.mug[2]*(1-a2)];}
            }
          }
        }
      }else if(kind==="steel"){ks=0.8;shin=30;refl=0.5;}
      else if(kind==="lid"){ks=0.5;shin=40;refl=0.22;}
      else if(kind==="coffee"){ks=0.5;shin=60;refl=0.3;}
      // normal to camera space: Rx(pitch) * Ry(yaw)
      var n1x=nxo*cy+nzo*sy,n1z=-nxo*sy+nzo*cy,n1y=nyo;
      var cnx=n1x,cny=n1y*cp-n1z*sp,cnz=n1y*sp+n1z*cp;
      shadeRGB(rgb,ks,shin,refl,cnx,cny,cnz,col);
      var oi=(py*W+px)*4;od[oi]=col[0];od[oi+1]=col[1];od[oi+2]=col[2];od[oi+3]=255;
    }
  }
  var c=document.createElement("canvas");c.width=W;c.height=Hh;c.getContext("2d").putImageData(out,0,0);
  return c;
}
function cupExtent(m,pitch){
  var hh=m.H*Math.cos(pitch)+2*m.R*Math.sin(pitch),ww=2*(m.R+(m.ext||0))+0.1;
  return {w:ww,h:hh};
}

/* ---------- viewers (hero + 3D tab) ---------- */
var viewers=[];
function makeViewer(el,opts){
  var v={el:el,yaw:opts.yaw||0,pitch:opts.pitch||0.22,auto:!reduceMotion&&opts.auto!==false,visible:true,drag:null,scale:opts.scale||1,showTaper:!!opts.showTaper,lastDraw:0,userTouched:false};
  viewers.push(v);
  if("IntersectionObserver" in window){new IntersectionObserver(function(es){es.forEach(function(e){v.visible=e.isIntersecting;});}).observe(el);}
  el.addEventListener("pointerdown",function(e){v.drag={x:e.clientX,yaw:v.yaw};v.userTouched=true;try{el.setPointerCapture(e.pointerId);}catch(_){}});
  el.addEventListener("pointermove",function(e){if(!v.drag)return;v.yaw=v.drag.yaw+(e.clientX-v.drag.x)*0.012;drawViewer(v,true);});
  var end=function(e){if(v.drag){v.drag=null;drawViewer(v,false);}};
  el.addEventListener("pointerup",end);el.addEventListener("pointercancel",end);
  el.addEventListener("keydown",function(e){if(e.key==="ArrowLeft"){v.yaw-=0.2;v.userTouched=true;drawViewer(v,false);}if(e.key==="ArrowRight"){v.yaw+=0.2;v.userTouched=true;drawViewer(v,false);}});
  return v;
}
function drawViewer(v,fast){
  var g=geom(st);if(g.error)return;
  var el=v.el,r=el.getBoundingClientRect();if(r.width<10||r.height<10)return;
  var m=buildModel(g,v.showTaper),a=artFor(g),dpr=Math.min(window.devicePixelRatio||1,2);
  var sc=fast?Math.min(v.scale,1):Math.min(dpr,v.scale>1?v.scale:dpr);
  if(fast)sc=Math.min(1,dpr);
  var W=Math.max(40,Math.round(r.width*sc)),Hh=Math.max(40,Math.round(r.height*sc));
  var ex=cupExtent(m,v.pitch),ppi=Math.min(W/ex.w,Hh/ex.h)*0.9;
  var c=renderCup(m,W,Hh,ppi,v.yaw,v.pitch,a.S);
  if(el.width!==W)el.width=W;if(el.height!==Hh)el.height=Hh;
  var x=el.getContext("2d");x.clearRect(0,0,W,Hh);x.drawImage(c,0,0);
}
var lastFrame=0;
function loop(ts){
  requestAnimationFrame(loop);
  if(ts-lastFrame<55)return;
  var any=false;
  viewers.forEach(function(v){
    if(!v.auto||!v.visible||v.userTouched||v.drag||(v.needsView&&st.view!==v.needsView))return;
    v.yaw+=0.045;drawViewer(v,true);any=true;
  });
  if(any)lastFrame=ts;
}

/* ---------- listing mockups ---------- */
var BACKDROPS=[
  {name:"Studio grey",wall:["#eef2f3","#d6dfe2"],table:["#f7f9f9","#e0e8ea"],shadow:0.34},
  {name:"Sand",wall:["#eadfcc","#dbcab0"],table:["#f2e8d7","#e4d5bd"],shadow:0.36,light:true},
  {name:"Blush",wall:["#f7dce2","#efc5cf"],table:["#fbecef","#f3d5dc"],shadow:0.3},
  {name:"Sage",wall:["#d3e3d6","#bcd3c2"],table:["#e8f1ea","#d4e4d8"],shadow:0.32},
  {name:"Midnight",wall:["#22334a","#101b29"],table:["#2b3f58","#17263a"],shadow:0.5},
  {name:"Sunlit",wall:["#fde6b9","#f5c47e"],table:["#fdeccc","#f1d199"],shadow:0.34,light:true}
];
function drawBackdrop(x,W,H,bd){
  var ty=H*0.64,g=x.createLinearGradient(0,0,0,ty);g.addColorStop(0,bd.wall[0]);g.addColorStop(1,bd.wall[1]);x.fillStyle=g;x.fillRect(0,0,W,ty);
  var t=x.createLinearGradient(0,ty,0,H);t.addColorStop(0,bd.table[1]);t.addColorStop(1,bd.table[0]);x.fillStyle=t;x.fillRect(0,ty,W,H-ty);
  if(bd.light){
    for(var i=0;i<3;i++){
      var x0=W*(0.05+i*0.27),w=W*0.15;
      var lg=x.createLinearGradient(x0,0,x0+w,0);lg.addColorStop(0,"rgba(255,255,255,0)");lg.addColorStop(0.5,"rgba(255,255,255,0.28)");lg.addColorStop(1,"rgba(255,255,255,0)");
      x.fillStyle=lg;x.beginPath();x.moveTo(x0,0);x.lineTo(x0+w,0);x.lineTo(x0+w+W*0.22,H);x.lineTo(x0+W*0.22,H);x.closePath();x.fill();
    }
  }
  var v=x.createRadialGradient(W/2,H*0.5,Math.min(W,H)*0.3,W/2,H*0.5,Math.max(W,H)*0.78);v.addColorStop(0,"rgba(0,0,0,0)");v.addColorStop(1,"rgba(0,0,0,0.16)");x.fillStyle=v;x.fillRect(0,0,W,H);
  var hl=x.createLinearGradient(0,ty-2,0,ty+3);hl.addColorStop(0,"rgba(0,0,0,0.0)");hl.addColorStop(1,"rgba(0,0,0,0.08)");x.fillStyle=hl;x.fillRect(0,ty-2,W,5);
}
function drawShadow(x,cx,cy,rw,rh,alpha){
  x.save();x.translate(cx,cy);x.scale(1,rh/rw);
  var g=x.createRadialGradient(0,0,rw*0.15,0,0,rw);g.addColorStop(0,"rgba(0,0,0,"+alpha+")");g.addColorStop(0.55,"rgba(0,0,0,"+(alpha*0.4)+")");g.addColorStop(1,"rgba(0,0,0,0)");
  x.fillStyle=g;x.beginPath();x.arc(0,0,rw,0,2*PI);x.fill();x.restore();
}
function buildMockup(OW,OH,quality){
  var g=geom(st);if(g.error)return null;
  var cv=document.createElement("canvas");cv.width=OW;cv.height=OH;var x=cv.getContext("2d");
  var bd=BACKDROPS[st.bg]||BACKDROPS[0];drawBackdrop(x,OW,OH,bd);
  var m=buildModel(g),a=artFor(g),pitch=0.2,ty=OH*0.64;
  var yaws=st.mug?[0.5]:[0.0];
  if(st.layout==="trio")yaws=st.mug?[0.1,0.5,1.4]:[-1.05,0,1.05];
  var ex=cupExtent(m,pitch),targetH=OH*(st.layout==="trio"?0.5:0.58)*(OW>OH?1:1);
  var ppi=targetH/ex.h;
  var gap=m.mug?0.5:0.4,spacing=2*m.R+gap,span=2*spacing+2*m.R+(m.mug?1.5:0.3);
  if(st.layout==="trio"&&ppi*span>OW*0.97)ppi=OW*0.97/span;
  var order=st.layout==="trio"?[0,2,1]:[0];
  var ss=quality>=1?1:1;
  order.forEach(function(idx){
    var yaw=yaws[idx],isCenter=st.layout==="trio"&&idx===1,sc=st.layout==="trio"?(isCenter?1:0.86):1;
    var p=ppi*sc,W=Math.ceil(ex.w*p)+4,Hh=Math.ceil(ex.h*p)+4;
    var cx=OW/2+(st.layout==="trio"?(idx-1)*spacing*ppi:0);
    var baseY=ty+OH*(isCenter||st.layout!=="trio"?0.1:0.075);
    // cup base ellipse centre sits at (cx, baseY); the image centre is half a cup above it
    var cupC=renderCup(m,W,Hh,p,yaw,pitch,a.S);
    var yBaseOff=(m.H/2)*Math.cos(pitch)*p;
    var top=baseY-yBaseOff-Hh/2;
    var br=m.baseR*p;
    drawShadow(x,cx+br*0.25,baseY+br*0.06,br*1.7,br*0.5,bd.shadow);
    drawShadow(x,cx,baseY,br*1.08,br*Math.sin(pitch)*1.1+br*0.12,Math.min(0.75,bd.shadow*1.7));
    x.drawImage(cupC,Math.round(cx-W/2),Math.round(top));
  });
  if(a.sample){
    var fs=Math.max(12,OW*0.014);x.font="600 "+fs+"px system-ui,sans-serif";x.textAlign="right";
    x.fillStyle="rgba(0,0,0,0.38)";x.fillText("Sample artwork",OW-fs,OH-fs);
  }
  return cv;
}
var mockSizes={square:[2000,2000],portrait:[1000,1500]};
if(/[?&]pins=1/.test(location.search))window.TWPIN=function(w,h){var c=buildMockup(w,h,1);return c?c.toDataURL("image/png"):null;};

/* ---------- readout / flat preview ---------- */
var raf=0;
function update(){cancelAnimationFrame(raf);raf=requestAnimationFrame(drawAll);}
function setBtns(on){["bPng","bPdf","bSvg","bDxf"].forEach(function(id){var b=$(id);if(b)b.disabled=!on;});}
function exportGeom(g){
  if(st.place==="decal"&&st.src){var d=decalDims(st.src);return {type:"rect",C:d.w,W:d.w,H:d.h,b:0,ov:0,h:d.h,decalOnly:true};}
  return g;
}
function drawAll(){
  var g=geom(st),err=$("err");
  if(g.error){err.textContent=g.error;$("readout").innerHTML="";setBtns(false);return;}
  err.textContent="";setBtns(true);
  var eg=exportGeom(g);
  if(st.view==="flat")drawFlat(g);
  else if(st.view==="3d"&&view3d)drawViewer(view3d,false);
  else if(st.view==="mockup")drawMock();
  if(hero)drawViewer(hero,false);
  var html;
  if(eg.decalOnly){
    html="Decal artwork: <b>"+fmt(eg.W)+" × "+fnum(eg.H)+" "+st.unit+"</b><br>Place its top edge "+fmt(st.dtTop)+" below the print area top"+(Math.abs(st.dtX)>0.001?", "+fmt(Math.abs(st.dtX))+(st.dtX>0?" right":" left")+" of center":", centered")+".";
  }else{
    html="Template size: <b>"+fmt(g.W)+" × "+fnum(g.H)+" "+st.unit+"</b><br>";
    if(g.type==="rect")html+=(st.mug?"Print width ":"Circumference ")+fmt(g.C)+(g.ov>0?" + "+fmt(g.ov)+" overlap":"")+" · height "+fmt(g.h)+" + "+fmt(g.b)+" bleed each edge";
    else html+="Tapered arc · outer radius "+fmt(g.Ro)+" · inner radius "+fmt(g.Ri)+" · angle "+(g.th*180/PI).toFixed(1)+"°";
  }
  html+="<br><span class=\"hint\">"+Math.round(eg.W*st.dpi)+" × "+Math.round(eg.H*st.dpi)+" px at "+st.dpi+" DPI</span>";
  $("readout").innerHTML=html;
  var dl=$("dlHead");if(dl)dl.textContent=eg.decalOnly?"Download decal artwork":"Download template";
  var q=qualityHTML(g),qe=$("quality");if(qe){qe.className="quality "+q.cls;qe.textContent=q.msg;qe.hidden=!q.msg;}
  var dx=$("dxfNote");if(dx)dx.hidden=!eg.decalOnly&&true;
  cutInfo(g);
  savePrefs();
}
function drawFlat(g){
  var pv=$("pv"),dpr=window.devicePixelRatio||1,box=$("pwrap");
  var availW=Math.max(120,box.clientWidth-20),availH=Math.min(460,window.innerHeight*0.6);
  if(window.innerWidth<960&&$("viewer"))availH=Math.min(availH,Math.max(120,window.innerHeight*0.27));
  var k=Math.min(availW/g.W,availH/g.H);
  var cs=getComputedStyle(document.documentElement);
  render(g,k*dpr,{fill:st.src?null:cs.getPropertyValue("--tint").trim()||"#e0efed",guides:st.guides,outline:cs.getPropertyValue("--ink").trim()||"#222",lw:1.25*dpr},pv);
  pv.style.width=(g.W*k)+"px";
  overlayCut(g,pv,k*dpr);
  var hint=$("flatHint");
  if(hint)hint.textContent=st.place==="decal"&&!st.src?"Add a design to place it as a decal. The wrap template stays blank until you do.":(st.src?"":"Blank template. Add a design or try a sample to see it fitted.");
}
var mockT=0;
function drawMock(){
  var sz=mockSizes[st.fmt]||mockSizes.square,pw=st.fmt==="portrait"?600:700,ph=Math.round(pw*sz[1]/sz[0]);
  var c=buildMockup(pw,ph,0);if(!c)return;
  var cv=$("cmock");cv.width=pw;cv.height=ph;cv.getContext("2d").drawImage(c,0,0);
}

/* ---------- downloads ---------- */
function slug(){return st.preset==="custom"?"custom":st.preset;}
function nameFor(g,ext){return "taperwrap-"+(g.decalOnly?"decal":slug())+"-"+g.W.toFixed(2)+"x"+g.H.toFixed(2)+"in."+ext;}
function trackEvent(name,params){
  if(typeof window.gtag!=="function")return;
  var data=params||{};
  data.page_path=location.pathname;
  window.gtag("event",name,data);
}
function download(blob,name){
  var file=String(name||""),ext=(file.split(".").pop()||"").toLowerCase(),kind="wrap_template";
  if(file.indexOf("taperwrap-blank-")===0)kind="blank_template";
  else if(file.indexOf("taperwrap-mockup-")===0)kind="mockup";
  else if(file.indexOf("taperwrap-cut-")===0)kind="cut_file";
  else if(/-names\.zip$/i.test(file))kind="batch_names";
  trackEvent("template_download",{file_format:ext,export_type:kind});
  var u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=file;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u);},5000);
}
function busy(btn,on,label){if(window.TWFX){if(on)TWFX.start(btn,label);else TWFX.finish(btn,label);return;}btn.disabled=on;btn.textContent=on?"…":label;}
function wait(){return new Promise(function(r){setTimeout(r,40);});}
function toBlob(c,type,q){return new Promise(function(res){c.toBlob(res,type,q);});}
function tooBig(g,dpi){if(g.W*dpi*g.H*dpi>45e6){setErr("That template is very large for this device. Try 150 DPI.");return true;}return false;}
function exportCanvas(g,dpi){
  var cut=st.expGuides||!st.src;
  if(g.decalOnly){
    var c=document.createElement("canvas");c.width=Math.round(g.W*dpi);c.height=Math.round(g.H*dpi);
    var x=c.getContext("2d"),tmp=document.createElement("canvas");tmp.width=st.src.width;tmp.height=st.src.height;tmp.getContext("2d").putImageData(st.src,0,0);
    x.imageSmoothingQuality="high";
    if(st.mirror){x.translate(c.width,0);x.scale(-1,1);}
    x.drawImage(tmp,0,0,c.width,c.height);
    return c;
  }
  return render(g,dpi,{fill:null,guides:st.expGuides,halo:true,outline:cut?"#000000":null,lw:Math.max(2,dpi*0.011)});
}
var CRC=(function(){var t=new Uint32Array(256);for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(b){var c=0xFFFFFFFF;for(var i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function pngWithDpi(buf,dpi){
  var a=new Uint8Array(buf),p=8;
  while(p<a.length){var len=(a[p]<<24|a[p+1]<<16|a[p+2]<<8|a[p+3])>>>0,type=String.fromCharCode(a[p+4],a[p+5],a[p+6],a[p+7]);if(type==="pHYs")return a;if(type==="IDAT")break;p+=12+len;}
  var ch=new Uint8Array(21),dv=new DataView(ch.buffer),ppm=Math.round(dpi/0.0254);
  dv.setUint32(0,9);ch.set([112,72,89,115],4);dv.setUint32(8,ppm);dv.setUint32(12,ppm);ch[16]=1;dv.setUint32(17,crc32(ch.subarray(4,17)));
  var out=new Uint8Array(a.length+21);out.set(a.subarray(0,33));out.set(ch,33);out.set(a.subarray(33),54);return out;
}
// pages: [{pw,ph,jpg,iw,ih,dw,dh,x,y}]
function makePDF(pages){
  var enc=new TextEncoder(),parts=[],offs=[],len=0,N=3+pages.length*3;
  function push(b){if(typeof b==="string")b=enc.encode(b);parts.push(b);len+=b.length;}
  function n(v){return (Math.round(v*1000)/1000).toString();}
  function obj(i,body){offs[i]=len;push(i+" 0 obj\n");body();push("\nendobj\n");}
  push("%PDF-1.4\n");push(new Uint8Array([37,226,227,207,211,10]));
  obj(1,function(){push("<< /Type /Catalog /Pages 2 0 R >>");});
  var kids=pages.map(function(_,i){return (3+i*3)+" 0 R";}).join(" ");
  obj(2,function(){push("<< /Type /Pages /Kids ["+kids+"] /Count "+pages.length+" >>");});
  pages.forEach(function(p,i){
    var pid=3+i*3,cid=pid+1,iid=pid+2;
    obj(pid,function(){push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+n(p.pw)+" "+n(p.ph)+"] /Resources << /XObject << /Im0 "+iid+" 0 R >> >> /Contents "+cid+" 0 R >>");});
    var content="q "+n(p.dw)+" 0 0 "+n(p.dh)+" "+n(p.x)+" "+n(p.y)+" cm /Im0 Do Q";
    obj(cid,function(){push("<< /Length "+content.length+" >>\nstream\n"+content+"\nendstream");});
    obj(iid,function(){push("<< /Type /XObject /Subtype /Image /Width "+p.iw+" /Height "+p.ih+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+p.jpg.length+" >>\nstream\n");push(p.jpg);push("\nendstream");});
  });
  var xr=len,s="xref\n0 "+N+"\n0000000000 65535 f \n";
  for(var i=1;i<N;i++)s+=String(offs[i]).padStart(10,"0")+" 00000 n \n";
  push(s);push("trailer\n<< /Size "+N+" /Root 1 0 R >>\nstartxref\n"+xr+"\n%%EOF\n");
  return new Blob(parts,{type:"application/pdf"});
}
var PAGE_PT={letter:[612,792],a4:[595.28,841.89],tabloid:[792,1224],a3:[841.89,1190.55]};
async function jpegOf(canvas){var b=await toBlob(canvas,"image/jpeg",0.93);return new Uint8Array(await b.arrayBuffer());}
// how many Wi x Hi inch copies fit on a page (tries both page orientations and turning the copy 90 degrees)
function packCopies(sz,Wi,Hi){
  var M=0.25,gap=0.1,best=null;
  [[sz[0],sz[1]],[sz[1],sz[0]]].forEach(function(o){
    var aw=o[0]/72-2*M,ah=o[1]/72-2*M;
    [0,1].forEach(function(rot){
      var cw=rot?Hi:Wi,ch=rot?Wi:Hi;
      if(cw>aw+1e-6||ch>ah+1e-6)return;
      var cols=Math.floor((aw+gap)/(cw+gap)),rows=Math.floor((ah+gap)/(ch+gap));
      if(cols<1||rows<1)return;
      if(!best||cols*rows>best.cap)best={pw:o[0],ph:o[1],cols:cols,rows:rows,cap:cols*rows,rot:rot,gap:gap,n:cols*rows};
    });
  });
  return best;
}
async function exportPDF(g){
  var dpi=st.dpi,c=exportCanvas(g,dpi),Wi=g.W,Hi=g.H;
  var pages=[];
  function whiteCopy(src){var w=document.createElement("canvas");w.width=src.width;w.height=src.height;var x=w.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,w.width,w.height);x.drawImage(src,0,0);return w;}
  if(st.page==="exact"){
    var w=whiteCopy(c);pages.push({pw:Wi*72,ph:Hi*72,jpg:await jpegOf(w),iw:w.width,ih:w.height,dw:Wi*72,dh:Hi*72,x:0,y:0});
  }else{
    var sz=PAGE_PT[st.page]||PAGE_PT.letter,fitsP=Wi*72<=sz[0]&&Hi*72<=sz[1],fitsL=Wi*72<=sz[1]&&Hi*72<=sz[0];
    if(fitsP||fitsL){
      var pw=fitsP?sz[0]:sz[1],ph=fitsP?sz[1]:sz[0],w2=whiteCopy(c);
      var plan=st.copies&&st.copies!=="1"?packCopies(sz,Wi,Hi):null;
      if(st.copies&&st.copies!=="1"&&(!plan||plan.n<2))setErr("Only one copy fits on that page at true size, so the PDF has one. Try a larger page like Tabloid or A3.");
      if(plan&&plan.n>1){
        var want=st.copies==="max"?plan.cap:Math.min(+st.copies,plan.cap);
        if(st.copies!=="max"&&+st.copies>plan.cap)setErr("Only "+plan.cap+" cop"+(plan.cap===1?"y fits":"ies fit")+" on that page, so that is what the PDF has.");
        var pdpi=dpi;if((plan.pw/72)*(plan.ph/72)*dpi*dpi>26e6)pdpi=Math.min(dpi,300);
        var base=pdpi===dpi?c:exportCanvas(g,pdpi);
        var pc2=document.createElement("canvas");pc2.width=Math.round(plan.pw/72*pdpi);pc2.height=Math.round(plan.ph/72*pdpi);
        var x2=pc2.getContext("2d");x2.fillStyle="#fff";x2.fillRect(0,0,pc2.width,pc2.height);
        var cwI=plan.rot?Hi:Wi,chI=plan.rot?Wi:Hi,gridW=plan.cols*cwI+(plan.cols-1)*plan.gap,gridH=plan.rows*chI+(plan.rows-1)*plan.gap;
        var gx=(plan.pw/72-gridW)/2,gy=(plan.ph/72-gridH)/2,placed=0;
        for(var rr=0;rr<plan.rows&&placed<want;rr++){for(var cc=0;cc<plan.cols&&placed<want;cc++){
          var ox2=(gx+cc*(cwI+plan.gap))*pdpi,oy2=(gy+rr*(chI+plan.gap))*pdpi;
          x2.save();
          if(plan.rot){x2.translate(ox2+Hi*pdpi,oy2);x2.rotate(PI/2);x2.drawImage(base,0,0,Wi*pdpi,Hi*pdpi);}
          else x2.drawImage(base,ox2,oy2,Wi*pdpi,Hi*pdpi);
          x2.restore();placed++;
        }}
        x2.fillStyle="#777";x2.font=Math.round(0.11*pdpi)+"px sans-serif";x2.textBaseline="alphabetic";
        x2.fillText(placed+" cop"+(placed===1?"y":"ies")+" at true size. Print at 100% / Actual size.",0.25*pdpi,pc2.height-0.1*pdpi);
        pages.push({pw:plan.pw,ph:plan.ph,jpg:await jpegOf(pc2),iw:pc2.width,ih:pc2.height,dw:plan.pw,dh:plan.ph,x:0,y:0});
      }else
      pages.push({pw:pw,ph:ph,jpg:await jpegOf(w2),iw:w2.width,ih:w2.height,dw:Wi*72,dh:Hi*72,x:(pw-Wi*72)/2,y:(ph-Hi*72)/2});
    }else{
      // tile across several pages with overlap, crop marks and a scale bar
      var M=0.25,OV=0.25,best=null;
      [[sz[0],sz[1]],[sz[1],sz[0]]].forEach(function(o){
        var pwI=o[0]/72-2*M,phI=o[1]/72-2*M,cols=Math.max(1,Math.ceil((Wi-OV)/(pwI-OV))),rows=Math.max(1,Math.ceil((Hi-OV)/(phI-OV)));
        if(!best||cols*rows<best.cols*best.rows)best={pw:o[0],ph:o[1],pwI:pwI,phI:phI,cols:cols,rows:rows};
      });
      if(best.cols*best.rows>30){setErr("That would take more than 30 pages. Pick a bigger page size.");return null;}
      var tdpi=Math.min(dpi,(best.pw/72)*(best.ph/72)*dpi*dpi>20e6?200:dpi);
      var big=tdpi===dpi?c:exportCanvas(g,tdpi);
      for(var r=0;r<best.rows;r++){for(var cl=0;cl<best.cols;cl++){
        var x0=cl*(best.pwI-OV),y0=r*(best.phI-OV),tw=Math.min(best.pwI,Wi-x0),th=Math.min(best.phI,Hi-y0);
        var pc=document.createElement("canvas");pc.width=Math.round(best.pw/72*tdpi);pc.height=Math.round(best.ph/72*tdpi);
        var x=pc.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,pc.width,pc.height);
        var ox=M*tdpi,oy=M*tdpi;
        x.drawImage(big,Math.round(x0*tdpi),Math.round(y0*tdpi),Math.round(tw*tdpi),Math.round(th*tdpi),ox,oy,Math.round(tw*tdpi),Math.round(th*tdpi));
        x.strokeStyle="#888";x.lineWidth=Math.max(1,tdpi/150);
        var ex=ox+tw*tdpi,ey=oy+th*tdpi,tk=0.18*tdpi;
        [[ox,oy],[ex,oy],[ox,ey],[ex,ey]].forEach(function(p){x.beginPath();x.moveTo(p[0]-tk,p[1]);x.lineTo(p[0]+tk,p[1]);x.moveTo(p[0],p[1]-tk);x.lineTo(p[0],p[1]+tk);x.stroke();});
        x.fillStyle="#555";x.font=Math.round(0.11*tdpi)+"px sans-serif";x.textBaseline="alphabetic";
        x.fillText("Page "+(r*best.cols+cl+1)+" of "+best.cols*best.rows+" · row "+(r+1)+", column "+(cl+1)+" · overlap "+OV+" in: line up the crop marks and tape",ox,pc.height-0.08*tdpi);
        x.fillRect(pc.width-ox-tdpi,pc.height-0.16*tdpi,tdpi,Math.max(2,tdpi/60));
        x.fillText("1 in",pc.width-ox-tdpi,pc.height-0.2*tdpi);
        pages.push({pw:best.pw,ph:best.ph,jpg:await jpegOf(pc),iw:pc.width,ih:pc.height,dw:best.pw,dh:best.ph,x:0,y:0});
        pc.width=0;
      }}
    }
  }
  return makePDF(pages);
}
function makeSVG(g){
  var r=function(v){return (Math.round(v*10000)/10000).toString();};
  var W=g.W,H=g.H,shape,guides="";
  if(g.type==="rect"){
    shape="<rect x=\"0\" y=\"0\" width=\""+r(W)+"\" height=\""+r(H)+"\"/>";
    if(st.guides&&!g.decalOnly){
      if(g.b>0)guides+="<path stroke=\""+BLEED_C+"\" d=\"M0 "+r(g.b)+"H"+r(W)+"M0 "+r(H-g.b)+"H"+r(W)+"\"/>";
      if(g.ov>0)guides+="<path stroke=\""+SEAM_C+"\" d=\"M"+r(g.C)+" 0V"+r(H)+"\"/>";
    }
  }else{
    var P=function(R,a){return r(g.cx+R*Math.sin(a))+" "+r(g.cy-R*Math.cos(a));};
    var L=g.th>PI?1:0,h=g.half;
    shape="<path d=\"M"+P(g.Ro,-h)+"A"+r(g.Ro)+" "+r(g.Ro)+" 0 "+L+" 1 "+P(g.Ro,h)+"L"+P(g.Ri,h)+"A"+r(g.Ri)+" "+r(g.Ri)+" 0 "+L+" 0 "+P(g.Ri,-h)+"Z\"/>";
    if(st.guides){
      if(g.b>0)guides+="<path stroke=\""+BLEED_C+"\" d=\"M"+P(g.Rout,-h)+"A"+r(g.Rout)+" "+r(g.Rout)+" 0 "+L+" 1 "+P(g.Rout,h)+"M"+P(g.Rin,-h)+"A"+r(g.Rin)+" "+r(g.Rin)+" 0 "+L+" 1 "+P(g.Rin,h)+"\"/>";
      if(g.ov>0){var a=-h+g.th0;guides+="<path stroke=\""+SEAM_C+"\" d=\"M"+P(g.Ri,a)+"L"+P(g.Ro,a)+"\"/>";}
    }
  }
  var tf=g.type==="arc"&&g.flip?" transform=\"translate(0 "+r(H)+") scale(1 -1)\"":"";
  var mir=st.mirror?" transform=\"translate("+r(W)+" 0) scale(-1 1)\"":"";
  var art="";
  if(st.src){var c=exportCanvas({type:g.type,W:g.W,H:g.H,C:g.C,cx:g.cx,cy:g.cy,Ro:g.Ro,Ri:g.Ri,Rin:g.Rin,Rout:g.Rout,th:g.th,th0:g.th0,half:g.half,flip:g.flip,b:g.b,ov:g.ov,h:g.h,Hs:g.Hs,Ctop:g.Ctop,Cbot:g.Cbot,decalOnly:g.decalOnly},150);art="<image href=\""+c.toDataURL("image/png")+"\" x=\"0\" y=\"0\" width=\""+r(W)+"\" height=\""+r(H)+"\" preserveAspectRatio=\"none\"/>";}
  return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg xmlns=\"http://www.w3.org/2000/svg\" width=\""+r(W)+"in\" height=\""+r(H)+"in\" viewBox=\"0 0 "+r(W)+" "+r(H)+"\">\n"+art+
    "<g"+mir+"><g"+tf+" fill=\"none\" stroke-width=\"0.01\"><g stroke=\"#000\">"+shape+"</g>"+(guides?"<g stroke-dasharray=\"0.06 0.04\">"+guides+"</g>":"")+"</g></g>\n</svg>\n";
}
function makeDXF(g){
  var L=[],r=function(v){return (Math.round(v*10000)/10000).toString();};
  function add(c,v){L.push(String(c));L.push(String(v));}
  function line(x1,y1,x2,y2){add(0,"LINE");add(8,"CUT");add(10,r(x1));add(20,r(y1));add(30,0);add(11,r(x2));add(21,r(y2));add(31,0);}
  function arc(cx,cy,R,a0,a1){add(0,"ARC");add(8,"CUT");add(10,r(cx));add(20,r(cy));add(30,0);add(40,r(R));add(50,r(a0));add(51,r(a1));}
  add(0,"SECTION");add(2,"ENTITIES");
  if(g.type==="rect"){line(0,0,g.W,0);line(g.W,0,g.W,g.H);line(g.W,g.H,0,g.H);line(0,g.H,0,0);}
  else{
    var h=g.half,hd=h*180/PI,cx=g.cx,cy,a0,a1;
    if(!g.flip){cy=g.H-g.cy;a0=90-hd;a1=90+hd;}else{cy=g.cy;a0=270-hd;a1=270+hd;}
    arc(cx,cy,g.Ro,a0,a1);arc(cx,cy,g.Ri,a0,a1);
    var sgn=g.flip?-1:1;
    [-h,h].forEach(function(a){
      line(cx+g.Ri*Math.sin(a),cy+sgn*g.Ri*Math.cos(a),cx+g.Ro*Math.sin(a),cy+sgn*g.Ro*Math.cos(a));
    });
  }
  add(0,"ENDSEC");add(0,"EOF");
  return L.join("\n")+"\n";
}
function bindDownloads(){
  $("bPng").addEventListener("click",async function(){
    var g=exportGeom(geom(st)),b=this;if(g.error||tooBig(g,st.dpi))return;busy(b,true,"PNG");await wait();
    try{var c=exportCanvas(g,st.dpi),blob=await toBlob(c,"image/png");var out=pngWithDpi(await blob.arrayBuffer(),st.dpi);download(new Blob([out],{type:"image/png"}),nameFor(g,"png"));}
    catch(e){setErr("Couldn't create the PNG on this device. Try 150 DPI.");}
    busy(b,false,"PNG");
  });
  $("bPdf").addEventListener("click",async function(){
    var g=exportGeom(geom(st)),b=this;if(g.error||tooBig(g,st.dpi))return;busy(b,true,"PDF");await wait();
    try{var blob=await exportPDF(g);if(blob)download(blob,nameFor(g,"pdf"));}
    catch(e){setErr("Couldn't create the PDF on this device. Try 150 DPI.");}
    busy(b,false,"PDF");
  });
  $("bSvg").addEventListener("click",async function(){
    var g=exportGeom(geom(st)),b=this;if(g.error)return;busy(b,true,"SVG");await wait();
    try{download(new Blob([makeSVG(g)],{type:"image/svg+xml"}),nameFor(g,"svg"));}catch(e){setErr("Couldn't create the SVG.");}
    busy(b,false,"SVG");
  });
  $("bDxf").addEventListener("click",function(){
    var g=exportGeom(geom(st));if(g.error)return;
    if(window.TWFX)TWFX.quick(this,"DXF");
    download(new Blob([makeDXF(g)],{type:"application/dxf"}),nameFor(g,"dxf"));
  });
  $("bMock").addEventListener("click",async function(){
    var b=this,sz=mockSizes[st.fmt]||mockSizes.square;busy(b,true,"Download mockup");await wait();
    try{
      var c=buildMockup(sz[0],sz[1],1);if(!c)return;
      var blob=await toBlob(c,"image/png");download(blob,"taperwrap-mockup-"+slug()+"-"+st.layout+"-"+st.fmt+".png");
    }catch(e){setErr("Couldn't create the mockup on this device.");}
    busy(b,false,"Download mockup");
  });
}

/* ---------- helpers for blank files, quality, save and share ---------- */
function setErr(t){if(window.TWFX&&t)TWFX.fail();var e=$("err");if(e)e.textContent=t;}
function withState(over,fn){
  var bak={},k;for(k in over){bak[k]=st[k];st[k]=over[k];}
  var done=function(){for(var k2 in bak)st[k2]=bak[k2];};
  try{var r=fn();if(r&&r.then)return r.then(function(v){done();return v;},function(e){done();throw e;});done();return r;}
  catch(e){done();throw e;}
}
function blankState(key){
  var p=PRESETS[key];
  return {preset:key,shape:p.shape,top:p.top,bot:p.bot,h:p.h,overlap:p.ov!==undefined?p.ov:0.25,mug:!!p.mug,bleed:0.1,src:null,mirror:false,guides:true,expGuides:true,place:"wrap",dpi:300,page:"exact",unit:"in",meas:"circ"};
}
async function blankDownload(key,fmt,btn){
  if(!PRESETS[key])return;
  var label=btn?btn.textContent:"";if(btn)busy(btn,true,label);
  await wait();
  try{
    await withState(blankState(key),async function(){
      var g=geom(st);if(g.error)return;
      var nm="taperwrap-blank-"+key+"-"+g.W.toFixed(2)+"x"+g.H.toFixed(2)+"in.";
      if(fmt==="png"){var c=exportCanvas(g,300),blob=await toBlob(c,"image/png");download(new Blob([pngWithDpi(await blob.arrayBuffer(),300)],{type:"image/png"}),nm+"png");}
      else if(fmt==="pdf"){var b=await exportPDF(g);if(b)download(b,nm+"pdf");}
      else if(fmt==="svg"){download(new Blob([makeSVG(g)],{type:"image/svg+xml"}),nm+"svg");}
      else if(fmt==="dxf"){download(new Blob([makeDXF(g)],{type:"application/dxf"}),nm+"dxf");}
    });
  }catch(e){setErr("Couldn't create that file on this device.");}
  if(btn)busy(btn,false,label);
}
function bindBlank(){
  document.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("[data-bk]");if(!b)return;
    blankDownload(b.dataset.bk,b.dataset.bf,b);
  });
  var grid=$("blank-grid");if(!grid)return;
  var cs=getComputedStyle(document.documentElement),tint=cs.getPropertyValue("--tint").trim()||"#e0efed",ink=cs.getPropertyValue("--ink").trim()||"#222";
  Object.keys(PRESETS).forEach(function(key){
    var p=PRESETS[key],card=document.createElement("div");card.className="bcard";
    card.innerHTML="<canvas aria-hidden=\"true\"></canvas><h3></h3><p class=\"hint\"></p><div class=\"btns\"><button class=\"btn\" data-bk=\""+key+"\" data-bf=\"png\" type=\"button\">PNG</button><button class=\"btn\" data-bk=\""+key+"\" data-bf=\"pdf\" type=\"button\">PDF</button><button class=\"btn alt\" data-bk=\""+key+"\" data-bf=\"svg\" type=\"button\">SVG</button><button class=\"btn alt\" data-bk=\""+key+"\" data-bf=\"dxf\" type=\"button\">DXF</button></div>";
    card.querySelector("h3").textContent=p.name||key;
    withState(blankState(key),function(){
      var g=geom(st),cv=card.querySelector("canvas"),k=Math.min(260/g.W,130/g.H)*(window.devicePixelRatio||1);
      render(g,k,{fill:tint,guides:true,outline:ink,lw:1.2},cv);cv.style.width=(cv.width/(window.devicePixelRatio||1))+"px";
      card.querySelector("p").textContent=g.W.toFixed(2)+" × "+g.H.toFixed(2)+" in template, "+Math.round(g.W*300)+" × "+Math.round(g.H*300)+" px at 300 DPI";
    });
    grid.appendChild(card);
  });
}
function qualityHTML(g){
  if(!st.src||g.error)return {cls:"",msg:""};
  var S=st.src,Cavg=(g.Ctop+g.Cbot)/2,tot=g.Hs+2*g.b,dpiX,dpiY;
  if(st.place==="decal"){dpiX=S.width/st.dtW;dpiY=dpiX;}
  else{var cr=cropRect(g,S);dpiX=cr.cw/Cavg;dpiY=cr.ch/tot;}
  var dpi=Math.min(dpiX,dpiY),need=Math.ceil(Cavg*300)+" × "+Math.ceil(tot*300)+" px";
  var cls,msg;
  if(st.place==="decal"){need=Math.ceil(st.dtW*300)+" px wide";}
  if(dpi>=250){cls="ok";msg="Sharp: about "+Math.round(dpi)+" DPI at this size.";}
  else if(dpi>=150){cls="warn";msg="Usable, but it may look soft: about "+Math.round(dpi)+" DPI. For 300 DPI use an image about "+need+".";}
  else{cls="bad";msg="Too low: about "+Math.round(dpi)+" DPI, so it will print blurry. Use an image about "+need+".";}
  if(st.place!=="decal"&&st.fit==="stretch"){var r=(S.width/S.height)/(Cavg/tot);if(r>1.15||r<0.87)msg+=" The image shape doesn't match the cup, so it will look "+(r>1?"squeezed":"stretched")+". Try Fill and crop.";}
  return {cls:cls,msg:msg};
}

/* ---------- save and share ---------- */
var SAVE_KEYS=["preset","unit","meas","shape","top","bot","h","bleed","overlap","mug","mugD","mugH","fit","place","dtW","dtTop","dtX"];
function snapshot(){var o={};SAVE_KEYS.forEach(function(k){o[k]=st[k];});return o;}
function applySnapshot(o){SAVE_KEYS.forEach(function(k){if(o&&o[k]!==undefined)st[k]=o[k];});}
function loadSaved(){try{return JSON.parse(localStorage.getItem("tw-saved")||"[]");}catch(e){return [];}}
function putSaved(a){try{localStorage.setItem("tw-saved",JSON.stringify(a));return true;}catch(e){return false;}}
function msg(t){var m=$("saveMsg");if(m)m.textContent=t;}
function imageToDataURL(S){
  var t=document.createElement("canvas");t.width=S.width;t.height=S.height;t.getContext("2d").putImageData(S,0,0);
  var sc=Math.min(1,1400/Math.max(S.width,S.height)),c=document.createElement("canvas");c.width=Math.round(S.width*sc);c.height=Math.round(S.height*sc);
  var x=c.getContext("2d");x.drawImage(t,0,0,c.width,c.height);
  var d=x.getImageData(0,0,c.width,c.height).data,alpha=false;for(var i=3;i<d.length;i+=4*89){if(d[i]<250){alpha=true;break;}}
  return alpha?c.toDataURL("image/png"):c.toDataURL("image/jpeg",0.86);
}
function dataURLToImage(url){
  return new Promise(function(res,rej){var im=new Image();im.onload=function(){var c=document.createElement("canvas");c.width=im.naturalWidth;c.height=im.naturalHeight;var x=c.getContext("2d");x.drawImage(im,0,0);res(x.getImageData(0,0,c.width,c.height));};im.onerror=rej;im.src=url;});
}
function refreshSaved(){
  var sel=$("saved");if(!sel)return;var a=loadSaved();sel.innerHTML="";
  if(!a.length){var o=document.createElement("option");o.value="";o.textContent="Nothing saved yet";sel.appendChild(o);}
  a.forEach(function(it){var o=document.createElement("option");o.value=String(it.id);o.textContent=it.name;sel.appendChild(o);});
  $("bLoad").disabled=!a.length;$("bDelSaved").disabled=!a.length;
}
async function saveProject(){
  var a=loadSaved(),nm=(PRESETS[st.preset]?PRESETS[st.preset].name:"Custom size")+" · "+new Date().toLocaleDateString();
  var item={id:Date.now(),name:nm,s:snapshot(),r:st.recipe||null,img:null};
  if(st.src&&!st.recipe){try{item.img=imageToDataURL(st.src);}catch(e){}}
  a.unshift(item);a=a.slice(0,8);
  if(putSaved(a)){msg("Saved in this browser."+(item.img?"":(st.src&&!st.recipe?" The image was too big to store, so only the settings were saved.":"")));}
  else{item.img=null;a[0]=item;if(putSaved(a))msg("Saved the settings. The image was too big for this browser to store.");else msg("Couldn't save. Your browser's storage is full or blocked.");}
  refreshSaved();
}
async function loadProject(){
  var id=$("saved").value,it=loadSaved().filter(function(x){return String(x.id)===id;})[0];if(!it)return;
  applySnapshot(it.s);st.src=null;st.srcName="";st.recipe=null;
  if(it.r){st.recipe=it.r;await regenFromRecipe();}
  else if(it.img){try{st.src=await dataURLToImage(it.img);st.srcName="Saved design";}catch(e){}}
  writeInputs();update();msg("Loaded.");
}
function deleteProject(){
  var id=$("saved").value,a=loadSaved().filter(function(x){return String(x.id)!==id;});putSaved(a);refreshSaved();msg("Deleted.");
}
function shareLink(){
  var p={s:snapshot(),r:st.recipe||null,v:st.view};
  var enc=btoa(unescape(encodeURIComponent(JSON.stringify(p))));
  return location.origin+location.pathname+"#s="+encodeURIComponent(enc);
}
async function copyShare(){
  var url=shareLink();
  try{if(navigator.share&&/Android|iPhone|iPad/i.test(navigator.userAgent)){await navigator.share({title:"TaperWrap template",url:url});msg("Shared.");return;}}catch(e){}
  try{await navigator.clipboard.writeText(url);msg("Link copied."+(st.src&&!st.recipe?" Uploaded images can't be shared; the link opens the same size and settings.":""));}
  catch(e){var inp=$("shareBox");if(inp){inp.hidden=false;inp.value=url;inp.select();}msg("Copy the link from the box.");}
}
async function applyHash(){
  var h=location.hash;if(h.indexOf("#s=")!==0)return false;
  try{
    var p=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(h.slice(3))))));
    applySnapshot(p.s);if(p.v)st.view=p.v;
    if(p.r){st.recipe=p.r;await regenFromRecipe();}
    return true;
  }catch(e){return false;}
}

/* ---------- design maker (text, names, patterns) ---------- */
var FONTS=[{id:"pacifico",name:"Pacifico",file:"pacifico.woff2",w:"400"},{id:"dancing",name:"Dancing Script",file:"dancing.woff2",w:"700"},{id:"bebas",name:"Bebas Neue",file:"bebas.woff2",w:"400"},{id:"playfair",name:"Playfair Display",file:"playfair.woff2",w:"700"},{id:"montserrat",name:"Montserrat",file:"montserrat.woff2",w:"800"},{id:"bricolage",name:"Bricolage Grotesque",file:"bricolage.woff2",w:"200 800"}];
var fontsP=null;
function loadFonts(){
  if(fontsP)return fontsP;
  var base=TW.base||"";
  fontsP=Promise.all(FONTS.map(function(f){try{var ff=new FontFace("TW "+f.name,"url("+base+"fonts/"+f.file+")",{weight:f.w});document.fonts.add(ff);return ff.load().catch(function(){});}catch(e){return null;}}));
  return fontsP;
}
function fontCss(id,px){var f=FONTS.filter(function(x){return x.id===id;})[0]||FONTS[0];var w=f.w.indexOf(" ")>0?"700":f.w;return w+" "+px+"px \"TW "+f.name+"\",system-ui,sans-serif";}
var TEMPLATES=[
 {id:"stripe",name:"Pink stripes",bg:"stripes",c1:"#ffd6e0",c2:"#ffffff",ps:12,text:"Emma",sub:"",font:"pacifico",tc:"#c2185b",stroke:"#ffffff",sw:2,size:30,rep:1},
 {id:"bold",name:"Bold name",bg:"solid",c1:"#14213d",c2:"#14213d",ps:12,text:"ALEX",sub:"EST. 2026",font:"bebas",tc:"#fca311",stroke:"#14213d",sw:0,size:34,rep:1},
 {id:"polka",name:"Polka script",bg:"dots",c1:"#fff1e6",c2:"#f4a261",ps:14,text:"Sophia",sub:"",font:"dancing",tc:"#7b2d26",stroke:"#fff1e6",sw:2,size:30,rep:1},
 {id:"mama",name:"Mama hearts",bg:"hearts",c1:"#ffe3ea",c2:"#e63972",ps:9,text:"Mama",sub:"",font:"pacifico",tc:"#ffffff",stroke:"#9d174d",sw:2,size:34,rep:1},
 {id:"team",name:"Team checks",bg:"checks",c1:"#111111",c2:"#ffffff",ps:16,text:"TEAM",sub:"GO!",font:"bebas",tc:"#ffd60a",stroke:"#111111",sw:2,size:36,rep:1},
 {id:"waves",name:"Good vibes",bg:"waves",c1:"#d9f2ef",c2:"#2a9d8f",ps:6,text:"Good Vibes",sub:"only",font:"montserrat",tc:"#ffffff",stroke:"#14534d",sw:2,size:20,rep:1},
 {id:"stars",name:"Starry dream",bg:"stars",c1:"#10224a",c2:"#ffd166",ps:9,text:"Dream Big",sub:"",font:"playfair",tc:"#ffffff",stroke:"#10224a",sw:2,size:22,rep:1},
 {id:"leopard",name:"Leopard",bg:"leopard",c1:"#e9b872",c2:"#4a2c1a",ps:9,text:"Brianna",sub:"",font:"pacifico",tc:"#ffffff",stroke:"#4a2c1a",sw:2,size:28,rep:1},
 {id:"xmas",name:"Christmas candy",bg:"candy",c1:"#ffffff",c2:"#c1121f",ps:8,text:"Merry",sub:"Christmas",font:"pacifico",tc:"#ffffff",stroke:"#0b6b3a",sw:3,size:26,rep:1},
 {id:"snow",name:"Let it snow",bg:"snow",c1:"#12356b",c2:"#ffffff",ps:8,text:"Let it snow",sub:"",font:"dancing",tc:"#ffffff",stroke:"#12356b",sw:2,size:24,rep:1},
 {id:"spooky",name:"Halloween",bg:"pumpkins",c1:"#2b1b3d",c2:"#f77f00",ps:7,text:"BOO!",sub:"",font:"bebas",tc:"#ffffff",stroke:"#2b1b3d",sw:3,size:40,rep:1},
 {id:"july4",name:"Fourth of July",bg:"stars",c1:"#0a2463",c2:"#ffffff",ps:9,text:"USA",sub:"Land of the free",font:"bebas",tc:"#ef233c",stroke:"#ffffff",sw:3,size:40,rep:1},
 {id:"valentine",name:"Be mine",bg:"hearts",c1:"#d00050",c2:"#ffb3c8",ps:9,text:"Be Mine",sub:"",font:"dancing",tc:"#ffffff",stroke:"#8a0030",sw:2,size:28,rep:1},
 {id:"thanks",name:"Thankful",bg:"stripes",c1:"#7a3e12",c2:"#c8641a",ps:6,text:"Thankful",sub:"",font:"pacifico",tc:"#fff4dc",stroke:"#4a2208",sw:3,size:28,rep:1},
 {id:"easter",name:"Some bunny",bg:"dots",c1:"#fff3b0",c2:"#9bd8f0",ps:12,text:"Some Bunny",sub:"loves you",font:"dancing",tc:"#7a4fb0",stroke:"#ffffff",sw:3,size:26,rep:1},
 {id:"teacher",name:"Teacher",bg:"checks",c1:"#fff7e6",c2:"#ffd166",ps:10,text:"Teach",sub:"Inspire",font:"playfair",tc:"#1b4332",stroke:"#ffffff",sw:3,size:34,rep:1},
 {id:"mama2",name:"Mama waves",bg:"waves",c1:"#fde2e4",c2:"#f4a6b8",ps:8,text:"Mama",sub:"",font:"pacifico",tc:"#ffffff",stroke:"#b5446e",sw:3,size:34,rep:1},
 {id:"spring",name:"Hello spring",bg:"dots",c1:"#e6f4d7",c2:"#f6a6c1",ps:12,text:"Hello Spring",sub:"",font:"pacifico",tc:"#2f6b2f",stroke:"#ffffff",sw:3,size:22,rep:1}
];
function heartPath(x,cx,cy,s){x.beginPath();x.moveTo(cx,cy+s*0.9);x.bezierCurveTo(cx-s*1.5,cy-s*0.1,cx-s*0.7,cy-s*1.1,cx,cy-s*0.35);x.bezierCurveTo(cx+s*0.7,cy-s*1.1,cx+s*1.5,cy-s*0.1,cx,cy+s*0.9);x.closePath();}
function starPath(x,cx,cy,r,rot){x.beginPath();for(var i=0;i<10;i++){var a=rot+i*PI/5-PI/2,rr=i%2?r*0.45:r;x[i?"lineTo":"moveTo"](cx+rr*Math.cos(a),cy+rr*Math.sin(a));}x.closePath();}
function drawDesign(o,W,H){
  var c=document.createElement("canvas");c.width=W;c.height=H;var x=c.getContext("2d");
  var n=Math.max(4,Math.round(o.ps)),R=rng(31+o.bg.length*7+n),i,j;
  function wrapAt(px,r,fn){fn(px);if(px-r<0)fn(px+W);if(px+r>W)fn(px-W);}
  if(o.bg!=="none"){
    x.fillStyle=o.c1;x.fillRect(0,0,W,H);
    if(o.bg==="gradient"){var g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,o.c1);g.addColorStop(1,o.c2);x.fillStyle=g;x.fillRect(0,0,W,H);}
    else if(o.bg==="stripes"){x.fillStyle=o.c2;var sw=W/(n*2);for(i=0;i<n;i++)x.fillRect((i*2+1)*sw,0,sw,H);}
    else if(o.bg==="checks"){var m=n+(n%2),s=W/m;x.fillStyle=o.c2;for(i=0;i<Math.ceil(H/s);i++)for(j=0;j<m;j++)if((i+j)%2)x.fillRect(j*s,i*s,s+1,s+1);}
    else if(o.bg==="dots"){var s2=W/n;x.fillStyle=o.c2;for(i=0;i<Math.ceil(H/s2)+1;i++)for(j=0;j<n;j++){var cx=(j+0.5+(i%2?0.5:0))*s2;x.beginPath();x.arc(cx%W,(i+0.5)*s2,s2*0.2,0,2*PI);x.fill();}}
    else if(o.bg==="waves"){var bh=H/n*1.2,amp=bh*0.35;x.fillStyle=o.c2;for(i=-1;i<Math.ceil(H/(bh*2))+1;i++){var by=i*bh*2+bh*0.5;x.beginPath();x.moveTo(0,by+bh);for(var px=0;px<=W;px+=6)x.lineTo(px,by+amp*Math.sin(2*PI*5*px/W));for(px=W;px>=0;px-=6)x.lineTo(px,by+bh+amp*Math.sin(2*PI*5*px/W));x.closePath();x.fill();}}
    else if(o.bg==="stars"||o.bg==="hearts"){var cnt=Math.round(n*n*0.9),sz=W/n*0.34;x.fillStyle=o.c2;for(i=0;i<cnt;i++){var sx=R()*W,sy=R()*H,ss=sz*(0.6+R()*0.7),rot=R()*1.2-0.6;(function(sx,sy,ss,rot){wrapAt(sx,ss*1.6,function(px){if(o.bg==="stars")starPath(x,px,sy,ss,rot);else heartPath(x,px,sy,ss);x.fill();});})(sx,sy,ss,rot);}}
    else if(o.bg==="candy"){var q=W/n,dd=H*0.55;x.fillStyle=o.c2;for(i=-Math.ceil(dd/q)-2;i<=n+Math.ceil(dd/q)+2;i++){x.beginPath();x.moveTo(i*q,0);x.lineTo(i*q+q/2,0);x.lineTo(i*q+q/2-dd,H);x.lineTo(i*q-dd,H);x.closePath();x.fill();}}
    else if(o.bg==="snow"){var cs=Math.round(n*n*0.7),fz=W/n*0.3;x.strokeStyle=o.c2;x.fillStyle=o.c2;x.lineCap="round";for(i=0;i<cs;i++){var fx=R()*W,fy=R()*H,fr=fz*(0.5+R()*0.8);(function(fx,fy,fr){wrapAt(fx,fr*1.2,function(px){x.lineWidth=Math.max(1,fr*0.13);for(var k=0;k<6;k++){var a=k*PI/3,ex=px+fr*Math.cos(a),ey=fy+fr*Math.sin(a);x.beginPath();x.moveTo(px,fy);x.lineTo(ex,ey);x.stroke();var mx=px+fr*0.6*Math.cos(a),my=fy+fr*0.6*Math.sin(a);for(var sd=-1;sd<=1;sd+=2){x.beginPath();x.moveTo(mx,my);x.lineTo(mx+fr*0.3*Math.cos(a+sd*0.8),my+fr*0.3*Math.sin(a+sd*0.8));x.stroke();}}});})(fx,fy,fr);}for(i=0;i<cs*2;i++){var dx2=R()*W,dy2=R()*H,dr=fz*0.07*(0.6+R());x.beginPath();x.arc(dx2,dy2,dr,0,2*PI);x.fill();}}
    else if(o.bg==="pumpkins"){var cp=Math.round(n*n*0.45),pz=W/n*0.42;for(i=0;i<cp;i++){var ppx=R()*W,ppy=R()*H,pr=pz*(0.7+R()*0.6);(function(ppx,ppy,pr){wrapAt(ppx,pr*1.4,function(px){x.fillStyle=o.c2;x.beginPath();x.ellipse(px,ppy,pr*1.15,pr,0,0,2*PI);x.fill();x.strokeStyle="rgba(0,0,0,.28)";x.lineWidth=Math.max(1,pr*0.07);for(var k=-1;k<=1;k+=2){x.beginPath();x.ellipse(px,ppy,pr*0.55,pr*0.98,0,-PI*0.45+(k>0?0:PI*0.9)+(k>0?0:0),PI*0.45+(k>0?0:PI*0.9));x.stroke();}x.beginPath();x.moveTo(px,ppy-pr);x.lineTo(px,ppy+pr);x.stroke();x.fillStyle="#3b6b2a";x.fillRect(px-pr*0.1,ppy-pr*1.28,pr*0.2,pr*0.32);});})(ppx,ppy,pr);}}
    else if(o.bg==="leopard"){var cnt2=Math.round(n*n*1.1),sz2=W/n*0.3;for(i=0;i<cnt2;i++){var lx=R()*W,ly=R()*H,ls=sz2*(0.6+R()*0.8),la=R()*PI;(function(lx,ly,ls,la){wrapAt(lx,ls*2,function(px){x.save();x.translate(px,ly);x.rotate(la);x.fillStyle=o.c2;x.beginPath();x.ellipse(0,0,ls,ls*0.7,0,0,2*PI);x.fill();x.fillStyle=o.c1;x.beginPath();x.ellipse(ls*0.1,0,ls*0.55,ls*0.35,0,0,2*PI);x.fill();x.restore();});})(lx,ly,ls,la);}}
  }
  var rp=(typeof st!=="undefined"&&st.place==="decal")?1:o.rep;o=Object.assign({},o,{rep:rp});var segW=W/o.rep,lines=[o.text||"",o.sub||""],size=H*o.size/100;
  for(i=0;i<o.rep;i++){
    var tx=(i+0.5)*segW,main=lines[0],sub=lines[1],ms=size;
    if(main){x.font=fontCss(o.font,ms);var tw=x.measureText(main).width;if(tw>segW*0.9)ms*=segW*0.9/tw;}
    var ss2=Math.min(ms*0.4,size*0.45);
    var yMain=sub?H*0.5-ss2*0.55:H*0.5,ySub=yMain+ms*0.62+ss2*0.55;
    x.textAlign="center";x.textBaseline="middle";x.lineJoin="round";
    if(main){x.font=fontCss(o.font,ms);if(o.sw>0){x.strokeStyle=o.stroke;x.lineWidth=ms*0.07*o.sw;x.strokeText(main,tx,yMain);}x.fillStyle=o.tc;x.fillText(main,tx,yMain);}
    if(sub){x.font=fontCss(o.font,ss2);var sw2=x.measureText(sub).width;if(sw2>segW*0.9){ss2*=segW*0.9/sw2;x.font=fontCss(o.font,ss2);}
      if(o.sw>0){x.strokeStyle=o.stroke;x.lineWidth=ss2*0.07*o.sw;x.strokeText(sub,tx,ySub);}x.fillStyle=o.tc;x.fillText(sub,tx,ySub);}
  }
  return c;
}
function designDims(){
  var g=geom(st);if(g.error)return {W:3000,H:1500};
  if(st.place==="decal")return {W:Math.min(3000,Math.max(1200,Math.round(st.dtW*300))),H:Math.round(Math.min(3000,Math.max(1200,Math.round(st.dtW*300)))/3)};
  var Cavg=(g.Ctop+g.Cbot)/2,tot=g.Hs+2*g.b,W=Math.min(4200,Math.ceil(320*Cavg));
  return {W:W,H:Math.round(W*tot/Cavg)};
}
async function regenFromRecipe(){
  if(!st.recipe)return;
  await loadFonts();
  var d=designDims(),c=drawDesign(st.recipe,d.W,d.H);
  st.src=c.getContext("2d").getImageData(0,0,d.W,d.H);st.srcName="Made here";
}
var D=null;
function setDesignerInputs(){
  $("dgText").value=D.text;$("dgSub").value=D.sub;$("dgFont").value=D.font;$("dgTc").value=D.tc;$("dgStroke").value=D.sw+"";$("dgStrokeC").value=D.stroke;
  $("dgSize").value=D.size;$("dgRep").value=D.rep;$("dgBg").value=D.bg;$("dgC1").value=D.c1;$("dgC2").value=D.c2;$("dgPs").value=D.ps;
  document.querySelectorAll("#dgTpl button").forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.tpl===D.id));});
}
function readDesigner(){
  D.text=$("dgText").value;D.sub=$("dgSub").value;D.font=$("dgFont").value;D.tc=$("dgTc").value;D.sw=+$("dgStroke").value;D.stroke=$("dgStrokeC").value;
  D.size=+$("dgSize").value;D.rep=+$("dgRep").value;D.bg=$("dgBg").value;D.c1=$("dgC1").value;D.c2=$("dgC2").value;D.ps=+$("dgPs").value;
}
function drawDesignerPreview(){
  var d=designDims(),pw=900,ph=Math.round(pw*d.H/d.W),cv=$("dgCanvas");
  var c=drawDesign(D,pw,ph);cv.width=pw;cv.height=ph;cv.getContext("2d").drawImage(c,0,0);
}
async function openDesigner(){
  var dlg=$("designer");if(!dlg)return;
  if(!D){D=JSON.parse(JSON.stringify(st.recipe||TEMPLATES[0]));}
  if(!$("dgTpl").children.length){TEMPLATES.forEach(function(t){var b=document.createElement("button");b.type="button";b.className="linkbtn";b.dataset.tpl=t.id;b.textContent=t.name;b.addEventListener("click",function(){D=JSON.parse(JSON.stringify(t));setDesignerInputs();drawDesignerPreview();});$("dgTpl").appendChild(b);});}
  if(typeof dlg.showModal==="function")dlg.showModal();else dlg.setAttribute("open","");
  trackEvent("design_maker_open");
  setDesignerInputs();await loadFonts();drawDesignerPreview();
}
function bindDesigner(){
  var dlg=$("designer");if(!dlg||!$("openDesigner"))return;
  $("openDesigner").addEventListener("click",openDesigner);
  ["dgText","dgSub","dgFont","dgTc","dgStroke","dgStrokeC","dgSize","dgRep","dgBg","dgC1","dgC2","dgPs"].forEach(function(id){$(id).addEventListener("input",function(){readDesigner();drawDesignerPreview();});$(id).addEventListener("change",function(){readDesigner();drawDesignerPreview();});});
  $("dgCancel").addEventListener("click",function(){dlg.close?dlg.close():dlg.removeAttribute("open");});
  if($("dgBatchGo"))$("dgBatchGo").addEventListener("click",batchNames);
  $("dgUse").addEventListener("click",async function(){
    readDesigner();await loadFonts();var d=designDims(),c=drawDesign(D,d.W,d.H);
    st.src=c.getContext("2d").getImageData(0,0,d.W,d.H);st.srcName="Made here: "+(D.text||"design");st.recipe=JSON.parse(JSON.stringify(D));
    trackEvent("design_applied",{design_template:D.id||"custom"});
    dlg.close?dlg.close():dlg.removeAttribute("open");writeInputs();update();
  });
}

/* ---------- batch names: one PNG per name, zipped ---------- */
function makeZip(files){ // files: [{name, data:Uint8Array}], stored (no compression)
  var enc=new TextEncoder(),parts=[],cd=[],off=0;
  function u16(v){return [v&255,(v>>8)&255];}
  function u32(v){return [v&255,(v>>8)&255,(v>>16)&255,(v>>>24)&255];}
  files.forEach(function(f){
    var nm=enc.encode(f.name),crc=crc32(f.data),sz=f.data.length;
    var lh=new Uint8Array([0x50,0x4b,3,4].concat(u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(sz),u32(sz),u16(nm.length),u16(0)));
    parts.push(lh,nm,f.data);
    cd.push(new Uint8Array([0x50,0x4b,1,2].concat(u16(20),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(sz),u32(sz),u16(nm.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(off))),nm);
    off+=lh.length+nm.length+sz;
  });
  var cdLen=0;cd.forEach(function(b){cdLen+=b.length;});
  var end=new Uint8Array([0x50,0x4b,5,6].concat(u16(0),u16(0),u16(files.length),u16(files.length),u32(cdLen),u32(off),u16(0)));
  return new Blob(parts.concat(cd,[end]),{type:"application/zip"});
}
function safeFile(t){return (t||"design").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40)||"design";}
async function batchNames(){
  var box=$("dgBatch"),btn=$("dgBatchGo"),msg=$("dgBatchMsg");
  var names=box.value.split(/\n/).map(function(t){return t.trim();}).filter(Boolean);
  if(!names.length){msg.textContent="Type one name per line first.";return;}
  if(names.length>40){msg.textContent="Up to 40 names at a time. Use the first 40 and run it again for the rest.";names=names.slice(0,40);}
  readDesigner();var g=geom(st);if(g.error){msg.textContent="Fix the size above first.";return;}
  var dpi=Math.min(st.dpi,300);if(tooBig(g,dpi))return;
  btn.disabled=true;await loadFonts();
  var saveSrc=st.src,files=[],used={};
  try{
    for(var i=0;i<names.length;i++){
      msg.textContent="Making "+(i+1)+" of "+names.length+"…";await wait();
      var d=designDims(),o=JSON.parse(JSON.stringify(D));o.text=names[i];
      var c=drawDesign(o,d.W,d.H);st.src=c.getContext("2d").getImageData(0,0,d.W,d.H);
      var out=exportCanvas(g,dpi),blob=await toBlob(out,"image/png"),buf=await blob.arrayBuffer();
      var base=safeFile(names[i]);used[base]=(used[base]||0)+1;if(used[base]>1)base+="-"+used[base];
      files.push({name:"taperwrap-"+slug()+"-"+base+".png",data:pngWithDpi(buf,dpi)});
    }
    download(makeZip(files),"taperwrap-"+slug()+"-"+files.length+"-names.zip");
    trackEvent("batch_names_export",{file_count:files.length,file_format:"png_zip"});
    msg.textContent="Done. "+files.length+" file"+(files.length===1?"":"s")+" at "+dpi+" DPI in one ZIP.";
  }catch(e){msg.textContent="That was too much for this device. Try fewer names.";}
  st.src=saveSrc;btn.disabled=false;
}

/* ---------- cut files: warp an uploaded SVG to the cup ---------- */
function cleanSvgDoc(root){
  var bad=root.querySelectorAll("script,foreignObject,iframe,object,embed,image,use[href^=http],audio,video");
  for(var i=0;i<bad.length;i++)bad[i].remove();
  var all=[root].concat([].slice.call(root.querySelectorAll("*")));
  all.forEach(function(el){
    [].slice.call(el.attributes).forEach(function(a){
      var n=a.name.toLowerCase(),v=(a.value||"").trim().toLowerCase();
      if(n.indexOf("on")===0||(/href$/.test(n)&&/^\s*javascript:/.test(v)))el.removeAttribute(a.name);
    });
  });
}
function parseCutSvg(text,name){
  var doc=new DOMParser().parseFromString(text,"image/svg+xml");
  var root=doc.documentElement;
  if(!root||root.nodeName.toLowerCase()!=="svg"||doc.querySelector("parsererror"))throw new Error("That isn't a valid SVG file.");
  cleanSvgDoc(root);
  var svg=document.importNode(root,true);
  var vb=(svg.getAttribute("viewBox")||"").trim().split(/[\s,]+/).map(Number);
  if(vb.length===4&&vb[2]>0&&vb[3]>0){svg.setAttribute("width",vb[2]);svg.setAttribute("height",vb[3]);svg.removeAttribute("style");}
  else{if(!(parseFloat(svg.getAttribute("width"))>0))svg.setAttribute("width",1000);if(!(parseFloat(svg.getAttribute("height"))>0))svg.setAttribute("height",1000);}
  var host=document.createElement("div");
  host.setAttribute("aria-hidden","true");
  host.style.cssText="position:absolute;left:-99999px;top:0;overflow:hidden;visibility:hidden;pointer-events:none";
  host.appendChild(svg);document.body.appendChild(host);
  try{
    var texts=svg.querySelectorAll("text").length;
    var els=[].slice.call(svg.querySelectorAll("path,rect,circle,ellipse,line,polyline,polygon")).filter(function(el){
      if(el.closest("defs,clipPath,mask,symbol,pattern,marker,filter,linearGradient,radialGradient"))return false;
      try{return getComputedStyle(el).display!=="none";}catch(e){return true;}
    });
    if(!els.length)throw new Error(texts?"This SVG only has text. Convert the text to outlines (paths) first, then upload it again.":"No shapes found in that SVG.");
    var bb=null;try{bb=svg.getBBox();}catch(e){}
    var maxDim=bb&&Math.max(bb.width,bb.height)>0?Math.max(bb.width,bb.height):1000;
    var target=maxDim/900,polys=[],total=0;
    els.forEach(function(el){
      var len=0;try{len=el.getTotalLength();}catch(e){}
      if(!(len>0))return;
      var m=el.getCTM()||{a:1,b:0,c:0,d:1,e:0,f:0};
      var sc=Math.sqrt(Math.abs(m.a*m.d-m.b*m.c))||1;
      var n=Math.max(2,Math.min(3000,Math.ceil(len*sc/target)));
      var step=len/n,cur=[],prev=null,tag=el.tagName.toLowerCase();
      var alwaysClosed=tag==="rect"||tag==="circle"||tag==="ellipse"||tag==="polygon";
      function flush(){
        if(cur.length>=2){
          var closed=alwaysClosed||Math.hypot(cur[0].x-cur[cur.length-1].x,cur[0].y-cur[cur.length-1].y)<step*1.2;
          if(closed&&cur.length>2)cur.pop();
          var pts=cur.map(function(p){return [m.a*p.x+m.c*p.y+m.e,m.b*p.x+m.d*p.y+m.f];});
          polys.push({pts:pts,closed:closed&&cur.length>2});total+=pts.length;
        }
        cur=[];
      }
      for(var i=0;i<=n;i++){
        var p=el.getPointAtLength(i*step);
        if(prev&&Math.hypot(p.x-prev.x,p.y-prev.y)>step*1.8+1e-9)flush();
        cur.push({x:p.x,y:p.y});prev=p;
      }
      flush();
    });
    if(!polys.length)throw new Error("No usable lines found in that SVG.");
    if(total>600000)throw new Error("That SVG is too detailed for this device. Simplify it and try again.");
    var x0=1e18,y0=1e18,x1=-1e18,y1=-1e18;
    polys.forEach(function(p){p.pts.forEach(function(q){if(q[0]<x0)x0=q[0];if(q[0]>x1)x1=q[0];if(q[1]<y0)y0=q[1];if(q[1]>y1)y1=q[1];});});
    var bw=x1-x0,bh=y1-y0;
    if(!(bw>0)||!(bh>0))throw new Error("That SVG has no width or height to place.");
    return {name:name,polys:polys,bx:x0,by:y0,bw:bw,bh:bh,texts:texts,shapes:els.length};
  }finally{host.remove();}
}
var cutErr="";
function cutDims(){var c=st.cut;return {w:st.cutW,h:st.cutW*c.bh/c.bw};}
function simplifyPts(pts,tol,closed){
  if(pts.length<4)return pts;
  var keep=new Uint8Array(pts.length);keep[0]=1;keep[pts.length-1]=1;
  var stack=[[0,pts.length-1]];
  while(stack.length){
    var se=stack.pop(),a=se[0],b=se[1];if(b<=a+1)continue;
    var ax=pts[a][0],ay=pts[a][1],bx=pts[b][0],by=pts[b][1],dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy),mx=-1,mi=-1;
    for(var i=a+1;i<b;i++){
      var d=L>1e-12?Math.abs(dy*(pts[i][0]-ax)-dx*(pts[i][1]-ay))/L:Math.hypot(pts[i][0]-ax,pts[i][1]-ay);
      if(d>mx){mx=d;mi=i;}
    }
    if(mx>tol){keep[mi]=1;stack.push([a,mi],[mi,b]);}
  }
  var out=[];for(var j=0;j<pts.length;j++)if(keep[j])out.push(pts[j]);
  return out;
}
// maps the uploaded SVG's lines onto the template (template inches, y down)
function warpCut(g){
  var c=st.cut,d=cutDims(),res=[];
  c.polys.forEach(function(p){
    var out=p.pts.map(function(q){
      var nx=(q[0]-c.bx)/c.bw,ny=(q[1]-c.by)/c.bh;
      var xs=(nx-0.5)*d.w+st.cutX,s=st.cutTop+ny*d.h;
      if(g.type==="rect")return [g.W/2+xs,g.b+s];
      var r=g.flip?g.Rin+s:g.Rout-s;if(r<1e-6)r=1e-6;
      var th=xs/r,x=g.cx+r*Math.sin(th),y=g.cy-r*Math.cos(th);
      if(g.flip)y=g.H-y;
      return [x,y];
    });
    res.push({pts:p.closed?simplifyPts(out.concat([out[0]]),0.0015,true).slice(0,-1):simplifyPts(out,0.0015,false),closed:p.closed});
  });
  return res;
}
function cutExportGeom(){
  var g=geom(st);if(g.error)return g;
  return g;
}
function overlayCut(g,pv,k){
  if(!st.cut)return;
  var ctx=pv.getContext("2d"),polys=warpCut(g);
  ctx.save();ctx.lineWidth=Math.max(1.2,k*0.012);ctx.strokeStyle="#111";ctx.lineJoin="round";ctx.lineCap="round";
  polys.forEach(function(p){
    ctx.beginPath();p.pts.forEach(function(q,i){ctx[i?"lineTo":"moveTo"](q[0]*k,q[1]*k);});
    if(p.closed)ctx.closePath();ctx.stroke();
  });
  ctx.restore();
}
function makeCutSVG(g){
  var r=function(v){return (Math.round(v*10000)/10000).toString();};
  var polys=warpCut(g),d="";
  polys.forEach(function(p){
    d+="M"+p.pts.map(function(q){return r(q[0])+" "+r(q[1]);}).join("L")+(p.closed?"Z":"");
  });
  var outline="";
  if(st.expGuides){var gg=Object.assign({},g);outline="<g id=\"template\" fill=\"none\" stroke=\"#999\" stroke-width=\"0.01\" stroke-dasharray=\"0.06 0.04\">"+svgOutline(g,r)+"</g>\n";}
  return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg xmlns=\"http://www.w3.org/2000/svg\" width=\""+r(g.W)+"in\" height=\""+r(g.H)+"in\" viewBox=\"0 0 "+r(g.W)+" "+r(g.H)+"\">\n"+outline+
    "<g id=\"cut\" fill=\"none\" stroke=\"#000\" stroke-width=\"0.01\" stroke-linejoin=\"round\"><path d=\""+d+"\"/></g>\n</svg>\n";
}
function svgOutline(g,r){
  if(g.type==="rect")return "<rect x=\"0\" y=\"0\" width=\""+r(g.W)+"\" height=\""+r(g.H)+"\"/>";
  var P=function(R,a){return r(g.cx+R*Math.sin(a))+" "+r(g.flip?g.H-(g.cy-R*Math.cos(a)):g.cy-R*Math.cos(a));};
  var L=g.th>PI?1:0,h=g.half,sw=g.flip?0:1,sw2=g.flip?1:0;
  return "<path d=\"M"+P(g.Ro,-h)+"A"+r(g.Ro)+" "+r(g.Ro)+" 0 "+L+" "+sw+" "+P(g.Ro,h)+"L"+P(g.Ri,h)+"A"+r(g.Ri)+" "+r(g.Ri)+" 0 "+L+" "+sw2+" "+P(g.Ri,-h)+"Z\"/>";
}
function makeCutDXF(g){
  var L=[],r=function(v){return (Math.round(v*10000)/10000).toString();};
  function add(c,v){L.push(String(c));L.push(String(v));}
  add(0,"SECTION");add(2,"ENTITIES");
  warpCut(g).forEach(function(p){
    add(0,"POLYLINE");add(8,"CUT");add(66,1);add(70,p.closed?1:0);
    p.pts.forEach(function(q){add(0,"VERTEX");add(8,"CUT");add(10,r(q[0]));add(20,r(g.H-q[1]));add(30,0);});
    add(0,"SEQEND");add(8,"CUT");
  });
  add(0,"ENDSEC");add(0,"EOF");
  return L.join("\n")+"\n";
}
function cutInfo(g){
  var el=$("cutInfo"),on=!!st.cut;
  ["bCutSvg","bCutDxf"].forEach(function(id){var b=$(id);if(b)b.disabled=!on||!!(g&&g.error);});
  var cl=$("cutClear");if(cl)cl.hidden=!on;
  var nm=$("cutName");if(nm)nm.textContent=on?st.cut.name:"Choose an SVG";
  if(!el)return;
  if(cutErr){el.textContent=cutErr;return;}
  if(!on){el.textContent="";return;}
  var d=cutDims(),notes=[];
  notes.push("Cut shape: "+fmt(d.w)+" × "+fnum(d.h)+" "+st.unit+" on the cup, "+st.cut.shapes+" shape"+(st.cut.shapes===1?"":"s")+".");
  if(g&&!g.error){
    var Cm=Math.min(g.Ctop,g.Cbot);
    if(d.w>Cm*0.99)notes.push("It is wider than the cup, so the ends will overlap.");
    if(st.cutTop+d.h>g.Hs+0.001)notes.push("It runs past the bottom of the print area.");
    if(st.cutTop<0)notes.push("It starts above the print area.");
  }
  if(st.cut.texts)notes.push("Text in the SVG is skipped. Convert text to outlines first.");
  el.textContent=notes.join(" ");
}
async function loadCut(file){
  if(file.size>6e6){st.cut=null;cutErr="That SVG is over 6 MB. Simplify it and try again.";writeInputs();return;}
  try{
    var text=await file.text();
    st.cut=parseCutSvg(text,file.name);cutErr="";
    var g=geom(st);
    if(!g.error){ // sensible starting size: about a third of the way round, centered under the top
      var C=Math.min(g.Ctop,g.Cbot),Hs=g.Hs,ar=st.cut.bh/st.cut.bw;
      var w=Math.min(C*0.35,(Hs*0.7)/ar);st.cutW=Math.max(0.5,Math.round(w*20)/20);
      st.cutTop=Math.max(0,Math.round((Hs-st.cutW*ar)/2*20)/20);st.cutX=0;
    }
    writeInputs();update();
  }catch(e){st.cut=null;cutErr=e&&e.message?e.message:"Couldn't read that SVG.";writeInputs();update();}
}
function bindCut(){
  var f=$("cutFile");if(!f)return;
  f.addEventListener("change",function(){var x=this.files&&this.files[0];if(x)loadCut(x);this.value="";});
  var dz=$("cutDrop");
  if(dz){["dragenter","dragover"].forEach(function(ev){dz.addEventListener(ev,function(e){e.preventDefault();dz.classList.add("over");});});
    ["dragleave","drop"].forEach(function(ev){dz.addEventListener(ev,function(e){e.preventDefault();dz.classList.remove("over");});});
    dz.addEventListener("drop",function(e){var x=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];if(x)loadCut(x);});}
  ["cutW","cutTop","cutX"].forEach(function(id){$(id).addEventListener("input",function(){readInputs();update();});});
  $("cutClear").addEventListener("click",function(){st.cut=null;cutErr="";writeInputs();update();});
  $("bCutSvg").addEventListener("click",function(){
    var g=geom(st);if(g.error||!st.cut)return;
    if(window.TWFX)TWFX.quick(this,"Cut SVG");download(new Blob([makeCutSVG(g)],{type:"image/svg+xml"}),"taperwrap-cut-"+slug()+"-"+g.W.toFixed(2)+"x"+g.H.toFixed(2)+"in.svg");
  });
  $("bCutDxf").addEventListener("click",function(){
    var g=geom(st);if(g.error||!st.cut)return;
    if(window.TWFX)TWFX.quick(this,"Cut DXF");download(new Blob([makeCutDXF(g)],{type:"application/dxf"}),"taperwrap-cut-"+slug()+"-"+g.W.toFixed(2)+"x"+g.H.toFixed(2)+"in.dxf");
  });
}

/* ---------- inputs ---------- */
function writeInputs(){
  $("preset").value=PRESETS[st.preset]?st.preset:"custom";$("unit").value=st.unit;
  setField("top",st.top,true);setField("bot",st.bot,true);setField("h",st.h,false);setField("bleed",st.bleed,false);setField("overlap",st.overlap,false);
  setField("dtW",st.dtW,false);setField("dtTop",st.dtTop,false);setField("dtX",st.dtX,false);
  if($("cutW")){setField("cutW",st.cutW,false);setField("cutTop",st.cutTop,false);setField("cutX",st.cutX,false);}
  $("fit").value=st.fit;$("dpi").value=String(st.dpi);$("mirror").checked=st.mirror;$("guides").checked=st.guides;
  $("page").value=st.page;if($("copies"))$("copies").value=st.copies;$("expGuides").checked=st.expGuides;
  document.querySelectorAll("[data-shape]").forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.shape===st.shape));});
  document.querySelectorAll("[data-meas]").forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.meas===(diamMode()?"diam":"circ")));});
  document.querySelectorAll("[data-place]").forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.place===st.place));});
  document.querySelectorAll("[data-layout]").forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.layout===st.layout));});
  document.querySelectorAll("[data-fmt]").forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.fmt===st.fmt));});
  document.querySelectorAll("[data-bg]").forEach(function(b){b.setAttribute("aria-pressed",String(+b.dataset.bg===st.bg));});
  document.querySelectorAll("[data-view]").forEach(function(b){var on=b.dataset.view===st.view;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;});
  ["flat","3d","mockup"].forEach(function(v){var p=$("pane-"+v);if(p)p.hidden=v!==st.view;});
  $("botField").hidden=st.shape!=="tapered";
  $("measField").hidden=!!st.mug;
  var d=diamMode(),tp=st.shape==="tapered";
  $("topLbl").textContent=st.mug?"Print width":(d?(tp?"Top diameter":"Diameter"):(tp?"Top circumference":"Circumference"));
  $("botLbl").textContent=d?"Bottom diameter":"Bottom circumference";
  $("decalFields").hidden=st.place!=="decal";
  $("clearImg").hidden=!st.src;$("fileName").textContent=st.src?(st.srcName||"Your design"):"Choose an image";
  cutInfo(geom(st));
}
function readInputs(){
  var t=fromField("top",true),b=fromField("bot",true);
  st.top=t;st.bot=b;st.h=fromField("h",false);st.bleed=fromField("bleed",false);st.overlap=fromField("overlap",false);
  if(!(st.bleed>=0))st.bleed=0;if(!(st.overlap>=0))st.overlap=0;
  var w=fromField("dtW",false);if(w>0)st.dtW=w;var dt=fromField("dtTop",false);st.dtTop=isFinite(dt)?dt:0;var dx=fromField("dtX",false);st.dtX=isFinite(dx)?dx:0;
  if($("cutW")){var cw=fromField("cutW",false);if(cw>0)st.cutW=cw;var ct=fromField("cutTop",false);st.cutTop=isFinite(ct)?ct:0;var cx=fromField("cutX",false);st.cutX=isFinite(cx)?cx:0;}
}
function loadImage(file){
  var url=URL.createObjectURL(file),img=new Image();
  img.onload=function(){
    var max=4000,sc=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
    var c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.naturalWidth*sc));c.height=Math.max(1,Math.round(img.naturalHeight*sc));
    var x=c.getContext("2d");x.drawImage(img,0,0,c.width,c.height);
    try{st.src=x.getImageData(0,0,c.width,c.height);st.srcName=file.name;st.recipe=null;}catch(e){st.src=null;setErr("Couldn't read that image.");}
    URL.revokeObjectURL(url);writeInputs();update();
  };
  img.onerror=function(){setErr("That file isn't an image this browser can open.");URL.revokeObjectURL(url);};
  img.src=url;
}
function bindInputs(){
  $("preset").addEventListener("change",function(){
    if(this.value==="custom"){st.preset="custom";st.mug=false;}else applyPreset(this.value);
    writeInputs();update();
  });
  document.querySelectorAll("[data-shape]").forEach(function(b){b.addEventListener("click",function(){
    readInputs();st.shape=b.dataset.shape;st.mug=false;
    if(st.shape==="tapered"&&!(st.bot>0&&st.bot!==st.top))st.bot=Math.round(st.top*0.92*1000)/1000;
    st.preset="custom";writeInputs();update();
  });});
  document.querySelectorAll("[data-meas]").forEach(function(b){b.addEventListener("click",function(){readInputs();st.meas=b.dataset.meas;writeInputs();update();});});
  document.querySelectorAll("[data-place]").forEach(function(b){b.addEventListener("click",function(){st.place=b.dataset.place;writeInputs();update();});});
  document.querySelectorAll("[data-layout]").forEach(function(b){b.addEventListener("click",function(){st.layout=b.dataset.layout;writeInputs();update();});});
  document.querySelectorAll("[data-fmt]").forEach(function(b){b.addEventListener("click",function(){st.fmt=b.dataset.fmt;writeInputs();update();});});
  document.querySelectorAll("[data-bg]").forEach(function(b){b.addEventListener("click",function(){st.bg=+b.dataset.bg;writeInputs();update();});});
  document.querySelectorAll("[data-view]").forEach(function(b){b.addEventListener("click",function(){st.view=b.dataset.view;writeInputs();update();});
    b.addEventListener("keydown",function(e){var order=["flat","3d","mockup"],i=order.indexOf(st.view);if(e.key==="ArrowRight")i=(i+1)%3;else if(e.key==="ArrowLeft")i=(i+2)%3;else return;st.view=order[i];writeInputs();update();var nb=document.querySelector("[data-view=\""+order[i]+"\"]");if(nb)nb.focus();});});
  $("unit").addEventListener("change",function(){readInputs();st.unit=this.value;writeInputs();update();});
  ["top","bot","h","bleed","overlap","dtW","dtTop","dtX"].forEach(function(id){$(id).addEventListener("input",function(){
    readInputs();if(id==="top"||id==="bot"||id==="h"){st.preset="custom";$("preset").value="custom";}update();});});
  $("fit").addEventListener("change",function(){st.fit=this.value;update();});
  $("dpi").addEventListener("change",function(){st.dpi=+this.value;update();});
  $("mirror").addEventListener("change",function(){st.mirror=this.checked;update();});
  $("guides").addEventListener("change",function(){st.guides=this.checked;update();});
  $("page").addEventListener("change",function(){st.page=this.value;savePrefs();});
  if($("copies"))$("copies").addEventListener("change",function(){st.copies=this.value;savePrefs();});
  $("expGuides").addEventListener("change",function(){st.expGuides=this.checked;savePrefs();});
  $("file").addEventListener("change",function(){var f=this.files&&this.files[0];if(f)loadImage(f);});
  var dz=$("drop");
  if(dz){["dragenter","dragover"].forEach(function(ev){dz.addEventListener(ev,function(e){e.preventDefault();dz.classList.add("over");});});
    ["dragleave","drop"].forEach(function(ev){dz.addEventListener(ev,function(e){e.preventDefault();dz.classList.remove("over");});});
    dz.addEventListener("drop",function(e){var f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];if(f)loadImage(f);});}
  document.querySelectorAll("[data-sample]").forEach(function(b){b.addEventListener("click",function(){
    readInputs();var g=geom(st);if(g.error)return;st.sampleKind=b.dataset.sample;st.src=sampleFor(g);st.srcName="Sample: "+b.textContent.trim();st.recipe=null;writeInputs();update();});});
  $("clearImg").addEventListener("click",function(){st.src=null;st.srcName="";st.recipe=null;$("file").value="";writeInputs();update();});
  $("bSave").addEventListener("click",saveProject);$("bLoad").addEventListener("click",loadProject);$("bDelSaved").addEventListener("click",deleteProject);$("bShare").addEventListener("click",copyShare);
  var sb=$("spinBtn");if(sb)sb.addEventListener("click",function(){if(view3d){view3d.auto=!view3d.auto;view3d.userTouched=false;sb.setAttribute("aria-pressed",String(view3d.auto));sb.textContent=view3d.auto?"Pause spin":"Spin";}});
  window.addEventListener("resize",update);
  if(window.matchMedia)window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",update);
}

var hero=null,view3d=null;
async function init(){
  bindBlank();
  if(!$("preset"))return;
  try{await applyHash();}catch(e){}
  var he=$("hero3d");
  if(he){hero=makeViewer(he,{yaw:0.5,pitch:0.2,scale:1.5,showTaper:true});if(st.mug)hero.yaw=0.5;}
  var c3=$("c3d");
  if(c3){view3d=makeViewer(c3,{yaw:st.mug?0.5:(st.place==="decal"?0:0.4),pitch:0.2,scale:1.5});view3d.needsView="3d";}
  writeInputs();bindInputs();bindDownloads();bindDesigner();bindCut();refreshSaved();
  try{await applyDeepDesign();}catch(e){}
  update();
  requestAnimationFrame(loop);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
async function applyDeepDesign(){
  if(location.hash.indexOf("#s=")===0||st.src)return;
  var id=TW.design,m=/[?&]design=([a-z0-9]+)/.exec(location.search);if(m)id=m[1];
  if(!id)return;
  var t=TEMPLATES.filter(function(x){return x.id===id;})[0];if(!t)return;
  D=JSON.parse(JSON.stringify(t));await loadFonts();
  var d=designDims(),c=drawDesign(D,d.W,d.H);
  st.src=c.getContext("2d").getImageData(0,0,d.W,d.H);st.srcName="Made here: "+(D.text||"design");st.recipe=JSON.parse(JSON.stringify(D));
  writeInputs();
}
async function tplPreview(id,w,h){
  var t=TEMPLATES.filter(function(x){return x.id===id;})[0];if(!t)return null;
  await loadFonts();return drawDesign(t,w,h).toDataURL("image/png");
}
window.__TW={st:st,geom:geom,makeDXF:makeDXF,tplPreview:tplPreview,TEMPLATES:TEMPLATES};
})();
