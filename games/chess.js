(function () {
  'use strict';
  window.GL_GAMES = window.GL_GAMES || {};

  /* ---------- Chess engine (full legal move generation) ---------- */
  var VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  var GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  // Piece-square tables, White's view, index 0 = a8.
  var PST = {
    p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10,
        5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5,
        5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40,
        -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30,
        -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30,
        -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10,
        -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10,
        -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10,
        -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5,
        -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5,
        -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10,
        -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5,
        -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30,
        -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30,
        -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10,
        20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20]
  };
  function opp(c) { return c === 'w' ? 'b' : 'w'; }
  function rc(i) { return [Math.floor(i / 8), i % 8]; }
  function sqName(i) { var p = rc(i); return 'abcdefgh'[p[1]] + (8 - p[0]); }
  function initialState() {
    var back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'], board = new Array(64).fill(null);
    for (var c = 0; c < 8; c++) {
      board[c] = { t: back[c], c: 'b' }; board[8 + c] = { t: 'p', c: 'b' };
      board[48 + c] = { t: 'p', c: 'w' }; board[56 + c] = { t: back[c], c: 'w' };
    }
    return { board: board, turn: 'w', castling: { K: true, Q: true, k: true, q: true },
      ep: -1, half: 0 };
  }
  function fromFEN(fen) {
    var parts = fen.trim().split(/\s+/), board = new Array(64).fill(null), i = 0;
    parts[0].split('/').forEach(function (row) {
      row.split('').forEach(function (ch) {
        if (/\d/.test(ch)) i += +ch;
        else { board[i++] = { t: ch.toLowerCase(), c: ch === ch.toUpperCase() ? 'w' : 'b' }; }
      });
    });
    var cast = parts[2] || '-';
    var ep = -1;
    if (parts[3] && parts[3] !== '-') ep = (8 - (+parts[3][1])) * 8 + 'abcdefgh'.indexOf(parts[3][0]);
    return { board: board, turn: parts[1] || 'w',
      castling: { K: cast.indexOf('K') >= 0, Q: cast.indexOf('Q') >= 0,
        k: cast.indexOf('k') >= 0, q: cast.indexOf('q') >= 0 },
      ep: ep, half: +(parts[4] || 0) };
  }
  function attacked(board, sq, by) {
    var p = rc(sq), r = p[0], c = p[1], i, rr, cc, piece;
    var pawnRow = by === 'w' ? r + 1 : r - 1; // where an attacking pawn sits
    [-1, 1].forEach(function (dc) {
      cc = c + dc;
      if (pawnRow >= 0 && pawnRow < 8 && cc >= 0 && cc < 8) {
        piece = board[pawnRow * 8 + cc];
        if (piece && piece.c === by && piece.t === 'p') attacked._hit = true;
      }
    });
    if (attacked._hit) { attacked._hit = false; return true; }
    var jumps = { n: [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]],
      k: [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]] };
    for (var t in jumps) {
      for (i = 0; i < jumps[t].length; i++) {
        rr = r + jumps[t][i][0]; cc = c + jumps[t][i][1];
        if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
        piece = board[rr * 8 + cc];
        if (piece && piece.c === by && piece.t === t) return true;
      }
    }
    var rays = [[[[0,1],[0,-1],[1,0],[-1,0]], 'rq'], [[[1,1],[1,-1],[-1,1],[-1,-1]], 'bq']];
    for (var g = 0; g < 2; g++) {
      for (i = 0; i < 4; i++) {
        rr = r; cc = c;
        while (true) {
          rr += rays[g][0][i][0]; cc += rays[g][0][i][1];
          if (rr < 0 || rr > 7 || cc < 0 || cc > 7) break;
          piece = board[rr * 8 + cc];
          if (piece) {
            if (piece.c === by && rays[g][1].indexOf(piece.t) >= 0) return true;
            break;
          }
        }
      }
    }
    return false;
  }
  function kingSq(board, color) {
    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (p && p.t === 'k' && p.c === color) return i;
    }
    return -1;
  }
  function inCheck(state, color) {
    return attacked(state.board, kingSq(state.board, color), opp(color));
  }
  function pseudoMoves(state, color) {
    var board = state.board, moves = [];
    function add(from, to, extra) {
      var m = { from: from, to: to, piece: board[from].t, color: color,
        captured: board[to] ? board[to].t : null };
      if (extra) for (var k in extra) m[k] = extra[k];
      moves.push(m);
    }
    for (var i = 0; i < 64; i++) {
      var piece = board[i];
      if (!piece || piece.c !== color) continue;
      var p = rc(i), r = p[0], c = p[1];
      if (piece.t === 'p') {
        var dir = color === 'w' ? -1 : 1;
        var startRow = color === 'w' ? 6 : 1, promoRow = color === 'w' ? 0 : 7;
        var oneR = r + dir;
        if (oneR >= 0 && oneR < 8 && !board[oneR * 8 + c]) {
          add(i, oneR * 8 + c, oneR === promoRow ? { promo: 'q' } : null);
          var twoR = r + dir * 2;
          if (r === startRow && !board[twoR * 8 + c]) add(i, twoR * 8 + c, { double: true });
        }
        [-1, 1].forEach(function (dc) {
          var cc = c + dc;
          if (oneR < 0 || oneR > 7 || cc < 0 || cc > 7) return;
          var to = oneR * 8 + cc, target = board[to];
          if (target && target.c !== color) {
            add(i, to, oneR === promoRow ? { promo: 'q' } : null);
          } else if (!target && to === state.ep) {
            var victim = board[r * 8 + cc];
            if (victim && victim.t === 'p' && victim.c !== color) {
              add(i, to, { ep: true, captured: 'p' });
            }
          }
        });
      } else if (piece.t === 'n' || piece.t === 'k') {
        var offs = piece.t === 'n'
          ? [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]
          : [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
        offs.forEach(function (d) {
          var rr = r + d[0], cc = c + d[1];
          if (rr < 0 || rr > 7 || cc < 0 || cc > 7) return;
          var target = board[rr * 8 + cc];
          if (!target || target.c !== color) add(i, rr * 8 + cc);
        });
        if (piece.t === 'k') { // castling
          var home = color === 'w' ? 60 : 4, enemy = opp(color);
          var rights = color === 'w' ? ['K', 'Q'] : ['k', 'q'];
          if (i === home && !attacked(board, home, enemy)) {
            var rookK = board[home + 3], rookQ = board[home - 4];
            if (state.castling[rights[0]] && rookK && rookK.t === 'r' && rookK.c === color &&
                !board[home + 1] && !board[home + 2] &&
                !attacked(board, home + 1, enemy) && !attacked(board, home + 2, enemy)) {
              add(i, home + 2, { castle: 'K' });
            }
            if (state.castling[rights[1]] && rookQ && rookQ.t === 'r' && rookQ.c === color &&
                !board[home - 1] && !board[home - 2] && !board[home - 3] &&
                !attacked(board, home - 1, enemy) && !attacked(board, home - 2, enemy)) {
              add(i, home - 2, { castle: 'Q' });
            }
          }
        }
      } else {
        var dirs = piece.t === 'b' ? [[1,1],[1,-1],[-1,1],[-1,-1]]
          : piece.t === 'r' ? [[0,1],[0,-1],[1,0],[-1,0]]
          : [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
        dirs.forEach(function (d) {
          var rr = r, cc = c;
          while (true) {
            rr += d[0]; cc += d[1];
            if (rr < 0 || rr > 7 || cc < 0 || cc > 7) break;
            var target = board[rr * 8 + cc];
            if (!target) add(i, rr * 8 + cc);
            else { if (target.c !== color) add(i, rr * 8 + cc); break; }
          }
        });
      }
    }
    return moves;
  }
  function applyMove(state, m) {
    var board = state.board.slice();
    var castling = { K: state.castling.K, Q: state.castling.Q,
      k: state.castling.k, q: state.castling.q };
    var piece = board[m.from];
    board[m.from] = null;
    if (m.ep) board[Math.floor(m.from / 8) * 8 + (m.to % 8)] = null;
    board[m.to] = m.promo ? { t: 'q', c: m.color } : piece;
    if (m.castle === 'K') { board[m.to - 1] = board[m.to + 1]; board[m.to + 1] = null; }
    if (m.castle === 'Q') { board[m.to + 1] = board[m.to - 2]; board[m.to - 2] = null; }
    if (piece.t === 'k') {
      if (m.color === 'w') { castling.K = castling.Q = false; }
      else { castling.k = castling.q = false; }
    }
    [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']].forEach(function (pair) {
      if (m.from === pair[0] || m.to === pair[0]) castling[pair[1]] = false;
    });
    return { board: board, turn: opp(state.turn), castling: castling,
      ep: m.double ? (m.from + m.to) / 2 : -1,
      half: (piece.t === 'p' || m.captured) ? 0 : state.half + 1 };
  }
  function legalMoves(state, color) {
    color = color || state.turn;
    return pseudoMoves(state, color).filter(function (m) {
      var next = applyMove(state, m);
      return !attacked(next.board, kingSq(next.board, color), opp(color));
    });
  }
  function insufficientMaterial(board) {
    var rest = board.filter(function (p) { return p && p.t !== 'k'; });
    return rest.length === 0 ||
      (rest.length === 1 && (rest[0].t === 'b' || rest[0].t === 'n'));
  }
  function evaluate(state) { // centipawns, White positive
    var score = 0;
    for (var i = 0; i < 64; i++) {
      var p = state.board[i];
      if (!p) continue;
      var pstIdx = p.c === 'w' ? i : (7 - Math.floor(i / 8)) * 8 + (i % 8);
      var v = VAL[p.t] + PST[p.t][pstIdx];
      score += p.c === 'w' ? v : -v;
    }
    return score;
  }
  function ordered(moves) {
    return moves.sort(function (a, b) {
      var sa = a.captured ? VAL[a.captured] * 10 - VAL[a.piece] : 0;
      var sb = b.captured ? VAL[b.captured] * 10 - VAL[b.piece] : 0;
      return sb - sa;
    });
  }
  function minimax(state, depth, alpha, beta, ply) {
    if (depth === 0) return evaluate(state);
    var moves = ordered(legalMoves(state));
    if (!moves.length) {
      if (inCheck(state, state.turn)) {
        return state.turn === 'w' ? -100000 + ply : 100000 - ply;
      }
      return 0; // stalemate
    }
    if (state.half >= 100 || insufficientMaterial(state.board)) return 0;
    var i, v;
    if (state.turn === 'w') {
      var bestW = -Infinity;
      for (i = 0; i < moves.length; i++) {
        v = minimax(applyMove(state, moves[i]), depth - 1, alpha, beta, ply + 1);
        bestW = Math.max(bestW, v); alpha = Math.max(alpha, v);
        if (beta <= alpha) break;
      }
      return bestW;
    }
    var bestB = Infinity;
    for (i = 0; i < moves.length; i++) {
      v = minimax(applyMove(state, moves[i]), depth - 1, alpha, beta, ply + 1);
      bestB = Math.min(bestB, v); beta = Math.min(beta, v);
      if (beta <= alpha) break;
    }
    return bestB;
  }
  function chooseAiMove(state, diff, rand) {
    var moves = ordered(legalMoves(state));
    if (!moves.length) return null;
    if (diff === 'easy' && rand(0, 1) < 0.25) {
      return moves[Math.floor(rand(0, moves.length)) % moves.length];
    }
    var depth = diff === 'easy' ? 1 : 2; // minimax depth 2
    var maximizing = state.turn === 'w', scored = moves.map(function (m) {
      return { m: m, s: minimax(applyMove(state, m), depth - 1, -Infinity, Infinity, 1) };
    });
    scored.sort(function (a, b) { return maximizing ? b.s - a.s : a.s - b.s; });
    if (diff === 'easy') {
      var pool = scored.filter(function (x) {
        return maximizing ? x.s >= scored[0].s - 150 : x.s <= scored[0].s + 150;
      });
      return pool[Math.floor(rand(0, pool.length)) % pool.length].m;
    }
    if (diff === 'normal') {
      var near = scored.filter(function (x) { return Math.abs(x.s - scored[0].s) <= 25; });
      return near[Math.floor(rand(0, near.length)) % near.length].m;
    }
    return scored[0].m;
  }
  function notation(state, m, legal) {
    if (m.castle) return m.castle === 'K' ? 'O-O' : 'O-O-O';
    var s = '';
    if (m.piece === 'p') {
      if (m.captured) s += 'abcdefgh'[m.from % 8] + 'x';
    } else {
      s += m.piece.toUpperCase();
      var rivals = legal.filter(function (x) {
        return x.piece === m.piece && x.to === m.to && x.from !== m.from;
      });
      if (rivals.length) {
        var sameFile = rivals.some(function (x) { return x.from % 8 === m.from % 8; });
        s += sameFile ? String(8 - Math.floor(m.from / 8)) : 'abcdefgh'[m.from % 8];
      }
      if (m.captured) s += 'x';
    }
    s += sqName(m.to);
    if (m.promo) s += '=Q';
    return s;
  }

  /* ---------- UI ---------- */
  function mount(el, api) {
    var diff = api.difficulty || 'normal';
    var twoP = api.mode === '2p';
    var names = api.names && api.names.length ? api.names : ['You', 'Player 2'];
    var state, selected, legal, lastMove, history, snapshots, capturedBy;
    var paused, over, destroyed, aiTimer = null, thinking = false;

    el.innerHTML =
      '<style>' +
      '.gl-chess{font-family:system-ui,sans-serif;color:#eef2ff;text-align:center;user-select:none;-webkit-user-select:none}' +
      '.gl-chess .wrap{display:flex;gap:14px;justify-content:center;align-items:flex-start;flex-wrap:wrap}' +
      '.gl-chess .bd{display:grid;grid-template-columns:repeat(8,1fr);width:min(94vw,520px);aspect-ratio:1;border-radius:12px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.45);border:5px solid #5b3a1e}' +
      '.gl-chess .sq{border:0;padding:0;position:relative;cursor:pointer;font-size:clamp(26px,7.4vw,44px);line-height:1;display:flex;align-items:center;justify-content:center}' +
      '.gl-chess .light{background:#f0d9b5}.gl-chess .dark{background:#b58863}' +
      '.gl-chess .sq.last{box-shadow:inset 0 0 0 100px rgba(255,213,79,.55)}' +
      '.gl-chess .sq.sel{box-shadow:inset 0 0 0 4px #2e9e5b,inset 0 0 0 100px rgba(46,158,91,.35)}' +
      '.gl-chess .sq.check{box-shadow:inset 0 0 0 100px rgba(255,60,60,.65)}' +
      '.gl-chess .dot{position:absolute;width:30%;height:30%;border-radius:50%;background:rgba(20,90,40,.45);pointer-events:none}' +
      '.gl-chess .ring{position:absolute;inset:4%;border:5px solid rgba(20,90,40,.55);border-radius:50%;pointer-events:none}' +
      '.gl-chess .coord{position:absolute;font-size:10px;font-weight:700;opacity:.75;pointer-events:none}' +
      '.gl-chess .pw{color:#fff;text-shadow:0 0 3px #000,0 2px 2px rgba(0,0,0,.7),1px 0 0 #333,-1px 0 0 #333,0 1px 0 #333,0 -1px 0 #333}' +
      '.gl-chess .pb{color:#161616;text-shadow:0 1px 2px rgba(255,255,255,.45)}' +
      '.gl-chess .side{min-width:170px;max-width:230px;text-align:left}' +
      '.gl-chess .status{font-weight:800;font-size:17px;margin:2px 0 8px}' +
      '.gl-chess .cap{font-size:21px;min-height:27px;letter-spacing:1px}' +
      '.gl-chess .caplbl{font-size:12px;opacity:.8;margin-top:6px}' +
      '.gl-chess .moves{background:#1a2142;border-radius:10px;padding:8px 10px;font-size:13px;max-height:118px;overflow:auto;margin:10px 0;line-height:1.55}' +
      '.gl-chess .btn{background:#ffd166;color:#231a00;border:0;border-radius:999px;padding:8px 15px;font-weight:700;cursor:pointer;margin:0 6px 6px 0}' +
      '.gl-chess .btn.ghost{background:#2a3468;color:#eef2ff}' +
      '.gl-chess .hint{opacity:.85;font-size:13px}' +
      '</style>' +
      '<div class="gl-chess"><div class="wrap">' +
      '<div class="bd" role="grid" aria-label="Chess board"></div>' +
      '<div class="side"><div class="status"></div>' +
      '<div class="caplbl"></div><div class="cap capb"></div>' +
      '<div class="caplbl"></div><div class="cap capw"></div>' +
      '<div class="moves"></div>' +
      '<button class="btn undo" type="button">↩ Undo</button>' +
      '<button class="btn ghost resign" type="button">🏳 Resign</button>' +
      '<p class="hint">Tap a piece, then a highlighted square. Promotion is auto-queen. ' +
      (twoP ? 'Two players, same device.' : 'You play White vs the computer.') + '</p>' +
      '</div></div></div>';

    var boardEl = el.querySelector('.bd'), statusEl = el.querySelector('.status');
    var movesEl = el.querySelector('.moves');
    var capEls = { w: el.querySelector('.capw'), b: el.querySelector('.capb') };
    var capLbls = el.querySelectorAll('.caplbl');
    var sqEls = [];
    for (var i = 0; i < 64; i++) {
      var b = document.createElement('button');
      b.type = 'button'; b.dataset.i = i;
      b.setAttribute('aria-label', sqName(i));
      boardEl.appendChild(b); sqEls.push(b);
    }
    function playerName(color) {
      if (twoP) return (color === 'w' ? names[0] : (names[1] || 'Player 2')) +
        ' (' + (color === 'w' ? 'White' : 'Black') + ')';
      return color === 'w' ? names[0] + ' (White)' : 'Computer (Black)';
    }
    function materialDiff() { // pawns, White positive
      var s = 0;
      state.board.forEach(function (p) { if (p) s += (p.c === 'w' ? 1 : -1) * VAL[p.t]; });
      return s / 100;
    }
    function capturedScore() {
      return capturedBy.w.reduce(function (s, t) { return s + VAL[t] / 10; }, 0);
    }
    function render(statusText) {
      var checkSq = inCheck(state, state.turn) ? kingSq(state.board, state.turn) : -1;
      var legalTargets = {};
      if (selected >= 0) legal.forEach(function (m) {
        if (m.from === selected) legalTargets[m.to] = m;
      });
      sqEls.forEach(function (sq, idx) {
        var r = Math.floor(idx / 8), c = idx % 8, piece = state.board[idx];
        sq.className = 'sq ' + ((r + c) % 2 ? 'dark' : 'light') +
          (lastMove && (idx === lastMove.from || idx === lastMove.to) ? ' last' : '') +
          (idx === selected ? ' sel' : '') + (idx === checkSq ? ' check' : '');
        var html = '';
        if (c === 0) html += '<span class="coord" style="left:3px;top:2px;color:' +
          ((r + c) % 2 ? '#f0d9b5' : '#b58863') + '">' + (8 - r) + '</span>';
        if (r === 7) html += '<span class="coord" style="right:3px;bottom:2px;color:' +
          ((r + c) % 2 ? '#f0d9b5' : '#b58863') + '">' + 'abcdefgh'[c] + '</span>';
        if (piece) html += '<span class="' + (piece.c === 'w' ? 'pw' : 'pb') + '">' +
          GLYPH[piece.t] + '</span>';
        if (legalTargets[idx]) html += piece || legalTargets[idx].ep
          ? '<span class="ring"></span>' : '<span class="dot"></span>';
        sq.innerHTML = html;
      });
      var diffPawns = materialDiff();
      capLbls[0].textContent = playerName('b') + ' captured' +
        (diffPawns < 0 ? '  +' + Math.abs(diffPawns) : '');
      capLbls[1].textContent = playerName('w') + ' captured' +
        (diffPawns > 0 ? '  +' + diffPawns : '');
      capEls.b.innerHTML = capturedBy.b.slice()
        .sort(function (a, bb) { return VAL[bb] - VAL[a]; })
        .map(function (t) { return '<span class="pw">' + GLYPH[t] + '</span>'; }).join('');
      capEls.w.innerHTML = capturedBy.w.slice()
        .sort(function (a, bb) { return VAL[bb] - VAL[a]; })
        .map(function (t) { return '<span class="pb">' + GLYPH[t] + '</span>'; }).join('');
      var lines = [];
      for (var h = 0; h < history.length; h += 2) {
        lines.push((h / 2 + 1) + '. ' + history[h] + (history[h + 1] ? '  ' + history[h + 1] : ''));
      }
      movesEl.innerHTML = lines.length ? lines.join('<br>') : '<i>No moves yet</i>';
      movesEl.scrollTop = movesEl.scrollHeight;
      statusEl.textContent = statusText;
      api.setInfo(statusText + (paused ? ' · Paused' : ''));
      api.setScore(Math.round(capturedScore()));
    }
    function endGame(score, msg) {
      over = true; selected = -1;
      render(msg);
      api.end(score, msg);
    }
    function afterMove() {
      legal = legalMoves(state);
      var check = inCheck(state, state.turn);
      if (!legal.length) {
        if (check) {
          var winner = opp(state.turn);
          history[history.length - 1] += '#';
          api.beep(880, 0.3);
          var score = twoP ? 1000
            : winner === 'w' ? 1000 + Math.round(capturedScore()) : Math.round(capturedScore());
          return endGame(score, 'Checkmate! ' + playerName(winner) + ' wins in ' +
            Math.ceil(history.length / 2) + ' moves.');
        }
        return endGame(twoP ? 500 : 500 + Math.round(capturedScore() / 2),
          'Stalemate — the game is a draw.');
      }
      if (state.half >= 100) return endGame(500, 'Draw by the fifty-move rule.');
      if (insufficientMaterial(state.board)) {
        return endGame(500, 'Draw — neither side has enough material to mate.');
      }
      if (check) history[history.length - 1] += '+';
      var turnText = playerName(state.turn) + ' to move' + (check ? ' — check!' : '');
      render(turnText);
      if (!twoP && state.turn === 'b' && !over) scheduleAi();
    }
    function doMove(m) {
      snapshots.push({ state: state, history: history.slice(),
        capturedBy: { w: capturedBy.w.slice(), b: capturedBy.b.slice() },
        lastMove: lastMove });
      var note = notation(state, m, legal);
      if (m.captured) capturedBy[m.color].push(m.captured);
      state = applyMove(state, m);
      history.push(note);
      lastMove = m; selected = -1;
      api.beep(m.castle ? 700 : m.captured ? 980 : 520, m.captured ? 0.14 : 0.07);
      afterMove();
    }
    function scheduleAi() {
      thinking = true;
      render('Computer is thinking…');
      aiTimer = setTimeout(function aiStep() {
        if (destroyed || over) { thinking = false; return; }
        if (paused) { aiTimer = setTimeout(aiStep, 300); return; }
        var m = chooseAiMove(state, diff, api.rand);
        thinking = false;
        if (m) doMove(m);
      }, 350);
    }
    function humanTurn() {
      return !over && !paused && !thinking && (twoP || state.turn === 'w');
    }
    function onSquare(e) {
      if (!humanTurn()) return;
      var idx = +e.currentTarget.dataset.i, piece = state.board[idx];
      if (selected >= 0) {
        var m = legal.filter(function (x) { return x.from === selected && x.to === idx; })[0];
        if (m) { doMove(m); return; }
      }
      if (piece && piece.c === state.turn) {
        selected = idx === selected ? -1 : idx;
        api.beep(600, 0.04);
        render(playerName(state.turn) + ' to move');
      } else if (selected >= 0) {
        selected = -1;
        render(playerName(state.turn) + ' to move');
      }
    }
    function onUndo() {
      if (paused || thinking || over || !snapshots.length) return;
      var steps = (!twoP && snapshots.length >= 2 && state.turn === 'w') ? 2 : 1;
      var snap = null;
      for (var s = 0; s < steps; s++) snap = snapshots.pop();
      state = snap.state; history = snap.history; capturedBy = snap.capturedBy;
      lastMove = snap.lastMove; selected = -1; over = false;
      legal = legalMoves(state);
      api.beep(420, 0.08);
      render(playerName(state.turn) + ' to move');
      if (!twoP && state.turn === 'b') scheduleAi();
    }
    function onResign() {
      if (over || paused) return;
      var loser = twoP ? state.turn : 'w', winner = opp(loser);
      api.beep(220, 0.35);
      endGame(twoP ? 1000 : Math.round(capturedScore()),
        playerName(loser) + ' resigned. ' + playerName(winner) + ' wins!');
    }
    function onKey(e) {
      var active = document.activeElement;
      if (!active || sqEls.indexOf(active) < 0) return;
      var idx = +active.dataset.i, r = Math.floor(idx / 8), c = idx % 8;
      if (e.key === 'ArrowUp') r = Math.max(0, r - 1);
      else if (e.key === 'ArrowDown') r = Math.min(7, r + 1);
      else if (e.key === 'ArrowLeft') c = Math.max(0, c - 1);
      else if (e.key === 'ArrowRight') c = Math.min(7, c + 1);
      else return;
      e.preventDefault();
      sqEls[r * 8 + c].focus();
    }
    sqEls.forEach(function (sq) { sq.addEventListener('click', onSquare); });
    el.querySelector('.undo').addEventListener('click', onUndo);
    el.querySelector('.resign').addEventListener('click', onResign);
    document.addEventListener('keydown', onKey);

    function reset() {
      if (aiTimer) clearTimeout(aiTimer);
      state = initialState(); selected = -1; lastMove = null;
      history = []; snapshots = []; capturedBy = { w: [], b: [] };
      paused = false; over = false; thinking = false;
      legal = legalMoves(state);
      api.setScore(0);
      render(playerName('w') + ' to move');
    }
    destroyed = false;
    if (api.onPause) api.onPause(function () {
      paused = true;
      render(playerName(state.turn) + ' to move');
    });
    if (api.onResume) api.onResume(function () {
      paused = false;
      render(playerName(state.turn) + ' to move');
    });
    if (api.onRestart) api.onRestart(reset);
    reset();

    return function cleanup() {
      destroyed = true;
      if (aiTimer) clearTimeout(aiTimer);
      document.removeEventListener('keydown', onKey);
      sqEls.forEach(function (sq) { sq.removeEventListener('click', onSquare); });
      el.innerHTML = '';
    };
  }
  mount._test = { initialState: initialState, fromFEN: fromFEN, legalMoves: legalMoves,
    applyMove: applyMove, inCheck: inCheck, chooseAiMove: chooseAiMove,
    evaluate: evaluate, sqName: sqName };
  window.GL_GAMES['chess'] = mount;
})();
