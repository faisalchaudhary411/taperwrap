/* TaperWrap motion layer. Pure browser code, no libraries, nothing is sent anywhere.
   Effects: search expand, skeleton handoff, tab pill glide, toggle squash, origin-aware menus,
   magnetic buttons, button to progress, velocity tilt, hold to confirm, liquid heart, Cuppy toast. */
(function(){
"use strict";
var doc=document,root=doc.documentElement;
var RM=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
var FINE=window.matchMedia&&matchMedia("(hover: hover) and (pointer: fine)").matches;
var script=doc.currentScript;
var BASE=script&&script.src?script.src.replace(/[^\/]*$/,"").replace(/\?.*$/,""):"/";
if(BASE.indexOf("?")>-1)BASE=BASE.split("?")[0].replace(/[^\/]*$/,"");
function $(s,r){return (r||doc).querySelector(s);}
function $$(s,r){return Array.prototype.slice.call((r||doc).querySelectorAll(s));}
function el(t,c,h){var e=doc.createElement(t);if(c)e.className=c;if(h!==undefined)e.innerHTML=h;return e;}
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
root.classList.add("fx");

/* ---------- Cuppy toast ---------- */
var toastEl,toastT,lines=["Downloaded. Nice wrap!","Saved to your downloads.","Fresh template, ready to print."],li=0;
function toast(msg){
  if(!toastEl){
    toastEl=el("div","fx-toast","<img src=\""+BASE+"logo.svg\" alt=\"\" width=\"34\" height=\"34\"><span></span>");
    toastEl.setAttribute("role","status");toastEl.setAttribute("aria-live","polite");doc.body.appendChild(toastEl);
  }
  toastEl.lastChild.textContent=msg;
  toastEl.classList.remove("on");void toastEl.offsetWidth;toastEl.classList.add("on");
  clearTimeout(toastT);toastT=setTimeout(function(){toastEl.classList.remove("on");},2600);
}

/* ---------- 10. Liquid heart ---------- */
var HEART="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";
var HID=0;
function heart(on){
  var id="tw-lh"+(++HID),s=el("span","lheart"+(on?" on":""));
  var drops="";for(var i=0;i<6;i++){var a=(i/6)*Math.PI*2;drops+="<i class=\"drop\" style=\"--dx:"+Math.round(Math.cos(a)*18)+"px;--dy:"+Math.round(Math.sin(a)*18-4)+"px\"></i>";}
  s.innerHTML="<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><defs><clipPath id=\""+id+"\"><path d=\""+HEART+"\"/></clipPath></defs>"+
    "<g clip-path=\"url(#"+id+")\"><g class=\"lh-fill\"><g class=\"lh-wave\"><path d=\"M-24 1q6-4 12 0t12 0t12 0t12 0t12 0t12 0V30H-24z\" fill=\"#e89b1e\"/></g></g></g>"+
    "<path class=\"lh-line\" d=\""+HEART+"\"/></svg>"+drops;
  return s;
}
function setHeart(h,on,burst){
  h.classList.toggle("on",!!on);
  if(burst&&!RM){h.classList.remove("pop");void h.offsetWidth;h.classList.add("pop");setTimeout(function(){h.classList.remove("pop");},800);}
}

/* ---------- 7. Button to progress ---------- */
var prog=typeof WeakMap==="function"?new WeakMap():null,failed=false;
function start(b,label){
  if(!b||(prog&&prog.get(b)))return;
  failed=false;
  var st={label:label!==undefined?label:b.textContent,t0:Date.now(),p:8,timer:null};
  prog&&prog.set(b,st);
  b.style.setProperty("--w",b.offsetWidth+"px");
  b.disabled=true;b.textContent=st.label;
  b.setAttribute("data-fx-label",RM?"Working…":"Preparing…");
  b.classList.remove("fx-done","fx-fail");b.classList.add("fx-prog");
  b.style.setProperty("--p",st.p+"%");
  if(!RM){st.timer=setInterval(function(){st.p+=(88-st.p)*0.16;b.style.setProperty("--p",st.p.toFixed(1)+"%");},120);}
}
function finish(b,label){
  var st=prog&&prog.get(b);
  if(!st){b.disabled=false;b.textContent=label;return;}
  var wait=RM?0:Math.max(0,650-(Date.now()-st.t0)),bad=failed;
  setTimeout(function(){
    clearInterval(st.timer);
    b.style.setProperty("--p","100%");
    b.setAttribute("data-fx-label",bad?"Try again":"\u2713 Done");
    b.classList.add(bad?"fx-fail":"fx-done");
    if(!bad){toast(lines[li++%lines.length]);}
    setTimeout(function(){
      b.classList.remove("fx-prog","fx-done","fx-fail");b.style.removeProperty("--p");b.style.removeProperty("--w");
      b.removeAttribute("data-fx-label");b.disabled=false;b.textContent=label!==undefined?label:st.label;
      prog.delete(b);
    },RM?900:1300);
  },wait);
}
function quick(b,label){start(b,label);setTimeout(function(){finish(b,label);},120);}
function markFail(){failed=true;}
window.TWFX={start:start,finish:finish,quick:quick,fail:markFail,toast:toast,heart:heart,setHeart:setHeart};

/* ---------- 9. Hold to confirm ---------- */
var HOLD_MS=750;
var HOLD_IDS={clearImg:"remove this design",cutClear:"remove this cut file",bDelSaved:"delete this saved design"};
function holdSetup(){
  Object.keys(HOLD_IDS).forEach(function(id){
    var b=doc.getElementById(id);if(!b)return;
    b.setAttribute("data-hold",HOLD_IDS[id]);
    b.setAttribute("aria-description","Press and hold to confirm");
    b.title="Press and hold to "+HOLD_IDS[id];
  });
}
var holding=null;
function holdStart(b){
  if(holding||b.disabled)return;
  var t0=performance.now(),h={b:b,raf:0};holding=h;b.classList.add("holding");
  (function tick(now){
    var p=clamp(((now||performance.now())-t0)/HOLD_MS,0,1);b.style.setProperty("--hold",p);
    if(p>=1){holdDone(h);return;}
    h.raf=requestAnimationFrame(tick);
  })();
}
function holdStop(){
  if(!holding)return;var h=holding;holding=null;cancelAnimationFrame(h.raf);
  h.b.classList.remove("holding");
  var b=h.b;(function back(v){v=Math.max(0,v-0.12);b.style.setProperty("--hold",v);if(v>0)requestAnimationFrame(function(){back(v);});})(parseFloat(b.style.getPropertyValue("--hold"))||0);
}
function holdDone(h){
  holding=null;var b=h.b;b.classList.remove("holding");b.style.setProperty("--hold",0);
  b.__ok=true;b.__last=Date.now();
  b.click();b.__ok=false;
}
doc.addEventListener("click",function(e){
  var b=e.target.closest&&e.target.closest("[data-hold]");if(!b)return;
  if(b.__ok)return;
  e.stopImmediatePropagation();e.preventDefault();
  if(b.__last&&Date.now()-b.__last<900)return;
  if(!RM){b.classList.remove("shake");void b.offsetWidth;b.classList.add("shake");setTimeout(function(){b.classList.remove("shake");},450);}
  toast("Press and hold to "+b.getAttribute("data-hold"));
},true);
doc.addEventListener("pointerdown",function(e){
  var b=e.target.closest&&e.target.closest("[data-hold]");if(!b||(e.button&&e.button!==0))return;
  holdStart(b);
});
["pointerup","pointercancel","pointerleave"].forEach(function(t){doc.addEventListener(t,function(e){if(holding&&(t!=="pointerleave"||e.target===holding.b))holdStop();},true);});
doc.addEventListener("contextmenu",function(e){if(e.target.closest&&e.target.closest("[data-hold]"))e.preventDefault();});
doc.addEventListener("keydown",function(e){
  if((e.key==="Enter"||e.key===" ")&&!e.repeat){var b=e.target.closest&&e.target.closest("[data-hold]");if(b){holdStart(b);}}
});
doc.addEventListener("keyup",function(e){if(e.key==="Enter"||e.key===" "){holdStop();}});

/* ---------- 4. Toggle squash ---------- */
doc.addEventListener("change",function(e){
  var i=e.target;if(!i||i.type!=="checkbox"||!i.closest(".check"))return;
  i.classList.remove("sq");void i.offsetWidth;i.classList.add("sq");
  setTimeout(function(){i.classList.remove("sq");},560);
});

/* ---------- 3. Tab pill glide ---------- */
function glide(host,active,hover){
  if(host.__glide)return;host.__glide=1;
  host.classList.add("fx-glide-host");
  var g=el("i","fx-glide first");g.setAttribute("aria-hidden","true");host.insertBefore(g,host.firstChild);
  var target=null;
  function place(b){
    if(!b||!b.offsetWidth){g.classList.remove("on");return;}
    var hr=host.getBoundingClientRect(),r=b.getBoundingClientRect();
    var x=r.left-hr.left-host.clientLeft+host.scrollLeft,y=r.top-hr.top-host.clientTop+host.scrollTop;
    g.style.width=r.width+"px";g.style.height=r.height+"px";g.style.transform="translate("+x+"px,"+y+"px)";g.classList.add("on");
  }
  function sync(){target=active(host);place(target);}
  sync();requestAnimationFrame(function(){g.classList.remove("first");});
  if(window.MutationObserver)new MutationObserver(sync).observe(host,{attributes:true,subtree:true,attributeFilter:["aria-selected","aria-pressed","aria-current","hidden"]});
  if(window.ResizeObserver)new ResizeObserver(sync).observe(host);
  window.addEventListener("resize",sync);
  if(doc.fonts&&doc.fonts.ready)doc.fonts.ready.then(sync);
  if(hover&&FINE){
    host.addEventListener("pointerover",function(e){var b=e.target.closest&&e.target.closest(hover);if(b&&host.contains(b))place(b);});
    host.addEventListener("pointerleave",function(){place(target);});
    host.addEventListener("focusin",function(e){var b=e.target.closest&&e.target.closest(hover);if(b)place(b);});
    host.addEventListener("focusout",function(){place(target);});
  }
}
function glideSetup(){
  $$(".tabs[role=tablist]").forEach(function(h){glide(h,function(x){return $("button[aria-selected=true]",x);});});
  $$(".seg").forEach(function(h){glide(h,function(x){return $("button[aria-pressed=true]",x);});});
  $$(".tw-nav-links").forEach(function(h){glide(h,function(x){return $("a[aria-current=page],button.fx-menu-btn[aria-expanded=true]",x);},".tw-nav-pill");});
}

/* ---------- 2. Skeleton handoff ---------- */
function skelImg(img){
  if(img.__sk||(img.complete&&img.naturalWidth))return;
  if(img.closest(".tw-brand,.fx-toast,.fx-results"))return;
  img.__sk=1;img.classList.add("fx-skel");
  function done(ok){img.classList.remove("fx-skel");if(ok&&!RM){img.classList.add("fx-in");setTimeout(function(){img.classList.remove("fx-in");},700);}}
  img.addEventListener("load",function(){done(true);},{once:true});
  img.addEventListener("error",function(){done(false);},{once:true});
}
function skelSetup(){
  $$("img").forEach(skelImg);
  if(window.MutationObserver)new MutationObserver(function(ms){
    ms.forEach(function(m){Array.prototype.forEach.call(m.addedNodes,function(n){
      if(n.nodeType!==1)return;if(n.tagName==="IMG")skelImg(n);else if(n.querySelectorAll)$$("img",n).forEach(skelImg);
    });});
  }).observe(doc.body,{childList:true,subtree:true});
  var st=$(".stage3d");
  if(st){
    st.classList.add("fx-skel-box");
    var fin=function(){requestAnimationFrame(function(){requestAnimationFrame(function(){st.classList.add("done");});});};
    if(doc.fonts&&doc.fonts.ready)doc.fonts.ready.then(fin);else fin();
    setTimeout(function(){st.classList.add("done");},3000);
  }
}

/* ---------- 5. Origin-aware menus ---------- */
var openPop=null;
function popPlace(btn,pop){
  var r=btn.getBoundingClientRect(),vw=window.innerWidth,w=Math.min(460,vw-16);
  pop.style.width=w+"px";
  var left=clamp(r.left+r.width/2-w/2,8,vw-w-8);
  pop.style.left=left+"px";pop.style.top=(r.bottom+10)+"px";
  pop.style.transformOrigin=(r.left+r.width/2-left)+"px 0";
}
function popOpen(btn,pop){
  if(openPop)popClose();
  popPlace(btn,pop);pop.classList.add("open");btn.setAttribute("aria-expanded","true");openPop={b:btn,p:pop};
}
function popClose(){
  if(!openPop)return;openPop.p.classList.remove("open");openPop.b.setAttribute("aria-expanded","false");openPop=null;
}
doc.addEventListener("pointerdown",function(e){if(openPop&&!openPop.p.contains(e.target)&&!openPop.b.contains(e.target))popClose();});
doc.addEventListener("keydown",function(e){if(e.key==="Escape"&&openPop){var b=openPop.b;popClose();b.focus();}});
window.addEventListener("resize",function(){if(openPop)popPlace(openPop.b,openPop.p);});
window.addEventListener("scroll",function(){if(openPop&&!openPop.b.closest(".tw-nav-links"))popClose();},{passive:true});
function menuSetup(){
  var pop=doc.getElementById("fx-sizes"),links=$(".tw-nav-links");
  if(!pop||!links)return;
  var b=el("button","tw-nav-pill fx-menu-btn","Sizes");b.type="button";b.setAttribute("aria-haspopup","dialog");b.setAttribute("aria-expanded","false");b.setAttribute("aria-controls","fx-sizes");
  var ref=$("a[href$=\"tumbler-template-size-chart/\"]",links);
  if(ref)links.replaceChild(b,ref);else links.appendChild(b);
  b.addEventListener("click",function(){if(openPop&&openPop.b===b)popClose();else popOpen(b,pop);});
  pop.addEventListener("click",function(e){if(e.target.closest("a"))popClose();});
}
function dialogSetup(){
  var dlg=doc.getElementById("designer");if(!dlg)return;
  var trig=null;
  doc.addEventListener("click",function(e){var t=e.target.closest&&e.target.closest("#openDesigner");if(t)trig=t;},true);
  dlg.classList.add("fx-from");
  if(window.MutationObserver)new MutationObserver(function(){
    if(dlg.open&&trig){var r=dlg.getBoundingClientRect(),t=trig.getBoundingClientRect();
      dlg.style.transformOrigin=(t.left+t.width/2-r.left)+"px "+(t.top+t.height/2-r.top)+"px";}
  }).observe(dlg,{attributes:true,attributeFilter:["open"]});
}

/* ---------- 1. Search expand ---------- */
var IDX=null,idxP=null;
function loadIdx(){
  if(IDX)return Promise.resolve(IDX);
  if(!idxP)idxP=fetch(BASE+"search-index.json").then(function(r){return r.json();}).then(function(j){IDX=j;return j;});
  return idxP;
}
function norm(s){return String(s).toLowerCase().replace(/(\d)\s*(oz|ounces?)\b/g,"$1 oz").replace(/[^a-z0-9. ]+/g," ").replace(/\s+/g," ").trim();}
function rank(q){
  var toks=norm(q).split(" ").filter(Boolean);
  if(!toks.length)return IDX.filter(function(x){return x.p;}).slice(0,6);
  var out=[];
  IDX.forEach(function(it){
    var s=0,t=norm(it.t),ok=true;
    toks.forEach(function(k){
      if(!ok)return;var i=t.indexOf(k);
      if(i===0)s+=6;else if(i>0)s+=4;
      else if(it.k.indexOf(k)>-1)s+=1.5;else ok=false;
    });
    if(ok&&s>0)out.push([s+(it.p?0.5:0),it]);
  });
  out.sort(function(a,b){return b[0]-a[0];});
  return out.slice(0,7).map(function(x){return x[1];});
}
function mark(text,q){
  var toks=norm(q).split(" ").filter(function(k){return k.length>1;}),out=esc(text);
  toks.forEach(function(k){out=out.replace(new RegExp("("+k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+")","ig"),"<mark>$1</mark>");});
  return out;
}
function searchSetup(){
  var inner=$(".tw-nav-inner");if(!inner||doc.querySelector(".fx-search"))return;
  var wrap=el("div","fx-search",
    "<form class=\"fx-search-form\" role=\"search\" action=\"#\"><button type=\"button\" class=\"fx-search-btn\" aria-label=\"Search TaperWrap\" aria-expanded=\"false\">"+
    "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\"><circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"M15.5 15.5L21 21\"/></svg></button>"+
    "<input type=\"search\" placeholder=\"Search sizes, guides, tools\" aria-label=\"Search TaperWrap\" autocomplete=\"off\" enterkeyhint=\"search\"></form>"+
    "<div class=\"fx-results\" role=\"listbox\" aria-label=\"Search results\"></div>");
  inner.appendChild(wrap);
  var btn=$(".fx-search-btn",wrap),inp=$("input",wrap),box=$(".fx-results",wrap),form=$("form",wrap),sel=-1,items=[];
  function isOpen(){return wrap.classList.contains("open");}
  function render(){
    var q=inp.value;
    if(!IDX){box.innerHTML="<div class=\"sk\"></div><div class=\"sk\"></div><div class=\"sk\"></div>";box.classList.add("has");return;}
    items=rank(q);sel=items.length?0:-1;
    if(!items.length){
      box.innerHTML="<div class=\"none\"><img src=\""+BASE+"logo.svg\" alt=\"\">Nothing matched. Try a size like <strong>20 oz</strong>, or a word like <strong>mug</strong> or <strong>decal</strong>.</div>";
    }else{
      box.innerHTML=items.map(function(it,i){
        return "<a role=\"option\" href=\""+BASE+it.u+"\""+(i===0?" class=\"sel\"":"")+"><b>"+mark(it.t,q)+"</b><span>"+esc(it.d)+"</span></a>";
      }).join("");
    }
    box.classList.add("has");
  }
  function open(){
    if(isOpen())return;wrap.classList.add("open");inner.classList.add("fx-open-search");btn.setAttribute("aria-expanded","true");
    if(openPop)popClose();
    render();setTimeout(function(){inp.focus();},RM?0:120);
    if(!IDX)loadIdx().then(function(){if(isOpen())render();},function(){box.innerHTML="<div class=\"none\">Search isn't available right now.</div>";});
  }
  function close(){
    if(!isOpen())return;wrap.classList.remove("open");inner.classList.remove("fx-open-search");btn.setAttribute("aria-expanded","false");
    box.classList.remove("has");inp.value="";inp.blur();
  }
  btn.addEventListener("click",function(){if(isOpen()){if(inp.value)inp.focus();else close();}else open();});
  inp.addEventListener("input",render);
  form.addEventListener("submit",function(e){e.preventDefault();var a=$("a.sel",box)||$("a",box);if(a)location.href=a.href;});
  inp.addEventListener("keydown",function(e){
    var as=$$("a",box);
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){
      e.preventDefault();if(!as.length)return;sel=(sel+(e.key==="ArrowDown"?1:-1)+as.length)%as.length;
      as.forEach(function(a,i){a.classList.toggle("sel",i===sel);});as[sel].scrollIntoView({block:"nearest"});
    }
  });
  doc.addEventListener("keydown",function(e){
    if(e.key==="Escape"&&isOpen()){close();btn.focus();}
    else if(e.key==="/"&&!isOpen()&&!/^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName||""))&&!e.target.isContentEditable&&!e.ctrlKey&&!e.metaKey){e.preventDefault();open();}
  });
  doc.addEventListener("pointerdown",function(e){if(isOpen()&&!wrap.contains(e.target))close();});
  box.addEventListener("click",function(e){if(e.target.closest("a"))close();});
}

