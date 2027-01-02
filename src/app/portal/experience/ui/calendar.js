(function () {
  'use strict';
  var today = Date.parse(live.today+'T00:00:00Z'), day = 86400000;
  var months = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
  var short = ['Janv.','Févr.','Mars','Avril','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.'];
  var weekdays = ['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];
  var activePopup;
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }
  function parse(s, fallback) {
    if (typeof s !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(s)) return fallback;
    var value = Date.parse(s + 'T00:00:00Z');
    return isFinite(value) && iso(value) === s ? value : fallback;
  }
  function year(t) { return new Date(t).getUTCFullYear(); }
  function mon(t) { return new Date(t).getUTCMonth(); }
  function date(t) { return new Date(t).getUTCDate(); }
  function weekday(t) { return (new Date(t).getUTCDay() + 6) % 7; }
  function move(t, n) {
    var last = Date.UTC(year(t), mon(t) + n + 1, 0);
    return Date.UTC(year(t), mon(t) + n, Math.min(date(t), date(last)));
  }
  function bound(t, min, max) { return Math.max(min, Math.min(max, t)); }
  function focus(el) {
    if (!el || !document.body.contains(el)) return;
    try { el.focus({preventScroll:true}); } catch(e) { el.focus(); }
  }
  function iconButton(id, name, picture) {
    return '<button type="button" class="evcal-icon" aria-label="' + esc(translate3(name)) + '" data-key="' + id + '">' + picture + '</button>';
  }
  function dismissCalendar() { if (activePopup) activePopup.close(false); }
  function popup(anchor, options, range) {
    if (!anchor || !document.body.contains(anchor)) return;
    if (activePopup && anchor === activePopup.anchor) { activePopup.close(true); return; }
    dismissCalendar();
    var opts = options || {};
    // Accessible names combine translated controls and dates before focus enters the dialog.
    const lang=prefs3.lang,locale=lang==='ar'?'ar-DZ':lang==='en'?'en-GB':'fr-FR';
    const say=(fr,en,ar)=>lang==='ar'?ar:lang==='en'?en:fr;
    const fullDate=new Intl.DateTimeFormat(locale,{timeZone:'UTC',dateStyle:'full',calendar:'gregory'});
    const localMonths=months.map(m=>translate3(m)),shortMonths=short.map(m=>translate3(m));
    const dayNames=say(weekdays.map(w=>w.slice(0,2)),['Mo','Tu','We','Th','Fr','Sa','Su'],['اثن','ثلا','أرب','خمي','جمع','سبت','أحد']);
    var lo = parse(opts.min, Date.UTC(1000, 0, 1));
    var hi = Math.max(lo, range ? today : parse(opts.max, Date.UTC(9999, 11, 31)));
    var selected = parse(range ? opts.from : opts.value, null);
    if (selected !== null && (selected < lo || selected > hi)) selected = null;
    var last = range ? parse(opts.to,null) : null;
    if (last !== null && (last < lo || last > hi)) last = null;
    if (selected === null && last !== null) selected = last;
    if (last !== null && last < selected) {var tmp = selected; selected = last; last = tmp;}
    var initialFilter = selected !== null;
    var current = last || selected || bound(today, lo, hi);
    function yearPage(t) { return bound(year(t)-1,year(lo),Math.max(year(lo),year(hi)-11)); }
    var yearStart = yearPage(current);
    var mode = 'day', layer = document.createElement('div');
    var oldExpanded = anchor.getAttribute('aria-expanded'), oldControls = anchor.getAttribute('aria-controls');
    var heading = translate3(opts.label || (range ? 'Période d’activité' : 'Choisir une date'));
    layer.id = 'evcal-dialog';
    layer.className = range ? 'evcal evcal-range' : 'evcal';
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-label', heading);
    anchor.setAttribute('aria-expanded', 'true');
    anchor.setAttribute('aria-controls', layer.id);
    document.body.appendChild(layer);
    activePopup = {anchor:anchor, close:close};

    function close(restore) {
      if (!activePopup || activePopup.close !== close) return;
      activePopup = null;
      document.removeEventListener('mousedown', outside, true);
      document.removeEventListener('touchstart', outside, true);
      document.removeEventListener('click', outside, true);
      document.removeEventListener('focusin', outside, true);
      window.removeEventListener('keydown', keys, true);
      window.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      if (layer.parentNode) layer.parentNode.removeChild(layer);
      if (oldExpanded == null) anchor.removeAttribute('aria-expanded'); else anchor.setAttribute('aria-expanded', oldExpanded);
      if (oldControls == null) anchor.removeAttribute('aria-controls'); else anchor.setAttribute('aria-controls', oldControls);
      if (restore) focus(anchor);
    }
    function outside(e) {
      if (!anchor.contains(e.target) && !layer.contains(e.target)) close(false);
    }
    function position() {
      if (!document.body.contains(anchor)) { close(false); return; }
      var rect = anchor.getBoundingClientRect(), w = layer.offsetWidth, h = layer.offsetHeight;
      var gap = 8, pad = 12, W = document.documentElement.clientWidth, H = document.documentElement.clientHeight;
      if (rect.bottom < 0 || rect.top > H || rect.right < 0 || rect.left > W) { close(false); return; }
      var left = range ? rect.right - w : rect.left, top = rect.bottom + gap;
      var above = rect.top - h - gap;
      if (left + w > W - pad) left = rect.right - w;
      if (top + h > H - pad) {
        if (above >= pad) top = above;
        else if (rect.right + gap + w <= W - pad) { left = rect.right + gap; top = rect.top; }
        else if (rect.left - gap - w >= pad) { left = rect.left - w - gap; top = rect.top; }
        else if (rect.top > H - rect.bottom) top = above;
      }
      layer.style.top = Math.round(bound(top, pad, Math.max(pad, H - pad - h))) + 'px';
      layer.style.left = Math.round(bound(left, pad, Math.max(pad, W - pad - w))) + 'px';
    }
    function choose(t) {
      close(true);
      if (typeof opts.onSelect !== 'function') return;
      const key=anchor.id;
      requestAnimationFrame(()=>{const a=anchor.isConnected?anchor:key?id(key):null;if(!a)return;
        if(keyMode&&document.activeElement===document.body)focus34(a);
        if(t!==null)move34(a,[{boxShadow:'0 0 0 3px #4785a842'},{boxShadow:'0 0 0 0 transparent'}],340)
      });
      if (range) opts.onSelect(t === null ? '' : iso(t), t === null ? '' : iso(last || t));
      else opts.onSelect(t === null ? '' : iso(t));
    }
    function period(t) {
      return mode === 'year' ? year(t) : mode === 'month' ? 12 * year(t) + mon(t) : t;
    }
    function cell(t, text, title, dim) {
      var id = period(t), disabled = id < period(lo) || id > period(hi);
      var picked = selected !== null && id === period(selected) || last !== null && id === period(last);
      var isToday = mode === 'day' && t === today;
      return '<button type="button" class="evcal-cell' + (dim ? ' evcal-dim' : '') + '"' +
        ' aria-label="' + title + '" aria-pressed="' + picked + '"' + (isToday ? ' aria-current="date"' : '') +
        ' tabindex="' + (id === period(current) ? '0' : '-1') + '" data-value="' + t + '"' +
        (mode === 'day' ? ' data-iso="' + iso(t) + '"' : '') +
        (disabled ? ' disabled' : '') + '><span>' + text + '</span></button>';
    }
    function stamp(t) {return date(t) + ' ' + shortMonths[mon(t)];}
    function paint(hover) {
      if (!range) return;
      var a=selected, b=last || hover, hint=translate3('Choisissez la date de début');
      if (a !== null) {
        if (b !== null && b < a) {var swap=a; a=b; b=swap;}
        if (!b) hint=stamp(a)+' · '+translate3('Un jour ou choisissez la fin');
        else if (a===b) hint=stamp(a)+' '+year(a);
        else hint=(year(a)===year(b) && mon(a)===mon(b) ? date(a) : stamp(a)+(year(a)===year(b)?'':' '+year(a)))+' – '+stamp(b)+' '+year(b);
      }
      layer.querySelector('.evcal-hint').textContent=hint;
      var cells=layer.querySelectorAll('[data-iso]');
      for (var i=0;i<cells.length;i++) {
        var t=Number(cells[i].getAttribute('data-value')), inBand=a!==null && b && a<b && t>=a && t<=b;
        cells[i].classList.toggle('evcal-band', Boolean(inBand));
        cells[i].classList.toggle('evcal-start', Boolean(inBand && t===a));
        cells[i].classList.toggle('evcal-stop', Boolean(inBand && t===b));
        cells[i].classList.toggle('evcal-hover', Boolean(hover && t===hover && !last));
      }
    }
    function preset(id,n,label){
      var active = last===today && selected===today-(n-1)*day;
      return '<button type="button" data-key="'+id+'" aria-pressed="'+active+'"'+(lo>today-(n-1)*day?' disabled':'')+'>'+label+'</button>';
    }
    const formatted34=t=>iso(t).split('-').reverse().join('/');
    function direct34(first=''){
      mode='entry';
      layer.innerHTML='<div class="evcal-nav"><strong>'+esc(heading)+'</strong>'+iconButton('day','Retour au calendrier',icon('CalendarDays',18))+'</div><label class="typed34"><span>Jour / mois / année</span><input id="entry34" type="text" inputmode="numeric" autocomplete="off" dir="ltr" maxlength="12" placeholder="JJ/MM/AAAA" aria-describedby="entryHint34"></label><div class="dateHint34" id="entryHint34"></div><div class="evcal-foot"><button type="button" data-key="day">Retour</button><button type="button" data-key="apply">Appliquer</button></div>';
      const field=layer.querySelector('input'),hint=layer.querySelector('#entryHint34');
      const limits=[year(lo)>1000?formatted34(lo):'',year(hi)<9999?formatted34(hi):''].filter(Boolean).join(' – ');
      field.value=first||(selected===null?'':formatted34(selected));hint.textContent=limits;
      field.oninput=()=>{
        field.removeAttribute('aria-invalid');hint.removeAttribute('role');hint.textContent=limits;
        let s=field.value.replace(/[٠-٩۰-۹]/g,x=>String(x.charCodeAt(0)&15));
        const isoPasted=/^(\d{4})[-./](\d{2})[-./](\d{2})$/.exec(s);
        if(isoPasted){field.value=isoPasted.slice(1).reverse().join('/');return}
        if(s.includes('-')||s.includes('.')||/^\d{1,2}\/\d{1,2}\/\d{0,4}$/.test(s)){field.value=s.replace(/[-.]/g,'/');return}
        if(field.selectionStart!==s.length)return;
        let digits=s.replace(/\D/g,'').slice(0,8);field.value=[digits.slice(0,2),digits.slice(2,4),digits.slice(4)].filter(Boolean).join('/')
      };
      /** @type {HTMLButtonElement} */(layer.querySelector('[data-key=apply]')).onclick=e=>{
        e.stopPropagation();
        const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(field.value.trim());
        const t=m?parse(m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'),null):null;
        if(t===null||t<lo||t>hi){
          field.setAttribute('aria-invalid','true');hint.setAttribute('role','alert');
          hint.textContent=t===null?translate3('Date non valide. Utilisez le format JJ/MM/AAAA.'):translate3('Date hors période')+' · '+limits;
          focus(field);field.select();shake34(field);position();return
        }
        choose(t)
      };
      position();focus(field);if(!first)field.select();reveal34(field)
    }
    function draw(dir, target) {
      var y = year(current), m = mon(current), days = mode === 'day', years = mode === 'year';
      if (years && (y < yearStart || y > yearStart + 11)) yearStart += y < yearStart ? -12 : 12;
      var startYear = yearStart = bound(yearStart,year(lo),Math.max(year(lo),year(hi)-11));
      var start = days ? Date.UTC(y,m,1) : years ? Date.UTC(startYear,0,1) : Date.UTC(y,0,1);
      var end = days ? Date.UTC(y,m+1,0) : years ? Date.UTC(startYear+11,11,31) : Date.UTC(y,11,31);
      var title = years ? startYear + ' – ' + (startYear + 11) : days ? localMonths[m] + ' ' + y : String(y);
      var center = days ?
        '<button type="button" data-key="month" aria-label="' + say('Changer de mois, ','Change month, ','تغيير الشهر، ') + localMonths[m] + '">' + localMonths[m] + '</button>' +
        '<button type="button" data-key="year" aria-label="' + say('Changer d’année, ','Change year, ','تغيير السنة، ') + y + '">' + y + icon('ChevronDown',14) + '</button>' :
        '<button type="button" data-key="day" aria-label="' + translate3('Retour au calendrier') + '">' + title + icon('ChevronUp',14) + '</button>';
      var content = '', i, t;
      if (days) {
        for (i=0;i<7;i++) content += '<span class="evcal-weekday" aria-hidden="true">' + dayNames[i] + '</span>';
        var first = start - weekday(start)*day;
        var slots = Math.max(35,Math.ceil(((end-first)/day+1)/7)*7);
        for (i=0;i<slots;i++) {
          t = first + i*day;
          content += cell(t,date(t),fullDate.format(t),mon(t)!==m);
        }
      } else {
        for (i=0;i<12;i++) {
          t = years ? Date.UTC(startYear+i,0,1) : Date.UTC(y,i,1);
          content += cell(t, years ? year(t) : shortMonths[i], years ? String(year(t)) : localMonths[i] + ' ' + y, false);
        }
      }
      const previous=days?say('Mois précédent','Previous month','الشهر السابق'):years?say('Groupe d’années précédent','Previous year range','مجموعة السنوات السابقة'):say('Année précédente','Previous year','السنة السابقة');
      const next=days?say('Mois suivant','Next month','الشهر التالي'):years?say('Groupe d’années suivant','Next year range','مجموعة السنوات التالية'):say('Année suivante','Next year','السنة التالية');
      const typing=range?'':iconButton('entry','Saisir une date',icon('Keyboard',18));
      var quick=range ? '<div class="evcal-shortcuts">'+preset('today',1,'Aujourd’hui')+preset('7d',7,'7 jours')+preset('30d',30,'30 jours')+'</div>' : '';
      layer.innerHTML =
        '<div class="evcal-nav"><div class="evcal-select" aria-live="polite">' + center + '</div>' +
        typing+iconButton('prev',previous,icon('ChevronLeft',17)) + iconButton('next',next,icon('ChevronRight',17)) + '</div>' +
        quick +
        '<div class="evcal-grid evcal-' + mode + (dir < 0 ? ' evcal-back' : dir > 0 ? ' evcal-forward' : '') + '" role="group" aria-label="' + title + '">' + content + '</div>' +
        (range ? '<div class="evcal-hint" aria-live="polite"></div>' : '') +
        '<div class="evcal-foot"><button type="button" data-key="clear"' + (selected === null && !initialFilter ? ' disabled' : '') + '>Effacer</button>' +
        (range ? '<button type="button" data-key="apply"' + (selected === null ? ' disabled' : '') + '>Appliquer</button>' :
        '<button type="button" data-key="today"' + (today < lo || today > hi ? ' disabled' : '') + '>Aujourd’hui</button>') + '</div>';
      paint(null);
      /** @type {HTMLButtonElement} */(layer.querySelector('[data-key="prev"]')).disabled = start <= lo;
      /** @type {HTMLButtonElement} */(layer.querySelector('[data-key="next"]')).disabled = end >= hi;
      position();
      var el = /** @type {HTMLButtonElement} */(target && layer.querySelector('[data-key="' + target + '"]'));
      if (!el || el.disabled) el = /** @type {HTMLButtonElement} */(layer.querySelector('[tabindex="0"]'));
      focus(el);
      if (el && layer.scrollHeight > layer.clientHeight) {
        if (el.offsetTop < layer.scrollTop) layer.scrollTop = el.offsetTop;
        if (el.offsetTop + el.offsetHeight > layer.scrollTop + layer.clientHeight) layer.scrollTop = el.offsetTop + el.offsetHeight - layer.clientHeight;
      }
    }
    function jump(offset, target) {
      var next = bound(move(current, offset), lo, hi);
      if (next === current) return;
      current = next;
      draw(offset,target);
    }
    function activate(e) {
      var btn = e.target.closest('button');
      if (!btn || !layer.contains(btn) || btn.disabled) return;
      var key = btn.getAttribute('data-key');
      if (key === 'entry') return direct34();
      if (key === 'close') return close(true);
      if (key === 'clear') return choose(null);
      if (key === 'apply') return choose(selected);
      if (key === 'today' && !range) return choose(today);
      if (key === 'today' || key === '7d' || key === '30d') {
        last = current = today;
        selected = today - day * (key === '7d' ? 6 : key === '30d' ? 29 : 0);
        mode = 'day';
        return draw(0,key);
      }
      if (key === 'next' || key === 'prev') return jump((key === 'next' ? 1 : -1) * (mode === 'day' ? 1 : mode === 'year' ? 144 : 12),key);
      if (key) {
        if (key === 'year') yearStart = yearPage(current);
        mode = key;
      }
      else {
        var t = Number(btn.getAttribute('data-value'));
        if (mode === 'day') {
          if (!range) return choose(t);
          if (selected === null || last !== null) { selected = t; last = null; }
          else {last = Math.max(t,selected); selected = Math.min(t,selected);}
          var distanceDays = mon(current)===mon(t) ? 0 : t-current;
          current=t;
          draw(distanceDays);pulse34(layer.querySelector('[data-iso="'+iso(t)+'"] span'));return;
        }
        var distance = mode === 'year' ? (year(t)-year(current))*12 : mon(t)-mon(current);
        current = bound(move(current,distance),lo,hi);
        mode = 'day';
      }
      draw(0);
    }
    function keys(e) {
      var key = e.key;
      if (key === 'Escape' || key === 'Esc') {
        e.preventDefault();e.stopImmediatePropagation();
        if (mode !== 'day') { var previous=mode; mode='day'; draw(0,previous); }
        else close(true);
        return;
      }
      if (!layer.contains(e.target)||e.isComposing) return;
      if (!range&&mode==='day'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&/^[0-9٠-٩۰-۹]$/.test(key)){e.preventDefault();direct34(String(key.charCodeAt(0)&15));return}
      if(mode==='entry'&&key==='Enter'&&e.target.id==='entry34'){e.preventDefault();/** @type {HTMLButtonElement} */(layer.querySelector('[data-key=apply]')).click();return}
      if (key === 'Tab') {
        var all = layer.querySelectorAll('input,button:not([disabled]):not([tabindex="-1"])');
        var first = all[0], last = all[all.length-1];
        if (e.shiftKey && e.target === first || !e.shiftKey && e.target === last) {
          e.preventDefault(); focus(e.shiftKey ? last : first);
        }
        return;
      }
      if (!e.target.hasAttribute('data-value') || e.altKey || e.metaKey || e.ctrlKey) return;
      var row = mode === 'day' ? 7 : 3;
      var step = {ArrowUp:-row,ArrowDown:row,ArrowLeft:-1,ArrowRight:1}[key];
      var next = current;
      if (step) next = mode === 'day' ? current + step*day : move(current,step*(mode === 'year' ? 12 : 1));
      else if (key === 'Home' || key === 'End') {
        var index = mode === 'day' ? weekday(current) : mode === 'year' ? year(current)-yearStart : mon(current);
        var delta = (key === 'End' ? row-1 : 0) - index%row;
        next = mode === 'day' ? current + delta*day : move(current,delta*(mode === 'year' ? 12 : 1));
      } else if (key === 'PageDown' || key === 'PageUp') {
        next = move(current,(key === 'PageDown' ? 1 : -1) * (mode === 'year' ? 144 : mode === 'month' || e.shiftKey ? 12 : 1));
      } else return;
      e.preventDefault(); e.stopPropagation();
      next = bound(next,lo,hi);
      if (next !== current) {
        var changed = year(next) !== year(current) || mode === 'day' && mon(next) !== mon(current);
        var dir = changed ? next-current : 0;
        current = next;
        draw(dir);
        if (range && selected && !last && mode === 'day') paint(current);
      }
    }
    if (range) {
      layer.addEventListener('mouseover', function(e) {
        if (last || !selected || mode !== 'day') return;
        if (!(e.target instanceof Element)) return;
        var cell = /** @type {HTMLButtonElement} */(e.target.closest('[data-iso]'));
        paint(cell && !cell.disabled ? Number(cell.getAttribute('data-value')) : null);
      });
      layer.addEventListener('mouseleave',function(){ if (selected && !last) paint(null); });
    }
    layer.addEventListener('click',function (e) { e.stopPropagation(); activate(e); });
    document.addEventListener('mousedown',outside,true);
    document.addEventListener('touchstart',outside,true);
    document.addEventListener('click',outside,true);
    document.addEventListener('focusin',outside,true);
    window.addEventListener('keydown',keys,true);
    window.addEventListener('scroll',position,true);
    window.addEventListener('resize',position);
    draw(0);
  }
  window.openCalendar = function(anchor,opts){ popup(anchor,opts,false); };
  window.openRangeCalendar = function(anchor,opts){ popup(anchor,opts,true); };
  window.dismissCalendar = dismissCalendar;
})();

;
