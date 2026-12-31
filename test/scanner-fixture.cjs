const {Buffer} = require('node:buffer');
// Synthetic v2 frames. No vehicle identifiers or location fields.
module.exports = function fixture(soh = 83.5) {
  function int(n) {
    var b = Buffer.alloc(4);
    b.writeUInt32LE(n);
    return b;
  }
  function str(s) {
    var n = Buffer.byteLength(s);
    return Buffer.concat([Buffer.from(n < 128 ? [n] : [(n & 127) | 128, n >> 7]), Buffer.from(s)]);
  }
  function sample(name, id, n, unit) {
    var b = Buffer.alloc(8);
    b.writeDoubleLE(n);
    return Buffer.concat([int(0xd56190), int(id), str(name), str(name), int(unit),
      int(0x01274350), Buffer.alloc(8), int(id), b]);
  }
  function dtc(code, statuses) {
    return Buffer.concat([int(0x16e13228), Buffer.alloc(8), str(JSON.stringify({
      Code:code, ECU:'Battery Energy Control Module', Statuses:statuses, IsArchive:true, Payload:'private data excluded'
    }))]);
  }
  return Buffer.concat([str('CARSCANNERRECORD'), int(2), str(''), str('Example'), str('Jaguar I-Pace'), Buffer.alloc(8),
    sample('Battery SoH Capacity', 1, soh, 14), sample('Battery SoC', 2, 55, 14), sample('Odometer (EBCM)', 3, 50000, 3),
    dtc('P1B4800',[3,5]),dtc('P1B4800',[3,5]),dtc('P0AFA00',[6])]);
};
