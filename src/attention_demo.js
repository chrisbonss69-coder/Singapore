/* A small numerical example of a causal attention head. */
function createAttentionDemo(container) {
  const words = ['leaves', 'change', 'colour'];
  const focus = words.length - 1;
  const representations = [[1, 0, 1], [1, 1, 0], [0, 1, 1]];

  function project(weights) {
    return representations.map(row => weights[0].map((_, col) =>
      row.reduce((sum, value, j) => sum + value * weights[j][col], 0)
    ));
  }

  function evaluate(q, k, v) {
    const scale = Math.sqrt(k[0].length);
    const scores = q.map((query, i) => k.map((key, j) => {
      if (j > i) return -Infinity;
      return query.reduce((dot, value, n) => dot + value * key[n], 0) / scale;
    }));
    const weights = scores.map(row => {
      const max = Math.max(...row);
      const masses = row.map(score => Math.exp(score - max));
      const total = masses.reduce((sum, mass) => sum + mass, 0);
      return masses.map(mass => mass / total);
    });
    const output = weights.map(row => v[0].map((_, n) =>
      row.reduce((sum, weight, j) => sum + weight * v[j][n], 0)
    ));
    return { scores, weights, output };
  }

  const q = project([[1, 0], [0, 1], [0, 0]]);
  const k = project([[0, 0], [0, 1], [1, 0]]);
  const v = project([[1, 0], [-1, 1], [1, 1]]);
  const { scores, weights, output } = evaluate(q, k, v);
  const decimal = value => Number.isFinite(value) ? value.toFixed(2) : '−∞';
  const vector = (row, format) => '[' + row.map(format).join(', ') + ']';

  function matrix(name, label, rows) {
    const entries = rows.map((row, i) => row.map(value =>
      '<span class="' + (i === focus ? 'attention-selected-cell' : '') + '">' + value + '</span>'
    ).join('')).join('');
    return `<div class="attention-matrix">
      <p><strong>${name}</strong> <span>${label}</span></p>
      <div class="attention-matrix-values" aria-label="${label} matrix">${entries}</div>
    </div>`;
  }

  function table(rows, label) {
    const labels = words.map(word => `<th scope="col">${word}</th>`).join('');
    const cells = rows.map((row, i) => `
      <tr${i === focus ? ' class="attention-selected-row"' : ''}>
        <th scope="row">${words[i]}</th>
        ${row.map(value => `<td${value === -Infinity ? ' class="attention-masked"' : ''}>${decimal(value)}</td>`).join('')}
      </tr>`).join('');
    return `<table class="attention-table" aria-label="${label}">
      <thead><tr><td></td>${labels}</tr></thead><tbody>${cells}</tbody>
    </table>`;
  }

  const terms = weights[focus].map((weight, i) => `<span>${decimal(weight)} · ${vector(v[i], String)}</span>`).join('<b>+</b>');
  container.innerHTML = `
    <section class="attention-card" aria-label="Toy example of causal self-attention">
      <header class="attention-header">
        <strong>Causal self-attention</strong>
        <span>Example head · Illustrative values</span>
      </header>
      <p class="attention-equation">Attention(Q,K,V) = softmax(QKᵀ/√dₖ + M)V</p>
      <div class="attention-panels">
        <section class="attention-panel" data-phase="projections">
          <h3>Queries, keys and values</h3>
          <p class="attention-words">${words.map(word => `<span>${word}</span>`).join('')}</p>
          <div class="attention-projections">
            ${matrix('Q', 'Queries', q)}
            ${matrix('K', 'Keys', k)}
            ${matrix('V', 'Values', v)}
          </div>
          <p class="attention-caption">Selected positions · Q = XW<sub>Q</sub>, K = XW<sub>K</sub>, V = XW<sub>V</sub></p>
        </section>
        <section class="attention-panel" data-phase="mask" hidden>
          <h3>Scaled scores + causal mask</h3>
          ${table(scores, 'Scaled and masked attention scores')}
          <p class="attention-caption">Future positions get −∞.</p>
        </section>
        <section class="attention-panel" data-phase="softmax" hidden>
          <h3>Softmax weights</h3>
          ${table(weights, 'Row-normalized attention weights')}
          <p class="attention-caption">Each row adds to 1 before rounding.</p>
        </section>
        <section class="attention-panel" data-phase="weighted-values" hidden>
          <h3>Weighted sum for “colour”</h3>
          <div class="attention-terms" aria-label="Rounded weights times value vectors">${terms}</div>
          <p class="attention-value">≈ ${vector(output[focus], decimal)}</p>
          <p class="attention-caption">The weights blend the value vectors.</p>
        </section>
      </div>
    </section>`;

  const panels = [...container.querySelectorAll('.attention-panel')];
  const starts = [2.4, 4.02, 5.14, 6.24];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let selected = 0;

  return {
    update(seconds) {
      let next = 0;
      while (next + 1 < starts.length && seconds >= starts[next + 1]) next++;
      if (selected !== next) {
        panels[selected].hidden = true;
        panels[next].hidden = false;
        selected = next;
      }
      const reveal = motion.matches ? 1 : Math.max(0, Math.min(1, (seconds - starts[next]) / .12));
      panels[next].style.setProperty('--attention-reveal', reveal.toFixed(3));
    },
  };
}