/* ---------- 6. Magnetic buttons ---------- */
function magSetup(){
  if(!FINE||RM)return;
  var mags=$$(".tw-btn-primary,.tw-btn-secondary,.cta,#openDesigner,.fx-search-btn");
  mags.forEach(function(b){b.classList.add("fx-mag");});
  var ticking=false,ev=null;
  function run(){
    ticking=false;if(!ev)return;
    mags.forEach(function(b){
      var r=b.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;
      var cx=r.left+r.width/2,cy=r.top+r.height/2,dx=ev.clientX-cx,dy=ev.clientY-cy,rad=Math.max(r.width,r.height)/2+70,d=Math.hypot(dx,dy);
      if(d<rad){
        var k=1-d/rad;b.classList.add("fx-near");
        b.style.setProperty("--mx",clamp(dx*0.34*(0.4+k),-11,11).toFixed(1)+"px");
        b.style.setProperty("--my",clamp(dy*0.34*(0.4+k),-9,9).toFixed(1)+"px");
        b.__near=1;
      }else if(b.__near){b.__near=0;b.classList.remove("fx-near");b.style.setProperty("--mx","0px");b.style.setProperty("--my","0px");}
    });
  }
  doc.addEventListener("pointermove",function(e){if(e.pointerType!=="mouse")return;ev=e;if(!ticking){ticking=true;requestAnimationFrame(run);}},{passive:true});
  doc.addEventListener("pointerleave",function(){mags.forEach(function(b){b.__near=0;b.classList.remove("fx-near");b.style.setProperty("--mx","0px");b.style.setProperty("--my","0px");});});
}

