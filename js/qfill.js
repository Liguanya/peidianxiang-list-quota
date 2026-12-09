/* 清单定额查漏补缺 v1.0 —— 按项目名称相似度匹配清单指引 + 预算基价
   依赖（跨域加载）：bid-list-quota/js/qd_lib.js、qdfill.js，按需懒加载 quota_meta.js
   本站专业由 URL 目录推断 */
(function () {
  'use strict';
  var PROF = (function () {
    var p = location.pathname;
    if (/plumbing/.test(p)) return 'water';
    if (/fire/.test(p)) return 'fire';
    if (/hvac/.test(p)) return 'hvac';
    if (/intelligent/.test(p)) return 'intelligent';
    if (/electric|peidianxiang/.test(p)) return 'electric';
    if (/building/.test(p)) return 'building';
    if (/structure/.test(p)) return 'structure';
    return '';
  })();
  var META_URL = 'https://liguanya.github.io/bid-list-quota/js/quota_meta.js?v=20261209a';
  var loading = false, loaded = false, queue = [];

  function ensureMeta(cb) {
    if (loaded || window.BID_QUOTA_META) { loaded = true; cb(); return; }
    queue.push(cb);
    if (loading) return;
    loading = true;
    var s = document.createElement('script');
    s.src = META_URL;
    s.onload = s.onerror = function () { loading = false; loaded = true; queue.splice(0).forEach(function (f) { f(); }); };
    document.head.appendChild(s);
  }

  var css = document.createElement('style');
  css.textContent = [
    '#qfBtn{position:fixed;left:16px;bottom:64px;z-index:9998;padding:9px 14px;border:none;border-radius:20px;',
    'background:#0f766e;color:#fff;font-size:13px;cursor:pointer;box-shadow:0 4px 12px rgba(15,118,110,.28)}',
    '#qfBtn:hover{background:#0d6a62}',
    '#qfMask{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:9999;display:none}',
    '#qfBox{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(1080px,94vw);max-height:86vh;',
    'background:#fff;border-radius:12px;z-index:10000;display:none;flex-direction:column;overflow:hidden}',
    '#qfBox h3{margin:0;padding:14px 18px;background:#0f766e;color:#fff;font-size:15px;font-weight:600}',
    '#qfBox .bd{padding:14px 18px;overflow:auto}',
    '#qfBox textarea{width:100%;height:96px;box-sizing:border-box;padding:8px 10px;border:1px solid #cbd5e1;',
    'border-radius:8px;font-size:13px;font-family:inherit;resize:vertical}',
    '#qfBox .row{display:flex;gap:10px;align-items:center;margin-top:10px;flex-wrap:wrap}',
    '#qfBox button.act{padding:8px 16px;border:none;border-radius:8px;background:#0f766e;color:#fff;font-size:13px;cursor:pointer}',
    '#qfBox button.gh{background:#e2e8f0;color:#334155}',
    '#qfTb{width:100%;border-collapse:collapse;margin-top:12px;font-size:12.5px}',
    '#qfTb th,#qfTb td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}',
    '#qfTb th{background:#f1f5f9;font-weight:600;white-space:nowrap}',
    '#qfTb .mono{font-family:ui-monospace,Consolas,monospace}',
    '#qfTb .t-h{color:#0f766e;font-weight:600}#qfTb .t-m{color:#b45309}#qfTb .t-l{color:#b91c1c}',
    '#qfTb .sub{color:#64748b;font-size:11.5px}',
    '#qfTip{font-size:12px;color:#64748b;margin-top:8px;line-height:1.5}'
  ].join('');
  document.head.appendChild(css);

  var btn = document.createElement('button');
  btn.id = 'qfBtn';
  btn.textContent = '🔎 清单定额查漏补缺';
  document.body.appendChild(btn);

  var mask = document.createElement('div'); mask.id = 'qfMask';
  var box = document.createElement('div'); box.id = 'qfBox';
  box.innerHTML = '<h3>清单定额查漏补缺 · 按项目名称匹配清单指引与预算基价</h3>' +
    '<div class="bd"><textarea id="qfIn" placeholder="每行一个项目名称，可从 Excel 直接粘贴（支持带规格，如：单层百叶风口 500*300）"></textarea>' +
    '<div class="row"><button class="act" id="qfRun">开始匹配</button>' +
    '<button class="act gh" id="qfCopy">复制结果</button>' +
    '<button class="act gh" id="qfCsv">导出 CSV</button>' +
    '<button class="act gh" id="qfClose">关闭</button></div>' +
    '<div id="qfTip">匹配口径：先用清单指引（天津2025安装分册）按名称相似度选清单，再在对应定额册内选定额子目（含规格就近向上）。置信「高」可直接用，「中」建议核对，「低」请人工确认。</div>' +
    '<div id="qfOut"></div></div>';
  document.body.appendChild(mask); document.body.appendChild(box);

  var lastRows = [];
  function open() { mask.style.display = 'block'; box.style.display = 'flex'; document.getElementById('qfIn').focus(); }
  function close() { mask.style.display = 'none'; box.style.display = 'none'; }
  btn.onclick = open; mask.onclick = close;
  document.getElementById('qfClose').onclick = close;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function tier(c) { return c >= 0.62 ? ['高', 't-h'] : (c >= 0.45 ? ['中', 't-m'] : ['低', 't-l']); }

  function run() {
    var txt = document.getElementById('qfIn').value || '';
    var names = txt.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!names.length) { document.getElementById('qfOut').innerHTML = '<p style="color:#b91c1c">请先粘贴项目名称</p>'; return; }
    ensureMeta(function () {
      if (!window.QDFILL || !window.BID_QDLIB) {
        document.getElementById('qfOut').innerHTML = '<p style="color:#b91c1c">匹配引擎未加载，请刷新页面重试</p>'; return;
      }
      var html = ['<table id="qfTb"><thead><tr><th>#</th><th>项目名称</th><th>清单编码</th><th>清单名称</th>',
        '<th>单位</th><th>置信</th><th>定额编码</th><th>定额名称</th><th>基价</th></tr></thead><tbody>'];
      lastRows = [];
      names.forEach(function (nm, i) {
        var r = null;
        try { r = window.QDFILL.find(nm, PROF, '', 1, 1); } catch (e) { r = null; }
        var t = r && r[0], q = t && t['定额'] && t['定额'][0];
        if (!t) {
          html.push('<tr><td>' + (i + 1) + '</td><td>' + esc(nm) + '</td><td colspan="7" class="t-l">未匹配（可能是汇总/标题行或非安装专业清单）</td></tr>');
          lastRows.push([nm, '', '', '', '', '', '', '', '']);
          return;
        }
        var tr = tier(t['置信']);
        html.push('<tr><td>' + (i + 1) + '</td><td>' + esc(nm) + '</td>' +
          '<td class="mono">' + esc(t['清单编码']) + '</td><td>' + esc(t['清单名称']) + '</td>' +
          '<td>' + esc(t['清单单位']) + '</td><td class="' + tr[1] + '">' + tr[0] + '</td>' +
          '<td class="mono">' + (q ? esc(q['编码']) : '—') + '</td>' +
          '<td>' + (q ? esc(q['名称']) : '—') + '</td>' +
          '<td class="mono">' + (q && q['基价'] ? q['基价'] : '—') + '</td></tr>');
        lastRows.push([nm, t['清单编码'], t['清单名称'], t['清单单位'], tr[0],
          q ? q['编码'] : '', q ? q['名称'] : '', q ? q['基价'] : '', q ? q['单位'] : '']);
      });
      html.push('</tbody></table>');
      document.getElementById('qfOut').innerHTML = html.join('');
    });
  }
  document.getElementById('qfRun').onclick = run;

  document.getElementById('qfCopy').onclick = function () {
    if (!lastRows.length) return;
    var txt = lastRows.map(function (r) { return r.join('\t'); }).join('\n');
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () {
      document.getElementById('qfTip').textContent = '已复制 ' + lastRows.length + ' 行到剪贴板，可直接粘贴回 Excel。';
    }, function () {
      document.getElementById('qfTip').textContent = '复制失败，请改用「导出 CSV」。';
    });
  };

  document.getElementById('qfCsv').onclick = function () {
    if (!lastRows.length) return;
    var head = ['项目名称', '清单编码', '清单名称', '清单单位', '置信', '定额编码', '定额名称', '基价', '定额单位'];
    var lines = [head.join(',')].concat(lastRows.map(function (r) {
      return r.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(',');
    }));
    var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '清单定额查漏补缺.csv';
    a.click();
  };
})();
