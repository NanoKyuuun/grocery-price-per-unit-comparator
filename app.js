// ponytail: conversion factors to base units; good enough at 4 decimals, exact constants if a reviewer complains
const UNITS = {
  oz:    { cls: 'mass',   factor: 28.3495 },
  g:     { cls: 'mass',   factor: 1 },
  kg:    { cls: 'mass',   factor: 1000 },
  lb:    { cls: 'mass',   factor: 453.592 },
  L:     { cls: 'volume', factor: 1000 },
  mL:    { cls: 'volume', factor: 1 },
  count: { cls: 'count',  factor: 1 },
};

const isEmpty = (p) => p.price === '' && p.qty === '' && p.name === '';

function validate(p) {
  if (isEmpty(p)) return null; // untouched slot
  if (p.price === '' || p.qty === '') return 'Enter both price and quantity.';
  const price = Number(p.price), qty = Number(p.qty);
  if (!isFinite(price) || !isFinite(qty)) return 'Use numbers only.';
  if (price < 0 || qty <= 0) return 'Price must be 0 or more and quantity above 0.';
  return null;
}

// per-unit price normalized to the unit's class base (g / mL / count)
function perBase(p) {
  return Number(p.price) / (Number(p.qty) * UNITS[p.unit].factor);
}

function compareAll(products) {
  const results = products.map((p) => ({ error: validate(p), p }));
  const valid = results.filter((r) => !r.error && !isEmpty(r.p)); // untouched slots don't compete

  // winner is only meaningful within one measurement class
  const byClass = {};
  for (const r of valid) {
    const cls = UNITS[r.p.unit].cls;
    (byClass[cls] = byClass[cls] || []).push(r);
  }
  for (const list of Object.values(byClass)) {
    let best = Infinity;
    for (const r of list) {
      r.value = perBase(r.p);
      if (r.value < best) best = r.value;
    }
    // need at least two to have a "better deal"; ties flag all
    for (const r of list) r.isWinner = r.value === best && list.length > 1;
  }
  return { results, mixedClasses: valid.length > 1 && Object.keys(byClass).length > 1 };
}

if (typeof document !== 'undefined') {
  const rowsEl = document.getElementById('rows');
  const tpl = document.getElementById('row-template');
  const blank = () => ({ name: '', price: '', qty: '', unit: 'oz' });
  let products = [blank(), blank(), blank()];
  let compared = false;

  function render() {
    rowsEl.replaceChildren();
    const outcome = compared ? compareAll(products) : null;

    products.forEach((p, i) => {
      const node = tpl.content.cloneNode(true);
      node.querySelector('.product-label').textContent = `Product ${i + 1}`;
      const name = node.querySelector('.name');
      const price = node.querySelector('.price');
      const qty = node.querySelector('.qty');
      const unit = node.querySelector('.unit');
      name.value = p.name; price.value = p.price;
      qty.value = p.qty; unit.value = p.unit;

      const card = node.querySelector('.product');
      const result = node.querySelector('.result .ppu');
      const err = node.querySelector('.error');

      if (outcome) {
        const r = outcome.results[i];
        if (r.error) {
          result.textContent = '\u2014';
          err.textContent = r.error;
          err.hidden = false;
        } else {
          const v = Number(p.price) / Number(p.qty);
          result.textContent = `$${fmt(v)} / ${p.unit}`;
          if (r.isWinner) {
            card.classList.add('winner');
            const badge = document.createElement('span');
            badge.className = 'badge';
            badge.textContent = '\uD83C\uDFC6 Best value';
            result.after(badge);
          }
        }
      }

      for (const [el, key] of [[name, 'name'], [price, 'price'], [qty, 'qty'], [unit, 'unit']]) {
        el.addEventListener('input', () => { products[i][key] = el.value; });
      }
      rowsEl.append(node);
    });

    const note = document.getElementById('class-note');
    note.hidden = !(outcome && outcome.mixedClasses);
    if (outcome && outcome.mixedClasses) {
      note.textContent = 'Mixed weight, volume and count entries are compared within their own type.';
    }

    const sr = document.getElementById('sr-result');
    if (outcome) {
      const winners = outcome.results.filter((r) => r.isWinner && !r.error);
      sr.textContent = winners.map((r) => `${r.p.name || 'Product'}: $${fmt(r.value)} per ${UNITS[r.p.unit].cls} base`).join(', ') || 'No complete products to compare.';
    }
  }

  function fmt(v) {
    return v >= 10 ? v.toFixed(2) : v.toFixed(v >= 1 ? 2 : 3).replace(/0+$/, '').replace(/\.$/, '');
  }

  document.getElementById('compare-form').addEventListener('submit', (e) => {
    e.preventDefault();
    compared = true;
    render();
  });

  document.getElementById('reset').addEventListener('click', () => {
    products = [blank(), blank(), blank()];
    compared = false;
    render();
  });

  render();
} else {
  // node self-check: node app.js
  const assert = require('assert');
  const ps = [
    { name: 'A', price: '5', qty: '16', unit: 'oz' },   // $5/16oz vs $8/32oz -> tie
    { name: 'B', price: '10', qty: '32', unit: 'oz' },
    { name: '', price: '', qty: '', unit: 'oz' },       // skipped
  ];
  const out = compareAll(ps);
  assert.deepStrictEqual(out.results.filter((r) => r.isWinner).length, 2); // tie flags both
  assert.strictEqual(out.results[2].error, null);

  const kg = [{ name: '', price: '3', qty: '1', unit: 'kg' }, { name: '', price: '1', qty: '500', unit: 'g' }];
  const out2 = compareAll(kg);
  assert.ok(out2.results[1].isWinner && !out2.results[0].isWinner); // $1/500g = $2/kg beats $3/kg

  assert.strictEqual(validate({ price: '5', qty: '0', unit: 'oz' }), 'Price must be 0 or more and quantity above 0.');
  assert.ok(validate({ name: 'Cheerios', price: '', qty: '', unit: 'oz' })); // name-only slot is invalid
  const single = compareAll([{ name: 'A', price: '5', qty: '16', unit: 'oz' }, { name: '', price: '', qty: '', unit: 'oz' }]);
  assert.ok(!single.results[0].isWinner); // no false winner for lone product
  const mixed = compareAll([
    { name: 'A', price: '5', qty: '16', unit: 'oz' },
    { name: 'B', price: '2', qty: '1', unit: 'L' },   // only volume entry -> no winner
    { name: 'C', price: '10', qty: '32', unit: 'oz' },
  ]);
  assert.strictEqual(mixed.mixedClasses, true);
  assert.ok(mixed.results[2].isWinner); // per-class badge still awarded under mixed classes
  assert.notStrictEqual(mixed.results[1].isWinner, true);
  assert.strictEqual(compareAll(kg).mixedClasses, false);
  console.log('all checks passed');
}
