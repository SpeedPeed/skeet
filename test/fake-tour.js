// Nur für Tests im Browser: spielt GPS entlang einer Linie ab. Muss vor „Tour starten“ laufen. shift(i) verschiebt Punkt i in Grad.
export function fakeGps(points, { every = 40, step = 30, shift = () => 0 } = {}) {
  let now = Date.now(), i = 0, timer; Date.now = () => now;
  navigator.geolocation.watchPosition = ok => { timer = setInterval(() => { if (i >= points.length) return clearInterval(timer); const q = points[i]; now += step * 1000; ok({ timestamp: now, coords: { longitude: q[0] + shift(i), latitude: q[1], altitude: q[2], speed: 0.6, accuracy: 8 } }); i++; }, every); return 1; };
  navigator.geolocation.clearWatch = () => clearInterval(timer);
}
