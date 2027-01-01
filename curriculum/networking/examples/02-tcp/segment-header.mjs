// Build a TCP SYN segment byte by byte (RFC 9293, section 3.1), print it, decode it and verify its checksum.
// The bytes are constructed here, not captured from a network.
import assert from 'node:assert/strict';

const SRC = [127, 0, 0, 1], DST = [127, 0, 0, 1];
const SPORT = 50000, DPORT = 8080, ISN = 2846913317;

// Options in the order Linux sends them on a SYN: MSS, SACK permitted, timestamps, NOP, window scale.
const options = Buffer.alloc(20);
options.writeUInt8(2, 0); options.writeUInt8(4, 1); options.writeUInt16BE(65495, 2); // kind 2, length 4, MSS
options.writeUInt8(4, 4); options.writeUInt8(2, 5); // kind 4, length 2, SACK permitted
options.writeUInt8(8, 6); options.writeUInt8(10, 7); options.writeUInt32BE(1_000_000, 8); options.writeUInt32BE(0, 12); // timestamps: TSval, TSecr
options.writeUInt8(1, 16); // kind 1: NOP, padding so the next option is aligned
options.writeUInt8(3, 17); options.writeUInt8(3, 18); options.writeUInt8(7, 19); // kind 3, length 3, shift 7
const dataOffset = (20 + options.length) / 4; // header length in 32-bit words
const SYN = 0x02;

function checksum(data) {
  let total = 0;
  for (let i = 0; i < data.length; i += 2) total += (data[i] << 8) | (data[i + 1] ?? 0);
  while (total >> 16) total = (total & 0xffff) + (total >> 16);
  return ~total & 0xffff;
}

function build(checksumValue) {
  const h = Buffer.alloc(20);
  h.writeUInt16BE(SPORT, 0); h.writeUInt16BE(DPORT, 2);
  h.writeUInt32BE(ISN, 4); h.writeUInt32BE(0, 8);
  h.writeUInt8(dataOffset << 4, 12); h.writeUInt8(SYN, 13);
  h.writeUInt16BE(65495, 14); h.writeUInt16BE(checksumValue, 16); h.writeUInt16BE(0, 18);
  return Buffer.concat([h, options]);
}

// The checksum also covers source and destination address, protocol 6 and the segment length.
const pseudoHeader = (segment) => Buffer.from([...SRC, ...DST, 0, 6, segment.length >> 8, segment.length & 0xff]);

let segment = build(0);
segment = build(checksum(Buffer.concat([pseudoHeader(segment), segment])));
assert.equal(checksum(Buffer.concat([pseudoHeader(segment), segment])), 0); // a receiver verifies by summing everything again

for (let i = 0; i < segment.length; i += 16) {
  console.log(`${i.toString(16).padStart(4, '0')}  ${[...segment.subarray(i, i + 16)].map((b) => b.toString(16).padStart(2, '0')).join(' ')}`);
}

const s = segment;
const hdrLen = (s[12] >> 4) * 4;
console.log(`ports ${s.readUInt16BE(0)} -> ${s.readUInt16BE(2)}, seq ${s.readUInt32BE(4)}, ack ${s.readUInt32BE(8)}, header ${hdrLen} bytes, ` +
  `flags 0x${s[13].toString(16).padStart(2, '0')}, window ${s.readUInt16BE(14)}, checksum 0x${s.readUInt16BE(16).toString(16).padStart(4, '0')}, urgent ${s.readUInt16BE(18)}`);
const kinds = { 2: 'MSS', 4: 'SACK-permitted', 8: 'timestamps', 3: 'window-scale' };
const names = [];
for (let i = 20; i < hdrLen;) {
  if (s[i] === 1) { names.push('NOP'); i += 1; continue; }
  const length = s[i + 1];
  names.push(`${kinds[s[i]]}(${s.subarray(i + 2, i + length).toString('hex') || '-'})`);
  i += length;
}
console.log('options:', names.join(', '));

assert.deepEqual([s.readUInt16BE(0), s.readUInt16BE(2), s.readUInt32BE(4), s.readUInt32BE(8), s[13], s.readUInt16BE(14)], [SPORT, DPORT, ISN, 0, SYN, 65495]);
assert.equal(hdrLen, 40);
assert.equal(s.length, 40);
assert.equal(s[12], 0xa0);
assert.deepEqual(names, ['MSS(ffd7)', 'SACK-permitted(-)', 'timestamps(000f424000000000)', 'NOP', 'window-scale(07)']);
console.log('ok');
