// A small neural network, shared by "4. Recognising pictures" and "5. Forger and detective".
// Same idea as in lessons 1 to 3: input × weight, add up, bend with a curve, and learn by sending the error back.
const Net = (() => {
  const gauss = rnd => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  // sizes, e.g. [144, 24, 6]: 144 inputs, 24 neurons in the middle, 6 answers
  function make(sizes, rnd = Math.random) {
    return {
      n: 0,
      layers: sizes.slice(1).map((out, i) => {
        const inp = sizes[i], size = (inp + 1) * out;                 // the last weight of each neuron is its bias
        const w = new Float64Array(size);
        for (let k = 0; k < size; k++) w[k] = (k + 1) % (inp + 1) ? gauss(rnd) / Math.sqrt(inp) : 0;
        return { inp, out, w, g: new Float64Array(size), a: new Float64Array(size), b: new Float64Array(size) };
      }),
    };
  }
  const weights = net => net.layers.reduce((s, l) => s + l.w.length, 0);
  // Returns the values of every layer; the last one is the answer, not yet bent by a curve.
  function forward(net, x) {
    const values = [x];
    net.layers.forEach((l, i) => {
      const y = new Float64Array(l.out), last = i === net.layers.length - 1;
      for (let o = 0, k = 0; o < l.out; o++) {
        let z = 0;
        for (let j = 0; j < l.inp; j++) z += l.w[k++] * x[j];
        z += l.w[k++];
        y[o] = last ? z : Math.tanh(z);
      }
      values.push(x = y);
    });
    return values;
  }
  // Sends the error back, collects the change for every weight and returns the error at the input.
  function backward(net, values, error) {
    for (let i = net.layers.length - 1; i >= 0; i--) {
      const l = net.layers[i], x = values[i], next = new Float64Array(l.inp);
      for (let o = 0, k = 0; o < l.out; o++) {
        const e = error[o];
        for (let j = 0; j < l.inp; j++, k++) { l.g[k] += e * x[j]; next[j] += e * l.w[k]; }
        l.g[k++] += e;
      }
      if (i) for (let j = 0; j < l.inp; j++) next[j] *= 1 - x[j] * x[j];
      error = next;
    }
    return error;
  }
  const clear = net => net.layers.forEach(l => l.g.fill(0));
  // One learning step (Adam optimiser).
  function step(net, rate, b1 = 0.9, decay = 0) {
    const n = ++net.n, c1 = 1 - b1 ** n, c2 = 1 - 0.999 ** n;
    for (const l of net.layers) for (let k = 0; k < l.w.length; k++) {
      const g = l.g[k] + decay * l.w[k];
      l.a[k] = b1 * l.a[k] + (1 - b1) * g; l.b[k] = 0.999 * l.b[k] + 0.001 * g * g;
      l.w[k] -= rate * (l.a[k] / c1) / (Math.sqrt(l.b[k] / c2) + 1e-8);
    }
    clear(net);
  }
  return { gauss, make, weights, forward, backward, clear, step };
})();
