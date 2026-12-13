/* Cookie choices for analytics. Banner shows only to visitors in European time zones. */
(function(){
  var KEY="tw-consent";
  function get(){try{return localStorage.getItem(KEY)}catch(e){return null}}
  function set(v){try{localStorage.setItem(KEY,v)}catch(e){}}
  function gt(){window.dataLayer=window.dataLayer||[];window.dataLayer.push(arguments)}
  function apply(v){gt("consent","update",{analytics_storage:v==="yes"?"granted":"denied"})}
  var el=null;
  function close(){if(el){el.remove();el=null}}
  function open(){
    if(el)return;
    el=document.createElement("div");el.className="cookiebar";el.setAttribute("role","dialog");el.setAttribute("aria-label","Cookie choices");
    el.innerHTML='<p>We use Google Analytics cookies to count visits. Accept to allow them, or decline and the site works the same. <a href="'+(window.TW_PRIV||"privacy/")+'">Details</a></p><div><button type="button" data-v="yes" class="btn">Accept</button><button type="button" data-v="no" class="btn alt">Decline</button></div>';
    el.addEventListener("click",function(e){var v=e.target&&e.target.getAttribute&&e.target.getAttribute("data-v");if(!v)return;set(v);apply(v);close()});
    document.body.appendChild(el);
  }
  var tz="";try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch(e){}
  var eu=/^Europe\//.test(tz)||/^Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe)/.test(tz);
  if(eu&&!get())open();
  var l=document.getElementById("cookieLink");
  if(l)l.addEventListener("click",function(e){e.preventDefault();close();open()});
})();
