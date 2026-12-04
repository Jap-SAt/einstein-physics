const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { splitTex } = require('../assets/js/core/math-fit.js');

const R = String.raw;

test('level 1: a left side keeps its first =, each further one starts a piece', () => {
  assert.deepEqual(splitTex(R`A = \sqrt{A_x^2 + A_y^2} = \sqrt{40^2 + 180^2} = 184`, 1), [R`A = \sqrt{A_x^2 + A_y^2}`, R`{}= \sqrt{40^2 + 180^2}`, R`{}= 184`]);
  assert.deepEqual(splitTex(R`5t^2 = 20 \Rightarrow t^2 = 4 \Rightarrow t = 2\ \text{s}`, 1), [R`5t^2 = 20`, R`{}\Rightarrow t^2 = 4`, R`{}\Rightarrow t = 2\ \text{s}`]);
  assert.deepEqual(splitTex(R`v \approx 7.1`, 1), [R`v \approx 7.1`]);
  assert.deepEqual(splitTex('x = a + b', 1), ['x = a + b']);
});

test('level 2: every relation and binary operator, never a sign or a power of ten', () => {
  assert.deepEqual(splitTex('x = -5 + 3', 2), ['x', '{}= -5', '{}+ 3']);
  assert.deepEqual(splitTex('-a + b', 2), ['-a', '{}+ b']);
  assert.deepEqual(splitTex(R`a \approx -0.5`, 2), ['a', R`{}\approx -0.5`]);
  assert.deepEqual(splitTex(R`0.5 \times (10)(20)`, 2), ['0.5', R`{}\times (10)(20)`]);
  assert.deepEqual(splitTex(R`r = 6.37\times10^{6} + 4.0 \times 10^{5}`, 2), ['r', R`{}= 6.37\times10^{6}`, R`{}+ 4.0 \times 10^{5}`]);
});

test('level 3: between factors in brackets; a piece with nowhere left to break stays one', () => {
  assert.deepEqual(splitTex('{}= (3.0)(8.85)', 2), ['{}= (3.0)(8.85)']);
  assert.deepEqual(splitTex('{}= (3.0)(8.85)', 3), ['{}= (3.0)', '(8.85)']);
  assert.deepEqual(splitTex(R`\tfrac12 m(v)^2`, 3), [R`\tfrac12 m(v)^2`]);
  assert.deepEqual(splitTex(R`{}= \frac{1}{2}`, 3), [R`{}= \frac{1}{2}`]);
});

test('nothing inside braces, brackets or \\left…\\right is split', () => {
  for (const tex of [R`\frac{a = b}{c + d}`, R`\left(a = b = c + d\right)`, R`\sqrt[3]{x + 1}`, '1{,}000', 'a']) assert.deepEqual(splitTex(tex, 3), [tex]);
  assert.deepEqual(splitTex('2(a + b) + c', 2), ['2(a + b)', '{}+ c']);
});

test('two formulas in one pair of brackets part at the comma or the space between them', () => {
  assert.deepEqual(splitTex(R`a_x = 3,\; a_y = 4`, 1), ['a_x = 3,', 'a_y = 4']);
  assert.deepEqual(splitTex(R`f(x, y) \quad g`, 1), ['f(x, y)', 'g']);
});

test('every inline formula on the site keeps all its TeX and balanced braces', () => {
  const root = path.join(__dirname, '..');
  const files = ['index.html', ...fs.readdirSync(path.join(root, 'assets/js/data/practice')).map(f => 'assets/js/data/practice/' + f)];
  const solid = s => s.replace(/\\[,;:! ]|\\q?quad(?![a-zA-Z])|\{\}|\s/g, '');
  let n = 0;
  for (const f of files) {
    for (const m of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/\\\((.+?)\\\)/g)) {
      const tex = m[1];
      if (/\$\{/.test(tex)) continue;                                  // a template slot: its value is only known in the browser
      n++;
      for (const level of [1, 2, 3]) {
        const parts = splitTex(tex, level);
        assert.equal(solid(parts.join('')), solid(tex), f + ': ' + tex);
        for (const p of parts) {
          const t = p.replace(/\\[{}]/g, '');
          assert.equal((t.match(/\{/g) || []).length, (t.match(/\}/g) || []).length, p);
          assert.equal((p.match(/\\left(?![a-zA-Z])/g) || []).length, (p.match(/\\right(?![a-zA-Z])/g) || []).length, p);
        }
      }
    }
  }
  assert.ok(n > 1500, String(n));
});
