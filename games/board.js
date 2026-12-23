/* Gaming Land — board games: checkers, reversi, connect4, tictactoe, ludo, snakes,
   gomoku, dots, mancala, morris. Shared engine; pure logic in window.GL_LOGIC.board
   (loadable in Node with a window stub). Players are 0 and 1 throughout. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  root.GL_GAMES = root.GL_GAMES || {};
  root.GL_LOGIC = root.GL_LOGIC || {};
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function pick(a, rng) { return a[Math.floor((rng || Math.random)() * a.length)]; }

  /* ================= CHECKERS (English draughts, mandatory capture, multi-jump) ================= */
  var checkers = (function () {
    function owner(v) { return v ? (v - 1) % 2 : -1; }
    function initial() {
      var b = new Array(64).fill(0);
      for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
        if ((r + c) % 2 === 0) continue;
        if (r < 3) b[r * 8 + c] = 2; else if (r > 4) b[r * 8 + c] = 1;
      }
      return { b: b, turn: 0, must: null, quiet: 0 };
    }
    function dirs(v) { if (v > 2) return [[-1,-1],[-1,1],[1,-1],[1,1]]; return owner(v) === 0 ? [[-1,-1],[-1,1]] : [[1,-1],[1,1]]; }
    function moves(state) {
      var caps = [], quiet = [], b = state.b;
      for (var i = 0; i < 64; i++) {
        if (owner(b[i]) !== state.turn) continue;
        if (state.must !== null && state.must !== undefined && i !== state.must) continue;
        var r = Math.floor(i / 8), c = i % 8;
        dirs(b[i]).forEach(function (d) {
          var r1 = r + d[0], c1 = c + d[1], r2 = r + 2 * d[0], c2 = c + 2 * d[1];
          if (r1 < 0 || r1 > 7 || c1 < 0 || c1 > 7) return;
          var j = r1 * 8 + c1;
          if (!b[j] && state.must == null) quiet.push({ from: i, to: j });
          else if (owner(b[j]) === 1 - state.turn && r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8 && !b[r2 * 8 + c2])
            caps.push({ from: i, to: r2 * 8 + c2, capture: j });
        });
      }
      return caps.length ? caps : quiet;
    }
    function apply(state, m) {
      var s = { b: state.b.slice(), turn: state.turn, must: null, quiet: (state.quiet || 0) + 1 };
      var v = s.b[m.from]; s.b[m.from] = 0;
      if (m.capture !== undefined) s.b[m.capture] = 0;
      var r = Math.floor(m.to / 8), promoted = false;
      if (v <= 2 && ((owner(v) === 0 && r === 0) || (owner(v) === 1 && r === 7))) { v += 2; promoted = true; }
      if (m.capture !== undefined || promoted) s.quiet = 0;
      s.b[m.to] = v;
      if (m.capture !== undefined && !promoted) {
        s.must = m.to;
        if (moves(s).length) return s; /* multi-jump continues */
        s.must = null;
      }
      s.turn = 1 - state.turn;
      return s;
    }
    function winner(state) { if ((state.quiet || 0) >= 80) return -1; return moves(state).length ? null : 1 - state.turn; }
    function evaluate(state, p) {
      var s = 0;
      for (var i = 0; i < 64; i++) { var v = state.b[i]; if (!v) continue;
        var val = v > 2 ? 300 : 100 + (owner(v) === 0 ? 7 - Math.floor(i / 8) : Math.floor(i / 8)) * 4;
        s += owner(v) === p ? val : -val; }
      return s;
    }
    function minimax(state, depth, alpha, beta, p) {
      if ((state.quiet || 0) >= 80) return 0;
      var ms = moves(state);
      if (!ms.length) return state.turn === p ? -100000 - depth : 100000 + depth;
      if (!depth) return evaluate(state, p);
      var i, v;
      if (state.turn === p) { v = -Infinity;
        for (i = 0; i < ms.length; i++) { v = Math.max(v, minimax(apply(state, ms[i]), depth - 1, alpha, beta, p)); alpha = Math.max(alpha, v); if (beta <= alpha) break; }
      } else { v = Infinity;
        for (i = 0; i < ms.length; i++) { v = Math.min(v, minimax(apply(state, ms[i]), depth - 1, alpha, beta, p)); beta = Math.min(beta, v); if (beta <= alpha) break; }
      }
      return v;
    }
    function aiMove(state, diff, rng) {
      var ms = moves(state); if (!ms.length) return null;
      if (diff === 'easy' && (rng || Math.random)() < 0.4) return pick(ms, rng);
      var depth = diff === 'easy' ? 1 : diff === 'hard' ? 5 : 3, best = ms[0], bv = -Infinity;
      ms.forEach(function (m) { var v = minimax(apply(state, m), depth - 1, -Infinity, Infinity, state.turn);
        if (v > bv) { bv = v; best = m; } });
      return best;
    }
    return { initial: initial, legalMoves: moves, applyMove: apply, winner: winner, evaluate: evaluate, aiMove: aiMove, owner: owner };
  })();

  /* ================= REVERSI ================= */
  var reversi = (function () {
    var W = [120,-20,20,5,5,20,-20,120,-20,-40,-5,-5,-5,-5,-40,-20,20,-5,15,3,3,15,-5,20,5,-5,3,3,3,3,-5,5,
             5,-5,3,3,3,3,-5,5,20,-5,15,3,3,15,-5,20,-20,-40,-5,-5,-5,-5,-40,-20,120,-20,20,5,5,20,-20,120];
    function initial() { var b = new Array(64).fill(0); b[27] = 2; b[28] = 1; b[35] = 1; b[36] = 2; return { b: b, turn: 0 }; }
    function flips(b, idx, p) {
      if (b[idx]) return [];
      var r = Math.floor(idx / 8), c = idx % 8, out = [];
      for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        var line = [], rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === 2 - p) { line.push(rr * 8 + cc); rr += dr; cc += dc; }
        if (line.length && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === p + 1) out = out.concat(line);
      }
      return out;
    }
    function legal(state, p) {
      p = p === undefined ? state.turn : p;
      var out = [];
      for (var i = 0; i < 64; i++) { var f = flips(state.b, i, p); if (f.length) out.push({ idx: i, flips: f }); }
      return out;
    }
    function apply(state, idx) {
      var f = flips(state.b, idx, state.turn);
      if (!f.length) return null;
      var s = { b: state.b.slice(), turn: state.turn };
      s.b[idx] = state.turn + 1; f.forEach(function (i) { s.b[i] = state.turn + 1; });
      if (legal(s, 1 - state.turn).length) s.turn = 1 - state.turn;
      else if (!legal(s, state.turn).length) s.over = true;
      return s;
    }
    function counts(b) { var c = [0, 0]; b.forEach(function (v) { if (v) c[v - 1]++; }); return c; }
    function winner(state) {
      if (legal(state, 0).length || legal(state, 1).length) return null;
      var c = counts(state.b); return c[0] === c[1] ? -1 : c[0] > c[1] ? 0 : 1;
    }
    function evaluate(state, p) {
      var s = 0, discs = 0;
      for (var i = 0; i < 64; i++) if (state.b[i]) { discs++; s += state.b[i] === p + 1 ? W[i] : -W[i]; }
      var c = counts(state.b);
      if (discs > 52) s += (c[p] - c[1 - p]) * 10;
      s += (legal(state, p).length - legal(state, 1 - p).length) * 6;
      return s;
    }
    function minimax(state, depth, alpha, beta, p) {
      var ms = legal(state);
      if (!ms.length) {
        if (!legal(state, 1 - state.turn).length) { var c = counts(state.b); return (c[p] - c[1 - p]) * 100; }
        var pass = { b: state.b, turn: 1 - state.turn };
        return minimax(pass, depth - 1, alpha, beta, p);
      }
      if (!depth) return evaluate(state, p);
      var i, v;
      if (state.turn === p) { v = -Infinity;
        for (i = 0; i < ms.length; i++) { v = Math.max(v, minimax(apply(state, ms[i].idx), depth - 1, alpha, beta, p)); alpha = Math.max(alpha, v); if (beta <= alpha) break; }
      } else { v = Infinity;
        for (i = 0; i < ms.length; i++) { v = Math.min(v, minimax(apply(state, ms[i].idx), depth - 1, alpha, beta, p)); beta = Math.min(beta, v); if (beta <= alpha) break; }
      }
      return v;
    }
    function aiMove(state, diff, rng) {
      var ms = legal(state); if (!ms.length) return null;
      if (diff === 'easy' && (rng || Math.random)() < 0.5) return pick(ms, rng).idx;
      var depth = diff === 'easy' ? 1 : diff === 'hard' ? 5 : 3, best = ms[0].idx, bv = -Infinity;
      ms.forEach(function (m) { var v = minimax(apply(state, m.idx), depth - 1, -Infinity, Infinity, state.turn);
        if (v > bv) { bv = v; best = m.idx; } });
      return best;
    }
    return { initial: initial, flips: flips, legalMoves: legal, applyMove: apply, winner: winner, counts: counts, aiMove: aiMove };
  })();

  /* ================= CONNECT 4 ================= */
  var connect4 = (function () {
    function initial() { return { b: new Array(42).fill(0), turn: 0, last: -1 }; }
    function dropRow(b, col) { for (var r = 5; r >= 0; r--) if (!b[r * 7 + col]) return r; return -1; }
    function legal(state) { var out = []; for (var c = 0; c < 7; c++) if (dropRow(state.b, c) >= 0) out.push(c); return out; }
    function winner(b) {
      var dirs = [[0,1],[1,0],[1,1],[1,-1]];
      for (var r = 0; r < 6; r++) for (var c = 0; c < 7; c++) {
        var v = b[r * 7 + c]; if (!v) continue;
        for (var d = 0; d < 4; d++) {
          var ok = true;
          for (var k = 1; k < 4; k++) { var rr = r + dirs[d][0] * k, cc = c + dirs[d][1] * k;
            if (rr < 0 || rr > 5 || cc < 0 || cc > 6 || b[rr * 7 + cc] !== v) { ok = false; break; } }
          if (ok) return v - 1;
        }
      }
      return b.every(function (x) { return x; }) ? -1 : null;
    }
    function apply(state, col) {
      var r = dropRow(state.b, col); if (r < 0) return null;
      var s = { b: state.b.slice(), turn: 1 - state.turn, last: r * 7 + col };
      s.b[r * 7 + col] = state.turn + 1; return s;
    }
    function evaluate(b, p) {
      var s = 0, dirs = [[0,1],[1,0],[1,1],[1,-1]];
      for (var r = 0; r < 6; r++) if (b[r * 7 + 3]) s += b[r * 7 + 3] === p + 1 ? 6 : -6;
      for (var r2 = 0; r2 < 6; r2++) for (var c = 0; c < 7; c++) for (var d = 0; d < 4; d++) {
        var mine = 0, theirs = 0, empty = 0, bad = false;
        for (var k = 0; k < 4; k++) { var rr = r2 + dirs[d][0] * k, cc = c + dirs[d][1] * k;
          if (rr < 0 || rr > 5 || cc < 0 || cc > 6) { bad = true; break; }
          var v = b[rr * 7 + cc]; if (!v) empty++; else if (v === p + 1) mine++; else theirs++; }
        if (bad || (mine && theirs)) continue;
        if (mine === 3 && empty === 1) s += 60; else if (mine === 2 && empty === 2) s += 8;
        if (theirs === 3 && empty === 1) s -= 70; else if (theirs === 2 && empty === 2) s -= 8;
      }
      return s;
    }
    function minimax(state, depth, alpha, beta, p) {
      var w = winner(state.b);
      if (w !== null) return w === -1 ? 0 : w === p ? 100000 + depth : -100000 - depth;
      if (!depth) return evaluate(state.b, p);
      var cols = [3,2,4,1,5,0,6].filter(function (c) { return dropRow(state.b, c) >= 0; }), i, v;
      if (state.turn === p) { v = -Infinity;
        for (i = 0; i < cols.length; i++) { v = Math.max(v, minimax(apply(state, cols[i]), depth - 1, alpha, beta, p)); alpha = Math.max(alpha, v); if (beta <= alpha) break; }
      } else { v = Infinity;
        for (i = 0; i < cols.length; i++) { v = Math.min(v, minimax(apply(state, cols[i]), depth - 1, alpha, beta, p)); beta = Math.min(beta, v); if (beta <= alpha) break; }
      }
      return v;
    }
    function aiMove(state, diff, rng) {
      var cols = legal(state); if (!cols.length) return null;
      if (diff === 'easy' && (rng || Math.random)() < 0.45) return pick(cols, rng);
      var depth = diff === 'easy' ? 2 : diff === 'hard' ? 6 : 4, best = cols[0], bv = -Infinity;
      [3,2,4,1,5,0,6].forEach(function (c) { if (cols.indexOf(c) < 0) return;
        var v = minimax(apply(state, c), depth - 1, -Infinity, Infinity, state.turn);
        if (v > bv) { bv = v; best = c; } });
      return best;
    }
    return { initial: initial, legalMoves: legal, applyMove: apply, winner: winner, dropRow: dropRow, aiMove: aiMove };
  })();

  /* ================= TIC-TAC-TOE ================= */
  var tictactoe = (function () {
    var LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    function initial() { return { b: new Array(9).fill(0), turn: 0 }; }
    function winner(b) {
      for (var i = 0; i < 8; i++) { var L = LINES[i];
        if (b[L[0]] && b[L[0]] === b[L[1]] && b[L[1]] === b[L[2]]) return b[L[0]] - 1; }
      return b.every(function (x) { return x; }) ? -1 : null;
    }
    function legal(state) { var o = []; state.b.forEach(function (v, i) { if (!v) o.push(i); }); return o; }
    function apply(state, i) { if (state.b[i]) return null;
      var s = { b: state.b.slice(), turn: 1 - state.turn }; s.b[i] = state.turn + 1; return s; }
    function minimax(state, p, depth) {
      var w = winner(state.b);
      if (w !== null) return w === -1 ? 0 : w === p ? 10 - depth : depth - 10;
      var best = state.turn === p ? -Infinity : Infinity;
      legal(state).forEach(function (i) { var v = minimax(apply(state, i), p, depth + 1);
        best = state.turn === p ? Math.max(best, v) : Math.min(best, v); });
      return best;
    }
    function bestMove(state) {
      var best = null, bv = -Infinity;
      legal(state).forEach(function (i) { var v = minimax(apply(state, i), state.turn, 1);
        if (v > bv) { bv = v; best = i; } });
      return best;
    }
    function aiMove(state, diff, rng) {
      var ms = legal(state); if (!ms.length) return null;
      var r = (rng || Math.random)();
      if (diff === 'easy' && r < 0.65) return pick(ms, rng);
      if (diff === 'normal' && r < 0.25) return pick(ms, rng);
      return bestMove(state);
    }
    return { initial: initial, legalMoves: legal, applyMove: apply, winner: winner, bestMove: bestMove, aiMove: aiMove };
  })();

  /* ================= GOMOKU (13x13, five in a row) ================= */
  var gomoku = (function () {
    var N = 13;
    function initial() { return { b: new Array(N * N).fill(0), turn: 0, last: -1, n: 0 }; }
    function winnerAt(b, idx, p) {
      var r = Math.floor(idx / N), c = idx % N, dirs = [[0,1],[1,0],[1,1],[1,-1]];
      for (var d = 0; d < 4; d++) {
        var count = 1;
        [1, -1].forEach(function (sgn) {
          var rr = r + dirs[d][0] * sgn, cc = c + dirs[d][1] * sgn;
          while (rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr * N + cc] === p + 1) { count++; rr += dirs[d][0] * sgn; cc += dirs[d][1] * sgn; }
        });
        if (count >= 5) return true;
      }
      return false;
    }
    function winner(state) {
      if (state.last >= 0 && winnerAt(state.b, state.last, 1 - state.turn)) return 1 - state.turn;
      return state.n >= N * N ? -1 : null;
    }
    function apply(state, idx) {
      if (state.b[idx]) return null;
      var s = { b: state.b.slice(), turn: 1 - state.turn, last: idx, n: state.n + 1 };
      s.b[idx] = state.turn + 1; return s;
    }
    function pointScore(b, idx, p) {
      var r = Math.floor(idx / N), c = idx % N, total = 0, dirs = [[0,1],[1,0],[1,1],[1,-1]];
      var table = [0, 2, 12, 90, 900, 100000];
      dirs.forEach(function (d) {
        var count = 1, open = 0;
        [1, -1].forEach(function (sgn) {
          var rr = r + d[0] * sgn, cc = c + d[1] * sgn;
          while (rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr * N + cc] === p + 1) { count++; rr += d[0] * sgn; cc += d[1] * sgn; }
          if (rr >= 0 && rr < N && cc >= 0 && cc < N && !b[rr * N + cc]) open++;
        });
        var v = table[Math.min(count, 5)];
        if (count < 5 && open === 0) v = 0;
        else if (count === 4 && open === 1) v = 5000;
        else if (open === 2) v *= 2.2;
        total += v;
      });
      return total;
    }
    function candidates(state) {
      if (!state.n) return [Math.floor(N * N / 2)];
      var seen = {}, out = [];
      state.b.forEach(function (v, i) { if (!v) return;
        var r = Math.floor(i / N), c = i % N;
        for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) {
          var rr = r + dr, cc = c + dc;
          if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
          var j = rr * N + cc;
          if (!state.b[j] && !seen[j]) { seen[j] = 1; out.push(j); }
        } });
      return out;
    }
    function aiMove(state, diff, rng) {
      var cand = candidates(state); if (!cand.length) return null;
      if (diff === 'easy' && (rng || Math.random)() < 0.4) return pick(cand, rng);
      var defW = diff === 'hard' ? 1.05 : diff === 'normal' ? 0.9 : 0.55;
      var best = cand[0], bv = -Infinity;
      cand.forEach(function (i) {
        var atk = pointScore(state.b, i, state.turn), def = pointScore(state.b, i, 1 - state.turn);
        var v = atk >= 100000 ? 1e9 : def >= 100000 ? 5e8 + atk : atk + defW * def;
        if (diff !== 'hard') v += (rng || Math.random)() * 8;
        if (v > bv) { bv = v; best = i; }
      });
      return best;
    }
    return { N: N, initial: initial, applyMove: apply, winner: winner, winnerAt: winnerAt,
      pointScore: pointScore, candidates: candidates, aiMove: aiMove };
  })();

  /* ================= DOTS & BOXES (4x4 boxes) ================= */
  var dots = (function () {
    var N = 4; /* boxes per side; h edges (N+1)xN, v edges Nx(N+1) */
    function initial() { return { h: new Array((N + 1) * N).fill(0), v: new Array(N * (N + 1)).fill(0),
      owner: new Array(N * N).fill(0), turn: 0, scores: [0, 0] }; }
    function boxSides(s, bi) {
      var r = Math.floor(bi / N), c = bi % N;
      return (s.h[r * N + c] ? 1 : 0) + (s.h[(r + 1) * N + c] ? 1 : 0) +
             (s.v[r * (N + 1) + c] ? 1 : 0) + (s.v[r * (N + 1) + c + 1] ? 1 : 0);
    }
    function legal(state) {
      var out = [];
      state.h.forEach(function (v, i) { if (!v) out.push({ type: 'h', idx: i }); });
      state.v.forEach(function (v, i) { if (!v) out.push({ type: 'v', idx: i }); });
      return out;
    }
    function apply(state, move) {
      var s = clone(state);
      if (s[move.type][move.idx]) return null;
      s[move.type][move.idx] = 1;
      var gained = 0;
      for (var bi = 0; bi < N * N; bi++)
        if (!s.owner[bi] && boxSides(s, bi) === 4) { s.owner[bi] = state.turn + 1; s.scores[state.turn]++; gained++; }
      if (!gained) s.turn = 1 - state.turn;
      s.gained = gained;
      return s;
    }
    function winner(state) {
      if (legal(state).length) return null;
      return state.scores[0] === state.scores[1] ? -1 : state.scores[0] > state.scores[1] ? 0 : 1;
    }
    function aiMove(state, diff, rng) {
      var ms = legal(state); if (!ms.length) return null;
      var scored = ms.map(function (m) {
        var s = apply(state, m);
        var gives = 0;
        for (var bi = 0; bi < N * N; bi++) if (!s.owner[bi] && boxSides(s, bi) === 3) gives++;
        return { m: m, gained: s.gained, gives: gives };
      });
      var taking = scored.filter(function (x) { return x.gained > 0; });
      if (taking.length && !(diff === 'easy' && (rng || Math.random)() < 0.35))
        return taking.sort(function (a, b) { return b.gained - a.gained; })[0].m;
      if (diff === 'easy' && (rng || Math.random)() < 0.5) return pick(ms, rng);
      var safe = scored.filter(function (x) { return x.gives === 0; });
      if (safe.length) return pick(safe, rng).m;
      /* forced to give: hard gives away the smallest chain */
      scored.sort(function (a, b) { return a.gives - b.gives; });
      return diff === 'hard' ? scored[0].m : pick(scored.slice(0, 3), rng).m;
    }
    return { N: N, initial: initial, legalMoves: legal, applyMove: apply, winner: winner, boxSides: boxSides, aiMove: aiMove };
  })();

  /* ================= MANCALA (Kalah) ================= */
  var mancala = (function () {
    function initial() { var p = [4,4,4,4,4,4,0,4,4,4,4,4,4,0]; return { pits: p, turn: 0, over: false, moves: 0 }; }
    function ownPits(p) { return p === 0 ? [0,1,2,3,4,5] : [7,8,9,10,11,12]; }
    function legal(state) { return state.over ? [] : ownPits(state.turn).filter(function (i) { return state.pits[i] > 0; }); }
    function sow(state, pit) {
      if (legal(state).indexOf(pit) < 0) return null;
      var s = { pits: state.pits.slice(), turn: state.turn, over: false, moves: (state.moves || 0) + 1 };
      var stones = s.pits[pit]; s.pits[pit] = 0;
      var i = pit, oppStore = state.turn === 0 ? 13 : 6, myStore = state.turn === 0 ? 6 : 13;
      while (stones > 0) { i = (i + 1) % 14; if (i === oppStore) continue; s.pits[i]++; stones--; }
      var extra = i === myStore;
      if (!extra && ownPits(state.turn).indexOf(i) >= 0 && s.pits[i] === 1 && s.pits[12 - i] > 0) {
        s.pits[myStore] += s.pits[i] + s.pits[12 - i]; s.pits[i] = 0; s.pits[12 - i] = 0;
      }
      var sideEmpty = function (p) { return ownPits(p).every(function (j) { return !s.pits[j]; }); };
      if (sideEmpty(0) || sideEmpty(1)) {
        [0, 1].forEach(function (p) { ownPits(p).forEach(function (j) { s.pits[p === 0 ? 6 : 13] += s.pits[j]; s.pits[j] = 0; }); });
        s.over = true;
      }
      if (s.moves >= 400) s.over = true;
      if (!extra && !s.over) s.turn = 1 - state.turn;
      s.extra = extra;
      return s;
    }
    function winner(state) {
      if (!state.over) return null;
      return state.pits[6] === state.pits[13] ? -1 : state.pits[6] > state.pits[13] ? 0 : 1;
    }
    function evaluate(state, p) {
      var my = p === 0 ? 6 : 13, op = p === 0 ? 13 : 6;
      var side = function (q) { return ownPits(q).reduce(function (a, j) { return a + state.pits[j]; }, 0); };
      return (state.pits[my] - state.pits[op]) * 2 + (side(p) - side(1 - p)) * 0.25;
    }
    function minimax(state, depth, alpha, beta, p) {
      if (state.over) { var w = winner(state); return w === -1 ? 0 : w === p ? 1000 + evaluate(state, p) : -1000 + evaluate(state, p); }
      if (!depth) return evaluate(state, p);
      var ms = legal(state), i, v;
      if (state.turn === p) { v = -Infinity;
        for (i = 0; i < ms.length; i++) { v = Math.max(v, minimax(sow(state, ms[i]), depth - 1, alpha, beta, p)); alpha = Math.max(alpha, v); if (beta <= alpha) break; }
      } else { v = Infinity;
        for (i = 0; i < ms.length; i++) { v = Math.min(v, minimax(sow(state, ms[i]), depth - 1, alpha, beta, p)); beta = Math.min(beta, v); if (beta <= alpha) break; }
      }
      return v;
    }
    function aiMove(state, diff, rng) {
      var ms = legal(state); if (!ms.length) return null;
      if (diff === 'easy' && (rng || Math.random)() < 0.4) return pick(ms, rng);
      var depth = diff === 'easy' ? 2 : diff === 'hard' ? 8 : 5, best = ms[0], bv = -Infinity;
      ms.forEach(function (m) { var v = minimax(sow(state, m), depth - 1, -Infinity, Infinity, state.turn);
        if (v > bv) { bv = v; best = m; } });
      return best;
    }
    return { initial: initial, legalMoves: legal, sow: sow, applyMove: sow, winner: winner, aiMove: aiMove };
  })();

  /* ================= NINE MEN'S MORRIS ================= */
  var morris = (function () {
    var ADJ = [[1,9],[0,2,4],[1,14],[4,10],[1,3,5,7],[4,13],[7,11],[4,6,8],[7,12],[0,10,21],[3,9,11,18],
               [6,10,15],[8,13,17],[5,12,14,20],[2,13,23],[11,16],[15,17,19],[12,16],[10,19],[16,18,20,22],
               [13,19],[9,22],[19,21,23],[14,22]];
    var MILLS = [[0,1,2],[3,4,5],[6,7,8],[9,10,11],[12,13,14],[15,16,17],[18,19,20],[21,22,23],
                 [0,9,21],[3,10,18],[6,11,15],[1,4,7],[16,19,22],[8,12,17],[5,13,20],[2,14,23]];
    var COORDS = [[0,0],[0,3],[0,6],[1,1],[1,3],[1,5],[2,2],[2,3],[2,4],[3,0],[3,1],[3,2],[3,4],[3,5],[3,6],
                  [4,2],[4,3],[4,4],[5,1],[5,3],[5,5],[6,0],[6,3],[6,6]];
    function initial() { return { b: new Array(24).fill(0), turn: 0, placed: [0, 0], pending: false, over: false, winner: null, quiet: 0 }; }
    function count(b, p) { return b.filter(function (v) { return v === p + 1; }).length; }
    function isMill(b, idx, p) {
      return MILLS.some(function (m) { return m.indexOf(idx) >= 0 && m.every(function (i) { return b[i] === p + 1; }); });
    }
    function legal(state) {
      if (state.over) return [];
      var p = state.turn, out = [], i;
      if (state.pending) {
        var opp = [], free = [];
        for (i = 0; i < 24; i++) if (state.b[i] === 2 - p) { opp.push(i); if (!isMill(state.b, i, 1 - p)) free.push(i); }
        return (free.length ? free : opp).map(function (to) { return { type: 'remove', to: to }; });
      }
      if (state.placed[p] < 9) {
        for (i = 0; i < 24; i++) if (!state.b[i]) out.push({ type: 'place', to: i });
        return out;
      }
      var flying = count(state.b, p) === 3;
      for (i = 0; i < 24; i++) {
        if (state.b[i] !== p + 1) continue;
        var dests = flying ? state.b.map(function (v, j) { return v ? -1 : j; }).filter(function (j) { return j >= 0; })
                           : ADJ[i].filter(function (j) { return !state.b[j]; });
        dests.forEach(function (to) { out.push({ type: 'move', from: i, to: to }); });
      }
      return out;
    }
    function finishCheck(s) {
      var p = s.turn;
      if (s.placed[p] >= 9 && count(s.b, p) < 3) { s.over = true; s.winner = 1 - p; }
      else if (!s.pending && s.placed[0] >= 9 && s.placed[1] >= 9 && !legal(s).length) { s.over = true; s.winner = 1 - p; }
      return s;
    }
    function apply(state, m) {
      var s = clone(state), p = state.turn;
      if (m.type === 'remove') {
        if (!state.pending || s.b[m.to] !== 2 - p) return null;
        s.b[m.to] = 0; s.pending = false; s.quiet = 0; s.turn = 1 - p;
        if (s.placed[s.turn] >= 9 && count(s.b, s.turn) < 3) { s.over = true; s.winner = p; return s; }
        return finishCheck(s);
      }
      if (s.b[m.to]) return null;
      if (m.type === 'place') { if (s.placed[p] >= 9) return null; s.placed[p]++; }
      else if (m.type === 'move') {
        if (s.b[m.from] !== p + 1) return null;
        var flying = s.placed[p] >= 9 && count(s.b, p) === 3;
        if (!flying && ADJ[m.from].indexOf(m.to) < 0) return null;
        s.b[m.from] = 0;
      } else return null;
      s.b[m.to] = p + 1;
      s.quiet = m.type === 'place' ? 0 : (s.quiet || 0) + 1;
      if (s.quiet >= 100) { s.over = true; s.winner = -1; return s; }
      if (isMill(s.b, m.to, p)) { s.pending = true; return s; }
      s.turn = 1 - p;
      return finishCheck(s);
    }
    function evaluate(state, p) {
      if (state.over) return state.winner === p ? 100000 : -100000;
      var s = (count(state.b, p) - count(state.b, 1 - p)) * 100;
      MILLS.forEach(function (m) {
        var mine = m.filter(function (i) { return state.b[i] === p + 1; }).length;
        var theirs = m.filter(function (i) { return state.b[i] === 2 - p; }).length;
        if (mine === 3) s += 40; else if (mine === 2 && !theirs) s += 12;
        if (theirs === 3) s -= 40; else if (theirs === 2 && !mine) s -= 12;
      });
      if (state.pending) s += state.turn === p ? 60 : -60;
      return s;
    }
    function minimax(state, depth, alpha, beta, p) {
      if (state.over || !depth) return evaluate(state, p);
      var ms = legal(state);
      if (!ms.length) return state.turn === p ? -100000 : 100000;
      var i, v;
      if (state.turn === p) { v = -Infinity;
        for (i = 0; i < ms.length; i++) { v = Math.max(v, minimax(apply(state, ms[i]), depth - 1, alpha, beta, p)); alpha = Math.max(alpha, v); if (beta <= alpha) break; }
      } else { v = Infinity;
        for (i = 0; i < ms.length; i++) { v = Math.min(v, minimax(apply(state, ms[i]), depth - 1, alpha, beta, p)); beta = Math.min(beta, v); if (beta <= alpha) break; }
      }
      return v;
    }
    function aiMove(state, diff, rng) {
      var ms = legal(state); if (!ms.length) return null;
      if (diff === 'easy' && (rng || Math.random)() < 0.45) return pick(ms, rng);
      var depth = diff === 'easy' ? 1 : diff === 'hard' ? 3 : 2, best = ms[0], bv = -Infinity;
      ms.forEach(function (m) { var v = minimax(apply(state, m), depth - 1, -Infinity, Infinity, state.turn);
        if (v > bv) { bv = v; best = m; } });
      return best;
    }
    return { ADJ: ADJ, MILLS: MILLS, COORDS: COORDS, initial: initial, legalMoves: legal, applyMove: apply,
      isMill: isMill, count: count, winner: function (s) { return s.over ? s.winner : null; }, aiMove: aiMove };
  })();

  /* ================= LUDO (simplified: 2 tokens each, 28-square loop) ================= */
  var ludo = (function () {
    var LOOP = 28, FINISH = 30, OFFSET = [0, 14], SAFE = [0, 7, 14, 21];
    function initial() { return { tokens: [[-1, -1], [-1, -1]], turn: 0, over: false, winner: null }; }
    function absSquare(p, prog) { return (OFFSET[p] + prog) % LOOP; }
    function legal(state, dice) {
      if (state.over) return [];
      var out = [];
      state.tokens[state.turn].forEach(function (prog, i) {
        if (prog === FINISH) return;
        if (prog === -1) { if (dice === 6) out.push(i); }
        else if (prog + dice <= FINISH) out.push(i);
      });
      return out;
    }
    function apply(state, tokenIdx, dice) {
      if (legal(state, dice).indexOf(tokenIdx) < 0) return null;
      var s = clone(state), p = state.turn;
      var prog = s.tokens[p][tokenIdx];
      prog = prog === -1 ? 0 : prog + dice;
      s.tokens[p][tokenIdx] = prog;
      var captured = false;
      if (prog < LOOP - 1 && SAFE.indexOf(absSquare(p, prog)) < 0) {
        s.tokens[1 - p].forEach(function (op, i) {
          if (op >= 0 && op < LOOP - 1 && absSquare(1 - p, op) === absSquare(p, prog)) {
            s.tokens[1 - p][i] = -1; captured = true;
          }
        });
      }
      var extra = dice === 6 || captured || prog === FINISH;
      if (s.tokens[p].every(function (t) { return t === FINISH; })) { s.over = true; s.winner = p; }
      else if (!extra) s.turn = 1 - p;
      s.extra = extra; s.captured = captured;
      return s;
    }
    function aiToken(state, dice, diff, rng) {
      var ms = legal(state, dice); if (!ms.length) return null;
      if (diff === 'easy' && (rng || Math.random)() < 0.5) return pick(ms, rng);
      var best = ms[0], bv = -Infinity;
      ms.forEach(function (i) {
        var s = apply(state, i, dice), prog = s.tokens[state.turn][i];
        var v = prog * 2 + (s.captured ? 100 : 0) + (prog === FINISH ? 80 : 0) +
          (state.tokens[state.turn][i] === -1 ? 30 : 0) +
          (prog >= 0 && prog < LOOP - 1 && SAFE.indexOf(absSquare(state.turn, prog)) >= 0 ? 15 : 0) +
          (prog >= LOOP - 1 ? 20 : 0);
        if (v > bv) { bv = v; best = i; }
      });
      return best;
    }
    return { LOOP: LOOP, FINISH: FINISH, OFFSET: OFFSET, SAFE: SAFE, initial: initial, legalMoves: legal,
      applyMove: apply, absSquare: absSquare, aiToken: aiToken,
      winner: function (s) { return s.over ? s.winner : null; } };
  })();

  /* ================= SNAKES & LADDERS ================= */
  var snakes = (function () {
    var JUMPS = { 2:38, 4:14, 9:31, 21:42, 28:84, 36:44, 51:67, 71:91, 80:100,
                  16:6, 47:26, 49:11, 56:53, 62:19, 64:60, 87:24, 93:73, 95:75, 98:78 };
    function initial() { return { pos: [0, 0], turn: 0, over: false, winner: null }; }
    function applyRoll(state, dice) {
      if (state.over) return null;
      var s = clone(state), p = state.turn, from = s.pos[p];
      var to = from + dice;
      if (to > 100) to = from; /* exact roll needed */
      var jumped = null;
      if (JUMPS[to] !== undefined) { jumped = JUMPS[to] > to ? 'ladder' : 'snake'; to = JUMPS[to]; }
      s.pos[p] = to;
      var extra = dice === 6 && to !== 100;
      if (to === 100) { s.over = true; s.winner = p; }
      else if (!extra) s.turn = 1 - p;
      s.extra = extra; s.jumped = jumped; s.from = from;
      return s;
    }
    return { JUMPS: JUMPS, initial: initial, applyRoll: applyRoll, applyMove: applyRoll,
      winner: function (s) { return s.over ? s.winner : null; } };
  })();

  root.GL_LOGIC.board = { checkers: checkers, reversi: reversi, connect4: connect4, tictactoe: tictactoe,
    gomoku: gomoku, dots: dots, mancala: mancala, morris: morris, ludo: ludo, snakes: snakes, clone: clone };

  /* ================= UI shell + per-game views ================= */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var DISC = ['🔵', '🔴'];

  function mount(id, def) {
    return function (el, api) {
      var diff = api.difficulty || 'normal', twoP = api.mode === '2p';
      var names = [(api.names && api.names[0]) || 'Player 1', (api.names && api.names[1]) || (twoP ? 'Player 2' : 'AI')];
      var rng = function () { return api.rand ? api.rand(0, 1) : Math.random(); };
      var ctx = { api: api, diff: diff, twoP: twoP, names: names, rng: rng, state: null, sel: -1,
        dice: 0, awaiting: false, msg: '', history: [] };
      var paused = false, ended = false, aiTimer = null, destroyed = false;

      el.innerHTML = '<div class="glb"></div><style>' +
        '.glb{font-family:system-ui,sans-serif;color:#f5f0ff;max-width:640px;margin:0 auto;position:relative}' +
        '.glb .hud{font-weight:800;text-align:center;font-size:16px;line-height:1.5}' +
        '.glb .msg{text-align:center;min-height:22px;opacity:.92;font-size:14.5px;margin:4px 0}' +
        '.glb .row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center;margin:6px 0}' +
        '.glb button{font-family:inherit;cursor:pointer;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:#2a2140;color:#fff;padding:8px 12px;font-size:15px;min-height:44px}' +
        '.glb button:active{transform:scale(.96)} .glb button:disabled{opacity:.45;cursor:default}' +
        '.glb .grid{display:grid;gap:3px;justify-content:center;margin:8px auto}' +
        '.glb .cell{aspect-ratio:1;padding:0;min-height:0;display:flex;align-items:center;justify-content:center;background:#241a45;border-radius:6px;position:relative}' +
        '.glb .cell.dark{background:#3d2c6e} .glb .cell.sel{box-shadow:inset 0 0 0 3px #ffd54f}' +
        '.glb .cell.hint::after{content:"";width:34%;height:34%;border-radius:50%;background:rgba(129,199,132,.85);position:absolute}' +
        '.glb .cell.last{box-shadow:inset 0 0 0 3px #4fc3f7} .glb .cell.danger{box-shadow:inset 0 0 0 3px #ef5350}' +
        '.glb .overlay{position:absolute;inset:0;background:rgba(10,6,24,.92);display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;border-radius:14px;z-index:5;text-align:center;padding:20px;font-size:20px}' +
        '.glb .dice{font-size:34px;min-width:64px} .glb small{opacity:.8}' +
        '</style>';
      var box = el.querySelector('.glb');

      ctx.snapshot = function () {
        ctx.history.push(JSON.stringify({ state: ctx.state, sel: ctx.sel, dice: ctx.dice, awaiting: ctx.awaiting, msg: ctx.msg }));
        if (ctx.history.length > 60) ctx.history.shift();
      };
      ctx.turnName = function () { return names[ctx.state.turn]; };
      ctx.isAiTurn = function () { return !twoP && !def.over(ctx) && ctx.state.turn === 1; };

      function render() {
        if (destroyed) return;
        var over = def.over(ctx);
        var h = '<div class="hud">' + def.title + '<br><span style="' + (ctx.state.turn === 0 && !over ? 'color:#ffd54f' : '') + '">' +
          DISC[0] + ' ' + esc(names[0]) + '</span> vs <span style="' + (ctx.state.turn === 1 && !over ? 'color:#ffd54f' : '') + '">' +
          DISC[1] + ' ' + esc(names[1]) + '</span>' + (def.hud ? '<br>' + def.hud(ctx) : '') + '</div>' +
          '<div class="msg">' + (over ? esc(over.msg) : ctx.isAiTurn() ? '🤖 ' + esc(names[1]) + ' thinking…' : esc(ctx.msg || def.status(ctx))) + '</div>' +
          def.render(ctx) +
          '<div class="row">' +
          (!twoP ? '<button data-shell="undo" ' + (ctx.history.length && !ctx.isAiTurn() ? '' : 'disabled') + '>↩️ Undo</button>' : '') +
          '<button data-shell="restart">🔁 Restart</button></div>' +
          (def.help ? '<div class="msg"><small>' + esc(def.help) + '</small></div>' : '');
        if (paused) h += '<div class="overlay">⏸️<div>Paused</div></div>';
        box.innerHTML = h;
        api.setInfo(def.title + ' · ' + (over ? over.msg : names[ctx.state.turn] + ' to move'));
        if (!ended) api.setScore(def.score ? def.score(ctx) : 0);
        if (over && !ended) {
          ended = true;
          api.setScore(over.score);
          api.beep(over.winner === 0 || twoP ? 880 : 220, 0.3);
          api.end(over.score, over.msg);
        }
      }
      function maybeAi() {
        clearTimeout(aiTimer);
        if (ctx.isAiTurn() && !paused && !destroyed) aiTimer = setTimeout(aiStep, 650);
      }
      function aiStep() {
        if (destroyed || paused || !ctx.isAiTurn()) { render(); return; }
        def.ai(ctx);
        api.beep(520, 0.05);
        render(); maybeAi();
      }
      ctx.after = function () { render(); maybeAi(); };
      function reset() {
        clearTimeout(aiTimer);
        ctx.state = def.init(ctx); ctx.sel = -1; ctx.dice = 0; ctx.awaiting = false;
        ctx.msg = ''; ctx.history = []; paused = false; ended = false;
        api.setScore(0); render(); maybeAi();
      }
      function onClick(e) {
        var btn = e.target.closest ? e.target.closest('button') : null;
        if (!btn || paused || destroyed) return;
        var shell = btn.getAttribute('data-shell');
        if (shell === 'restart') { reset(); return; }
        if (shell === 'undo') {
          if (!ctx.history.length || ctx.isAiTurn()) return;
          var s = JSON.parse(ctx.history.pop());
          ctx.state = s.state; ctx.sel = s.sel; ctx.dice = s.dice; ctx.awaiting = s.awaiting; ctx.msg = s.msg;
          ended = false; api.beep(400, 0.06); render(); return;
        }
        if (def.over(ctx) || ctx.isAiTurn()) return;
        if (def.click(ctx, btn)) ctx.after();
      }
      box.addEventListener('click', onClick);
      if (api.onPause) api.onPause(function () { paused = true; clearTimeout(aiTimer); render(); });
      if (api.onResume) api.onResume(function () { paused = false; render(); maybeAi(); });
      if (api.onRestart) api.onRestart(reset);
      reset();
      return function cleanup() { destroyed = true; clearTimeout(aiTimer); box.removeEventListener('click', onClick); el.innerHTML = ''; };
    };
  }
  function gridStyle(cols, maxW) {
    return 'grid-template-columns:repeat(' + cols + ',1fr);width:min(96vw,' + (maxW || 520) + 'px)';
  }
  function winMsg(names, w, extra) {
    return w === -1 ? '🤝 Draw!' + (extra ? ' ' + extra : '') : '🏆 ' + names[w] + ' wins!' + (extra ? ' ' + extra : '');
  }

  var DEFS = {};

  DEFS.checkers = {
    title: '♟️ Checkers', help: 'Captures are mandatory. Multi-jumps continue with the same piece. Reach the far row to become a King 👑.',
    init: function () { return checkers.initial(); },
    status: function (ctx) { return DISC[ctx.state.turn] + ' ' + ctx.turnName() + ' to move' + (ctx.state.must != null ? ' — jump again!' : ''); },
    hud: function (ctx) { var c = [0, 0]; ctx.state.b.forEach(function (v) { if (v) c[checkers.owner(v)]++; });
      return '<small>Pieces ' + c[0] + ' — ' + c[1] + '</small>'; },
    score: function (ctx) { return Math.max(0, 500 + checkers.evaluate(ctx.state, 0)); },
    over: function (ctx) { var w = checkers.winner(ctx.state);
      return w === null ? null : { winner: w, msg: winMsg(ctx.names, w), score: ctx.twoP ? 1000 : w === 0 ? 1200 : w === -1 ? 600 : 300 }; },
    render: function (ctx) {
      var ms = checkers.legalMoves(ctx.state);
      var dests = ms.filter(function (m) { return m.from === ctx.sel; }).map(function (m) { return m.to; });
      var h = '<div class="grid" style="' + gridStyle(8, 480) + '">';
      for (var i = 0; i < 64; i++) {
        var r = Math.floor(i / 8), c = i % 8, v = ctx.state.b[i];
        h += '<button class="cell' + ((r + c) % 2 ? ' dark' : '') + (i === ctx.sel ? ' sel' : '') +
          (dests.indexOf(i) >= 0 ? ' hint' : '') + '" data-i="' + i + '" style="font-size:clamp(18px,5.5vw,30px)">' +
          (v ? DISC[checkers.owner(v)] + (v > 2 ? '<span style="position:absolute;font-size:13px;top:0;right:2px">👑</span>' : '') : '') + '</button>';
      }
      return h + '</div>';
    },
    click: function (ctx, btn) {
      var i = +btn.getAttribute('data-i'); if (isNaN(i)) return false;
      var ms = checkers.legalMoves(ctx.state);
      var move = ms.filter(function (m) { return m.from === ctx.sel && m.to === i; })[0];
      if (move) {
        if (ctx.state.must == null) ctx.snapshot();
        ctx.state = checkers.applyMove(ctx.state, move);
        ctx.sel = ctx.state.must != null ? ctx.state.must : -1;
        ctx.msg = move.capture !== undefined ? '💥 Capture!' : '';
        ctx.api.beep(move.capture !== undefined ? 900 : 550, 0.07);
        return true;
      }
      if (checkers.owner(ctx.state.b[i]) === ctx.state.turn && ms.some(function (m) { return m.from === i; })) {
        ctx.sel = ctx.sel === i ? -1 : i; return true;
      }
      return false;
    },
    ai: function (ctx) { var m = checkers.aiMove(ctx.state, ctx.diff, ctx.rng);
      if (m) { ctx.state = checkers.applyMove(ctx.state, m); ctx.sel = -1; } }
  };

  DEFS.reversi = {
    title: '⚫ Reversi', help: 'Sandwich enemy discs to flip them. Corners are gold. No legal move = pass.',
    init: function () { return reversi.initial(); },
    status: function (ctx) { return DISC[ctx.state.turn] + ' ' + ctx.turnName() + ' to move'; },
    hud: function (ctx) { var c = reversi.counts(ctx.state.b); return '<small>Discs ' + c[0] + ' — ' + c[1] + '</small>'; },
    score: function (ctx) { var c = reversi.counts(ctx.state.b); return Math.max(0, 500 + (c[0] - c[1]) * 10); },
    over: function (ctx) { var w = reversi.winner(ctx.state); if (w === null) return null;
      var c = reversi.counts(ctx.state.b);
      return { winner: w, msg: winMsg(ctx.names, w, '(' + c[0] + '–' + c[1] + ')'),
        score: ctx.twoP ? 1000 : w === 0 ? 800 + c[0] * 10 : c[0] * 5 }; },
    render: function (ctx) {
      var legalIdx = reversi.legalMoves(ctx.state).map(function (m) { return m.idx; });
      var h = '<div class="grid" style="' + gridStyle(8, 480) + '">';
      for (var i = 0; i < 64; i++)
        h += '<button class="cell dark' + (legalIdx.indexOf(i) >= 0 && !ctx.isAiTurn() ? ' hint' : '') +
          '" data-i="' + i + '" style="background:#14532d;font-size:clamp(18px,5.5vw,30px)">' +
          (ctx.state.b[i] ? DISC[ctx.state.b[i] - 1] : '') + '</button>';
      return h + '</div>';
    },
    click: function (ctx, btn) {
      var i = +btn.getAttribute('data-i');
      var next = reversi.applyMove(ctx.state, i);
      if (!next) { ctx.api.beep(200, 0.08); return false; }
      var prevTurn = ctx.state.turn;
      ctx.snapshot(); ctx.state = next;
      ctx.msg = next.turn === prevTurn && reversi.winner(next) === null ? 'Opponent has no moves — go again!' : '';
      ctx.api.beep(650, 0.06);
      return true;
    },
    ai: function (ctx) { var i = reversi.aiMove(ctx.state, ctx.diff, ctx.rng);
      if (i !== null) ctx.state = reversi.applyMove(ctx.state, i); }
  };

  DEFS.connect4 = {
    title: '🔴 Connect 4', help: 'Tap a column to drop your disc. First to connect four wins.',
    init: function () { return connect4.initial(); },
    status: function (ctx) { return DISC[ctx.state.turn] + ' ' + ctx.turnName() + ' — tap a column'; },
    score: function (ctx) { return 500; },
    over: function (ctx) { var w = connect4.winner(ctx.state.b);
      return w === null ? null : { winner: w, msg: winMsg(ctx.names, w), score: ctx.twoP ? 1000 : w === 0 ? 1200 : 200 }; },
    render: function (ctx) {
      var h = '<div class="grid" style="' + gridStyle(7, 460) + '">';
      for (var i = 0; i < 42; i++)
        h += '<button class="cell' + (i === ctx.state.last ? ' last' : '') + '" data-col="' + (i % 7) +
          '" style="background:#1e3a8a;border-radius:50%;font-size:clamp(20px,6vw,34px)">' +
          (ctx.state.b[i] ? DISC[ctx.state.b[i] - 1] : '<span style="opacity:.25">⚪</span>') + '</button>';
      return h + '</div>';
    },
    click: function (ctx, btn) {
      var col = +btn.getAttribute('data-col');
      var next = connect4.applyMove(ctx.state, col);
      if (!next) { ctx.api.beep(200, 0.08); return false; }
      ctx.snapshot(); ctx.state = next; ctx.api.beep(600, 0.06); return true;
    },
    ai: function (ctx) { var c = connect4.aiMove(ctx.state, ctx.diff, ctx.rng);
      if (c !== null) ctx.state = connect4.applyMove(ctx.state, c); }
  };

  DEFS.tictactoe = {
    title: '❌ Tic-Tac-Toe', help: 'Three in a row wins. Hard AI never loses — can you draw?',
    init: function () { return tictactoe.initial(); },
    status: function (ctx) { return (ctx.state.turn === 0 ? '❌ ' : '⭕ ') + ctx.turnName() + ' to move'; },
    score: function () { return 300; },
    over: function (ctx) { var w = tictactoe.winner(ctx.state.b);
      return w === null ? null : { winner: w, msg: winMsg(ctx.names, w), score: ctx.twoP ? 1000 : w === 0 ? 1000 : w === -1 ? 500 : 100 }; },
    render: function (ctx) {
      var h = '<div class="grid" style="' + gridStyle(3, 340) + '">';
      for (var i = 0; i < 9; i++)
        h += '<button class="cell" data-i="' + i + '" style="font-size:52px">' +
          (ctx.state.b[i] === 1 ? '❌' : ctx.state.b[i] === 2 ? '⭕' : '') + '</button>';
      return h + '</div>';
    },
    click: function (ctx, btn) {
      var next = tictactoe.applyMove(ctx.state, +btn.getAttribute('data-i'));
      if (!next) return false;
      ctx.snapshot(); ctx.state = next; ctx.api.beep(650, 0.06); return true;
    },
    ai: function (ctx) { var i = tictactoe.aiMove(ctx.state, ctx.diff, ctx.rng);
      if (i !== null) ctx.state = tictactoe.applyMove(ctx.state, i); }
  };

  DEFS.gomoku = {
    title: '⚫ Gomoku', help: 'Five stones in a row (any direction) wins. Block open fours!',
    init: function () { return gomoku.initial(); },
    status: function (ctx) { return (ctx.state.turn === 0 ? '⚫ ' : '⚪ ') + ctx.turnName() + ' to place'; },
    score: function (ctx) { return ctx.state.n * 10; },
    over: function (ctx) { var w = gomoku.winner(ctx.state);
      return w === null ? null : { winner: w, msg: winMsg(ctx.names, w), score: ctx.twoP ? 1000 : w === 0 ? 1500 : 200 }; },
    render: function (ctx) {
      var h = '<div class="grid" style="' + gridStyle(gomoku.N, 520) + ';gap:1px">';
      for (var i = 0; i < gomoku.N * gomoku.N; i++)
        h += '<button class="cell' + (i === ctx.state.last ? ' last' : '') + '" data-i="' + i +
          '" style="background:#8a6d3b;border-radius:2px;font-size:clamp(11px,3.4vw,20px)">' +
          (ctx.state.b[i] === 1 ? '⚫' : ctx.state.b[i] === 2 ? '⚪' : '') + '</button>';
      return h + '</div>';
    },
    click: function (ctx, btn) {
      var next = gomoku.applyMove(ctx.state, +btn.getAttribute('data-i'));
      if (!next) return false;
      ctx.snapshot(); ctx.state = next; ctx.api.beep(600, 0.05); return true;
    },
    ai: function (ctx) { var i = gomoku.aiMove(ctx.state, ctx.diff, ctx.rng);
      if (i !== null) ctx.state = gomoku.applyMove(ctx.state, i); }
  };

  DEFS.dots = {
    title: '🔲 Dots & Boxes', help: 'Tap an edge. Complete a box to claim it and move again. Most boxes wins.',
    init: function () { return dots.initial(); },
    status: function (ctx) { return DISC[ctx.state.turn] + ' ' + ctx.turnName() + ' — tap an edge'; },
    hud: function (ctx) { return '<small>Boxes ' + ctx.state.scores[0] + ' — ' + ctx.state.scores[1] + '</small>'; },
    score: function (ctx) { return ctx.state.scores[0] * 100; },
    over: function (ctx) { var w = dots.winner(ctx.state); if (w === null) return null;
      return { winner: w, msg: winMsg(ctx.names, w, '(' + ctx.state.scores[0] + '–' + ctx.state.scores[1] + ')'),
        score: ctx.twoP ? 1000 : ctx.state.scores[0] * 100 + (w === 0 ? 500 : 0) }; },
    render: function (ctx) {
      var N = dots.N, s = ctx.state;
      var cols = '14px ' + new Array(N).fill('1fr 14px').join(' ');
      var h = '<div class="grid" style="grid-template-columns:' + cols + ';width:min(94vw,440px);gap:2px">';
      for (var r = 0; r <= N; r++) {
        for (var c = 0; c <= N; c++) {
          h += '<div style="text-align:center;font-size:12px;line-height:14px">•</div>';
          if (c < N) { var hi = r * N + c;
            h += '<button data-type="h" data-i="' + hi + '" style="min-height:14px;height:14px;padding:0;border-radius:4px;background:' +
              (s.h[hi] ? '#ffd54f' : 'rgba(255,255,255,.18)') + '"></button>'; }
        }
        if (r < N) for (var c2 = 0; c2 <= N; c2++) {
          var vi = r * (N + 1) + c2;
          h += '<button data-type="v" data-i="' + vi + '" style="min-height:44px;padding:0;border-radius:4px;background:' +
            (s.v[vi] ? '#ffd54f' : 'rgba(255,255,255,.18)') + '"></button>';
          if (c2 < N) { var bi = r * N + c2;
            h += '<div style="display:flex;align-items:center;justify-content:center;font-size:24px;border-radius:6px;background:' +
              (s.owner[bi] === 1 ? 'rgba(66,165,245,.4)' : s.owner[bi] === 2 ? 'rgba(239,83,80,.4)' : 'rgba(255,255,255,.05)') + '">' +
              (s.owner[bi] ? DISC[s.owner[bi] - 1] : '') + '</div>'; }
        }
      }
      return h + '</div>';
    },
    click: function (ctx, btn) {
      var type = btn.getAttribute('data-type'); if (!type) return false;
      var next = dots.applyMove(ctx.state, { type: type, idx: +btn.getAttribute('data-i') });
      if (!next) return false;
      ctx.snapshot(); ctx.state = next;
      ctx.msg = next.gained ? '🎉 Box claimed — go again!' : '';
      ctx.api.beep(next.gained ? 950 : 550, 0.06);
      return true;
    },
    ai: function (ctx) { var m = dots.aiMove(ctx.state, ctx.diff, ctx.rng);
      if (m) ctx.state = dots.applyMove(ctx.state, m); }
  };

  DEFS.mancala = {
    title: '🫘 Mancala', help: 'Tap your pit to sow stones counter-clockwise. Last stone in your store = extra turn. Land in your empty pit to capture opposite.',
    init: function () { return mancala.initial(); },
    status: function (ctx) { return DISC[ctx.state.turn] + ' ' + ctx.turnName() + ' — tap a pit'; },
    hud: function (ctx) { return '<small>Stores ' + ctx.state.pits[6] + ' — ' + ctx.state.pits[13] + '</small>'; },
    score: function (ctx) { return ctx.state.pits[6] * 20; },
    over: function (ctx) { var w = mancala.winner(ctx.state); if (w === null) return null;
      return { winner: w, msg: winMsg(ctx.names, w, '(' + ctx.state.pits[6] + '–' + ctx.state.pits[13] + ')'),
        score: ctx.twoP ? 1000 : ctx.state.pits[6] * 20 + (w === 0 ? 500 : 0) }; },
    render: function (ctx) {
      var p = ctx.state.pits;
      function pit(i, mine) {
        return '<button data-i="' + i + '" ' + (mine && p[i] ? '' : 'disabled') +
          ' style="flex:1;min-height:64px;font-size:20px;background:' + (mine ? '#43307a' : '#241a45') + '">' +
          '🫘<br><b>' + p[i] + '</b></button>';
      }
      var top = [12,11,10,9,8,7].map(function (i) { return pit(i, ctx.state.turn === 1 && !ctx.isAiTurn()); }).join('');
      var bot = [0,1,2,3,4,5].map(function (i) { return pit(i, ctx.state.turn === 0); }).join('');
      return '<div class="row" style="align-items:stretch;flex-wrap:nowrap">' +
        '<div style="align-self:center;text-align:center">🔴<br><b style="font-size:24px">' + p[13] + '</b><br><small>store</small></div>' +
        '<div style="flex:1"><div class="row" style="flex-wrap:nowrap">' + top + '</div>' +
        '<div class="row" style="flex-wrap:nowrap">' + bot + '</div></div>' +
        '<div style="align-self:center;text-align:center">🔵<br><b style="font-size:24px">' + p[6] + '</b><br><small>store</small></div></div>';
    },
    click: function (ctx, btn) {
      var next = mancala.sow(ctx.state, +btn.getAttribute('data-i'));
      if (!next) return false;
      ctx.snapshot(); ctx.state = next;
      ctx.msg = next.extra ? '⭐ Extra turn!' : '';
      ctx.api.beep(600, 0.06);
      return true;
    },
    ai: function (ctx) { var i = mancala.aiMove(ctx.state, ctx.diff, ctx.rng);
      if (i !== null) ctx.state = mancala.sow(ctx.state, i); }
  };

  DEFS.morris = {
    title: '⭕ Nine Men\'s Morris', help: 'Place 9 men, then slide along lines. Form a mill (3 in a row) to remove an enemy man. At 3 men you may fly anywhere.',
    init: function () { return morris.initial(); },
    status: function (ctx) {
      var s = ctx.state;
      if (s.pending) return '🎯 Mill! ' + ctx.turnName() + ' — tap an enemy man to remove';
      if (s.placed[s.turn] < 9) return DISC[s.turn] + ' ' + ctx.turnName() + ' — place a man (' + (9 - s.placed[s.turn]) + ' left)';
      var flying = morris.count(s.b, s.turn) === 3;
      return DISC[s.turn] + ' ' + ctx.turnName() + (flying ? ' — flying! tap your man, then any empty point' : ' — tap your man, then a neighbouring point');
    },
    hud: function (ctx) { return '<small>Men ' + morris.count(ctx.state.b, 0) + ' — ' + morris.count(ctx.state.b, 1) + '</small>'; },
    score: function (ctx) { return Math.max(0, 500 + (morris.count(ctx.state.b, 0) - morris.count(ctx.state.b, 1)) * 100); },
    over: function (ctx) { var w = morris.winner(ctx.state);
      return w === null ? null : { winner: w, msg: winMsg(ctx.names, w), score: ctx.twoP ? 1000 : w === 0 ? 1400 : w === -1 ? 600 : 200 }; },
    render: function (ctx) {
      var s = ctx.state, legal = morris.legalMoves(s);
      var dests = legal.filter(function (m) { return m.from === ctx.sel; }).map(function (m) { return m.to; });
      var removals = s.pending ? legal.map(function (m) { return m.to; }) : [];
      var lines = '';
      morris.ADJ.forEach(function (ns, i) { ns.forEach(function (j) { if (j > i) {
        var a = morris.COORDS[i], b = morris.COORDS[j];
        lines += '<line x1="' + (a[1] * 100 / 6) + '" y1="' + (a[0] * 100 / 6) + '" x2="' + (b[1] * 100 / 6) +
          '" y2="' + (b[0] * 100 / 6) + '" stroke="rgba(255,255,255,.4)" stroke-width="0.7"/>';
      } }); });
      var h = '<div style="position:relative;width:min(92vw,460px);aspect-ratio:1;margin:8px auto;background:#241a45;border-radius:14px">' +
        '<svg viewBox="0 0 100 100" style="position:absolute;inset:6%;width:88%;height:88%">' + lines + '</svg>';
      for (var i = 0; i < 24; i++) {
        var co = morris.COORDS[i];
        var left = 6 + co[1] * 88 / 6, top = 6 + co[0] * 88 / 6;
        h += '<button data-i="' + i + '" class="' + (i === ctx.sel ? 'sel' : '') + '" style="position:absolute;left:' + left +
          '%;top:' + top + '%;transform:translate(-50%,-50%);width:44px;height:44px;min-height:44px;border-radius:50%;padding:0;font-size:22px;background:' +
          (dests.indexOf(i) >= 0 ? 'rgba(129,199,132,.55)' : 'rgba(255,255,255,.12)') +
          (removals.indexOf(i) >= 0 ? ';box-shadow:0 0 0 3px #ef5350' : '') +
          (i === ctx.sel ? ';box-shadow:0 0 0 3px #ffd54f' : '') + '">' +
          (s.b[i] ? DISC[s.b[i] - 1] : '·') + '</button>';
      }
      return h + '</div>';
    },
    click: function (ctx, btn) {
      var i = +btn.getAttribute('data-i'); if (isNaN(i)) return false;
      var s = ctx.state;
      if (s.pending) {
        var legal = morris.legalMoves(s);
        if (!legal.some(function (m) { return m.to === i; })) { ctx.api.beep(200, 0.08); return false; }
        ctx.snapshot();
        ctx.state = morris.applyMove(s, { type: 'remove', to: i });
        ctx.msg = '💥 Man removed!'; ctx.api.beep(900, 0.08);
        return true;
      }
      if (s.placed[s.turn] < 9) {
        if (s.b[i]) return false;
        ctx.snapshot();
        ctx.state = morris.applyMove(s, { type: 'place', to: i });
        ctx.msg = ctx.state.pending ? '' : '';
        ctx.api.beep(600, 0.06);
        return true;
      }
      if (ctx.sel >= 0) {
        var next = morris.applyMove(s, { type: 'move', from: ctx.sel, to: i });
        if (next) { ctx.snapshot(); ctx.state = next; ctx.sel = -1; ctx.api.beep(600, 0.06); return true; }
      }
      if (s.b[i] === s.turn + 1) { ctx.sel = ctx.sel === i ? -1 : i; return true; }
      ctx.sel = -1; return true;
    },
    ai: function (ctx) { var m = morris.aiMove(ctx.state, ctx.diff, ctx.rng);
      if (m) { ctx.state = morris.applyMove(ctx.state, m); ctx.sel = -1; } }
  };

  function diceHtml(ctx, label) {
    var faces = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    return '<div class="row"><span class="dice">' + (ctx.dice ? faces[ctx.dice] : '🎲') + '</span>' +
      '<button data-act="roll" ' + (ctx.awaiting || ctx.isAiTurn() ? 'disabled' : '') +
      ' style="background:#6a1b9a;font-weight:800">🎲 ' + label + '</button></div>';
  }
  function rollDice(ctx) { return 1 + Math.floor(ctx.rng() * 6); }

  DEFS.ludo = {
    title: '🎲 Ludo (2 tokens)', help: 'Simplified Ludo: 2 tokens each on a 28-square loop. Roll 6 to leave base. Land on an enemy to capture (⭐ safe squares protect). Exact roll to finish; 6 / capture / finish = extra turn.',
    init: function () { return ludo.initial(); },
    status: function (ctx) {
      return ctx.awaiting ? DISC[ctx.state.turn] + ' ' + ctx.turnName() + ' rolled ' + ctx.dice + ' — tap a token'
        : DISC[ctx.state.turn] + ' ' + ctx.turnName() + ' — roll the dice';
    },
    score: function (ctx) { return ctx.state.tokens[0].reduce(function (a, t) { return a + Math.max(0, t) * 10; }, 0); },
    over: function (ctx) { var w = ludo.winner(ctx.state);
      return w === null ? null : { winner: w, msg: winMsg(ctx.names, w), score: ctx.twoP ? 1000 : w === 0 ? 1400 : 300 }; },
    render: function (ctx) {
      var s = ctx.state;
      /* perimeter of 8x8 = 28 squares */
      var perim = [];
      for (var c = 0; c < 8; c++) perim.push([0, c]);
      for (var r = 1; r < 8; r++) perim.push([r, 7]);
      for (var c2 = 6; c2 >= 0; c2--) perim.push([7, c2]);
      for (var r2 = 6; r2 >= 1; r2--) perim.push([r2, 0]);
      var cells = {};
      perim.forEach(function (co, abs) { cells[co[0] * 8 + co[1]] = abs; });
      var h = '<div class="grid" style="' + gridStyle(8, 440) + '">';
      for (var i = 0; i < 64; i++) {
        if (cells[i] === undefined) { h += '<div></div>'; continue; }
        var abs = cells[i], toks = '';
        [0, 1].forEach(function (p) { s.tokens[p].forEach(function (prog) {
          if (prog >= 0 && prog < ludo.LOOP - 1 && ludo.absSquare(p, prog) === abs) toks += DISC[p];
        }); });
        h += '<div class="cell" style="font-size:clamp(13px,4vw,20px);background:' +
          (ludo.SAFE.indexOf(abs) >= 0 ? '#14532d' : '#241a45') + '">' + (toks || (ludo.SAFE.indexOf(abs) >= 0 ? '⭐' : '')) + '</div>';
      }
      h += '</div>' + diceHtml(ctx, 'Roll');
      var legalT = ctx.awaiting ? ludo.legalMoves(s, ctx.dice) : [];
      [0, 1].forEach(function (p) {
        h += '<div class="row"><span>' + DISC[p] + ' ' + esc(ctx.names[p]) + ':</span>';
        s.tokens[p].forEach(function (prog, ti) {
          var label = prog === -1 ? '🏠 Base' : prog === ludo.FINISH ? '🏁 Finished' :
            prog >= ludo.LOOP - 1 ? '🏡 Home ' + (prog - (ludo.LOOP - 2)) + '/3' : 'Square ' + prog;
          var can = p === s.turn && legalT.indexOf(ti) >= 0 && !ctx.isAiTurn();
          h += '<button data-token="' + ti + '" ' + (can ? '' : 'disabled') + ' style="' +
            (can ? 'box-shadow:0 0 0 2px #81c784;' : '') + '">Token ' + (ti + 1) + ': ' + label + '</button>';
        });
        h += '</div>';
      });
      return h;
    },
    click: function (ctx, btn) {
      if (btn.getAttribute('data-act') === 'roll') {
        if (ctx.awaiting) return false;
        ctx.snapshot();
        ctx.dice = rollDice(ctx); ctx.awaiting = true;
        ctx.api.beep(700, 0.07);
        if (!ludo.legalMoves(ctx.state, ctx.dice).length) {
          ctx.msg = '🎲 ' + ctx.turnName() + ' rolled ' + ctx.dice + ' — no legal move, turn passes.';
          ctx.awaiting = false;
          if (ctx.dice !== 6) ctx.state = clone(ctx.state), ctx.state.turn = 1 - ctx.state.turn;
          else ctx.msg += ' Rolled 6 — roll again!';
        } else ctx.msg = '';
        return true;
      }
      var ti = btn.getAttribute('data-token');
      if (ti === null || !ctx.awaiting) return false;
      var next = ludo.applyMove(ctx.state, +ti, ctx.dice);
      if (!next) return false;
      ctx.state = next; ctx.awaiting = false;
      ctx.msg = next.captured ? '💥 Capture! Extra turn.' : next.extra ? '⭐ Extra turn!' : '';
      ctx.api.beep(next.captured ? 950 : 600, 0.07);
      return true;
    },
    ai: function (ctx) {
      ctx.dice = rollDice(ctx);
      var ti = ludo.aiToken(ctx.state, ctx.dice, ctx.diff, ctx.rng);
      if (ti === null) {
        ctx.msg = '🤖 rolled ' + ctx.dice + ' — no move.';
        if (ctx.dice !== 6) { ctx.state = clone(ctx.state); ctx.state.turn = 1 - ctx.state.turn; }
        return;
      }
      ctx.state = ludo.applyMove(ctx.state, ti, ctx.dice);
      ctx.msg = '🤖 rolled ' + ctx.dice + (ctx.state.captured ? ' — capture!' : '');
    }
  };

  DEFS.snakes = {
    title: '🐍 Snakes & Ladders', help: 'Roll and race to exactly 100. Ladders 🪜 climb, snakes 🐍 slide. Rolling 6 = extra turn; overshoot = stay.',
    init: function () { return snakes.initial(); },
    status: function (ctx) { return DISC[ctx.state.turn] + ' ' + ctx.turnName() + ' — roll the dice'; },
    hud: function (ctx) { return '<small>Square ' + ctx.state.pos[0] + ' — ' + ctx.state.pos[1] + '</small>'; },
    score: function (ctx) { return ctx.state.pos[0] * 10; },
    over: function (ctx) { var w = snakes.winner(ctx.state);
      return w === null ? null : { winner: w, msg: winMsg(ctx.names, w), score: ctx.twoP ? 1000 : w === 0 ? 1300 : 300 }; },
    render: function (ctx) {
      var h = '<div class="grid" style="' + gridStyle(10, 500) + ';gap:2px">';
      for (var row = 9; row >= 0; row--) {
        var cols = [];
        for (var c = 0; c < 10; c++) cols.push(row % 2 === 0 ? row * 10 + c + 1 : row * 10 + (10 - c));
        cols.forEach(function (n) {
          var toks = '';
          if (ctx.state.pos[0] === n) toks += DISC[0];
          if (ctx.state.pos[1] === n) toks += DISC[1];
          var jump = snakes.JUMPS[n];
          h += '<div class="cell" style="font-size:clamp(10px,3vw,15px);background:' +
            (jump ? (jump > n ? 'rgba(46,125,50,.55)' : 'rgba(183,28,28,.55)') : '#241a45') + '">' +
            (toks || (jump ? (jump > n ? '🪜' : '🐍') : n)) + '</div>';
        });
      }
      return h + '</div>' + diceHtml(ctx, 'Roll');
    },
    click: function (ctx, btn) {
      if (btn.getAttribute('data-act') !== 'roll') return false;
      ctx.snapshot();
      ctx.dice = rollDice(ctx);
      var name = ctx.turnName();
      ctx.state = snakes.applyRoll(ctx.state, ctx.dice);
      ctx.msg = '🎲 ' + name + ' rolled ' + ctx.dice +
        (ctx.state.jumped === 'ladder' ? ' — 🪜 ladder up!' : ctx.state.jumped === 'snake' ? ' — 🐍 snake bite!' : '') +
        (ctx.state.extra ? ' Extra turn!' : '');
      ctx.api.beep(ctx.state.jumped === 'snake' ? 240 : 700, 0.08);
      return true;
    },
    ai: function (ctx) {
      ctx.dice = rollDice(ctx);
      ctx.state = snakes.applyRoll(ctx.state, ctx.dice);
      ctx.msg = '🤖 rolled ' + ctx.dice +
        (ctx.state.jumped === 'ladder' ? ' — 🪜 ladder!' : ctx.state.jumped === 'snake' ? ' — 🐍 snake!' : '');
    }
  };

  Object.keys(DEFS).forEach(function (id) { root.GL_GAMES[id] = mount(id, DEFS[id]); });
})();