/* ---------- 8. Velocity tilt ---------- */
function tiltSetup(){
  if(RM)return;
  $$(".tw-preset-card,.dgwrap").forEach(function(c){
    c.classList.add("fx-tilt");
    var vx=0,vy=0,lx=null,ly=0,lt=0,rx=0,ry=0,raf=0,press=null;
    function tick(){
      var tx,ty;
      if(press){tx=press.rx;ty=press.ry;}else{tx=clamp(-vy*16,-11,11);ty=clamp(vx*16,-13,13);vx*=0.86;vy*=0.86;}
      rx+=(tx-rx)*0.2;ry+=(ty-ry)*0.2;
      c.style.setProperty("--rx",rx.toFixed(2)+"deg");c.style.setProperty("--ry",ry.toFixed(2)+"deg");
      if(!press&&Math.abs(rx)<0.05&&Math.abs(ry)<0.05&&Math.abs(vx)<0.003&&Math.abs(vy)<0.003){
        c.style.setProperty("--rx","0deg");c.style.setProperty("--ry","0deg");c.classList.remove("fx-tilting");raf=0;return;
      }
      raf=requestAnimationFrame(tick);
    }
    function go(){c.classList.add("fx-tilting");if(!raf)raf=requestAnimationFrame(tick);}
    c.addEventListener("pointermove",function(e){
      if(e.pointerType==="touch")return;
      if(lx!==null&&e.timeStamp-lt<120){var dt=Math.max(8,e.timeStamp-lt);vx=vx*0.55+((e.clientX-lx)/dt)*0.45;vy=vy*0.55+((e.clientY-ly)/dt)*0.45;}
      lx=e.clientX;ly=e.clientY;lt=e.timeStamp;go();
    },{passive:true});
    c.addEventListener("pointerleave",function(e){if(e.pointerType!=="touch"){lx=null;}});
    c.addEventListener("pointerdown",function(e){
      if(e.pointerType!=="touch")return;
      var r=c.getBoundingClientRect();
      press={ry:clamp(((e.clientX-r.left)/r.width-0.5)*16,-8,8),rx:clamp(-((e.clientY-r.top)/r.height-0.5)*16,-8,8)};go();
    },{passive:true});
    ["pointerup","pointercancel"].forEach(function(t){c.addEventListener(t,function(){press=null;go();},{passive:true});});
  });
}

