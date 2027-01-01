// Build a TCP SYN segment byte by byte (RFC 9293, section 3.1), print it, decode it and verify its checksum.
// The bytes are constructed here, not captured from a network.
package main

import (
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"log"
	"reflect"
	"strings"
)

const (
	sport, dport, isn = 50000, 8080, 2846913317
	syn               = 0x02
)

var (
	src = []byte{127, 0, 0, 1}
	dst = []byte{127, 0, 0, 1}
)

func checksum(data []byte) uint16 {
	if len(data)%2 == 1 {
		data = append(append([]byte{}, data...), 0)
	}
	var total uint32
	for i := 0; i < len(data); i += 2 {
		total += uint32(binary.BigEndian.Uint16(data[i:]))
	}
	for total>>16 != 0 {
		total = total&0xffff + total>>16
	}
	return ^uint16(total)
}

func build(csum uint16, options []byte) []byte {
	h := make([]byte, 20)
	binary.BigEndian.PutUint16(h[0:], sport)
	binary.BigEndian.PutUint16(h[2:], dport)
	binary.BigEndian.PutUint32(h[4:], isn)
	binary.BigEndian.PutUint32(h[8:], 0)
	h[12] = byte((20+len(options))/4) << 4 // data offset: header length in 32-bit words
	h[13] = syn
	binary.BigEndian.PutUint16(h[14:], 65495)
	binary.BigEndian.PutUint16(h[16:], csum)
	return append(h, options...)
}

// The checksum also covers source and destination address, protocol 6 and the segment length.
func pseudoHeader(segment []byte) []byte {
	p := append(append([]byte{}, src...), dst...)
	return append(p, 0, 6, byte(len(segment)>>8), byte(len(segment)))
}

func main() {
	// Options in the order Linux sends them on a SYN: MSS, SACK permitted, timestamps, NOP, window scale.
	options := []byte{2, 4, 0, 0, 4, 2, 8, 10, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 3, 7}
	binary.BigEndian.PutUint16(options[2:], 65495)   // MSS
	binary.BigEndian.PutUint32(options[8:], 1000000) // TSval; TSecr (bytes 12 to 15) stays 0
	segment := build(0, options)
	segment = build(checksum(append(pseudoHeader(segment), segment...)), options)
	if checksum(append(pseudoHeader(segment), segment...)) != 0 { // a receiver verifies by summing everything again
		log.Fatal("checksum does not verify")
	}

	for i := 0; i < len(segment); i += 16 {
		var parts []string
		for _, b := range segment[i:min(i+16, len(segment))] {
			parts = append(parts, fmt.Sprintf("%02x", b))
		}
		fmt.Printf("%04x  %s\n", i, strings.Join(parts, " "))
	}

	hdrLen := int(segment[12]>>4) * 4
	fmt.Printf("ports %d -> %d, seq %d, ack %d, header %d bytes, flags 0x%02x, window %d, checksum 0x%04x, urgent %d\n",
		binary.BigEndian.Uint16(segment[0:]), binary.BigEndian.Uint16(segment[2:]), binary.BigEndian.Uint32(segment[4:]),
		binary.BigEndian.Uint32(segment[8:]), hdrLen, segment[13], binary.BigEndian.Uint16(segment[14:]),
		binary.BigEndian.Uint16(segment[16:]), binary.BigEndian.Uint16(segment[18:]))
	kinds := map[byte]string{2: "MSS", 4: "SACK-permitted", 8: "timestamps", 3: "window-scale"}
	var names []string
	for i := 20; i < hdrLen; {
		if segment[i] == 1 {
			names = append(names, "NOP")
			i++
			continue
		}
		length := int(segment[i+1])
		value := hex.EncodeToString(segment[i+2 : i+length])
		if value == "" {
			value = "-"
		}
		names = append(names, fmt.Sprintf("%s(%s)", kinds[segment[i]], value))
		i += length
	}
	fmt.Println("options:", strings.Join(names, ", "))

	want := []string{"MSS(ffd7)", "SACK-permitted(-)", "timestamps(000f424000000000)", "NOP", "window-scale(07)"}
	if !reflect.DeepEqual(names, want) || hdrLen != 40 || len(segment) != 40 || segment[12] != 0xa0 || segment[13] != syn ||
		binary.BigEndian.Uint32(segment[4:]) != isn || binary.BigEndian.Uint16(segment[0:]) != sport {
		log.Fatal("unexpected segment")
	}
	fmt.Println("ok")
}
