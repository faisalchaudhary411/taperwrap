/* TaperWrap mini tools: mirror image + paper size. Runs in the browser; nothing is uploaded. */
(function(){
"use strict";
function $(i){return document.getElementById(i);}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}

/* ---------- mirror image ---------- */
var crcT=null;
function crc32(b){if(!crcT){crcT=new Uint32Array(256);for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;crcT[n]=c>>>0;}}
  var c2=0xFFFFFFFF;for(var i=0;i<b.length;i++)c2=crcT[(c2^b[i])&255]^(c2>>>8);return (c2^0xFFFFFFFF)>>>0;}
function withDpi(buf,dpi){
  var u=new Uint8Array(buf);
  for(var i=8;i<Math.min(u.length-4,200);i++){if(u[i]===112&&u[i+1]===72&&u[i+2]===89&&u[i+3]===115)return u;}
  var ppm=Math.round(dpi/0.0254),ch=new Uint8Array(21),dv=new DataView(ch.buffer);
  dv.setUint32(0,9);ch.set([112,72,89,115],4);dv.setUint32(8,ppm);dv.setUint32(12,ppm);ch[16]=1;dv.setUint32(17,crc32(ch.subarray(4,17)));
  var at=33,out=new Uint8Array(u.length+21);out.set(u.subarray(0,at));out.set(ch,at);out.set(u.subarray(at),at+21);return out;
}
function initMirror(){
  var drop=$("mrDrop"),file=$("mrFile"),cv=$("mrCanvas"),msg=$("mrMsg"),go=$("mrGo");
  if(!drop)return;
  var img=null,nm="design",ctx=cv.getContext("2d");
  function say(t,bad){msg.textContent=t;msg.className="hint"+(bad?" bad":"");}
  function draw(){
    if(!img)return;
    var w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
    cv.width=w;cv.height=h;ctx.clearRect(0,0,w,h);ctx.save();
    var fh=$("mrH").checked,fv=$("mrV").checked;
    ctx.translate(fh?w:0,fv?h:0);ctx.scale(fh?-1:1,fv?-1:1);ctx.drawImage(img,0,0,w,h);ctx.restore();
    go.disabled=false;
    say(nm+": "+w+" × "+h+" px. "+(fh||fv?"Flipped "+(fh&&fv?"both ways":fh?"left to right":"top to bottom")+".":"No flip selected."));
  }
  function load(f){
    if(!f)return;
    if(!/^image\//.test(f.type)){say("That is not an image. Use a PNG, JPG or WebP file.",true);return;}
    if(f.size>60*1024*1024){say("That file is over 60 MB. Resize it first.",true);return;}
    var url=URL.createObjectURL(f),im=new Image();
    im.onload=function(){
      var w=im.naturalWidth,h=im.naturalHeight;
      if(w*h>160e6){say("That image is very large ("+w+" × "+h+" px). Resize it first.",true);URL.revokeObjectURL(url);return;}
      img=im;nm=f.name.replace(/\.[^.]+$/,"").replace(/[^a-z0-9 _-]+/gi,"").slice(0,50)||"design";
      $("mrName").textContent=f.name;draw();
    };
    im.onerror=function(){say("That image could not be opened.",true);URL.revokeObjectURL(url);};
    im.src=url;
  }
  file.addEventListener("change",function(){load(file.files[0]);});
  ["dragover","dragenter"].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.add("over");});});
  ["dragleave","drop"].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.remove("over");});});
  drop.addEventListener("drop",function(e){load(e.dataTransfer.files[0]);});
  $("mrH").addEventListener("change",draw);$("mrV").addEventListener("change",draw);
  go.addEventListener("click",function(){
    if(!img)return;
    cv.toBlob(function(b){
      if(!b){say("Your browser could not save an image this large. Resize it first.",true);return;}
      b.arrayBuffer().then(function(buf){
        var dpi=+$("mrDpi").value,data=dpi?withDpi(buf,dpi):new Uint8Array(buf);
        var url=URL.createObjectURL(new Blob([data],{type:"image/png"})),a=document.createElement("a");
        a.href=url;a.download=nm+"-mirrored.png";document.body.appendChild(a);a.click();a.remove();
        setTimeout(function(){URL.revokeObjectURL(url);},4000);
      });
    },"image/png");
  });
}

/* ---------- paper size ---------- */
var PAPERS=[["Letter, 8.5 × 11 in",8.5,11],["A4, 8.27 × 11.69 in",8.27,11.69],["Legal, 8.5 × 14 in",8.5,14],
            ["Tabloid, 11 × 17 in",11,17],["A3, 11.69 × 16.54 in",11.69,16.54],["Super B, 13 × 19 in",13,19]];
function pack(pw,ph,w,h,m,gap){
  var best=0,e=1e-6;
  [[pw,ph],[ph,pw]].forEach(function(o){
    var aw=o[0]-2*m,ah=o[1]-2*m;
    [[w,h],[h,w]].forEach(function(c){
      if(c[0]>aw+e||c[1]>ah+e)return;
      var cols=Math.floor((aw+gap+e)/(c[0]+gap)),rows=Math.floor((ah+gap+e)/(c[1]+gap));
      if(cols>0&&rows>0)best=Math.max(best,cols*rows);
    });
  });
  return best;
}
function initPaper(){
  var sel=$("ppCup");if(!sel)return;
  var cups=JSON.parse($("ppData").textContent);
  sel.innerHTML=cups.map(function(c,i){return '<option value="'+i+'">'+esc(c.name)+'</option>';}).join("")+'<option value="x">Custom size</option>';
  function sizes(){
    if(sel.value==="x")return {w:parseFloat($("ppW").value)||0,h:parseFloat($("ppH").value)||0,name:"Custom size"};
    var c=cups[+sel.value];return {w:c.W,h:c.H,name:c.name};
  }
  function run(){
    var custom=sel.value==="x";$("ppCustom").hidden=!custom;
    var s=sizes(),m=Math.max(0,parseFloat($("ppM").value)||0),out=$("ppOut");
    if(!(s.w>0&&s.h>0)){out.innerHTML='<p class="hint bad">Enter a width and height.</p>';return;}
    var rows="",first=null;
    PAPERS.forEach(function(p){
      var n=pack(p[1],p[2],s.w,s.h,m,0.1);
      if(n&&!first)first=p[0];
      rows+="<tr><td>"+esc(p[0])+"</td><td>"+(n?'<strong>'+n+'</strong> '+(n===1?"copy":"copies"):"Does not fit")+"</td></tr>";
    });
    out.innerHTML='<p><strong>'+esc(s.name)+"</strong> template: "+s.w.toFixed(2)+" × "+s.h.toFixed(2)+" in. "+
      (first?"Smallest paper that fits one copy with "+m+" in margins: <strong>"+esc(first)+"</strong>.":"It does not fit on these papers with "+m+" in margins. Use a wider roll, or print it in tiles.")+
      '</p><div class="table-wrap"><table><thead><tr><th>Paper</th><th>Copies per sheet</th></tr></thead><tbody>'+rows+"</tbody></table></div>";
  }
  ["change","input"].forEach(function(ev){["ppCup","ppW","ppH","ppM"].forEach(function(id){$(id).addEventListener(ev,run);});});
  run();
}
document.addEventListener("DOMContentLoaded",function(){initMirror();initPaper();});
if(document.readyState!=="loading"){initMirror();initPaper();}
})();
