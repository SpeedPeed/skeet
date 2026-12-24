// Ersatzkarte für den iPhone-Test: Der Simulator auf GitHub kann kein WebGL zeichnen. Nimmt jeden Aufruf an und meldet sich sofort als geladen.
const any = new Proxy(function () {}, {
  get: (_, k) => k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 10 : k === Symbol.iterator ? () => [][Symbol.iterator]() : k === 'once' ? (e, f) => { setTimeout(f); } : any,
  apply: () => any, construct: () => any, set: () => true,
});
export { any as AttributionControl, any as Map, any as addProtocol };
