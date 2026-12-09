/* 清单定额查漏补缺 v1.1 —— 按项目名称相似度匹配清单指引 + 预算基价
   依赖：跨域 bid-list-quota/js/qd_lib.js、qdfill.js；本地 data/quota-base-2020.js（基价+名称，懒加载）
   v1.1：①自带基价（此前只加载名称表，定额列恒为「—」）②默认全专业检索，可勾「仅本专业」
          ③支持「名称+单位」两列粘贴 ④加载失败明确报错 ⑤未匹配文案修正 */
(function () {
  'use strict';
  var VER = '20261209b';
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
  var UNITS = { m: 1, 'm2': 1, 'm²': 1, 'm3': 1, 'm³': 1, 个: 1, 台: 1, 套: 1, 组: 1, 根: 1, 只: 1, 块: 1, 处: 1, 点: 1, 系统: 1, 项: 1, 樘: 1, kg: 1, t: 1, 延长米: 1, 座: 1, 片: 1, 副: 1, 对: 1 };

  var baseLoading = false, baseLoaded = false, baseErr = '', q = [];
  function ensureBase(cb) {
    if (baseLoaded || (window.BID_QUOTA_BASE && window.BID_QUOTA_BASE.base)) { baseLoaded = true; cb(); return; }
    q.push(cb);
    if (baseLoading) return;
    baseLoading = true;
    var s = document.createElement('script');
    s.src = 'data/quota-base-2020.js?v=' + VER;
    s.onload = function () { baseLoading = false; baseLoaded = true; q.splice(0).forEach(function (f) { f(); }); };
    s.onerror = function () { baseLoading = false; baseErr = '基价库 data/quota-base-2020.js 加载失败'; q.splice(0).forEach(function (f) { f(); }); };
    document.body.appendChild(s);
  }

  var css = document.createElement('style');
  css.textContent = [
    '#qfBtn{position:fixed;left:16px;bottom:64px;z-index:9998;padding:9px 14px;border:none;border-radius:20px;',
    'background:#0f766e;color:#fff;font-size:13px;cursor:pointer;box-shadow:0 4px 12px rgba(15,118,110,.28)}',
    '#qfBtn:hover{background:#0d6a62}',
    '#qfMask{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:9999;display:none}',
    '#qfBox{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(1120px,95vw);max-height:88vh;',
    'background:#fff;border-radius:12px;z-index:10000;display:none;flex-direction:column;overflow:hidden}',
    '#qfBox h3{margin:0;padding:14px 18px;background:#0f766e;color:#fff;font-size:15px;font-weight:600}',
    '#qfBox .bd{padding:14px 18px;overflow:auto}',
    '#qfBox textarea{width:100%;height:96px;box-sizing:border-box;padding:8px 10px;border:1px solid #cbd5e1;',
    'border-radius:8px;font-size:13px;font-family:inherit;resize:vertical}',
    '#qfBox .row{display:flex;gap:10px;align-items:center;margin-top:10px;flex-wrap:wrap}',
    '#qfBox button.act{padding:8px 16px;border:none;border-radius:8px;background:#0f766e;color:#fff;font-size:13px;cursor:pointer}',
    '#qfBox button.gh{background:#e2e8f0;color:#334155}',
    '#qfBox label.ck{font-size:12.5px;color:#334155;display:flex;align-items:center;gap:4px;cursor:pointer}',
    '#qfTb{width:100%;border-collapse:collapse;margin-top:12px;font-size:12.5px}',
    '#qfTb th,#qfTb td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}',
    '#qfTb th{background:#f1f5f9;font-weight:600;white-space:nowrap}',
    '#qfTb .mono{font-family:ui-monospace,Consolas,monospace}',
    '#qfTb .t-h{color:#0f766e;font-weight:600}#qfTb .t-m{color:#b45309}#qfTb .t-l{color:#b91c1c}',
    '#qfTb .tag{display:inline-block;margin-left:4px;padding:0 5px;border-radius:4px;background:#e0f2f1;color:#0f766e;font-size:11px}',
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
    '<div class="bd"><textarea id="qfIn" placeholder="每行一个项目名称，可从 Excel 直接粘贴；也支持两列「名称 + 单位」，如：单层百叶风口 500*300&#9;个"></textarea>' +
    '<div class="row"><button class="act" id="qfRun">开始匹配</button>' +
    '<label class="ck"><input type="checkbox" id="qfOnly"> 仅本专业</label>' +
    '<button class="act gh" id="qfCopy">复制结果</button>' +
    '<button class="act gh" id="qfCsv">导出 CSV</button>' +
    '<button class="act gh" id="qfClose">关闭</button></div>' +
    '<div id="qfTip">匹配口径：先用清单指引（天津2025 安装+建筑+装饰，'+((window.BID_QDLIB&&BID_QDLIB.items)?BID_QDLIB.items.length:'1600')+' 条）按名称相似度选清单，再在对应定额册内选定额子目（含规格就近向上）；定额基价 18733 条。' +
    '默认全专业检索，勾选「仅本专业」只在本站专业范围内匹配。置信「高」可直接用，「中」建议核对，「低」请人工确认。</div>' +
    '<div id="qfOut"></div></div>';
  document.body.appendChild(mask); document.body.appendChild(box);

  var lastRows = [];
  function open() { mask.style.display = 'block'; box.style.display = 'flex'; document.getElementById('qfIn').focus(); }
  function close() { mask.style.display = 'none'; box.style.display = 'none'; }
  btn.onclick = open; mask.onclick = close;
  document.getElementById('qfClose').onclick = close;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function tier(c) { return c >= 0.62 ? ['高', 't-h'] : (c >= 0.45 ? ['中', 't-m'] : ['低', 't-l']); }

  /* 一行拆成 [名称, 单位]：优先 tab / 逗号 / 竖线，其次末尾单位词 */
  function parseLine(line) {
    var parts = line.split(/\t|\||,|，|;/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (parts.length >= 2) {
      var last = parts[parts.length - 1];
      if (UNITS[last]) return [parts.slice(0, -1).join(' '), last];
      if (parts.length === 2) return [parts[0], ''];
    }
    var m = line.match(/\s([a-zA-Z²³0-9]+|[\u4e00-\u9fff]{1,2})$/);
    if (m && UNITS[m[1]]) return [line.slice(0, m.index).trim(), m[1]];
    return [line, ''];
  }

  function run() {
    var txt = document.getElementById('qfIn').value || '';
    var lines = txt.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!lines.length) { document.getElementById('qfOut').innerHTML = '<p style="color:#b91c1c">请先粘贴项目名称</p>'; return; }
    var only = document.getElementById('qfOnly').checked;
    document.getElementById('qfOut').innerHTML = '<p style="color:#64748b">正在载入基价库并匹配…</p>';
    ensureBase(function () {
      if (!window.QDFILL || !window.BID_QDLIB) {
        document.getElementById('qfOut').innerHTML = '<p style="color:#b91c1c">匹配引擎未加载成功（跨域脚本 qd_lib.js / qdfill.js），请刷新页面重试</p>';
        return;
      }
      if (baseErr) {
        document.getElementById('qfOut').innerHTML = '<p style="color:#b91c1c">' + esc(baseErr) + '，清单可匹配但定额基价不可用，请刷新重试</p>';
      }
      var html = ['<table id="qfTb"><thead><tr><th>#</th><th>项目名称</th><th>清单编码</th><th>清单名称</th>',
        '<th>单位</th><th>置信</th><th>定额编码</th><th>定额名称</th><th>基价</th></tr></thead><tbody>'];
      lastRows = [];
      lines.forEach(function (line, i) {
        var pl = parseLine(line), nm = pl[0], un = pl[1];
        var r = null, scope = only ? PROF : '';
        try { r = window.QDFILL.find(nm, scope, un, 1, 1); } catch (e) { r = null; }
        var t = r && r[0], qq = t && t['定额'] && t['定额'][0];
        // 本专业无结果时自动退回全专业，避免把通风/智能化项误判为「未匹配」
        var cross = false;
        if (only && (!t || t['置信'] < 0.45)) {
          try { var r2 = window.QDFILL.find(nm, '', un, 1, 1); } catch (e) { r2 = null; }
          if (r2 && r2[0] && (!t || r2[0]['置信'] > t['置信'])) { t = r2[0]; qq = t['定额'] && t['定额'][0]; cross = true; }
        }
        if (!t) {
          html.push('<tr><td>' + (i + 1) + '</td><td>' + esc(nm) + '</td><td colspan="7" class="t-l">未匹配（分部标题/汇总行/非安装专业项）</td></tr>');
          lastRows.push([nm, '', '', un, '', '', '', '', '']);
          return;
        }
        var tr = tier(t['置信']);
        html.push('<tr><td>' + (i + 1) + '</td><td>' + esc(nm) + '</td>' +
          '<td class="mono">' + esc(t['清单编码']) + '</td><td>' + esc(t['清单名称']) + (cross ? '<span class="tag">全专业</span>' : '') + '</td>' +
          '<td>' + esc(un || t['清单单位']) + '</td><td class="' + tr[1] + '">' + tr[0] + '</td>' +
          '<td class="mono">' + (qq ? esc(qq['编码']) : '—') + '</td>' +
          '<td>' + (qq ? esc(qq['名称']) : '—') + '</td>' +
          '<td class="mono">' + (qq && qq['基价'] ? qq['基价'] : '—') + '</td></tr>');
        lastRows.push([nm, t['清单编码'], t['清单名称'], un || t['清单单位'], tr[0],
          qq ? qq['编码'] : '', qq ? qq['名称'] : '', qq ? qq['基价'] : '', qq ? qq['单位'] : '']);
      });
      html.push('</tbody></table>');
      document.getElementById('qfOut').innerHTML = html.join('');
      document.getElementById('qfTip').textContent = '共 ' + lines.length + ' 行；置信「高」可直接用，「中」建议核对，「低」请人工确认。定额基价口径：人工费+材料费+机械费，不含主材/设备。';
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
