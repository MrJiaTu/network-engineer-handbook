#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""页内分页导航（把长文切成可点击的小节）。

用法：把 NAV_CSS 注入 <style>，把 NAV_JS 注入 </body> 前。
运行时按 h2/h3 自动切块，不需要改文档结构，Markdown 转出来的 HTML 直接可用。
"""

NAV_CSS = """
#nav{position:sticky;top:0;z-index:20;background:rgba(11,18,32,.96);border-bottom:1px solid var(--line);
padding:8px 12px;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
#nav::-webkit-scrollbar{display:none}
#nav a{flex:0 0 auto;padding:6px 11px;border:1px solid #2a3d5c;border-radius:999px;
background:#101a2c;color:var(--fg);text-decoration:none;font-size:13px;white-space:nowrap}
#nav a.on{background:#1d3a63;border-color:#4a86d4;color:#fff;font-weight:700}
#nav a.lv1{border-color:#3f5f8c;font-weight:600}
#nav a.t-red{border-color:#7a2f3c}#nav a.t-orange{border-color:#7a5a2f}
#nav a.t-blue{border-color:#2f5578}#nav a.t-cyan{border-color:#2a5f66}
.panel{display:none;animation:fade .18s ease-out}
.panel.on{display:block}
@keyframes fade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
#pager{display:flex;align-items:center;gap:10px;margin:26px 0 6px}
#pager button{flex:1 1 auto;background:#16223a;border:1px solid #33507e;color:var(--fg);
padding:11px 12px;border-radius:10px;font-size:14px;cursor:pointer;font-family:inherit}
#pager button:disabled{opacity:.35;cursor:default}
#pager .idx{flex:0 0 auto;color:var(--dim);font-size:13px;font-family:ui-monospace,Consolas,monospace}
#tools{display:flex;gap:10px;align-items:center;margin:2px 0 10px}
#tools span{color:var(--dim);font-size:12.5px}
#allbtn{margin-left:auto;background:#16223a;border:1px solid #33507e;color:var(--cyan);
padding:6px 12px;border-radius:8px;font-size:13px;cursor:pointer;font-family:inherit}
body.all .panel{display:block}
body.all #pager{display:none}
body.all .panel{border-bottom:1px dashed var(--line);padding-bottom:18px}
@media print{#nav,#pager,#tools{display:none}.panel{display:block!important}}
"""

NAV_JS = r"""
(function(){
  var main=document.querySelector('main');
  if(!main) return;
  var kids=[].slice.call(main.childNodes), panels=[], cur=null;
  function panel(label,tier,level){ cur={label:label,tier:tier,level:level,nodes:[]}; panels.push(cur); }
  panel('开始','',1);
  kids.forEach(function(n){
    var isH = n.nodeType===1 && /^H[23]$/.test(n.tagName);
    if(isH){
      var num=n.querySelector('.n'), head=num?num.textContent.trim():'';
      var rest=(n.textContent||'').replace(head,'').trim();
      var label=head? (head+' · '+rest) : rest;
      var tier = n.tagName==='H3' ? (n.className||'').replace('t-','') : '';
      panel(label, tier, n.tagName==='H2'?1:2);
      cur.nodes.push(n);
    }else{
      if(!cur) panel('开始','',1);
      cur.nodes.push(n);
    }
  });
  if(panels.length<3) return;
  // 只有标题、没有正文的块（纯分组标题）不单独成节；标签去掉括号里的依据说明
  panels=panels.filter(function(p){
    return p.nodes.filter(function(n){return n.nodeType===1;}).length>1;
  });
  function short(l){
    l=(l||'').replace(/\s+/g,' ').trim();
    var cut=l.split(/[（：:]/)[0].trim();
    if(cut.length>=5&&cut.length<=22) return cut;
    return l.length>22? l.slice(0,21)+'…' : l;
  }
  panels.forEach(function(p){ p.label=short(p.label); });
  var nav=document.createElement('div'); nav.id='nav';
  var tools=document.createElement('div'); tools.id='tools';
  tools.innerHTML='<span>共 '+panels.length+' 节 · 点左右切换</span>'+
    '<button id="allbtn" type="button">全部展开</button>';
  var pager=document.createElement('div'); pager.id='pager';
  pager.innerHTML='<button id="prev" type="button">← 上一节</button>'+
    '<span class="idx" id="idx"></span><button id="next" type="button">下一节 →</button>';
  var box=document.createElement('div');
  panels.forEach(function(p,i){
    var a=document.createElement('a');
    a.href='#p'+(i+1); a.textContent=p.label;
    a.className='lv'+p.level+(p.tier?(' t-'+p.tier):'');
    a.dataset.i=i; nav.appendChild(a);
    var d=document.createElement('section'); d.className='panel'; d.id='p'+(i+1);
    p.nodes.forEach(function(n){ d.appendChild(n); });
    box.appendChild(d);
  });
  main.insertBefore(nav,null); main.insertBefore(tools,nav.nextSibling);
  main.appendChild(box); box.appendChild(pager);
  var cur=0;
  function show(i,skipHash){
    i=Math.max(0,Math.min(panels.length-1,i)); cur=i;
    [].forEach.call(box.children,function(d,k){ d.classList.toggle('on', k===i); });
    [].forEach.call(nav.children,function(a,k){ a.classList.toggle('on', k===i); });
    var idx=document.getElementById('idx');
    if(idx) idx.textContent=(i+1)+' / '+panels.length;
    document.getElementById('prev').disabled=(i===0);
    document.getElementById('next').disabled=(i===panels.length-1);
    if(!skipHash && history.replaceState) history.replaceState(null,'','#p'+(i+1));
    var a=nav.children[i]; if(a&&a.scrollIntoView) a.scrollIntoView({inline:'center',block:'nearest'});
    if(!document.body.classList.contains('all')) window.scrollTo(0,0);
  }
  document.getElementById('prev').onclick=function(){show(cur-1);};
  document.getElementById('next').onclick=function(){show(cur+1);};
  nav.addEventListener('click',function(e){
    var a=e.target.closest('a'); if(!a) return; e.preventDefault(); show(+a.dataset.i);
  });
  document.getElementById('allbtn').onclick=function(){
    var on=document.body.classList.toggle('all');
    this.textContent=on?'收回分页':'全部展开';
    if(on) window.scrollTo(0,0);
  };
  document.addEventListener('keydown',function(e){
    if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA') return;
    if(e.key==='ArrowLeft') show(cur-1);
    if(e.key==='ArrowRight') show(cur+1);
  });
  var m=/^#p(\d+)$/.exec(location.hash||'');
  show(m?Math.min(panels.length-1,+m[1]-1):0,true);
})();
"""