/* ---------- 10. Liquid heart: save button + favorite designs ---------- */
var FAVKEY="twfav";
function favLoad(){try{return JSON.parse(localStorage.getItem(FAVKEY)||"[]")||[];}catch(e){return [];}}
function favSave(a){try{localStorage.setItem(FAVKEY,JSON.stringify(a));}catch(e){}}
function heartSetup(){
  var save=doc.getElementById("bSave");
  if(save){
    var h=heart(false);save.insertBefore(h,save.firstChild);
    save.addEventListener("click",function(){
      setHeart(h,true,true);
      setTimeout(function(){setHeart(h,false,false);},2200);
    });
  }
  var wraps=$$(".dgwrap");
  if(!wraps.length)return;
  var favs=favLoad(),bar=el("div","fx-favbar"),count;
  var tgl=el("button","","");tgl.type="button";tgl.setAttribute("aria-pressed","false");
  var th=heart(false);tgl.appendChild(th);tgl.appendChild(doc.createTextNode(" Favorites "));count=el("span","","0");tgl.appendChild(count);
  bar.appendChild(tgl);
  var first=$(".dggrid"),empty=el("p","fx-favempty","Tap the heart on any design to keep it here. Favorites stay on this device.");
  if(first){first.parentNode.insertBefore(bar,first.previousElementSibling&&first.previousElementSibling.tagName==="H2"?first.previousElementSibling:first);first.parentNode.insertBefore(empty,bar.nextSibling);}
  function refresh(){
    var n=0;
    wraps.forEach(function(w){var on=favs.indexOf(w.getAttribute("data-fav"))>-1;w.classList.toggle("is-fav",on);if(on)n++;
      var b=$(".heart",w);if(b){b.setAttribute("aria-pressed",on?"true":"false");}});
    count.textContent=String(n);setHeart(th,n>0,false);
    empty.classList.toggle("show",n===0);
  }
  wraps.forEach(function(w){
    var b=$(".heart",w);if(!b)return;var h=heart(favs.indexOf(w.getAttribute("data-fav"))>-1);b.appendChild(h);
    b.addEventListener("click",function(){
      var k=w.getAttribute("data-fav"),i=favs.indexOf(k),on=i===-1;
      if(on)favs.push(k);else favs.splice(i,1);
      favSave(favs);setHeart(h,on,on);
      var n=favs.length;refresh();
      if(on)toast(n===1?"Saved to your favorites.":"Saved. "+n+" favorites now.");
    });
  });
  tgl.addEventListener("click",function(){
    var on=tgl.getAttribute("aria-pressed")!=="true";tgl.setAttribute("aria-pressed",on?"true":"false");
    wraps[0].parentNode.parentNode.classList.toggle("fx-favonly",on);
    $$(".dggrid").forEach(function(g){g.parentNode.classList.toggle("fx-favonly",on);});
    root.classList.toggle("fx-favonly-on",on);
  });
  refresh();
}

/* ---------- init ---------- */
function init(){
  holdSetup();glideSetup();skelSetup();menuSetup();dialogSetup();searchSetup();magSetup();tiltSetup();heartSetup();
  glideSetup();
}
if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",init);else init();
})();
